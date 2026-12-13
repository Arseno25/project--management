use app::models::{Client, Invoice, User};
use laravel::db::{self, values};
use laravel::model::create;
use laravel::testing::prelude::*;

#[laravel::test]
async fn issuance_freezes_pdf_and_tracks_partial_payments_per_invoice(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;
    let outsider = User::factory().create().await?;
    let invoice = draft(&app, &user).await?;
    let path = format!("/invoices/{}", invoice.id);
    let client_path = format!("/clients/{}", invoice.client_id.unwrap());
    let issue = format!("{path}/issue");
    let entries = format!("{path}/entries");
    assert_eq!(invoice.status, "draft");
    assert!(invoice.number.is_none());
    app.get(&client_path)
        .acting_as(&user)
        .await
        .assert_inertia()
        .equals("billing.issued", 0)
        .has_count("invoices", 1);

    app.post(&issue).acting_as(&outsider).await.assert_not_found();
    app.post(&issue).acting_as(&user).await.assert_redirect_to(&path);
    let final_invoice = Invoice::find_or_fail(invoice.id).await?;
    assert_eq!(final_invoice.issued_total, Some(1_250_000));
    assert_eq!(final_invoice.status, "issued");
    app.get(&client_path)
        .acting_as(&user)
        .await
        .assert_inertia()
        .equals("billing.open", 1)
        .equals("billing.with_deposit", 0);
    assert!(final_invoice.number.unwrap().starts_with("INV-"));
    app.get(format!("{path}/pdf")).acting_as(&user).await.assert_ok();
    app.get(format!("{path}/pdf"))
        .acting_as(&outsider)
        .await
        .assert_not_found();
    app.get(format!("{path}/edit"))
        .acting_as(&user)
        .await
        .assert_status(409);

    let today = laravel::now().in_tz("Asia/Makassar")?.date().to_string();
    for _ in 0..2 {
        app.post(&entries)
            .acting_as(&user)
            .form([
                ("kind", "payment"),
                ("amount", "500000"),
                ("method", "bank_transfer"),
                ("reference", "BANKING-001"),
                ("recorded_on", &today),
            ])
            .await
            .assert_redirect_to(&path);
    }
    let entry_id: i64 = db::table("invoice_entries")
        .filter(db::col("invoice_id").eq(invoice.id))
        .value("id")
        .await?
        .unwrap();
    app.get(&path)
        .acting_as(&user)
        .await
        .assert_inertia()
        .equals("balance.paid", 500_000)
        .equals("balance.remaining", 750_000)
        .has_count("entries", 1);
    app.get(&client_path)
        .acting_as(&user)
        .await
        .assert_inertia()
        .equals("billing.with_deposit", 1)
        .equals("billing.cash_paid", 500_000);
    app.get(&client_path)
        .acting_as(&outsider)
        .await
        .assert_inertia()
        .equals("billing.issued", 0)
        .has_count("invoices", 0);
    app.get("/finance/receivables")
        .acting_as(&user)
        .await
        .assert_inertia()
        .equals("invoices.0.remaining", 750_000)
        .has_count("invoices", 1);
    app.get("/finance/receivables")
        .acting_as(&outsider)
        .await
        .assert_inertia()
        .has_count("invoices", 0);

    app.delete(format!("{entries}/{entry_id}"))
        .acting_as(&user)
        .form([("reason", "Salah memilih mutasi")])
        .await
        .assert_redirect_to(&path);
    app.get(&path)
        .acting_as(&user)
        .await
        .assert_inertia()
        .equals("balance.remaining", 1_250_000)
        .has_count("entries", 1);
    app.delete(&issue)
        .acting_as(&user)
        .form([("reason", "Kontrak direvisi")])
        .await
        .assert_redirect_to(&path);
    app.get(&path)
        .acting_as(&user)
        .await
        .assert_inertia()
        .equals("invoice.status", "void");
    app.get(format!("{path}/pdf")).acting_as(&user).await.assert_ok();
    app.get("/finance/receivables")
        .acting_as(&user)
        .await
        .assert_inertia()
        .has_count("invoices", 0);
    Ok(())
}

