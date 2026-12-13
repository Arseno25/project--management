import { useLanguage } from '@/i18n/language';
import { Link, usePage } from '@inertiajs/react';
import { EllipsisVertical, KeyRound, LogOut, Languages, Monitor, Moon, Palette, Sun, UserRound } from 'lucide-react';

import { LanguageOptions } from '@/i18n/LanguagePicker';
import { useTheme } from '@/components/theme-provider';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuRadioGroup,
    DropdownMenuRadioItem,
    DropdownMenuSeparator,
    DropdownMenuSub,
    DropdownMenuSubContent,
    DropdownMenuSubTrigger,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar } from '@/components/ui/sidebar';

type Account = { name: string; email: string };

const themes = [
    { value: 'light', label: 'Terang', icon: Sun },
    { value: 'dark', label: 'Gelap', icon: Moon },
    { value: 'system', label: 'Ikuti sistem', icon: Monitor },
] as const;

export function NavUser() {
    const { t } = useLanguage();
    const { profile } = usePage<{ profile: Account }>().props;
    const { isMobile } = useSidebar();
    const { theme, setTheme } = useTheme();
    const menuLabel = t('Menu profil {0}', String(profile.name));

    return (
        <SidebarMenu>
            <SidebarMenuItem>
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <SidebarMenuButton
                            size="lg"
                            tooltip={menuLabel}
                            className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
                        >
                            <span className="sr-only">{t('Menu profil')}</span>
                            <AccountSummary account={profile} />
                            <EllipsisVertical aria-hidden="true" className="ml-auto size-4" />
                        </SidebarMenuButton>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent
                        className="w-(--radix-dropdown-menu-trigger-width) min-w-56 rounded-lg"
                        side={isMobile ? 'top' : 'right'}
                        align="end"
                    >
                        <DropdownMenuLabel className="flex items-center gap-2 py-2 font-normal">
                            <AccountSummary account={profile} />
                        </DropdownMenuLabel>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem asChild>
                            <Link href="/account/password">
                                <KeyRound aria-hidden="true" /> {t('Ubah kata sandi')}
                            </Link>
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuSub>
                            <DropdownMenuSubTrigger>
                                <Palette aria-hidden="true" /> {t('Tema')}
                            </DropdownMenuSubTrigger>
                            <DropdownMenuSubContent>
                                <DropdownMenuRadioGroup
                                    aria-label={t('Tema')}
                                    value={theme}
                                    onValueChange={(value) => {
                                        const selected = themes.find((option) => option.value === value);
                                        if (selected) setTheme(selected.value);
                                    }}
                                >
                                    {themes.map(({ value, label, icon: Icon }) => (
                                        <DropdownMenuRadioItem key={value} value={value}>
                                            <Icon aria-hidden="true" /> {t(label)}
                                        </DropdownMenuRadioItem>
                                    ))}
                                </DropdownMenuRadioGroup>
                            </DropdownMenuSubContent>
                        </DropdownMenuSub>
                        <DropdownMenuSub>
                            <DropdownMenuSubTrigger>
                                <Languages aria-hidden="true" /> {t('Bahasa')}
                            </DropdownMenuSubTrigger>
                            <DropdownMenuSubContent>
                                <LanguageOptions />
                            </DropdownMenuSubContent>
                        </DropdownMenuSub>
                        <DropdownMenuItem asChild>
                            <Link href="/logout" method="delete" as="button" className="w-full">
                                <LogOut /> {t('Keluar')}
                            </Link>
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            </SidebarMenuItem>
        </SidebarMenu>
    );
}

function AccountSummary({ account }: { account: Account }) {
    const initials = account.name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => Array.from(part)[0])
        .join('');

    return (
        <>
            <Avatar aria-hidden="true" className="rounded-lg">
                <AvatarFallback className="rounded-lg bg-secondary font-semibold uppercase text-secondary-foreground">
                    {initials || <UserRound className="size-4" />}
                </AvatarFallback>
            </Avatar>
            <div className="grid min-w-0 flex-1 text-left text-sm leading-tight">
                <span className="truncate font-medium">{account.name}</span>
                <span className="truncate text-xs text-muted-foreground">{account.email}</span>
            </div>
        </>
    );
}
