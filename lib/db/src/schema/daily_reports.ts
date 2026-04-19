import { pgTable, serial, integer, numeric, text, timestamp, jsonb } from "drizzle-orm/pg-core";
import { tenantsTable } from "./tenants";

export const dailyReportsTable = pgTable("daily_reports", {
  id: serial("id").primaryKey(),
  tenantId: integer("tenant_id").notNull().references(() => tenantsTable.id),
  date: text("date").notNull(),
  closedAt: timestamp("closed_at", { withTimezone: true }).notNull().defaultNow(),
  periodLabel: text("period_label").notNull().default("Hoje"),
  totalRevenue: numeric("total_revenue", { precision: 10, scale: 2 }).notNull().default("0"),
  totalOrders: integer("total_orders").notNull().default(0),
  revenueByMethod: jsonb("revenue_by_method").$type<Record<string, number>>().notNull().default({}),
  topProducts: jsonb("top_products").$type<Array<{ productId: number; productName: string; totalSold: number; totalRevenue: number }>>().notNull().default([]),
  serviceFeeTotal: numeric("service_fee_total", { precision: 10, scale: 2 }).notNull().default("0"),
  notes: text("notes"),
});

export type DailyReport = typeof dailyReportsTable.$inferSelect;
export type InsertDailyReport = typeof dailyReportsTable.$inferInsert;
