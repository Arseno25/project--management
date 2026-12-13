import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

import { CardContent } from '@/components/ui/card';

export function ListEmptyState({
    icon: Icon,
    title,
    description,
    action,
}: {
    icon: LucideIcon;
    title: string;
    description: string;
    action?: ReactNode;
}) {
    return (
        <CardContent className="grid justify-items-center gap-2 py-10 text-center">
            <div className="grid size-10 place-items-center rounded-lg bg-secondary text-secondary-foreground">
                <Icon aria-hidden="true" className="size-5" />
            </div>
            <h2 className="font-semibold">{title}</h2>
            <p className="text-sm text-muted-foreground">{description}</p>
            {action && <div className="mt-2">{action}</div>}
        </CardContent>
    );
}
