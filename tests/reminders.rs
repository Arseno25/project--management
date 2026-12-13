use app::models::{BusinessSettings, Client, Subscription, User};
use laravel::db::{self, values};
use laravel::http::client;
use laravel::mail::{self, Message};
use laravel::model::create;
use laravel::testing::prelude::*;
use laravel::time::civil::Date;

fn with_providers() -> Application {
    app::testing::configure()
        .with_envs([
            ("MAIL_MAILER", "resend"),
            ("RESEND_API_KEY", "re_test"),
            ("WHATSAPP_ACCESS_TOKEN", "test-token"),
            ("WHATSAPP_PHONE_NUMBER_ID", "123456789"),
            ("WHATSAPP_GRAPH_VERSION", "v27.0"),
            ("WHATSAPP_REMINDER_TEMPLATE", "pengingat_tagihan"),
        ])
        .create()
}

#[laravel::test(app = with_providers)]
async fn reminders_require_consent_and_send_once_per_stage_and_channel(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;
    let mail = mail::fake();
    let http = client::fake().with(
        "graph.facebook.com/*",
        client::response().json(json!({"messages": [{"id": "wamid.test"}]})),
    );
    let contact = create!(Client {
        name: "Karya Rupa",
        company: None::<String>,
        email: Some("billing@example.test"),
        whatsapp: Some("+6281234567890"),
        billing_address: None::<String>,
        reminders_enabled: true,
        whatsapp_opt_in: false,
    })
    .await?;
    let due = Date::new(2026, 12, 17)?;
    let subscription = create!(Subscription {
        project_name: "Portal Karya",
        client_name: "Karya Rupa",
        client_id: Some(contact.id),
        domain: "karya.example",
        hosting: "Shared",
        domain_price: 100_000,
        hosting_price: 300_000,
        service_price: 500_000,
        domain_cost: None::<i64>,
        hosting_cost: None::<i64>,
        service_cost: None::<i64>,
        live_on: Some(due),
        paid_period_months: None::<app::models::PaidPeriodMonths>,
    })
    .await?;
    let today = Date::new(2026, 12, 11)?;
    app::reminders::send_due(today).await?;
    mail.assert_nothing_sent();

    app.put("/reminders")
        .acting_as(&user)
        .form([
            ("reminders_enabled", "true"),
            ("reminder_channel", "both"),
            ("reminder_days", "7"),
            ("reminder_on_due", "true"),
        ])
        .await
        .assert_redirect_to("/reminders");

    app::reminders::send_due(today).await?;
    app::reminders::send_due(today).await?;
    mail.assert_sent_times::<Message>(1);
    mail.assert_sent_where::<Message>(|sent| {
        sent.has_to("billing@example.test") && sent.text().is_some_and(|text| text.contains("Rp 900.000"))
    });
    http.assert_sent_count(0);

    db::table("clients")
        .filter(db::col("id").eq(contact.id))
        .update(values! { whatsapp_opt_in: true })
        .await?;
    app::reminders::send_due(today).await?;
    app::reminders::send_due(due).await?;
    app::reminders::send_due(due).await?;
    mail.assert_sent_times::<Message>(2);
    http.assert_sent_count(2);
    app.assert_database_has(
        "reminder_deliveries",
        json!({ "subscription_id": subscription.id, "stage": "due", "channel": "whatsapp", "status": "sent" }),
    )
    .await;
    app.assert_database_count("reminder_deliveries", 4).await;
    assert!(BusinessSettings::load().await?.reminders_enabled);
    Ok(())
}

fn with_waha() -> Application {
    app::testing::configure()
        .with_envs([
            ("WHATSAPP_ACCESS_TOKEN", ""),
            ("WAHA_BASE_URL", "https://waha.example.test/"),
            ("WAHA_API_KEY", ""),
        ])
        .create()
}

