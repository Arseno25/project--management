use app::models::{Client, Invoice, Project, ProjectMember, ProjectTask, User};
use laravel::model::create;
use laravel::prelude::*;
use laravel::testing::prelude::*;

#[laravel::test]
async fn project_tasks_share_schedule_status_and_activity(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;
    let outsider = User::factory().create().await?;
    let client = create!(Client {
        name: "Studio Bumi",
        reminders_enabled: false,
        whatsapp_opt_in: false
    })
    .await?;
    let project = create_project(&app, &user, &client, "Website studio").await?;
    let url = format!("/projects/{}", project.id);
    let tasks = format!("{url}/tasks");
    app.get(&url).await.assert_redirect_to("/login");
    app.get(&url).acting_as(&outsider).await.assert_not_found();
    app.post(format!("{url}/members"))
        .acting_as(&user)
        .form([("name", "Rani"), ("role", "Desainer")])
        .await
        .assert_redirect_to(&url);
    let member = ProjectMember::query()
        .filter(ProjectMember::project_id.eq(project.id))
        .first()
        .await?
        .unwrap();

    app.post(&tasks)
        .acting_as(&user)
        .form([
            ("title", "Review desain"),
            ("kind", "milestone"),
            ("status", "todo"),
            ("assignee_id", &member.id.to_string()),
            ("due_on", "2026-12-21"),
        ])
        .await
        .assert_redirect_to(&url);
    let task = ProjectTask::query()
        .filter(ProjectTask::project_id.eq(project.id))
        .first()
        .await?
        .unwrap();
    let move_url = format!("{tasks}/{}/status", task.id);

    app.patch(&move_url)
        .acting_as(&outsider)
        .form([("previous_status", "todo"), ("status", "done")])
        .await
        .assert_not_found();
    for _ in 0..2 {
        app.patch(&move_url)
            .acting_as(&user)
            .form([("previous_status", "todo"), ("status", "done")])
            .await
            .assert_redirect_to(&url);
    }
    assert!(ProjectTask::find_or_fail(task.id).await?.completed_at.is_some());
    app.get(&url)
        .acting_as(&user)
        .await
        .assert_inertia()
        .equals("tasks.0.status", "done")
        .equals("tasks.0.due_on", "2026-12-21")
        .equals("tasks.0.assignee_id", member.id)
        .equals("activity.0.action", "task_moved")
        .equals("project.brief", "Portal layanan dan portofolio.")
        .has_count("activity", 4);

    app.patch(&move_url)
        .acting_as(&user)
        .from(&url)
        .form([("previous_status", "todo"), ("status", "review")])
        .await
        .assert_redirect_back_with_errors(&["status"]);
    app.patch(&move_url)
        .acting_as(&user)
        .form([("previous_status", "done"), ("status", "review")])
        .await
        .assert_redirect_to(&url);
    assert!(ProjectTask::find_or_fail(task.id).await?.completed_at.is_none());
    let other = create_project(&app, &user, &client, "Proyek lain").await?;
    let other_url = format!("/projects/{}", other.id);
    app.patch(format!("{other_url}/tasks/{}/status", task.id))
        .acting_as(&user)
        .form([("previous_status", "review"), ("status", "done")])
        .await
        .assert_not_found();
    app.post(format!("{other_url}/tasks"))
        .acting_as(&user)
        .from(&other_url)
        .form([
            ("title", "Tugas terpisah"),
            ("kind", "task"),
            ("status", "todo"),
            ("depends_on_id", &task.id.to_string()),
        ])
        .await
        .assert_redirect_back_with_errors(&["depends_on_id"]);
    Ok(())
}

