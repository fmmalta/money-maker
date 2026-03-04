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

  // Standard event types used across all tenants
  const standardEventTypes = [
    "purchase_approved", "purchase_pending", "cart_abandoned",
    "canceled", "refunded", "chargeback",
    "lead_captured", "checkout_initiated",
    // Sub-workflow event tracking
    "asaas_charge_created", "asaas_installment_created", "asaas_subscription_created",
    "asaas_payment_received",
    "zapsign_document_created", "zapsign_document_signed", "form_response_saved",
    "conta_azul_receivable_created", "conta_azul_payment_reconciled",
  ];

  // Seed event types for dev tenant
  console.log("Seeding event types for dev tenant...");
  const devTenantRows = await db
    .select({ id: schema.tenants.id })
    .from(schema.tenants)
    .where(sql`slug = 'dev-tenant'`)
    .limit(1);

  if (devTenantRows.length > 0) {
    const devTenantId = devTenantRows[0].id;
    for (const et of standardEventTypes) {
      await db.execute(
        sql`INSERT INTO crm.event_types (tenant_id, event_type, description)
            VALUES (${devTenantId}, ${et}, ${et.replace(/_/g, " ")})
            ON CONFLICT DO NOTHING`,
      );
    }
  }

  // Seed Tassinary tenant
  console.log("Seeding Tassinary tenant...");
  await db
    .insert(schema.tenants)
    .values({
      slug: "tassinary",
      name: "Instituto Joao Tassinary",
      isActive: true,
      paymentPlatform: "greenn",
      hasClint: true,
      hasMailchimp: false,
      hasNewsletter: false,
      hasVk: true,
      hasAsaas: false,
      hasContaAzul: false,
      hasMetaDailyMetrics: false,
      hasManychat: false,
      metaPixelId: "4323943877933202",
      metaAccessToken: "EAAT2ZB1vaCoEBQoRU6s4A8lfxc92Tnbyfspkmgorj7yDxbNy3MMuGYMVSSGcqqMihZBE8B5w4GUhFUxSGq1p5OlInQwpSZCzmX966PxdTJCHKpmpXKZCnWGHVY5ouzc8cm0z0AQtzdFm870RJiq9qZBvoEeGKtScA7TIWLY49ZCZBzoIPBdgA0ohtkFLPJK",
      clintPurchaseUrl:
        "https://functions-api.clint.digital/endpoints/integration/webhook/7e2a333a-c74c-426b-baf4-24164c5d0a36",
      clintCartUrl:
        "https://functions-api.clint.digital/endpoints/integration/webhook/786543b9-0f50-4713-8d89-326e27ad93b5",
      clintCanceledUrl:
        "https://functions-api.clint.digital/endpoints/integration/webhook/8774554c-ec92-4f31-bf2f-56f07943b075",
      clintRefundedUrl:
        "https://functions-api.clint.digital/endpoints/integration/webhook/78c312ed-fd66-4db3-a62d-61de2c8de0fa",
      clintLeadUrls: {
        ja_atuo:
          "https://functions-api.clint.digital/endpoints/integration/webhook/faaee960-efe8-4713-9729-39a41d1a3a50",
        tenho_interesse:
          "https://functions-api.clint.digital/endpoints/integration/webhook/198b694e-668c-4bd5-bcf1-afbe6095a80f",
        sem_interesse:
          "https://functions-api.clint.digital/endpoints/integration/webhook/c6a5b56d-f1a1-4d69-9a6e-78b972ad2b6c",
      },
      discordErrorChannelId: "1451627986401890538",
      vkPixelUrl: "https://pixel.vkdigital.com.br/lead/webhook",
      vkLaunchId: "J8Int7NjJzvVQCo5CKLO",
      defaultCampaignId: null,
    })
    .onConflictDoNothing({ target: schema.tenants.slug });

  // Seed event types for Tassinary tenant
  console.log("Seeding event types for Tassinary tenant...");
  const tassinaryRows = await db
    .select({ id: schema.tenants.id })
    .from(schema.tenants)
    .where(sql`slug = 'tassinary'`)
    .limit(1);

  if (tassinaryRows.length > 0) {
    const tassinaryId = tassinaryRows[0].id;
    for (const et of standardEventTypes) {
      await db.execute(
        sql`INSERT INTO crm.event_types (tenant_id, event_type, description)
            VALUES (${tassinaryId}, ${et}, ${et.replace(/_/g, " ")})
            ON CONFLICT DO NOTHING`,
      );
    }
  }

  // Seed MCM tenant
  console.log("Seeding MCM tenant...");
  await db
    .insert(schema.tenants)
    .values({
      slug: "mcm",
      name: "Milhas com Matheus - Mapa da Passagem Barata",
      isActive: true,
      paymentPlatform: "hotmart",
      paymentWebhookSecret:
        "VfypMd4CzuShbciriBntq3rL4N184M61075edf-0804-4a7f-8909-c200c64329f5",
      hasClint: false,
      hasMailchimp: false,
      hasNewsletter: false,
      hasVk: false,
      hasAsaas: false,
      hasContaAzul: false,
      hasMetaDailyMetrics: false,
      hasManychat: true,
      hasCartRecovery: true,
      metaPixelId: "2101087353760959",
      metaAccessToken:
        "EAAVzx7p1TPQBQHyFxzkbR38ZBbJxW3L9m6uEO6sZAwD7YZBRANqCc4rZCwdC60a3VMw5ckvIWKtcNABBShLcF90CZBpcem4PS9ojzCEltEM4G8KgaBJoEVRCjBTrL8YqDZAybt3ZBaJUPKKeEfArGLXBuZBdNG64ZCaNlyYplE4hzoFoTiCjopKqvA10BfeDV19vG7QZDZD",
      discordErrorChannelId: "1451627986401890538",
      clientDiscordServerId: "1422464704827363391",
      clientDiscordBotToken: "PLACEHOLDER_CHANGE_ME",
      clientDiscordChannels: {
        comercial: "1452292722433196082",
        automations_reports: "1451627986401890538",
        sales: "1424828905730084864",
        black25_comercial: "1443772064568971465",
      },
      manychatApiToken: "3187096:6f8991f3c719a1737344f70628e47134",
      manychatCustomFieldId: "13816053",
      manychatFlows: {
        cart_recovery: "content20251220232612_720666",
        purchase_onboarding: "content20251221123709_539641",
      },
      hotmartCheckoutUrl:
        "https://pay.hotmart.com/X100679755B?off=o53w06yt&checkoutMode=10",
      defaultCampaignId: null,
      // Hook workflow IDs are environment-specific — configure via SQL after pnpm sync:import
      hooks: null,
    })
    .onConflictDoNothing({ target: schema.tenants.slug });

  // Seed event types for MCM tenant
  console.log("Seeding event types for MCM tenant...");
  const mcmRows = await db
    .select({ id: schema.tenants.id })
    .from(schema.tenants)
    .where(sql`slug = 'mcm'`)
    .limit(1);

  if (mcmRows.length > 0) {
    const mcmId = mcmRows[0].id;
    for (const et of standardEventTypes) {
      await db.execute(
        sql`INSERT INTO crm.event_types (tenant_id, event_type, description)
            VALUES (${mcmId}, ${et}, ${et.replace(/_/g, " ")})
            ON CONFLICT DO NOTHING`,
      );
    }
  }

  console.log("Seeding provisioning templates...");
  const templates: schema.NewProvisioningTemplate[] = [
    {
      name: "Minimal",
      slug: "minimal",
      metadataDefaults: {
        theme: "default",
        features: ["basic"],
        settings: {}
      }
    },
    {
      name: "E-commerce",
      slug: "ecommerce",
      metadataDefaults: {
        theme: "modern",
        features: ["cart", "payments", "inventory"],
        settings: {
          currency: "BRL",
          taxIncluded: true
        }
      }
    },
    {
      name: "Education Platform",
      slug: "education",
      metadataDefaults: {
        theme: "academic",
        features: ["courses", "students", "certificates"],
        settings: {
          dripContent: true,
          certificates: true
        }
      }
    }
  ];
  for (const template of templates) {
    await db
      .insert(schema.provisioningTemplates)
      .values(template)
      .onConflictDoNothing({ target: schema.provisioningTemplates.slug });
  }

  console.log("Seed complete.");
  await pool.end();
}

seed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
