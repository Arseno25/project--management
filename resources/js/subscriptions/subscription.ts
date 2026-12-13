import { format, parseISO } from 'date-fns';
import { id } from 'date-fns/locale';

export interface Costs {
    domain_price: number;
    hosting_price: number;
    service_price: number;
}

export interface DailyProjectCosts extends Costs {
    date: string;
}

export interface SubscriptionCharge {
    label: string;
    price: number;
    cost: number | null;
}

export interface Subscription extends Costs {
    next_invoice_on?: string | null;
    id: number;
    project_name: string;
    client_name: string;
    client_id: number | null;
    domain: string;
    hosting: string;
    total: number;
    domain_cost: number | null;
    hosting_cost: number | null;
    service_cost: number | null;
    extra_charges: SubscriptionCharge[] | null;
    operating_cost: number | null;
    live_on: string | null;
    paid_periods: number;
    period_months: number;
    payment: {
        status: 'unpaid' | 'paid' | 'due' | 'overdue';
        next_payment_on: string | null;
        renewal_on: string | null;
        next_payment_amount: number;
        covered_months: number;
    };
}

export const paymentLabels = {
    unpaid: 'Belum lunas',
    paid: 'Lunas',
    due: 'Jatuh tempo',
    overdue: 'Terlambat',
} as const;

export const subscriptionsUrl = '/subscriptions';

export const costFields = [
    { name: 'domain_price', label: 'Biaya domain' },
    { name: 'hosting_price', label: 'Biaya hosting' },
    { name: 'service_price', label: 'Biaya jasa' },
] as const;

const rupiah = new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
});

export function formatRupiah(amount: number) {
    return rupiah.format(amount);
}

export function formatDate(value: string | null) {
    return value ? format(parseISO(value), 'd MMM yyyy', { locale: id }) : '—';
}

export function durationLabel(months: number) {
    return months > 0 && months % 12 === 0 ? `${months / 12} tahun` : `${months} bulan`;
}

export function isPaymentDue(project: Subscription) {
    return project.payment.status === 'due' || project.payment.status === 'overdue';
}
