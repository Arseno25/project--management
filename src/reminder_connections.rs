use base64::{Engine, engine::general_purpose::STANDARD};
use laravel::config::mail::MailerConfig;
use laravel::crypt;
use laravel::db;
use laravel::http::client;
use laravel::mail::{self, Attachment, Message};
use laravel::prelude::OrAbort;
use serde::Serialize;
use serde_json::{Value, json};

use crate::config::services::{Waha, WhatsApp};
use crate::reminder_email::ReminderEmail;

#[derive(db::FromRow)]
pub struct IntegrationSettings {
    pub resend_key: Option<String>,
    pub sender_email: Option<String>,
    pub sender_name: Option<String>,
    pub reply_to: Option<String>,
    pub meta_token: Option<String>,
    pub meta_phone_id: Option<String>,
    pub meta_version: Option<String>,
    pub meta_template: Option<String>,
    pub meta_language: Option<String>,
    pub waha_key: Option<String>,
    pub waha_session: Option<String>,
}

impl IntegrationSettings {
    pub const ID: u64 = 1;

    pub async fn load() -> laravel::Result<Self> {
        db::table("reminder_integrations")
            .filter(db::col("id").eq(Self::ID))
            .first::<Self>()
            .await?
            .or_abort(500)
    }

    pub fn connections(&self) -> Connections {
        let config = laravel::config();
        let server_meta = config.get::<WhatsApp>();
        let server_waha = config.get::<Waha>();
        let email_env = matches!(
            config.mail.mailers.get(&config.mail.default),
            Some(MailerConfig::Resend(resend)) if !resend.key.trim().is_empty()
        );
        Connections {
            email: Email {
                token: decrypt(self.resend_key.as_deref()),
                env: self.resend_key.is_none() && email_env,
                sender_email: self.sender_email.clone(),
                sender_name: self.sender_name.clone(),
                reply_to: self.reply_to.clone(),
            },
            meta: WhatsApp {
                token: match self.meta_token.as_deref() {
                    Some(token) => decrypt(Some(token)),
                    None => server_meta
                        .and_then(|config| configured(config.token.as_deref()))
                        .map(str::to_owned),
                },
                phone_number_id: self
                    .meta_phone_id
                    .clone()
                    .or_else(|| server_meta?.phone_number_id.clone()),
                version: self.meta_version.clone().or_else(|| server_meta?.version.clone()),
                template: self.meta_template.clone().or_else(|| server_meta?.template.clone()),
                language: self.meta_language.clone().or_else(|| server_meta?.language.clone()),
            },
            waha: WahaConnection {
                base_url: server_waha
                    .and_then(|config| configured(config.base_url.as_deref()))
                    .map(str::to_owned),
                key: match self.waha_key.as_deref() {
                    Some(key) => decrypt(Some(key)),
                    None => server_waha
                        .and_then(|config| configured(config.key.as_deref()))
                        .map(str::to_owned),
                },
                session: self
                    .waha_session
                    .clone()
                    .or_else(|| server_waha?.session.clone())
                    .filter(|value| !value.trim().is_empty())
                    .unwrap_or_else(|| "default".to_owned()),
            },
        }
    }
}

fn configured(value: Option<&str>) -> Option<&str> {
    value.map(str::trim).filter(|value| !value.is_empty())
}

fn decrypt(value: Option<&str>) -> Option<String> {
    value.and_then(|value| crypt::decrypt_string(value).ok())
}

pub struct Connections {
    pub email: Email,
    pub meta: WhatsApp,
    pub waha: WahaConnection,
}

#[derive(Serialize)]
pub struct Channels {
    pub email: bool,
    pub meta: bool,
    pub waha: bool,
    pub waha_endpoint: bool,
}

impl Connections {
    pub fn status(&self) -> Channels {
        Channels {
            email: self.email.ready(),
            meta: self.meta.ready(),
            waha: self.waha.ready(),
            waha_endpoint: self.waha.base_url.is_some(),
        }
    }
}