#[laravel::test]
async fn finance_can_request_approval_and_viewer_cannot_issue(app: Application) -> laravel::Result<()> {
    let admin = User::factory().create().await?;
    let finance = User::factory().create().await?;
    let approver = User::factory().create().await?;
    let viewer = User::factory().create().await?;
    for (user, role) in [
        (&admin, "admin"),
        (&finance, "finance"),
        (&approver, "approver"),
        (&viewer, "viewer"),
    ] {
        db::table("users")
            .filter(db::col("id").eq(user.id))
            .update(values! { invoice_role: role })
            .await?;
    }
    let finance = User::find_or_fail(finance.id).await?;
    let approver = User::find_or_fail(approver.id).await?;
    let viewer = User::find_or_fail(viewer.id).await?;
    let invoice = draft(&app, &finance).await?;
    let path = format!("/invoices/{}", invoice.id);
    let issue = format!("{path}/issue");
    let review = format!("{path}/review");
    app.post(&issue).acting_as(&finance).await.assert_status(403);
    app.post(&review).acting_as(&finance).await.assert_redirect_to(&path);
    app.get(&path)
        .acting_as(&viewer)
        .await
        .assert_inertia()
        .equals("invoice.status", "review");
    app.post(&issue).acting_as(&viewer).await.assert_status(403);
    app.post(&issue).acting_as(&approver).await.assert_redirect_to(&path);
    app.get(&path)
        .acting_as(&finance)
        .await
        .assert_inertia()
        .equals("invoice.status", "issued");
    Ok(())
}

async fn draft(app: &Application, user: &User) -> laravel::Result<Invoice> {
    let client = create!(Client {
        name: "Klien piutang",
        reminders_enabled: false,
        whatsapp_opt_in: false,
    })
    .await?;
    let today = laravel::now().in_tz("Asia/Makassar")?.date().to_string();
    app.post("/invoices")
        .acting_as(user)
        .form([
            ("client_id", client.id.to_string().as_str()),
            ("title", "Kontrak maintenance"),
            ("amount", "1250000"),
            ("issued_on", &today),
            ("due_on", &today),
        ])
        .await
        .assert_redirect();
    Ok(Invoice::query()
        .filter(Invoice::user_id.eq(user.id))
        .order_by(Invoice::id.desc())
        .first()
        .await?
        .unwrap())
}

fn with_payment_gateway() -> Application {
    app::testing::configure()
        .with_envs([
            ("MIDTRANS_SERVER_KEY", "sandbox-test"),
            ("MIDTRANS_PRODUCTION", "false"),
        ])
        .create()
}

#[laravel::test(app = with_payment_gateway)]
async fn checkout_only_records_verified_settlement_once(app: Application) -> laravel::Result<()> {
    use laravel::http::client;

    let user = User::factory().create().await?;
    let invoice = draft(&app, &user).await?;
    let path = format!("/invoices/{}", invoice.id);
    app.post(format!("{path}/issue"))
        .acting_as(&user)
        .await
        .assert_redirect_to(&path);
    app.post(format!("{path}/portal"))
        .acting_as(&user)
        .await
        .assert_redirect_to(&path);

    let response = app.get(&path).acting_as(&user).await;
    let page = response.assert_inertia();
    let portal = page.prop("portal").and_then(serde_json::Value::as_str).unwrap();
    let fake = client::fake().with(
        "app.sandbox.midtrans.com/snap/v1/transactions",
        client::response().json(json!({
            "redirect_url": "https://app.sandbox.midtrans.com/snap/v2/vtweb/test"
        })),
    );
    app.post(format!("{portal}/checkout"))
        .header("X-Inertia", "true")
        .await
        .assert_status(409)
        .assert_header(
            "x-inertia-location",
            "https://app.sandbox.midtrans.com/snap/v2/vtweb/test",
        );
    let order: String = db::table("invoice_checkouts")
        .filter(db::col("invoice_id").eq(invoice.id))
        .value("order_id")
        .await?
        .unwrap();

    let fake = fake.with(
        "api.sandbox.midtrans.com/v2/*",
        client::response().json(json!({
            "order_id": order, "gross_amount": "1250000.00", "currency": "IDR", "transaction_id": "test-transaction-01",
            "transaction_status": "settlement", "fraud_status": "accept"
        })),
    );
    for _ in 0..2 {
        app.post("/api/payments/midtrans/notification")
            .json(json!({ "order_id": order }))
            .await
            .assert_ok();
    }
    fake.assert_sent_count(3);
    app.get(portal)
        .await
        .assert_inertia()
        .equals("balance.remaining", 0)
        .equals("balance.paid", 1_250_000)
        .has_count("receipts", 1);
    Ok(())
}

