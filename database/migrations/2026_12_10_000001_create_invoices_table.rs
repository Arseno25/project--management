use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("invoices", |table| {
            table.id();
            table.foreign_id("user_id").constrained().cascade_on_delete();
            table.foreign_id("subscription_id").nullable().constrained().null_on_delete();
            table.json("project");
            table.string("title").length(80);
            table.string("sender_name").length(120);
            table.text("sender_details").nullable();
            table.text("client_details").nullable();
            table.date("issued_on");
            table.date("due_on").nullable();
            table.text("notes").nullable();
            table.string("layout").length(12);
            table.string("accent").length(7);
            table.text("logo").nullable();
            table.text("signature").nullable();
            table.text("stamp").nullable();
            table.timestamps();
            table.index(["user_id", "id"]);
        })
        .await
}
