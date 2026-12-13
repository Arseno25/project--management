use std::collections::HashSet;

use laravel::auth::Authenticated;
use laravel::db;
use laravel::http::UploadedFile;
use laravel::inertia::{self, Page, props};
use laravel::model::create;
use laravel::prelude::*;
use laravel::time::civil::Date;
use laravel::validation::InvalidInput;

use crate::http::invoice_image::validated_image;
use crate::invoice_billing::{self, Balance, invalid};
use crate::models::{
    BusinessSettings, Client, Invoice, InvoiceAsset, InvoiceBlockId, InvoiceCustomization, InvoiceProject, Project,
    Subscription, User,
};

#[laravel::input(fills = Invoice)]
#[validate(authenticated)]
pub struct InvoiceInput {
    #[validate(required, max_length(80))]
    title: String,
    #[validate(required, max_length(120))]
    sender_name: String,
    #[validate(max_length(350))]
    sender_details: Option<String>,
    #[validate(max_length(350))]
    client_details: Option<String>,
    #[validate(required)]
    issued_on: Date,
    #[validate(after_or_equal(issued_on).message("Jatuh tempo harus pada atau setelah tanggal terbit."))]
    due_on: Option<Date>,
    #[validate(max_length(700))]
    notes: Option<String>,
    #[validate(max_length(100))]
    order_reference: Option<String>,
    #[validate(max_length(100))]
    tax_reference: Option<String>,
    #[fill(skip)]
    #[validate(max_length(80))]
    base_label: Option<String>,
    #[fill(skip)]
    #[validate(min_value(1), max_value(999999999999_i64))]
    base_amount: Option<i64>,
    #[validate(
        required,
        one_of(
            "modern",
            "classic",
            "minimal",
            "editorial",
            "midnight",
            "horizon",
            "ledger",
            "atelier"
        )
    )]
    layout: String,
    #[validate(required, regex(r"\A#[0-9a-fA-F]{6}\z"))]
    accent: String,
    #[fill(skip)]
    #[validate(max_length(12000))]
    customization: Option<String>,
    #[fill(skip)]
    #[validate(bail, max_kilobytes(512).message("Ukuran logo maksimal 512 KB."), mimes("png", "jpg").message("Gunakan gambar PNG atau JPEG."))]
    logo: Option<UploadedFile>,
    #[fill(skip)]
    #[validate(bail, max_kilobytes(512).message("Ukuran tanda tangan maksimal 512 KB."), mimes("png", "jpg").message("Gunakan gambar PNG atau JPEG."))]
    signature: Option<UploadedFile>,
    #[fill(skip)]
    #[validate(bail, max_kilobytes(512).message("Ukuran stempel maksimal 512 KB."), mimes("png", "jpg").message("Gunakan gambar PNG atau JPEG."))]
    stamp: Option<UploadedFile>,
    #[fill(skip)]
    #[validate(bail, max_kilobytes(512).message("Ukuran gambar latar maksimal 512 KB."), mimes("png", "jpg").message("Gunakan gambar PNG atau JPEG."))]
    background_image: Option<UploadedFile>,
    #[fill(skip)]
    logo_asset_id: Option<u64>,
    #[fill(skip)]
    signature_asset_id: Option<u64>,
    #[fill(skip)]
    stamp_asset_id: Option<u64>,
    #[fill(skip)]
    background_image_asset_id: Option<u64>,
    #[fill(skip)]
    #[serde(default)]
    remove_logo: bool,
    #[fill(skip)]
    #[serde(default)]
    remove_signature: bool,
    #[fill(skip)]
    #[serde(default)]
    remove_stamp: bool,
    #[fill(skip)]
    #[serde(default)]
    remove_background_image: bool,
}

pub async fn index(Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    let invoices = Invoice::summaries(&user).await?;

    let today = laravel::now().in_tz("Asia/Makassar")?.date();
    Ok(inertia::render(
        "Invoices/Index",
        props! { invoices, today, canWrite => user.invoice_access("edit") },
    )
    .encrypt_history(true))
}

