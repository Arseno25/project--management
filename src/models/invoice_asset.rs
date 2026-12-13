use laravel::model::model;
use laravel::time::Timestamp;

#[model]
pub struct InvoiceAsset {
    pub id: u64,
    #[serde(skip)]
    pub user_id: u64,
    pub kind: String,
    pub name: String,
    #[serde(skip)]
    pub data_url: String,
    #[serde(skip)]
    pub created_at: Timestamp,
    #[serde(skip)]
    pub updated_at: Timestamp,
}

impl InvoiceAsset {
    pub async fn owned(id: u64, user_id: u64) -> laravel::Result<Option<Self>> {
        Self::query()
            .filter(Self::id.eq(id) & Self::user_id.eq(user_id))
            .first()
            .await
    }
}
