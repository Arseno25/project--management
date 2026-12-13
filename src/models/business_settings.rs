use laravel::db;
use serde::Serialize;

#[derive(db::FromRow, Serialize)]
pub struct BusinessSettings {
    pub name: Option<String>,
    pub billing_address: Option<String>,
    pub payment_note: Option<String>,
    pub reminders_enabled: bool,
    pub reminder_channel: String,
    pub whatsapp_provider: String,
    pub reminder_days: i32,
    pub reminder_on_due: bool,
    #[serde(skip)]
    pub reminder_email_subject: Option<String>,
    #[serde(skip)]
    pub reminder_email_body: Option<String>,
    #[serde(skip)]
    pub reminder_email_body_document: Option<String>,
}

impl BusinessSettings {
    pub const ID: u64 = 1;

    pub async fn load() -> laravel::Result<Self> {
        use laravel::prelude::OrAbort;

        db::table("business_settings")
            .filter(db::col("id").eq(Self::ID))
            .first::<Self>()
            .await?
            .or_abort(500)
    }
}
