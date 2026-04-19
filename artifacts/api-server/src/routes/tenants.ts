import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, tenantsTable, usersTable, allowedEmailsTable, registrationRequestsTable, tablesTable } from "@workspace/db";
import { hashPassword } from "../lib/auth";
import { requireAuth, type AuthenticatedRequest } from "../middlewares/auth";
import { sendEmailNotification, sendWhatsAppNotification } from "../lib/notifications";
import {
  CreateTenantBody,
  UpdateTenantBody,
  GetTenantParams,
  UpdateTenantParams,
} from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/tenants", requireAuth, async (_req, res): Promise<void> => {
  const tenants = await db.select().from(tenantsTable).orderBy(tenantsTable.id);
  res.json(tenants);
});

// Submit a registration request (all registrations now go through master approval)
router.post("/tenants/request-access", async (req, res): Promise<void> => {
  const { name, email, restaurantName, phone, cnpj, address, message } = req.body;

  if (!name || !email || !restaurantName || !phone || !cnpj || !address) {
    res.status(400).json({ error: "Nome, e-mail, nome do restaurante, telefone, CNPJ e endereço são obrigatórios." });
    return;
  }

  const normalizedEmail = email.toLowerCase().trim();

  // Check for duplicate pending request
  const [existing] = await db
    .select()
    .from(registrationRequestsTable)
    .where(eq(registrationRequestsTable.email, normalizedEmail));

  if (existing) {
    res.json({ duplicate: true, requestId: existing.id });
    return;
  }

  const [request] = await db
    .insert(registrationRequestsTable)
    .values({
      name,
      email: normalizedEmail,
      restaurantName,
      phone,
      cnpj,
      address,
      message: message || null,
    })
    .returning();

  // Send notifications (fire-and-forget)
  sendEmailNotification(request).catch(() => {});
  sendWhatsAppNotification(request).catch(() => {});

  res.status(201).json({ success: true, requestId: request.id });
});

router.post("/tenants", async (req, res): Promise<void> => {
  const parsed = CreateTenantBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { name, slug, phone, address, adminEmail, adminPassword } = parsed.data;

  // Check if email is in the allowed list
  const [allowed] = await db
    .select()
    .from(allowedEmailsTable)
    .where(eq(allowedEmailsTable.email, adminEmail.toLowerCase().trim()));

  if (!allowed) {
    res.status(403).json({ error: "Email not authorized. Please request access first." });
    return;
  }

  const existing = await db.select().from(tenantsTable).where(eq(tenantsTable.slug, slug));
  if (existing.length > 0) {
    res.status(400).json({ error: "Slug already in use" });
    return;
  }

  const [tenant] = await db.insert(tenantsTable).values({ name, slug, phone, address }).returning();

  await db.insert(usersTable).values({
    tenantId: tenant.id,
    email: adminEmail,
    passwordHash: hashPassword(adminPassword),
    name: "Admin",
    role: "admin",
  });

  // Auto-generate 50 tables for the new restaurant
  const defaultTables = Array.from({ length: 50 }, (_, i) => ({
    tenantId: tenant.id,
    number: i + 1,
    chargeServiceFee: true,
  }));
  await db.insert(tablesTable).values(defaultTables);

  res.status(201).json(tenant);
});

router.get("/tenants/:tenantId", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const params = GetTenantParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [tenant] = await db.select().from(tenantsTable).where(eq(tenantsTable.id, params.data.tenantId));
  if (!tenant) {
    res.status(404).json({ error: "Tenant not found" });
    return;
  }

  res.json(tenant);
});

router.patch("/tenants/:tenantId", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const params = UpdateTenantParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const parsed = UpdateTenantBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const updateData: Record<string, unknown> = {};
  if (parsed.data.name != null) updateData.name = parsed.data.name;
  if (parsed.data.phone != null) updateData.phone = parsed.data.phone;
  if (parsed.data.address != null) updateData.address = parsed.data.address;
  if (parsed.data.active != null) updateData.active = parsed.data.active;

  const [tenant] = await db
    .update(tenantsTable)
    .set(updateData)
    .where(eq(tenantsTable.id, params.data.tenantId))
    .returning();

  if (!tenant) {
    res.status(404).json({ error: "Tenant not found" });
    return;
  }

  res.json(tenant);
});

router.get("/branding", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const [tenant] = await db.select().from(tenantsTable).where(eq(tenantsTable.id, req.tenantId!));
  if (!tenant) { res.status(404).json({ error: "Not found" }); return; }
  res.json({
    logoUrl: tenant.logoUrl ?? null,
    menuWatermark: tenant.menuWatermark ?? tenant.name,
    logoSize: tenant.logoSize ?? "md",
  });
});

router.put("/branding", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const body = z.object({
    logoUrl: z.string().nullable().optional(),
    menuWatermark: z.string().optional(),
    logoSize: z.enum(["sm", "md", "lg", "xl"]).optional(),
  }).safeParse(req.body);

  if (!body.success) { res.status(400).json({ error: body.error.message }); return; }

  const updateData: Record<string, unknown> = { updatedAt: new Date() };
  if (body.data.logoUrl !== undefined) updateData.logoUrl = body.data.logoUrl;
  if (body.data.menuWatermark !== undefined) updateData.menuWatermark = body.data.menuWatermark;
  if (body.data.logoSize !== undefined) updateData.logoSize = body.data.logoSize;

  const [tenant] = await db.update(tenantsTable).set(updateData).where(eq(tenantsTable.id, req.tenantId!)).returning();
  res.json({
    logoUrl: tenant.logoUrl ?? null,
    menuWatermark: tenant.menuWatermark ?? tenant.name,
    logoSize: tenant.logoSize ?? "md",
  });
});

export default router;