pub async fn create(subscription: Subscription, Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    laravel::abort_unless(user.invoice_access("edit"), 403)?;
    let issued_on = laravel::now().in_tz("Asia/Makassar")?.date();
    let due_on = subscription
        .payment_schedule(issued_on)
        .next_payment_on
        .filter(|&due| due >= issued_on);
    let settings = BusinessSettings::load().await?;
    let client_details = match subscription.client_id {
        Some(id) => Client::find(id).await?.and_then(|client| client.billing_address),
        None => None,
    };

    Ok(inertia::render(
        "Invoices/Form",
        props! {
            subscription_id => subscription.id,
            project => InvoiceProject::from(subscription),
            sender_name => settings.name.unwrap_or(user.name),
            sender_details => settings.billing_address,
            client_details,
            payment_note => settings.payment_note,
            issued_on,
            due_on,
            invoice => None::<Invoice>,
        },
    )
    .encrypt_history(true))
}

pub async fn store(
    subscription: Subscription,
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<InvoiceInput>,
) -> laravel::Result<Redirect> {
    laravel::abort_unless(user.invoice_access("edit"), 403)?;
    let customization = parse_customization(input.customization.as_deref(), subscription.total())?;
    let logo = invoice_image(user.id, input.logo_asset_id, input.logo.as_ref(), "logo").await?;
    let signature = invoice_image(user.id, input.signature_asset_id, input.signature.as_ref(), "signature").await?;
    let stamp = invoice_image(user.id, input.stamp_asset_id, input.stamp.as_ref(), "stamp").await?;
    let background_image = invoice_image(
        user.id,
        input.background_image_asset_id,
        input.background_image.as_ref(),
        "background_image",
    )
    .await?;

    let invoice = db::transaction(async |_| {
        let invoice = create!(Invoice {
            user_id: user.id,
            subscription_id: Some(subscription.id),
            client_id: subscription.client_id,
            project: InvoiceProject::from(subscription),
            customization,
            logo,
            signature,
            stamp,
            background_image,
            status: "draft",
            company_shared: user.invoice_role.is_some(),
            ..input
        })
        .await?;
        invoice_billing::event(invoice.id, Some(&user), "draft_created", None).await?;
        Ok(invoice)
    })
    .await?;

    inertia::flash("message", "Invoice berhasil dibuat.")?;
    Ok(redirect!(show, &invoice))
}

pub async fn show(invoice: Invoice, Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    invoice.require_access(&user)?;

    let entries = invoice_billing::entries(invoice.id).await?;
    let attachments = super::invoice_attachments::list(invoice.id).await?;
    let events = invoice_billing::events(invoice.id).await?;
    let total = invoice.total();
    let balance = Balance::calculate(total, &entries);
    let recipient = if user.invoice_access("record") && invoice.status == "issued" {
        match invoice.client_id {
            Some(id) => Client::find(id).await?.and_then(|client| client.email),
            None => None,
        }
    } else {
        None
    };
    let portal = if user.invoice_access("record") {
        super::invoice_portal::url(&invoice)?
    } else {
        None
    };
    let project_link = match invoice.project_id {
        Some(id) => Project::find(id)
            .await?
            .filter(|project| project.user_id == user.id)
            .map(|project| serde_json::json!({ "id": project.id, "name": project.name })),
        None => None,
    };
    let today = laravel::now().in_tz("Asia/Makassar")?.date();
    Ok(inertia::render(
        "Invoices/Show",
        props! { invoice, total, entries, balance, events, today, recipient, portal, attachments, project_link, canEdit => user.invoice_access("edit"), canIssue => user.invoice_access("issue"), canRecord => user.invoice_access("record") },
    )
    .encrypt_history(true))
}

pub async fn edit(invoice: Invoice, Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    invoice.require_permission(&user, "edit")?;
    laravel::abort_unless(invoice.editable(), 409)?;

    Ok(inertia::render(
        "Invoices/Form",
        props! {
            subscription_id => invoice.subscription_id,
            project => &invoice.project,
            sender_name => &invoice.sender_name,
            issued_on => invoice.issued_on,
            invoice => &invoice,
        },
    )
    .encrypt_history(true))
}

