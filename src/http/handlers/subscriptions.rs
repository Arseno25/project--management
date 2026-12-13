use std::collections::BTreeMap;

use laravel::db;
use laravel::inertia::{self, Page, props};
use laravel::model::create;
use laravel::prelude::*;
use laravel::time::civil::Date;
use laravel::validation::Sometimes;
use serde::Serialize;

use crate::models::Invoice;
use crate::models::User;
use crate::models::{Client, Subscription, SubscriptionCharge, SubscriptionCharges, SubscriptionPaymentSchedule};
use laravel::auth::Authenticated;

#[laravel::input(fills = Subscription)]
#[validate(anyone)]
pub struct SubscriptionInput {
    #[validate(required, max_length(120), label = "nama proyek")]
    pub project_name: String,
    #[validate(required, max_length(120), label = "nama klien")]
    pub client_name: String,
    #[validate(exists(Client::id))]
    pub client_id: Sometimes<Option<u64>>,
    #[validate(
        required,
        max_length(253),
        regex(r"(?i)\A(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])\z")
            .message("Masukkan nama domain seperti studiorimba.id."),
        label = "domain"
    )]
    pub domain: String,
    #[validate(required, max_length(120), label = "hosting")]
    pub hosting: String,
    #[validate(required, min_value(0), max_value(999_999_999_999), label = "biaya domain")]
    pub domain_price: i64,
    #[validate(required, min_value(0), max_value(999_999_999_999), label = "biaya hosting")]
    pub hosting_price: i64,
    #[validate(required, min_value(0), max_value(999_999_999_999), label = "biaya jasa")]
    pub service_price: i64,
    #[validate(min_value(0), max_value(999_999_999_999))]
    pub domain_cost: Sometimes<Option<i64>>,
    #[validate(min_value(0), max_value(999_999_999_999))]
    pub hosting_cost: Sometimes<Option<i64>>,
    #[validate(min_value(0), max_value(999_999_999_999))]
    pub service_cost: Sometimes<Option<i64>>,
    #[fill(skip)]
    #[validate(max_items(40).message("Tambahkan maksimal 40 item biaya."))]
    extra_charges: Sometimes<Vec<ChargeInput>>,
    #[validate(date)]
    pub live_on: Sometimes<Option<Date>>,
    #[validate(required, min_value(1), max_value(120), label = "durasi langganan")]
    pub period_months: Sometimes<i32>,
}

#[laravel::input]
struct ChargeInput {
    #[validate(required, max_length(100), regex(r"\S").message("Masukkan nama item."), label = "nama item")]
    label: String,
    #[validate(required, min_value(0), max_value(999_999_999_999), label = "harga tagihan")]
    price: i64,
    #[validate(min_value(0), max_value(999_999_999_999), label = "modal")]
    cost: Option<i64>,
}

impl SubscriptionInput {
    fn extra_charges(&self) -> Option<SubscriptionCharges> {
        self.extra_charges.present().map(|items| {
            SubscriptionCharges(
                items
                    .iter()
                    .map(|item| SubscriptionCharge {
                        label: item.label.trim().to_owned(),
                        price: item.price,
                        cost: item.cost,
                    })
                    .collect(),
            )
        })
    }
}

pub async fn index() -> laravel::Result<Page> {
    listing(false).await
}

pub(super) async fn listing(overview: bool) -> laravel::Result<Page> {
    let today = laravel::now().in_tz("Asia/Makassar")?.date();
    let subscriptions: Vec<_> = Subscription::query()
        .order_by(Subscription::id.desc())
        .get()
        .await?
        .into_iter()
        .map(|subscription| SubscriptionView::new(subscription, today))
        .collect();
    let total = subscriptions.iter().map(|subscription| subscription.total).sum::<i64>();
    if overview {
        let daily_costs = daily_project_costs(&subscriptions)?;
        return Ok(inertia::render(
            "Subscriptions/Overview",
            props! { subscriptions, daily_costs, total, today },
        ));
    }

    Ok(inertia::render("Subscriptions/Index", props! { subscriptions, total }))
}

pub async fn create() -> laravel::Result<Page> {
    let today = laravel::now().in_tz("Asia/Makassar")?.date();
    let clients = client_options().await?;
    Ok(inertia::render(
        "Subscriptions/Form",
        props! { subscription => None::<SubscriptionView>, today, clients },
    ))
}

