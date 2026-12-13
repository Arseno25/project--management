use laravel::db::{self, values};
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use laravel::validation::InvalidInput;

use crate::models::BusinessSettings;
use crate::reminder_connections::IntegrationSettings;

use crate::reminder_deliveries::{Delivery, MAX_ATTEMPTS};

#[laravel::input]
#[validate(authenticated)]
pub struct ReminderInput {
    reminders_enabled: bool,
    #[validate(required, one_of("email", "whatsapp", "both"))]
    reminder_channel: String,
    #[validate(one_of("meta", "waha"))]
    whatsapp_provider: Option<String>,
    #[validate(required, min_value(1), max_value(30))]
    reminder_days: i32,
    reminder_on_due: bool,
}

pub async fn index() -> laravel::Result<Page> {
    let settings = BusinessSettings::load().await?;
    let email_template = crate::reminder_email::editor(&settings);
    let integrations = IntegrationSettings::load().await?;
    let channels = integrations.connections().status();
    let email = serde_json::json!({
        "key_saved": integrations.resend_key.is_some(),
        "sender_email": integrations.sender_email,
        "sender_name": integrations.sender_name,
        "reply_to": integrations.reply_to,
    });
    let meta = serde_json::json!({
        "token_saved": integrations.meta_token.is_some(),
        "phone_id": integrations.meta_phone_id,
        "version": integrations.meta_version,
        "template": integrations.meta_template,
        "language": integrations.meta_language,
    });
    let waha = serde_json::json!({
        "key_saved": integrations.waha_key.is_some(),
        "session": integrations.waha_session,
    });
    let deliveries = db::table("reminder_deliveries")
        .order_by(db::col("id").desc())
        .limit(50)
        .get::<Delivery>()
        .await?;
    let max_attempts = MAX_ATTEMPTS;
    Ok(inertia::render(
        "Reminders/Index",
        props! { settings, channels, deliveries, email, meta, waha, email_template, max_attempts },
    ))
}

pub async fn update(Valid(input): Valid<ReminderInput>) -> laravel::Result<Redirect> {
    let channels = IntegrationSettings::load().await?.connections().status();
    let provider = match input.whatsapp_provider {
        Some(provider) => provider,
        None => BusinessSettings::load().await?.whatsapp_provider,
    };
    let email_missing = input.reminder_channel != "whatsapp" && !channels.email;
    let whatsapp_missing = input.reminder_channel != "email" && !channels.whatsapp(&provider);
    if input.reminders_enabled && (email_missing || whatsapp_missing) {
        let mut errors = InvalidInput::new();
        errors.add(
            "reminder_channel",
            "Konfigurasikan kanal yang dipilih di server sebelum mengaktifkannya.",
        );
        return Err(errors.into());
    }

    db::table("business_settings")
        .filter(db::col("id").eq(BusinessSettings::ID))
        .update(values! {
            reminders_enabled: input.reminders_enabled,
            reminder_channel: input.reminder_channel,
            whatsapp_provider: provider,
            reminder_days: input.reminder_days,
            reminder_on_due: input.reminder_on_due,
        })
        .await?;
    inertia::flash("message", "Pengaturan pengingat disimpan.")?;
    Ok(redirect!(index))
}
