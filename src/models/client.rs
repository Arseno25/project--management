use laravel::model::model;
use laravel::time::Timestamp;

#[model]
pub struct Client {
    pub id: u64,
    pub name: String,
    pub company: Option<String>,
    pub email: Option<String>,
    pub whatsapp: Option<String>,
    pub billing_address: Option<String>,
    pub reminders_enabled: bool,
    pub whatsapp_opt_in: bool,
    #[serde(skip)]
    pub created_at: Timestamp,
    #[serde(skip)]
    pub updated_at: Timestamp,
}
