import { useLanguage } from '@/i18n/language';
import { CalendarRange, Diamond } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { hasOpenDependency, taskLate, type ProjectTask } from './project';
import { TaskFlags, TaskStatusBadge, taskStatusFill } from './ProjectStatus';

const day = 86400000;
const iso = (stamp: number) => new Date(stamp).toISOString().slice(0, 10);
const stamp = (date: string) => Date.parse(`${date}T00:00:00Z`);

function dates(task: ProjectTask): [string, string] | null {
    if (task.kind === 'milestone' && task.due_on) return [task.due_on, task.due_on];
    const start = task.starts_on ?? task.due_on;
    const end = task.due_on ?? task.starts_on;
    return start && end ? [start, end] : null;
}

export function Timeline({
    tasks,
    today,
    onEdit,
}: {
    tasks: ProjectTask[];
    today: string;
    onEdit: (task: ProjectTask) => void;
}) {
    const { date, t } = useLanguage();
    const scheduled = tasks
        .flatMap((task) => {
            const range = dates(task);
            return range ? [{ task, start: stamp(range[0]), end: stamp(range[1]) }] : [];
        })
        .sort((a, b) => a.start - b.start || a.end - b.end || a.task.id - b.task.id);
    const unscheduled = tasks.filter((task) => !dates(task));
    const first = scheduled[0]?.start;
    const last = scheduled.reduce((end, row) => Math.max(end, row.end), first ?? 0);
    const duration = Math.max(day * 6, last - (first ?? last) + day);
    const ticks = [0, 1, 2, 3].map((index) => iso((first ?? 0) + Math.floor(((duration / day - 1) * index) / 3) * day));
    const columnClass = '@min-[52rem]/main:grid-cols-[minmax(12rem,1fr)_minmax(16rem,1.5fr)]';

    return (
        <Card className="min-w-0">
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    <CalendarRange className="size-4" /> {t('Jadwal proyek')}
                </CardTitle>
                <CardDescription>
                    {t('Lihat rentang tugas, tenggat milestone, dan tanggal penyelesaian.')}
                </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                {!tasks.length && (
                    <p className="text-sm text-muted-foreground">
                        {t('Tambahkan tugas atau milestone untuk mengisi timeline.')}
                    </p>
                )}
                {!!scheduled.length && (
                    <div className="overflow-hidden rounded-lg border">
                        <div
                            className={`hidden gap-3 border-b bg-muted/50 px-3 py-2 text-xs text-muted-foreground @min-[52rem]/main:grid ${columnClass}`}
                            aria-hidden="true"
                        >
                            <span>{t('Item terjadwal')}</span>
                            <div className="flex justify-between gap-1">
                                {ticks.map((tick) => (
                                    <span key={tick}>{date(tick)}</span>
                                ))}
                            </div>
                        </div>
                        <ol aria-label={t('Item terjadwal')} className="divide-y">
                            {scheduled.map(({ task, start, end }) => (
                                <li
                                    key={task.id}
                                    data-timeline-task={task.id}
                                    className={`grid min-w-0 items-center gap-3 p-3 ${columnClass}`}
                                >
                                    <TimelineItem
                                        task={task}
                                        today={today}
                                        blocked={hasOpenDependency(task, tasks)}
                                        onEdit={() => onEdit(task)}
                                    />
                                    <div
                                        aria-hidden="true"
                                        className="relative hidden h-7 rounded-sm bg-muted/55 @min-[52rem]/main:block"
                                    >
                                        <div className="absolute inset-0 flex justify-between">
                                            {ticks.map((tick) => (
                                                <span key={tick} className="border-l" />
                                            ))}
                                        </div>
                                        {task.kind === 'milestone' ? (
                                            <div
                                                className={`absolute top-1/2 size-3 -translate-1/2 rotate-45 rounded-[2px] ${taskStatusFill(task.status)}`}
                                                style={{
                                                    left: `${(100 * (start - (first ?? start) + day / 2)) / duration}%`,
                                                }}
                                            />
                                        ) : (
                                            <div
                                                className={`absolute inset-y-2 min-w-1 rounded-full ${taskStatusFill(task.status)}`}
                                                style={{
                                                    left: `${(100 * (start - (first ?? start))) / duration}%`,
                                                    width: `${(100 * (end - start + day)) / duration}%`,
                                                }}
                                            />
                                        )}
                                    </div>
                                </li>
                            ))}
                        </ol>
                    </div>
                )}
                {!!unscheduled.length && (
                    <section className="space-y-2" aria-label={t('Belum dijadwalkan')}>
                        <h3 className="text-sm font-semibold">{t('Belum dijadwalkan')}</h3>
                        <ul className="divide-y rounded-lg border">
                            {unscheduled.map((task) => (
                                <li key={task.id} data-timeline-task={task.id} className="p-3">
                                    <TimelineItem
                                        task={task}
                                        today={today}
                                        blocked={hasOpenDependency(task, tasks)}
                                        onEdit={() => onEdit(task)}
                                    />
                                </li>
                            ))}
                        </ul>
                    </section>
                )}
            </CardContent>
        </Card>
    );
}

function TimelineItem({
    task,
    today,
    blocked,
    onEdit,
}: {
    task: ProjectTask;
    today: string;
    blocked: boolean;
    onEdit: () => void;
}) {
    const { date, language, t } = useLanguage();
    const schedule = dates(task);
    const planned =
        schedule && (schedule[0] === schedule[1] ? date(schedule[0]) : `${date(schedule[0])} – ${date(schedule[1])}`);
    const completion =
        task.completed_at &&
        new Date(task.completed_at).toLocaleDateString(language, { dateStyle: 'medium', timeZone: 'Asia/Makassar' });

    return (
        <div className="min-w-0 space-y-1.5">
            <Button
                type="button"
                variant="ghost"
                onClick={onEdit}
                className="-ml-1.5 h-auto min-h-8 max-w-full justify-start px-1.5 text-left leading-snug font-semibold wrap-anywhere whitespace-normal"
            >
                {task.kind === 'milestone' && <Diamond className="text-muted-foreground" />} {task.title}
            </Button>
            <div className="flex flex-wrap gap-1">
                <TaskStatusBadge status={task.status} />
                <TaskFlags
                    milestone={task.kind === 'milestone'}
                    late={Boolean(taskLate(task, today))}
                    blocked={blocked}
                />
            </div>
            {(planned || completion) && (
                <p className="text-xs text-muted-foreground">
                    {[planned, completion && t('Selesai {0}', completion)].filter(Boolean).join(' · ')}
                </p>
            )}
        </div>
    );
}
