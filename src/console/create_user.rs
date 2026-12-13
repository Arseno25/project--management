use laravel::console::{Console, command};
use laravel::model::create;

use crate::models::User;

/// Buat akun pengelola invoice.
#[command("user:create")]
async fn create_user(console: &mut Console) -> laravel::Result<()> {
    let name = console.ask("Nama pengelola").required(true).await?;
    let email = console.ask("Alamat email").required(true).await?;
    let password = console
        .password("Kata sandi")
        .required(true)
        .validate(|password: &String| match password.len() {
            12..=72 => Ok(()),
            _ => Err("Gunakan 12–72 byte."),
        })
        .await?;

    create!(User {
        name: name.trim(),
        email: email.trim().to_lowercase(),
        password: &password,
    })
    .await?;

    console.success("Akun pengelola dibuat.");
    Ok(())
}
