use laravel::auth::Authenticated;
use laravel::db::{self, values};
use laravel::inertia;
use laravel::prelude::*;
use laravel::validation::InvalidInput;

use crate::models::{BusinessSettings, Invoice, User};
use crate::reminder_email;

#[laravel::input]
#[validate(authenticated)]
pub struct TemplateInput {
    #[validate(required, max_length(160), regex(r"\A[^\r\n]+\z").message("Subjek harus dalam satu baris."))]
    subject: String,
    #[validate(required, max_length(3000))]
    body: String,
    #[validate(max_length(48000))]
    body_document: Option<String>,
}

pub async fn show(Authenticated(user): Authenticated<User>) -> laravel::Result<Json<Option<Invoice>>> {
    let invoice = Invoice::query()
        .filter(Invoice::user_id.eq(user.id) & Invoice::subscription_id.is_not_null())
        .order_by(Invoice::id.desc())
        .first()
        .await?;
    Ok(Json(invoice))
}

pub async fn update(Valid(input): Valid<TemplateInput>) -> laravel::Result<Redirect> {
    let mut errors = InvalidInput::new();
    for (field, value) in [("subject", &input.subject), ("body", &input.body)] {
        if !reminder_email::valid_template(value) {
            errors.add(
                field,
                "Gunakan variabel yang tersedia pada editor. Pastikan kedua kurung kurawal ditutup.",
            );
        }
    }
    if input
        .body_document
        .as_deref()
        .is_some_and(|document| !reminder_email::valid_body_document(document))
    {
        errors.add(
            "body",
            "Periksa format, panjang isi email, dan variabel yang digunakan.",
        );
    }
    if !errors.is_empty() {
        return Err(errors.into());
    }

    db::table("business_settings")
        .filter(db::col("id").eq(BusinessSettings::ID))
        .update(values! {
            reminder_email_subject: input.subject,
            reminder_email_body: input.body,
            reminder_email_body_document: input.body_document,
        })
        .await?;
    inertia::flash("message", "Template email pengingat disimpan.")?;
    Ok(Redirect::to("/reminders?tab=email-template"))
}
