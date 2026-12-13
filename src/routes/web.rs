use laravel::auth::{Authenticate, RedirectIfAuthenticated};
use laravel::http::middleware::{CacheHeaders, LimitUploads, Throttle};
use laravel::prelude::*;
use laravel::routing::resource;

use crate::http::handlers::{
    account_password, business, clients, finance, invoice_assets, invoice_entries, invoice_issues, invoices,
    reminder_email_template, reminder_integrations, reminder_replacements, reminders, session, standalone_invoices,
    subscription_payments, subscriptions, welcome,
};
use crate::http::handlers::{
    bank_reconciliation, invoice_reviews, invoice_sends, invoice_team, receivables, subscription_invoices,
};
use crate::http::handlers::{invoice_attachments, invoice_replacements};
use crate::http::handlers::{project_brief_imports, project_invoices, project_members, project_tasks, projects};
use crate::http::middleware::workspace_access;

pub fn routes(route: &mut Router) {
    route
        .middleware(CacheHeaders::new().private().no_store())
        .middleware(crate::http::middleware::private_invoice_link)
        .group(|route| {
            use crate::http::handlers::invoice_portal;
            route.get("/tagihan/{token}", invoice_portal::show);
            route.get("/tagihan/{token}/pdf", invoice_portal::pdf);
            route
                .post("/tagihan/{token}/checkout", crate::invoice_gateway::store)
                .middleware(Throttle::per_minute(8).bucket("invoice-checkout"));
        });
    route
        .middleware(RedirectIfAuthenticated)
        .middleware(CacheHeaders::new().private().no_store())
        .group(|route| {
            route.get("/login", session::create);
            route
                .post("/login", session::store)
                .middleware(Throttle::per_minute(8).bucket("invoice-login"));
        });

    route
        .middleware(Authenticate)
        .middleware(workspace_access)
        .middleware(CacheHeaders::new().private().no_store())
        .group(|route| {
            route.get("/", welcome::show);
            resource!(subscriptions);
            resource!(clients);
            resource!(projects::{index, create, store, show, edit, update});
            route
                .post("/projects/brief-import", project_brief_imports::store)
                .middleware(LimitUploads::bytes(project_brief_imports::MAX_MULTIPART_BYTES))
                .middleware(Throttle::per_minute(5).bucket("project-brief-import"));
            route.post("/projects/{project}/invoices", project_invoices::store);
            route.delete("/projects/{project}/invoices/{invoice}", project_invoices::destroy);
            route.post("/projects/{project}/tasks", project_tasks::store);
            route.put("/projects/{project}/tasks/{project_task}", project_tasks::update);
            route.patch(
                "/projects/{project}/tasks/{project_task}/status",
                project_tasks::move_status,
            );
            route.delete("/projects/{project}/tasks/{project_task}", project_tasks::destroy);
            route.post("/projects/{project}/members", project_members::store);
            route.put("/projects/{project}/members/{project_member}", project_members::update);
            route.delete("/projects/{project}/members/{project_member}", project_members::destroy);
            route.get("/account/password", account_password::edit);
            route
                .put("/account/password", account_password::update)
                .middleware(Throttle::per_minute(6).bucket("account-password"));
            route.get("/finance", finance::index);
            route.get(
                "/finance/invoice-payments",
                crate::http::handlers::invoice_accounting::index,
            );
            route.get(
                "/finance/invoice-payments.csv",
                crate::http::handlers::invoice_accounting::show,
            );
            route.get("/finance/receivables", receivables::index);
            route.get("/finance/bank-import", bank_reconciliation::index);
            route.post("/finance/bank-import", bank_reconciliation::store);
            route.patch("/finance/bank-import/{bank}", bank_reconciliation::update);
            route.get("/reminders", reminders::index);
            route.put("/reminders", reminders::update);
            route.post("/reminders/deliveries/{id}/replacement", reminder_replacements::store);
            route.put("/reminders/email-template", reminder_email_template::update);
            route.get("/reminders/email-template/invoice", reminder_email_template::show);
            route.put("/reminders/connections/email", reminder_integrations::email);
            route.put("/reminders/connections/meta", reminder_integrations::meta);
            route.put("/reminders/connections/waha", reminder_integrations::waha);
            route.get("/business", business::edit);
            route.put("/business", business::update);
            route.get("/business/team", invoice_team::index);
            route.patch("/business/team/{user}", invoice_team::update);
            route.delete("/logout", session::destroy);
            route.patch("/subscriptions/{subscription}/payment", subscription_payments::update);
            route.patch(
                "/subscriptions/{subscription}/invoice-schedule",
                subscription_invoices::update,
            );
            route.get("/subscriptions/{subscription}/invoices/create", invoices::create);
            route.post("/subscriptions/{subscription}/invoices", invoices::store);
            route.get("/invoice-assets", invoice_assets::index);
            route.post("/invoice-assets", invoice_assets::store);
            route.get("/invoice-assets/{invoice_asset}", invoice_assets::show);
            route.get("/invoices/create", standalone_invoices::create);
            route.get("/invoices/receivables.csv", receivables::show);
            route.post("/invoices", standalone_invoices::store);
            route.post("/invoices/{invoice}/issue", invoice_issues::store);
            route.delete("/invoices/{invoice}/issue", invoice_issues::destroy);
            route.post("/invoices/{invoice}/review", invoice_reviews::store);
            route.post("/invoices/{invoice}/send", invoice_sends::store);
            route.post("/invoices/{invoice}/replacement", invoice_replacements::store);
            route.post("/invoices/{invoice}/attachments", invoice_attachments::store);
            route.get(
                "/invoices/{invoice}/attachments/{attachment}",
                invoice_attachments::show,
            );
            route.post(
                "/invoices/{invoice}/portal",
                crate::http::handlers::invoice_portal::store,
            );
            route.delete(
                "/invoices/{invoice}/portal",
                crate::http::handlers::invoice_portal::destroy,
            );
            route.delete("/invoices/{invoice}/review", invoice_reviews::destroy);
            route.get("/invoices/{invoice}/pdf", invoice_issues::show);
            route.post("/invoices/{invoice}/entries", invoice_entries::store);
            route.delete("/invoices/{invoice}/entries/{entry}", invoice_entries::destroy);
            resource!(invoices::{index, show, edit, update});
        });

    route.fallback(async || laravel::abort(404));
}
