use laravel::db::{self, Transaction};

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .alter("reminder_deliveries", |table| {
            table.foreign_id("client_id").nullable().constrained().null_on_delete();
            table.integer("generation").default(0);
            table.integer("attempts").default(0);
            table.timestamp("last_attempt_at").nullable();
            table.timestamp("next_attempt_at").nullable();
            table.text("failure_reason").nullable();
            table.big_integer("replacement_id").nullable();
            table.drop_unique(["subscription_id", "due_on", "stage", "channel"]);
            table.unique(["subscription_id", "due_on", "stage", "channel", "generation"]);
            table.index(["status", "next_attempt_at"]);
        })
        .await?;

    db::query!(
        tx,
        "UPDATE reminder_deliveries SET attempts = 1, last_attempt_at = created_at,
         failure_reason = CASE
            WHEN status = 'failed' THEN 'Pengiriman lama gagal. Penyedia tidak memberikan alasan yang tersimpan.'
            WHEN status IN ('processing', 'unknown') THEN 'Hasil pengiriman lama tidak dapat dikonfirmasi. Periksa riwayat penyedia.'
         END,
         status = CASE WHEN status = 'processing' THEN 'unknown' ELSE status END"
    )
    .update()
    .await?;
    Ok(())
}
