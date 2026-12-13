import { cn } from 'cn';
import { Slot } from 'radix-ui';

function Skeleton({ className, asChild, ...props }: React.ComponentProps<'div'> & { asChild?: boolean }) {
    const Component = asChild ? Slot.Root : 'div';
    return (
        <Component
            aria-hidden="true"
            data-slot="skeleton"
            className={cn('rounded-md bg-accent motion-safe:animate-pulse', className)}
            {...props}
        />
    );
}

export { Skeleton };
