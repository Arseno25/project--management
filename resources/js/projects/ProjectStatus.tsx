import {
    Archive,
    CircleAlert,
    CircleCheck,
    CircleDashed,
    CircleDot,
    ClipboardCheck,
    Diamond,
    Link2,
    PauseCircle,
    type LucideIcon,
} from 'lucide-react';

import { cn } from 'cn';

import { Badge } from '@/components/ui/badge';
import { useLanguage } from '@/i18n/language';
import { projectStatuses, taskStatuses, type ProjectStatus, type TaskStatus } from './project';

const tones = {
    neutral: { badge: 'bg-secondary text-secondary-foreground', fill: 'bg-muted-foreground' },
    active: { badge: 'bg-primary-subtle text-primary', fill: 'bg-primary' },
    attention: { badge: 'bg-warning-muted text-warning', fill: 'bg-warning' },
    complete: { badge: 'bg-success-muted text-success', fill: 'bg-success' },
};

type StatusAppearance = { icon: LucideIcon; tone: keyof typeof tones };

export const taskStatusAppearance = {
    todo: { icon: CircleDashed, tone: 'neutral' },
    doing: { icon: CircleDot, tone: 'active' },
    review: { icon: ClipboardCheck, tone: 'attention' },
    done: { icon: CircleCheck, tone: 'complete' },
} satisfies Record<TaskStatus, StatusAppearance>;

const projectAppearance = {
    planning: taskStatusAppearance.todo,
    active: taskStatusAppearance.doing,
    paused: { icon: PauseCircle, tone: 'attention' },
    completed: taskStatusAppearance.done,
    archived: { icon: Archive, tone: 'neutral' },
} satisfies Record<ProjectStatus, StatusAppearance>;

function StatusBadge({
    label,
    appearance,
    className,
}: {
    label: string;
    appearance: StatusAppearance;
    className?: string;
}) {
    const { icon: Icon, tone } = appearance;
    return (
        <Badge variant="ghost" className={cn(tones[tone].badge, className)}>
            <Icon aria-hidden="true" /> {label}
        </Badge>
    );
}

export function TaskStatusBadge({ status, className }: { status: TaskStatus; className?: string }) {
    const { t } = useLanguage();
    return (
        <StatusBadge label={t(taskStatuses[status])} appearance={taskStatusAppearance[status]} className={className} />
    );
}

export function ProjectStatusBadge({ status }: { status: ProjectStatus }) {
    const { t } = useLanguage();
    return <StatusBadge label={t(projectStatuses[status])} appearance={projectAppearance[status]} />;
}

export function taskStatusFill(status: TaskStatus) {
    return tones[taskStatusAppearance[status].tone].fill;
}

export function TaskFlags({ milestone, late, blocked }: { milestone: boolean; late: boolean; blocked: boolean }) {
    const { t } = useLanguage();
    return (
        <>
            {milestone && (
                <Badge variant="ghost" className={tones.active.badge}>
                    <Diamond aria-hidden="true" /> Milestone
                </Badge>
            )}
            {late && (
                <Badge variant="ghost" className="bg-destructive-muted text-destructive">
                    <CircleAlert aria-hidden="true" /> {t('Lewat tenggat')}
                </Badge>
            )}
            {blocked && (
                <Badge variant="ghost" className={tones.attention.badge}>
                    <Link2 aria-hidden="true" /> {t('Menunggu dependensi')}
                </Badge>
            )}
        </>
    );
}