pub async fn update(
    invoice: Invoice,
    Authenticated(user): Authenticated<User>,
    request: Request,
) -> laravel::Result<Redirect> {
    invoice.require_permission(&user, "edit")?;
    let input: InvoiceInput = request.validate().await?;
    let id = invoice.id;
    db::transaction(async |_| {
        let mut invoice = invoice_billing::lock(id).await?;
        if !invoice.editable() {
            return Err(invalid(
                "title",
                "Invoice terbit dikunci. Gunakan koreksi atau invoice pengganti.",
            )
            .into());
        }
        let project = match (&input.base_label, input.base_amount) {
            (Some(label), Some(amount)) if invoice.project.domain.is_empty() => Some(InvoiceProject::one_off(
                invoice.project.client_name.clone(),
                label.clone(),
                amount,
            )),
            (None, None) => None,
            _ => return Err(invalid("base_label", "Isi nama layanan dan nominal untuk invoice satu kali.").into()),
        };
        let project_total = project.as_ref().unwrap_or(&invoice.project).total;
        let mut customization = parse_customization(input.customization.as_deref(), project_total)?;
        if let (Some(customization), Some(previous)) = (&mut customization, &invoice.customization) {
            if customization.billing.is_none() {
                customization.billing.clone_from(&previous.billing);
            }
            if customization.table.is_none() {
                customization.table.clone_from(&previous.table);
            }
            if customization.typography.is_none() {
                customization.typography.clone_from(&previous.typography);
            }
            if customization.paper.is_none() {
                customization.paper.clone_from(&previous.paper);
            }
        }
        if customization
            .as_ref()
            .or(invoice.customization.as_ref())
            .and_then(|settings| settings.billing.as_ref())
            .is_some_and(|billing| billing.discount > billing.subtotal(project_total))
        {
            return Err(invalid("customization", "Diskon tidak boleh melebihi subtotal.").into());
        }

        let logo = invoice_image(user.id, input.logo_asset_id, input.logo.as_ref(), "logo").await?;
        let signature = invoice_image(user.id, input.signature_asset_id, input.signature.as_ref(), "signature").await?;
        let stamp = invoice_image(user.id, input.stamp_asset_id, input.stamp.as_ref(), "stamp").await?;
        let background_image = invoice_image(
            user.id,
            input.background_image_asset_id,
            input.background_image.as_ref(),
            "background_image",
        )
        .await?;

        let mut changes = invoice.update().fill(&input);
        if let Some(project) = project {
            changes = changes.project(project);
        }
        if let Some(customization) = customization {
            changes = changes.customization(Some(customization));
        }
        if logo.is_some() || input.remove_logo {
            changes = changes.logo(logo);
        }
        if signature.is_some() || input.remove_signature {
            changes = changes.signature(signature);
        }
        if stamp.is_some() || input.remove_stamp {
            changes = changes.stamp(stamp);
        }
        if background_image.is_some() || input.remove_background_image {
            changes = changes.background_image(background_image);
        }
        changes.await?;
        invoice_billing::event(id, Some(&user), "draft_updated", None).await
    })
    .await?;

    inertia::flash("message", "Invoice berhasil diperbarui.")?;
    Ok(redirect!(show, &invoice))
}

