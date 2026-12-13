use laravel::db::{self, Transaction};

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .alter("business_settings", |table| {
            table.string("reminder_email_subject").length(160).nullable();
            table.text("reminder_email_body").nullable();
        })
        .await?;
    tx.schema()
        .alter("invoices", |table| {
            table.foreign_id("client_id").nullable().constrained().null_on_delete();
            table.index(["subscription_id", "client_id", "due_on", "id"]);
        })
        .await?;
    db::query!(
        tx,
        "UPDATE invoices AS invoice SET client_id = project.client_id
         FROM subscriptions AS project
         WHERE invoice.subscription_id = project.id
           AND project.updated_at < invoice.created_at
           AND invoice.project->>'client_name' = project.client_name"
    )
    .update()
    .await?;
    Ok(())
}
