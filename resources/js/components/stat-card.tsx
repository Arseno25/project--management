import { cn } from 'cn';
import type { LucideIcon } from 'lucide-react';
import type { ComponentProps } from 'react';

import { Card, CardContent } from '@/components/ui/card';

export function StatGrid({ className, ...props }: ComponentProps<'section'>) {
    return (
        <section
            className={cn(
                'grid grid-cols-1 gap-3 @min-[27rem]/main:grid-cols-2 @min-[56rem]/main:grid-cols-4',
                className,
            )}
            {...props}
        />
    );
}

export function StatCard({ title, value, icon: Icon }: { title: string; value: string; icon: LucideIcon }) {
    return (
        <Card data-stat-card="" className="@container min-w-0 gap-0 p-4 sm:p-5">
            <CardContent className="px-0">
                <dl className="grid gap-2">
                    <dt className="flex items-start justify-between gap-2 text-base leading-snug font-semibold wrap-anywhere">
                        <span>{title}</span>
                        <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                    </dt>
                    <dd
                        className={cn(
                            'leading-tight font-semibold tracking-tight wrap-anywhere tabular-nums',
                            value.length > 15
                                ? 'text-[clamp(1.125rem,10cqi,1.75rem)]'
                                : 'text-2xl @min-[16rem]:text-3xl',
                        )}
                    >
                        {value}
                    </dd>
                </dl>
            </CardContent>
        </Card>
    );
}
