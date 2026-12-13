use laravel::inertia::Page;

use super::subscriptions;

#[laravel::auth::page(home)]
pub async fn show() -> laravel::Result<Page> {
    subscriptions::listing(true).await
}
