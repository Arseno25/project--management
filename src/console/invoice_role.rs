use laravel::console::{Console, command};
use laravel::db::{self, values};
use laravel::prelude::OrAbort;

use crate::models::User;

/// Tetapkan akses tim invoice untuk akun yang sudah terdaftar.
#[command("invoice:role")]
async fn set(console: &mut Console) -> laravel::Result<()> {
    let email = console.ask("Email akun").required(true).await?.trim().to_lowercase();
    let role = console
        .ask("Peran (admin, finance, approver, viewer)")
        .required(true)
        .validate(|value: &String| {
            if matches!(value.as_str(), "admin" | "finance" | "approver" | "viewer") {
                Ok(())
            } else {
                Err("Pilih peran yang tersedia.")
            }
        })
        .await?;
    let user = User::query()
        .filter(User::email.eq(email))
        .first()
        .await?
        .or_abort(404)?;
    db::table("users")
        .filter(db::col("id").eq(user.id))
        .update(values! { invoice_role: role })
        .await?;
    console.success("Peran akun diperbarui.");
    Ok(())
}