#[laravel::test]
async fn a_bank_statement_matches_once_and_updates_cash_and_receivables(app: Application) -> laravel::Result<()> {
    use laravel::http::client::Attachment;

    let user = User::factory().create().await?;
    let invoice = draft(&app, &user).await?;
    let path = format!("/invoices/{}", invoice.id);
    app.post(format!("{path}/issue"))
        .acting_as(&user)
        .await
        .assert_redirect_to(&path);
    let today = laravel::now().in_tz("Asia/Makassar")?.date();
    let statement = format!("tanggal,referensi,nominal,keterangan\n{today},VA-01,500000,Transfer klien\n");
    for _ in 0..2 {
        app.post("/finance/bank-import")
            .acting_as(&user)
            .form([("account", "Operasional")])
            .attach(
                "statement",
                Attachment::from_data(statement.clone().into_bytes(), "bank.csv"),
            )
            .await
            .assert_redirect_to("/finance/bank-import");
    }
    let bank_id: i64 = db::table("bank_statement_entries").value("id").await?.unwrap();
    app.patch(format!("/finance/bank-import/{bank_id}"))
        .acting_as(&user)
        .form([("invoice_id", invoice.id.to_string())])
        .await
        .assert_redirect_to("/finance/bank-import");
    app.get("/finance/bank-import")
        .acting_as(&user)
        .await
        .assert_inertia()
        .has_count("entries", 1);
    app.get("/finance/invoice-payments")
        .acting_as(&user)
        .await
        .assert_inertia()
        .equals("cash", 500_000);
    app.get("/finance/receivables")
        .acting_as(&user)
        .await
        .assert_inertia()
        .equals("invoices.0.remaining", 750_000);
    Ok(())
}

#[laravel::test]
async fn recurring_drafts_keep_the_billing_anchor_and_do_not_duplicate(app: Application) -> laravel::Result<()> {
    use app::models::Subscription;
    use laravel::time::civil::Date;

    let user = User::factory().create().await?;
    let client = create!(Client {
        name: "Klien berulang",
        reminders_enabled: false,
        whatsapp_opt_in: false
    })
    .await?;
    let first = Date::new(2028, 1, 31)?;
    let february = Date::new(2028, 2, 29)?;
    let subscription = create!(Subscription {
        project_name: "Maintenance portal",
        client_name: &client.name,
        client_id: Some(client.id),
        domain: "portal.example",
        hosting: "Cloud",
        domain_price: 100_000,
        hosting_price: 250_000,
        service_price: 650_000,
        period_months: 1,
    })
    .await?;
    let path = format!("/subscriptions/{}", subscription.id);
    app.patch(format!("{path}/invoice-schedule"))
        .acting_as(&user)
        .form([("next_invoice_on", first.to_string())])
        .await
        .assert_redirect_to(&path);
    assert_eq!(app::recurring_invoices::create_due(first).await?, 1);
    assert_eq!(app::recurring_invoices::create_due(first).await?, 0);
    assert_eq!(app::recurring_invoices::create_due(february).await?, 1);
    assert_eq!(
        Subscription::find_or_fail(subscription.id).await?.next_invoice_on,
        Some(Date::new(2028, 3, 31)?)
    );
    assert_eq!(
        Invoice::query()
            .filter(Invoice::subscription_id.eq(subscription.id) & Invoice::status.eq("draft"))
            .count()
            .await?,
        2
    );
    Ok(())
}
