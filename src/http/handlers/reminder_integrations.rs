use laravel::crypt;
use laravel::db::{self, values};
use laravel::inertia;
use laravel::prelude::*;

use crate::reminder_connections::IntegrationSettings;

#[laravel::input]
#[validate(authenticated)]
pub struct EmailInput {
    #[validate(max_length(512))]
    resend_key: Option<String>,
    #[validate(email, max_length(254))]
    sender_email: Option<String>,
    #[validate(max_length(120), regex(r"\A[^<>\r\n]+\z"))]
    sender_name: Option<String>,
    #[validate(email, max_length(254))]
    reply_to: Option<String>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct MetaInput {
    #[validate(max_length(2048))]
    access_token: Option<String>,
    #[validate(regex(r"\A[0-9]{1,32}\z"))]
    phone_id: Option<String>,
    #[validate(regex(r"\Av[0-9]{1,3}\.[0-9]{1,3}\z"))]
    version: Option<String>,
    #[validate(regex(r"\A[a-z0-9_]{1,120}\z"))]
    template: Option<String>,
    #[validate(regex(r"\A[A-Za-z]{2,3}(?:_[A-Za-z]{2,8})?\z"))]
    language: Option<String>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct WahaInput {
    #[validate(max_length(512))]
    waha_key: Option<String>,
    #[validate(regex(r"\A[A-Za-z0-9_-]{1,80}\z"))]
    session: Option<String>,
}

pub async fn email(Valid(input): Valid<EmailInput>) -> laravel::Result<Redirect> {
    let key = key_or_column(input.resend_key, "resend_key")?;
    integrations()
        .update(values! {
            resend_key: key,
            sender_email: input.sender_email,
            sender_name: input.sender_name,
            reply_to: input.reply_to,
        })
        .await?;
    saved("Konfigurasi email disimpan.")
}

pub async fn meta(Valid(input): Valid<MetaInput>) -> laravel::Result<Redirect> {
    let token = key_or_column(input.access_token, "meta_token")?;
    integrations()
        .update(values! {
            meta_token: token,
            meta_phone_id: input.phone_id,
            meta_version: input.version,
            meta_template: input.template,
            meta_language: input.language,
        })
        .await?;
    saved("Konfigurasi WhatsApp resmi disimpan.")
}

pub async fn waha(Valid(input): Valid<WahaInput>) -> laravel::Result<Redirect> {
    let key = key_or_column(input.waha_key, "waha_key")?;
    integrations()
        .update(values! { waha_key: key, waha_session: input.session })
        .await?;
    saved("Konfigurasi WAHA disimpan.")
}

fn integrations() -> db::Builder {
    db::table("reminder_integrations").filter(db::col("id").eq(IntegrationSettings::ID))
}

fn key_or_column(candidate: Option<String>, column: &'static str) -> laravel::Result<db::Expr> {
    match candidate {
        Some(key) => Ok(db::expr(crypt::encrypt_string(&key)?)),
        None => Ok(db::col(column)),
    }
}

fn saved(message: &str) -> laravel::Result<Redirect> {
    inertia::flash("message", message)?;
    Ok(Redirect::to("/reminders?tab=connections"))
}
