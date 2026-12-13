use laravel::db::{self, col, values};
use laravel::model::create;
use laravel::time::{Span, civil::Date};

use crate::invoice_billing;
use crate::models::{BusinessSettings, Client, Invoice, InvoiceProject, Subscription, User};

pub async fn create_due(today: Date) -> laravel::Result<usize> {
    let due = Subscription::query()
        .filter(Subscription::next_invoice_on.le(today) & Subscription::invoice_owner_id.is_not_null())
        .order_by(Subscription::id.asc())
        .limit(250)
        .get()
        .await?;
    let settings = BusinessSettings::load().await?;
    let mut created = 0;
    for project in due {
        if create_draft(project.id, today, &settings).await? {
            created += 1;
        }
    }
    Ok(created)
}

async fn create_draft(id: u64, today: Date, settings: &BusinessSettings) -> laravel::Result<bool> {
    db::transaction(async |_| {
        let Some(project) = db::table("subscriptions")
            .filter(col("id").eq(id))
            .lock_for_update()
            .first::<Subscription>()
            .await?
        else {
            return Ok(false);
        };
        let Some(due) = project.next_invoice_on.filter(|due| *due <= today) else {
            return Ok(false);
        };
        let (Some(owner_id), Some(client_id)) = (project.invoice_owner_id, project.client_id) else {
            return Ok(false);
        };
        let (Some(owner), Some(client)) = (User::find(owner_id).await?, Client::find(client_id).await?) else {
            return Ok(false);
        };
        if !owner.invoice_access("edit") || (project.invoice_company_shared && owner.invoice_role.is_none()) {
            return Ok(false);
        }
        let already_created = Invoice::query()
            .filter(
                Invoice::subscription_id.eq(id)
                    & (Invoice::cycle_on.eq(due) | Invoice::due_on.eq(due))
                    & Invoice::status.ne("void"),
            )
            .exists()
            .await?;
        let anchor = project.invoice_anchor_on.unwrap_or(due);
        let elapsed = (i32::from(due.year()) - i32::from(anchor.year())) * 12 + i32::from(due.month())
            - i32::from(anchor.month());
        let next = anchor.checked_add(Span::new().months(elapsed + project.period_months))?;
        if !already_created {
            let draft_due = due.max(today);
            let draft = create!(Invoice {
                user_id: owner.id,
                subscription_id: Some(id),
                client_id: Some(client.id),
                project: InvoiceProject::from(project.clone()),
                title: "Invoice langganan",
                sender_name: settings.name.clone().unwrap_or(owner.name),
                sender_details: settings.billing_address.clone(),
                client_details: client.billing_address,
                issued_on: today,
                due_on: Some(draft_due),
                cycle_on: Some(due),
                notes: settings.payment_note.clone(),
                status: "draft",
                company_shared: project.invoice_company_shared,
                layout: "modern",
                accent: "#3f4bd6",
            })
            .await?;
            invoice_billing::event(draft.id, None, "draft_created", Some(&format!("Periode {due}"))).await?;
        }
        db::table("subscriptions")
            .filter(col("id").eq(id))
            .update(values! { next_invoice_on: next })
            .await?;
        Ok(!already_created)
    })
    .await
}
