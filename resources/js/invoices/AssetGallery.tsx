import { useLanguage } from '@/i18n/language';
import { useHttp } from '@inertiajs/react';
import { Check, ImageOff, ImagePlus, Images, RefreshCw, Upload } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';

import { FormField, invalidField } from '@/components/form-field';
import { toast } from 'sonner';
import { Skeleton } from '@/components/ui/skeleton';
import { PendingIndicator } from '@/components/loading-skeletons';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { assetLabels } from './invoice';
import type { AssetName } from './invoice';

interface GalleryAsset {
    id: number;
    name: string;
}

const galleryUrl = '/invoice-assets';

export function assetImageUrl(id: number) {
    return `${galleryUrl}/${id}`;
}

export function AssetGallery({
    kind,
    selected,
    onSelect,
    onFile,
}: {
    kind: AssetName;
    selected: number | null;
    onSelect: (asset: GalleryAsset) => void;
    onFile: (file: File) => void;
}) {
    const { t } = useLanguage();
    const [open, setOpen] = useState(false);
    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <Button
                    id={kind}
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-label={t('Pilih {0} dari galeri', String(assetLabels[kind].toLowerCase()))}
                >
                    <Images aria-hidden="true" /> {t('Galeri')}
                </Button>
            </DialogTrigger>
            {open && (
                <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-xl">
                    <DialogHeader>
                        <DialogTitle>
                            {t('Galeri')} {assetLabels[kind].toLowerCase()}
                        </DialogTitle>
                        <DialogDescription>{t('Pilih gambar tersimpan atau unggah gambar baru.')}</DialogDescription>
                    </DialogHeader>
                    <Gallery
                        kind={kind}
                        selected={selected}
                        onSelect={(asset) => {
                            onSelect(asset);
                            setOpen(false);
                        }}
                        onFile={(file) => {
                            onFile(file);
                            setOpen(false);
                        }}
                    />
                </DialogContent>
            )}
        </Dialog>
    );
}

