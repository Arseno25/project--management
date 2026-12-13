export const clientsUrl = '/clients';
export const financeUrl = '/finance';
export const remindersUrl = '/reminders';
export const businessUrl = '/business';

export interface ClientOption {
    id: number;
    name: string;
    company: string | null;
}

export interface Client extends ClientOption {
    email: string | null;
    whatsapp: string | null;
    billing_address: string | null;
    reminders_enabled: boolean;
    whatsapp_opt_in: boolean;
}

export interface BusinessSettings {
    name: string | null;
    billing_address: string | null;
    payment_note: string | null;
    reminders_enabled: boolean;
    reminder_channel: 'email' | 'whatsapp' | 'both';
    whatsapp_provider: 'meta' | 'waha';
    reminder_days: number;
    reminder_on_due: boolean;
}

export interface ClientBilling {
    issued: number;
    open: number;
    with_deposit: number;
    cash_paid: number;
    remaining: number;
}

export function clientPaymentStatus(billing?: ClientBilling) {
    if (!billing?.issued) return 'Belum ada tagihan';
    if (!billing.open) return 'Lunas';
    return billing.with_deposit ? 'Sudah DP' : 'Belum DP';
}
