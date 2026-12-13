use laravel::http::middleware::Throttle;
use laravel::prelude::*;
use serde_json::json;

pub fn routes(route: &mut Router) {
    route.get("/version", async || Json(json!({ "laravel": laravel::VERSION })));
    route
        .post("/payments/midtrans/notification", crate::invoice_gateway::notification)
        .middleware(Throttle::per_minute(120).bucket("midtrans-notifications"));
}
