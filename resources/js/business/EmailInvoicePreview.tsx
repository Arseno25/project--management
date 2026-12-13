import { useLanguage } from '@/i18n/language';
import { FileText, RotateCw } from 'lucide-react';
import { lazy, Suspense, useEffect, useState } from 'react';

import { InvoicePreviewSkeleton } from '@/components/loading-skeletons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
import { DocumentPreview } from '../invoices/DocumentPreview';
import { invoiceNumber, type Invoice } from '../invoices/invoice';

const InvoicePaper = lazy(() =>
    import('../invoices/InvoicePaper').then(({ InvoicePaper }) => ({ default: InvoicePaper })),
);

const example: Invoice = {
    id: 24,
    status: 'legacy',
    number: 'INV-000024',
    published_at: null,
    subscription_id: null,
    title: 'Invoice langganan website',
    sender_name: 'Ruang Situs',
    sender_details: null,
    client_details: null,
    issued_on: '2026-12-13',
    due_on: '2026-12-17',
    notes: null,
    layout: 'modern',
    accent: '#3f4bd6',
    logo: null,
    signature: null,
    stamp: null,
    background_image: null,
    customization: null,
    project: {
        project_name: 'Website Studio Karya',
        client_name: 'Studio Karya',
        domain: 'studiokarya.example',
        hosting: 'Cloud',
        domain_price: 150_000,
        hosting_price: 350_000,
        service_price: 750_000,
        total: 1_250_000,
    },
};

export default function EmailInvoicePreview({
    onLoad,
    business,
}: {
    onLoad: (invoice: Invoice | null) => void;
    business: string;
}) {
    const { t } = useLanguage();
    const [invoice, setInvoice] = useState<Invoice | null | undefined>();
    const [failed, setFailed] = useState(false);
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        const controller = new AbortController();
        void fetch('/reminders/email-template/invoice', {
            headers: { Accept: 'application/json' },
            signal: controller.signal,
        })
            .then(async (response) => {
                if (!response.ok) throw new Error('Gagal memuat invoice.');
                const data = (await response.json()) as Invoice | null;
                if (controller.signal.aborted) return;
                setInvoice(data);
                onLoad(data);
            })
            .catch(() => {
                if (!controller.signal.aborted) setFailed(true);
            });
        return () => controller.abort();
    }, [attempt, onLoad]);

    if (failed) {
        return (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 p-2.5">
                <span className="text-xs text-slate-700">{t('Pratinjau invoice gagal dimuat.')}</span>
                <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                        setFailed(false);
                        setAttempt((value) => value + 1);
                    }}
                >
                    <RotateCw aria-hidden="true" /> {t('Coba lagi')}
                </Button>
            </div>
        );
    }
    if (invoice === undefined) return <InvoicePreviewSkeleton />;

    const document = invoice ?? { ...example, sender_name: business };
    const number = invoiceNumber(document.id);

    return (
        <Dialog>
            <DialogTrigger asChild>
                <Button
                    type="button"
                    variant="outline"
                    className="h-auto w-full justify-start gap-2.5 border-slate-200 bg-white p-2.5 text-left text-slate-800 hover:bg-slate-50 hover:text-slate-900"
                >
                    <FileText aria-hidden="true" className="size-4 text-slate-600" />
                    <span className="grid min-w-0 flex-1 gap-0.5">
                        <span className="truncate text-xs font-semibold">{number}.pdf</span>
                        <span className="text-xs font-normal text-slate-600">
                            {invoice ? t('Invoice tersimpan terbaru') : t('Contoh lampiran invoice')}
                        </span>
                    </span>
                    <Badge variant="outline" className="border-slate-200 text-slate-700">
                        PDF
                    </Badge>
                </Button>
            </DialogTrigger>
            <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-3xl">
                <DialogHeader>
                    <DialogTitle>{t('Pratinjau invoice')}</DialogTitle>
                    <DialogDescription>
                        {number} · {document.project.project_name}
                    </DialogDescription>
                </DialogHeader>
                <DocumentPreview>
                    <Suspense fallback={<InvoicePreviewSkeleton />}>
                        <InvoicePaper
                            details={document}
                            project={document.project}
                            assets={document}
                            number={number}
                            customization={document.customization}
                        />
                    </Suspense>
                </DocumentPreview>
            </DialogContent>
        </Dialog>
    );
}
