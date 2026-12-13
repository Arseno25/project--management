import { dragSurfaceListeners, useSurfaceDragSensors } from '@/hooks/use-surface-drag';
import { useLanguage } from '@/i18n/language';
import { DndContext, DragOverlay, pointerWithin, useDraggable, useDroppable } from '@dnd-kit/core';
import { router } from '@inertiajs/react';
import { CalendarDays, GripVertical, MoreHorizontal, Plus } from 'lucide-react';
import { cn } from 'cn';
import { useState, type ReactNode } from 'react';
import { toast } from 'sonner';

import { PendingIndicator } from '@/components/loading-skeletons';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
    hasOpenDependency,
    lanes,
    taskLate,
    taskStatuses,
    type ProjectMember,
    type ProjectTask,
    type TaskStatus,
} from './project';
import { TaskFlags, TaskStatusBadge, taskStatusAppearance } from './ProjectStatus';

export function Kanban({
    url,
    tasks,
    members,
    today,
    editable,
    onEdit,
    onAdd,
}: {
    url: string;
    tasks: ProjectTask[];
    members: ProjectMember[];
    today: string;
    editable: boolean;
    onEdit: (task: ProjectTask) => void;
    onAdd: (lane: TaskStatus) => void;
}) {
    const { t } = useLanguage();
    const [activeId, setActiveId] = useState<number | null>(null);
    const [pending, setPending] = useState<number | null>(null);
    const sensors = useSurfaceDragSensors();
    const active = tasks.find((task) => task.id === activeId);

    function move(task: ProjectTask, status: TaskStatus, restoreFocus: boolean) {
        if (!editable || task.status === status || pending !== null) return;
        setPending(task.id);
        router.patch(
            `${url}/tasks/${task.id}/status`,
            { status, previous_status: task.status },
            {
                preserveScroll: true,
                preserveState: true,
                onSuccess: () => toast.success(t('Dipindah ke {0}.', t(taskStatuses[status]))),
                onError: (errors) => toast.error(t(errors.status ?? 'Status gagal diperbarui.')),
                onFinish: () => {
                    setPending(null);
                    if (restoreFocus)
                        requestAnimationFrame(() =>
                            document.querySelector<HTMLButtonElement>(`[data-task-move="${task.id}"]`)?.focus(),
                        );
                },
            },
        );
    }

    return (
        <DndContext
            sensors={sensors}
            collisionDetection={pointerWithin}
            onDragStart={({ active }) => setActiveId(Number(active.id))}
            onDragCancel={() => setActiveId(null)}
            onDragEnd={({ active, over }) => {
                setActiveId(null);
                const task = tasks.find((item) => item.id === active.id);
                const status = lanes.find((lane) => lane === over?.id);
                if (task && status) move(task, status, false);
            }}
            accessibility={{
                screenReaderInstructions: {
                    draggable: t('Gunakan menu Pindah status untuk memindahkan kartu dengan keyboard.'),
                },
                announcements: {
                    onDragStart: () => t('Kartu diangkat.'),
                    onDragOver: ({ over }) =>
                        lanes.includes(over?.id as TaskStatus)
                            ? t('Kolom {0}.', t(taskStatuses[over?.id as TaskStatus]))
                            : t('Di luar kolom.'),
                    onDragEnd: () => t('Kartu dilepas.'),
                    onDragCancel: () => t('Pemindahan dibatalkan.'),
                },
            }}
        >
            {editable && tasks.length > 0 && (
                <p className="mb-3 text-sm text-muted-foreground">
                    {t('Seret kartu atau gunakan menu Pindah status.')}
                </p>
            )}
            <div
                role="region"
                aria-label={t('Papan Kanban, gulir untuk melihat kolom')}
                tabIndex={0}
                className={cn(
                    'max-w-full scroll-px-1 overflow-x-auto overscroll-x-contain rounded-lg focus-visible:outline-2 -outline-offset-2 focus-visible:outline-ring',
                    activeId === null && 'snap-x snap-proximity',
                )}
            >
                <div className="grid min-h-96 grid-cols-[repeat(4,min(17rem,82cqi))] gap-3 px-1 py-1 pb-3 @min-[38rem]/main:grid-cols-[repeat(4,minmax(13.5rem,1fr))]">
                    {lanes.map((lane) => {
                        const items = tasks.filter((task) => task.status === lane);
                        return (
                            <Lane
                                key={lane}
                                status={lane}
                                count={items.length}
                                editable={editable}
                                onAdd={() => onAdd(lane)}
                            >
                                {items.map((task) => (
                                    <TaskCard
                                        key={task.id}
                                        task={task}
                                        member={members.find(({ id }) => id === task.assignee_id)}
                                        late={Boolean(taskLate(task, today))}
                                        blocked={hasOpenDependency(task, tasks)}
                                        editable={editable}
                                        busy={pending === task.id}
                                        locked={pending !== null}
                                        onEdit={() => onEdit(task)}
                                        onMove={(status) => move(task, status, true)}
                                    />
                                ))}
                                {!items.length && (
                                    <p className="px-2 py-5 text-center text-sm text-muted-foreground">
                                        {t('Belum ada item')}
                                    </p>
                                )}
                            </Lane>
                        );
                    })}
                </div>
            </div>
            <DragOverlay dropAnimation={null}>
                {active && (
                    <Card aria-hidden="true" className="pointer-events-none gap-1.5 border-ring p-3 shadow-md">
                        <p className="line-clamp-2 text-sm font-semibold wrap-anywhere">{active.title}</p>
                        <TaskStatusBadge status={active.status} />
                    </Card>
                )}
            </DragOverlay>
        </DndContext>
    );
}

