use laravel::console::{Console, command};

/// Buat draf tagihan langganan yang sudah memasuki periode baru.
#[command("invoices:recurring")]
async fn drafts(console: &mut Console) -> laravel::Result<()> {
    let today = laravel::now().in_tz("Asia/Makassar")?.date();
    let count = crate::recurring_invoices::create_due(today).await?;
    console.success(format!("{count} draf invoice dibuat."));
    Ok(())
}
