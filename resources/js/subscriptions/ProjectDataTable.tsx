import { useLanguage } from '@/i18n/language';
import { Link } from '@inertiajs/react';
import {
    ArrowDown,
    ArrowDownUp,
    ArrowUp,
    Columns3,
    Eye,
    FilePlus,
    Globe2,
    MoreHorizontal,
    Pencil,
    SlidersHorizontal,
} from 'lucide-react';
import { useState } from 'react';

import { SearchField } from '@/components/search-field';
import { TableAction } from '@/components/table-action';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
    DropdownMenu,
    DropdownMenuCheckboxItem,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ChoiceSelect } from '@/components/choice-select';
import { SelectItem } from '@/components/ui/select';
import { PaginatedTable } from '@/components/paginated-table';
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { DeleteSubscription } from './DeleteSubscription';
import { PaymentBadge } from './PaymentBadge';
import { costFields, formatRupiah, isPaymentDue, subscriptionsUrl } from './subscription';
import type { Subscription } from './subscription';

const filters = [
    { value: 'all', label: 'Semua', matches: () => true },
    { value: 'paid', label: 'Lunas', matches: (project: Subscription) => project.payment.status === 'paid' },
    { value: 'due', label: 'Jatuh tempo', matches: isPaymentDue },
    { value: 'unpaid', label: 'Belum lunas', matches: (project: Subscription) => project.payment.status === 'unpaid' },
] as const;

type SortField = 'project_name' | 'total';

