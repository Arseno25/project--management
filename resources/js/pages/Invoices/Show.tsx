import { useLanguage } from '@/i18n/language';
import { Link, useForm } from '@inertiajs/react';
import { useState } from 'react';
import { Download, Pencil } from 'lucide-react';

import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { PendingIndicator } from '@/components/loading-skeletons';

import { DocumentPreview } from '../../invoices/DocumentPreview';
import { InvoicePaper } from '../../invoices/InvoicePaper';
import { invoiceLabel, invoiceOverdue, invoicesUrl } from '../../invoices/invoice';
import type { Invoice } from '../../invoices/invoice';
import { InvoiceActivity, InvoiceStatusBadge, invoiceStatus } from '../../invoices/InvoiceActivity';
import type { InvoiceBalance, InvoiceEntry, InvoiceEvent } from '../../invoices/InvoiceActivity';
import {
    InvoiceReasonDialog,
    PublishInvoice,
    RequestInvoiceReview,
    VoidInvoice,
} from '../../invoices/InvoiceLifecycle';
import { InvoiceAttachments, type InvoiceAttachment } from '../../invoices/InvoiceAttachments';
import { InvoiceSharing } from '../../invoices/InvoiceSharing';
import { StatCard, StatGrid } from '@/components/stat-card';
import { Banknote, Receipt, Wallet } from 'lucide-react';
import { formatRupiah } from '../../subscriptions/subscription';
import { BackLink, PageHeading, WorkspaceLayout } from '@/components/workspace-layout';

