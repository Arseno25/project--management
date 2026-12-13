use laravel::db::{self, Transaction};

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema().alter("users", |table| {
        table.string("invoice_role").length(16).nullable();
    }).await?;
    tx.schema()
        .alter("invoices", |table| {
            table.string("status").length(12).default("legacy");
            table.boolean("company_shared").default(false);
            table.string("number").length(32).nullable().unique();
            table.big_integer("issued_total").nullable();
            table.timestamp("published_at").nullable();
            table.date("cycle_on").nullable();
            table.string("order_reference").length(100).nullable();
            table.string("tax_reference").length(100).nullable();
            table.index(["status", "due_on"]);
        })
        .await?;
    db::query!(
        tx,
        "UPDATE invoices SET number = 'INV-' || LPAD(id::text, GREATEST(6, LENGTH(id::text)), '0') WHERE status = 'legacy'"
    )
    .update()
    .await?;

    tx.schema()
        .create("invoice_documents", |table| {
            table.foreign_id("invoice_id").constrained().cascade_on_delete();
            table.primary(["invoice_id"]);
            table.text("pdf_base64");
        })
        .await?;
    tx.schema()
        .create("invoice_entries", |table| {
            table.id();
            table.foreign_id("invoice_id").constrained().cascade_on_delete();
            table.foreign_id("user_id").nullable().constrained().null_on_delete();
            table.string("kind").length(12);
            table.big_integer("amount");
            table.date("recorded_on");
            table.string("method").length(32);
            table.string("reference").length(120);
            table.text("note").nullable();
            table.timestamp("reversed_at").nullable();
            table.text("reversal_reason").nullable();
            table.timestamps();
            table.unique(["invoice_id", "kind", "reference"]);
            table.index(["recorded_on", "id"]);
        })
        .await?;
    tx.schema()
        .create("invoice_events", |table| {
            table.id();
            table.foreign_id("invoice_id").constrained().cascade_on_delete();
            table.foreign_id("user_id").nullable().constrained().null_on_delete();
            table.string("actor").length(120);
            table.string("kind").length(32);
            table.text("detail").nullable();
            table.timestamp("created_at");
            table.index(["invoice_id", "id"]);
        })
        .await?;
    db::query!(
        tx,
        "CREATE UNIQUE INDEX invoices_active_cycle_unique
         ON invoices (subscription_id, cycle_on)
         WHERE cycle_on IS NOT NULL AND status <> 'void'"
    )
    .statement()
    .await?;
    tx.schema().alter("reminder_deliveries", |table| {
        table.foreign_id("invoice_id").nullable().constrained().cascade_on_delete();
        table.unique(["invoice_id", "stage", "channel", "generation"]);
    }).await?;
    Ok(())
}
