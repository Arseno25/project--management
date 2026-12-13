import { useLanguage } from '@/i18n/language';
import { LanguagePicker } from '@/i18n/LanguagePicker';
import { Head, Link, router } from '@inertiajs/react';
import {
    ArrowLeft,
    CircleAlert,
    CircleCheck,
    Download,
    Eye,
    FileText,
    Layers3,
    Monitor,
    PencilLine,
    Smartphone,
} from 'lucide-react';
import { LazyMotion, LayoutGroup, MotionConfig, domMax } from 'motion/react';
import * as m from 'motion/react-m';
import { useEffect, useState } from 'react';
import type { FormEventHandler, ReactNode } from 'react';

import { BrandMark } from '@/components/brand-mark';
import { Badge } from '@/components/ui/badge';
import { PendingIndicator } from '@/components/loading-skeletons';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { DangerConfirmation } from '@/components/danger-confirmation';
import { Progress } from '@/components/ui/progress';
import { Separator } from '@/components/ui/separator';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DocumentPreview } from './DocumentPreview';
import type { CanvasBackdrop } from './paper-style';

const backdropClasses: Record<CanvasBackdrop, string> = {
    dots: 'bg-[radial-gradient(var(--input)_0.75px,transparent_0.75px)] bg-size-[16px_16px]',
    grid: 'bg-[linear-gradient(var(--input)_1px,transparent_1px),linear-gradient(90deg,var(--input)_1px,transparent_1px)] bg-size-[24px_24px]',
    plain: '',
};

const sections = [
    { id: 'document', label: 'Dokumen' },
    { id: 'billing', label: 'Tagihan' },
    { id: 'design', label: 'Desain' },
    { id: 'layout', label: 'Blok' },
] as const;

export type BuilderSection = (typeof sections)[number]['id'];
export type MobileView = 'settings' | 'layers' | 'preview';

interface Props {
    title: string;
    projectName: string;
    backUrl: string;
    section: BuilderSection;
    setSection: (value: BuilderSection) => void;
    mobileView: MobileView;
    setMobileView: (value: MobileView) => void;
    navigator: ReactNode;
    panels: Record<BuilderSection, ReactNode>;
    preview: ReactNode;
    documentPreview: ReactNode;
    backdrop: CanvasBackdrop;
    dirty: boolean;
    saving: boolean;
    saveFailed: boolean;
    exporting: boolean;
    progress?: number;
    onSubmit: FormEventHandler<HTMLFormElement>;
    onDownload: () => void;
}

