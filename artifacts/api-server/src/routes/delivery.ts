import { Router, type IRouter } from "express";
import { eq, and, ilike, or, desc, sql, asc } from "drizzle-orm";
import {
  db,
  deliveryCustomersTable,
  deliveryOrderHistoryTable,
  ordersTable,
  orderItemsTable,
  productsTable,
  paymentsTable,
  tenantsTable,
} from "@workspace/db";
import { requireAuth, type AuthenticatedRequest } from "../middlewares/auth";
import { broadcast } from "../lib/ws";

const MAX_HISTORY = 3;

const router: IRouter = Router();

// ─── Customers ─────────────────────────────────────────────────────────────────

router.get("/delivery/customers", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const customers = await db
    .select()
    .from(deliveryCustomersTable)
    .where(eq(deliveryCustomersTable.tenantId, req.tenantId!))
    .orderBy(desc(deliveryCustomersTable.updatedAt));
  res.json(customers);
});

router.get("/delivery/customers/search", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const q = String(req.query.q ?? "").trim();
  if (!q) {
    res.json([]);
    return;
  }
  const customers = await db
    .select()
    .from(deliveryCustomersTable)
    .where(
      and(
        eq(deliveryCustomersTable.tenantId, req.tenantId!),
        or(
          ilike(deliveryCustomersTable.phone, `%${q}%`),
          ilike(deliveryCustomersTable.name, `%${q}%`),
        )
      )
    )
    .orderBy(desc(deliveryCustomersTable.orderCount))
    .limit(10);

  // Attach the last 3 orders history to each customer
  const customersWithHistory = await Promise.all(
    customers.map(async (customer) => {
      const history = await db
        .select()
        .from(deliveryOrderHistoryTable)
        .where(eq(deliveryOrderHistoryTable.customerId, customer.id))
        .orderBy(desc(deliveryOrderHistoryTable.createdAt))
        .limit(MAX_HISTORY);

      return {
        ...customer,
        orderHistory: history.map((h) => ({
          ...h,
          total: parseFloat(h.total as unknown as string),
          deliveryFee: h.deliveryFee ? parseFloat(h.deliveryFee as unknown as string) : null,
          items: JSON.parse(h.items) as { productName: string; quantity: number; unitPrice: number }[],
        })),
      };
    })
  );

  res.json(customersWithHistory);
});

router.post("/delivery/customers", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const { name, phone, address, complement, neighborhood, city, notes } = req.body;
  if (!name || !phone || !address) {
    res.status(400).json({ error: "name, phone e address são obrigatórios" });
    return;
  }
  const [customer] = await db
    .insert(deliveryCustomersTable)
    .values({ tenantId: req.tenantId!, name, phone, address, complement, neighborhood, city, notes })
    .returning();
  res.status(201).json(customer);
});

router.put("/delivery/customers/:id", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const customerId = parseInt(req.params.id);
  if (isNaN(customerId)) {
    res.status(400).json({ error: "ID inválido" });
    return;
  }
  const { name, phone, address, complement, neighborhood, city, notes } = req.body;
  const [updated] = await db
    .update(deliveryCustomersTable)
    .set({ name, phone, address, complement, neighborhood, city, notes })
    .where(and(eq(deliveryCustomersTable.id, customerId), eq(deliveryCustomersTable.tenantId, req.tenantId!)))
    .returning();
  if (!updated) {
    res.status(404).json({ error: "Cliente não encontrado" });
    return;
  }
  res.json(updated);
});

// ─── Delivery Orders ────────────────────────────────────────────────────────────

router.get("/delivery/orders", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const orders = await db
    .select()
    .from(ordersTable)
    .where(
      and(
        eq(ordersTable.tenantId, req.tenantId!),
        eq(ordersTable.type, "delivery")
      )
    )
    .orderBy(desc(ordersTable.createdAt))
    .limit(100);

  const ordersWithItems = await Promise.all(
    orders.map(async (order) => {
      const items = await db
        .select()
        .from(orderItemsTable)
        .where(eq(orderItemsTable.orderId, order.id));

      let customer = null;
      if (order.deliveryCustomerId) {
        const [c] = await db
          .select()
          .from(deliveryCustomersTable)
          .where(eq(deliveryCustomersTable.id, order.deliveryCustomerId));
        customer = c ?? null;
      }

      return {
        ...order,
        total: parseFloat(order.total as unknown as string),
        deliveryFee: order.deliveryFee ? parseFloat(order.deliveryFee as unknown as string) : null,
        items: items.map((item) => ({
          ...item,
          unitPrice: parseFloat(item.unitPrice as unknown as string),
        })),
        customer,
      };
    })
  );

  res.json(ordersWithItems);
});

