use laravel::config::Section;

#[derive(Debug, Clone, Section)]
pub struct Sentry {
    #[env("SENTRY_DSN")]
    pub dsn: Option<String>,
}

#[derive(Clone, Section)]
pub struct WhatsApp {
    #[env("WHATSAPP_ACCESS_TOKEN")]
    pub token: Option<String>,
    #[env("WHATSAPP_PHONE_NUMBER_ID")]
    pub phone_number_id: Option<String>,
    #[env("WHATSAPP_GRAPH_VERSION")]
    pub version: Option<String>,
    #[env("WHATSAPP_REMINDER_TEMPLATE")]
    pub template: Option<String>,
    #[env("WHATSAPP_TEMPLATE_LANGUAGE")]
    pub language: Option<String>,
}

impl WhatsApp {
    pub fn ready(&self) -> bool {
        self.token.as_deref().is_some_and(|token| !token.trim().is_empty())
            && self
                .phone_number_id
                .as_deref()
                .is_some_and(|id| !id.is_empty() && id.bytes().all(|byte| byte.is_ascii_digit()))
            && self.version.as_deref().is_some_and(|version| {
                version
                    .strip_prefix('v')
                    .and_then(|version| version.split_once('.'))
                    .is_some_and(|(major, minor)| {
                        [major, minor]
                            .iter()
                            .all(|part| !part.is_empty() && part.bytes().all(|byte| byte.is_ascii_digit()))
                    })
            })
            && self
                .template
                .as_deref()
                .is_some_and(|template| !template.trim().is_empty())
    }
}

#[derive(Clone, Section)]
pub struct Waha {
    #[env("WAHA_BASE_URL")]
    pub base_url: Option<String>,
    #[env("WAHA_API_KEY")]
    pub key: Option<String>,
    #[env("WAHA_SESSION")]
    pub session: Option<String>,
}

#[derive(Clone, Section)]
pub struct Midtrans {
    #[env("MIDTRANS_SERVER_KEY")]
    pub key: Option<String>,
    #[env("MIDTRANS_PRODUCTION", default = false)]
    pub production: bool,
    #[env("MIDTRANS_ORDER_PREFIX")]
    pub order_prefix: Option<String>,
}

#[derive(Clone, Section)]
pub struct ProjectBriefAi {
    #[env("AI_BASE_URL")]
    pub base_url: Option<String>,
    #[env("AI_API_KEY")]
    pub key: Option<String>,
    #[env("AI_MODEL")]
    pub model: Option<String>,
    #[env("AI_RESPONSE_FORMAT", default = "json_schema")]
    pub response_format: String,
}
