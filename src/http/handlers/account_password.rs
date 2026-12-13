use laravel::auth::Auth;
use laravel::hash::Password;
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;

use crate::models::User;

#[laravel::input]
#[validate(authenticated)]
pub struct PasswordInput {
    #[validate(required, current_password.message("Kata sandi saat ini tidak cocok."))]
    current_password: Password,
    #[validate(required, password, confirmed.message("Konfirmasi kata sandi baru tidak cocok."))]
    password: Password,
}

pub async fn edit() -> Page {
    inertia::render("Account/Password", props! {})
}

pub async fn update(auth: Auth<User>, Valid(input): Valid<PasswordInput>) -> laravel::Result<Redirect> {
    auth.update_password(&input.password).await?;
    inertia::flash("message", "Kata sandi berhasil diperbarui.")?;
    Ok(redirect!(edit))
}
