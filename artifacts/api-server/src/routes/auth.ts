import { Router, type IRouter } from "express";
import { eq, and } from "drizzle-orm";
import { db, tenantsTable, usersTable, waitersTable } from "@workspace/db";
import { hashPassword, verifyPassword, generateToken } from "../lib/auth";
import { requireAuth, type AuthenticatedRequest } from "../middlewares/auth";
import {
  AdminLoginBody,
  WaiterLoginBody,
} from "@workspace/api-zod";
import { Resend } from "resend";
import crypto from "crypto";

const router: IRouter = Router();

const resend = process.env["RESEND_API_KEY"]
  ? new Resend(process.env["RESEND_API_KEY"])
  : null;

router.post("/auth/admin/login", async (req, res): Promise<void> => {
  const parsed = AdminLoginBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { email, password, tenantSlug } = parsed.data;

  const [tenant] = await db.select().from(tenantsTable).where(eq(tenantsTable.slug, tenantSlug));
  if (!tenant) {
    res.status(401).json({ error: "Restaurante não encontrado" });
    return;
  }

  const [user] = await db
    .select()
    .from(usersTable)
    .where(and(eq(usersTable.email, email), eq(usersTable.tenantId, tenant.id)));

  if (!user || !verifyPassword(password, user.passwordHash)) {
    res.status(401).json({ error: "Credenciais inválidas" });
    return;
  }

  const token = generateToken(user.id, tenant.id, "admin");

  res.json({
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: "admin",
      tenantId: tenant.id,
      tenantSlug: tenant.slug,
      tenantName: tenant.name,
    },
  });
});

router.post("/auth/waiter/login", async (req, res): Promise<void> => {
  const parsed = WaiterLoginBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { name, password, tenantSlug } = parsed.data;

  const [tenant] = await db.select().from(tenantsTable).where(eq(tenantsTable.slug, tenantSlug));
  if (!tenant) {
    res.status(401).json({ error: "Restaurante não encontrado" });
    return;
  }

  const [waiter] = await db
    .select()
    .from(waitersTable)
    .where(and(eq(waitersTable.name, name), eq(waitersTable.tenantId, tenant.id)));

  if (!waiter || !verifyPassword(password, waiter.passwordHash)) {
    res.status(401).json({ error: "Credenciais inválidas" });
    return;
  }

  const token = generateToken(waiter.id, tenant.id, "waiter");

  res.json({
    token,
    user: {
      id: waiter.id,
      name: waiter.name,
      email: null,
      role: "waiter",
      tenantId: tenant.id,
      tenantSlug: tenant.slug,
      tenantName: tenant.name,
    },
  });
});

router.get("/auth/me", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const { userId, tenantId, role } = req;

  const [tenant] = await db.select().from(tenantsTable).where(eq(tenantsTable.id, tenantId!));
  if (!tenant) {
    res.status(401).json({ error: "Tenant not found" });
    return;
  }

  if (role === "admin") {
    const [user] = await db.select().from(usersTable).where(eq(usersTable.id, userId!));
    if (!user) {
      res.status(401).json({ error: "User not found" });
      return;
    }
    res.json({
      id: user.id,
      name: user.name,
      email: user.email,
      role: "admin",
      tenantId: tenant.id,
      tenantSlug: tenant.slug,
      tenantName: tenant.name,
    });
  } else {
    const [waiter] = await db.select().from(waitersTable).where(eq(waitersTable.id, userId!));
    if (!waiter) {
      res.status(401).json({ error: "Waiter not found" });
      return;
    }
    res.json({
      id: waiter.id,
      name: waiter.name,
      email: null,
      role: "waiter",
      tenantId: tenant.id,
      tenantSlug: tenant.slug,
      tenantName: tenant.name,
    });
  }
});

router.post("/auth/logout", (_req, res): void => {
  res.json({ success: true });
});

// ── Forgot Password ──────────────────────────────────────────────────────────

router.post("/auth/forgot-password", async (req, res): Promise<void> => {
  const { email, tenantSlug } = req.body as { email?: string; tenantSlug?: string };

  if (!email || !tenantSlug) {
    res.status(400).json({ error: "E-mail e identificador do restaurante são obrigatórios." });
    return;
  }

  const [tenant] = await db.select().from(tenantsTable).where(eq(tenantsTable.slug, tenantSlug));
  if (!tenant) {
    res.json({ success: true });
    return;
  }

  const [user] = await db
    .select()
    .from(usersTable)
    .where(and(eq(usersTable.email, email.toLowerCase().trim()), eq(usersTable.tenantId, tenant.id)));

  if (!user) {
    res.json({ success: true });
    return;
  }

  const token = crypto.randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

  await db
    .update(usersTable)
    .set({ resetToken: token, resetTokenExpiresAt: expiresAt })
    .where(eq(usersTable.id, user.id));

  const baseUrl = process.env["APP_BASE_URL"] ?? `https://${process.env["REPLIT_DEV_DOMAIN"] ?? "localhost"}`;
  const resetUrl = `${baseUrl}/login/admin/nova-senha?token=${token}&slug=${tenantSlug}`;

  if (resend) {
    await resend.emails.send({
      from: "WFoods ComandaFácil <noreply@wfoods.app>",
      to: user.email,
      subject: "Recuperação de senha — WFoods ComandaFácil",
      html: `
        <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto; padding: 24px;">
          <h2 style="color: #166534;">🍽️ WFoods ComandaFácil</h2>
          <p>Olá, ${user.name}!</p>
          <p>Recebemos uma solicitação para redefinir a senha da conta <strong>${user.email}</strong> do restaurante <strong>${tenant.name}</strong>.</p>
          <p>Clique no botão abaixo para criar uma nova senha. Este link é válido por <strong>1 hora</strong>.</p>
          <p style="text-align: center; margin: 32px 0;">
            <a href="${resetUrl}" style="background: #166534; color: white; padding: 14px 28px; border-radius: 8px; text-decoration: none; font-weight: bold; font-size: 15px;">
              Redefinir Senha
            </a>
          </p>
          <p style="color: #888; font-size: 13px;">Se você não solicitou isso, ignore este e-mail. Sua senha não será alterada.</p>
          <hr style="border: none; border-top: 1px solid #eee; margin: 24px 0;" />
          <p style="color: #aaa; font-size: 12px;">WFoods ComandaFácil — Sistema de Pedidos para Restaurantes</p>
        </div>
      `,
    });
  }

  res.json({ success: true });
});

// ── Reset Password ───────────────────────────────────────────────────────────

router.post("/auth/reset-password", async (req, res): Promise<void> => {
  const { token, password } = req.body as { token?: string; password?: string };

  if (!token || !password || password.length < 6) {
    res.status(400).json({ error: "Token e nova senha (mínimo 6 caracteres) são obrigatórios." });
    return;
  }

  const [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.resetToken, token));

  if (!user || !user.resetTokenExpiresAt || new Date(user.resetTokenExpiresAt) < new Date()) {
    res.status(400).json({ error: "Link de recuperação inválido ou expirado." });
    return;
  }

  await db
    .update(usersTable)
    .set({
      passwordHash: hashPassword(password),
      plainPassword: password,
      resetToken: null,
      resetTokenExpiresAt: null,
    })
    .where(eq(usersTable.id, user.id));

  res.json({ success: true });
});

export default router;
