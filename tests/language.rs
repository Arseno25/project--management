use laravel::testing::prelude::*;

#[laravel::test]
async fn login_shares_only_supported_language_preferences(app: Application) {
    app.get("/login").await.assert_inertia().equals("locale", "en");
    app.get("/login")
        .cookie("ruang_situs_language", "id")
        .await
        .assert_inertia()
        .equals("locale", "id");
    app.get("/login")
        .cookie("ruang_situs_language", "fr")
        .await
        .assert_inertia()
        .equals("locale", "en");
}
