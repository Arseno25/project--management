import { useLanguage } from '@/i18n/language';
import { useForm } from '@inertiajs/react';
import { Trash2 } from 'lucide-react';

import { DangerConfirmation } from '@/components/danger-confirmation';
import { PendingIndicator } from '@/components/loading-skeletons';
import { Button } from '@/components/ui/button';
import { subscriptionsUrl } from './subscription';

export function DeleteSubscription({ id, name, iconOnly = false }: { id: number; name: string; iconOnly?: boolean }) {
    const { t } = useLanguage();
    const form = useForm({});

    return (
        <DangerConfirmation
            title={t('Hapus langganan?')}
            description={
                <>
                    {t('Langganan')} <strong>{name}</strong>{' '}
                    {t('akan dihapus permanen. Invoice dan pembayaran yang sudah tercatat tetap tersimpan.')}
                </>
            }
            confirmLabel={t('Hapus langganan')}
            onConfirm={() => form.delete(`${subscriptionsUrl}/${id}`)}
            triggerTooltip={iconOnly ? t('Hapus langganan') : undefined}
            trigger={
                <Button
                    type="button"
                    variant="destructive"
                    size={iconOnly ? 'icon' : 'default'}
                    className="pointer-coarse:min-h-11 pointer-coarse:min-w-11"
                    aria-label={iconOnly ? t('Hapus {0}', String(name)) : undefined}
                    disabled={form.processing}
                >
                    {form.processing ? <PendingIndicator /> : <Trash2 aria-hidden="true" />}
                    {!iconOnly && (form.processing ? t('Menghapus…') : t('Hapus'))}
                </Button>
            }
        />
    );
}
