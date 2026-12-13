use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema().create("projects", |table| {
        table.id();
        table.foreign_id("user_id").constrained().restrict_on_delete();
        table.foreign_id("client_id").nullable().constrained().null_on_delete();
        table.foreign_id("subscription_id").nullable().constrained().null_on_delete();
        table.string("name").length(120);
        table.string("status").length(16).default("planning");
        table.date("starts_on").nullable();
        table.date("due_on").nullable();
        table.text("brief").nullable();
        table.text("scope").nullable();
        table.text("deliverables").nullable();
        table.text("references").nullable();
        table.integer("revision_limit").nullable();
        table.timestamps();
        table.index(["user_id", "id"]);
        table.index(["client_id", "user_id"]);
    }).await?;

    tx.schema().create("project_members", |table| {
        table.id();
        table.foreign_id("project_id").constrained().cascade_on_delete();
        table.string("name").length(100);
        table.string("role").length(80);
        table.timestamps();
        table.index(["project_id", "id"]);
    }).await?;

    tx.schema().create("project_tasks", |table| {
        table.id();
        table.foreign_id("project_id").constrained().cascade_on_delete();
        table.foreign_id("assignee_id").nullable().references("project_members").null_on_delete();
        table.foreign_id("depends_on_id").nullable().references("project_tasks").null_on_delete();
        table.string("title").length(120);
        table.text("details").nullable();
        table.string("kind").length(12);
        table.string("status").length(12).default("todo");
        table.date("starts_on").nullable();
        table.date("due_on").nullable();
        table.timestamp("completed_at").nullable();
        table.timestamps();
        table.index(["project_id", "status", "due_on"]);
    }).await?;

    tx.schema().create("project_activity", |table| {
        table.id();
        table.foreign_id("project_id").constrained().cascade_on_delete();
        table.string("actor").length(120);
        table.string("action").length(32);
        table.string("subject").length(120);
        table.text("details").nullable();
        table.timestamp("created_at");
        table.index(["project_id", "id"]);
    }).await?;

    tx.schema().alter("invoices", |table| {
        table.foreign_id("project_id").nullable().constrained().restrict_on_delete();
        table.foreign_id("project_task_id").nullable().references("project_tasks").null_on_delete();
        table.index(["project_id", "id"]);
    }).await
}
