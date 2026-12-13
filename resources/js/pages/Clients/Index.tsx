import { useLanguage } from '@/i18n/language';
import { Link } from '@inertiajs/react';
import { UsersRound, Eye, Pencil, Plus } from 'lucide-react';
import { useState } from 'react';

import { SearchField } from '@/components/search-field';
import { ChoiceSelect } from '@/components/choice-select';
import { StatCard, StatGrid } from '@/components/stat-card';
import { TableAction } from '@/components/table-action';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { SelectItem } from '@/components/ui/select';
import { PaginatedTable } from '@/components/paginated-table';
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { PageHeading, WorkspaceLayout } from '@/components/workspace-layout';
import { clientPaymentStatus, clientsUrl } from '../../business/data';
import type { Client, ClientBilling } from '../../business/data';
import { InvoiceStatusBadge } from '../../invoices/InvoiceActivity';
import { paymentLabels } from '../../invoices/invoice';
import { formatRupiah } from '../../subscriptions/subscription';

export default function Index({
    clients,
    billing,
}: {
    clients: Client[];
    billing: Record<number, ClientBilling | undefined>;
}) {
    const { t } = useLanguage();
    const [query, setQuery] = useState('');
    const [status, setStatus] = useState('all');
    const search = query.trim().toLowerCase();
    const filtered = clients.filter(
        (client) =>
            (status === 'all' || clientPaymentStatus(billing[client.id]) === status) &&
            [client.name, client.company, client.email, client.whatsapp].some((value) =>
                value?.toLowerCase().includes(search),
            ),
    );

    return (
        <WorkspaceLayout title={t('Clients')}>
            <PageHeading
                title={t('Clients')}
                description={t('Pantau kontak, uang muka, dan sisa tagihan setiap klien.')}
                actions={
                    <Button asChild>
                        <Link href={`${clientsUrl}/create`}>
                            <Plus /> {t('Tambah klien')}
                        </Link>
                    </Button>
                }
            />
            <StatGrid className="mb-5">
                <StatCard title={t('Klien terdaftar')} value={String(clients.length)} icon={UsersRound} />
                <StatCard
                    title={t('Klien mengizinkan pengingat')}
                    value={String(clients.filter((client) => client.reminders_enabled).length)}
                    icon={UsersRound}
                />
            </StatGrid>
            <div className="mb-3 flex flex-wrap gap-2">
                <SearchField
                    aria-label={t('Cari klien')}
                    placeholder={t('Cari nama, bisnis, atau kontak')}
                    className="w-full sm:max-w-sm"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                />
                <ChoiceSelect aria-label={t('Status pembayaran klien')} value={status} onValueChange={setStatus}>
                    <SelectItem value="all">{t('Semua status')}</SelectItem>
                    {[...paymentLabels, 'Belum ada tagihan'].map((label) => (
                        <SelectItem key={label} value={label}>
                            {t(label)}
                        </SelectItem>
                    ))}
                </ChoiceSelect>
            </div>
            <Card className="min-w-0 overflow-hidden py-0">
                <CardContent className="px-0">
                    {filtered.length ? (
                        <PaginatedTable
                            rows={filtered}
                            filterKey={JSON.stringify([search, status])}
                            scrollLabel={t('Gulir tabel klien')}
                            aria-label={t('Daftar klien')}
                        >
                            {(pageRows) => (
                                <>
                                    <TableHeader className="bg-muted/70">
                                        <TableRow>
                                            <TableHead className="pl-4">{t('Klien')}</TableHead>
                                            <TableHead>{t('Kontak')}</TableHead>
                                            <TableHead>{t('Pembayaran')}</TableHead>
                                            <TableHead>{t('Pengingat')}</TableHead>
                                            <TableHead className="pr-4 text-right">{t('Aksi')}</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {pageRows.map((client) => {
                                            const href = `${clientsUrl}/${client.id}`;
                                            return (
                                                <TableRow key={client.id}>
                                                    <TableCell className="min-w-36 max-w-64 py-3 pl-4 whitespace-normal">
                                                        <Link
                                                            className="font-semibold wrap-anywhere hover:text-primary hover:underline"
                                                            href={href}
                                                        >
                                                            {client.name}
                                                        </Link>
                                                        {client.company && (
                                                            <p className="text-xs wrap-anywhere text-muted-foreground">
                                                                {client.company}
                                                            </p>
                                                        )}
                                                    </TableCell>
                                                    <TableCell className="min-w-40 max-w-56 whitespace-normal">
                                                        <p className="wrap-anywhere">{client.email ?? '—'}</p>
                                                        {client.whatsapp && (
                                                            <p className="text-xs text-muted-foreground">
                                                                {client.whatsapp}
                                                            </p>
                                                        )}
                                                    </TableCell>
                                                    <TableCell>
                                                        <InvoiceStatusBadge
                                                            label={clientPaymentStatus(billing[client.id])}
                                                        />
                                                        {Boolean(billing[client.id]?.remaining) && (
                                                            <p className="mt-1 text-xs tabular-nums text-muted-foreground">
                                                                {formatRupiah(billing[client.id]?.remaining ?? 0)}{' '}
                                                                tersisa
                                                            </p>
                                                        )}
                                                    </TableCell>
                                                    <TableCell>
                                                        <Badge
                                                            variant="secondary"
                                                            className={
                                                                client.reminders_enabled
                                                                    ? 'bg-success-muted text-success'
                                                                    : ''
                                                            }
                                                        >
                                                            {client.reminders_enabled ? t('Diizinkan') : t('Nonaktif')}
                                                        </Badge>
                                                    </TableCell>
                                                    <TableCell className="pr-4 text-right">
                                                        <div className="inline-flex gap-1">
                                                            <TableAction
                                                                icon={Eye}
                                                                label={t('Buka {0}', String(client.name))}
                                                                href={href}
                                                            />
                                                            <TableAction
                                                                icon={Pencil}
                                                                label={`Edit ${client.name}`}
                                                                href={`${href}/edit`}
                                                            />
                                                        </div>
                                                    </TableCell>
                                                </TableRow>
                                            );
                                        })}
                                    </TableBody>
                                </>
                            )}
                        </PaginatedTable>
                    ) : (
                        <div className="grid justify-items-center gap-2 px-4 py-10 text-center">
                            <UsersRound aria-hidden="true" className="size-6 text-muted-foreground" />
                            <p className="font-semibold">
                                {clients.length ? t('Klien tidak ditemukan') : t('Belum ada klien')}
                            </p>
                            <p className="text-sm text-muted-foreground">
                                {clients.length
                                    ? t('Coba kata kunci lain.')
                                    : t('Tambahkan klien untuk menghubungkan kontak ke langganan.')}
                            </p>
                        </div>
                    )}
                </CardContent>
            </Card>
        </WorkspaceLayout>
    );
}
