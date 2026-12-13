use laravel::db;
use laravel::model::model;
use laravel::time::{Timestamp, civil::Date};
use serde::{Deserialize, Serialize};

use super::Subscription;

#[model]
pub struct Invoice {
    pub id: u64,
    #[serde(skip)]
    pub user_id: u64,
    pub subscription_id: Option<u64>,
    pub project_id: Option<u64>,
    pub project_task_id: Option<u64>,
    #[serde(skip)]
    pub client_id: Option<u64>,
    pub project: InvoiceProject,
    pub title: String,
    pub sender_name: String,
    pub sender_details: Option<String>,
    pub client_details: Option<String>,
    pub issued_on: Date,
    pub due_on: Option<Date>,
    pub notes: Option<String>,
    pub layout: String,
    pub accent: String,
    pub logo: Option<String>,
    pub signature: Option<String>,
    pub stamp: Option<String>,
    pub background_image: Option<String>,
    pub customization: Option<InvoiceCustomization>,
    #[default]
    pub status: String,
    #[default]
    pub company_shared: bool,
    pub number: Option<String>,
    pub issued_total: Option<i64>,
    pub published_at: Option<Timestamp>,
    pub cycle_on: Option<Date>,
    pub order_reference: Option<String>,
    pub tax_reference: Option<String>,
    pub replaces_invoice_id: Option<u64>,
    #[default]
    #[serde(skip)]
    pub portal_version: i32,
    #[serde(skip)]
    pub portal_expires_on: Option<Date>,
    #[serde(skip)]
    pub created_at: Timestamp,
    #[serde(skip)]
    pub updated_at: Timestamp,
}

impl Invoice {
    pub async fn for_reminder(subscription_id: u64, client_id: u64, due_on: Date) -> laravel::Result<Option<Self>> {
        Self::query()
            .filter(
                Self::subscription_id.eq(subscription_id)
                    & Self::client_id.eq(client_id)
                    & (Self::due_on.eq(due_on) | Self::cycle_on.eq(due_on))
                    & Self::status.is_in(["issued", "legacy", "void"]),
            )
            .order_by(Self::status.asc())
            .order_by(Self::id.desc())
            .first()
            .await
    }

    pub fn total(&self) -> i64 {
        if let Some(total) = self.issued_total {
            return total;
        }
        self.customization
            .as_ref()
            .and_then(|settings| settings.billing.as_ref())
            .map_or(self.project.total, |billing| billing.total(self.project.total))
    }

    pub fn editable(&self) -> bool {
        matches!(self.status.as_str(), "draft" | "legacy")
    }

    pub fn display_number(&self) -> String {
        self.number.clone().unwrap_or_else(|| format!("INV-{:06}", self.id))
    }

    pub fn billing_lines(&self) -> Vec<(String, i64)> {
        let mut lines = if self.project.domain.is_empty() {
            Vec::new()
        } else {
            vec![
                ("Domain".to_owned(), self.project.domain_price),
                ("Hosting".to_owned(), self.project.hosting_price),
                ("Jasa website".to_owned(), self.project.service_price),
            ]
        };
        lines.extend(
            self.project
                .extra_charges
                .iter()
                .map(|item| (item.label.clone(), i64::from(item.quantity) * item.unit_price)),
        );
        if let Some(billing) = self
            .customization
            .as_ref()
            .and_then(|settings| settings.billing.as_ref())
        {
            lines.extend(
                billing
                    .extras
                    .iter()
                    .map(|item| (item.label.clone(), i64::from(item.quantity) * item.unit_price)),
            );
            if billing.discount > 0 {
                lines.push(("Diskon".to_owned(), -billing.discount));
            }
            if billing.tax_rate > 0 {
                let taxable = billing.subtotal(self.project.total) - billing.discount;
                lines.push((format!("Pajak ({}%)", billing.tax_rate), self.total() - taxable));
            }
        }
        lines
    }

    pub fn require_owner(&self, user_id: u64) -> laravel::Result<()> {
        laravel::abort_unless(self.user_id == user_id, 404)
    }

    pub fn require_access(&self, user: &super::User) -> laravel::Result<()> {
        laravel::abort_unless(
            self.user_id == user.id || (self.company_shared && user.invoice_role.is_some()),
            404,
        )
    }

    pub fn require_permission(&self, user: &super::User, permission: &str) -> laravel::Result<()> {
        self.require_access(user)?;
        laravel::abort_unless(user.invoice_access(permission), 403)
    }

    pub async fn summaries(user: &super::User) -> laravel::Result<Vec<InvoiceSummary>> {
        Self::filtered_summaries(user, None, None).await
    }

