import { pgTable, text, serial, timestamp, integer, numeric } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { tenantsTable } from "./tenants";
import { tablesTable } from "./tables";
import { waitersTable } from "./waiters";
import { deliveryCustomersTable } from "./delivery_customers";

export const ordersTable = pgTable("orders", {
  id: serial("id").primaryKey(),
  tenantId: integer("tenant_id").notNull().references(() => tenantsTable.id),
  tableId: integer("table_id").references(() => tablesTable.id),
  waiterId: integer("waiter_id").references(() => waitersTable.id),
  customerName: text("customer_name"),
  type: text("type").notNull().default("table"),
  deliveryCustomerId: integer("delivery_customer_id").references(() => deliveryCustomersTable.id),
  deliveryAddress: text("delivery_address"),
  deliveryFee: numeric("delivery_fee", { precision: 10, scale: 2 }),
  customerPhone: text("customer_phone"),
  status: text("status").notNull().default("novo"),
  total: numeric("total", { precision: 10, scale: 2 }).notNull().default("0"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertOrderSchema = createInsertSchema(ordersTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertOrder = z.infer<typeof insertOrderSchema>;
export type Order = typeof ordersTable.$inferSelect;
