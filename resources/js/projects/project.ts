export const projectsUrl = '/projects';

export const projectStatuses = {
    planning: 'Perencanaan',
    active: 'Berjalan',
    paused: 'Dijeda',
    completed: 'Selesai',
    archived: 'Diarsipkan',
} as const;

export const taskStatuses = {
    todo: 'Belum mulai',
    doing: 'Dikerjakan',
    review: 'Review',
    done: 'Selesai',
} as const;

export type ProjectStatus = keyof typeof projectStatuses;
export type TaskStatus = keyof typeof taskStatuses;
export type TaskKind = 'task' | 'milestone';

export const lanes = Object.keys(taskStatuses) as TaskStatus[];

export type Project = {
    id: number;
    name: string;
    client_id: number | null;
    subscription_id: number | null;
    status: ProjectStatus;
    starts_on: string | null;
    due_on: string | null;
    brief: string | null;
    scope: string | null;
    deliverables: string | null;
    references: string | null;
    revision_limit: number | null;
};

export type ProjectTask = {
    id: number;
    title: string;
    details: string | null;
    kind: TaskKind;
    status: TaskStatus;
    starts_on: string | null;
    due_on: string | null;
    assignee_id: number | null;
    depends_on_id: number | null;
    completed_at: string | null;
};

export type ProjectMember = { id: number; name: string; role: string };
export type ProjectActivity = {
    id: number;
    action: string;
    actor: string;
    subject: string;
    details: string | null;
    created_at: string;
};

export function taskLate(task: ProjectTask, today: string) {
    return task.due_on && task.due_on < today && task.status !== 'done';
}

export function hasOpenDependency(task: ProjectTask, tasks: ProjectTask[]) {
    return (
        task.depends_on_id !== null &&
        tasks.some((dependency) => dependency.id === task.depends_on_id && dependency.status !== 'done')
    );
}
