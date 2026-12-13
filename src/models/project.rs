use laravel::db::{self, col, values};
use laravel::model::model;
use laravel::prelude::*;
use laravel::time::{Timestamp, civil::Date};
use serde::Serialize;

use super::User;

#[model]
pub struct Project {
    pub id: u64,
    #[serde(skip)]
    pub user_id: u64,
    pub client_id: Option<u64>,
    pub subscription_id: Option<u64>,
    pub name: String,
    #[default]
    pub status: String,
    pub starts_on: Option<Date>,
    pub due_on: Option<Date>,
    pub brief: Option<String>,
    pub scope: Option<String>,
    pub deliverables: Option<String>,
    pub references: Option<String>,
    pub revision_limit: Option<i32>,
    #[serde(skip)]
    pub created_at: Timestamp,
    #[serde(skip)]
    pub updated_at: Timestamp,
}

impl Project {
    pub fn require_owner(&self, user: &User) -> laravel::Result<()> {
        laravel::abort_unless(self.user_id == user.id, 404)
    }

    pub fn require_open(&self) -> laravel::Result<()> {
        laravel::abort_unless(self.status != "archived", 409)
    }

    pub async fn lock(id: u64) -> laravel::Result<Self> {
        db::table("projects")
            .filter(col("id").eq(id))
            .lock_for_update()
            .first()
            .await?
            .or_abort(404)
    }

    pub async fn record(&self, user: &User, action: &str, subject: &str, details: Option<&str>) -> laravel::Result<()> {
        db::table("project_activity")
            .insert(values! {
                project_id: self.id,
                actor: &user.name,
                action: action,
                subject: subject,
                details: details,
                created_at: laravel::now().timestamp(),
            })
            .await?;
        Ok(())
    }

    pub async fn activity(&self) -> laravel::Result<Vec<ProjectActivity>> {
        db::table("project_activity")
            .filter(col("project_id").eq(self.id))
            .order_by(col("id").desc())
            .limit(30)
            .get()
            .await
    }
}

#[derive(db::FromRow, Serialize)]
pub struct ProjectActivity {
    id: u64,
    actor: String,
    action: String,
    subject: String,
    details: Option<String>,
    created_at: Timestamp,
}

#[model]
pub struct ProjectMember {
    pub id: u64,
    pub project_id: u64,
    pub name: String,
    pub role: String,
    #[serde(skip)]
    pub created_at: Timestamp,
    #[serde(skip)]
    pub updated_at: Timestamp,
}

#[model]
pub struct ProjectTask {
    pub id: u64,
    pub project_id: u64,
    pub assignee_id: Option<u64>,
    pub depends_on_id: Option<u64>,
    pub title: String,
    pub details: Option<String>,
    pub kind: String,
    #[default]
    pub status: String,
    pub starts_on: Option<Date>,
    pub due_on: Option<Date>,
    pub completed_at: Option<Timestamp>,
    #[serde(skip)]
    pub created_at: Timestamp,
    #[serde(skip)]
    pub updated_at: Timestamp,
}
