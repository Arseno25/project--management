use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("subscriptions", |table| {
            table.id();
            table.string("project_name").length(120);
            table.string("client_name").length(120);
            table.string("domain").length(253);
            table.string("hosting").length(120);
            table.big_integer("domain_price");
            table.big_integer("hosting_price");
            table.big_integer("service_price");
            table.timestamps();
        })
        .await
}
