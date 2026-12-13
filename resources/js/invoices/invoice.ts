import { costFields } from '../subscriptions/subscription.ts';
import type { Costs, Subscription } from '../subscriptions/subscription.ts';

export const invoicesUrl = '/invoices';

export interface InvoiceDetails {
    title: string;
    sender_name: string;
    sender_details: string | null;
    client_details: string | null;
    issued_on: string;
    due_on: string | null;
    notes: string | null;
    order_reference?: string | null;
    tax_reference?: string | null;
    base_label?: string | null;
    base_amount?: string | null;
    layout: InvoiceLayout;
    accent: string;
}

export type InvoiceLayout =
    | 'modern'
    | 'classic'
    | 'minimal'
    | 'editorial'
    | 'midnight'
    | 'horizon'
    | 'ledger'
    | 'atelier';

export type PaperDesign =
    | { kind: 'template' }
    | { kind: 'plain' }
    | { kind: 'solid'; color: string }
    | { kind: 'gradient'; start: string; end: string; direction: 'horizontal' | 'vertical' | 'diagonal' }
    | { kind: 'pattern'; pattern: 'grid' | 'dots' | 'lines'; color: string }
    | { kind: 'image'; fit: 'cover' | 'contain'; overlay: number };

export type InvoiceProject = Pick<Subscription, 'project_name' | 'client_name' | 'domain' | 'hosting' | 'total'> &
    Costs & { extra_charges?: InvoiceCharge[] };

export const assetLabels = {
    logo: 'Logo',
    signature: 'Tanda tangan',
    stamp: 'Stempel',
    background_image: 'Gambar latar',
} as const;

export type AssetName = keyof typeof assetLabels;
export type InvoiceAssets = Record<AssetName, string | null>;

export interface InvoiceDocument extends InvoiceDetails, InvoiceAssets {
    project: InvoiceProject;
    customization: InvoiceCustomization | null;
}

export function invoiceReferences(details: InvoiceDetails): string[] {
    return [
        details.order_reference ? `PO atau kontrak: ${details.order_reference}` : '',
        details.tax_reference ? `Referensi Faktur Pajak: ${details.tax_reference}` : '',
    ].filter(Boolean);
}

export interface Invoice extends InvoiceDocument {
    id: number;
    subscription_id: number | null;
    status: 'legacy' | 'draft' | 'review' | 'issued' | 'void';
    company_shared?: boolean;
    number: string | null;
    published_at: string | null;
}

export type InvoiceSummary = Pick<
    Invoice,
    'id' | 'project' | 'title' | 'issued_on' | 'due_on' | 'status' | 'number'
> & {
    client_id: number | null;
    project_task_id: number | null;
    total: number;
    paid: number;
    cash_paid: number;
    credited: number;
    remaining: number;
};

export const paymentLabels = ['Belum DP', 'Sudah DP', 'Lunas'] as const;

export function paymentStatus(remaining: number, received: number) {
    if (remaining === 0) return 'Lunas';
    return received > 0 ? 'Sudah DP' : 'Belum DP';
}

export function invoiceOverdue(invoice: Pick<InvoiceSummary, 'status' | 'due_on' | 'remaining'>, today: string) {
    return invoice.status === 'issued' && invoice.remaining > 0 && Boolean(invoice.due_on && invoice.due_on < today);
}

export function invoiceLabel(invoice: Pick<Invoice, 'id' | 'number' | 'status'>) {
    return ['draft', 'review'].includes(invoice.status)
        ? 'Draf invoice'
        : (invoice.number ?? invoiceNumber(invoice.id));
}

export const blockLabels = {
    title: 'Judul & nomor',
    logo: 'Logo',
    sender: 'Penerbit',
    client: 'Klien',
    issued_on: 'Tanggal terbit',
    due_on: 'Jatuh tempo',
    project: 'Informasi proyek',
    items: 'Rincian biaya',
    total: 'Total tagihan',
    payments: 'Metode pembayaran',
    notes: 'Catatan',
    signature: 'Tanda tangan',
    stamp: 'Stempel',
} as const;

export const paymentFields = [
    { name: 'method', label: 'Metode', maxLength: 60, placeholder: 'Transfer bank, QRIS, atau tunai' },
    { name: 'provider', label: 'Bank / penyedia', maxLength: 80, placeholder: 'Contoh: Bank Mandiri' },
    { name: 'account', label: 'Nomor rekening / ID', maxLength: 64, placeholder: 'Contoh: 0012345678' },
    { name: 'holder', label: 'Atas nama', maxLength: 120, placeholder: 'Nama pemilik rekening' },
] as const;

export type BlockId = keyof typeof blockLabels;
export type Alignment = 'left' | 'center' | 'right';
export type InvoicePayment = Record<(typeof paymentFields)[number]['name'], string>;
export interface BlockSize {
    width_percent?: number;
    min_height?: number;
}

export const maxBlockHeight = 720;
export const pixelsPerPoint = 96 / 72;

export interface BlockPlacement extends BlockSize {
    id: BlockId;
    width: 'half' | 'full';
    align: Alignment;
    surface?: 'plain' | 'tint' | 'rule';
    hidden?: boolean;
    grid?: { column: number; span: number; starts_row?: boolean };
}

export interface InvoiceCustomization {
    blocks: BlockPlacement[];
    density: 'compact' | 'comfortable' | 'spacious';
    payments: InvoicePayment[];
    billing?: InvoiceBilling;
    table?: InvoiceTable;
    typography?: InvoiceTypography;
    paper?: PaperDesign;
}