fn parse_customization(value: Option<&str>, project_total: i64) -> laravel::Result<Option<InvoiceCustomization>> {
    let Some(value) = value else {
        return Ok(None);
    };

    let invalid = |message| {
        let mut errors = InvalidInput::new();
        errors.add("customization", message);
        errors
    };
    let mut customization: InvoiceCustomization =
        serde_json::from_str(value).map_err(|_| invalid("Pengaturan desain invoice tidak valid."))?;
    if customization.paper.as_ref().is_some_and(|paper| !paper.valid()) {
        return Err(invalid("Pengaturan latar kertas tidak valid.").into());
    }
    let blocks: HashSet<_> = customization.blocks.iter().map(|block| block.id).collect();
    if blocks.len() != InvoiceBlockId::COUNT || customization.blocks.len() != InvoiceBlockId::COUNT {
        return Err(invalid("Setiap blok invoice harus muncul sekali.").into());
    }
    if customization.blocks.iter().any(|block| {
        block.width_percent.is_some_and(|width| !(40..=100).contains(&width))
            || block.min_height.is_some_and(|height| !(1..=720).contains(&height))
    }) {
        return Err(invalid("Lebar dalam format lama harus 40–100% dan tinggi 1–720 pt.").into());
    }
    if customization.blocks.iter().any(|block| {
        block.grid.as_ref().is_some_and(|grid| {
            grid.column == 0 || grid.span == 0 || u16::from(grid.column) + u16::from(grid.span) > 13
        })
    }) {
        return Err(invalid("Posisi dan lebar blok harus berada dalam grid 12 kolom.").into());
    }
    if customization.blocks.iter().any(|block| {
        block.hidden
            && matches!(
                block.id,
                InvoiceBlockId::Title | InvoiceBlockId::Items | InvoiceBlockId::Total
            )
    }) {
        return Err(invalid("Judul, rincian biaya, dan total tagihan wajib ditampilkan.").into());
    }
    if let Some(table) = &mut customization.table {
        for label in [&mut table.description, &mut table.amount] {
            *label = label.trim().to_owned();
            if label.is_empty() || label.chars().count() > 36 {
                return Err(invalid("Judul kolom tabel harus berisi 1–36 karakter.").into());
            }
        }
    }
    if let Some(typography) = &customization.typography
        && (typography.title_size.is_some_and(|size| !(20..=52).contains(&size))
            || typography.body_size.is_some_and(|size| !(8..=16).contains(&size)))
    {
        return Err(invalid("Ukuran judul harus 20–52 pt dan ukuran isi 8–16 pt.").into());
    }
    if customization.payments.len() > 4 {
        return Err(invalid("Tambahkan maksimal empat metode pembayaran.").into());
    }
    for payment in &mut customization.payments {
        for value in [
            &mut payment.method,
            &mut payment.provider,
            &mut payment.account,
            &mut payment.holder,
        ] {
            *value = value.trim().to_owned();
        }
        if payment.method.is_empty()
            || payment.method.chars().count() > 60
            || payment.provider.chars().count() > 80
            || payment.account.chars().count() > 64
            || payment.holder.chars().count() > 120
        {
            return Err(invalid("Isi nama metode pembayaran dan periksa panjang rincian rekening.").into());
        }
    }
    if let Some(billing) = &mut customization.billing {
        if billing.extras.len() > 8 || billing.tax_rate > 100 {
            return Err(invalid("Gunakan maksimal delapan item tambahan dan pajak 0–100%.").into());
        }
        for item in &mut billing.extras {
            item.label = item.label.trim().to_owned();
            if item.label.is_empty()
                || item.label.chars().count() > 120
                || !(1..=999).contains(&item.quantity)
                || !(0..=999_999_999).contains(&item.unit_price)
            {
                return Err(invalid("Periksa deskripsi, jumlah, dan harga item tambahan.").into());
            }
        }
        if !(0..=billing.subtotal(project_total)).contains(&billing.discount) {
            return Err(invalid("Diskon harus berada di antara Rp 0 dan subtotal.").into());
        }
    }

    Ok(Some(customization))
}

async fn invoice_image(
    user_id: u64,
    asset_id: Option<u64>,
    file: Option<&UploadedFile>,
    field: &'static str,
) -> laravel::Result<Option<String>> {
    if let Some(id) = asset_id {
        let asset = InvoiceAsset::owned(id, user_id)
            .await?
            .filter(|asset| asset.kind == field);
        let Some(asset) = asset else {
            let mut errors = InvalidInput::new();
            errors.add(field, "Pilih gambar yang tersedia di galeri untuk jenis aset ini.");
            return Err(errors.into());
        };
        return Ok(Some(asset.data_url));
    }
    match file {
        Some(file) => validated_image(file, field).await.map(Some),
        None => Ok(None),
    }
}
