use laravel::inertia;
use laravel::prelude::*;

use crate::reminder_deliveries;

pub async fn store(request: Request) -> laravel::Result<Redirect> {
    let id: u64 = request.route_as("id")?;
    let today = laravel::now().in_tz("Asia/Makassar")?.date();
    match reminder_deliveries::replace(id, today).await? {
        Ok(()) => inertia::flash("message", "Pengingat baru ditambahkan ke antrean.")?,
        Err(reason) => inertia::flash("warning", reason)?,
    }
    Ok(redirect!(super::reminders::index))
}
