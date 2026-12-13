import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { choose, createSubscription, signIn, useIndonesian } from './workspace';

function notification(page: Page, type: 'success' | 'error' | 'warning', title: string | RegExp) {
    return page.locator(`[data-sonner-toast][data-type="${type}"][data-removed="false"]`).filter({ hasText: title });
}

test.beforeEach(async ({ page }) => {
    await useIndonesian(page);
    await page.route('https://fonts.bunny.net/**', (route) => route.abort());
});

test('guests sign in before entering the dashboard and can sign out through their profile', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole('heading', { name: 'Selamat datang kembali' })).toBeVisible();
    await page.getByLabel('Email', { exact: true }).fill('invalid-e2e@example.test');
    await page.getByLabel('Kata sandi', { exact: true }).fill('kredensial-tidak-valid');
    const showPassword = page.getByRole('button', { name: 'Tampilkan kata sandi' });
    await showPassword.click();
    await expect(page.getByLabel('Kata sandi', { exact: true })).toHaveAttribute('type', 'text');
    await showPassword.click();
    await expect(page.getByLabel('Kata sandi', { exact: true })).toHaveAttribute('type', 'password');
    await page.getByRole('button', { name: 'Masuk', exact: true }).click();
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(page.getByLabel('Kata sandi', { exact: true })).toHaveValue('');
    await signIn(page);
    await expect(page.getByRole('heading', { name: 'Ringkasan proyek' })).toBeVisible();
    await expect(page.getByRole('application', { name: 'Komposisi biaya proyek' })).toBeVisible();
    const statCards = page.locator('[data-stat-card]');
    await expect(statCards).toHaveCount(4);
    const statSurfaces = await statCards.evaluateAll((cards) =>
        cards.map((card) => ({
            color: getComputedStyle(card).backgroundColor,
            labelWeight: getComputedStyle(card.querySelector('dt')!).fontWeight,
        })),
    );
    expect(new Set(statSurfaces.map(({ color }) => color)).size).toBe(1);
    expect(statSurfaces.every(({ labelWeight }) => Number(labelWeight) >= 600)).toBe(true);
    const skip = page.getByRole('link', { name: 'Lewati ke konten utama' });
    await skip.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#workspace-content')).toBeFocused();
    const sidebar = page.locator('[data-slot="sidebar"][data-state]');
    const toggleSidebar = page.getByRole('button', { name: 'Buka atau tutup menu' });
    await toggleSidebar.click();
    await expect(sidebar).toHaveAttribute('data-state', 'collapsed');
    await toggleSidebar.click();
    await expect(sidebar).toHaveAttribute('data-state', 'expanded');

    await page.goto('/login');
    await expect(page).toHaveURL((url) => url.pathname === '/');
    await page.getByRole('button', { name: /Menu profil/ }).click();
    await page.getByRole('menuitem', { name: 'Tema', exact: true }).press('ArrowRight');
    await page.getByRole('menuitemradio', { name: 'Gelap' }).click();
    await expect(page.locator('html')).toHaveClass(/\bdark\b/);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: /Menu profil/ }).click();
    await page.getByRole('menuitem', { name: 'Ubah kata sandi', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Ubah kata sandi', exact: true })).toBeVisible();
    const originalPassword = process.env.INVOICE_TEST_PASSWORD;
    if (!originalPassword) throw new Error('Set INVOICE_TEST_PASSWORD to run browser tests.');
    const temporaryPassword = 'RuangSitus-E2E-Change-42';
    for (const [current, next] of [
        [originalPassword, temporaryPassword],
        [temporaryPassword, originalPassword],
    ]) {
        await page.getByLabel('Kata sandi saat ini', { exact: true }).fill(current);
        await page.getByLabel('Kata sandi baru', { exact: true }).fill(next);
        await page.getByLabel('Konfirmasi kata sandi baru', { exact: true }).fill(next);
        await page.getByRole('button', { name: 'Simpan kata sandi', exact: true }).click();
        await expect(notification(page, 'success', 'Kata sandi berhasil diperbarui.').last()).toBeVisible();
        await expect(page.getByLabel('Kata sandi baru', { exact: true })).toHaveValue('');
    }
    await page.getByRole('button', { name: /Menu profil/ }).click();
    await page.getByRole('menuitem', { name: 'Keluar', exact: true }).click();
    await expect(page).toHaveURL(/\/login$/);
    await page.goto('/subscriptions');
    await expect(page).toHaveURL(/\/login$/);
});

test('protected links resume after login and unknown pages show a 404', async ({ page }) => {
    await page.goto('/invoices');
    await expect(page).toHaveURL(/\/login$/);
    await page.goto('/subscriptions/create');
    await expect(page).toHaveURL(/\/login$/);
    await signIn(page, '/subscriptions/create');
    await expect(page.getByRole('heading', { name: 'Tambah langganan' })).toBeVisible();
    const response = await page.goto('/halaman-pengujian-tidak-ada');
    expect(response?.status()).toBe(404);
    await expect(page.getByRole('heading', { name: 'Halaman tidak ditemukan' })).toBeVisible();
    await page.getByRole('link', { name: 'Kembali ke ringkasan' }).click();
    await expect(page.getByRole('heading', { name: 'Ringkasan proyek' })).toBeVisible();
});

test('dashboard statistics keep the Overview column widths in partially filled rows', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await signIn(page);
    const cards = page.locator('[data-stat-card]');
    await expect(cards).toHaveCount(4);
    const overviewWidth = (await cards.first().boundingBox())!.width;

    for (const [path, count] of [
        ['/clients', 2],
        ['/invoices', 2],
        ['/finance', 3],
        ['/finance/invoice-payments', 3],
        ['/finance/receivables', 4],
        ['/subscriptions', 4],
    ] as const) {
        await page.goto(path);
        await expect(cards).toHaveCount(count);
        const widths = await cards.evaluateAll((cards) => cards.map((card) => card.getBoundingClientRect().width));
        for (const width of widths) expect(width, path).toBeCloseTo(overviewWidth);
    }

    await page.setViewportSize({ width: 1000, height: 900 });
    await page.goto('/finance');
    await expect(cards).toHaveCount(3);
    const [first, second, third] = await cards.evaluateAll((cards) =>
        cards.map((card) => {
            const { x, y, width } = card.getBoundingClientRect();
            return { x, y, width };
        }),
    );
    expect(second.x).toBeGreaterThan(first.x);
    expect(third.y).toBeGreaterThan(first.y);
    expect(third.x).toBeCloseTo(first.x);
    expect(third.width).toBeCloseTo(first.width);
});

