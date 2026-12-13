use laravel::console::{Console, command};

/// Kirim pengingat pembayaran yang masuk jadwal.
#[command("reminders:send")]
async fn send(console: &mut Console) -> laravel::Result<()> {
    let now = laravel::now().in_tz("Asia/Makassar")?;
    if !(9..18).contains(&now.hour()) {
        return Ok(());
    }
    crate::reminders::send_due(now.date()).await?;
    console.success("Jadwal pengingat selesai diperiksa.");
    Ok(())
}