export function ProjectDataTable({ subscriptions, overview }: { subscriptions: Subscription[]; overview: boolean }) {
    const { date, period, t } = useLanguage();
    const [query, setQuery] = useState('');
    const [status, setStatus] = useState('all');
    const [duration, setDuration] = useState('');
    const [sort, setSort] = useState<{ field: SortField; direction: 'ascending' | 'descending' }>();
    const [columns, setColumns] = useState({ domain_price: false, hosting_price: false, service_price: false });
    const durations = [...new Set(subscriptions.map((project) => project.period_months))].sort((a, b) => a - b);
    const filter = filters.find(({ value }) => value === status) ?? filters[0];
    const search = query.toLowerCase().trim();
    const displayed = subscriptions.filter(
        (project) =>
            filter.matches(project) &&
            (!duration || String(project.period_months) === duration) &&
            [project.project_name, project.client_name, project.domain, project.hosting].some((value) =>
                value.toLowerCase().includes(search),
            ),
    );
    const visibleCosts = costFields.filter(({ name }) => columns[name]);

    if (sort) {
        displayed.sort((a, b) => {
            const comparison =
                sort.field === 'total' ? a.total - b.total : a.project_name.localeCompare(b.project_name, 'id');
            return sort.direction === 'ascending' ? comparison : -comparison;
        });
    }

    function sortBy(field: SortField) {
        setSort({
            field,
            direction: sort?.field === field && sort.direction === 'ascending' ? 'descending' : 'ascending',
        });
    }

    function sortIcon(field: SortField) {
        if (sort?.field !== field) return <ArrowDownUp aria-hidden="true" />;
        return sort.direction === 'ascending' ? <ArrowUp aria-hidden="true" /> : <ArrowDown aria-hidden="true" />;
    }

    return (
        <Card className="min-w-0 gap-0 overflow-hidden pb-0">
            <CardHeader
                className={
                    overview
                        ? 'gap-3 pb-4 @min-[38rem]/main:flex @min-[38rem]/main:items-center @min-[38rem]/main:justify-between'
                        : 'gap-3 pb-4'
                }
            >
                {overview && (
                    <div>
                        <CardTitle>{t('Daftar proyek')}</CardTitle>
                        <p className="mt-1 text-xs text-muted-foreground">
                            {subscriptions.length} {t('proyek terdaftar')}
                        </p>
                    </div>
                )}
                {!overview && (
                    <div
                        role="group"
                        aria-label={t('Status langganan')}
                        className="flex w-fit max-w-full flex-wrap gap-1 rounded-lg bg-muted p-1"
                    >
                        {filters.slice(0, 3).map(({ value, label, matches }) => (
                            <Button
                                key={value}
                                type="button"
                                size="sm"
                                variant="ghost"
                                aria-pressed={status === value}
                                onClick={() => setStatus(value)}
                                className="h-8 px-2 text-xs aria-pressed:bg-card aria-pressed:text-foreground sm:px-3 sm:text-sm"
                            >
                                {t(label)}
                                <span className="text-xs text-muted-foreground tabular-nums">
                                    {subscriptions.filter(matches).length}
                                </span>
                            </Button>
                        ))}
                    </div>
                )}
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <SearchField
                        aria-label={t('Cari proyek')}
                        placeholder={t('Cari proyek atau domain')}
                        value={query}
                        onChange={(event) => setQuery(event.target.value)}
                        className={overview ? 'w-full @min-[38rem]/main:w-60' : 'w-full sm:max-w-72'}
                    />
                    {overview ? (
                        <ChoiceSelect
                            aria-label={t('Status pembayaran')}
                            value={status}
                            onValueChange={(value) => setStatus(value)}
                        >
                            {filters.map(({ value, label }) => (
                                <SelectItem key={value} value={value}>
                                    {value === 'all' ? t('Semua status') : label}
                                </SelectItem>
                            ))}
                        </ChoiceSelect>
                    ) : (
                        <>
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button variant="outline">
                                        <SlidersHorizontal /> Filter{duration || status === 'unpaid' ? ' aktif' : ''}
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="start">
                                    <DropdownMenuCheckboxItem
                                        checked={status === 'unpaid'}
                                        onCheckedChange={(checked) => setStatus(checked ? 'unpaid' : 'all')}
                                    >
                                        {t('Belum lunas')}
                                    </DropdownMenuCheckboxItem>
                                    <DropdownMenuCheckboxItem
                                        checked={!duration}
                                        onCheckedChange={() => setDuration('')}
                                    >
                                        {t('Semua durasi')}
                                    </DropdownMenuCheckboxItem>
                                    {durations.map((months) => (
                                        <DropdownMenuCheckboxItem
                                            key={months}
                                            checked={duration === String(months)}
                                            onCheckedChange={(checked) => setDuration(checked ? String(months) : '')}
                                        >
                                            {period(months)}
                                        </DropdownMenuCheckboxItem>
                                    ))}
                                </DropdownMenuContent>
                            </DropdownMenu>
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button variant="outline">
                                        <Columns3 /> {t('Kolom')}
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                    {costFields.map(({ name, label }) => (
                                        <DropdownMenuCheckboxItem
                                            key={name}
                                            checked={columns[name]}
                                            onCheckedChange={(checked) =>
                                                setColumns((current) => ({ ...current, [name]: checked }))
                                            }
                                        >
                                            {t(label)}
                                        </DropdownMenuCheckboxItem>
                                    ))}
                                </DropdownMenuContent>
                            </DropdownMenu>
                        </>
                    )}
                    {!overview && (
                        <p role="status" className="ml-auto hidden text-xs text-muted-foreground lg:block">
                            {displayed.length} dari {subscriptions.length} proyek
                        </p>
                    )}
                </div>
            </CardHeader>
            <CardContent className="min-w-0 border-t px-0">
                {displayed.length ? (
                    <PaginatedTable
                        rows={displayed}
                        filterKey={JSON.stringify([search, status, duration, sort])}
                        aria-label={t('Daftar proyek')}
                    >
                        {(pageRows) => (
                            <>
                                <TableHeader className="bg-muted/75">
                                    <TableRow>
                                        <TableHead
                                            className="min-w-36 pl-4"
                                            aria-sort={sort?.field === 'project_name' ? sort.direction : 'none'}
                                        >
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="sm"
                                                className="-ml-2"
                                                onClick={() => sortBy('project_name')}
                                            >
                                                {t('Proyek')} {sortIcon('project_name')}
                                            </Button>
                                        </TableHead>
                                        <TableHead>Domain / Hosting</TableHead>
                                        {!overview && <TableHead>{t('Durasi')}</TableHead>}
                                        <TableHead>{overview ? t('Pembayaran') : t('Periode / Pembayaran')}</TableHead>
                                        {visibleCosts.map(({ name, label }) => (
                                            <TableHead key={name} className="text-right">
                                                {t(label)}
                                            </TableHead>
                                        ))}
                                        <TableHead
                                            className="text-right"
                                            aria-sort={sort?.field === 'total' ? sort.direction : 'none'}
                                        >
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="sm"
                                                className="-mr-2"
                                                onClick={() => sortBy('total')}
                                            >
                                                Total {sortIcon('total')}
                                            </Button>
                                        </TableHead>
                                        <TableHead className="pr-4 text-right">{t('Aksi')}</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {pageRows.map((project) => (
                                        <TableRow key={project.id}>
                                            <TableCell className="max-w-64 py-3 pl-4 whitespace-normal">
                                                <Link
                                                    href={`${subscriptionsUrl}/${project.id}`}
                                                    className="font-semibold wrap-anywhere hover:text-primary hover:underline"
                                                >
                                                    {project.project_name}
                                                </Link>
                                                <p className="mt-0.5 text-xs wrap-anywhere text-muted-foreground">
                                                    {project.client_name}
                                                </p>
                                            </TableCell>
                                            <TableCell className="max-w-52 whitespace-normal">
                                                <Badge
                                                    variant="outline"
                                                    className="h-auto max-w-full border-transparent bg-primary-subtle wrap-anywhere whitespace-normal text-primary"
                                                >
                                                    {project.domain}
                                                </Badge>
                                                <p className="mt-1 text-xs wrap-anywhere text-muted-foreground">
                                                    {project.hosting}
                                                </p>
                                            </TableCell>
                                            {!overview && (
                                                <TableCell>
                                                    <Badge variant="outline">{period(project.period_months)}</Badge>
                                                </TableCell>
                                            )}
                                            <TableCell>
                                                <PaymentBadge status={project.payment.status} />
                                                <p className="mt-1 text-xs text-muted-foreground">
                                                    {project.live_on && project.payment.renewal_on
                                                        ? `${date(project.live_on)} – ${date(project.payment.renewal_on)}`
                                                        : t('Jadwal belum diatur')}
                                                </p>
                                                {project.payment.next_payment_on &&
                                                    project.payment.next_payment_on !== project.payment.renewal_on && (
                                                        <p className="mt-0.5 text-xs text-muted-foreground">
                                                            {t('Jatuh tempo')} {date(project.payment.next_payment_on)}
                                                        </p>
                                                    )}
                                            </TableCell>
                                            {visibleCosts.map(({ name }) => (
                                                <TableCell key={name} className="text-right tabular-nums">
                                                    {formatRupiah(project[name])}
                                                </TableCell>
                                            ))}
                                            <TableCell className="text-right font-semibold tabular-nums">
                                                {formatRupiah(project.total)}
                                            </TableCell>
                                            <TableCell className="pr-4 text-right">
                                                <ProjectActions project={project} overview={overview} />
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </>
                        )}
                    </PaginatedTable>
                ) : (
                    <div className="grid justify-items-center gap-2 px-5 py-9 text-center">
                        <span className="grid size-10 place-items-center rounded-lg bg-muted">
                            <Globe2 aria-hidden="true" className="size-5 text-muted-foreground" />
                        </span>
                        <h3 className="font-semibold">
                            {subscriptions.length ? t('Proyek tidak ditemukan') : t('Belum ada langganan')}
                        </h3>
                        <p className="text-sm text-muted-foreground">
                            {subscriptions.length
                                ? t('Coba kata kunci atau filter lain.')
                                : t('Tambahkan proyek untuk mulai mencatat biaya.')}
                        </p>
                        {subscriptions.length > 0 && (
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                    setQuery('');
                                    setStatus('all');
                                    setDuration('');
                                }}
                            >
                                {t('Reset pencarian dan filter')}
                            </Button>
                        )}
                    </div>
                )}
            </CardContent>
        </Card>
    );
}

function ProjectActions({ project, overview }: { project: Subscription; overview: boolean }) {
    const { t } = useLanguage();
    const url = `${subscriptionsUrl}/${project.id}`;
    const actions = [
        { icon: Eye, href: url, label: t('Buka {0}', String(project.project_name)), menuLabel: 'Lihat detail' },
        { icon: Pencil, href: `${url}/edit`, label: `Edit ${project.project_name}`, menuLabel: 'Edit langganan' },
        {
            icon: FilePlus,
            href: `${url}/invoices/create`,
            label: t('Buat invoice untuk {0}', String(project.project_name)),
            menuLabel: 'Buat invoice',
        },
    ];

    return overview ? (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="pointer-coarse:size-11"
                    aria-label={t('Aksi {0}', String(project.project_name))}
                >
                    <MoreHorizontal aria-hidden="true" />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
                {actions.map(({ icon: Icon, href, menuLabel }) => (
                    <DropdownMenuItem key={href} asChild>
                        <Link href={href}>
                            <Icon aria-hidden="true" />
                            {menuLabel}
                        </Link>
                    </DropdownMenuItem>
                ))}
            </DropdownMenuContent>
        </DropdownMenu>
    ) : (
        <div className="inline-flex gap-1">
            {actions.map(({ icon, href, label }) => (
                <TableAction key={href} icon={icon} href={href} label={t(label)} />
            ))}
            <DeleteSubscription id={project.id} name={project.project_name} iconOnly />
        </div>
    );
}
