import { Link } from '@inertiajs/react';
import type { LucideIcon } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

export function TableAction({ icon: Icon, label, href }: { icon: LucideIcon; label: string; href: string }) {
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <Button
                    asChild
                    variant="outline"
                    size="icon"
                    className="text-muted-foreground hover:text-primary pointer-coarse:size-11"
                >
                    <Link href={href} aria-label={label}>
                        <Icon aria-hidden="true" />
                    </Link>
                </Button>
            </TooltipTrigger>
            <TooltipContent sideOffset={5}>{label}</TooltipContent>
        </Tooltip>
    );
}