test('table pagination follows search, filters and page size on desktop and mobile', async ({ page }) => {
    await page.goto('/login');
    await signIn(page);
    await page.route(
        '**/clients',
        async (route) => {
            const response = await route.fetch();
            const data = await response.json();
            data.props.clients = Array.from({ length: 26 }, (_, index) => ({
                id: index + 1,
                name: `Klien paginasi ${index + 1}`,
                company: null,
                email: null,
                whatsapp: null,
                reminders_enabled: false,
            }));
            data.props.billing = Object.fromEntries(
                data.props.clients
                    .slice(10, 22)
                    .map(({ id }: { id: number }) => [id, { issued: 1, open: 0, remaining: 0 }]),
            );
            await route.fulfill({ response, json: data });
        },
        { times: 1 },
    );
    await page.getByRole('link', { name: 'Klien', exact: true }).click();

    const rows = page.getByRole('table', { name: 'Daftar klien' }).locator('tbody').getByRole('row');
    const navigation = page.getByRole('navigation', { name: 'Halaman untuk Daftar klien' });
    const status = page.getByRole('combobox', { name: 'Status pembayaran klien' });
    const search = page.getByRole('searchbox', { name: 'Cari klien' });
    await expect(rows).toHaveCount(10);
    await expect(navigation.getByRole('button', { name: 'Halaman 1', exact: true })).toHaveAttribute(
        'aria-current',
        'page',
    );
    await navigation.getByRole('button', { name: 'Halaman 3', exact: true }).press('Enter');
    await expect(rows).toHaveCount(6);
    await expect(page.getByText('Baris 21–26 dari 26', { exact: true })).toBeVisible();
    await search.fill('11');
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText('Klien paginasi 11');
    await expect(navigation).toHaveCount(0);
    await search.clear();
    await navigation.getByRole('button', { name: 'Halaman 3', exact: true }).click();
    await choose(page, status, 'Lunas');
    await expect(rows).toHaveCount(10);
    await expect(rows.first()).toContainText('Klien paginasi 11');
    await expect(page.getByText('Baris 1–10 dari 12', { exact: true })).toBeVisible();

    await choose(page, status, 'Semua status');
    await choose(page, page.getByRole('combobox', { name: 'Baris per halaman' }), '25');
    await expect(rows).toHaveCount(25);
    await page.setViewportSize({ width: 320, height: 800 });
    await expect(navigation.getByText('1 / 2', { exact: true })).toBeVisible();
    await navigation.getByRole('button', { name: 'Halaman berikutnya' }).click();
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText('Klien paginasi 26');
    await expect(navigation.getByRole('button', { name: 'Halaman berikutnya' })).toHaveAttribute(
        'aria-disabled',
        'true',
    );
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test('subscription listing, calendar, payment, edit, and deletion work', async ({ page }) => {
    await page.goto('/login');
    await signIn(page);
    const { projectName: originalName, path } = await createSubscription(page);
    const projectName = `${originalName} ${'ProyekDenganNamaPanjang'.repeat(3)}`;
    await expect(notification(page, 'success', 'Langganan berhasil ditambahkan.')).toHaveCount(1);
    const stale = await page.context().newPage();
    await stale.goto(page.url());
    await page.getByRole('button', { name: 'Tandai lunas', exact: true }).click();
    await expect(page.getByText('1 periode sudah lunas', { exact: true })).toBeVisible();
    await expect(notification(page, 'success', 'Status pembayaran diperbarui.')).toHaveCount(1);

    await stale.getByRole('button', { name: 'Tandai lunas', exact: true }).click();
    const warning = notification(stale, 'warning', 'Status pembayaran sudah berubah.');
    await expect(warning).toBeVisible();
    await stale.setViewportSize({ width: 320, height: 800 });
    expect(await stale.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    await warning.getByRole('button', { name: 'Tutup notifikasi', exact: true }).click();
    await expect(warning).toHaveCount(0);
    await stale.reload();
    await expect(stale.getByText('1 periode sudah lunas', { exact: true })).toBeVisible();
    await expect(warning).toHaveCount(0);
    await stale.close();
    const correct = page.getByRole('button', { name: 'Koreksi pembayaran terakhir', exact: true });
    const correction = page.getByRole('alertdialog', { name: 'Batalkan pembayaran terakhir?' });
    await correct.click();
    await expect(correction.getByRole('button', { name: 'Batal', exact: true })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(correction).toHaveCount(0);
    await expect(page.getByText('1 periode sudah lunas', { exact: true })).toBeVisible();
    await correct.click();
    await correction.getByRole('button', { name: 'Batalkan pembayaran', exact: true }).click();
    await expect(page.getByText('0 periode sudah lunas', { exact: true })).toBeVisible();
    await page.getByRole('link', { name: 'Edit langganan', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Edit langganan' })).toBeVisible();
    await page.getByLabel('Nama proyek', { exact: true }).fill(projectName);
    const servicePrice = page.getByLabel('Biaya jasa', { exact: true });
    await expect(servicePrice).toHaveValue('Rp 350.000');
    await servicePrice.fill('400000');
    await expect(servicePrice).toHaveValue('Rp 400.000');
    await page.getByRole('button', { name: 'Tambah item biaya', exact: true }).click();
    const maintenance = page.getByRole('group', { name: 'Item tambahan 1', exact: true });
    await expect(maintenance.getByLabel('Nama item')).toBeFocused();
    await maintenance.getByLabel('Nama item').fill('Maintenance');
    await maintenance.getByLabel('Harga tagihan').fill('Rp 250.000');
    await maintenance.getByLabel('Modal', { exact: true }).fill('75000');
    await expect(maintenance.getByLabel('Harga tagihan')).toHaveValue('Rp 250.000');
    await expect(maintenance.getByLabel('Modal', { exact: true })).toHaveValue('Rp 75.000');
    await page.getByRole('button', { name: 'Tambah item biaya', exact: true }).click();
    const revisions = page.getByRole('group', { name: 'Item tambahan 2', exact: true });
    await revisions.getByLabel('Nama item').fill('Revisi tambahan');
    await revisions.getByLabel('Harga tagihan').fill('120000');
    await expect(page.getByRole('region', { name: 'Total proyek' })).toContainText(/Rp\s*1\.420\.000/);
    const stickySummary = page.locator('.workspace-sticky-summary');
    await page.evaluate(() => window.scrollTo(0, 350));
    await expect(stickySummary).toHaveCSS('position', 'sticky');
    await expect.poll(async () => Math.round((await stickySummary.boundingBox())?.y ?? -1)).toBe(24);
    await revisions.getByRole('button', { name: 'Hapus item tambahan 2' }).click();
    await page
        .getByRole('alertdialog', { name: 'Hapus item biaya?' })
        .getByRole('button', { name: 'Hapus item', exact: true })
        .click();
    await expect(revisions).toHaveCount(0);
    await page.setViewportSize({ width: 320, height: 800 });
    await expect(stickySummary).toHaveCSS('position', 'static');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    await page.getByRole('button', { name: 'Simpan perubahan', exact: true }).click();
    await expect(page).toHaveURL((url) => url.pathname === path);
    await expect(page.getByRole('region', { name: 'Total proyek' })).toContainText(/Rp\s*1\.300\.000/);
    await expect(page.getByRole('region', { name: 'Total proyek' })).toContainText('Maintenance');

    await page.setViewportSize({ width: 320, height: 800 });
    await expect(page.getByRole('heading', { name: projectName, exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.getByRole('link', { name: 'Buat invoice', exact: true }).click();
    await expect(
        page
            .getByRole('region', { name: 'Kanvas', exact: true })
            .getByText('Maintenance', { exact: true })
            .filter({ visible: true }),
    ).toBeVisible();
    await page.goto('/subscriptions');
    await page.getByRole('searchbox', { name: 'Cari proyek' }).fill(projectName);
    await expect(page.getByRole('table', { name: 'Daftar proyek' }).getByRole('row')).toHaveCount(2);
    const statuses = page.getByRole('group', { name: 'Status langganan' });
    await statuses.getByRole('button', { name: /^Lunas/ }).click();
    await expect(page.getByText('Proyek tidak ditemukan')).toBeVisible();
    await statuses.getByRole('button', { name: /^Jatuh tempo/ }).click();
    const projects = page.getByRole('table', { name: 'Daftar proyek' });
    await projects.getByRole('button', { name: 'Total', exact: true }).click();
    await expect(projects.getByRole('columnheader', { name: 'Total', exact: true })).toHaveAttribute(
        'aria-sort',
        'ascending',
    );
    const deleteFromTable = projects.getByRole('button', { name: `Hapus ${projectName}`, exact: true });
    await expect(deleteFromTable).toHaveCSS('background-color', 'rgb(185, 28, 28)');
    await deleteFromTable.click();
    await page
        .getByRole('alertdialog', { name: 'Hapus langganan?' })
        .getByRole('button', { name: 'Batal', exact: true })
        .click();
    await expect(deleteFromTable).toBeFocused();
    await page.getByRole('link', { name: `Buka ${projectName}`, exact: true }).click();
    await page.getByRole('button', { name: 'Hapus', exact: true }).click();
    const confirmation = page.getByRole('alertdialog', { name: 'Hapus langganan?' });
    await confirmation.getByRole('button', { name: 'Hapus langganan', exact: true }).click();
    await expect(page).toHaveURL((url) => url.pathname === '/subscriptions');
    await page.getByRole('searchbox', { name: 'Cari proyek' }).fill(projectName);
    await expect(page.getByRole('row', { name: new RegExp(projectName) })).toHaveCount(0);
});

test('invoice builder selects, resizes and moves grid blocks, saves the layout, and exports PDFs', async ({ page }) => {
    await page.goto('/login');
    await signIn(page);
    const { projectName } = await createSubscription(page);
    await page.getByRole('link', { name: 'Buat invoice', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Invoice Builder' })).toBeVisible();
    const title = `Tagihan ${projectName}`;
    await page.getByLabel('Judul invoice', { exact: true }).clear();
    await page.getByRole('button', { name: 'Simpan invoice', exact: true }).click();
    await expect(notification(page, 'error', 'Invoice belum bisa disimpan.')).toBeVisible();
    await page.getByLabel('Judul invoice', { exact: true }).fill(title);
    await page.getByRole('button', { name: 'Kembali', exact: true }).click();
    const leave = page.getByRole('alertdialog', { name: 'Tinggalkan Invoice Builder?' });
    await leave.getByRole('button', { name: 'Lanjut edit' }).click();
    await expect(page.getByLabel('Judul invoice', { exact: true })).toHaveValue(title);
    const canvas = page.getByRole('region', { name: 'Kanvas', exact: true });
    await canvas.getByRole('heading', { name: title, exact: true }).click();
    await expect(page.getByRole('tab', { name: 'Blok', exact: true })).toHaveAttribute('aria-selected', 'true');
    const payer = canvas.getByRole('region', { name: 'Klien', exact: true });
    await payer.getByText('Studio Rimba').click();
    await expect(page.locator('[data-canvas-block=client]')).toHaveAttribute('data-selected', 'true');
    await expect(page.getByRole('tab', { name: 'Blok', exact: true })).toHaveAttribute('aria-selected', 'true');
    await canvas.getByRole('heading', { name: title, exact: true }).click();
    const handle = page.locator('[data-block-resize="title"]');
    await handle.scrollIntoViewIfNeeded();
    const corner = await handle.boundingBox();
    if (!corner) throw new Error('The title resize handle is not visible.');
    const x = corner.x + corner.width / 2;
    const y = corner.y + corner.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x - 100, y + 110, { steps: 10 });
    await page.mouse.up();

    const widthField = page.getByLabel('Lebar (kolom)', { exact: true });
    const columnField = page.getByLabel('Kolom awal', { exact: true });
    const heightField = page.getByLabel('Tinggi minimum (pt)', { exact: true });
    await expect(widthField).not.toHaveValue('12');
    const width = Number(await widthField.inputValue());
    const height = Number(await heightField.inputValue());
    expect(width).toBeGreaterThanOrEqual(1);
    expect(width).toBeLessThan(12);
    expect(height).toBeGreaterThan(70);

    await page.getByRole('button', { name: 'Reset tata letak', exact: true }).click();
    const resetLayout = page.getByRole('alertdialog', { name: 'Reset tata letak invoice?' });
    await resetLayout.getByRole('button', { name: 'Batal', exact: true }).click();
    await expect(resetLayout).toHaveCount(0);
    await expect(widthField).toHaveValue(String(width));

    const titleBlock = page.locator('[data-canvas-block=title]');
    const titleGrip = canvas.getByRole('button', { name: 'Pindahkan Judul & nomor di kanvas', exact: true });
    const rowGap = page.locator('[data-canvas-gap=sender]');
    await rowGap.scrollIntoViewIfNeeded();
    const titleSurface = titleBlock.getByRole('heading', { name: title, exact: true });
    const from = await titleSurface.boundingBox();
    const destination = await rowGap.boundingBox();
    if (!from || !destination) throw new Error('Grid drag controls are unavailable.');
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(destination.x + destination.width - 4, destination.y + destination.height / 2, { steps: 12 });
    await expect(rowGap.locator('[data-grid-drop-preview]')).toBeVisible();
    await page.mouse.up();
    const rightColumn = 13 - width;
    await expect(titleBlock).toHaveAttribute('data-grid-column', String(rightColumn));
    await expect(columnField).toHaveValue(String(rightColumn));

    await canvas.getByText('Diterbitkan oleh', { exact: true }).click();
    await expect(page.locator('[data-canvas-block=sender]')).toHaveAttribute('data-selected', 'true');
    await canvas.evaluate((element) => {
        const observer = new MutationObserver((entries) => {
            if (
                entries.some(
                    ({ target }) =>
                        target instanceof HTMLElement &&
                        target.dataset.canvasBlock &&
                        target.style.transform.includes('translate'),
                )
            ) {
                element.setAttribute('data-motion-observed', 'true');
                observer.disconnect();
            }
        });
        observer.observe(element, { attributes: true, attributeFilter: ['style'], subtree: true });
    });
    await widthField.fill('8');
    await widthField.press('Enter');
    await expect(page.locator('[data-canvas-row=sender] [data-canvas-block=client]')).toHaveCount(0);
    await expect(page.locator('[data-canvas-row=client] [data-canvas-block=client]')).toBeVisible();
    await expect(canvas).toHaveAttribute('data-motion-observed', 'true');

    const itemsBlock = page.locator('[data-canvas-block=items]');
    await itemsBlock.getByRole('rowheader', { name: 'Biaya jasa', exact: true }).click();
    await widthField.fill('1');
    await widthField.press('Enter');
    await columnField.fill('12');
    await columnField.press('Enter');
    await choose(page, page.getByRole('combobox', { name: 'Baris blok', exact: true }), 'Setelah baris terakhir');
    await expect(itemsBlock).toHaveAttribute('data-grid-span', '1');
    await expect(itemsBlock).toHaveAttribute('data-grid-column', '12');
    await expect(itemsBlock.locator('dl')).toBeVisible();
    await expect(itemsBlock.getByRole('table')).toBeHidden();

    await page.getByRole('tab', { name: 'Tagihan', exact: true }).click();
    await page.getByRole('button', { name: 'Tambah item', exact: true }).click();
    const unitPrice = page.getByLabel('Harga satuan (Rp)', { exact: true });
    await unitPrice.fill('75000');
    await expect(unitPrice).toHaveValue('Rp 75.000');
    await page.getByRole('button', { name: 'Hapus item 1', exact: true }).click();
    await page
        .getByRole('alertdialog', { name: 'Hapus item tambahan?' })
        .getByRole('button', { name: 'Hapus item', exact: true })
        .click();
    await expect(page.getByRole('button', { name: 'Hapus item 1', exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'Tambah metode pembayaran', exact: true }).click();
    await page.getByRole('button', { name: 'Hapus metode 1', exact: true }).click();
    await page
        .getByRole('alertdialog', { name: 'Hapus metode pembayaran?' })
        .getByRole('button', { name: 'Hapus metode', exact: true })
        .click();
    await expect(page.getByRole('button', { name: 'Hapus metode 1', exact: true })).toHaveCount(0);
    const discount = page.getByLabel('Diskon (Rp)', { exact: true });
    await discount.fill('25000');
    await expect(discount).toHaveValue('Rp 25.000');
    await expect(page.getByRole('region', { name: 'Total tagihan' }).filter({ hasText: 'Rp' }).last()).toContainText(
        /Rp\s*975\.000/,
    );
    await page.getByRole('tab', { name: 'Desain', exact: true }).click();
    await page.getByRole('tab', { name: 'Aset', exact: true }).click();
    await page.getByRole('button', { name: 'Pilih logo dari galeri', exact: true }).click();
    const gallery = page.getByRole('dialog', { name: 'Galeri logo' });
    await gallery.getByLabel('Gambar PNG atau JPEG').setInputFiles({
        name: 'bukan-gambar.png',
        mimeType: 'image/png',
        buffer: Buffer.from('Berkas uji bukan gambar.'),
    });
    await gallery.getByRole('button', { name: 'Simpan ke galeri', exact: true }).click();
    await expect(gallery.getByRole('alert')).toBeVisible();
    await gallery.getByLabel('Gambar PNG atau JPEG').setInputFiles({
        name: 'logo.png',
        mimeType: 'image/png',
        buffer: Buffer.from(
            'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAACXBIWXMAAA7EAAAOxAGVKw4bAAAAC0lEQVQImWNgQAYAAA4AAbGa6gYAAAAASUVORK5CYII=',
            'base64',
        ),
    });
    const assetName = `Logo ${projectName}`;
    await gallery.getByLabel('Nama aset').fill(assetName);
    await gallery.getByRole('button', { name: 'Simpan ke galeri', exact: true }).click();
    await gallery.getByRole('button', { name: `Gunakan ${assetName}`, exact: true }).click();
    await expect(notification(page, 'success', 'Aset tersimpan di galeri.')).toBeVisible();
    const invoicePaper = page.getByRole('article', { name: 'Dokumen invoice' });
    await expect(invoicePaper.getByRole('img', { name: 'Logo', exact: true })).toHaveAttribute(
        'src',
        /^\/invoice-assets\//,
    );

    await checkPdf(page, 'PDF draf', 'Invoice-draf.pdf');
    await page.getByRole('button', { name: 'Simpan invoice', exact: true }).click();
    const savedTitle = invoicePaper.getByRole('region', { name: 'Judul & nomor' });
    await expect(savedTitle.getByRole('heading', { name: title, exact: true })).toBeVisible();
    await expect(savedTitle).toHaveAttribute(
        'style',
        new RegExp(`--invoice-area: ${rightColumn} / span ${width};.*min-height: ${height}pt`),
    );
    await expect(invoicePaper.getByRole('region', { name: 'Rincian biaya', exact: true })).toHaveAttribute(
        'style',
        /--invoice-area: 12 \/ span 1/,
    );
    await expect(notification(page, 'success', 'Invoice berhasil dibuat.')).toHaveCount(1);
    await checkPdf(page, 'Unduh PDF draf', 'Invoice-draf.pdf');

    await page.goto('/invoices');
    await expect(page.getByRole('heading', { name: 'Invoice', exact: true })).toBeVisible();
    await page.getByRole('searchbox', { name: 'Cari invoice' }).fill(title);
    await page
        .getByRole('row', { name: new RegExp(title) })
        .getByRole('link', { name: 'Edit Draf invoice' })
        .click();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: 'Pengaturan', exact: true }).click();
    await page.getByRole('tab', { name: 'Blok', exact: true }).click();
    await expect(widthField).toHaveValue(String(width));
    await expect(heightField).toHaveValue(String(height));
    await widthField.fill('8');
    await widthField.press('Enter');
    await columnField.fill('4');
    await columnField.press('Enter');
    await heightField.fill('280');
    await heightField.press('Enter');
    await page.getByRole('button', { name: 'Kanvas', exact: true }).click();
    const scroller = page.getByRole('region', { name: 'Area gulir kanvas', exact: true });
    await expect(scroller.getByRole('article', { name: 'Dokumen invoice' })).toBeVisible();
    expect(await scroller.evaluate((element) => element.scrollWidth)).toBe(
        await scroller.evaluate((element) => element.clientWidth),
    );
    await canvas.getByRole('button', { name: 'Edit grid' }).click();
    expect(await scroller.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(true);
    await expect(handle).toBeVisible();
    const leftHandle = page.locator('[data-block-resize-left="title"]');
    await expect(leftHandle).toBeVisible();
    await expect(titleBlock).toHaveAttribute('data-grid-column', '4');
    await leftHandle.scrollIntoViewIfNeeded();
    const touchCorner = await leftHandle.boundingBox();
    if (!touchCorner) throw new Error('The left resize handle is not visible.');
    const touch = await page.context().newCDPSession(page);
    await touch.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
    const touchX = touchCorner.x + touchCorner.width / 2;
    const touchY = touchCorner.y + touchCorner.height / 2;
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: touchX, y: touchY }] });
    await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: touchX - 44, y: touchY }] });
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect(titleBlock).toHaveAttribute('data-grid-column', '3');
    await expect(titleBlock).toHaveAttribute('data-grid-span', '9');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await titleSurface.scrollIntoViewIfNeeded();
    const touchSurface = await titleSurface.boundingBox();
    const touchRow = await page.locator('[data-canvas-row=title]').boundingBox();
    if (!touchSurface || !touchRow) throw new Error('The mobile drag target is not visible.');
    const dragX = touchSurface.x + touchSurface.width / 2;
    const dragY = touchSurface.y + touchSurface.height / 2;
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: dragX, y: dragY }] });
    await expect(titleGrip).toHaveAttribute('aria-pressed', 'true');
    await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: dragX - 8, y: dragY + 30 }] });
    await touch.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x: touchRow.x + touchRow.width * 0.8, y: touchRow.y + 60 }],
    });
    await expect(page.locator('[data-canvas-row=title] [data-grid-drop-preview]')).toBeVisible();
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect(titleBlock).toHaveAttribute('data-grid-column', '4');
    expect(await titleBlock.evaluate((element) => getComputedStyle(element).transform)).toBe('none');
    await canvas.getByRole('button', { name: 'Ponsel', exact: true }).click();
    expect(await scroller.evaluate((element) => element.scrollWidth === element.clientWidth)).toBe(true);
    const touchHandle = page.locator('[data-block-resize-height="title"]');
    await expect(touchHandle).toBeVisible();
    await page.getByRole('button', { name: 'Atur Judul & nomor di kanvas', exact: true }).click();
    await expect(touchHandle).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
    await page.getByRole('button', { name: 'Simpan invoice', exact: true }).click();
    await expect(savedTitle).toHaveAttribute('style', /--invoice-area: 4 \/ span 9;.*min-height: 280pt/);
});

