use laravel::db::{self, values};
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;

use crate::models::BusinessSettings;

#[laravel::input]
#[validate(authenticated)]
pub struct BusinessInput {
    #[validate(max_length(120))]
    name: Option<String>,
    #[validate(max_length(350))]
    billing_address: Option<String>,
    #[validate(max_length(700))]
    payment_note: Option<String>,
}

pub async fn edit() -> laravel::Result<Page> {
    let settings = BusinessSettings::load().await?;
    Ok(inertia::render("Business/Edit", props! { settings }))
}

pub async fn update(Valid(input): Valid<BusinessInput>) -> laravel::Result<Redirect> {
    db::table("business_settings")
        .filter(db::col("id").eq(BusinessSettings::ID))
        .update(values! { name: input.name, billing_address: input.billing_address, payment_note: input.payment_note })
        .await?;
    inertia::flash("message", "Profil bisnis disimpan.")?;
    Ok(redirect!(edit))
}
