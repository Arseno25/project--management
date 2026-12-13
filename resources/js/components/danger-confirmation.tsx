import { useLanguage } from '@/i18n/language';
import { TriangleAlert } from 'lucide-react';
import type { ReactElement, ReactNode } from 'react';

import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogMedia,
    AlertDialogTitle,
    AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';

export function DangerConfirmation({
    trigger,
    triggerTooltip,
    title,
    description,
    confirmLabel,
    cancelLabel = 'Batal',
    onConfirm,
}: {
    trigger: ReactElement;
    triggerTooltip?: string;
    title: string;
    description: ReactNode;
    confirmLabel: string;
    cancelLabel?: string;
    onConfirm: () => void;
}) {
    const { t } = useLanguage();
    return (
        <AlertDialog>
            {triggerTooltip ? (
                <TooltipProvider>
                    <Tooltip>
                        <TooltipTrigger asChild>
                            <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>
                        </TooltipTrigger>
                        <TooltipContent sideOffset={5}>{t(triggerTooltip)}</TooltipContent>
                    </Tooltip>
                </TooltipProvider>
            ) : (
                <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>
            )}
            <AlertDialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md">
                <AlertDialogHeader className="wrap-anywhere">
                    <AlertDialogMedia
                        aria-hidden="true"
                        className="size-10 bg-destructive-muted text-destructive sm:mb-0"
                    >
                        <TriangleAlert className="size-5" />
                    </AlertDialogMedia>
                    <AlertDialogTitle>{t(title)}</AlertDialogTitle>
                    <AlertDialogDescription>
                        {typeof description === 'string' ? t(description) : description}
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel type="button">{t(cancelLabel)}</AlertDialogCancel>
                    <AlertDialogAction type="button" variant="destructive" onClick={onConfirm}>
                        {t(confirmLabel)}
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}