test('invoice layers and elements can be dragged by their surfaces', async ({ page }) => {
    await page.goto('/login');
    await signIn(page);
    await createSubscription(page);
    await page.getByRole('link', { name: 'Buat invoice', exact: true }).click();

    await page.getByRole('tab', { name: 'Lapisan', exact: true }).click();
    const layers = page.getByRole('region', { name: 'Lapisan invoice' });
    const rows = layers.getByRole('listitem');
    const issuerLayer = layers.getByRole('button', { name: 'Penerbit', exact: true });
    await expect(rows.first()).not.toContainText('Penerbit');
    await issuerLayer.dragTo(rows.first(), { steps: 12 });
    await expect(rows.first().getByRole('button', { name: 'Penerbit', exact: true })).toBeVisible();

    const issuerHandle = layers.getByRole('button', { name: 'Seret Penerbit', exact: true });
    await issuerHandle.press('Space');
    await expect(issuerHandle).toHaveAttribute('aria-pressed', 'true');
    await issuerHandle.press('ArrowDown');
    await issuerHandle.press('Space');
    await expect(rows.nth(1).getByRole('button', { name: 'Penerbit', exact: true })).toBeVisible();

    await page.getByRole('tab', { name: 'Elemen', exact: true }).click();
    const stampTile = page.getByRole('button', { name: 'Tambahkan Stempel', exact: true });
    const gap = page.locator('[data-canvas-gap=end]');
    await expect(page.locator('[data-canvas-block=stamp]')).toHaveCount(0);
    await stampTile.dragTo(gap, { steps: 12 });
    await expect(page.locator('[data-canvas-block=stamp]')).toBeVisible();
});