#[laravel::test(app = with_waha)]
async fn saved_provider_credentials_are_encrypted_and_dispatch_to_selected_gateway(
    app: Application,
) -> laravel::Result<()> {
    use serde_json::Value;

    let user = User::factory().create().await?;
    let http = client::fake()
        .with(
            "waha.example.test/api/sendText",
            json!({ "id": { "_serialized": "waha.test" } }),
        )
        .with("api.resend.com/emails", json!({ "id": "resend.test" }));

    app.put("/reminders/connections/waha")
        .await
        .assert_redirect_to("/login");
    app.put("/reminders/connections/waha")
        .acting_as(&user)
        .from("/reminders?tab=connections")
        .form([("waha_key", "gateway-test-key"), ("session", "spaces not allowed")])
        .await
        .assert_redirect_back_with_errors(&["session"])
        .assert_session_missing_input("waha_key");

    app.put("/reminders/connections/waha")
        .acting_as(&user)
        .form([("waha_key", "gateway-test-key"), ("session", "billing")])
        .await
        .assert_redirect();
    app.put("/reminders/connections/waha")
        .acting_as(&user)
        .form([("waha_key", ""), ("session", "billing-main")])
        .await
        .assert_redirect();
    app.put("/reminders/connections/email")
        .acting_as(&user)
        .form([
            ("resend_key", "re_saved_provider"),
            ("sender_email", "billing@example.test"),
            ("reply_to", "accounts@example.test"),
        ])
        .await
        .assert_redirect();
    app.put("/reminders/connections/meta")
        .acting_as(&user)
        .form([
            ("access_token", "unused-meta-token"),
            ("phone_id", "12345678"),
            ("version", "v27.0"),
            ("template", "reminder"),
        ])
        .await
        .assert_redirect();

    let stored = db::table("reminder_integrations")
        .value::<String>("waha_key")
        .await?
        .unwrap();
    assert_ne!(stored, "gateway-test-key");
    assert_eq!(laravel::crypt::decrypt_string(&stored)?, "gateway-test-key");
    let page = app.get("/reminders").acting_as(&user).await;
    page.assert_dont_see("gateway-test-key")
        .assert_dont_see("re_saved_provider")
        .assert_dont_see("unused-meta-token")
        .assert_inertia()
        .equals("channels.email", true)
        .equals("channels.meta", true)
        .equals("channels.waha", true)
        .equals("waha.session", "billing-main");

    app.put("/reminders")
        .acting_as(&user)
        .form([
            ("reminders_enabled", "true"),
            ("reminder_channel", "both"),
            ("whatsapp_provider", "waha"),
            ("reminder_days", "2"),
            ("reminder_on_due", "true"),
        ])
        .await
        .assert_redirect_to("/reminders");

    let contact = create!(Client {
        name: "Situs Contoh",
        company: None::<String>,
        email: Some("customer@example.test"),
        whatsapp: Some("+6281234567890"),
        billing_address: None::<String>,
        reminders_enabled: true,
        whatsapp_opt_in: true,
    })
    .await?;
    let due = Date::new(2026, 12, 18)?;
    let subscription = create!(Subscription {
        project_name: "Situs Web Contoh",
        client_name: "Situs Contoh",
        client_id: Some(contact.id),
        domain: "contoh.example",
        hosting: "Shared",
        domain_price: 100_000,
        hosting_price: 300_000,
        service_price: 500_000,
        domain_cost: None::<i64>,
        hosting_cost: None::<i64>,
        service_cost: None::<i64>,
        live_on: Some(due),
        paid_period_months: None::<app::models::PaidPeriodMonths>,
    })
    .await?;
    let today = Date::new(2026, 12, 17)?;
    app::reminders::send_due(today).await?;
    app::reminders::send_due(today).await?;
    http.assert_sent_count(2);
    http.assert_sent(|request| {
        let body = request.json::<Value>().unwrap();
        request.url() == "https://waha.example.test/api/sendText"
            && request.has_header("x-api-key", "gateway-test-key")
            && body["session"] == "billing-main"
            && body["chatId"] == "6281234567890@c.us"
            && body["text"].as_str().is_some_and(|text| text.contains("Rp 900.000"))
    });
    http.assert_sent(|request| {
        let body = request.json::<Value>().unwrap();
        request.url() == "https://api.resend.com/emails"
            && request.has_header("authorization", "Bearer re_saved_provider")
            && body["reply_to"] == "accounts@example.test"
            && body["to"][0] == "customer@example.test"
    });
    app.assert_database_has(
        "reminder_deliveries",
        json!({
            "subscription_id": subscription.id, "provider": "waha", "status": "sent",
        }),
    )
    .await;
    Ok(())
}

