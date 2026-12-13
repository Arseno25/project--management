use app::models::User;
use laravel::hash;
use laravel::testing::prelude::*;

#[laravel::test]
async fn members_must_confirm_their_current_and_new_passwords(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;
    let new_password = "RuangSitus-profil-42";
    let form = |current, confirmation| {
        [
            ("current_password", current),
            ("password", new_password),
            ("password_confirmation", confirmation),
        ]
    };

    app.get("/account/password").await.assert_redirect_to("/login");
    app.put("/account/password")
        .form(form("password", new_password))
        .await
        .assert_redirect_to("/login");

    app.get("/account/password")
        .acting_as(&user)
        .await
        .assert_inertia()
        .component("Account/Password");

    app.put("/account/password")
        .acting_as(&user)
        .from("/account/password")
        .form(form("wrong-password", new_password))
        .await
        .assert_redirect_back_with_errors(&["current_password"])
        .assert_session_missing_input("current_password")
        .assert_session_missing_input("password")
        .assert_session_missing_input("password_confirmation");

    app.put("/account/password")
        .acting_as(&user)
        .from("/account/password")
        .form(form("password", "Different-confirmation"))
        .await
        .assert_redirect_back_with_errors(&["password"]);

    let unchanged = User::find_or_fail(user.id).await?;
    assert!(hash::check("password", &unchanged.password).await);

    app.put("/account/password")
        .acting_as(&user)
        .form(form("password", new_password))
        .await
        .assert_redirect_to("/account/password");

    let updated = User::find_or_fail(user.id).await?;
    assert!(hash::check(new_password, &updated.password).await);
    assert!(!hash::check("password", &updated.password).await);
    Ok(())
}