    pub async fn summaries_for(user: &super::User, client_id: Option<u64>) -> laravel::Result<Vec<InvoiceSummary>> {
        Self::filtered_summaries(user, client_id, None).await
    }

    pub async fn project_summaries(user: &super::User, project_id: u64) -> laravel::Result<Vec<InvoiceSummary>> {
        Self::filtered_summaries(user, None, Some(project_id)).await
    }

    async fn filtered_summaries(
        user: &super::User,
        client_id: Option<u64>,
        project_id: Option<u64>,
    ) -> laravel::Result<Vec<InvoiceSummary>> {
        let user_id = user.id;
        let team = user.invoice_role.is_some();
        let invoices: Vec<InvoiceSummaryRow> = db::query!(
            "SELECT i.id, i.user_id, i.client_id, i.project_id, i.project_task_id, i.project, i.title, i.issued_on, i.due_on, i.customization, i.number, i.status, i.issued_total,
                    COALESCE(SUM(e.amount) FILTER (WHERE e.kind = 'payment'), 0)::bigint AS paid,
                    COALESCE(SUM(e.amount) FILTER (WHERE e.kind = 'payment' AND e.method <> 'withholding'), 0)::bigint AS cash_paid,
                    COALESCE(SUM(e.amount) FILTER (WHERE e.kind = 'credit'), 0)::bigint AS credited
             FROM invoices i
             LEFT JOIN invoice_entries e ON e.invoice_id = i.id AND e.reversed_at IS NULL
             WHERE (i.user_id = {user_id} OR ({team} AND i.company_shared))
               AND ({client_id}::bigint IS NULL OR i.client_id = {client_id})
               AND ({project_id}::bigint IS NULL OR i.project_id = {project_id})
             GROUP BY i.id ORDER BY i.id DESC"
        )
            .select_as()
            .await?;
        Ok(invoices
            .into_iter()
            .map(|row| {
                let billing = row
                    .customization
                    .as_ref()
                    .and_then(|settings| settings.billing.as_ref());
                let total = row
                    .issued_total
                    .unwrap_or_else(|| billing.map_or(row.project.total, |billing| billing.total(row.project.total)));
                let remaining = if row.status == "issued" {
                    (total - row.paid - row.credited).max(0)
                } else {
                    0
                };
                InvoiceSummary { row, total, remaining }
            })
            .collect())
    }
}

#[derive(Clone, Debug, db::Json, Deserialize, PartialEq, Serialize)]
#[serde(deny_unknown_fields)]
pub struct InvoiceCustomization {
    pub blocks: Vec<InvoiceBlock>,
    pub density: InvoiceDensity,
    pub payments: Vec<InvoicePayment>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub billing: Option<InvoiceBilling>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub table: Option<InvoiceTable>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub typography: Option<InvoiceTypography>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub paper: Option<InvoicePaperDesign>,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(tag = "kind", rename_all = "snake_case", deny_unknown_fields)]
pub enum InvoicePaperDesign {
    Template,
    Plain,
    Solid {
        color: String,
    },
    Gradient {
        start: String,
        end: String,
        direction: PaperGradientDirection,
    },
    Pattern {
        pattern: PaperPattern,
        color: String,
    },
    Image {
        fit: PaperImageFit,
        overlay: u8,
    },
}

impl InvoicePaperDesign {
    pub fn valid(&self) -> bool {
        fn hex(color: &str) -> bool {
            color.len() == 7 && color.starts_with('#') && color.as_bytes()[1..].iter().all(u8::is_ascii_hexdigit)
        }

        match self {
            Self::Solid { color } | Self::Pattern { color, .. } => hex(color),
            Self::Gradient { start, end, .. } => hex(start) && hex(end),
            Self::Image { overlay, .. } => (78..=100).contains(overlay),
            Self::Template | Self::Plain => true,
        }
    }
}

#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum PaperGradientDirection {
    Horizontal,
    Vertical,
    Diagonal,
}

#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum PaperPattern {
    Grid,
    Dots,
    Lines,
}

#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum PaperImageFit {
    Cover,
    Contain,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(deny_unknown_fields)]
pub struct InvoiceTypography {
    pub font: InvoiceFont,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub title_size: Option<u8>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub body_size: Option<u8>,
}

#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum InvoiceFont {
    Template,
    Sans,
    Serif,
    Mono,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(deny_unknown_fields)]
pub struct InvoiceTable {
    pub style: InvoiceTableStyle,
    pub description: String,
    pub amount: String,
    pub quantity: bool,
    pub unit_price: bool,
}

