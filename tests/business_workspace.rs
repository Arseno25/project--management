use app::models::{Client, Subscription, User};
use laravel::db::{self, values};
use laravel::testing::prelude::*;

#[laravel::test]
async fn linked_clients_prefill_invoices_and_receipts_freeze_margin(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;
    for path in ["/clients", "/finance", "/business", "/reminders"] {
        app.get(path).await.assert_redirect_to("/login");
    }

    app.put("/business")
        .acting_as(&user)
        .form([
            ("name", "Nusantara Web"),
            ("billing_address", "Makassar"),
            ("payment_note", "Cantumkan nomor invoice."),
        ])
        .await
        .assert_redirect_to("/business");

    app.post("/clients")
        .acting_as(&user)
        .form([
            ("name", "Karya Rupa"),
            ("email", "client@example.test"),
            ("billing_address", "Jl. Rupa"),
            ("reminders_enabled", "true"),
            ("whatsapp_opt_in", "false"),
        ])
        .await
        .assert_redirect();
    let client = Client::query()
        .filter(Client::name.eq("Karya Rupa"))
        .first()
        .await?
        .unwrap();

    let client_id = client.id.to_string();
    app.post("/subscriptions")
        .acting_as(&user)
        .form([
            ("project_name", "Portal penjualan"),
            ("client_name", "Cafe"),
            ("client_id", client_id.as_str()),
            ("domain", "karyarupa.example"),
            ("hosting", "Cloud Hosting"),
            ("live_on", "2026-12-11"),
            ("period_months", "1"),
            ("domain_price", "150000"),
            ("hosting_price", "300000"),
            ("service_price", "450000"),
            ("domain_cost", "100000"),
            ("hosting_cost", "300000"),
            ("service_cost", "600000"),
            ("extra_charges[0][label]", "Maintenance"),
            ("extra_charges[0][price]", "200000"),
            ("extra_charges[0][cost]", "50000"),
            ("extra_charges[1][label]", "Revisi tambahan"),
            ("extra_charges[1][price]", "50000"),
            ("extra_charges[1][cost]", "0"),
        ])
        .await
        .assert_redirect();
    let project = Subscription::query()
        .filter(Subscription::client_id.eq(client.id))
        .first()
        .await?
        .unwrap();
    assert_eq!(project.client_name, "Karya Rupa");
    let path = format!("/subscriptions/{}", project.id);

    app.get(format!("{path}/invoices/create"))
        .acting_as(&user)
        .await
        .assert_inertia()
        .equals("sender_name", "Nusantara Web")
        .equals("client_details", "Jl. Rupa")
        .equals("project.total", 1_150_000)
        .equals(
            "project.extra_charges",
            json!([
                { "label": "Maintenance", "quantity": 1, "unit_price": 200_000 },
                { "label": "Revisi tambahan", "quantity": 1, "unit_price": 50_000 },
            ]),
        )
        .equals("payment_note", "Cantumkan nomor invoice.");

    app.get("/")
        .acting_as(&user)
        .await
        .assert_inertia()
        .equals("daily_costs.0.service_price", 700_000);

    let today = laravel::now().in_tz("Asia/Makassar")?.date();
    let report = format!("/finance?from={today}&to={today}");
    app.get(&report)
        .acting_as(&user)
        .await
        .assert_inertia()
        .equals("projected.margin", 100_000)
        .has_count("receipts", 0);

    app.patch(format!("{path}/payment"))
        .acting_as(&user)
        .form([("previous_periods", "0"), ("paid_periods", "1"), ("period_months", "1")])
        .await
        .assert_redirect_to(&path);

    db::table("subscriptions")
        .filter(db::col("id").eq(project.id))
        .update(values! { service_cost: 0 })
        .await?;
    app.get(&report)
        .acting_as(&user)
        .await
        .assert_inertia()
        .equals("projected.margin", 700_000)
        .equals("actual.margin", 100_000)
        .equals("receipts.0.revenue", 1_150_000)
        .equals("receipts.0.cost", 1_050_000);

    app.patch(format!("{path}/payment"))
        .acting_as(&user)
        .form([("previous_periods", "1"), ("paid_periods", "0"), ("period_months", "1")])
        .await
        .assert_redirect_to(&path);
    app.get(&report)
        .acting_as(&user)
        .await
        .assert_inertia()
        .has_count("receipts", 0);

    app.delete(format!("/clients/{}", client.id))
        .acting_as(&user)
        .await
        .assert_redirect_to("/clients");
    assert!(Subscription::find_or_fail(project.id).await?.client_id.is_none());
    Ok(())
}
