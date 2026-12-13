import { useLanguage } from '@/i18n/language';
import { Head, Link, usePage } from '@inertiajs/react';
import {
    ArrowLeft,
    BellRing,
    ChartNoAxesCombined,
    FileText,
    FolderKanban,
    HandCoins,
    Globe2,
    LayoutDashboard,
    Settings2,
    UsersRound,
} from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';

import { BrandMark } from '@/components/brand-mark';
import {
    Breadcrumb,
    BreadcrumbItem,
    BreadcrumbLink,
    BreadcrumbList,
    BreadcrumbPage,
    BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import {
    Sidebar,
    SidebarContent,
    SidebarFooter,
    SidebarGroup,
    SidebarGroupLabel,
    SidebarHeader,
    SidebarInset,
    SidebarMenu,
    SidebarMenuButton,
    SidebarMenuItem,
    SidebarProvider,
    SidebarRail,
    SidebarTrigger,
} from '@/components/ui/sidebar';
import { invoicesUrl } from '../invoices/invoice';
import { NavUser } from '../subscriptions/NavUser';
import { projectsUrl } from '@/projects/project';
import { businessUrl, clientsUrl, financeUrl, remindersUrl } from '../business/data';
import { subscriptionsUrl } from '../subscriptions/subscription';

const groups = [
    {
        label: 'Operasional',
        items: [
            { label: 'Ringkasan', url: '/', icon: LayoutDashboard },
            { label: 'Clients', url: clientsUrl, icon: UsersRound },
            { label: 'Proyek', url: projectsUrl, icon: FolderKanban },
            { label: 'Langganan', url: subscriptionsUrl, icon: Globe2 },
            { label: 'Invoices', url: invoicesUrl, icon: FileText },
        ],
    },
    {
        label: 'Keuangan',
        items: [
            { label: 'Laba rugi', url: financeUrl, icon: ChartNoAxesCombined },
            { label: 'Piutang', url: '/finance/receivables', icon: HandCoins },
            { label: 'Pengingat', url: remindersUrl, icon: BellRing },
        ],
    },
    {
        label: 'Pengaturan',
        items: [{ label: 'Profil bisnis', url: businessUrl, icon: Settings2 }],
    },
];

export function WorkspaceLayout({ title, children }: { title: string; children: ReactNode }) {
    const { t } = useLanguage();
    const page = usePage<{ profile: { invoice_role?: string | null } }>();
    const path = page.url.split('?')[0];
    const navigation = groups.map((group) =>
        group.label === 'Pengaturan' && page.props.profile?.invoice_role === 'admin'
            ? {
                  ...group,
                  items: [...group.items, { label: t('Tim invoice'), url: '/business/team', icon: UsersRound }],
              }
            : group,
    );
    const item = navigation
        .flatMap(({ items }) => items)
        .filter(({ url }) => path === url || (url !== '/' && path.startsWith(`${url}/`)))
        .sort((a, b) => b.url.length - a.url.length)[0];
    const nested = item && path !== item.url;

    return (
        <SidebarProvider className="min-w-0 bg-sidebar" style={{ '--sidebar-width': '14rem' } as CSSProperties}>
            <Head title={t('{0} · Ruang Situs', String(title))} />
            <a
                href="#workspace-content"
                className="sr-only z-50 rounded-md bg-background px-4 py-3 text-sm font-semibold ring-2 ring-ring focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
            >
                {t('Lewati ke konten utama')}
            </a>
            <Sidebar variant="inset" collapsible="icon">
                <SidebarHeader>
                    <SidebarMenu>
                        <SidebarMenuItem>
                            <SidebarMenuButton size="lg" asChild>
                                <Link href="/">
                                    <BrandMark />
                                    <span className="grid text-left leading-tight">
                                        <strong className="text-[15px] tracking-tight">Ruang Situs</strong>
                                        <span className="text-xs text-muted-foreground">
                                            {t('Kelola proyek klien')}
                                        </span>
                                    </span>
                                </Link>
                            </SidebarMenuButton>
                        </SidebarMenuItem>
                    </SidebarMenu>
                </SidebarHeader>
                <SidebarContent>
                    {navigation.map(({ label, items }) => (
                        <SidebarGroup key={label}>
                            <SidebarGroupLabel>{t(label)}</SidebarGroupLabel>
                            <SidebarMenu>
                                {items.map(({ label, url, icon: Icon }) => (
                                    <SidebarMenuItem key={url}>
                                        <SidebarMenuButton asChild isActive={item?.url === url} tooltip={t(label)}>
                                            <Link
                                                href={url}
                                                className="pointer-coarse:min-h-11"
                                                aria-current={item?.url === url ? 'page' : undefined}
                                            >
                                                <Icon aria-hidden="true" /> <span>{t(label)}</span>
                                            </Link>
                                        </SidebarMenuButton>
                                    </SidebarMenuItem>
                                ))}
                            </SidebarMenu>
                        </SidebarGroup>
                    ))}
                </SidebarContent>
                <SidebarFooter>
                    <NavUser />
                </SidebarFooter>
                <SidebarRail />
            </Sidebar>
            <SidebarInset className="min-w-0 overflow-clip bg-background md:peer-data-[variant=inset]:ring-1 md:peer-data-[variant=inset]:ring-border/70">
                <header className="flex h-14 min-w-0 shrink-0 items-center gap-3 border-b bg-card px-4 sm:px-6">
                    <SidebarTrigger aria-label={t('Buka atau tutup menu')} className="size-9 pointer-coarse:size-11" />
                    <Separator orientation="vertical" className="data-[orientation=vertical]:h-4" />
                    <Breadcrumb>
                        <BreadcrumbList>
                            {nested ? (
                                <>
                                    <BreadcrumbItem>
                                        <BreadcrumbLink asChild>
                                            <Link href={item.url}>{t(item.label)}</Link>
                                        </BreadcrumbLink>
                                    </BreadcrumbItem>
                                    <BreadcrumbSeparator />
                                    <BreadcrumbItem className="min-w-0">
                                        <BreadcrumbPage className="max-w-[45vw] truncate">{title}</BreadcrumbPage>
                                    </BreadcrumbItem>
                                </>
                            ) : (
                                <BreadcrumbItem>
                                    <BreadcrumbPage>{item ? t(item.label) : title}</BreadcrumbPage>
                                </BreadcrumbItem>
                            )}
                        </BreadcrumbList>
                    </Breadcrumb>
                </header>
                <div
                    id="workspace-content"
                    tabIndex={-1}
                    className="@container/main mx-auto w-full min-w-0 max-w-[100rem] scroll-mt-4 px-4 py-6 focus:outline-none sm:px-7 sm:py-7"
                >
                    {children}
                </div>
            </SidebarInset>
        </SidebarProvider>
    );
}

export function PageHeading({
    title,
    description,
    actions,
    badge,
}: {
    title: string;
    description: ReactNode;
    actions?: ReactNode;
    badge?: ReactNode;
}) {
    return (
        <div className="mb-6 flex flex-col items-start gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="w-full min-w-0 sm:w-auto">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                    <h1 className="text-[1.75rem] leading-tight font-semibold tracking-tight wrap-anywhere sm:text-3xl">
                        {title}
                    </h1>
                    {badge}
                </div>
                <p className="mt-1.5 max-w-2xl text-sm leading-6 wrap-anywhere text-muted-foreground">{description}</p>
            </div>
            {actions && (
                <div className="flex min-w-0 flex-wrap gap-2.5 sm:shrink-0 [&_[data-slot=button]]:pointer-coarse:min-h-11">
                    {actions}
                </div>
            )}
        </div>
    );
}

export function BackLink({ href = subscriptionsUrl }: { href?: string }) {
    const { t } = useLanguage();
    return (
        <Button asChild variant="ghost" size="sm" className="-ml-2 mb-4">
            <Link href={href}>
                <ArrowLeft /> {t('Kembali')}
            </Link>
        </Button>
    );
}
