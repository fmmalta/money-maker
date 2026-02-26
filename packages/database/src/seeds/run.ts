import "dotenv/config";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "../schema/index";

const { Pool } = pg;

async function seed() {
  const pool = new Pool({
    connectionString:
      process.env.DATABASE_URL ??
      `postgresql://${process.env.DB_USER ?? "n8n"}:${process.env.DB_PASSWORD ?? "n8n_dev_password"}@${process.env.DB_HOST ?? "localhost"}:${process.env.DB_PORT ?? "5432"}/${process.env.DB_NAME ?? "platform"}`,
  });

  const db = drizzle(pool, { schema });

  console.log("Creating schemas...");
  await db.execute(sql`CREATE SCHEMA IF NOT EXISTS platform`);
  await db.execute(sql`CREATE SCHEMA IF NOT EXISTS crm`);

  console.log("Seeding client statuses...");
  const statuses: schema.NewClientStatus[] = [
    { id: 1, statusCode: "lead", name: "Lead" },
    { id: 2, statusCode: "prospect", name: "Prospect" },
    { id: 3, statusCode: "active", name: "Active Client" },
    { id: 4, statusCode: "churned", name: "Churned" },
    { id: 5, statusCode: "reactivated", name: "Reactivated" },
    { id: 6, statusCode: "vip", name: "VIP" },
    { id: 7, statusCode: "blocked", name: "Blocked" },
  ];
  for (const s of statuses) {
    await db
      .insert(schema.clientStatuses)
      .values(s)
      .onConflictDoNothing({ target: schema.clientStatuses.id });
  }

  console.log("Seeding subscription statuses...");
  const subStatuses: schema.NewSubscriptionStatus[] = [
    { statusCode: "active", name: "Active" },
    { statusCode: "past_due", name: "Past Due" },
    { statusCode: "canceled", name: "Canceled" },
    { statusCode: "expired", name: "Expired" },
    { statusCode: "trialing", name: "Trialing" },
    { statusCode: "paused", name: "Paused" },
  ];
  for (const s of subStatuses) {
    await db
      .insert(schema.subscriptionStatuses)
      .values(s)
      .onConflictDoNothing({ target: schema.subscriptionStatuses.statusCode });
  }

  console.log("Seeding payment methods...");
  const paymentMethods: schema.NewPaymentMethod[] = [
    { name: "PIX", feePercentage: "0.99", feeFixed: "0", isActive: true },
    { name: "Credit Card", feePercentage: "4.99", feeFixed: "0.39", isActive: true },
    { name: "Boleto", feePercentage: "0", feeFixed: "3.49", isActive: true },
    { name: "Debit Card", feePercentage: "2.99", feeFixed: "0", isActive: true },
  ];
  for (const m of paymentMethods) {
    await db
      .insert(schema.paymentMethods)
      .values(m)
      .onConflictDoNothing({ target: schema.paymentMethods.name });
  }

  console.log("Seeding product categories...");
  const categories: schema.NewProductCategory[] = [
    { name: "Online Course" },
    { name: "Mentorship" },
    { name: "Community" },
    { name: "E-book" },
    { name: "Workshop" },
    { name: "Bundle" },
  ];
  for (const c of categories) {
    await db
      .insert(schema.productCategories)
      .values(c)
      .onConflictDoNothing({ target: schema.productCategories.name });
  }

  console.log("Seeding dev tenant...");
  await db
    .insert(schema.tenants)
    .values({
      slug: "dev-tenant",
      name: "Development Tenant",
      isActive: true,
      paymentPlatform: "greenn",
      hasClint: true,
      hasMailchimp: true,
      hasNewsletter: true,
      hasVk: false,
      hasAsaas: false,
      hasContaAzul: false,
      hasMetaDailyMetrics: true,
      hasManychat: false,
    })
    .onConflictDoNothing({ target: schema.tenants.slug });

  // Seed event types for dev tenant
  console.log("Seeding event types for dev tenant...");
  const devTenantRows = await db
    .select({ id: schema.tenants.id })
    .from(schema.tenants)
    .where(sql`slug = 'dev-tenant'`)
    .limit(1);

  if (devTenantRows.length > 0) {
    const devTenantId = devTenantRows[0].id;
    const eventTypes = [
      "purchase_approved", "purchase_pending", "cart_abandoned",
      "canceled", "refunded", "chargeback",
      "lead_captured", "checkout_initiated",
    ];
    for (const et of eventTypes) {
      await db.execute(
        sql`INSERT INTO crm.event_types (tenant_id, event_type, description)
            VALUES (${devTenantId}, ${et}, ${et.replace(/_/g, " ")})
            ON CONFLICT DO NOTHING`,
      );
    }
  }

  console.log("Seed complete.");
  await pool.end();
}

seed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
