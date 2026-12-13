import { useLanguage } from '@/i18n/language';
import { Link } from '@inertiajs/react';
import { ArrowRight, CalendarDays, FolderKanban, Plus } from 'lucide-react';
import { useState } from 'react';

import { ChoiceSelect } from '@/components/choice-select';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { SelectItem } from '@/components/ui/select';
import { PageHeading, WorkspaceLayout } from '@/components/workspace-layout';
import { ProjectStatusBadge } from '@/projects/ProjectStatus';
import { projectStatuses, projectsUrl, type ProjectStatus } from '@/projects/project';

type ProjectRow = {
    id: number;
    name: string;
    client_name: string | null;
    status: ProjectStatus;
    due_on: string | null;
    tasks: number;
    done: number;
    next_due: string | null;
};

export default function Index({
    projects,
    today,
    canCreate,
}: {
    projects: ProjectRow[];
    today: string;
    canCreate: boolean;
}) {
    const { date, t } = useLanguage();
    const [search, setSearch] = useState('');
    const [status, setStatus] = useState('open');
    const entries = projects.filter((project) => {
        const matchesStatus =
            status === 'all' || (status === 'open' ? project.status !== 'archived' : project.status === status);
        return (
            matchesStatus &&
            `${project.name} ${project.client_name ?? ''}`.toLowerCase().includes(search.trim().toLowerCase())
        );
    });

    return (
        <WorkspaceLayout title={t('Proyek')}>
            <PageHeading
                title={t('Proyek')}
                description={t('Kelola pekerjaan klien, jadwal, dan penagihan di satu tempat.')}
                actions={
                    canCreate && (
                        <Button asChild>
                            <Link href={`${projectsUrl}/create`}>
                                <Plus /> {t('Buat proyek')}
                            </Link>
                        </Button>
                    )
                }
            />
            <div className="mb-5 grid gap-2 sm:flex">
                <Input
                    type="search"
                    aria-label={t('Cari proyek atau klien')}
                    placeholder={t('Cari proyek atau klien…')}
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    className="sm:max-w-xs"
                />
                <ChoiceSelect aria-label={t('Filter status proyek')} value={status} onValueChange={setStatus}>
                    <SelectItem value="open">{t('Proyek saat ini')}</SelectItem>
                    <SelectItem value="all">{t('Semua status')}</SelectItem>
                    {Object.entries(projectStatuses).map(([value, label]) => (
                        <SelectItem key={value} value={value}>
                            {t(label)}
                        </SelectItem>
                    ))}
                </ChoiceSelect>
            </div>
            {entries.length ? (
                <div className="grid gap-4 @min-[40rem]/main:grid-cols-2 @min-[66rem]/main:grid-cols-3">
                    {entries.map((project) => {
                        const progress = project.tasks ? Math.round((100 * project.done) / project.tasks) : 0;
                        return (
                            <Card key={project.id} role="article" className="min-w-0 gap-5 py-5">
                                <CardHeader className="flex flex-wrap items-start justify-between gap-2.5 px-5">
                                    <div className="min-w-0 flex-[1_1_10rem] space-y-1">
                                        <CardTitle className="text-base wrap-anywhere">
                                            <h2>{project.name}</h2>
                                        </CardTitle>
                                        <CardDescription className="wrap-anywhere">
                                            {project.client_name ?? t('Klien sudah dihapus')}
                                        </CardDescription>
                                    </div>
                                    <ProjectStatusBadge status={project.status} />
                                </CardHeader>
                                <CardContent className="space-y-3 px-5">
                                    <div className="space-y-1.5">
                                        <div className="flex justify-between gap-2 text-sm">
                                            <span>{t('Item selesai')}</span>
                                            <span className="font-semibold tabular-nums">
                                                {project.done}/{project.tasks}
                                            </span>
                                        </div>
                                        <Progress value={progress} aria-label={t('Progres {0}', project.name)} />
                                    </div>
                                    <p className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-sm">
                                        <span className="flex items-center gap-2 text-muted-foreground">
                                            <CalendarDays aria-hidden="true" className="size-4 shrink-0" />
                                            {t('Tenggat proyek')}
                                        </span>
                                        <span className="ms-auto font-medium">{date(project.due_on)}</span>
                                    </p>
                                    {project.next_due && (
                                        <Badge
                                            variant="ghost"
                                            className={
                                                project.next_due < today
                                                    ? 'max-w-full bg-destructive-muted text-destructive whitespace-normal'
                                                    : 'max-w-full bg-secondary text-secondary-foreground whitespace-normal'
                                            }
                                        >
                                            {project.next_due < today
                                                ? t('Item lewat tenggat')
                                                : t('Tenggat item berikutnya')}{' '}
                                            · {date(project.next_due)}
                                        </Badge>
                                    )}
                                </CardContent>
                                <CardFooter className="mx-5 mt-auto border-t px-0 [.border-t]:pt-4">
                                    <Button asChild variant="outline" size="lg" className="w-full justify-between">
                                        <Link href={`${projectsUrl}/${project.id}`}>
                                            <span>
                                                {t('Buka proyek')}
                                                <span className="sr-only"> {project.name}</span>
                                            </span>
                                            <ArrowRight aria-hidden="true" />
                                        </Link>
                                    </Button>
                                </CardFooter>
                            </Card>
                        );
                    })}
                </div>
            ) : (
                <Card>
                    <CardHeader>
                        <FolderKanban className="mb-1 size-5 text-muted-foreground" />
                        <CardTitle>{projects.length ? t('Tidak ada hasil') : t('Belum ada proyek')}</CardTitle>
                        <CardDescription>
                            {projects.length
                                ? t('Coba kata kunci atau filter status lain.')
                                : t('Buat proyek untuk mulai mencatat brief, tugas, dan milestone klien.')}
                        </CardDescription>
                    </CardHeader>
                </Card>
            )}
        </WorkspaceLayout>
    );
}
