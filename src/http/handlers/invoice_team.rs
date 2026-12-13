use laravel::auth::Authenticated;
use laravel::db::{self, col, values};
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;

use crate::invoice_billing::invalid;
use crate::models::User;

#[laravel::input]
#[validate(authenticated)]
pub struct RoleInput {
    #[validate(required, one_of("admin", "finance", "approver", "viewer"))]
    role: String,
}

pub async fn index(Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    laravel::abort_unless(user.invoice_role.as_deref() == Some("admin"), 403)?;
    let members = User::query().order_by(User::name.asc()).get().await?;
    Ok(inertia::render("Business/Team", props! { members, currentUser => user.id }).encrypt_history(true))
}

pub async fn update(
    member: User,
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<RoleInput>,
) -> laravel::Result<Redirect> {
    laravel::abort_unless(user.invoice_role.as_deref() == Some("admin"), 403)?;
    if member.id == user.id {
        return Err(invalid("role", "Peran akun Anda hanya dapat diubah oleh admin lain.").into());
    }
    db::table("users")
        .filter(col("id").eq(member.id))
        .update(values! { invoice_role: input.role })
        .await?;
    inertia::flash("message", "Peran anggota diperbarui.")?;
    Ok(redirect!(index))
}
