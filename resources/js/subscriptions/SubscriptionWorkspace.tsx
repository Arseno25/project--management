import { Link } from '@inertiajs/react';
import { Plus } from 'lucide-react';
import type { ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { PageHeading, WorkspaceLayout } from '@/components/workspace-layout';
import { useLanguage } from '@/i18n/language';
import { ProjectDataTable } from './ProjectDataTable';
import { subscriptionsUrl, type Subscription } from './subscription';

export type SubscriptionListing = { subscriptions: Subscription[]; total: number };

export function SubscriptionWorkspace({
    subscriptions,
    overview = false,
    children,
}: {
    subscriptions: Subscription[];
    overview?: boolean;
    children: ReactNode;
}) {
    const { t } = useLanguage();
    const title = overview ? t('Ringkasan proyek') : t('Langganan website');

    return (
        <WorkspaceLayout title={title}>
            <PageHeading
                title={title}
                description={
                    overview
                        ? t('Pantau biaya, langganan, dan pembayaran proyek klien.')
                        : t('Kelola domain, hosting, dan jadwal pembayaran website klien.')
                }
                actions={
                    <Button asChild>
                        <Link href={`${subscriptionsUrl}/create`}>
                            <Plus aria-hidden="true" /> {t('Tambah langganan')}
                        </Link>
                    </Button>
                }
            />
            {children}
            <ProjectDataTable key={title} subscriptions={subscriptions} overview={overview} />
        </WorkspaceLayout>
    );
}
