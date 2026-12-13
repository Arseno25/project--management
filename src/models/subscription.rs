use laravel::db;
use laravel::model::model;
use laravel::time::{Span, Timestamp, civil::Date};
use serde::{Deserialize, Serialize};

#[model]
pub struct Subscription {
    pub id: u64,
    pub project_name: String,
    pub client_name: String,
    pub client_id: Option<u64>,
    pub domain: String,
    pub hosting: String,
    pub domain_price: i64,
    pub hosting_price: i64,
    pub service_price: i64,
    pub domain_cost: Option<i64>,
    pub hosting_cost: Option<i64>,
    pub service_cost: Option<i64>,
    #[default]
    pub extra_charges: Option<SubscriptionCharges>,
    pub live_on: Option<Date>,
    pub next_invoice_on: Option<Date>,
    #[serde(skip)]
    pub invoice_anchor_on: Option<Date>,
    #[serde(skip)]
    pub invoice_owner_id: Option<u64>,
    #[default]
    #[serde(skip)]
    pub invoice_company_shared: bool,
    #[default]
    pub paid_periods: i32,
    #[default]
    pub period_months: i32,
    #[serde(skip)]
    pub paid_period_months: Option<PaidPeriodMonths>,
    #[serde(skip)]
    pub created_at: Timestamp,
    #[serde(skip)]
    pub updated_at: Timestamp,
}

impl Subscription {
    pub fn total(&self) -> i64 {
        self.domain_price + self.hosting_price + self.service_total()
    }

    pub fn service_total(&self) -> i64 {
        self.service_price + self.charge_items().iter().map(|item| item.price).sum::<i64>()
    }

    pub fn charge_items(&self) -> &[SubscriptionCharge] {
        self.extra_charges.as_ref().map_or(&[], |charges| charges.0.as_slice())
    }

    pub fn operating_cost(&self) -> Option<i64> {
        self.charge_items().iter().try_fold(
            self.domain_cost? + self.hosting_cost? + self.service_cost?,
            |total, item| Some(total + item.cost?),
        )
    }

    pub fn payment_schedule(&self, today: Date) -> SubscriptionPaymentSchedule {
        let covered_months = self
            .paid_period_months
            .as_ref()
            .map_or(self.paid_periods * 12, |periods| periods.0.iter().sum());
        let due = |months| {
            self.live_on
                .and_then(|live| live.checked_add(Span::new().months(months)).ok())
        };
        let next_payment_on = due(covered_months);
        let status = match next_payment_on {
            Some(date) if date < today => "overdue",
            Some(date) if date == today => "due",
            _ if self.paid_periods > 0 => "paid",
            _ => "unpaid",
        };

        SubscriptionPaymentSchedule {
            status,
            next_payment_on,
            renewal_on: due(if covered_months == 0 {
                self.period_months
            } else {
                covered_months
            }),
            next_payment_amount: self.total(),
            covered_months,
        }
    }

    pub fn paid_period_lengths(&self) -> PaidPeriodMonths {
        self.paid_period_months
            .clone()
            .unwrap_or_else(|| PaidPeriodMonths(vec![12; self.paid_periods as usize]))
    }
}

#[derive(Clone, Debug, Deserialize, Serialize, db::Json)]
pub struct SubscriptionCharges(pub Vec<SubscriptionCharge>);

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct SubscriptionCharge {
    pub label: String,
    pub price: i64,
    pub cost: Option<i64>,
}

#[derive(Clone, Debug, Deserialize, Serialize, db::Json)]
pub struct PaidPeriodMonths(pub Vec<i32>);

#[derive(Serialize)]
pub struct SubscriptionPaymentSchedule {
    status: &'static str,
    pub next_payment_on: Option<Date>,
    renewal_on: Option<Date>,
    next_payment_amount: i64,
    covered_months: i32,
}
