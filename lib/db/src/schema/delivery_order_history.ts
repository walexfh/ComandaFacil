import { pgTable, text, serial, timestamp, integer, numeric } from "drizzle-orm/pg-core";
import { tenantsTable } from "./tenants";
import { deliveryCustomersTable } from "./delivery_customers";

export const deliveryOrderHistoryTable = pgTable("delivery_order_history", {
  id: serial("id").primaryKey(),
  tenantId: integer("tenant_id").notNull().references(() => tenantsTable.id),
  customerId: integer("customer_id").notNull().references(() => deliveryCustomersTable.id),
  orderId: integer("order_id").notNull(),
  items: text("items").notNull(),
  total: numeric("total", { precision: 10, scale: 2 }).notNull(),
  deliveryFee: numeric("delivery_fee", { precision: 10, scale: 2 }),
  paymentMethod: text("payment_method"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type DeliveryOrderHistory = typeof deliveryOrderHistoryTable.$inferSelect;
