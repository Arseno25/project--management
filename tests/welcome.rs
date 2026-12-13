use app::models::User;
use laravel::testing::prelude::*;
use laravel::time::Timestamp;

#[laravel::test]
async fn guests_must_sign_in_before_opening_the_workspace(app: Application) {
    for path in ["/", "/subscriptions", "/subscriptions/create", "/invoices"] {
        app.get(path).await.assert_redirect_to("/login");
    }
}

#[laravel::test]
async fn a_signed_in_user_lands_on_the_dashboard(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;
    app.get("/")
        .acting_as(&user)
        .await
        .assert_inertia()
        .component("Subscriptions/Overview");
    app.get("/login").acting_as(&user).await.assert_redirect_to("/");
    Ok(())
}

#[laravel::test]
async fn project_costs_are_grouped_by_live_date_or_creation_date_in_wita(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;
    app.travel_to("2026-01-10T18:00:00Z".parse::<Timestamp>()?);

    for (live_on, domain_price) in [("2026-01-05", "100"), ("2026-01-05", "200"), ("", "500")] {
        app.post("/subscriptions")
            .acting_as(&user)
            .form([
                ("project_name", "Situs Klien"),
                ("client_name", "Klien"),
                ("domain", "klien.test"),
                ("hosting", "Cloud"),
                ("domain_price", domain_price),
                ("hosting_price", "100"),
                ("service_price", "250"),
                ("live_on", live_on),
            ])
            .await
            .assert_redirect();
    }

    app.get("/").acting_as(&user).await.assert_inertia().equals(
        "daily_costs",
        json!([
            { "date": "2026-01-05", "domain_price": 300, "hosting_price": 200, "service_price": 500 },
            { "date": "2026-01-11", "domain_price": 500, "hosting_price": 100, "service_price": 250 },
        ]),
    );
    Ok(())
}