pub async fn store(Valid(mut input): Valid<SubscriptionInput>) -> laravel::Result<Redirect> {
    use_linked_client_name(&mut input, None).await?;
    let extra_charges = input.extra_charges();
    let subscription = create!(Subscription { extra_charges, ..input }).await?;

    inertia::flash("message", "Langganan berhasil ditambahkan.")?;
    Ok(redirect!(show, &subscription))
}

pub async fn show(subscription: Subscription, Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    let today = laravel::now().in_tz("Asia/Makassar")?.date();
    let active_invoice = match subscription.payment_schedule(today).next_payment_on {
        Some(due) => {
            Invoice::query()
                .filter(
                    Invoice::subscription_id.eq(subscription.id)
                        & (Invoice::cycle_on.eq(due) | Invoice::due_on.eq(due))
                        & Invoice::status.eq("issued"),
                )
                .order_by(Invoice::id.desc())
                .first()
                .await?
        }
        None => None,
    };
    let manages_payment = subscription.next_invoice_on.is_some() || active_invoice.is_some();
    let invoice_path = active_invoice
        .filter(|invoice| invoice.require_access(&user).is_ok())
        .map(|invoice| format!("/invoices/{}", invoice.id));
    Ok(inertia::render(
        "Subscriptions/Show",
        props! { subscription => SubscriptionView::new(subscription, today), manages_payment, invoice_path, canEdit => user.invoice_access("edit") },
    ))
}

pub async fn edit(subscription: Subscription) -> laravel::Result<Page> {
    let today = laravel::now().in_tz("Asia/Makassar")?.date();
    let clients = client_options().await?;
    Ok(inertia::render(
        "Subscriptions/Form",
        props! { subscription => SubscriptionView::new(subscription, today), today, clients },
    ))
}

pub async fn update(
    mut subscription: Subscription,
    Valid(mut input): Valid<SubscriptionInput>,
) -> laravel::Result<Redirect> {
    use_linked_client_name(&mut input, subscription.client_id).await?;
    let mut changes = subscription.update().fill(&input);
    if let Some(charges) = input.extra_charges() {
        changes = changes.extra_charges(Some(charges));
    }
    changes.await?;

    inertia::flash("message", "Perubahan langganan berhasil disimpan.")?;
    Ok(redirect!(show, &subscription))
}

pub async fn destroy(subscription: Subscription) -> laravel::Result<Redirect> {
    subscription.delete().await?;

    inertia::flash("message", "Langganan berhasil dihapus.")?;
    Ok(redirect!(index))
}

#[derive(Serialize)]
struct SubscriptionView {
    #[serde(flatten)]
    subscription: Subscription,
    total: i64,
    operating_cost: Option<i64>,
    payment: SubscriptionPaymentSchedule,
}

#[derive(Serialize)]
struct DailyProjectCosts {
    date: Date,
    domain_price: i64,
    hosting_price: i64,
    service_price: i64,
}

fn daily_project_costs(subscriptions: &[SubscriptionView]) -> laravel::Result<Vec<DailyProjectCosts>> {
    let mut days = BTreeMap::new();
    for view in subscriptions {
        let project = &view.subscription;
        let date = match project.live_on {
            Some(date) => date,
            None => project.created_at.in_tz("Asia/Makassar")?.date(),
        };
        let costs = days.entry(date).or_insert(DailyProjectCosts {
            date,
            domain_price: 0,
            hosting_price: 0,
            service_price: 0,
        });
        costs.domain_price += project.domain_price;
        costs.hosting_price += project.hosting_price;
        costs.service_price += project.service_total();
    }
    Ok(days.into_values().collect())
}

impl SubscriptionView {
    fn new(subscription: Subscription, today: Date) -> Self {
        Self {
            total: subscription.total(),
            operating_cost: subscription.operating_cost(),
            payment: subscription.payment_schedule(today),
            subscription,
        }
    }
}

#[derive(db::FromRow, Serialize)]
struct ClientOption {
    id: u64,
    name: String,
    company: Option<String>,
}

async fn client_options() -> laravel::Result<Vec<ClientOption>> {
    db::table("clients")
        .select(["id", "name", "company"])
        .order_by(db::col("name").asc())
        .get()
        .await
}

async fn use_linked_client_name(input: &mut SubscriptionInput, current: Option<u64>) -> laravel::Result<()> {
    if let Some(id) = input.client_id.present().copied().unwrap_or(current) {
        input.client_name = Client::find_or_fail(id).await?.name;
    }
    Ok(())
}