export default function Show({
    invoice,
    total,
    balance,
    entries,
    events,
    today,
    canEdit,
    canIssue,
    canRecord,
    portal,
    recipient,
    attachments,
    project_link,
}: {
    invoice: Invoice;
    total: number;
    balance: InvoiceBalance;
    entries: InvoiceEntry[];
    events: InvoiceEvent[];
    today: string;
    canEdit: boolean;
    canIssue: boolean;
    canRecord: boolean;
    portal: string | null;
    recipient: string | null;
    attachments: InvoiceAttachment[];
    project_link: { id: number; name: string } | null;
}) {
    const { t } = useLanguage();
    const [downloading, setDownloading] = useState(false);
    const replacement = useForm<{ invoice: string }>({ invoice: '' });
    const number = invoiceLabel(invoice);
    const archived = invoice.status === 'issued' || invoice.status === 'void';
    const draft = invoice.status === 'draft' || invoice.status === 'review';
    const path = `${invoicesUrl}/${invoice.id}`;

    async function download() {
        setDownloading(true);
        const id = toast.loading(t('Menyiapkan PDF…'), { id: `invoice-pdf-${invoice.id}` });
        try {
            const { downloadInvoice } = await import('../../invoices/pdf');
            await downloadInvoice(invoice, number, draft);
            toast.success(t('Unduhan PDF dimulai.'), { id, description: number });
        } catch {
            toast.error(t('PDF gagal disiapkan.'), { id, description: t('Coba unduh kembali.') });
        } finally {
            setDownloading(false);
        }
    }

    return (
        <WorkspaceLayout title={t(number)}>
            <BackLink href={project_link ? `/projects/${project_link.id}` : invoicesUrl} />
            <PageHeading
                title={t(number)}
                description={`${invoice.project.project_name} · ${invoice.project.client_name}`}
                badge={
                    <>
                        <InvoiceStatusBadge label={invoiceStatus({ ...invoice, ...balance })} />
                        {invoiceOverdue({ ...invoice, ...balance }, today) && <InvoiceStatusBadge label="Terlambat" />}
                    </>
                }
                actions={
                    <>
                        {canEdit && ['legacy', 'draft'].includes(invoice.status) && (
                            <Button variant="outline" asChild>
                                <Link href={`${path}/edit`}>
                                    <Pencil /> Edit invoice
                                </Link>
                            </Button>
                        )}
                        {archived ? (
                            <Button asChild variant="outline">
                                <a href={`${path}/pdf`}>
                                    <Download /> {t('Unduh PDF')}
                                </a>
                            </Button>
                        ) : (
                            <Button variant="outline" type="button" onClick={download} disabled={downloading}>
                                {downloading ? <PendingIndicator /> : <Download aria-hidden="true" />}
                                {downloading ? t('Menyiapkan PDF…') : draft ? t('Unduh PDF draf') : t('Unduh PDF')}
                            </Button>
                        )}
                        {canIssue && !archived && (invoice.status === 'review' || canEdit) && (
                            <PublishInvoice path={`${path}/issue`} />
                        )}
                        {canEdit && invoice.company_shared && invoice.status === 'draft' && (
                            <RequestInvoiceReview path={`${path}/review`} />
                        )}
                        {canIssue && invoice.status === 'review' && (
                            <InvoiceReasonDialog
                                path={`${path}/review`}
                                title={t('Kembalikan ke draf?')}
                                description={t('Finance dapat memperbarui invoice setelah dikembalikan.')}
                                trigger={<Button variant="outline">{t('Kembalikan ke draf')}</Button>}
                                action={t('Kembalikan invoice')}
                            />
                        )}
                        {canEdit && invoice.status === 'void' && (
                            <Button
                                variant="outline"
                                disabled={replacement.processing}
                                onClick={() =>
                                    replacement.post(`${path}/replacement`, {
                                        onError: ({ invoice }) => {
                                            if (invoice) toast.error(invoice);
                                        },
                                    })
                                }
                            >
                                {t('Buat draf pengganti')}
                            </Button>
                        )}
                        {canIssue && invoice.status === 'issued' && !balance.paid && !balance.credited && (
                            <VoidInvoice path={`${path}/issue`} />
                        )}
                    </>
                }
            />
            {invoice.status === 'issued' && (
                <StatGrid className="mb-6">
                    <StatCard title={t('Total invoice')} value={formatRupiah(total)} icon={Receipt} />
                    <StatCard title={t('Pembayaran tercatat')} value={formatRupiah(balance.paid)} icon={Banknote} />
                    <StatCard title={t('Sisa tagihan')} value={formatRupiah(balance.remaining)} icon={Wallet} />
                </StatGrid>
            )}
            {(invoice.order_reference || invoice.tax_reference) && (
                <dl className="mb-4 flex flex-wrap gap-x-6 gap-y-2 text-sm">
                    {invoice.order_reference && (
                        <div>
                            <dt className="text-muted-foreground">{t('PO atau kontrak')}</dt>
                            <dd className="font-medium">{invoice.order_reference}</dd>
                        </div>
                    )}
                    {invoice.tax_reference && (
                        <div>
                            <dt className="text-muted-foreground">{t('Referensi faktur pajak')}</dt>
                            <dd className="font-medium">{invoice.tax_reference}</dd>
                        </div>
                    )}
                </dl>
            )}
            <div className="grid items-start gap-5 @min-[60rem]/main:grid-cols-[minmax(0,1fr)_minmax(22rem,0.62fr)]">
                <Card className="gap-0 overflow-hidden bg-muted py-0">
                    <CardContent className="overflow-auto p-3 sm:p-6 lg:p-8">
                        <DocumentPreview>
                            <InvoicePaper
                                details={invoice}
                                project={invoice.project}
                                assets={invoice}
                                number={number}
                                customization={invoice.customization}
                            />
                        </DocumentPreview>
                    </CardContent>
                </Card>
                <div className="grid min-w-0 gap-5">
                    {canRecord && invoice.status === 'issued' && (
                        <InvoiceSharing path={path} portal={portal} recipient={recipient} />
                    )}
                    {archived && (canRecord || attachments.length > 0) && (
                        <InvoiceAttachments path={path} attachments={attachments} canRecord={canRecord} />
                    )}
                    <InvoiceActivity
                        invoice={invoice}
                        balance={balance}
                        entries={entries}
                        events={events}
                        today={today}
                        canRecord={canRecord}
                    />
                </div>
            </div>
        </WorkspaceLayout>
    );
}