export interface InvoiceTypography {
    font: 'template' | 'sans' | 'serif' | 'mono';
    title_size?: number;
    body_size?: number;
}

export const defaultTypography: InvoiceTypography = { font: 'template' };

export const invoiceFonts = {
    template: { label: 'Sesuai tema', css: undefined, pdf: undefined },
    sans: { label: 'Sans serif', css: 'var(--font-sans)', pdf: 'Roboto' },
    serif: { label: 'Serif', css: 'Georgia, serif', pdf: 'Times' },
    mono: { label: 'Monospace', css: '"Courier New", monospace', pdf: 'Courier' },
} as const;

export const invoiceFontSizes = {
    title_size: { label: 'Ukuran judul (pt)', min: 20, max: 52 },
    body_size: { label: 'Ukuran isi (pt)', min: 8, max: 16 },
} as const;

export function invoiceFontSize(typography: InvoiceTypography, key: keyof typeof invoiceFontSizes) {
    const value = typography[key];
    const { min, max } = invoiceFontSizes[key];
    return value === undefined ? undefined : Math.min(max, Math.max(min, value));
}

export interface InvoiceTable {
    style: 'lined' | 'striped' | 'plain';
    description: string;
    amount: string;
    quantity: boolean;
    unit_price: boolean;
}

export const defaultTable: InvoiceTable = {
    style: 'lined',
    description: 'Rincian layanan',
    amount: 'Nominal',
    quantity: false,
    unit_price: false,
};

export const requiredBlocks = new Set<BlockId>(['title', 'items', 'total']);

export interface InvoiceCharge {
    label: string;
    quantity: number;
    unit_price: number;
}

export interface InvoiceBilling {
    extras: InvoiceCharge[];
    discount: number;
    tax_rate: number;
}

export const emptyBilling: InvoiceBilling = { extras: [], discount: 0, tax_rate: 0 };

export const defaultCustomization: InvoiceCustomization = {
    blocks: [
        { id: 'title', width: 'half', align: 'left' },
        { id: 'logo', width: 'half', align: 'right' },
        { id: 'sender', width: 'half', align: 'left' },
        { id: 'client', width: 'half', align: 'left' },
        { id: 'issued_on', width: 'half', align: 'left' },
        { id: 'due_on', width: 'half', align: 'left' },
        { id: 'project', width: 'full', align: 'left' },
        { id: 'items', width: 'full', align: 'left' },
        { id: 'total', width: 'full', align: 'right' },
        { id: 'payments', width: 'full', align: 'left' },
        { id: 'notes', width: 'full', align: 'left' },
        { id: 'signature', width: 'half', align: 'right' },
        { id: 'stamp', width: 'half', align: 'right' },
    ],
    density: 'comfortable',
    payments: [],
};

export const densitySpacing = {
    compact: { gap: 11, padding: 26 },
    comfortable: { gap: 18, padding: 36 },
    spacious: { gap: 28, padding: 46 },
} as const;

export function invoiceBlockHasContent(
    id: BlockId,
    customization: InvoiceCustomization,
    details: InvoiceDetails,
    assets: InvoiceAssets,
) {
    const hasContent: Partial<Record<BlockId, boolean>> = {
        logo: Boolean(assets.logo),
        due_on: Boolean(details.due_on),
        payments: customization.payments.some((payment) => payment.method.trim().length > 0),
        notes: Boolean(details.notes?.trim()),
        signature: Boolean(assets.signature),
        stamp: Boolean(assets.stamp),
    };
    return hasContent[id] !== false;
}

export function paymentLines(payment: InvoicePayment) {
    return [payment.provider, payment.account, payment.holder && `a.n. ${payment.holder}`].filter(Boolean);
}

export function invoiceNumber(id: number) {
    return `INV-${String(id).padStart(6, '0')}`;
}

const dateFormat = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeZone: 'UTC' });

export function invoiceDate(value: string) {
    const date = new Date(`${value}T00:00:00Z`);

    return Number.isNaN(date.getTime()) ? '—' : dateFormat.format(date);
}

export function invoiceLines(project: InvoiceProject, billing = emptyBilling) {
    return [
        ...(project.domain ? costFields : []).map(({ name, label }) => ({
            label,
            quantity: 1,
            unit_price: project[name],
            amount: project[name],
        })),
        ...[...(project.extra_charges ?? []), ...billing.extras].map((item) => ({
            ...item,
            amount: item.quantity * item.unit_price,
        })),
    ];
}

export function invoiceTotals(project: InvoiceProject, billing = emptyBilling) {
    const subtotal =
        project.total + billing.extras.reduce((amount, item) => amount + item.quantity * item.unit_price, 0);
    const discount = Math.min(subtotal, billing.discount);
    const taxable = subtotal - discount;
    const tax = Math.floor((taxable * billing.tax_rate + 50) / 100);

    return { subtotal, discount, tax, total: taxable + tax };
}

export function invoiceAdjustments(project: InvoiceProject, billing = emptyBilling) {
    const totals = invoiceTotals(project, billing);
    if (!totals.discount && !billing.tax_rate) return [];

    return [
        { label: 'Subtotal', amount: totals.subtotal },
        ...(totals.discount ? [{ label: 'Diskon', amount: -totals.discount }] : []),
        ...(billing.tax_rate ? [{ label: `Pajak (${billing.tax_rate}%)`, amount: totals.tax }] : []),
    ];
}
