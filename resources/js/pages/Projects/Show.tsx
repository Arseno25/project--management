import { useLanguage } from '@/i18n/language';
import { Link, usePage } from '@inertiajs/react';
import {
    CalendarRange,
    CheckCheck,
    ClipboardList,
    Diamond,
    FileText,
    History,
    KanbanSquare,
    Pencil,
    Plus,
    UsersRound,
    Wallet,
} from 'lucide-react';
import { useRef, useState } from 'react';

import { StatCard, StatGrid } from '@/components/stat-card';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { BackLink, PageHeading, WorkspaceLayout } from '@/components/workspace-layout';
import type { InvoiceSummary } from '@/invoices/invoice';
import { Kanban } from '@/projects/Kanban';
import { ProjectBilling } from '@/projects/ProjectBilling';
import { ProjectBriefText } from '@/projects/ProjectBriefText';
import { ProjectStatusBadge } from '@/projects/ProjectStatus';
import { ProjectTeam } from '@/projects/ProjectTeam';
import { TaskDialog, type TaskSelection } from '@/projects/TaskDialog';
import { Timeline } from '@/projects/Timeline';
import {
    projectsUrl,
    type Project,
    type ProjectActivity,
    type ProjectMember,
    type ProjectTask,
} from '@/projects/project';
import { formatRupiah } from '@/subscriptions/subscription';

const activityLabels: Record<string, string> = {
    project_created: 'Membuat proyek',
    project_updated: 'Memperbarui proyek',
    task_created: 'Menambahkan item',
    task_updated: 'Memperbarui item',
    task_moved: 'Memindahkan item',
    task_removed: 'Menghapus item',
    member_added: 'Menambahkan anggota',
    member_updated: 'Memperbarui anggota',
    member_removed: 'Menghapus anggota',
    invoice_linked: 'Menautkan invoice',
    invoice_unlinked: 'Melepas tautan invoice',
};

