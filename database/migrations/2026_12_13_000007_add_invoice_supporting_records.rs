use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema().alter("invoices", |table| {
        table.foreign_id("replaces_invoice_id").nullable().references("invoices").restrict_on_delete();
        table.unique(["replaces_invoice_id"]);
    }).await?;
    tx.schema().create("invoice_attachments", |table| {
        table.id();
        table.foreign_id("invoice_id").constrained().restrict_on_delete();
        table.string("kind").length(16);
        table.string("reference").length(120);
        table.string("state").length(16);
        table.text("pdf_base64");
        table.timestamp("created_at");
        table.unique(["invoice_id", "kind", "reference"]);
    }).await?;
    Ok(())
}
