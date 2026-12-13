use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .alter("invoices", |table| {
            table.text("background_image").nullable();
        })
        .await
}