function Lane({
    status,
    count,
    editable,
    onAdd,
    children,
}: {
    status: TaskStatus;
    count: number;
    editable: boolean;
    onAdd: () => void;
    children: ReactNode;
}) {
    const { t } = useLanguage();
    const { setNodeRef, isOver } = useDroppable({ id: status, disabled: !editable });
    return (
        <section
            ref={setNodeRef}
            data-project-lane={status}
            aria-label={t(taskStatuses[status])}
            className={cn(
                'min-w-0 snap-start rounded-xl border bg-muted/55 p-2.5 motion-safe:transition-colors dark:bg-muted/25',
                isOver && 'border-ring bg-primary-subtle/80 dark:bg-primary-subtle/70',
            )}
        >
            <header className="mb-2.5 flex min-h-9 items-center gap-2">
                <h2 className="min-w-0">
                    <TaskStatusBadge status={status} className="text-sm font-semibold" />
                </h2>
                <span className="text-xs font-semibold text-muted-foreground tabular-nums">{count}</span>
                {editable && (
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        className="ml-auto text-muted-foreground pointer-coarse:size-9"
                        aria-label={t('Tambah tugas di {0}', t(taskStatuses[status]))}
                        onClick={onAdd}
                    >
                        <Plus />
                    </Button>
                )}
            </header>
            <div className="grid items-start gap-2.5">{children}</div>
        </section>
    );
}

