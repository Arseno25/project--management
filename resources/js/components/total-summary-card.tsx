import { cn } from 'cn';
import type { LucideIcon } from 'lucide-react';
import { useId } from 'react';
import type { ReactNode } from 'react';

import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';

import './summary-card.css';

type TotalSummaryCardProps = {
    title: string;
    icon: LucideIcon;
    value: string;
    description?: string;
    children?: ReactNode;
    footer?: string;
    live?: boolean;
};

export function TotalSummaryCard({
    title,
    icon: Icon,
    value,
    description,
    children,
    footer,
    live = false,
}: TotalSummaryCardProps) {
    const titleId = useId();
    const compact = children == null;
    const summaryValue = (
        <p
            aria-live={live ? 'polite' : undefined}
            aria-atomic={live || undefined}
            className={cn(
                'min-w-0 leading-tight font-bold tracking-tight wrap-anywhere text-primary tabular-nums',
                compact ? 'text-[clamp(1.125rem,10cqi,1.5rem)]' : 'mt-4 text-[clamp(1.5rem,11cqi,2.125rem)]',
                value.length > 16 &&
                    (compact ? 'text-[clamp(0.875rem,7cqi,1.25rem)]' : 'text-[clamp(1.125rem,8cqi,1.625rem)]'),
            )}
        >
            {live ? (
                <span key={value} className="motion-safe:animate-in motion-safe:fade-in-75 motion-safe:duration-150">
                    {value}
                </span>
            ) : (
                value
            )}
        </p>
    );

    return (
        <Card
            role="region"
            aria-labelledby={titleId}
            className="summary-receipt @container min-w-0 gap-0 rounded-none border-0 bg-transparent py-0 shadow-none"
        >
            <CardHeader
                className={cn(
                    'summary-receipt-header relative isolate min-w-0 gap-0',
                    compact ? 'flex flex-1 flex-col justify-center px-4 py-3' : 'pt-6 pb-5',
                )}
            >
                <div className="flex min-w-0 items-center gap-2.5">
                    <span
                        className={cn(
                            'grid shrink-0 place-items-center rounded-lg bg-primary/12 text-primary',
                            compact ? 'size-8' : 'size-9',
                        )}
                    >
                        <Icon aria-hidden="true" className={compact ? 'size-4' : 'size-[18px]'} />
                    </span>
                    <CardTitle id={titleId} className={cn('leading-snug wrap-anywhere', compact && 'text-sm')}>
                        {title}
                    </CardTitle>
                </div>
                {!compact && summaryValue}
                {description && <CardDescription className="mt-1 text-xs">{description}</CardDescription>}
            </CardHeader>

            <div className="summary-receipt-body relative isolate min-w-0">
                <Separator className="absolute inset-x-4 top-0 w-auto! border-t border-dashed border-(--receipt-divider) bg-transparent" />
                <CardContent className={compact ? 'px-4 pt-3 pb-4' : cn('pt-5', !footer && 'pb-6')}>
                    {compact ? summaryValue : children}
                </CardContent>
                {footer && (
                    <CardFooter className="justify-center pt-5 pb-6 text-center text-[0.625rem] font-medium tracking-[0.16em] text-muted-foreground uppercase">
                        {footer}
                    </CardFooter>
                )}
            </div>
        </Card>
    );
}
