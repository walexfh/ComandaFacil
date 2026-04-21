import { Router, type IRouter } from "express";
import { eq, and } from "drizzle-orm";
import { db, printerConfigsTable } from "@workspace/db";
import { requireAuth, type AuthenticatedRequest } from "../middlewares/auth";
import { sendToPrinter } from "../lib/tcp-printer";
import { buildOrderTicket } from "../lib/escpos";
import archiver from "archiver";
import path from "path";
import fs from "fs";

const router: IRouter = Router();

const DEFAULT_SECTORS = [
  { key: "cozinha", label: "Cozinha", emoji: "🍳" },
  { key: "bar", label: "Bar", emoji: "🍺" },
  { key: "caixa", label: "Caixa", emoji: "🧾" },
  { key: "saladas", label: "Saladas", emoji: "🥗" },
  { key: "porcoes", label: "Porções", emoji: "🍟" },
];

async function ensureSectors(tenantId: number) {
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

  return configs;
}

router.get("/printers", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const configs = await ensureSectors(req.tenantId!);
  res.json(configs);
});

router.put("/printers/:id", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const tenantId = req.tenantId!;
  const id = parseInt(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid ID" }); return; }

  const { label, emoji, ipAddress, port } = req.body;
  if (!label || typeof label !== "string" || !label.trim()) {
    res.status(400).json({ error: "label is required" }); return;
  }

  const updateData: Partial<{ label: string; emoji: string; ipAddress: string | null; port: number }> = {
    label: label.trim(),
    emoji: emoji ?? "🖨️",
  };

  if (ipAddress !== undefined) {
    updateData.ipAddress = ipAddress ? String(ipAddress).trim() || null : null;
  }
  if (port !== undefined) {
    const p = parseInt(port);
    updateData.port = isNaN(p) ? 9100 : Math.max(1, Math.min(65535, p));
  }

  const [updated] = await db
    .update(printerConfigsTable)
    .set(updateData)
    .where(and(eq(printerConfigsTable.id, id), eq(printerConfigsTable.tenantId, tenantId)))
    .returning();

  if (!updated) { res.status(404).json({ error: "Printer not found" }); return; }
  res.json(updated);
});

router.post("/printers/:id/test", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const tenantId = req.tenantId!;
  const id = parseInt(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid ID" }); return; }

  const [printer] = await db
    .select()
    .from(printerConfigsTable)
    .where(and(eq(printerConfigsTable.id, id), eq(printerConfigsTable.tenantId, tenantId)));

  if (!printer) { res.status(404).json({ error: "Printer not found" }); return; }
  if (!printer.ipAddress) { res.status(400).json({ error: "IP não configurado nesta impressora" }); return; }

  const testTicket = buildOrderTicket({
    tenantName: "WFoods ComandaFácil",
    sectorLabel: printer.label,
    sectorEmoji: printer.emoji,
    orderNumber: 0,
    tableNumber: null,
    waiterName: "Teste",
    items: [{ productName: "Impressão de teste", quantity: 1, notes: "Configuração OK" }],
    createdAt: new Date(),
  });

  try {
    await sendToPrinter(printer.ipAddress, printer.port ?? 9100, testTicket, printer.label);
    res.json({ success: true, message: `Teste enviado para ${printer.ipAddress}:${printer.port ?? 9100}` });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    res.status(502).json({ error: `Falha ao conectar: ${msg}` });
  }
});

router.get("/printers/bridge/download", requireAuth, async (_req, res): Promise<void> => {
  // Locate the printer-bridge folder relative to workspace root
  const candidates = [
    path.resolve(process.cwd(), "../../tools/printer-bridge"),
    path.resolve(process.cwd(), "../../../tools/printer-bridge"),
    path.resolve(process.cwd(), "tools/printer-bridge"),
    "/home/runner/workspace/tools/printer-bridge",
  ];

  const bridgeDir = candidates.find(p => fs.existsSync(p));

  if (!bridgeDir) {
    res.status(404).json({ error: "Bridge files not found on server" });
    return;
  }

  res.setHeader("Content-Type", "application/zip");
  res.setHeader("Content-Disposition", 'attachment; filename="wfoods-printer-bridge.zip"');

  const archive = archiver("zip", { zlib: { level: 9 } });
  archive.on("error", (err) => { res.status(500).json({ error: err.message }); });
  archive.pipe(res);

  // Add all files from bridge dir, excluding node_modules and logs
  archive.glob("**/*", {
    cwd: bridgeDir,
    ignore: ["node_modules/**", "logs/**", "config.json"],
  });

  await archive.finalize();
});

export default router;
