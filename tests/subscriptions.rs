use app::models::User;
use laravel::testing::prelude::*;

#[laravel::test]
async fn a_website_subscription_can_be_managed(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;
    app.get("/subscriptions")
        .acting_as(&user)
        .await
        .assert_inertia()
        .component("Subscriptions/Index")
        .has_count("subscriptions", 0)
        .missing("daily_costs");

    app.get("/subscriptions/create")
        .acting_as(&user)
        .await
        .assert_inertia()
        .component("Subscriptions/Form");

    let created = app
        .post("/subscriptions")
        .acting_as(&user)
        .form(subscription_form("350000"))
        .follow_redirects()
        .await;
    let page = created.assert_inertia();
    page.component("Subscriptions/Show")
        .equals("subscription.client_name", "Studio Rimba")
        .equals("subscription.total", 1_000_000);

    let mut id = 0;
    page.satisfies("subscription.id", |value: u64| {
        id = value;
        value > 0
    });
    let detail = format!("/subscriptions/{id}");

    app.get(format!("{detail}/edit"))
        .acting_as(&user)
        .await
        .assert_inertia()
        .component("Subscriptions/Form")
        .equals("subscription.domain", "studiorimba.id");

    app.put(&detail)
        .acting_as(&user)
        .form(subscription_form("0"))
        .follow_redirects()
        .await
        .assert_inertia()
        .component("Subscriptions/Show")
        .equals("subscription.service_price", 0)
        .equals("subscription.total", 650_000);

    app.get("/subscriptions")
        .acting_as(&user)
        .await
        .assert_inertia()
        .equals("subscriptions.0.total", 650_000)
        .equals("total", 650_000);

    app.delete(&detail)
        .acting_as(&user)
        .await
        .assert_redirect_to("/subscriptions");

    app.get(&detail).acting_as(&user).await.assert_not_found();
    app.assert_database_count("subscriptions", 0).await;
    Ok(())
}

#[laravel::test]
async fn a_subscription_rejects_invalid_domains_and_prices(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;
    let mut form = subscription_form("-1");
    form[2].1 = "https://studiorimba.id/path";
    form[4].1 = "1000000000000";
    form[5].1 = "50.5";

    app.post("/subscriptions")
        .acting_as(&user)
        .from("/subscriptions/create")
        .form(form)
        .await
        .assert_redirect_back_with_errors(&["domain", "domain_price", "hosting_price", "service_price"]);

    app.assert_database_count("subscriptions", 0).await;
    Ok(())
}

fn subscription_form(service_price: &str) -> [(&'static str, &str); 7] {
    [
        ("project_name", "Website Studio Rimba"),
        ("client_name", "Studio Rimba"),
        ("domain", "studiorimba.id"),
        ("hosting", "Cloud Hosting"),
        ("domain_price", "150000"),
        ("hosting_price", "500000"),
        ("service_price", service_price),
    ]
}

#[laravel::test]
async fn extra_charges_validate_each_row_and_are_only_replaced_when_submitted(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;
    let base = subscription_form("350000");
    let mut invalid = base.to_vec();
    invalid.extend([
        ("extra_charges[0][label]", " "),
        ("extra_charges[0][price]", "-50"),
        ("extra_charges[0][cost]", "-20"),
    ]);

    app.post("/subscriptions")
        .acting_as(&user)
        .from("/subscriptions/create")
        .form(invalid)
        .await
        .assert_redirect_back_with_errors(&["extra_charges.0.label", "extra_charges.0.price", "extra_charges.0.cost"]);

    let mut valid = base.to_vec();
    valid.extend([
        ("extra_charges[0][label]", "Maintenance"),
        ("extra_charges[0][price]", "250000"),
    ]);
    app.post("/subscriptions")
        .acting_as(&user)
        .form(valid)
        .await
        .assert_redirect();

    let project = app::models::Subscription::query().first().await?.unwrap();
    assert_eq!(project.total(), 1_250_000);
    assert_eq!(project.charge_items()[0].cost, None);

    let path = format!("/subscriptions/{}", project.id);
    app.put(&path)
        .acting_as(&user)
        .form(base)
        .await
        .assert_redirect_to(&path);
    assert_eq!(
        app::models::Subscription::find_or_fail(project.id).await?.total(),
        1_250_000
    );

    let replacement = json!({
        "project_name": project.project_name,
        "client_name": project.client_name,
        "domain": project.domain,
        "hosting": project.hosting,
        "domain_price": project.domain_price,
        "hosting_price": project.hosting_price,
        "service_price": project.service_price,
        "extra_charges": [],
    });
    app.put(&path)
        .acting_as(&user)
        .json(replacement)
        .await
        .assert_redirect_to(&path);
    let updated = app::models::Subscription::find_or_fail(project.id).await?;
    assert!(updated.charge_items().is_empty());
    assert_eq!(updated.total(), 1_000_000);
    Ok(())
}
