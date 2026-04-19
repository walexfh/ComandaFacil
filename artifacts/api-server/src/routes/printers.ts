import { Router, type IRouter } from "express";
import { eq, and } from "drizzle-orm";
import { db, printerConfigsTable } from "@workspace/db";
import { requireAuth, type AuthenticatedRequest } from "../middlewares/auth";

const router: IRouter = Router();

const DEFAULT_SECTORS = [
  { key: "cozinha", label: "Cozinha", emoji: "🍳" },
  { key: "bar", label: "Bar", emoji: "🍺" },
  { key: "caixa", label: "Caixa", emoji: "🧾" },
  { key: "saladas", label: "Saladas", emoji: "🥗" },
  { key: "porcoes", label: "Porções", emoji: "🍟" },
];

router.get("/printers", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const tenantId = req.tenantId!;

  let configs = await db
    .select()
    .from(printerConfigsTable)
    .where(eq(printerConfigsTable.tenantId, tenantId));

  const existingKeys = new Set(configs.map(c => c.key));
  const missingSectors = DEFAULT_SECTORS.filter(s => !existingKeys.has(s.key));

  if (missingSectors.length > 0) {
    await db.insert(printerConfigsTable).values(
      missingSectors.map(s => ({
        tenantId,
        key: s.key,
        label: s.label,
        emoji: s.emoji,
        isDefault: true,
      }))
    );
    configs = await db
      .select()
      .from(printerConfigsTable)
      .where(eq(printerConfigsTable.tenantId, tenantId));
  }

  res.json(configs);
});

router.post("/printers", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const tenantId = req.tenantId!;
  const { label, emoji } = req.body;

  if (!label || typeof label !== "string" || !label.trim()) {
    res.status(400).json({ error: "label is required" });
    return;
  }

  const cleanLabel = label.trim();
  const key = cleanLabel
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

  const existing = await db
    .select()
    .from(printerConfigsTable)
    .where(and(eq(printerConfigsTable.tenantId, tenantId), eq(printerConfigsTable.key, key)));

  if (existing.length > 0) {
    res.status(409).json({ error: "A printer with this key already exists" });
    return;
  }

  const [created] = await db
    .insert(printerConfigsTable)
    .values({ tenantId, key, label: cleanLabel, emoji: emoji ?? "🖨️", isDefault: false })
    .returning();

  res.status(201).json(created);
});

router.put("/printers/:id", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const tenantId = req.tenantId!;
  const id = parseInt(req.params.id);
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid ID" });
    return;
  }

  const { label, emoji } = req.body;
  if (!label || typeof label !== "string" || !label.trim()) {
    res.status(400).json({ error: "label is required" });
    return;
  }

  const [updated] = await db
    .update(printerConfigsTable)
    .set({ label: label.trim(), emoji: emoji ?? "🖨️" })
    .where(and(eq(printerConfigsTable.id, id), eq(printerConfigsTable.tenantId, tenantId)))
    .returning();

  if (!updated) {
    res.status(404).json({ error: "Printer not found" });
    return;
  }

  res.json(updated);
});

router.delete("/printers/:id", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const tenantId = req.tenantId!;
  const id = parseInt(req.params.id);
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid ID" });
    return;
  }

  const [printer] = await db
    .select()
    .from(printerConfigsTable)
    .where(and(eq(printerConfigsTable.id, id), eq(printerConfigsTable.tenantId, tenantId)));

  if (!printer) {
    res.status(404).json({ error: "Printer not found" });
    return;
  }

  if (printer.isDefault) {
    res.status(403).json({ error: "Default printers cannot be deleted" });
    return;
  }

  await db
    .delete(printerConfigsTable)
    .where(and(eq(printerConfigsTable.id, id), eq(printerConfigsTable.tenantId, tenantId)));

  res.json({ success: true });
});

export default router;
