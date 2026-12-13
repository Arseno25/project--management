use laravel::cookie::EncryptCookies;
use laravel::foundation::ApplicationBuilder;
use laravel::http::{HeaderMap, StatusCode, header, layer};
use laravel::{Application, inertia, model};
use tower_http::compression::{
    CompressionLayer,
    predicate::{DefaultPredicate, Predicate},
};

use crate::http::middleware::{HandleInertiaRequests, LANGUAGE_COOKIE, example_middleware};
use crate::models::User;
use crate::routes;

laravel::db::migrations!(fn migrations = "database/migrations");

pub fn configure() -> ApplicationBuilder {
    Application::configure()
        .with_migrations(migrations())
        .with_schema(laravel::db::schema!("database/schema"))
        .with_auth(|auth, _| {
            auth.session::<model::Users<User>>();
        })
        .with_routing(|routing, _| {
            routing
                .web(routes::web::routes)
                .api(routes::api::routes)
                .channels(routes::channels::routes)
                .health("/up");
        })
        .with_errors(|errors, _| {
            errors.dont_flash(["resend_key", "access_token", "waha_key"]);
        })
        .with_middleware(|middleware, _| {
            let frontend_assets = DefaultPredicate::new().and(|status, _, headers: &HeaderMap, _: &_| {
                status == StatusCode::OK
                    && matches!(
                        headers
                            .get(header::CONTENT_TYPE)
                            .and_then(|value| value.to_str().ok())
                            .and_then(|value| value.split(';').next()),
                        Some("text/javascript" | "application/javascript" | "text/css")
                    )
            });
            middleware.append(layer(CompressionLayer::new().compress_when(frontend_assets)));
            middleware.replace(EncryptCookies::except([LANGUAGE_COOKIE]));
            middleware.web(|web| {
                web.append(inertia::middleware(HandleInertiaRequests))
                    .append(example_middleware);
            });
        })
}

pub fn create() -> Application {
    configure().create()
}