export function BuilderWorkspace({
    title,
    projectName,
    backUrl,
    section,
    setSection,
    mobileView,
    setMobileView,
    navigator,
    panels,
    preview,
    documentPreview,
    backdrop,
    dirty,
    saving,
    saveFailed,
    exporting,
    progress,
    onSubmit,
    onDownload,
}: Props) {
    const { t } = useLanguage();
    const [phone, setPhone] = useState(false);
    const [fit, setFit] = useState(true);
    const [compact, setCompact] = useState(false);
    const fitted = compact && fit && !phone;

    useEffect(() => {
        const media = window.matchMedia('(width < 550px)');
        const synchronize = () => setCompact(media.matches);
        synchronize();
        media.addEventListener('change', synchronize);
        return () => media.removeEventListener('change', synchronize);
    }, []);

    useEffect(() => {
        if (!dirty || saving) return;
        const warn = (event: BeforeUnloadEvent) => event.preventDefault();
        window.addEventListener('beforeunload', warn);
        return () => window.removeEventListener('beforeunload', warn);
    }, [dirty, saving]);

    const saved = !dirty && title === 'Edit invoice';
    const status = saving
        ? { label: t('Menyimpan…'), icon: FileText, className: '' }
        : saveFailed
          ? { label: t('Gagal menyimpan'), icon: CircleAlert, className: 'bg-destructive-muted text-destructive' }
          : dirty
            ? { label: t('Perubahan belum disimpan'), icon: PencilLine, className: 'bg-warning-muted text-warning' }
            : saved
              ? { label: t('Tersimpan'), icon: CircleCheck, className: 'bg-success-muted text-success' }
              : { label: t('Draf baru'), icon: FileText, className: 'text-muted-foreground' };
    const SaveIcon = status.icon;

    return (
        <div className="min-h-dvh bg-muted text-foreground">
            <Head title={t('{0} · Ruang Situs', String(title))} />
            <header className="relative z-10 border-b bg-background">
                <div className="grid min-h-16 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-3 py-2 sm:px-5">
                    <div className="flex min-w-0 items-center gap-1.5 sm:gap-2.5">
                        {dirty ? (
                            <DangerConfirmation
                                title={t('Tinggalkan Invoice Builder?')}
                                description={t('Perubahan invoice yang belum disimpan akan hilang.')}
                                cancelLabel={t('Lanjut edit')}
                                confirmLabel={t('Tinggalkan editor')}
                                onConfirm={() => router.visit(backUrl)}
                                trigger={
                                    <Button
                                        type="button"
                                        variant="destructive"
                                        size="icon"
                                        className="max-sm:size-8"
                                        aria-label={t('Kembali')}
                                    >
                                        <ArrowLeft aria-hidden="true" />
                                    </Button>
                                }
                            />
                        ) : (
                            <Button variant="ghost" size="icon" className="max-sm:size-8" asChild>
                                <Link href={backUrl} aria-label={t('Kembali')}>
                                    <ArrowLeft />
                                </Link>
                            </Button>
                        )}
                        <Separator orientation="vertical" className="hidden data-[orientation=vertical]:h-6 sm:block" />
                        <BrandMark className="max-sm:size-7" />
                        <div className="min-w-0">
                            <h1 className="text-sm leading-5 font-semibold tracking-tight sm:text-base">
                                Invoice Builder
                            </h1>
                            <p
                                className="max-w-[min(62vw,32ch)] truncate text-xs text-muted-foreground"
                                title={projectName}
                            >
                                {projectName}
                            </p>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        <Badge variant="secondary" role="status" className={`max-[830px]:sr-only ${status.className}`}>
                            {saving ? <PendingIndicator /> : <SaveIcon aria-hidden="true" />}
                            {t(status.label)}
                        </Badge>
                        <LanguagePicker compact />
                        <Button
                            variant="outline"
                            onClick={onDownload}
                            disabled={exporting || saving}
                            className="max-[430px]:size-9 max-[430px]:px-0"
                        >
                            {exporting ? <PendingIndicator /> : <Download aria-hidden="true" />}
                            <span className="max-[430px]:sr-only">{exporting ? t('Menyiapkan…') : t('PDF draf')}</span>
                        </Button>
                        <Button
                            type="submit"
                            form="invoice-builder"
                            disabled={saving || exporting}
                            className="max-sm:px-2.5 max-sm:text-xs"
                        >
                            {saving ? t('Menyimpan…') : t('Simpan invoice')}
                        </Button>
                    </div>
                </div>
                {progress !== undefined && (
                    <Progress
                        aria-label={t('Progres unggah gambar')}
                        value={progress}
                        className="absolute inset-x-0 -bottom-0.5 h-1 w-full rounded-none"
                    />
                )}
            </header>

            <div
                role="group"
                aria-label={t('Tampilan builder')}
                className="grid grid-cols-3 gap-1 border-b bg-background p-2 min-[1100px]:hidden"
            >
                <Button
                    type="button"
                    size="sm"
                    className="gap-1 px-1 text-xs has-[>svg]:px-1"
                    aria-pressed={mobileView === 'layers'}
                    variant={mobileView === 'layers' ? 'secondary' : 'ghost'}
                    onClick={() => setMobileView('layers')}
                >
                    <Layers3 /> {t('Elemen')}
                </Button>
                <Button
                    type="button"
                    size="sm"
                    className="gap-1 px-1 text-xs has-[>svg]:px-1"
                    aria-pressed={mobileView === 'preview'}
                    variant={mobileView === 'preview' ? 'secondary' : 'ghost'}
                    onClick={() => setMobileView('preview')}
                >
                    <Eye /> {t('Kanvas')}
                </Button>
                <Button
                    type="button"
                    size="sm"
                    className="gap-1 px-1 text-xs has-[>svg]:px-1"
                    aria-pressed={mobileView === 'settings'}
                    variant={mobileView === 'settings' ? 'secondary' : 'ghost'}
                    onClick={() => setMobileView('settings')}
                >
                    <FileText /> {t('Pengaturan')}
                </Button>
            </div>
            <main className="grid min-w-0 grid-cols-1 min-[1100px]:min-h-[calc(100dvh-65px)] min-[1100px]:grid-cols-[clamp(11rem,17vw,15rem)_minmax(0,1fr)_clamp(16rem,22vw,20rem)]">
                <aside
                    className={`min-w-0 border-b bg-sidebar px-3 py-4 min-[1100px]:block min-[1100px]:max-h-[calc(100dvh-65px)] min-[1100px]:overflow-y-auto min-[1100px]:border-r min-[1100px]:border-b-0 ${mobileView === 'layers' ? '' : 'hidden'}`}
                >
                    {navigator}
                </aside>

                <section
                    aria-labelledby="preview-heading"
                    className={`min-w-0 min-[1100px]:block ${mobileView === 'preview' ? '' : 'hidden'}`}
                >
                    <div className="sticky top-0 z-30 flex min-h-12 flex-wrap items-center justify-between gap-2 border-b bg-background px-3 sm:px-4">
                        <div className="flex items-center gap-2">
                            <h2 id="preview-heading" className="text-sm font-semibold max-[430px]:sr-only">
                                {t('Kanvas')}
                            </h2>
                            <Badge variant="outline">A4</Badge>
                            {!phone && <Badge variant="secondary">{t('Grid 12 kolom')}</Badge>}
                        </div>
                        <div
                            role="group"
                            aria-label={t('Ukuran pratinjau')}
                            className="flex items-center gap-0.5 rounded-md border bg-card p-0.5"
                        >
                            <Button
                                type="button"
                                size="sm"
                                aria-pressed={!phone}
                                variant={!phone ? 'secondary' : 'ghost'}
                                className="aria-pressed:bg-primary-subtle aria-pressed:text-primary"
                                onClick={() => setPhone(false)}
                            >
                                <Monitor /> {t('Dokumen')}
                            </Button>
                            <Button
                                type="button"
                                size="sm"
                                aria-pressed={phone}
                                variant={phone ? 'secondary' : 'ghost'}
                                className="aria-pressed:bg-primary-subtle aria-pressed:text-primary"
                                onClick={() => setPhone(true)}
                            >
                                <Smartphone /> {t('Ponsel')}
                            </Button>
                        </div>
                    </div>
                    {compact && !phone && (
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-background px-3 py-1.5">
                            <p className="text-xs text-muted-foreground">
                                {fitted ? t('Pratinjau A4') : t('Geser untuk menjangkau semua kolom.')}
                            </p>
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => setFit((current) => !current)}
                            >
                                {fitted ? 'Edit grid' : t('Pas layar')}
                            </Button>
                        </div>
                    )}
                    <LazyMotion features={domMax}>
                        <MotionConfig reducedMotion="user" transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}>
                            <LayoutGroup id="invoice-grid">
                                <m.div
                                    layoutScroll
                                    tabIndex={0}
                                    role="region"
                                    aria-label={t('Area gulir kanvas')}
                                    className={`min-w-0 overflow-auto focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset min-[1100px]:max-h-[calc(100dvh-114px)] ${backdropClasses[backdrop]}`}
                                >
                                    {fitted ? (
                                        <div className="px-3 py-4">
                                            <DocumentPreview>{documentPreview}</DocumentPreview>
                                        </div>
                                    ) : (
                                        <div className={`px-3 py-5 sm:px-5 ${phone ? '' : 'min-w-[34rem]'}`}>
                                            <Card
                                                className={`mx-auto w-full gap-0 overflow-visible rounded-md border bg-card py-0 shadow-sm ${phone ? 'max-w-[360px]' : 'max-w-[740px]'}`}
                                            >
                                                <CardContent className="p-0">{preview}</CardContent>
                                            </Card>
                                        </div>
                                    )}
                                </m.div>
                            </LayoutGroup>
                        </MotionConfig>
                    </LazyMotion>
                </section>

                <form
                    id="invoice-builder"
                    noValidate
                    onSubmit={onSubmit}
                    className={`min-w-0 bg-background min-[1100px]:block min-[1100px]:max-h-[calc(100dvh-65px)] min-[1100px]:overflow-y-auto min-[1100px]:border-l ${mobileView === 'settings' ? '' : 'hidden'}`}
                >
                    <Tabs
                        value={section}
                        onValueChange={(value) => setSection(value as BuilderSection)}
                        className="gap-0"
                    >
                        <div className="sticky top-0 z-10 border-b bg-background p-2">
                            <TabsList aria-label={t('Pengaturan invoice')} className="grid w-full grid-cols-4">
                                {sections.map(({ id, label }) => (
                                    <TabsTrigger key={id} value={id} className="min-w-0 px-1.5 text-xs">
                                        {t(label)}
                                    </TabsTrigger>
                                ))}
                            </TabsList>
                        </div>
                        {sections.map(({ id }) => (
                            <TabsContent
                                key={id}
                                value={id}
                                forceMount
                                data-builder-panel={id}
                                className={section === id ? '' : 'hidden'}
                            >
                                <div className="grid gap-4 px-4 py-4">{panels[id]}</div>
                            </TabsContent>
                        ))}
                    </Tabs>
                </form>
            </main>
        </div>
    );
}

export function PanelHeading({ title, children }: { title: string; children: ReactNode }) {
    return (
        <header className="border-b pb-3">
            <h2 className="text-base leading-6 font-semibold tracking-tight">{title}</h2>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">{children}</p>
        </header>
    );
}