#[laravel::test(app = with_waha)]
async fn customized_email_attaches_the_pdf_for_the_current_billing_period(app: Application) -> laravel::Result<()> {
    use base64::{Engine, engine::general_purpose::STANDARD};
    use serde_json::Value;

    let user = User::factory().create().await?;
    let http = client::fake().with("api.resend.com/emails", json!({ "id": "resend.test" }));
    let subject = "Tagihan {{nomor_invoice}} untuk {{nama_klien}}";
    let body = "Halo {{nama_klien}},\nBayar {{nominal}} sebelum {{jatuh_tempo}}.";
    let document = json!({ "type": "doc", "content": [
        { "type": "paragraph", "content": [{ "type": "text", "text": "Halo {{nama_klien}},", "marks": [{ "type": "bold" }] }] },
        { "type": "paragraph", "content": [{ "type": "text", "text": "Bayar {{nominal}} sebelum {{jatuh_tempo}}." }] }
    ] });
    let body_document = document.to_string();
    app.put("/reminders/email-template").await.assert_redirect_to("/login");
    app.put("/reminders/email-template")
        .acting_as(&user)
        .from("/reminders?tab=email-template")
        .form([("subject", "Tagihan {{tidak_dikenal}}"), ("body", "Halo {{nama_klien")])
        .await
        .assert_redirect_back_with_errors(&["subject", "body"]);
    app.put("/reminders/email-template")
        .acting_as(&user)
        .form([("subject", subject), ("body", body), ("body_document", &body_document)])
        .await
        .assert_redirect_to("/reminders?tab=email-template");
    app.get("/reminders?tab=email-template")
        .acting_as(&user)
        .await
        .assert_inertia()
        .equals("email_template.subject", subject)
        .equals("email_template.body", body)
        .equals("email_template.body_document", document);

    app.put("/reminders/connections/email")
        .acting_as(&user)
        .form([
            ("resend_key", "re_saved_provider"),
            ("sender_email", "billing@example.test"),
        ])
        .await
        .assert_redirect();
    app.put("/reminders")
        .acting_as(&user)
        .form([
            ("reminders_enabled", "true"),
            ("reminder_channel", "email"),
            ("reminder_days", "7"),
            ("reminder_on_due", "true"),
        ])
        .await
        .assert_redirect_to("/reminders");

    let contact = create!(Client {
        name: "Rupa <&> Karya",
        company: None::<String>,
        email: Some("customer@example.test"),
        whatsapp: None::<String>,
        billing_address: None::<String>,
        reminders_enabled: true,
        whatsapp_opt_in: false,
    })
    .await?;
    let due = Date::new(2026, 12, 17)?;
    let project = create!(Subscription {
        project_name: "Website Rupa Karya",
        client_name: contact.name.clone(),
        client_id: Some(contact.id),
        domain: "rupakarya.example",
        hosting: "Shared",
        domain_price: 100_000,
        hosting_price: 300_000,
        service_price: 500_000,
        domain_cost: None::<i64>,
        hosting_cost: None::<i64>,
        service_cost: None::<i64>,
        live_on: Some(due),
        paid_period_months: None::<app::models::PaidPeriodMonths>,
    })
    .await?;
    let invoice_url = format!("/subscriptions/{}/invoices", project.id);

    for due_on in ["2026-12-17", "2026-12-18"] {
        app.post(&invoice_url)
            .acting_as(&user)
            .form([
                ("title", "Invoice Rupa Karya"),
                ("sender_name", "Ruang Situs"),
                ("issued_on", "2026-12-11"),
                ("due_on", due_on),
                ("layout", "editorial"),
                ("accent", "#3f4bd6"),
            ])
            .await
            .assert_redirect();
    }
    let draft = app::models::Invoice::query()
        .filter(app::models::Invoice::subscription_id.eq(project.id) & app::models::Invoice::due_on.eq(due))
        .first()
        .await?
        .unwrap();
    let path = format!("/invoices/{}", draft.id);
    app.post(format!("{path}/issue"))
        .acting_as(&user)
        .await
        .assert_redirect_to(&path);
    let invoice = app::models::Invoice::for_reminder(project.id, contact.id, due)
        .await?
        .unwrap();
    let invoice_number = invoice.display_number();
    let filename = format!("{invoice_number}.pdf");
    let recorded_on = laravel::now().in_tz("Asia/Makassar")?.date().to_string();
    let entries = format!("{path}/entries");
    app.post(&entries)
        .acting_as(&user)
        .form([
            ("kind", "payment"),
            ("amount", "250000"),
            ("method", "bank_transfer"),
            ("reference", "CICILAN-1"),
            ("recorded_on", &recorded_on),
        ])
        .await
        .assert_redirect_to(&path);

    app::reminders::send_due(Date::new(2026, 12, 11)?).await?;
    http.assert_sent_count(1);
    http.assert_sent(|request| {
        let mail = request.json::<Value>().unwrap();
        let file = &mail["attachments"][0];
        assert_eq!(mail["to"][0], "customer@example.test");
        assert_eq!(
            mail["subject"],
            format!("Tagihan {invoice_number} untuk Rupa <&> Karya")
        );
        assert!(
            mail["text"]
                .as_str()
                .unwrap()
                .contains("Bayar Rp 650.000 sebelum 17 Desember 2026.")
        );
        let html = mail["html"].as_str().unwrap();
        assert!(html.contains("<strong>Halo Rupa &lt;&amp;&gt; Karya,</strong>"));
        assert!(html.contains("Jasa website"));
        assert_eq!(file["filename"], filename);
        assert_eq!(file["content_type"], "application/pdf");
        let bytes = STANDARD.decode(file["content"].as_str().unwrap()).unwrap();
        assert!(bytes.starts_with(b"%PDF-"));
        assert!(bytes.len() > 1000);
        true
    });
    app.post(&entries)
        .acting_as(&user)
        .form([
            ("kind", "payment"),
            ("amount", "650000"),
            ("method", "bank_transfer"),
            ("reference", "PELUNASAN-1"),
            ("recorded_on", &recorded_on),
        ])
        .await
        .assert_redirect_to(&path);
    app::reminders::send_due(due).await?;
    http.assert_sent_count(1);
    Ok(())
}

