import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState, type ComponentProps, type ReactNode } from 'react';

import { ChoiceSelect } from '@/components/choice-select';
import { Button } from '@/components/ui/button';
import { Pagination, PaginationContent, PaginationEllipsis, PaginationItem } from '@/components/ui/pagination';
import { SelectItem } from '@/components/ui/select';
import { Table } from '@/components/ui/table';
import { useLanguage } from '@/i18n/language';

const pageSizes = [10, 25, 50];

type PaginatedTableProps<T> = Omit<ComponentProps<typeof Table>, 'children'> & {
    'aria-label': string;
    rows: readonly T[];
    filterKey?: string;
    children: (rows: T[]) => ReactNode;
};

export function PaginatedTable<T>({
    rows,
    filterKey = '',
    children,
    scrollLabel,
    ...tableProps
}: PaginatedTableProps<T>) {
    const { language, t } = useLanguage();
    const [position, setPosition] = useState({ filterKey, page: 1, size: pageSizes[0] });
    const { size } = position;
    const pageCount = Math.max(1, Math.ceil(rows.length / size));
    const page = position.filterKey === filterKey ? Math.min(position.page, pageCount) : 1;
    if (position.page !== page || position.filterKey !== filterKey) {
        setPosition({ filterKey, page, size });
    }

    const start = (page - 1) * size;
    const end = Math.min(start + size, rows.length);
    const label = tableProps['aria-label'];

    return (
        <div className="min-w-0">
            <Table {...tableProps} scrollLabel={scrollLabel ?? t('Gulir tabel {0}', label)}>
                {children(rows.slice(start, end))}
            </Table>
            {rows.length > pageSizes[0] && (
                <div className="@container/pagination min-w-0 border-t">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-3 @min-[38rem]/pagination:px-4">
                        <p
                            role="status"
                            className="me-auto basis-full text-sm text-muted-foreground tabular-nums @min-[38rem]/pagination:basis-auto"
                        >
                            {t(
                                'Baris {0}–{1} dari {2}',
                                (start + 1).toLocaleString(language),
                                end.toLocaleString(language),
                                rows.length.toLocaleString(language),
                            )}
                        </p>
                        <div className="flex items-center gap-2">
                            <span className="hidden text-sm text-muted-foreground @min-[24rem]/pagination:inline">
                                {t('Per halaman')}
                            </span>
                            <ChoiceSelect
                                aria-label={t('Baris per halaman')}
                                value={String(size)}
                                onValueChange={(value) => setPosition({ filterKey, page: 1, size: Number(value) })}
                                className="w-auto pointer-coarse:min-h-11"
                            >
                                {pageSizes.map((option) => (
                                    <SelectItem key={option} value={String(option)}>
                                        {option}
                                    </SelectItem>
                                ))}
                            </ChoiceSelect>
                        </div>
                        {pageCount > 1 && (
                            <PageNavigation
                                label={label}
                                page={page}
                                count={pageCount}
                                onPageChange={(next) => setPosition({ filterKey, page: next, size })}
                            />
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}

function PageNavigation({
    label,
    page,
    count,
    onPageChange,
}: {
    label: string;
    page: number;
    count: number;
    onPageChange: (page: number) => void;
}) {
    const { t } = useLanguage();
    const numbers =
        count <= 5
            ? Array.from({ length: count }, (_, index) => index + 1)
            : [...new Set([1, Math.max(1, page - 1), page, Math.min(count, page + 1), count])];
    const atStart = page === 1;
    const atEnd = page === count;

    return (
        <Pagination aria-label={t('Halaman untuk {0}', label)} className="ms-auto me-0 w-auto justify-end">
            <PaginationContent>
                <PaginationItem>
                    <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        aria-label={t('Halaman sebelumnya')}
                        aria-disabled={atStart}
                        onClick={() => !atStart && onPageChange(page - 1)}
                        className="aria-disabled:opacity-50 pointer-coarse:size-11"
                    >
                        <ChevronLeft aria-hidden="true" />
                    </Button>
                </PaginationItem>
                <PaginationItem className="px-2 text-sm font-medium tabular-nums @min-[38rem]/pagination:hidden">
                    <span className="sr-only">{t('Halaman {0} dari {1}', page, count)}</span>
                    <span aria-hidden="true">
                        {page} / {count}
                    </span>
                </PaginationItem>
                {numbers.flatMap((number, index) => {
                    const button = (
                        <PaginationItem key={number} className="hidden @min-[38rem]/pagination:block">
                            <Button
                                type="button"
                                variant={number === page ? 'secondary' : 'ghost'}
                                size="icon"
                                aria-current={number === page ? 'page' : undefined}
                                aria-label={t('Halaman {0}', number)}
                                onClick={() => onPageChange(number)}
                                className="pointer-coarse:size-11"
                            >
                                {number}
                            </Button>
                        </PaginationItem>
                    );
                    return index > 0 && number - numbers[index - 1] > 1
                        ? [
                              <PaginationItem key={`gap-${number}`} className="hidden @min-[38rem]/pagination:block">
                                  <PaginationEllipsis />
                              </PaginationItem>,
                              button,
                          ]
                        : [button];
                })}
                <PaginationItem>
                    <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        aria-label={t('Halaman berikutnya')}
                        aria-disabled={atEnd}
                        onClick={() => !atEnd && onPageChange(page + 1)}
                        className="aria-disabled:opacity-50 pointer-coarse:size-11"
                    >
                        <ChevronRight aria-hidden="true" />
                    </Button>
                </PaginationItem>
            </PaginationContent>
        </Pagination>
    );
}
