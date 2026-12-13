use laravel::auth::Authenticated;
use laravel::db;
use laravel::inertia;
use laravel::model::create;
use laravel::prelude::*;
use laravel::time::Span;

use crate::invoice_billing::{self, invalid};
use crate::models::{Invoice, User};

pub async fn store(invoice: Invoice, Authenticated(user): Authenticated<User>) -> laravel::Result<Redirect> {
    invoice.require_permission(&user, "edit")?;
    let replacement = db::transaction(async |_| {
        let original = invoice_billing::lock(invoice.id).await?;
        if original.status != "void" {
            return Err(invalid("invoice", "Invoice asal harus dibatalkan sebelum membuat pengganti.").into());
        }
        if let Some(existing) = Invoice::query()
            .filter(Invoice::replaces_invoice_id.eq(original.id))
            .first()
            .await?
        {
            return Ok(existing);
        }
        let today = laravel::now().in_tz("Asia/Makassar")?.date();
        let replacement = create!(Invoice {
            user_id: user.id,
            subscription_id: original.subscription_id,
            client_id: original.client_id,
            project: original.project.clone(),
            title: original.title.clone(),
            sender_name: original.sender_name.clone(),
            sender_details: original.sender_details.clone(),
            client_details: original.client_details.clone(),
            issued_on: today,
            due_on: Some(today.checked_add(Span::new().days(14))?),
            notes: original.notes.clone(),
            layout: original.layout.clone(),
            accent: original.accent.clone(),
            logo: original.logo.clone(),
            stamp: original.stamp.clone(),
            signature: original.signature.clone(),
            background_image: original.background_image.clone(),
            customization: original.customization.clone(),
            order_reference: original.order_reference.clone(),
            status: "draft",
            company_shared: original.company_shared,
            cycle_on: original.cycle_on,
            replaces_invoice_id: Some(original.id),
        })
        .await?;
        invoice_billing::event(
            replacement.id,
            Some(&user),
            "draft_created",
            Some(&format!("Pengganti {}", original.display_number())),
        )
        .await?;
        invoice_billing::event(
            original.id,
            Some(&user),
            "replacement_created",
            Some(&format!("Draf #{}", replacement.id)),
        )
        .await?;
        Ok(replacement)
    })
    .await?;
    inertia::flash("message", "Draf pengganti tersedia.")?;
    Ok(redirect!(super::invoices::show, &replacement))
}
