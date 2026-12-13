import { useLanguage } from '@/i18n/language';
import { ReceiptText } from 'lucide-react';

import { TotalSummaryCard } from '@/components/total-summary-card';
import { costFields, formatRupiah } from './subscription';
import type { Costs, SubscriptionCharge } from './subscription';

type CostSummaryProps = {
    costs: Costs;
    extraCharges?: Pick<SubscriptionCharge, 'label' | 'price'>[];
    total: number;
    periodMonths: number;
    live?: boolean;
};

export function CostSummary({ costs, extraCharges = [], total, periodMonths, live }: CostSummaryProps) {
    const { period, t } = useLanguage();
    const rows = [
        ...costFields.map(({ name, label }) => ({ key: name, label, price: costs[name] })),
        ...extraCharges.map(({ label, price }, index) => ({ key: `item-${index}`, label, price })),
    ];
    return (
        <TotalSummaryCard
            title={t('Total proyek')}
            icon={ReceiptText}
            value={formatRupiah(total)}
            description={
                periodMonths
                    ? t('Estimasi biaya per {0}', String(period(periodMonths)))
                    : t('Estimasi biaya per periode')
            }
            footer={t('Ringkasan langganan')}
            live={live}
        >
            <dl className="grid gap-2.5 text-sm">
                {rows.map(({ key, label, price }) => (
                    <div key={key} className="flex flex-wrap justify-between gap-x-3">
                        <dt className="min-w-0 text-muted-foreground wrap-anywhere">{t(label)}</dt>
                        <dd className="ml-auto min-w-0 text-right font-semibold wrap-anywhere tabular-nums">
                            {formatRupiah(price)}
                        </dd>
                    </div>
                ))}
            </dl>
        </TotalSummaryCard>
    );
}
