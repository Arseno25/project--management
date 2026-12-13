use laravel::db;
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use laravel::time::civil::Date;
use serde::Serialize;

use crate::models::Subscription;

#[derive(db::FromRow, Serialize)]
struct Receipt {
    id: u64,
    subscription_id: Option<u64>,
    period: i32,
    project_name: String,
    client_name: String,
    recorded_on: Date,
    revenue: i64,
    cost: Option<i64>,
}

#[derive(Serialize)]
struct Estimate {
    subscription_id: u64,
    project_name: String,
    client_name: String,
    period_months: i32,
    revenue: i64,
    cost: Option<i64>,
}

#[derive(Default, Serialize)]
struct ResultTotals {
    revenue: i64,
    cost: i64,
    margin: Option<i64>,
    incomplete: usize,
}

impl ResultTotals {
    fn add(&mut self, revenue: i64, cost: Option<i64>) {
        self.revenue += revenue;
        if let Some(cost) = cost {
            self.cost += cost;
            self.margin = Some(self.margin.unwrap_or(0) + revenue - cost);
        } else {
            self.incomplete += 1;
        }
    }
}

#[laravel::query]
pub struct FinanceRange {
    from: Option<Date>,
    to: Option<Date>,
}

impl FinanceRange {
    pub fn dates(&self) -> laravel::Result<(Date, Date)> {
        let today = laravel::now().in_tz("Asia/Makassar")?.date();
        let start = self.from.unwrap_or(Date::new(today.year(), today.month(), 1)?);
        let end = self.to.unwrap_or(today);
        Ok((start.min(end), start.max(end)))
    }
}

pub async fn index(Query(range): Query<FinanceRange>) -> laravel::Result<Page> {
    let (from, to) = range.dates()?;
    let receipts: Vec<Receipt> = db::table("subscription_receipts")
        .filter(db::col("recorded_on").ge(from) & db::col("recorded_on").le(to))
        .order_by(db::col("recorded_on").desc())
        .order_by(db::col("id").desc())
        .get()
        .await?;

    let mut actual = ResultTotals::default();
    for receipt in &receipts {
        actual.add(receipt.revenue, receipt.cost);
    }

    let mut projected = ResultTotals::default();
    let estimates = Subscription::query()
        .order_by(Subscription::id.desc())
        .get()
        .await?
        .into_iter()
        .map(|subscription| {
            let revenue = subscription.total();
            let cost = subscription.operating_cost();
            projected.add(revenue, cost);

            Estimate {
                subscription_id: subscription.id,
                project_name: subscription.project_name,
                client_name: subscription.client_name,
                period_months: subscription.period_months,
                revenue,
                cost,
            }
        })
        .collect::<Vec<_>>();

    Ok(inertia::render(
        "Finance/Index",
        props! { receipts, actual, estimates, projected, from, to },
    ))
}
