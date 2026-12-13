use laravel::inertia::{self, Props, props};
use laravel::prelude::*;
use serde_json::json;

use crate::models::User;

pub const LANGUAGE_COOKIE: &str = "ruang_situs_language";

pub struct HandleInertiaRequests;

impl inertia::Middleware for HandleInertiaRequests {
    async fn share(&self, request: &Request) -> laravel::Result<Props> {
        let user: Option<User> = request.user().await?;
        let profile =
            user.map(|user| json!({ "name": user.name, "email": user.email, "invoice_role": user.invoice_role }));

        Ok(props! {
            name => laravel::config().app.name.clone(),
            profile => profile,
            locale => if request.cookie(LANGUAGE_COOKIE).as_deref() == Some("id") { "id" } else { "en" },
            status => request.session().ok().and_then(|session| session.get::<String>("status")),
        })
    }

    fn error_page(&self) -> Option<&str> {
        Some("Error")
    }
}
