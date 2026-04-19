import { Router, type IRouter } from "express";
import { eq, and, sql, inArray } from "drizzle-orm";
import { db, ordersTable, orderItemsTable, productsTable, tablesTable, waitersTable, tenantsTable, paymentsTable, dailyReportsTable, printerConfigsTable } from "@workspace/db";
import { requireAuth, type AuthenticatedRequest } from "../middlewares/auth";
import { broadcast } from "../lib/ws";
import { sendToPrinterSilent } from "../lib/tcp-printer";
import { buildOrderTicket, buildFechamentoTicket } from "../lib/escpos";
import {
  CreateOrderBody,
  ListOrdersQueryParams,
  GetOrderParams,
  UpdateOrderStatusParams,
  UpdateOrderStatusBody,
} from "@workspace/api-zod";

const router: IRouter = Router();

async function getOrderWithItems(orderId: number) {
  const [order] = await db.select().from(ordersTable).where(eq(ordersTable.id, orderId));
  if (!order) return null;

  const items = await db.select().from(orderItemsTable).where(eq(orderItemsTable.orderId, orderId));

  let tableNumber: number | null = null;
  if (order.tableId) {
    const [table] = await db.select().from(tablesTable).where(eq(tablesTable.id, order.tableId));
    tableNumber = table?.number ?? null;
  }

  let waiterName: string | null = null;
  if (order.waiterId) {
    const [waiter] = await db.select().from(waitersTable).where(eq(waitersTable.id, order.waiterId));
    waiterName = waiter?.name ?? null;
  }

  return {
    ...order,
    total: parseFloat(order.total as unknown as string),
    tableNumber,
    waiterName,
    items: items.map((item) => ({
      ...item,
      unitPrice: parseFloat(item.unitPrice as unknown as string),
    })),
  };
}

router.get("/orders", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const qp = ListOrdersQueryParams.safeParse(req.query);
  const status = qp.success ? qp.data.status ?? null : null;
  const tableId = qp.success ? qp.data.tableId ?? null : null;

  const conditions: ReturnType<typeof eq>[] = [eq(ordersTable.tenantId, req.tenantId!)];
  if (status) conditions.push(eq(ordersTable.status, status));
  if (tableId) conditions.push(eq(ordersTable.tableId, tableId));

  const orders = await db
    .select()
    .from(ordersTable)
    .where(and(...conditions))
    .orderBy(sql`${ordersTable.createdAt} DESC`);

  const ordersWithItems = await Promise.all(orders.map((o) => getOrderWithItems(o.id)));
  res.json(ordersWithItems.filter(Boolean));
});

router.post("/orders", async (req, res): Promise<void> => {
  const parsed = CreateOrderBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { tenantSlug, tableId, waiterId, customerName, items } = parsed.data;

  const [tenant] = await db.select().from(tenantsTable).where(eq(tenantsTable.slug, tenantSlug));
  if (!tenant) {
    res.status(404).json({ error: "Restaurant not found" });
    return;
  }

  // Fetch products
  const productIds = items.map((i) => i.productId);
  const products = await db
    .select()
    .from(productsTable)
    .where(and(eq(productsTable.tenantId, tenant.id)));

  const productMap = new Map(products.map((p) => [p.id, p]));

  let total = 0;
  const itemValues: {
    orderId: number;
    productId: number;
    productName: string;
    quantity: number;
    unitPrice: string;
    notes: string | null;
    printSector: string | null;
  }[] = [];

  for (const item of items) {
    const product = productMap.get(item.productId);
    if (!product) {
      res.status(400).json({ error: `Product ${item.productId} not found` });
      return;
    }
    const unitPrice = parseFloat(product.price as unknown as string);
    total += unitPrice * item.quantity;
    itemValues.push({
      orderId: 0,
      productId: item.productId,
      productName: product.name,
      quantity: item.quantity,
      unitPrice: String(unitPrice),
      notes: item.notes ?? null,
      printSector: product.printSector ?? null,
    });
  }

  const [order] = await db
    .insert(ordersTable)
    .values({
      tenantId: tenant.id,
      tableId: tableId ?? null,
      waiterId: waiterId ?? null,
      customerName: customerName ?? null,
      status: "novo",
      total: String(total),
    })
    .returning();

  await db.insert(orderItemsTable).values(itemValues.map((v) => ({ ...v, orderId: order.id })));

  const fullOrder = await getOrderWithItems(order.id);

  // Broadcast to WebSocket clients
  broadcast(tenant.id, { type: "order:new", order: fullOrder });

  // TCP direct printing — fire and forget (don't block response)
  printOrderByTcp(tenant.id, tenant.name, fullOrder).catch(err =>
    console.error("[tcp-print] Error during order printing:", err)
  );

  res.status(201).json(fullOrder);
});

