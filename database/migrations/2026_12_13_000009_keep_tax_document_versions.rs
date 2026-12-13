use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema().alter("invoice_attachments", |table| {
        table.drop_unique(["invoice_id", "kind", "reference"]);
        table.unique(["invoice_id", "kind", "reference", "state"]);
    }).await
}