#[laravel::test]
async fn project_milestone_invoice_uses_client_and_shared_balance(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;
    let client = create!(Client {
        name: "Studio Laut",
        reminders_enabled: false,
        whatsapp_opt_in: false
    })
    .await?;
    let other_client = create!(Client {
        name: "Studio Rawa",
        reminders_enabled: false,
        whatsapp_opt_in: false
    })
    .await?;
    let project = create_project(&app, &user, &client, "Website katalog").await?;
    let url = format!("/projects/{}", project.id);
    app.post(format!("{url}/tasks"))
        .acting_as(&user)
        .form([
            ("title", "Serah terima"),
            ("kind", "milestone"),
            ("status", "todo"),
            ("due_on", "2026-12-21"),
        ])
        .await
        .assert_redirect_to(&url);
    let milestone = ProjectTask::query()
        .filter(ProjectTask::project_id.eq(project.id))
        .first()
        .await?
        .unwrap();
    app.get(format!(
        "/invoices/create?project={}&milestone={}",
        project.id, milestone.id
    ))
    .acting_as(&user)
    .await
    .assert_inertia()
    .equals("selected", client.id)
    .equals("project_context.milestone_name", "Serah terima");
    let today = laravel::now().in_tz("Asia/Makassar")?.date().to_string();
    let draft = |client_id: u64| {
        [
            ("client_id", client_id.to_string()),
            ("project_id", project.id.to_string()),
            ("project_task_id", milestone.id.to_string()),
            ("title", "Serah terima".into()),
            ("amount", "750000".into()),
            ("issued_on", today.clone()),
            ("due_on", today.clone()),
        ]
    };
    app.post("/invoices")
        .acting_as(&user)
        .from(&url)
        .form(draft(other_client.id))
        .await
        .assert_redirect_back_with_errors(&["client_id"]);
    app.post("/invoices")
        .acting_as(&user)
        .form(draft(client.id))
        .await
        .assert_redirect();
    let invoice = Invoice::query()
        .filter(Invoice::project_id.eq(project.id))
        .first()
        .await?
        .unwrap();
    let invoice_url = format!("/invoices/{}", invoice.id);
    app.post(format!("{invoice_url}/issue"))
        .acting_as(&user)
        .await
        .assert_redirect_to(&invoice_url);
    app.post(format!("{invoice_url}/entries"))
        .acting_as(&user)
        .form([
            ("kind", "payment"),
            ("amount", "250000"),
            ("method", "bank_transfer"),
            ("reference", "DP-01"),
            ("recorded_on", &today),
        ])
        .await
        .assert_redirect_to(&invoice_url);
    app.get(&url)
        .acting_as(&user)
        .await
        .assert_inertia()
        .equals("invoices.0.project_task_id", milestone.id)
        .equals("invoices.0.cash_paid", 250_000)
        .equals("invoices.0.remaining", 500_000)
        .equals("tasks.0.status", "todo");

    app.delete(format!("{url}/invoices/{}", invoice.id))
        .acting_as(&user)
        .await
        .assert_redirect_to(&url);
    app.get(&url)
        .acting_as(&user)
        .await
        .assert_inertia()
        .has_count("invoices", 0)
        .has_count("available_invoices", 1);
    app.get(&invoice_url)
        .acting_as(&user)
        .await
        .assert_inertia()
        .equals("balance.remaining", 500_000);
    app.post(format!("{url}/invoices"))
        .acting_as(&user)
        .form([
            ("invoice_id", invoice.id.to_string()),
            ("project_task_id", milestone.id.to_string()),
        ])
        .await
        .assert_redirect_to(&url);
    app.get(&url)
        .acting_as(&user)
        .await
        .assert_inertia()
        .has_count("invoices", 1);
    Ok(())
}

async fn create_project(app: &Application, user: &User, client: &Client, name: &str) -> laravel::Result<Project> {
    app.post("/projects")
        .acting_as(user)
        .form([
            ("name", name),
            ("client_id", &client.id.to_string()),
            ("status", "active"),
            ("brief", "Portal layanan dan portofolio."),
        ])
        .await
        .assert_redirect();
    Project::query()
        .filter(Project::user_id.eq(user.id) & Project::name.eq(name))
        .first()
        .await?
        .ok_or_else(|| std::io::Error::other("project was not created").into())
}
