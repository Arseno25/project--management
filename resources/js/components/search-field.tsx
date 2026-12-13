import { cn } from 'cn';
import { Search } from 'lucide-react';
import type { ComponentProps } from 'react';

import { Input } from '@/components/ui/input';

export function SearchField({ className, ...props }: Omit<ComponentProps<typeof Input>, 'type'>) {
    return (
        <div className={cn('relative min-w-0', className)}>
            <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input {...props} type="search" className="bg-card pl-9" />
        </div>
    );
}
