use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema().alter("invoices", |table| {
        table.integer("portal_version").default(0);
        table.date("portal_expires_on").nullable();
        table.drop_foreign(["user_id"]);
        table.foreign(["user_id"]).references("users", ["id"]).restrict_on_delete();
    }).await?;
    tx.schema().create("invoice_checkouts", |table| {
        table.id();
        table.foreign_id("invoice_id").constrained().restrict_on_delete();
        table.string("order_id").length(50).nullable().unique();
        table.big_integer("amount");
        table.string("status").length(20);
        table.text("redirect_url").nullable();
        table.timestamp("expires_at");
        table.string("provider_transaction").length(100).nullable().unique();
        table.foreign_id("invoice_entry_id").nullable().references("invoice_entries").restrict_on_delete();
        table.string("provider_status").length(30).nullable();
        table.timestamps();
        table.index(["invoice_id", "status"]);
    }).await?;
    Ok(())
}