async function checkPdf(page: Page, button: string, filename: string | RegExp) {
    const pending = page.waitForEvent('download');
    await page.getByRole('button', { name: button, exact: true }).click();
    const download = await pending;
    if (typeof filename === 'string') expect(download.suggestedFilename()).toBe(filename);
    else expect(download.suggestedFilename()).toMatch(filename);
    expect((await readFile(await download.path())).subarray(0, 5).toString()).toBe('%PDF-');
    const title = button === 'PDF draf' ? 'Unduhan PDF draf dimulai.' : 'Unduhan PDF dimulai.';
    await expect(notification(page, 'success', title)).toBeVisible();
}

test('paper templates, backgrounds, image assets and PDFs stay consistent after saving', async ({ page }) => {
    await page.goto('/login');
    await signIn(page);
    await createSubscription(page);
    await page.getByRole('link', { name: 'Buat invoice', exact: true }).click();
    const paper = page.getByRole('article', { name: 'Dokumen invoice' });
    const tab = (name: string) => page.getByRole('tab', { name, exact: true });
    await tab('Desain').click();
    await page.getByRole('button', { name: 'Horizon', exact: true }).click();
    await expect(paper).toHaveAttribute('data-paper-background', 'gradient');
    await expect(paper).toHaveCSS('background-image', /linear-gradient\(135deg/);

    await tab('Kertas').click();
    const backgroundMode = page.getByLabel('Latar kertas', { exact: true });
    await choose(page, backgroundMode, 'Warna solid');
    await page.getByLabel('Warna kertas').fill('#254b90');
    await expect(paper).toHaveCSS('background-color', 'rgb(194, 205, 224)');
    await choose(page, backgroundMode, 'Gradasi');
    await page.getByLabel('Warna awal').fill('#3965a4');
    await choose(page, page.getByRole('combobox', { name: 'Arah gradasi', exact: true }), 'Atas ke bawah');
    await expect(paper).toHaveCSS('background-image', 'linear-gradient(rgb(164, 184, 213), rgb(250, 226, 218))');
    await checkPdf(page, 'PDF draf', 'Invoice-draf.pdf');

    await choose(page, backgroundMode, 'Pola');
    await choose(page, page.getByRole('combobox', { name: 'Jenis pola', exact: true }), 'Diagonal');
    await expect(paper).toHaveCSS('background-image', /repeating-linear-gradient/);
    await choose(page, page.getByRole('combobox', { name: 'Latar area kerja', exact: true }), 'Polos');
    await expect(page.getByRole('region', { name: 'Area gulir kanvas' })).toHaveCSS('background-image', 'none');
    await expect(paper).toHaveAttribute('data-paper-background', 'pattern');
    await checkPdf(page, 'PDF draf', 'Invoice-draf.pdf');

    await choose(page, backgroundMode, 'Gambar');
    await page.getByRole('button', { name: 'Pilih gambar latar dari galeri' }).click();
    const gallery = page.getByRole('dialog', { name: 'Galeri gambar latar' });
    await gallery.getByLabel('Gambar PNG atau JPEG').setInputFiles({
        name: 'latar-kertas.png',
        mimeType: 'image/png',
        buffer: Buffer.from(
            'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAACXBIWXMAAA7EAAAOxAGVKw4bAAAAC0lEQVQImWNgQAYAAA4AAbGa6gYAAAAASUVORK5CYII=',
            'base64',
        ),
    });
    const name = `Latar kertas ${Date.now()}`;
    await gallery.getByLabel('Nama aset').fill(name);
    await gallery.getByRole('button', { name: 'Simpan ke galeri' }).click();
    await gallery.getByRole('button', { name: `Gunakan ${name}`, exact: true }).click();
    await choose(
        page,
        page.getByRole('combobox', { name: 'Penempatan gambar', exact: true }),
        'Tampilkan seluruh gambar',
    );
    await page.getByRole('slider', { name: 'Lapisan putih' }).press('End');
    await page.getByRole('slider', { name: 'Lapisan putih' }).press('ArrowLeft');
    await expect(paper).toHaveCSS('background-image', /invoice-assets\/\d+/);
    await expect(paper).toHaveCSS('background-size', 'auto, contain');
    await checkPdf(page, 'PDF draf', 'Invoice-draf.pdf');
    await page.getByRole('button', { name: 'Simpan invoice' }).click();
    await expect(paper).toHaveCSS('background-image', /data:image\/png;base64,/);
    await checkPdf(page, 'Unduh PDF draf', 'Invoice-draf.pdf');

    await page.getByRole('link', { name: 'Edit invoice' }).click();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: 'Pengaturan', exact: true }).click();
    await tab('Desain').click();
    await tab('Kertas').click();
    await expect(backgroundMode).toContainText('Gambar');
    await expect(page.getByRole('slider', { name: 'Lapisan putih' })).toHaveAttribute('aria-valuenow', '99');
    await expect(page.getByRole('combobox', { name: 'Penempatan gambar' })).toContainText('Tampilkan seluruh gambar');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
    await page.getByRole('button', { name: 'Lepas gambar latar dari invoice' }).click();
    await page
        .getByRole('alertdialog', { name: 'Lepas gambar latar dari invoice?' })
        .getByRole('button', { name: 'Lepas aset', exact: true })
        .click();
    await choose(page, backgroundMode, 'Ikuti template');
    await tab('Template').click();
    await page.getByRole('button', { name: 'Buku Besar', exact: true }).click();
    await page.getByRole('button', { name: 'Simpan invoice' }).click();
    await expect(paper).toHaveAttribute('data-paper-background', 'pattern');
    await expect(paper).not.toHaveCSS('background-image', /data:image/);
});

