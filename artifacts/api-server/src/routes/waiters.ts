import { Router, type IRouter } from "express";
import { eq, and, sql, ne } from "drizzle-orm";
import { db, waitersTable, ordersTable, orderItemsTable, tablesTable } from "@workspace/db";
import { requireAuth, type AuthenticatedRequest } from "../middlewares/auth";
import { hashPassword } from "../lib/auth";
import {
  CreateWaiterBody,
  DeleteWaiterParams,
} from "@workspace/api-zod";

const router: IRouter = Router();

const PICKUP_THRESHOLD = 80;
const SERVICE_FEE_RATE = 0.10;

router.get("/waiters", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const waiters = await db
    .select({ id: waitersTable.id, tenantId: waitersTable.tenantId, name: waitersTable.name, createdAt: waitersTable.createdAt })
    .from(waitersTable)
    .where(eq(waitersTable.tenantId, req.tenantId!))
    .orderBy(waitersTable.name);

  res.json(waiters);
});

router.get("/waiters/service-fee-report", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const tenantId = req.tenantId!;

  const items = await db
    .select({
      waiterId: ordersTable.waiterId,
      waiterName: waitersTable.name,
      quantity: orderItemsTable.quantity,
      unitPrice: orderItemsTable.unitPrice,
      tableNumber: tablesTable.number,
    })
    .from(orderItemsTable)
    .innerJoin(ordersTable, eq(orderItemsTable.orderId, ordersTable.id))
    .innerJoin(waitersTable, eq(ordersTable.waiterId, waitersTable.id))
    .innerJoin(tablesTable, eq(ordersTable.tableId, tablesTable.id))
    .where(
      and(
        eq(ordersTable.tenantId, tenantId),
        eq(ordersTable.type, "table"),
        eq(ordersTable.status, "finalizado"),
        sql`${tablesTable.number} <= ${PICKUP_THRESHOLD}`
      )
    );

  const waiterMap = new Map<number, {
    waiterId: number;
    waiterName: string;
    totalSold: number;
    serviceFee: number;
  }>();

  let grandTotalSold = 0;

  for (const item of items) {
    if (!item.waiterId) continue;
    const lineTotal = item.quantity * parseFloat(item.unitPrice as unknown as string);
    grandTotalSold += lineTotal;

    const existing = waiterMap.get(item.waiterId) ?? {
      waiterId: item.waiterId,
      waiterName: item.waiterName,
      totalSold: 0,
      serviceFee: 0,
    };
    existing.totalSold += lineTotal;
    existing.serviceFee = existing.totalSold * SERVICE_FEE_RATE;
    waiterMap.set(item.waiterId, existing);
  }

  const waiters = Array.from(waiterMap.values())
    .sort((a, b) => b.totalSold - a.totalSold);

  res.json({
    waiters,
    grandTotalSold,
    grandServiceFee: grandTotalSold * SERVICE_FEE_RATE,
  });
});

router.post("/waiters", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const parsed = CreateWaiterBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [waiter] = await db
    .insert(waitersTable)
    .values({
      tenantId: req.tenantId!,
      name: parsed.data.name,
      passwordHash: hashPassword(parsed.data.password),
    })
    .returning();

  res.status(201).json({ id: waiter.id, tenantId: waiter.tenantId, name: waiter.name, createdAt: waiter.createdAt });
});

router.delete("/waiters/:waiterId", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const params = DeleteWaiterParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  await db.delete(waitersTable).where(eq(waitersTable.id, params.data.waiterId));
  res.sendStatus(204);
});

export default router;