export default function Show({
    project,
    client,
    subscription,
    tasks,
    members,
    activity,
    invoices,
    available_invoices,
    today,
    editable,
    canEditProject,
}: {
    project: Project;
    client: { id: number; name: string } | null;
    subscription: { id: number; name: string } | null;
    tasks: ProjectTask[];
    members: ProjectMember[];
    activity: ProjectActivity[];
    invoices: InvoiceSummary[];
    available_invoices: InvoiceSummary[];
    today: string;
    editable: boolean;
    canEditProject: boolean;
}) {
    const { date, language, t } = useLanguage();
    const url = `${projectsUrl}/${project.id}`;
    const owner = usePage<{ profile: { name: string } }>().props.profile.name;
    const [selection, setSelection] = useState<TaskSelection | null>(null);
    const opener = useRef<HTMLElement | null>(null);
    const done = tasks.filter((task) => task.status === 'done').length;
    const milestones = tasks.filter((task) => task.kind === 'milestone');
    const reached = milestones.filter((task) => task.status === 'done').length;
    const outstanding = invoices.reduce(
        (total, invoice) => total + (invoice.status === 'issued' ? invoice.remaining : 0),
        0,
    );

    function open(value: TaskSelection) {
        opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        setSelection(value);
    }

    function close() {
        setSelection(null);
        requestAnimationFrame(() => {
            if (opener.current?.isConnected) opener.current.focus();
        });
    }

    const edit = (task: ProjectTask) => open({ task, kind: task.kind, status: task.status });

    return (
        <WorkspaceLayout title={project.name}>
            <BackLink href={projectsUrl} />
            <PageHeading
                title={project.name}
                badge={<ProjectStatusBadge status={project.status} />}
                description={
                    <>
                        {client && (
                            <Link
                                href={`/clients/${client.id}`}
                                className="font-medium text-foreground hover:underline"
                            >
                                {client.name}
                            </Link>
                        )}
                        {project.due_on && (
                            <span>
                                {client ? ' · ' : ''}
                                {t('Tenggat')} {date(project.due_on)}
                            </span>
                        )}
                    </>
                }
                actions={
                    <>
                        {canEditProject && (
                            <Button variant="outline" asChild>
                                <Link href={`${url}/edit`}>
                                    <Pencil /> {t('Edit proyek')}
                                </Link>
                            </Button>
                        )}
                        {editable && (
                            <>
                                <Button
                                    variant="outline"
                                    type="button"
                                    onClick={() => open({ kind: 'milestone', status: 'todo' })}
                                >
                                    <Diamond /> {t('Tambah milestone')}
                                </Button>
                                <Button type="button" onClick={() => open({ kind: 'task', status: 'todo' })}>
                                    <Plus /> {t('Tambah tugas')}
                                </Button>
                            </>
                        )}
                    </>
                }
            />
            <StatGrid aria-label={t('Ringkasan proyek')} className="mb-5">
                <StatCard icon={CheckCheck} title={t('Item selesai')} value={`${done} / ${tasks.length}`} />
                <StatCard icon={Diamond} title={t('Milestone tercapai')} value={`${reached} / ${milestones.length}`} />
                <StatCard icon={Wallet} title={t('Sisa tagihan')} value={formatRupiah(outstanding)} />
            </StatGrid>
            <Tabs defaultValue="kanban" className="min-w-0 gap-4">
                <TabsList
                    aria-label={t('Bagian proyek')}
                    className="h-auto max-w-full flex-wrap justify-start group-data-[orientation=horizontal]/tabs:h-auto"
                >
                    <TabsTrigger value="kanban" className="min-h-9">
                        <KanbanSquare /> Kanban
                    </TabsTrigger>
                    <TabsTrigger value="timeline" className="min-h-9">
                        <CalendarRange /> Timeline
                    </TabsTrigger>
                    <TabsTrigger value="brief" className="min-h-9">
                        <ClipboardList /> Brief
                    </TabsTrigger>
                    <TabsTrigger value="team" className="min-h-9">
                        <UsersRound /> {t('Tim')}
                    </TabsTrigger>
                    <TabsTrigger value="billing" className="min-h-9">
                        <FileText /> {t('Tagihan')}
                    </TabsTrigger>
                    <TabsTrigger value="activity" className="min-h-9">
                        <History /> {t('Aktivitas')}
                    </TabsTrigger>
                </TabsList>
                <TabsContent value="kanban" className="min-w-0">
                    <Kanban
                        url={url}
                        tasks={tasks}
                        members={members}
                        today={today}
                        editable={editable}
                        onEdit={edit}
                        onAdd={(status) => open({ kind: 'task', status })}
                    />
                </TabsContent>
                <TabsContent value="timeline" className="min-w-0">
                    <Timeline tasks={tasks} today={today} onEdit={edit} />
                </TabsContent>
                <TabsContent value="brief">
                    <Card>
                        <CardHeader>
                            <CardTitle>
                                <h2>{t('Brief dan ruang lingkup')}</h2>
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="grid gap-x-6 gap-y-5 @min-[42rem]/main:grid-cols-2">
                            {(
                                [
                                    ['Brief dan tujuan', project.brief],
                                    ['Ruang lingkup', project.scope],
                                    ['Deliverable', project.deliverables],
                                    ['Referensi', project.references],
                                    ['Tanggal mulai', date(project.starts_on)],
                                    ['Batas revisi', project.revision_limit],
                                ] as const
                            ).map(([label, content]) => (
                                <div
                                    key={label}
                                    className="grid min-w-0 content-start gap-1.5 @min-[42rem]/main:first:col-span-2"
                                >
                                    <h3 className="text-sm font-semibold">{t(label)}</h3>
                                    <ProjectBriefText text={content?.toString()} />
                                </div>
                            ))}
                            {subscription && (
                                <div>
                                    <h3 className="mb-1 text-sm font-semibold">{t('Langganan terkait')}</h3>
                                    <Link
                                        href={`/subscriptions/${subscription.id}`}
                                        className="text-sm text-primary hover:underline"
                                    >
                                        {subscription.name}
                                    </Link>
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </TabsContent>
                <TabsContent value="team">
                    <ProjectTeam url={url} owner={owner} members={members} tasks={tasks} editable={editable} />
                </TabsContent>
                <TabsContent value="billing" className="min-w-0">
                    <ProjectBilling
                        url={url}
                        projectId={project.id}
                        invoices={invoices}
                        available={available_invoices}
                        tasks={tasks}
                        today={today}
                        editable={editable}
                        hasClient={Boolean(client)}
                    />
                </TabsContent>
                <TabsContent value="activity">
                    <Card>
                        <CardHeader>
                            <CardTitle>{t('Aktivitas terbaru')}</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <ol className="divide-y">
                                {activity.map((event) => (
                                    <li key={event.id} className="py-3 first:pt-0 last:pb-0">
                                        <p className="text-sm font-medium wrap-anywhere">
                                            {t(activityLabels[event.action] ?? t('Memperbarui proyek'))} ·{' '}
                                            {event.subject}
                                        </p>
                                        <p className="text-xs wrap-anywhere text-muted-foreground">
                                            {event.actor} ·{' '}
                                            {new Date(event.created_at).toLocaleString(language, {
                                                dateStyle: 'medium',
                                                timeStyle: 'short',
                                                timeZone: 'Asia/Makassar',
                                            })}
                                            {event.details &&
                                                ` · ${
                                                    event.action === 'task_moved' || event.action === 'task_created'
                                                        ? event.details
                                                              .split(' → ')
                                                              .map((status) => t(status))
                                                              .join(' → ')
                                                        : event.details
                                                }`}
                                        </p>
                                    </li>
                                ))}
                            </ol>
                        </CardContent>
                    </Card>
                </TabsContent>
            </Tabs>
            {selection && (
                <TaskDialog
                    url={url}
                    selection={selection}
                    tasks={tasks}
                    members={members}
                    editable={editable}
                    onClose={close}
                />
            )}
        </WorkspaceLayout>
    );
}
