import { useHttp } from '@inertiajs/react';
import { FileText, Sparkles, Upload } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';

import { PendingIndicator } from '@/components/loading-skeletons';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useLanguage } from '@/i18n/language';
import { projectsUrl, type Project } from './project';

export type BriefDraft = Pick<Project, 'brief' | 'scope' | 'deliverables' | 'references'>;

const uploadLimit = 2 * 1024 * 1024;
const messages: Readonly<Partial<Record<string, string>>> = {
    invalid_pdf: 'Pilih file PDF yang valid.',
    pdf_encrypted: 'PDF terkunci. Unggah salinan tanpa kata sandi.',
    pdf_no_text: 'Teks tidak ditemukan. Gunakan PDF dengan OCR atau isi brief secara manual.',
    pdf_too_large: 'Ukuran PDF maksimal 2 MB.',
    pdf_too_many_pages: 'PDF maksimal 20 halaman.',
    pdf_too_much_text: 'Isi PDF terlalu panjang. Unggah halaman yang relevan saja.',
    pdf_timeout: 'PDF terlalu lama diproses. Coba file yang lebih pendek.',
    pdf_unavailable: 'Pembaca PDF sedang tidak tersedia.',
    brief_empty: 'Tidak ada informasi brief yang ditemukan dalam PDF.',
    ai_unavailable: 'Impor AI belum dikonfigurasi. Kamu bisa mengisi brief secara manual.',
    ai_busy: 'Penyedia AI sedang sibuk. Coba lagi sebentar.',
    ai_timeout: 'Penyedia AI terlalu lama merespons. Coba lagi.',
    ai_failed: 'Penyedia AI gagal memproses brief. Coba lagi.',
    ai_invalid_response: 'Hasil AI tidak lengkap atau tidak valid. Coba lagi.',
};

export function ProjectBriefImport({
    available,
    onDraft,
}: {
    available: boolean;
    onDraft: (draft: BriefDraft) => void;
}) {
    const { t } = useLanguage();
    const input = useRef<HTMLInputElement>(null);
    const inputId = useId();
    const selectionId = useRef(0);
    const [selection, setSelection] = useState<{ id: number; file: File } | null>(null);
    const [error, setError] = useState('');

    function selectFile(files: FileList | null) {
        if (!files?.length) return;
        const id = ++selectionId.current;
        const file = files[0];
        if (files.length !== 1 || !file.name.toLowerCase().endsWith('.pdf')) {
            setSelection(null);
            setError('Pilih satu file PDF.');
        } else if (file.size > uploadLimit) {
            setSelection(null);
            setError(messages.pdf_too_large!);
        } else {
            setError('');
            setSelection({ id, file });
        }
    }

    if (!available) {
        return <p className="text-sm text-muted-foreground">{t(messages.ai_unavailable!)}</p>;
    }

    return (
        <Card className="min-w-0 gap-0 border-dashed bg-muted/30 py-4">
            <CardContent
                className="grid min-w-0 gap-3 px-3 sm:px-4"
                onDragOver={(event) => {
                    if (!event.dataTransfer.types.includes('Files')) return;
                    event.preventDefault();
                    event.dataTransfer.dropEffect = 'copy';
                }}
                onDrop={(event) => {
                    if (!event.dataTransfer.files.length) return;
                    event.preventDefault();
                    selectFile(event.dataTransfer.files);
                }}
            >
                <div className="flex min-w-0 items-start gap-3">
                    <FileText aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary" />
                    <div className="min-w-0 space-y-1">
                        <p className="text-sm font-semibold">{t('Impor brief dari PDF')}</p>
                        <p className="text-sm text-muted-foreground">{t('Seret PDF berisi teks atau pilih file.')}</p>
                        <p className="text-xs text-muted-foreground">{t('Maksimal 2 MB dan 20 halaman.')}</p>
                    </div>
                </div>
                <p className="text-xs text-muted-foreground">
                    {t('Saat kamu mulai, teks yang diekstrak dari PDF dikirim ke penyedia AI.')}
                </p>
                <Input
                    id={inputId}
                    ref={input}
                    type="file"
                    accept=".pdf,application/pdf"
                    className="hidden"
                    aria-label={t('Pilih PDF brief')}
                    onChange={(event) => {
                        selectFile(event.currentTarget.files);
                        event.currentTarget.value = '';
                    }}
                />
                {selection && (
                    <p className="min-w-0 truncate text-sm font-medium" title={selection.file.name}>
                        {selection.file.name}
                    </p>
                )}
                {error && (
                    <p className="text-sm text-destructive" role="status">
                        {t(error)}
                    </p>
                )}
                <div className="flex flex-wrap gap-2">
                    <Button
                        type="button"
                        variant="outline"
                        aria-controls={inputId}
                        className="pointer-coarse:min-h-11"
                        onClick={() => input.current?.click()}
                    >
                        <Upload aria-hidden="true" /> {t(selection ? 'Ganti PDF' : 'Pilih PDF')}
                    </Button>
                    {selection && (
                        <GenerateBrief
                            key={selection.id}
                            file={selection.file}
                            onDraft={(draft) => {
                                if (selectionId.current === selection.id) onDraft(draft);
                            }}
                        />
                    )}
                </div>
            </CardContent>
        </Card>
    );
}

