import { pgTable, serial, integer, text, boolean, timestamp } from "drizzle-orm/pg-core";
import { tenantsTable } from "./tenants";

export const printerConfigsTable = pgTable("printer_configs", {
  id: serial("id").primaryKey(),
  tenantId: integer("tenant_id").notNull().references(() => tenantsTable.id),
  key: text("key").notNull(),
  label: text("label").notNull(),
  emoji: text("emoji").notNull().default("🖨️"),
  isDefault: boolean("is_default").notNull().default(false),
  ipAddress: text("ip_address"),
  port: integer("port").default(9100),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type PrinterConfig = typeof printerConfigsTable.$inferSelect;
export type InsertPrinterConfig = typeof printerConfigsTable.$inferInsert;
