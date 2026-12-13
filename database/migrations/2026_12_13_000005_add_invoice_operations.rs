use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema().alter("subscriptions", |table| {
        table.date("next_invoice_on").nullable();
        table.date("invoice_anchor_on").nullable();
        table.foreign_id("invoice_owner_id").nullable().references("users").null_on_delete();
        table.boolean("invoice_company_shared").default(false);
    }).await?;
    tx.schema().create("bank_statement_entries", |table| {
        table.id();
        table.big_integer("scope");
        table.string("account").length(64);
        table.string("reference").length(120);
        table.big_integer("amount");
        table.date("recorded_on");
        table.string("memo").length(240).nullable();
        table.foreign_id("invoice_entry_id").nullable().references("invoice_entries").restrict_on_delete();
        table.timestamps();
        table.unique(["scope", "account", "reference"]);
        table.index(["scope", "recorded_on"]);
    }).await?;
    Ok(())
}
