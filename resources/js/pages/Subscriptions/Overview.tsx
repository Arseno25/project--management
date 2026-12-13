import { CalendarClock, Globe2, Wallet } from 'lucide-react';

import { StatCard, StatGrid } from '@/components/stat-card';
import { useLanguage } from '@/i18n/language';
import { ProjectOverview } from '@/subscriptions/ProjectOverview';
import { formatRupiah, isPaymentDue, type DailyProjectCosts } from '@/subscriptions/subscription';
import { SubscriptionWorkspace, type SubscriptionListing } from '@/subscriptions/SubscriptionWorkspace';

export default function Overview({
    subscriptions,
    total,
    daily_costs,
    today,
}: SubscriptionListing & { daily_costs: DailyProjectCosts[]; today: string }) {
    const { t } = useLanguage();
    const due = subscriptions.filter(isPaymentDue);

    return (
        <SubscriptionWorkspace subscriptions={subscriptions} overview>
            <StatGrid aria-label={t('Ringkasan biaya proyek')} className="mb-6">
                <StatCard title={t('Total biaya proyek')} value={formatRupiah(total)} icon={Wallet} />
                <StatCard
                    title={t('Proyek terdaftar')}
                    value={subscriptions.length.toLocaleString('id-ID')}
                    icon={Globe2}
                />
                <StatCard title={t('Jatuh tempo')} value={due.length.toLocaleString('id-ID')} icon={CalendarClock} />
                <StatCard
                    title={t('Nilai jatuh tempo')}
                    value={formatRupiah(due.reduce((sum, project) => sum + project.payment.next_payment_amount, 0))}
                    icon={Wallet}
                />
            </StatGrid>
            <ProjectOverview subscriptions={subscriptions} dailyCosts={daily_costs} today={today} />
        </SubscriptionWorkspace>
    );
}