router.post("/delivery/orders", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const { customerId, deliveryAddress, deliveryFee, items, paymentMethod } = req.body;

  if (!customerId || !deliveryAddress || !items || !Array.isArray(items) || items.length === 0) {
    res.status(400).json({ error: "customerId, deliveryAddress e items são obrigatórios" });
    return;
  }

  const [customer] = await db
    .select()
    .from(deliveryCustomersTable)
    .where(and(eq(deliveryCustomersTable.id, customerId), eq(deliveryCustomersTable.tenantId, req.tenantId!)));

  if (!customer) {
    res.status(404).json({ error: "Cliente não encontrado" });
    return;
  }

  // Fetch products to get current prices
  const productIds: number[] = items.map((i: { productId: number }) => i.productId);
  const products = await db
    .select()
    .from(productsTable)
    .where(and(eq(productsTable.tenantId, req.tenantId!)));

  const productMap = new Map(products.map((p) => [p.id, p]));

  let subtotal = 0;
  const orderItems: { productId: number; productName: string; quantity: number; unitPrice: number; notes?: string }[] = [];

  for (const item of items) {
    const product = productMap.get(item.productId);
    if (!product) continue;
    const unitPrice = parseFloat(product.price as unknown as string);
    subtotal += unitPrice * item.quantity;
    orderItems.push({
      productId: product.id,
      productName: product.name,
      quantity: item.quantity,
      unitPrice,
      notes: item.notes ?? "",
    });
  }

  const fee = deliveryFee ? parseFloat(deliveryFee) : 0;
  const total = subtotal + fee;

  const [order] = await db
    .insert(ordersTable)
    .values({
      tenantId: req.tenantId!,
      type: "delivery",
      deliveryCustomerId: customerId,
      deliveryAddress,
      deliveryFee: fee.toFixed(2),
      customerName: customer.name,
      customerPhone: customer.phone,
      status: "novo",
      total: total.toFixed(2),
    })
    .returning();

  await db.insert(orderItemsTable).values(
    orderItems.map((item) => ({
      orderId: order.id,
      productId: item.productId,
      productName: item.productName,
      quantity: item.quantity,
      unitPrice: item.unitPrice.toFixed(2),
      notes: item.notes ?? "",
      printSector: productMap.get(item.productId)?.printSector ?? "cozinha",
    }))
  );

  const fullOrder = {
    ...order,
    total,
    deliveryFee: fee,
    items: orderItems,
    customer,
    paymentMethod: paymentMethod ?? null,
  };

  broadcast(req.tenantId!, { type: "delivery:new", order: fullOrder });
  res.status(201).json(fullOrder);
});

router.patch("/delivery/orders/:id/status", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const orderId = parseInt(req.params.id);
  const { status } = req.body;
  if (isNaN(orderId) || !status) {
    res.status(400).json({ error: "Parâmetros inválidos" });
    return;
  }

  const [updated] = await db
    .update(ordersTable)
    .set({ status })
    .where(and(eq(ordersTable.id, orderId), eq(ordersTable.tenantId, req.tenantId!), eq(ordersTable.type, "delivery")))
    .returning();

  if (!updated) {
    res.status(404).json({ error: "Pedido não encontrado" });
    return;
  }

  broadcast(req.tenantId!, { type: "delivery:status", orderId, status });
  res.json(updated);
});

router.post("/delivery/orders/:id/finalize", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const orderId = parseInt(req.params.id);
  const { method } = req.body;
  if (isNaN(orderId) || !method) {
    res.status(400).json({ error: "Método de pagamento obrigatório" });
    return;
  }

  const [order] = await db
    .select()
    .from(ordersTable)
    .where(and(eq(ordersTable.id, orderId), eq(ordersTable.tenantId, req.tenantId!), eq(ordersTable.type, "delivery")));

  if (!order) {
    res.status(404).json({ error: "Pedido não encontrado" });
    return;
  }

  const total = parseFloat(order.total as unknown as string);

  // Fetch items for history snapshot
  const items = await db
    .select()
    .from(orderItemsTable)
    .where(eq(orderItemsTable.orderId, orderId));

  // Create payment record
  await db.insert(paymentsTable).values({
    tenantId: req.tenantId!,
    orderId,
    amount: total.toFixed(2),
    method,
  });

  // Mark order as finalizado
  await db.update(ordersTable).set({ status: "finalizado" }).where(eq(ordersTable.id, orderId));

  // Save to order history and increment customer count
  if (order.deliveryCustomerId) {
    // Insert history record
    await db.insert(deliveryOrderHistoryTable).values({
      tenantId: req.tenantId!,
      customerId: order.deliveryCustomerId,
      orderId,
      items: JSON.stringify(
        items.map((i) => ({
          productName: i.productName,
          quantity: i.quantity,
          unitPrice: parseFloat(i.unitPrice as unknown as string),
        }))
      ),
      total: total.toFixed(2),
      deliveryFee: order.deliveryFee ? parseFloat(order.deliveryFee as unknown as string).toFixed(2) : null,
      paymentMethod: method,
    });

    // Keep only the last MAX_HISTORY records — delete older ones
    const allHistory = await db
      .select({ id: deliveryOrderHistoryTable.id })
      .from(deliveryOrderHistoryTable)
      .where(eq(deliveryOrderHistoryTable.customerId, order.deliveryCustomerId))
      .orderBy(desc(deliveryOrderHistoryTable.createdAt));

    if (allHistory.length > MAX_HISTORY) {
      const toDelete = allHistory.slice(MAX_HISTORY).map((h) => h.id);
      for (const hid of toDelete) {
        await db.delete(deliveryOrderHistoryTable).where(eq(deliveryOrderHistoryTable.id, hid));
      }
    }

    // Increment order count
    await db
      .update(deliveryCustomersTable)
      .set({ orderCount: sql`${deliveryCustomersTable.orderCount} + 1` })
      .where(eq(deliveryCustomersTable.id, order.deliveryCustomerId));
  }

  broadcast(req.tenantId!, { type: "delivery:finalized", orderId });
  res.json({ success: true });
});

export default router;
