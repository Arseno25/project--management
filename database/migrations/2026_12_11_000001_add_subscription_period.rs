use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .alter("subscriptions", |table| {
            table.integer("period_months").default(12);
            table.json("paid_period_months").nullable();
        })
        .await
}
