import { useLanguage } from '@/i18n/language';
import { FileImage, Unlink } from 'lucide-react';

import { DangerConfirmation } from '@/components/danger-confirmation';
import { Button } from '@/components/ui/button';
import { AssetGallery } from './AssetGallery';
import { assetLabels } from './invoice';
import type { AssetName } from './invoice';

export function AssetField({
    name,
    asset,
    error,
    selected,
    onSelect,
    onChange,
}: {
    name: AssetName;
    asset: string | null;
    error?: string;
    selected: number | null;
    onSelect: (id: number) => void;
    onChange: (file: File | null) => void;
}) {
    const { t } = useLanguage();
    const label = assetLabels[name].toLowerCase();

    return (
        <div className="grid grid-cols-[2.5rem_minmax(0,1fr)] items-start gap-3 rounded-lg border p-3">
            <div
                aria-hidden="true"
                className="grid size-10 place-items-center overflow-hidden rounded-md bg-muted text-muted-foreground"
            >
                {asset ? (
                    <img src={asset} alt="" className="size-full bg-white object-contain p-1" />
                ) : (
                    <FileImage className="size-4" />
                )}
            </div>
            <div className="grid min-w-0 gap-1.5">
                <p className="text-sm font-medium">{t(assetLabels[name])}</p>
                <div className="flex flex-wrap items-center gap-1.5">
                    <AssetGallery
                        kind={name}
                        selected={selected}
                        onSelect={(item) => onSelect(item.id)}
                        onFile={onChange}
                    />
                    {asset && (
                        <DangerConfirmation
                            title={t('Lepas {0} dari invoice?', String(label))}
                            description={t(
                                'Aset ini akan dilepas dari draf. Jika disimpan di galeri, asetnya tetap bisa digunakan lagi.',
                            )}
                            confirmLabel={t('Lepas aset')}
                            onConfirm={() => onChange(null)}
                            triggerTooltip={t('Lepas dari invoice')}
                            trigger={
                                <Button
                                    type="button"
                                    variant="destructive"
                                    size="icon-sm"
                                    aria-label={t('Lepas {0} dari invoice', String(label))}
                                >
                                    <Unlink aria-hidden="true" />
                                </Button>
                            }
                        />
                    )}
                </div>
                {error && (
                    <p role="alert" className="text-sm text-destructive">
                        {error}
                    </p>
                )}
            </div>
        </div>
    );
}
