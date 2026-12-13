use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .alter("business_settings", |table| {
            table.text("reminder_email_body_document").nullable();
        })
        .await
}
