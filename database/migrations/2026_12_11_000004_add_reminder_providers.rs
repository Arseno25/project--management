use laravel::db::{self, Transaction};

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema().alter("business_settings", |table| {
        table.string("whatsapp_provider").length(12).default("meta");
    }).await?;

    tx.schema().alter("reminder_deliveries", |table| {
        table.string("provider").length(12).nullable();
    }).await?;

    tx.schema().create("reminder_integrations", |table| {
        table.id();
        table.text("resend_key").nullable();
        table.string("sender_email").length(254).nullable();
        table.string("sender_name").length(120).nullable();
        table.string("reply_to").length(254).nullable();
        table.text("meta_token").nullable();
        table.string("meta_phone_id").length(32).nullable();
        table.string("meta_version").length(12).nullable();
        table.string("meta_template").length(120).nullable();
        table.string("meta_language").length(12).nullable();
        table.text("waha_key").nullable();
        table.string("waha_session").length(80).nullable();
    }).await?;

    db::query!(tx, "INSERT INTO reminder_integrations (id) VALUES (1)").insert().await?;
    Ok(())
}
