import { db, masterUsersTable, tenantsTable, tablesTable } from "@workspace/db";
import { eq, count } from "drizzle-orm";
import { hashPassword } from "./auth";
import { logger } from "./logger";

const DEFAULT_TABLE_COUNT = 50;

export async function initDb(): Promise<void> {
  await seedMasterUser();
  await seedDefaultTablesForExistingTenants();
}

async function seedMasterUser(): Promise<void> {
  try {
    const existing = await db.select().from(masterUsersTable).limit(1);
    if (existing.length > 0) {
      logger.info("Master user already exists, skipping seed");
      return;
    }

    const email = process.env.MASTER_EMAIL ?? "walexferreiraegy@gmail.com";
    const password = process.env.MASTER_INITIAL_PASSWORD ?? "master123";

    await db.insert(masterUsersTable).values({
      name: "Master WFoods",
      email,
      passwordHash: hashPassword(password),
    });

    logger.info({ email }, "Master user created successfully. CHANGE THE PASSWORD after first login.");
  } catch (err) {
    logger.error({ err }, "Failed to seed master user");
  }
}

async function seedDefaultTablesForExistingTenants(): Promise<void> {
  try {
    const tenants = await db.select().from(tenantsTable);

    for (const tenant of tenants) {
      const [{ value: tableCount }] = await db
        .select({ value: count() })
        .from(tablesTable)
        .where(eq(tablesTable.tenantId, tenant.id));

      if (Number(tableCount) === 0) {
        const defaultTables = Array.from({ length: DEFAULT_TABLE_COUNT }, (_, i) => ({
          tenantId: tenant.id,
          number: i + 1,
          chargeServiceFee: true,
        }));
        await db.insert(tablesTable).values(defaultTables);
        logger.info({ tenantId: tenant.id, slug: tenant.slug }, `Seeded ${DEFAULT_TABLE_COUNT} default tables`);
      }
    }
  } catch (err) {
    logger.error({ err }, "Failed to seed default tables for existing tenants");
  }
}
