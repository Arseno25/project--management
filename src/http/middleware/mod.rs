mod handle_inertia_requests;

use crate::models::User;
use laravel::auth::Auth;
use laravel::http::{Next, middleware};
use laravel::prelude::*;

pub use handle_inertia_requests::{HandleInertiaRequests, LANGUAGE_COOKIE};

#[middleware]
pub async fn private_invoice_link(request: Request, next: Next) -> Response {
    let mut response = next.run(request).await;
    response
        .headers_mut()
        .insert("referrer-policy", "no-referrer".parse().expect("static header"));
    response
        .headers_mut()
        .insert("x-robots-tag", "noindex, nofollow".parse().expect("static header"));
    response
}

#[middleware]
pub async fn example_middleware(request: Request, next: Next) -> Response {
    next.run(request).await
}

#[middleware]
pub async fn workspace_access(auth: Auth<User>, request: Request, next: Next) -> laravel::Result<Response> {
    if let Some(user) = auth.user().await? {
        let path = request.path();
        if matches!(path, "/account/password" | "/logout") {
            return Ok(next.run(request).await);
        }
        let safe = matches!(request.method().as_str(), "GET" | "HEAD" | "OPTIONS");
        match user.invoice_role.as_deref() {
            None => {
                laravel::abort_unless(
                    !User::query().filter(User::invoice_role.eq("admin")).exists().await?,
                    403,
                )?;
            }
            Some("viewer") if !safe => laravel::abort!(403),
            Some("approver") if !safe && !path.starts_with("/invoices/") => {
                laravel::abort!(403)
            }
            Some("finance")
                if !safe && (path.starts_with("/business") || path.starts_with("/reminders/connections")) =>
            {
                laravel::abort!(403)
            }
            _ => {}
        }
    }
    Ok(next.run(request).await)
}