impl Channels {
    pub fn whatsapp(&self, provider: &str) -> bool {
        match provider {
            "meta" => self.meta,
            "waha" => self.waha,
            _ => false,
        }
    }
}

pub struct Email {
    token: Option<String>,
    env: bool,
    sender_email: Option<String>,
    sender_name: Option<String>,
    reply_to: Option<String>,
}

impl Email {
    fn ready(&self) -> bool {
        self.env || (self.token.is_some() && self.sender_email.is_some())
    }

    pub async fn send(&self, recipient: &str, email: ReminderEmail) -> laravel::Result<()> {
        let ReminderEmail {
            subject,
            text,
            html,
            attachment,
        } = email;
        if let (Some(token), Some(sender)) = (&self.token, &self.sender_email) {
            let from = self
                .sender_name
                .as_deref()
                .map_or_else(|| sender.clone(), |name| format!("{name} <{sender}>"));
            let mut payload =
                json!({ "from": from, "to": [recipient], "subject": subject, "text": text, "html": html });
            if let Some(file) = attachment {
                payload["attachments"] = json!([{
                    "filename": file.filename,
                    "content": STANDARD.encode(file.bytes),
                    "content_type": "application/pdf",
                }]);
            }
            if let Some(reply_to) = &self.reply_to {
                payload["reply_to"] = json!(reply_to);
            }
            let response: Value = client::post("https://api.resend.com/emails")
                .token(token)
                .json(payload)
                .ensure_successful()
                .await?
                .json()?;
            return require_id(&response, "/id");
        }

        let mut message = Message::new().subject(subject).text(text).html(html);
        if let Some(file) = attachment {
            message = message.attach(Attachment::from_bytes(file.bytes, file.filename).content_type("application/pdf"));
        }
        if self.sender_email.is_some() || self.sender_name.is_some() {
            let config = laravel::config();
            let sender = self.sender_email.as_deref().unwrap_or(config.mail.from.email());
            let name = self.sender_name.as_deref().or_else(|| config.mail.from.name());
            message = match name {
                Some(name) => message.from((sender, name)),
                None => message.from(sender),
            };
        }
        if let Some(reply_to) = &self.reply_to {
            message = message.reply_to(reply_to.as_str());
        }
        mail::to(recipient).send(message).await.map(|_| ())
    }
}

pub struct WahaConnection {
    base_url: Option<String>,
    key: Option<String>,
    session: String,
}

impl WahaConnection {
    fn ready(&self) -> bool {
        self.base_url
            .as_deref()
            .is_some_and(|url| url.starts_with("https://") || url.starts_with("http://"))
            && self.key.is_some()
    }

    pub async fn send(&self, phone: &str, body: String) -> laravel::Result<()> {
        let base = self.base_url.as_deref().unwrap_or_default().trim_end_matches('/');
        let response: Value = client::post(format!("{base}/api/sendText"))
            .configure_transport(|transport| transport.redirect(client::reqwest::redirect::Policy::none()))
            .header("X-Api-Key", self.key.as_deref().unwrap_or_default())
            .json(json!({
                "session": self.session,
                "chatId": format!("{}@c.us", phone.trim_start_matches('+')),
                "text": body,
            }))
            .ensure_successful()
            .await?
            .json()?;
        // WAHA engines use either a string ID or an object with a serialized ID.
        if response.get("id").is_some_and(|id| id.is_string() || id.is_object()) {
            Ok(())
        } else {
            Err(std::io::Error::other("WAHA response did not include a message ID").into())
        }
    }
}

pub fn require_id(response: &Value, path: &str) -> laravel::Result<()> {
    if response
        .pointer(path)
        .and_then(Value::as_str)
        .is_some_and(|id| !id.is_empty())
    {
        Ok(())
    } else {
        Err(std::io::Error::other("Provider response did not include a message ID").into())
    }
}
