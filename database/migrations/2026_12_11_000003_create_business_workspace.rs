use laravel::db::{self, Transaction};

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("clients", |table| {
            table.id();
            table.string("name").length(120);
            table.string("company").length(120).nullable();
            table.string("email").length(254).nullable();
            table.string("whatsapp").length(16).nullable();
            table.text("billing_address").nullable();
            table.boolean("reminders_enabled").default(false);
            table.boolean("whatsapp_opt_in").default(false);
            table.timestamps();
        })
        .await?;

    tx.schema()
        .alter("subscriptions", |table| {
            table.foreign_id("client_id").nullable().constrained().null_on_delete();
            table.big_integer("domain_cost").nullable();
            table.big_integer("hosting_cost").nullable();
            table.big_integer("service_cost").nullable();
            table.index(["client_id"]);
        })
        .await?;

    tx.schema()
        .create("subscription_receipts", |table| {
            table.id();
            table.foreign_id("subscription_id").nullable().constrained().null_on_delete();
            table.integer("period");
            table.string("project_name").length(120);
            table.string("client_name").length(120);
            table.date("recorded_on");
            table.big_integer("revenue");
            table.big_integer("cost").nullable();
            table.unique(["subscription_id", "period"]);
            table.index(["recorded_on", "id"]);
        })
        .await?;

    tx.schema()
        .create("business_settings", |table| {
            table.id();
            table.string("name").length(120).nullable();
            table.text("billing_address").nullable();
            table.text("payment_note").nullable();
            table.boolean("reminders_enabled").default(false);
            table.string("reminder_channel").length(12).default("email");
            table.integer("reminder_days").default(7);
            table.boolean("reminder_on_due").default(true);
        })
        .await?;

    db::query!(tx, "INSERT INTO business_settings (id) VALUES (1)").insert().await?;

    tx.schema()
        .create("reminder_deliveries", |table| {
            table.id();
            table.foreign_id("subscription_id").nullable().constrained().null_on_delete();
            table.string("project_name").length(120);
            table.string("client_name").length(120);
            table.date("due_on");
            table.string("stage").length(10);
            table.string("channel").length(10);
            table.string("status").length(12);
            table.timestamp("created_at");
            table.unique(["subscription_id", "due_on", "stage", "channel"]);
        })
        .await
}
