use app::models::User;
use laravel::http::client::{self, Attachment};
use laravel::model::create;
use laravel::testing::prelude::*;

const PATH: &str = "/projects/brief-import";
const ENDPOINT: &str = "https://ai.example.test/v1/chat/completions";
const PDF: &[u8] = include_bytes!("fixtures/project-brief/brief.pdf");

fn configured() -> Application {
    app::testing::configure()
        .with_envs([
            ("AI_BASE_URL", "https://ai.example.test/v1"),
            ("AI_API_KEY", "test-secret"),
            ("AI_MODEL", "brief-model"),
            ("AI_RESPONSE_FORMAT", "json_schema"),
        ])
        .create()
}

#[laravel::test(app = configured)]
async fn uses_the_pdf_language_with_an_english_workspace_without_creating_a_project(
    app: Application,
) -> laravel::Result<()> {
    let user = User::factory().create().await?;
    app.get("/projects/create")
        .acting_as(&user)
        .cookie("ruang_situs_language", "en")
        .await
        .assert_inertia()
        .equals("locale", "en")
        .equals("canImportBrief", true);
    let draft = json!({
        "brief": "Memudahkan pelanggan melihat katalog produk.",
        "scope": "- Katalog produk.\n- Pembayaran online di luar cakupan.",
        "deliverables": "- Panduan admin.",
        "references": null,
    });
    let http = client::fake().with(ENDPOINT, client::response().json(completion(&draft)));
    app.post(PATH)
        .acting_as(&user)
        .cookie("ruang_situs_language", "en")
        .header("Accept", "application/json")
        .attach("document", Attachment::from_data(PDF.to_vec(), "brief.pdf"))
        .await
        .assert_status(200)
        .assert_header("Cache-Control", "private, no-store")
        .assert_json(&draft);
    http.assert_sent_count(1).assert_sent(|request| {
        let body = request.json::<serde_json::Value>().unwrap();
        let system = body["messages"][0]["content"].as_str().unwrap();
        system.contains("Write every field in the predominant language of the source PDF.")
            && !system.contains("Write the summary in English")
            && body["messages"][1]["content"]
                .as_str()
                .unwrap()
                .contains("panduan admin")
    });
    app.assert_database_count("projects", 0).await;
    Ok(())
}

#[laravel::test(app = configured)]
async fn rejects_unauthorized_and_invalid_uploads_before_calling_ai(app: Application) -> laravel::Result<()> {
    let editor = User::factory().create().await?;
    let viewer = create!(User::factory() { invoice_role: Some("viewer") }).await?;
    let http = client::fake();

    app.post(PATH).await.assert_redirect_to("/login");
    app.post(PATH)
        .acting_as(&viewer)
        .header("Accept", "application/json")
        .attach("document", Attachment::from_data(PDF.to_vec(), "brief.pdf"))
        .await
        .assert_status(403);
    for (bytes, code) in [
        (b"not a pdf".to_vec(), "invalid_pdf"),
        (b"%PDF-1.7\nbroken".to_vec(), "invalid_pdf"),
        (
            include_bytes!("fixtures/project-brief/scan.pdf").to_vec(),
            "pdf_no_text",
        ),
        (vec![b'X'; 2 * 1024 * 1024 + 1], "pdf_too_large"),
    ] {
        app.post(PATH)
            .acting_as(&editor)
            .header("Accept", "application/json")
            .attach("document", Attachment::from_data(bytes, "brief.pdf"))
            .await
            .assert_status(422)
            .assert_header("Cache-Control", "private, no-store")
            .assert_json_path("code", code);
    }
    http.assert_nothing_sent();
    Ok(())
}

#[laravel::test(app = configured)]
async fn returns_recoverable_ai_errors_and_limits_per_user(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;
    let other = User::factory().create().await?;
    let empty = json!({"brief": null, "scope": null, "deliverables": null, "references": null});
    let http = client::fake().with(
        ENDPOINT,
        client::sequence()
            .push(client::response().status(504))
            .push(client::response().json(json!({"choices": []})))
            .push(client::response().json(completion(&empty)))
            .push(client::response().status(429))
            .push(client::response().status(429))
            .push(client::response().status(429)),
    );
    for (status, code) in [
        (504, "ai_timeout"),
        (502, "ai_invalid_response"),
        (422, "brief_empty"),
        (503, "ai_busy"),
        (503, "ai_busy"),
    ] {
        app.post(PATH)
            .acting_as(&user)
            .header("Accept", "application/json")
            .attach("document", Attachment::from_data(PDF.to_vec(), "brief.pdf"))
            .await
            .assert_status(status)
            .assert_json_path("code", code);
    }
    app.post(PATH)
        .acting_as(&user)
        .header("Accept", "application/json")
        .attach("document", Attachment::from_data(PDF.to_vec(), "brief.pdf"))
        .await
        .assert_status(429);
    app.post(PATH)
        .acting_as(&other)
        .header("Accept", "application/json")
        .attach("document", Attachment::from_data(PDF.to_vec(), "brief.pdf"))
        .await
        .assert_status(503);
    http.assert_sent_count(6);
    Ok(())
}

fn unconfigured() -> Application {
    app::testing::configure()
        .with_envs([("AI_BASE_URL", ""), ("AI_API_KEY", ""), ("AI_MODEL", "")])
        .create()
}

#[laravel::test(app = unconfigured)]
async fn keeps_manual_creation_available_without_ai(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;
    let http = client::fake();
    app.get("/projects/create")
        .acting_as(&user)
        .await
        .assert_inertia()
        .equals("canImportBrief", false);
    app.post(PATH)
        .acting_as(&user)
        .header("Accept", "application/json")
        .attach("document", Attachment::from_data(PDF.to_vec(), "brief.pdf"))
        .await
        .assert_status(503)
        .assert_json_path("code", "ai_unavailable");
    http.assert_nothing_sent();
    Ok(())
}

fn completion(draft: &serde_json::Value) -> serde_json::Value {
    json!({"choices": [{"finish_reason": "stop", "message": {"content": draft.to_string()}}]})
}
