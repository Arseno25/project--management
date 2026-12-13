import { expect, test } from '@playwright/test';

import { signIn } from './workspace';

test('defaults to English and remembers Indonesian across navigation and reload', async ({ page }) => {
    await page.goto('/projects');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
    await page.getByRole('button', { name: 'Change language' }).click();
    await expect(page.getByRole('menuitemradio', { name: 'English' })).toHaveAttribute('aria-checked', 'true');
    await page.getByRole('menuitemradio', { name: 'Bahasa Indonesia' }).click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'id');
    await expect(page.getByRole('heading', { name: 'Selamat datang kembali' })).toBeVisible();

    await signIn(page, '/projects');
    await expect(page.getByRole('heading', { name: 'Proyek', exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Proyek', exact: true })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'id');

    await page.getByRole('button', { name: /Menu profil/ }).click();
    await page.getByRole('menuitem', { name: 'Bahasa' }).press('ArrowRight');
    await page.getByRole('menuitemradio', { name: 'English' }).click();
    await expect(page.getByRole('heading', { name: 'Projects', exact: true })).toBeVisible();
    await page.getByRole('link', { name: 'Create project', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Create project', exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Create project', exact: true })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});
