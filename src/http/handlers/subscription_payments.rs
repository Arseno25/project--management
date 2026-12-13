use laravel::db::{self, values};
use laravel::inertia;
use laravel::prelude::*;
use laravel::validation::InvalidInput;

use super::subscriptions;
use crate::models::{Invoice, Subscription};

#[laravel::input]
#[validate(authenticated)]
pub struct SubscriptionPaymentInput {
    #[validate(required, min_value(0), max_value(100))]
    previous_periods: i32,
    #[validate(required, min_value(0), max_value(100))]
    paid_periods: i32,
    #[validate(min_value(1), max_value(120))]
    period_months: Option<i32>,
}

pub async fn update(
    subscription: Subscription,
    Valid(input): Valid<SubscriptionPaymentInput>,
) -> laravel::Result<Redirect> {
    let step = input.paid_periods - input.previous_periods;
    if !matches!(step, -1 | 1) {
        let mut errors = InvalidInput::new();
        errors.add("paid_periods", "Catat atau koreksi satu pembayaran setiap kali.");
        return Err(errors.into());
    }
    let changed = db::transaction(async |_| {
        let current = db::table("subscriptions")
            .filter(db::col("id").eq(subscription.id))
            .lock_for_update()
            .first::<Subscription>()
            .await?
            .or_abort(404)?;

        if current.paid_periods != input.previous_periods
            || current.period_months != subscription.period_months
            || current.period_months != input.period_months.unwrap_or(current.period_months)
        {
            return Ok(false);
        }

        let mut history = current.paid_period_lengths();
        if step == 1 {
            let today = laravel::now().in_tz("Asia/Makassar")?.date();
            let managed = match current.payment_schedule(today).next_payment_on {
                Some(due) => {
                    Invoice::query()
                        .filter(
                            Invoice::subscription_id.eq(current.id)
                                & (Invoice::due_on.eq(due) | Invoice::cycle_on.eq(due))
                                & Invoice::status.is_in(["issued", "void"]),
                        )
                        .exists()
                        .await?
                }
                None => false,
            };
            if managed || current.next_invoice_on.is_some() {
                return Err(crate::invoice_billing::invalid(
                    "paid_periods",
                    "Catat pembayaran dari detail invoice agar saldo dan pengingat tetap sesuai.",
                )
                .into());
            }
            history.0.push(current.period_months);
            db::table("subscription_receipts")
                .insert(values! {
                    subscription_id: current.id,
                    period: input.paid_periods,
                    project_name: &current.project_name,
                    client_name: &current.client_name,
                    recorded_on: today,
                    revenue: current.total(),
                    cost: current.operating_cost(),
                })
                .await?;
        } else {
            history.0.pop();
            db::table("subscription_receipts")
                .filter(db::col("subscription_id").eq(current.id) & db::col("period").eq(input.previous_periods))
                .delete()
                .await?;
        }

        db::table("subscriptions")
            .filter(db::col("id").eq(current.id))
            .update(values! {
                paid_periods: input.paid_periods,
                paid_period_months: history,
                updated_at: laravel::now().timestamp(),
            })
            .await?;
        Ok(true)
    })
    .await?;

    if changed {
        inertia::flash("message", "Status pembayaran diperbarui.")?;
    } else {
        inertia::flash(
            "warning",
            "Status pembayaran sudah berubah. Periksa jadwal terbaru sebelum mencoba lagi.",
        )?;
    }
    Ok(redirect!(subscriptions::show, &subscription))
}
