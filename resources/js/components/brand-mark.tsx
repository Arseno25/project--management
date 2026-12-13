import { cn } from 'cn';
import { PanelTop } from 'lucide-react';

export function BrandMark({ className }: { className?: string }) {
    return (
        <span
            aria-hidden="true"
            className={cn(
                'grid size-8 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground',
                className,
            )}
        >
            <PanelTop className="size-4" />
        </span>
    );
}
