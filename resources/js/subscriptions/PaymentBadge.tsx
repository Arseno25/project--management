import { useLanguage } from '@/i18n/language';
import { AlertCircle, Check, Clock3, Minus } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { paymentLabels } from './subscription';
import type { Subscription } from './subscription';

const appearances = {
    paid: { icon: Check, className: 'bg-success-muted text-success' },
    due: { icon: Clock3, className: 'bg-warning-muted text-warning' },
    overdue: { icon: AlertCircle, className: 'bg-destructive-muted text-destructive' },
    unpaid: { icon: Minus, className: 'bg-muted text-muted-foreground' },
};

export function PaymentBadge({ status }: { status: Subscription['payment']['status'] }) {
    const { t } = useLanguage();
    const { icon: Icon, className } = appearances[status];

    return (
        <Badge variant="secondary" className={className}>
            <Icon aria-hidden="true" />
            {t(paymentLabels[status])}
        </Badge>
    );
}