function GenerateBrief({ file, onDraft }: { file: File; onDraft: (draft: BriefDraft) => void }) {
    const { t } = useLanguage();
    const upload = useHttp<{ document: File }, BriefDraft>({ document: file });
    const { cancel } = upload;
    const [error, setError] = useState('');
    const [succeeded, setSucceeded] = useState(false);
    const draftCallback = useRef(onDraft);
    const activeRequest = useRef(false);

    useEffect(() => {
        draftCallback.current = onDraft;
    }, [onDraft]);
    useEffect(
        () => () => {
            activeRequest.current = false;
            cancel();
        },
        [cancel],
    );

    function generate() {
        if (activeRequest.current) return;
        activeRequest.current = true;
        setError('');
        setSucceeded(false);
        void upload
            .post(`${projectsUrl}/brief-import`, {
                onSuccess: (draft) => {
                    if (!activeRequest.current) return;
                    draftCallback.current(draft);
                    setSucceeded(true);
                },
                onError: (errors) => {
                    if (activeRequest.current) setError(messages[String(errors.document)] ?? messages.invalid_pdf!);
                },
                onHttpException: (response) => {
                    if (!activeRequest.current) return;
                    const fallback =
                        response.status === 429
                            ? 'Batas impor tercapai. Coba lagi dalam satu menit.'
                            : response.status === 413
                              ? messages.pdf_too_large!
                              : response.status === 401 || response.status === 403
                                ? 'Akses impor ditolak. Periksa sesi atau izinmu.'
                                : messages.ai_failed!;
                    try {
                        const body = JSON.parse(response.data) as { code?: string };
                        setError(messages[body.code ?? ''] ?? fallback);
                    } catch {
                        setError(fallback);
                    }
                },
                onNetworkError: () => {
                    if (activeRequest.current) setError('Koneksi terputus saat mengimpor brief. Coba lagi.');
                },
                onFinish: () => {
                    activeRequest.current = false;
                },
            })
            .catch(() => undefined);
    }

    return (
        <>
            <Button
                type="button"
                className="pointer-coarse:min-h-11"
                disabled={upload.processing || succeeded}
                onClick={generate}
            >
                {upload.processing ? <PendingIndicator /> : <Sparkles aria-hidden="true" />}
                {t(upload.processing ? 'Memproses PDF…' : error ? 'Coba lagi' : 'Isi brief dengan AI')}
            </Button>
            <div role="status" className="basis-full empty:hidden">
                {error ? (
                    <p className="text-sm text-destructive">{t(error)}</p>
                ) : succeeded ? (
                    <p className="text-sm text-muted-foreground">
                        {t('Draft siap. Tinjau isi brief dan saran sebelum menyimpan proyek.')}
                    </p>
                ) : upload.processing ? (
                    <span className="sr-only">{t('Memproses PDF…')}</span>
                ) : null}
            </div>
        </>
    );
}