#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum InvoiceTableStyle {
    Lined,
    Striped,
    Plain,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(deny_unknown_fields)]
pub struct InvoiceBilling {
    pub extras: Vec<InvoiceCharge>,
    pub discount: i64,
    pub tax_rate: u8,
}

impl InvoiceBilling {
    pub fn subtotal(&self, project_total: i64) -> i64 {
        project_total
            + self
                .extras
                .iter()
                .map(|item| i64::from(item.quantity) * item.unit_price)
                .sum::<i64>()
    }

    pub fn total(&self, project_total: i64) -> i64 {
        let taxable = self.subtotal(project_total) - self.discount;
        taxable + (taxable * i64::from(self.tax_rate) + 50) / 100
    }
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(deny_unknown_fields)]
pub struct InvoiceCharge {
    pub label: String,
    pub quantity: u16,
    pub unit_price: i64,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(deny_unknown_fields)]
pub struct InvoicePayment {
    pub method: String,
    pub provider: String,
    pub account: String,
    pub holder: String,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(deny_unknown_fields)]
pub struct InvoiceBlock {
    pub id: InvoiceBlockId,
    pub width: InvoiceBlockWidth,
    pub align: InvoiceBlockAlignment,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub width_percent: Option<u8>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub min_height: Option<u16>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub grid: Option<InvoiceBlockGrid>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub surface: Option<InvoiceBlockSurface>,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub hidden: bool,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(deny_unknown_fields)]
pub struct InvoiceBlockGrid {
    pub column: u8,
    pub span: u8,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub starts_row: bool,
}

#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum InvoiceBlockSurface {
    Plain,
    Tint,
    Rule,
}

#[derive(Clone, Copy, Debug, Deserialize, Eq, Hash, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum InvoiceBlockId {
    Title,
    Logo,
    Sender,
    Client,
    IssuedOn,
    DueOn,
    Project,
    Items,
    Total,
    Payments,
    Notes,
    Signature,
    Stamp,
}

impl InvoiceBlockId {
    pub const COUNT: usize = 13;
}

#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum InvoiceBlockWidth {
    Full,
    Half,
}

#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum InvoiceBlockAlignment {
    Left,
    Center,
    Right,
}

#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum InvoiceDensity {
    Compact,
    Comfortable,
    Spacious,
}

#[derive(Serialize)]
pub struct InvoiceSummary {
    #[serde(flatten)]
    pub row: InvoiceSummaryRow,
    pub total: i64,
    pub remaining: i64,
}

#[derive(db::FromRow, Serialize)]
pub struct InvoiceSummaryRow {
    pub id: u64,
    #[serde(skip)]
    pub user_id: u64,
    pub client_id: Option<u64>,
    pub project_id: Option<u64>,
    pub project_task_id: Option<u64>,
    pub project: InvoiceProject,
    title: String,
    issued_on: Date,
    pub due_on: Option<Date>,
    pub number: Option<String>,
    pub status: String,
    pub paid: i64,
    pub cash_paid: i64,
    pub credited: i64,
    #[serde(skip)]
    issued_total: Option<i64>,
    #[serde(skip)]
    customization: Option<InvoiceCustomization>,
}

#[derive(Clone, Debug, db::Json, Deserialize, PartialEq, Serialize)]
pub struct InvoiceProject {
    pub project_name: String,
    pub client_name: String,
    pub domain: String,
    hosting: String,
    domain_price: i64,
    hosting_price: i64,
    service_price: i64,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    extra_charges: Vec<InvoiceCharge>,
    pub total: i64,
}

impl From<Subscription> for InvoiceProject {
    fn from(subscription: Subscription) -> Self {
        let extra_charges = subscription
            .charge_items()
            .iter()
            .map(|item| InvoiceCharge {
                label: item.label.clone(),
                quantity: 1,
                unit_price: item.price,
            })
            .collect();
        Self {
            total: subscription.total(),
            project_name: subscription.project_name,
            client_name: subscription.client_name,
            domain: subscription.domain,
            hosting: subscription.hosting,
            domain_price: subscription.domain_price,
            hosting_price: subscription.hosting_price,
            service_price: subscription.service_price,
            extra_charges,
        }
    }
}

impl InvoiceProject {
    pub fn one_off(client_name: String, label: String, amount: i64) -> Self {
        Self {
            project_name: label.clone(),
            client_name,
            domain: String::new(),
            hosting: String::new(),
            domain_price: 0,
            hosting_price: 0,
            service_price: 0,
            total: amount,
            extra_charges: vec![InvoiceCharge {
                label,
                quantity: 1,
                unit_price: amount,
            }],
        }
    }
}
