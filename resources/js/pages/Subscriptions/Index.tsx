import { CalendarClock, CheckCircle2, Globe2, Wallet } from 'lucide-react';

import { StatCard, StatGrid } from '@/components/stat-card';
import { useLanguage } from '@/i18n/language';
import { SubscriptionWorkspace, type SubscriptionListing } from '@/subscriptions/SubscriptionWorkspace';
import { formatRupiah, isPaymentDue } from '@/subscriptions/subscription';

export default function Index({ subscriptions, total }: SubscriptionListing) {
    const { t } = useLanguage();
    const dueCount = subscriptions.filter(isPaymentDue).length;
    const paidCount = subscriptions.filter(({ payment }) => payment.status === 'paid').length;

    return (
        <SubscriptionWorkspace subscriptions={subscriptions}>
            <StatGrid aria-label={t('Ringkasan biaya proyek')} className="mb-6">
                <StatCard
                    title={t('Total langganan')}
                    value={subscriptions.length.toLocaleString('id-ID')}
                    icon={Globe2}
                />
                <StatCard title={t('Total biaya')} value={formatRupiah(total)} icon={Wallet} />
                <StatCard title={t('Lunas')} value={paidCount.toLocaleString('id-ID')} icon={CheckCircle2} />
                <StatCard title={t('Jatuh tempo')} value={dueCount.toLocaleString('id-ID')} icon={CalendarClock} />
            </StatGrid>
        </SubscriptionWorkspace>
    );
}