async function printOrderByTcp(
  tenantId: number,
  tenantName: string,
  order: NonNullable<Awaited<ReturnType<typeof getOrderWithItems>>>
) {
  const printers = await db
    .select()
    .from(printerConfigsTable)
    .where(eq(printerConfigsTable.tenantId, tenantId));

  const printerMap = new Map(printers.filter(p => p.ipAddress).map(p => [p.key, p]));
  if (printerMap.size === 0) return;

  // Group items by sector
  const bySector = new Map<string, typeof order.items>();
  for (const item of order.items) {
    const sector = item.printSector ?? "caixa";
    if (!bySector.has(sector)) bySector.set(sector, []);
    bySector.get(sector)!.push(item);
  }

  for (const [sectorKey, items] of bySector) {
    const printer = printerMap.get(sectorKey);
    if (!printer || !printer.ipAddress) continue;

    const ticket = buildOrderTicket({
      tenantName,
      sectorLabel: printer.label,
      sectorEmoji: printer.emoji,
      orderNumber: order.id,
      tableNumber: order.tableNumber,
      waiterName: order.waiterName,
      customerName: order.customerName,
      items: items.map(i => ({
        productName: i.productName,
        quantity: i.quantity,
        notes: i.notes,
      })),
      createdAt: new Date(order.createdAt),
    });

    sendToPrinterSilent(printer.ipAddress, printer.port ?? 9100, ticket, printer.label);
  }
}

router.get("/orders/:orderId", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const params = GetOrderParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const order = await getOrderWithItems(params.data.orderId);
  if (!order) {
    res.status(404).json({ error: "Order not found" });
    return;
  }

  res.json(order);
});

router.patch("/orders/:orderId/status", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const params = UpdateOrderStatusParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const parsed = UpdateOrderStatusBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [order] = await db
    .update(ordersTable)
    .set({ status: parsed.data.status, updatedAt: new Date() })
    .where(eq(ordersTable.id, params.data.orderId))
    .returning();

  if (!order) {
    res.status(404).json({ error: "Order not found" });
    return;
  }

  const fullOrder = await getOrderWithItems(order.id);

  // Broadcast status update
  broadcast(req.tenantId!, { type: "order:updated", order: fullOrder });

  res.json(fullOrder);
});

router.post("/orders/:orderId/ring", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const orderId = parseInt(req.params.orderId);
  if (isNaN(orderId)) {
    res.status(400).json({ error: "Invalid order ID" });
    return;
  }

  const order = await getOrderWithItems(orderId);
  if (!order || order.tenantId !== req.tenantId) {
    res.status(404).json({ error: "Order not found" });
    return;
  }

  broadcast(req.tenantId!, { type: "order:bell", order });
  res.json({ success: true });
});

router.delete("/orders/all", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const orders = await db
    .select({ id: ordersTable.id })
    .from(ordersTable)
    .where(and(eq(ordersTable.tenantId, req.tenantId!), eq(ordersTable.status, "finalizado")));

  const orderIds = orders.map(o => o.id);

  if (orderIds.length > 0) {
    await db.delete(paymentsTable).where(inArray(paymentsTable.orderId, orderIds));
    await db.delete(orderItemsTable).where(inArray(orderItemsTable.orderId, orderIds));
    await db.delete(ordersTable).where(inArray(ordersTable.id, orderIds));
  }

  broadcast(req.tenantId!, { type: "orders:cleared" });
  res.json({ success: true, deleted: orderIds.length });
});

