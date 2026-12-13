use laravel::auth::Authenticated;
use laravel::db::{self, col, values};
use laravel::inertia;
use laravel::prelude::*;
use laravel::time::civil::Date;

use crate::invoice_billing::invalid;
use crate::models::{Subscription, User};

use super::subscriptions;

#[laravel::input]
#[validate(authenticated)]
pub struct ScheduleInput {
    next_invoice_on: Option<Date>,
}

pub async fn update(
    subscription: Subscription,
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<ScheduleInput>,
) -> laravel::Result<Redirect> {
    laravel::abort_unless(user.invoice_access("edit"), 403)?;
    if input.next_invoice_on.is_some() && subscription.client_id.is_none() {
        return Err(invalid(
            "next_invoice_on",
            "Tautkan klien ke langganan sebelum mengaktifkan jadwal.",
        )
        .into());
    }
    let owner = input.next_invoice_on.map(|_| user.id);
    db::table("subscriptions")
        .filter(col("id").eq(subscription.id))
        .update(values! {
            next_invoice_on: input.next_invoice_on, invoice_anchor_on: input.next_invoice_on, invoice_owner_id: owner,
            invoice_company_shared: user.invoice_role.is_some(),
        })
        .await?;
    inertia::flash("message", "Jadwal draf invoice diperbarui.")?;
    Ok(redirect!(subscriptions::show, &subscription))
}