#[laravel::test(app = with_providers)]
async fn a_failed_reminder_gets_five_retries_and_can_be_replaced_once(app: Application) -> laravel::Result<()> {
    use laravel::time::{Span, Timestamp};

    let start: Timestamp = "2026-12-17T01:00:00Z".parse()?;
    app.travel_to(start);
    let due = Date::new(2026, 12, 17)?;
    let user = User::factory().create().await?;
    let http = client::fake().with(
        "api.resend.com/emails",
        (0..6)
            .fold(client::sequence(), |sequence, _| {
                sequence.push(
                    client::response()
                        .status(403)
                        .json(json!({ "message": "provider payload is private" })),
                )
            })
            .push(client::response().json(json!({ "id": "resend.replacement" }))),
    );
    app.put("/reminders")
        .acting_as(&user)
        .form([
            ("reminders_enabled", "true"),
            ("reminder_channel", "email"),
            ("reminder_days", "7"),
            ("reminder_on_due", "true"),
        ])
        .await
        .assert_redirect_to("/reminders");
    let contact = create!(Client {
        name: "Studio Uji",
        company: None::<String>,
        email: Some("billing@example.test"),
        whatsapp: None::<String>,
        billing_address: None::<String>,
        reminders_enabled: true,
        whatsapp_opt_in: false,
    })
    .await?;
    let project = create!(Subscription {
        project_name: "Situs uji",
        client_name: "Studio Uji",
        client_id: Some(contact.id),
        domain: "studio.example",
        hosting: "Cloud",
        domain_price: 100_000,
        hosting_price: 300_000,
        service_price: 500_000,
        domain_cost: None::<i64>,
        hosting_cost: None::<i64>,
        service_cost: None::<i64>,
        live_on: Some(due),
        paid_period_months: None::<app::models::PaidPeriodMonths>,
    })
    .await?;

    let reason = "Resend mengembalikan HTTP 403. Periksa kredensial dan izin pengiriman.";
    for attempt in 1..=6 {
        app.travel_to(start.checked_add(Span::new().minutes(15 * (attempt - 1)))?);
        app::reminders::send_due(due).await?;
        app::reminders::send_due(due).await?;
        http.assert_sent_count(attempt as usize);
        app.assert_database_has(
            "reminder_deliveries",
            json!({
                "subscription_id": project.id,
                "status": if attempt == 6 { "failed" } else { "retrying" },
                "attempts": attempt,
                "failure_reason": reason,
            }),
        )
        .await;
    }
    app.travel_to(start.checked_add(Span::new().hours(3))?);
    app::reminders::send_due(due).await?;
    http.assert_sent_count(6);
    let original = db::table("reminder_deliveries").value::<u64>("id").await?.unwrap();
    let endpoint = format!("/reminders/deliveries/{original}/replacement");
    app.post(&endpoint).await.assert_redirect_to("/login");
    app.get("/reminders")
        .acting_as(&user)
        .await
        .assert_inertia()
        .equals("max_attempts", 6)
        .equals("deliveries.0.failure_reason", reason);

    for _ in 0..2 {
        app.post(&endpoint)
            .acting_as(&user)
            .await
            .assert_redirect_to("/reminders");
    }
    app.assert_database_count("reminder_deliveries", 2).await;
    app.assert_database_has(
        "reminder_deliveries",
        json!({
            "subscription_id": project.id, "generation": 1, "attempts": 0, "status": "queued",
        }),
    )
    .await;
    app::reminders::send_due(due).await?;
    http.assert_sent_count(7);
    app.assert_database_has(
        "reminder_deliveries",
        json!({
            "id": original, "attempts": 6, "status": "failed", "failure_reason": reason,
        }),
    )
    .await;
    app.assert_database_has(
        "reminder_deliveries",
        json!({
            "subscription_id": project.id, "generation": 1, "attempts": 1, "status": "sent",
        }),
    )
    .await;
    Ok(())
}
