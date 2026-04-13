import { pgTable, text, serial, timestamp, integer } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { tenantsTable } from "./tenants";

export const deliveryCustomersTable = pgTable("delivery_customers", {
  id: serial("id").primaryKey(),
  tenantId: integer("tenant_id").notNull().references(() => tenantsTable.id),
  name: text("name").notNull(),
  phone: text("phone").notNull(),
  address: text("address").notNull(),
  complement: text("complement"),
  neighborhood: text("neighborhood"),
  city: text("city"),
  notes: text("notes"),
  orderCount: integer("order_count").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertDeliveryCustomerSchema = createInsertSchema(deliveryCustomersTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});
export type InsertDeliveryCustomer = z.infer<typeof insertDeliveryCustomerSchema>;
export type DeliveryCustomer = typeof deliveryCustomersTable.$inferSelect;