router.post("/caixa/fechamento/print", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const { fechamento } = req.body;
  if (!fechamento) {
    res.status(400).json({ error: "fechamento data required" });
    return;
  }

  const tenantId = req.tenantId!;

  // Save daily report BEFORE deleting any data
  const today = new Date().toISOString().slice(0, 10);
  const revenueByMethod: Record<string, number> = {};
  let totalRevenue = 0;

  if (fechamento.totals && typeof fechamento.totals === "object") {
    for (const [method, val] of Object.entries(fechamento.totals)) {
      const amount = typeof val === "number" ? val : parseFloat(String(val));
      revenueByMethod[method] = amount;
      totalRevenue += amount;
    }
  } else if (typeof fechamento.grand === "number") {
    totalRevenue = fechamento.grand;
  }

  // Capture top products from current order_items before delete
  const items = await db
    .select({
      productId: orderItemsTable.productId,
      productName: orderItemsTable.productName,
      quantity: orderItemsTable.quantity,
      unitPrice: orderItemsTable.unitPrice,
    })
    .from(orderItemsTable)
    .innerJoin(ordersTable, eq(orderItemsTable.orderId, ordersTable.id))
    .where(and(eq(ordersTable.tenantId, tenantId), eq(ordersTable.status, "finalizado")));

  const productMap = new Map<number, { productId: number; productName: string; totalSold: number; totalRevenue: number }>();
  for (const item of items) {
    const existing = productMap.get(item.productId) ?? { productId: item.productId, productName: item.productName, totalSold: 0, totalRevenue: 0 };
    existing.totalSold += item.quantity;
    existing.totalRevenue += parseFloat(item.unitPrice as unknown as string) * item.quantity;
    productMap.set(item.productId, existing);
  }
  const topProducts = Array.from(productMap.values()).sort((a, b) => b.totalSold - a.totalSold).slice(0, 20);

  const finalizedOrdersCount = typeof fechamento.count === "number" ? fechamento.count : 0;

  await db.insert(dailyReportsTable).values({
    tenantId,
    date: today,
    periodLabel: fechamento.period ?? "Hoje",
    totalRevenue: totalRevenue.toFixed(2),
    totalOrders: finalizedOrdersCount,
    revenueByMethod,
    topProducts,
    serviceFeeTotal: "0",
  });

  // Now delete all finalized orders and their associated payments/items
  const finalizedOrders = await db
    .select({ id: ordersTable.id })
    .from(ordersTable)
    .where(and(eq(ordersTable.tenantId, tenantId), eq(ordersTable.status, "finalizado")));

  const finalizedIds = finalizedOrders.map(o => o.id);

  if (finalizedIds.length > 0) {
    await db.delete(paymentsTable).where(inArray(paymentsTable.orderId, finalizedIds));
    await db.delete(orderItemsTable).where(inArray(orderItemsTable.orderId, finalizedIds));
    await db.delete(ordersTable).where(inArray(ordersTable.id, finalizedIds));
  }

  broadcast(tenantId, { type: "caixa:fechamento", fechamento });
  if (finalizedIds.length > 0) {
    broadcast(tenantId, { type: "orders:cleared" });
  }

  // Print fechamento via TCP to the "caixa" printer if configured
  printFechamentoByTcp(tenantId, fechamento).catch(err =>
    console.error("[tcp-print] Error printing fechamento:", err)
  );

  res.json({ success: true, clearedOrders: finalizedIds.length });
});

async function printFechamentoByTcp(tenantId: number, fechamento: Record<string, unknown>) {
  const printers = await db
    .select()
    .from(printerConfigsTable)
    .where(eq(printerConfigsTable.tenantId, tenantId));

  const caixaPrinter = printers.find(p => p.key === "caixa" && p.ipAddress);
  if (!caixaPrinter || !caixaPrinter.ipAddress) return;

  const [tenant] = await db.select().from(tenantsTable).where(eq(tenantsTable.id, tenantId));

  const totals: Record<string, number> = {};
  if (fechamento.totals && typeof fechamento.totals === "object") {
    for (const [k, v] of Object.entries(fechamento.totals as Record<string, unknown>)) {
      totals[k] = typeof v === "number" ? v : parseFloat(String(v));
    }
  }

  const grandTotal = Object.values(totals).reduce((a, b) => a + b, 0) || Number(fechamento.grand) || 0;

  const ticket = buildFechamentoTicket({
    tenantName: tenant?.name ?? "Restaurante",
    period: String(fechamento.period ?? "Hoje"),
    totals,
    grandTotal,
    orderCount: typeof fechamento.count === "number" ? fechamento.count : 0,
    generatedAt: new Date(),
  });

  sendToPrinterSilent(caixaPrinter.ipAddress, caixaPrinter.port ?? 9100, ticket, "Caixa");
}

router.delete("/orders/:orderId", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const orderId = parseInt(req.params.orderId);
  if (isNaN(orderId)) {
    res.status(400).json({ error: "Invalid order ID" });
    return;
  }

  const [order] = await db
    .update(ordersTable)
    .set({ status: "cancelado", updatedAt: new Date() })
    .where(and(eq(ordersTable.id, orderId), eq(ordersTable.tenantId, req.tenantId!)))
    .returning();

  if (!order) {
    res.status(404).json({ error: "Order not found" });
    return;
  }

  const fullOrder = await getOrderWithItems(order.id);
  broadcast(req.tenantId!, { type: "order:updated", order: fullOrder });
  res.json(fullOrder);
});

export default router;
