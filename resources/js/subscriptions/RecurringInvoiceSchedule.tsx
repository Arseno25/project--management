import { useLanguage } from '@/i18n/language';
import { useForm } from '@inertiajs/react';
import { CalendarClock } from 'lucide-react';

import { FormField, invalidField } from '@/components/form-field';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { type Subscription } from './subscription';

export function RecurringInvoiceSchedule({ subscription }: { subscription: Subscription }) {
    const { date, t } = useLanguage();
    const path = `/subscriptions/${subscription.id}/invoice-schedule`;
    const form = useForm({ next_invoice_on: subscription.next_invoice_on ?? '' });
    return (
        <Card>
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    <CalendarClock className="size-4" /> {t('Draf invoice berulang')}
                </CardTitle>
                <CardDescription>
                    {subscription.next_invoice_on
                        ? t('Draf berikutnya {0}.', String(date(subscription.next_invoice_on)))
                        : t('Draf dibuat sesuai durasi langganan setelah jadwal diaktifkan.')}
                </CardDescription>
            </CardHeader>
            <CardContent>
                {subscription.client_id ? (
                    <form
                        className="flex flex-wrap items-end gap-3"
                        onSubmit={(event) => {
                            event.preventDefault();
                            form.patch(path, { preserveScroll: true });
                        }}
                    >
                        <FormField
                            name="next_invoice_on"
                            label={t('Tanggal draf berikutnya')}
                            error={form.errors.next_invoice_on}
                        >
                            <Input
                                id="next_invoice_on"
                                type="date"
                                value={form.data.next_invoice_on}
                                onChange={(event) => form.setData('next_invoice_on', event.target.value)}
                                {...invalidField('next_invoice_on', form.errors.next_invoice_on)}
                            />
                        </FormField>
                        <Button
                            type="submit"
                            disabled={
                                form.processing || form.data.next_invoice_on === (subscription.next_invoice_on ?? '')
                            }
                        >
                            {form.data.next_invoice_on ? t('Simpan jadwal') : t('Jeda jadwal')}
                        </Button>
                        {subscription.next_invoice_on && form.data.next_invoice_on && (
                            <Button
                                type="button"
                                variant="outline"
                                disabled={form.processing}
                                onClick={() => form.setData('next_invoice_on', '')}
                            >
                                {t('Kosongkan tanggal')}
                            </Button>
                        )}
                    </form>
                ) : (
                    <p className="text-sm text-muted-foreground">
                        {t('Tautkan klien di pengaturan langganan untuk menjadwalkan draf.')}
                    </p>
                )}
            </CardContent>
        </Card>
    );
}
