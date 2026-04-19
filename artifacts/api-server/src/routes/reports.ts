import { Router, type IRouter } from "express";
import { eq, and, gte, lte, desc, orderBy } from "drizzle-orm";
import { db, dailyReportsTable } from "@workspace/db";
import { requireAuth, type AuthenticatedRequest } from "../middlewares/auth";

const router: IRouter = Router();

router.get("/reports/daily", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const tenantId = req.tenantId!;
  const days = Math.min(parseInt(req.query.days as string || "365", 10), 365);

  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - days);
  const cutoffDate = cutoff.toISOString().slice(0, 10);

  const reports = await db
    .select()
    .from(dailyReportsTable)
    .where(and(
      eq(dailyReportsTable.tenantId, tenantId),
      gte(dailyReportsTable.date, cutoffDate)
    ))
    .orderBy(desc(dailyReportsTable.closedAt));

  res.json(reports.map(r => ({
    id: r.id,
    date: r.date,
    closedAt: r.closedAt,
    periodLabel: r.periodLabel,
    totalRevenue: parseFloat(r.totalRevenue as unknown as string),
    totalOrders: r.totalOrders,
    revenueByMethod: r.revenueByMethod ?? {},
    topProducts: r.topProducts ?? [],
    serviceFeeTotal: parseFloat(r.serviceFeeTotal as unknown as string),
    notes: r.notes,
  })));
});

router.delete("/reports/daily/:id", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const tenantId = req.tenantId!;
  const id = parseInt(req.params.id);
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid ID" });
    return;
  }

  await db
    .delete(dailyReportsTable)
    .where(and(eq(dailyReportsTable.id, id), eq(dailyReportsTable.tenantId, tenantId)));

  res.json({ success: true });
});

export default router;