test('business profiles, linked clients, loss reports and reminder configuration work on mobile', async ({ page }) => {
    await page.goto('/login');
    await signIn(page);
    await page.getByRole('link', { name: 'Profil bisnis', exact: true }).click();
    await page.getByLabel('Nama bisnis', { exact: true }).fill('Ruang Kreatif');
    await page.getByLabel('Alamat dan kontak penerbit').fill('Makassar');
    await page.getByRole('button', { name: 'Simpan profil' }).click();
    await expect(notification(page, 'success', 'Profil bisnis disimpan.')).toBeVisible();

    await page.getByRole('link', { name: 'Klien', exact: true }).click();
    await page.getByRole('link', { name: 'Tambah klien', exact: true }).click();
    const client = `Studio Pengujian ${Date.now()}`;
    await page.getByLabel('Nama klien', { exact: true }).fill(client);
    await page.getByLabel('Email penagihan').fill('billing@example.test');
    await page.getByLabel('Izinkan pengingat pembayaran untuk klien ini').check();
    await page.getByRole('button', { name: 'Simpan klien' }).click();
    await expect(page.getByRole('heading', { name: client, exact: true })).toBeVisible();

    await page.getByRole('link', { name: 'Tambah langganan', exact: true }).click();
    await expect(page.getByLabel('Nama klien', { exact: true })).toHaveValue(client);
    const project = 'Situs Margin Negatif';
    for (const [label, value] of Object.entries({
        'Nama proyek': project,
        Domain: 'margin.example',
        Hosting: 'Cloud',
        'Biaya domain': '100000',
        'Biaya hosting': '150000',
        'Biaya jasa': '250000',
        'Modal domain': '150000',
        'Modal hosting': '150000',
        'Modal jasa': '300000',
    })) {
        await page.getByLabel(label, { exact: true }).fill(value);
    }
    await choose(page, page.getByRole('combobox', { name: 'Durasi langganan', exact: true }), '1 bulan');
    await page.getByRole('button', { name: 'Simpan langganan', exact: true }).click();
    await expect(page.getByRole('heading', { name: project, exact: true })).toBeVisible();
    await expect(page.getByText('Rugi per periode')).toBeVisible();
    await page.getByRole('button', { name: 'Tandai lunas', exact: true }).click();
    await page.getByRole('link', { name: 'Laba rugi', exact: true }).click();
    const receipt = page
        .getByRole('table', { name: 'Riwayat pembayaran' })
        .getByRole('row')
        .filter({ hasText: client });
    await expect(receipt).toContainText(/-Rp\s*100\.000/);
    await page.getByRole('tab', { name: 'Estimasi proyek' }).click();
    await expect(
        page.getByRole('table', { name: 'Estimasi laba proyek' }).getByRole('row').filter({ hasText: client }),
    ).toContainText(/-Rp\s*100\.000/);

    const chart = page.getByRole('application', { name: 'Komposisi biaya proyek' });
    await page.route(
        '**/',
        async (route) => {
            await expect(page.getByRole('status', { name: 'Memuat halaman' })).toBeVisible();
            const response = await route.fetch();
            const dashboard = await response.json();
            dashboard.props.daily_costs = [
                { date: '2026-12-10', domain_price: 5_000_000, hosting_price: 0, service_price: 0 },
                { date: '2026-12-12', domain_price: 14_000_000_000, hosting_price: 122_000_000_000, service_price: 1 },
                { date: '2026-12-16', domain_price: 123_000_000_000, hosting_price: 0, service_price: 123_000_000_000 },
            ];
            await route.fulfill({ response, json: dashboard });
        },
        { times: 1 },
    );
    await page.getByRole('link', { name: 'Ringkasan', exact: true }).click();
    const stackClips = chart.locator('clipPath[id^="recharts-bar-stack-clip-path-"]');
    await expect(stackClips).toHaveCount(3);
    for (const index of [1, 2]) {
        const clip = stackClips.nth(index);
        const clipId = await clip.getAttribute('id');
        const path = await clip.locator('path').getAttribute('d');
        expect(path?.match(/A /g)).toHaveLength(2);
        await expect(
            chart.locator(`[clip-path="url(#${clipId})"] [fill="var(--color-domain_price)"]`),
        ).not.toHaveAttribute('d', /A /);
    }
    const compositionCard = page.locator('[data-slot="card"]').filter({ has: chart });
    await expect(compositionCard.locator('.recharts-legend-wrapper')).toHaveText(/^Domain\s*Hosting\s*Jasa$/);
    await chart.locator('[fill="var(--color-hosting_price)"]').hover();
    const tooltip = compositionCard.getByRole('status').filter({ hasText: /Rp/ });
    await expect(tooltip).toContainText('Domain');
    await expect(tooltip).toContainText('Hosting');
    await expect(tooltip).toContainText('Jasa');
    await expect(tooltip).toContainText(/Rp\s*122\.000\.000\.000/);

    await page.getByRole('link', { name: 'Pengingat', exact: true }).click();
    await choose(page, page.getByRole('combobox', { name: 'Kanal pengiriman', exact: true }), 'Email dan WhatsApp');
    await page.getByLabel('Aktifkan pengiriman otomatis').check();
    await page.getByRole('button', { name: 'Simpan pengingat', exact: true }).click();
    await expect(page.getByText('Konfigurasikan kanal yang dipilih di server sebelum mengaktifkannya.')).toBeVisible();
    await page.getByLabel('Aktifkan pengiriman otomatis').uncheck();
    await page.getByRole('button', { name: 'Simpan pengingat', exact: true }).click();
    await expect(notification(page, 'success', 'Pengaturan pengingat disimpan.')).toBeVisible();

    await page.getByRole('tab', { name: 'Konfigurasi kanal' }).click();
    await page.getByLabel('Email pengirim', { exact: true }).fill('sender@example.test');
    await page.getByLabel('API key Resend').fill('re_e2e_sample_secret');
    await page.getByRole('button', { name: 'Simpan email', exact: true }).click();
    await expect(notification(page, 'success', 'Konfigurasi email disimpan.')).toBeVisible();
    await expect(page.getByLabel('API key Resend')).toHaveValue('');
    await expect(page.getByLabel('API key Resend')).toHaveAttribute('placeholder', 'Kunci tersimpan');

    await page.getByLabel('API key WAHA').fill('waha-e2e-sample-secret');
    await page.getByLabel('Nama sesi WAHA').fill('billing');
    await page.getByRole('button', { name: 'Simpan WAHA', exact: true }).click();
    await expect(notification(page, 'success', 'Konfigurasi WAHA disimpan.')).toBeVisible();
    await page.getByRole('tab', { name: 'Jadwal & riwayat' }).click();
    await choose(page, page.getByRole('combobox', { name: 'Penyedia WhatsApp' }), 'WAHA · Tidak resmi');
    await page.getByRole('button', { name: 'Simpan pengingat', exact: true }).click();
    await expect(page.getByRole('combobox', { name: 'Penyedia WhatsApp' })).toContainText('WAHA');

    await page.route(
        '**/reminders/email-template/invoice',
        async (route) => {
            await expect(page.getByRole('status', { name: 'Memuat pratinjau invoice' })).toBeVisible();
            await route.continue();
        },
        { times: 1 },
    );
    await page.getByRole('tab', { name: 'Template email', exact: true }).click();
    await page.getByLabel('Contoh dengan invoice').check();
    const subject = page.getByLabel('Subjek email', { exact: true });
    await subject.fill('Tagihan untuk ');
    await page.getByRole('button', { name: 'Nama klien', exact: true }).click();
    await expect(subject).toHaveValue('Tagihan untuk {{nama_klien}}');
    await expect(page.getByText(/^Tagihan untuk \S/)).toBeVisible();
    const invoice = page.getByRole('button', { name: /INV-\d+\.pdf/ });
    await invoice.click();
    const invoicePreview = page.getByRole('dialog', { name: 'Pratinjau invoice' });
    await expect(invoicePreview.getByText('Diterbitkan oleh', { exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
    const editor = page.getByRole('textbox', { name: 'Isi email', exact: true });
    await editor.click();
    await editor.press('ControlOrMeta+a');
    await editor.press('Backspace');
    await expect(editor).toHaveText('');
    await editor.pressSequentially('Mohon periksa tagihan.');
    await editor.press('ControlOrMeta+a');
    await page.getByRole('button', { name: 'Tebal', exact: true }).click();
    await expect(editor.locator('strong')).toHaveText('Mohon periksa tagihan.');
    await page.getByLabel('Contoh dengan invoice').uncheck();
    await expect(invoice).toHaveCount(0);
    await page.getByRole('button', { name: 'Simpan template', exact: true }).click();
    await expect(notification(page, 'success', 'Template email pengingat disimpan.')).toBeVisible();
    await page.reload();
    await expect(subject).toHaveValue('Tagihan untuk {{nama_klien}}');
    await expect(editor.locator('strong')).toHaveText('Mohon periksa tagihan.');

    await page.getByRole('button', { name: /Menu profil/ }).click();
    await page.getByRole('menuitem', { name: 'Tema', exact: true }).press('ArrowRight');
    await page.getByRole('menuitemradio', { name: 'Gelap' }).click();
    await expect(page.locator('html')).toHaveClass(/dark/);
    await page.setViewportSize({ width: 320, height: 800 });
    for (const [path, title] of [
        ['/clients', 'Klien'],
        ['/finance', 'Laba rugi'],
        ['/reminders', 'Pengingat pembayaran'],
        ['/reminders?tab=email-template', 'Pengingat pembayaran'],
        ['/business', 'Profil bisnis'],
    ]) {
        await page.goto(path);
        await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    }
    await page.goto('/clients');
    await page.getByRole('link', { name: client, exact: true }).click();
    const deleteClient = page.getByRole('button', { name: 'Hapus klien', exact: true });
    await expect(deleteClient).toHaveCSS('background-color', 'rgb(185, 28, 28)');
    await deleteClient.click();
    const confirmClient = page.getByRole('alertdialog', { name: 'Hapus klien?' });
    await expect(confirmClient).toContainText(client);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    const confirmDelete = confirmClient.getByRole('button', { name: 'Hapus klien', exact: true });
    await expect(confirmDelete).toHaveCSS('background-color', 'rgb(185, 28, 28)');
    await expect(confirmDelete).toHaveCSS('color', 'rgb(255, 255, 255)');
    await confirmDelete.click();

    await expect(page.getByRole('heading', { name: 'Klien', exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: client, exact: true })).toHaveCount(0);
});

test('issued invoices keep a final PDF and share matching balances with the client and finance', async ({
    page,
    browser,
}) => {
    await page.goto('/login');
    await signIn(page);
    const { projectName } = await createSubscription(page);
    await page.getByRole('link', { name: 'Buat invoice', exact: true }).click();
    await page.getByRole('button', { name: 'Simpan invoice', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Draf invoice', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Terbitkan invoice', exact: true }).click();
    await page
        .getByRole('alertdialog', { name: 'Terbitkan invoice?' })
        .getByRole('button', { name: 'Terbitkan invoice', exact: true })
        .click();
    await expect(page.getByRole('heading', { name: /^INV-\d+-\d+$/ })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Edit invoice' })).toHaveCount(0);
    const pending = page.waitForEvent('download');
    await page.getByRole('link', { name: 'Unduh PDF' }).click();
    const finalPdf = await pending;
    expect((await readFile(await finalPdf.path())).subarray(0, 5).toString()).toBe('%PDF-');

    await page.getByRole('button', { name: 'Catat pembayaran', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Catat pembayaran' });
    await dialog.getByLabel('Nominal', { exact: true }).fill('400000');
    await dialog.getByLabel('Referensi transaksi', { exact: true }).fill('BUKTI-E2E-400');
    await dialog.getByRole('button', { name: 'Catat pembayaran' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.locator('[data-stat-card]').filter({ hasText: 'Sisa tagihan' })).toContainText(/Rp\s*600\.000/);
    await page.getByRole('button', { name: 'Buat tautan klien', exact: true }).click();
    const link = page.getByRole('link', { name: 'Buka portal', exact: true });
    await expect(link).toHaveAttribute('href', /^\/tagihan\//);
    const portal = await browser.newPage({
        viewport: { width: 320, height: 800 },
        baseURL: new URL(page.url()).origin,
    });
    await portal.route('https://fonts.bunny.net/**', (route) => route.abort());
    const url = await link.getAttribute('href');
    if (!url) throw new Error('Portal link is unavailable.');
    await portal.goto(url);
    await expect(portal.locator('html')).toHaveAttribute('lang', 'en');
    const balanceCards = portal.locator('[data-stat-card]');
    await expect(balanceCards.filter({ hasText: 'Balance due' })).toContainText(/Rp\s*600\.000/);
    await portal.getByRole('button', { name: 'Change language' }).click();
    await portal.getByRole('menuitemradio', { name: 'Bahasa Indonesia' }).click();
    await expect(balanceCards.filter({ hasText: 'Sisa tagihan' })).toContainText(/Rp\s*600\.000/);
    await expect(portal.getByText(/^KWT-/)).toBeVisible();
    expect(await portal.evaluate(() => document.documentElement.scrollWidth)).toBe(320);

    await page.getByRole('link', { name: 'Piutang', exact: true }).click();
    const table = page.getByRole('table', { name: 'Invoice belum lunas' });
    await expect(table).toContainText(/Rp\s*600\.000/);
    const number = finalPdf.suggestedFilename().replace('.pdf', '');
    await table.getByRole('link', { name: number, exact: true }).click();
    await expect(page.getByText(projectName, { exact: false }).first()).toBeVisible();
    await page.getByRole('button', { name: 'Cabut tautan', exact: true }).click();
    await page
        .getByRole('alertdialog', { name: 'Cabut tautan klien?' })
        .getByRole('button', { name: 'Cabut tautan', exact: true })
        .click();
    await expect(page.getByRole('button', { name: 'Buat tautan klien', exact: true })).toBeVisible();
    expect((await portal.reload())?.status()).toBe(404);
    await portal.close();
});

test('a one-time invoice can be edited before issuance and reconciled from a bank statement', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/login');
    await signIn(page);
    await page.goto('/clients/create');
    const client = `Klien transaksi ${Date.now()}`;
    await page.getByLabel('Nama klien', { exact: true }).fill(client);
    await page.getByRole('button', { name: 'Simpan klien' }).click();
    await expect(page.getByRole('heading', { name: client, exact: true })).toBeVisible();
    const clientPath = new URL(page.url()).pathname;
    await page.getByRole('link', { name: 'Buat invoice', exact: true }).click();
    await expect(page.getByRole('combobox', { name: 'Klien', exact: true })).toContainText(client);
    await page.getByLabel('Judul dan layanan utama').fill('Audit dan maintenance');
    await page.getByLabel('Harga layanan utama').fill('1000000');
    const paidOn = await page.getByLabel('Tanggal terbit', { exact: true }).inputValue();
    await page.getByRole('button', { name: 'Buka Invoice Builder' }).click();
    await page.getByRole('button', { name: 'Pengaturan', exact: true }).click();
    await page.getByLabel('Harga layanan utama').fill('1250000');
    await page.getByRole('button', { name: 'Simpan invoice', exact: true }).click();
    await page.getByRole('button', { name: 'Terbitkan invoice', exact: true }).click();
    await page
        .getByRole('alertdialog', { name: 'Terbitkan invoice?' })
        .getByRole('button', { name: 'Terbitkan invoice' })
        .click();
    await expect(page.locator('[data-stat-card]').filter({ hasText: 'Sisa tagihan' })).toContainText(
        /Rp\s*1\.250\.000/,
    );
    await expect(page.getByText('Belum DP', { exact: true })).toBeVisible();
    const number = await page.getByRole('heading', { name: /^INV-\d+-\d+$/ }).innerText();
    await page.goto('/finance/bank-import');
    await page.getByLabel('Nama rekening').fill('Rekening operasional');
    await page.getByLabel('Berkas mutasi').setInputFiles({
        name: 'mutasi.csv',
        mimeType: 'text/csv',
        buffer: Buffer.from(
            `tanggal,referensi,nominal,keterangan\n${paidOn},MUTASI-${number},500000,Pembayaran klien\n`,
        ),
    });
    await page.getByRole('button', { name: 'Impor transaksi' }).click();
    await choose(page, page.getByRole('combobox', { name: `Invoice untuk MUTASI-${number}` }), `${number} · ${client}`);
    await page.getByRole('button', { name: 'Cocokkan', exact: true }).click();
    await expect(page.getByText('Sudah dicocokkan', { exact: true })).toBeVisible();
    await page.goto('/finance/invoice-payments');
    await expect(page.getByRole('table', { name: 'Transaksi invoice' })).toContainText(number);
    await page.goto('/finance/receivables');
    const receivable = page.getByRole('row').filter({ hasText: number });
    await expect(receivable).toContainText(/Rp\s*750\.000/);
    await expect(receivable.getByText('Sudah DP', { exact: true })).toBeVisible();

    const clientFilter = page.getByRole('combobox', { name: 'Filter klien piutang' });
    const statusFilter = page.getByRole('combobox', { name: 'Filter status piutang' });
    await choose(page, clientFilter, client);
    await choose(page, statusFilter, 'Belum DP');
    await expect(page.getByRole('heading', { name: 'Tidak ada hasil' })).toBeVisible();
    await page.getByRole('button', { name: 'Atur ulang filter' }).press('Enter');
    await expect(clientFilter).toBeFocused();
    await expect(clientFilter).toHaveText('Semua klien');
    await expect(statusFilter).toHaveText('Semua status');
    await expect(receivable).toBeVisible();

    await page.goto(clientPath);
    const clientInvoices = page.getByRole('table', { name: 'Invoice klien' });
    await expect(clientInvoices.getByText('Sudah DP', { exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
    await clientInvoices.getByRole('link', { name: number }).click();
    await page.getByRole('button', { name: 'Catat pembayaran', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Catat pembayaran' });
    await dialog.getByRole('button', { name: 'Isi sisa untuk pelunasan' }).click();
    await expect(dialog.getByLabel('Nominal')).toHaveValue('Rp 750.000');
    await dialog.getByLabel('Referensi transaksi').fill('PELUNASAN-E2E');
    await dialog.getByRole('button', { name: 'Catat pembayaran' }).click();
    await expect(page.getByText('Lunas', { exact: true })).toBeVisible();
    await page.goto(clientPath);
    await expect(clientInvoices.getByText('Lunas', { exact: true })).toBeVisible();
    await page.goto('/finance/receivables');
    await expect(receivable).toHaveCount(0);
});
