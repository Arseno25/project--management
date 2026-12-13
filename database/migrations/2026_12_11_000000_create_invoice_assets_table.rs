use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("invoice_assets", |table| {
            table.id();
            table.foreign_id("user_id").constrained().cascade_on_delete();
            table.string("kind").length(16);
            table.string("name").length(100);
            table.text("data_url");
            table.timestamps();
            table.index(["user_id", "kind"]);
        })
        .await
}
