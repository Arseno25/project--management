import { randomUUID } from 'node:crypto';
import { expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

function credential(name: 'INVOICE_TEST_EMAIL' | 'INVOICE_TEST_PASSWORD') {
    const value = process.env[name];
    if (!value) throw new Error(`Set ${name} to run browser tests.`);
    return value;
}

export async function useIndonesian(page: Page) {
    await page
        .context()
        .addCookies([{ name: 'ruang_situs_language', value: 'id', url: process.env.INVOICE_TEST_URL! }]);
}

export async function signIn(page: Page, destination = '/', language: 'en' | 'id' = 'id') {
    await page.getByLabel('Email', { exact: true }).fill(credential('INVOICE_TEST_EMAIL'));
    await page
        .getByLabel(language === 'id' ? 'Kata sandi' : 'Password', { exact: true })
        .fill(credential('INVOICE_TEST_PASSWORD'));
    await page.getByRole('button', { name: language === 'id' ? 'Masuk' : 'Sign in', exact: true }).click();
    await expect(page).toHaveURL((url) => url.pathname === destination);
}

export async function createSubscription(page: Page) {
    const projectName = `Website E2E ${randomUUID().slice(0, 8)}`;
    await page.goto('/subscriptions');
    await page.getByRole('link', { name: 'Tambah langganan', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Tambah langganan' })).toBeVisible();
    const fields = {
        'Nama proyek': projectName,
        'Nama klien': 'Studio Rimba',
        Domain: 'studiorimba.id',
        Hosting: 'Cloud Hosting',
        'Biaya domain': '150000',
        'Biaya hosting': '500000',
        'Biaya jasa': '350000',
    };
    for (const [label, value] of Object.entries(fields)) {
        await page.getByLabel(label, { exact: true }).fill(value);
    }
    await choose(page, page.getByRole('combobox', { name: 'Durasi langganan', exact: true }), '1 bulan');
    await page.getByRole('button', { name: 'Tanggal website mulai live', exact: true }).click();
    const calendar = page.getByRole('dialog', { name: 'Kalender mulai live' });
    await calendar.locator('[data-today] button').click();
    await expect(page.getByRole('region', { name: 'Total proyek' })).toContainText(/Rp\s*1\.000\.000/);
    await page.getByRole('button', { name: 'Simpan langganan', exact: true }).click();
    await expect(page.getByRole('heading', { name: projectName, exact: true })).toBeVisible();
    return { projectName, path: new URL(page.url()).pathname };
}

export async function choose(page: Page, control: Locator, option: string) {
    await control.click();
    await page.getByRole('option', { name: option, exact: true }).click();
}
