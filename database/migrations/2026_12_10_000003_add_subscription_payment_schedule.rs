use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .alter("subscriptions", |table| {
            table.date("live_on").nullable();
            table.integer("paid_periods").default(0);
        })
        .await
}