function Gallery({
    kind,
    selected,
    onSelect,
    onFile,
}: {
    kind: AssetName;
    selected: number | null;
    onSelect: (asset: GalleryAsset) => void;
    onFile: (file: File) => void;
}) {
    const { t } = useLanguage();
    const [assets, setAssets] = useState<GalleryAsset[] | null>(null);
    const [loadError, setLoadError] = useState(false);
    const [attempt, setAttempt] = useState(0);
    const upload = useHttp<{ kind: AssetName; name: string; image: File | null }, GalleryAsset>({
        kind,
        name: '',
        image: null,
    });

    useEffect(() => {
        const controller = new AbortController();
        void fetch(`${galleryUrl}?kind=${kind}`, { headers: { Accept: 'application/json' }, signal: controller.signal })
            .then(async (response) => {
                if (!response.ok) throw new Error('Galeri gagal dimuat.');
                const saved = (await response.json()) as GalleryAsset[];
                toast.dismiss(`gallery-load-${kind}`);
                setAssets((current) => [
                    ...(current ?? []),
                    ...saved.filter(({ id }) => !current?.some((asset) => asset.id === id)),
                ]);
            })
            .catch(() => {
                if (controller.signal.aborted) return;
                setLoadError(true);
                toast.error(t('Galeri gagal dimuat.'), {
                    id: `gallery-load-${kind}`,
                    description: t('Gunakan tombol Coba lagi untuk memuat ulang.'),
                });
            });
        return () => controller.abort();
    }, [kind, attempt]);

    function store(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        event.stopPropagation();
        const form = event.currentTarget;
        const notifyError = () => {
            toast.error(t('Aset gagal disimpan.'), {
                id: `gallery-upload-${kind}`,
                description: t('Coba unggah gambar kembali.'),
            });
        };

        void upload
            .post(galleryUrl, {
                onSuccess: (asset) => {
                    setAssets((current) => [asset, ...(current ?? [])]);
                    upload.reset();
                    form.reset();
                    toast.dismiss(`gallery-upload-${kind}`);
                    toast.success(t('Aset tersimpan di galeri.'), { description: asset.name });
                },
                onHttpException: notifyError,
                onNetworkError: notifyError,
            })
            .catch(() => undefined);
    }

    return (
        <>
            {loadError ? (
                <div className="grid justify-items-start gap-2 py-2">
                    <p className="text-sm text-muted-foreground">{t('Galeri gagal dimuat.')}</p>
                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                            setLoadError(false);
                            setAttempt((value) => value + 1);
                        }}
                    >
                        <RefreshCw aria-hidden="true" /> {t('Coba lagi')}
                    </Button>
                </div>
            ) : assets === null ? (
                <div role="status" className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                    <span className="sr-only">{t('Memuat galeri…')}</span>
                    {Array.from({ length: 3 }, (_, index) => (
                        <Skeleton key={index} className="h-28 rounded-md" />
                    ))}
                </div>
            ) : assets.length === 0 ? (
                <div className="grid justify-items-center gap-2 rounded-md border border-dashed bg-muted/40 px-4 py-6 text-center text-sm text-muted-foreground">
                    <ImagePlus aria-hidden="true" className="size-5" />
                    {t('Belum ada gambar tersimpan.')}
                </div>
            ) : (
                <ul className="grid max-h-60 grid-cols-2 items-start gap-2.5 overflow-y-auto p-1 sm:grid-cols-3">
                    {assets.map((asset) => (
                        <li key={asset.id} className="min-w-0">
                            <Button
                                type="button"
                                variant="outline"
                                aria-label={t('Gunakan {0}', String(asset.name))}
                                aria-pressed={selected === asset.id}
                                onClick={() => onSelect(asset)}
                                className="relative grid h-auto w-full gap-2 px-2 py-2 aria-pressed:border-primary aria-pressed:bg-primary-subtle"
                            >
                                <AssetThumbnail id={asset.id} />
                                <span
                                    className="line-clamp-2 text-xs leading-tight wrap-anywhere whitespace-normal"
                                    title={asset.name}
                                >
                                    {asset.name}
                                </span>
                                {selected === asset.id && (
                                    <Check
                                        aria-hidden="true"
                                        className="absolute top-3 right-3 size-4 rounded bg-card p-0.5 text-primary"
                                    />
                                )}
                            </Button>
                        </li>
                    ))}
                </ul>
            )}
            <Separator />
            <form onSubmit={store} className="grid gap-3">
                <FormField name={`gallery-${kind}-image`} label={t('Gambar PNG atau JPEG')} error={upload.errors.image}>
                    <Input
                        id={`gallery-${kind}-image`}
                        type="file"
                        accept="image/png,image/jpeg"
                        required
                        aria-describedby={upload.errors.image ? `gallery-${kind}-image-error` : undefined}
                        aria-invalid={Boolean(upload.errors.image)}
                        onChange={(event) => {
                            const image = event.target.files?.[0] ?? null;
                            upload.setData((current) => ({
                                ...current,
                                image,
                                name:
                                    current.name ||
                                    (image?.name
                                        .replace(/\.[^.]+$/, '')
                                        .trim()
                                        .slice(0, 100) ??
                                        ''),
                            }));
                            upload.clearErrors('image');
                        }}
                    />
                    <p className="text-xs text-muted-foreground">{t('Maks. 512 KB dan 1600 × 1600 piksel.')}</p>
                </FormField>
                <FormField name={`gallery-${kind}-name`} label={t('Nama aset')} error={upload.errors.name}>
                    <Input
                        id={`gallery-${kind}-name`}
                        value={upload.data.name}
                        maxLength={100}
                        required
                        {...invalidField(`gallery-${kind}-name`, upload.errors.name)}
                        onChange={(event) => {
                            upload.setData('name', event.target.value);
                            upload.clearErrors('name');
                        }}
                    />
                </FormField>
                <div className="flex flex-wrap gap-2">
                    <Button type="submit" disabled={upload.processing}>
                        {upload.processing ? <PendingIndicator /> : <Upload aria-hidden="true" />}{' '}
                        {upload.processing ? t('Mengunggah…') : t('Simpan ke galeri')}
                    </Button>
                    <Button
                        type="button"
                        variant="outline"
                        disabled={!upload.data.image || upload.processing}
                        onClick={() => {
                            if (upload.data.image) onFile(upload.data.image);
                        }}
                    >
                        {t('Pakai di invoice ini')}
                    </Button>
                </div>
            </form>
        </>
    );
}

function AssetThumbnail({ id }: { id: number }) {
    const { t } = useLanguage();
    const [status, setStatus] = useState<'loading' | 'loaded' | 'error'>('loading');
    return (
        <span className="relative block h-20 w-full overflow-hidden rounded-sm">
            {status === 'loading' && (
                <Skeleton asChild className="absolute inset-0">
                    <span />
                </Skeleton>
            )}
            {status === 'error' ? (
                <span className="grid h-full place-items-center bg-muted text-muted-foreground">
                    <ImageOff aria-hidden="true" />
                    <span className="sr-only">{t('Gambar tidak dapat dimuat')}</span>
                </span>
            ) : (
                <img
                    src={assetImageUrl(id)}
                    alt=""
                    loading="lazy"
                    onLoad={() => setStatus('loaded')}
                    onError={() => setStatus('error')}
                    className={`h-full w-full bg-white p-1 object-contain ${status === 'loaded' ? 'opacity-100' : 'opacity-0'}`}
                />
            )}
        </span>
    );
}