function TaskCard({
    task,
    member,
    late,
    blocked,
    editable,
    busy,
    locked,
    onEdit,
    onMove,
}: {
    task: ProjectTask;
    member?: ProjectMember;
    late: boolean;
    blocked: boolean;
    editable: boolean;
    busy: boolean;
    locked: boolean;
    onEdit: () => void;
    onMove: (status: TaskStatus) => void;
}) {
    const { date, t } = useLanguage();
    const { attributes, listeners, setNodeRef, setActivatorNodeRef, isDragging } = useDraggable({
        id: task.id,
        disabled: !editable || locked,
    });
    return (
        <Card
            ref={setNodeRef}
            data-project-task={task.id}
            {...dragSurfaceListeners(listeners)}
            aria-busy={busy}
            className={cn(
                'min-w-0 gap-0 rounded-xl py-0 shadow-none focus-within:border-ring/60 motion-safe:transition-[border-color,opacity] hover:border-ring/40',
                editable && !locked && 'cursor-grab active:cursor-grabbing',
                isDragging && 'cursor-grabbing opacity-45',
            )}
        >
            <CardContent className="space-y-2.5 p-3">
                <div className="flex min-w-0 items-start justify-between gap-1">
                    <h3 className="min-w-0 flex-1">
                        <Button
                            type="button"
                            variant="link"
                            onClick={onEdit}
                            data-drag-surface
                            className={cn(
                                'h-auto min-h-7 w-full justify-start px-0 py-1 text-left leading-snug font-semibold text-card-foreground whitespace-normal',
                                editable && !locked && 'cursor-grab active:cursor-grabbing',
                            )}
                        >
                            <span className="line-clamp-2 wrap-anywhere">{task.title}</span>
                        </Button>
                    </h3>
                    {editable && (
                        <div className="-mt-0.5 -mr-0.5 flex shrink-0 items-center text-muted-foreground">
                            <Button
                                ref={setActivatorNodeRef}
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                {...attributes}
                                data-drag-surface
                                tabIndex={-1}
                                disabled={locked}
                                aria-label={t('Seret {0}', task.title)}
                                className="size-7 cursor-grab select-none active:cursor-grabbing pointer-coarse:size-9"
                            >
                                <GripVertical aria-hidden="true" />
                            </Button>
                            {busy ? (
                                <span
                                    className="grid size-7 place-items-center pointer-coarse:size-9"
                                    role="status"
                                    aria-label={t('Menyimpan status')}
                                >
                                    <PendingIndicator />
                                </span>
                            ) : (
                                <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="icon-sm"
                                            className="size-7 pointer-coarse:size-9"
                                            disabled={locked}
                                            data-task-move={task.id}
                                            aria-label={t('Pindah status {0}', task.title)}
                                        >
                                            <MoreHorizontal aria-hidden="true" />
                                        </Button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="end">
                                        <DropdownMenuLabel>{t('Pindah status')}</DropdownMenuLabel>
                                        {lanes.map((status) => {
                                            const Icon = taskStatusAppearance[status].icon;
                                            return (
                                                <DropdownMenuItem
                                                    key={status}
                                                    disabled={status === task.status}
                                                    onSelect={() => onMove(status)}
                                                >
                                                    <Icon aria-hidden="true" />
                                                    {t(taskStatuses[status])}
                                                </DropdownMenuItem>
                                            );
                                        })}
                                    </DropdownMenuContent>
                                </DropdownMenu>
                            )}
                        </div>
                    )}
                </div>
                {task.details?.trim() && (
                    <p className="line-clamp-2 text-xs leading-relaxed wrap-anywhere text-muted-foreground">
                        {task.details}
                    </p>
                )}
                {(task.kind === 'milestone' || late || blocked) && (
                    <div className="flex flex-wrap gap-1.5">
                        <TaskFlags milestone={task.kind === 'milestone'} late={late} blocked={blocked} />
                    </div>
                )}
                {(task.due_on || member) && (
                    <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 border-t pt-2.5 text-xs text-muted-foreground">
                        {task.due_on && (
                            <time
                                dateTime={task.due_on}
                                className={cn('inline-flex items-center gap-1.5', late && 'text-destructive')}
                            >
                                <CalendarDays aria-hidden="true" className="size-3.5 shrink-0" /> {date(task.due_on)}
                            </time>
                        )}
                        {member && (
                            <span title={member.name} className="ml-auto flex min-w-0 items-center gap-1.5">
                                <Avatar aria-hidden="true" className="size-5 shrink-0">
                                    <AvatarFallback className="bg-secondary text-[10px] font-semibold text-secondary-foreground uppercase">
                                        {Array.from(member.name.trim())[0]}
                                    </AvatarFallback>
                                </Avatar>
                                <span className="truncate">{member.name}</span>
                            </span>
                        )}
                    </div>
                )}
            </CardContent>
        </Card>
    );
}
