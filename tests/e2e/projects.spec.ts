import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';

import { choose, signIn, useIndonesian } from './workspace';

test.beforeEach(async ({ page }) => useIndonesian(page));

test('imports separate PDF brief fields, preserves manual edits and ignores stale responses', async ({ page }) => {
    await page.goto('/login');
    await signIn(page);
    const name = `Proyek AI ${randomUUID().slice(0, 8)}`;
    await page.goto('/clients/create');
    await page.getByLabel('Nama klien', { exact: true }).fill(name);
    await page.getByRole('button', { name: 'Simpan klien', exact: true }).click();
    await page.route(
        '**/projects/create?client=*',
        async (route) => {
            const response = await route.fetch();
            const data = await response.json();
            data.props.canImportBrief = true;
            await route.fulfill({ response, json: data });
        },
        { times: 1 },
    );
    await page.getByRole('link', { name: 'Buat proyek', exact: true }).click();
    await page.getByLabel('Nama proyek', { exact: true }).fill(name);

    const file = page.getByLabel('Pilih PDF brief');
    const generate = page.getByRole('button', { name: 'Isi brief dengan AI', exact: true });
    const scope = '- Katalog produk.\n- Pembayaran online di luar cakupan.';
    const deliverables = '- Panduan admin.\n- Sesi pelatihan.';
    const upload = (name: string) =>
        file.setInputFiles({ name, mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.7\nfixture') });
    const endpoint = '**/projects/brief-import';
    let releaseOld = () => {};
    let oldRequestStarted = () => {};
    let releaseCurrent = () => {};
    const holdOld = new Promise<void>((resolve) => {
        releaseOld = resolve;
    });
    const holdCurrent = new Promise<void>((resolve) => {
        releaseCurrent = resolve;
    });
    const oldStarted = new Promise<void>((resolve) => {
        oldRequestStarted = resolve;
    });
    await page.route(endpoint, async (route) => {
        const stale = route.request().postData()?.includes('lama.pdf');
        if (stale) oldRequestStarted();
        await (stale ? holdOld : holdCurrent);
        const draft = stale
            ? { brief: 'Hasil lama', scope: null, deliverables: null, references: null }
            : {
                  brief: 'Memudahkan pelanggan melihat katalog.',
                  scope,
                  deliverables,
                  references: null,
              };
        await route.fulfill({ json: draft }).catch((error) => {
            if (!stale) throw error;
        });
    });

    try {
        await upload('lama.pdf');
        await generate.click();
        await oldStarted;
        await upload('baru.pdf');
        await generate.click();
        await expect(page.getByRole('button', { name: 'Memproses PDF…' })).toBeDisabled();
        await page.locator('#scope').fill('Ruang lingkup manual.');
        await page.setViewportSize({ width: 320, height: 800 });
        releaseCurrent();

        await expect(page.getByLabel('Brief dan tujuan')).toHaveValue('Memudahkan pelanggan melihat katalog.');
        await expect(page.locator('#deliverables')).toHaveValue(deliverables);
        await expect(page.locator('#references')).toHaveValue('');
        await expect(page.locator('#scope')).toHaveValue('Ruang lingkup manual.');
        await expect(
            page.getByRole('listitem').filter({ hasText: 'Pembayaran online di luar cakupan.' }),
        ).toBeVisible();
        await page.getByRole('button', { name: 'Terapkan saran untuk Ruang lingkup' }).click();
        await expect(page.locator('#scope')).toHaveValue(scope);
        releaseOld();
        await expect(page.getByLabel('Brief dan tujuan')).toHaveValue('Memudahkan pelanggan melihat katalog.');
        await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
        await page.getByRole('button', { name: 'Simpan proyek', exact: true }).click();
        await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
        await page.getByRole('tab', { name: 'Brief', exact: true }).click();
        const brief = page.getByRole('tabpanel', { name: 'Brief', exact: true });
        await expect(brief.getByRole('listitem')).toHaveText([
            'Katalog produk.',
            'Pembayaran online di luar cakupan.',
            'Panduan admin.',
            'Sesi pelatihan.',
        ]);
    } finally {
        releaseCurrent();
        releaseOld();
    }
});

test('moves work between Kanban and timeline and creates a milestone invoice', async ({ page }) => {
    const suffix = randomUUID().slice(0, 8);
    const client = `Klien Proyek ${suffix}`;
    const project = `Portal ${suffix}`;
    await page.goto('/projects');
    await expect(page).toHaveURL(/\/login$/);
    await signIn(page, '/projects');

    await page.goto('/clients/create');
    await page.getByLabel('Nama klien', { exact: true }).fill(client);
    await page.getByRole('button', { name: 'Simpan klien', exact: true }).click();
    await page.getByRole('link', { name: 'Buat proyek', exact: true }).click();

    await expect(page.getByRole('combobox', { name: 'Klien', exact: true })).toHaveText(client);
    await page.getByLabel('Nama proyek', { exact: true }).fill(project);
    await page.getByLabel('Brief dan tujuan').fill('Menerbitkan portal layanan klien.');
    await page.getByRole('button', { name: 'Simpan proyek', exact: true }).click();
    await expect(page.getByRole('heading', { name: project, exact: true })).toBeVisible();
    const projectPath = new URL(page.url()).pathname;

    await page.goto('/projects');
    const projectCard = page
        .getByRole('article')
        .filter({ has: page.getByRole('heading', { name: project, exact: true }) });
    const openProject = projectCard
        .locator('[data-slot="card-footer"]')
        .getByRole('link', { name: `Buka proyek ${project}`, exact: true });
    await expect(openProject).toBeVisible();
    await openProject.press('Enter');
    await expect(page).toHaveURL(projectPath);

    await page.getByRole('tab', { name: 'Tim', exact: true }).click();
    await page.getByRole('button', { name: 'Tambah anggota' }).click();
    await page.getByLabel('Nama anggota').fill('Rani');
    await page.getByLabel('Peran', { exact: true }).fill('Desainer');
    await page.getByRole('button', { name: 'Simpan anggota' }).click();
    await expect(page.getByText('Rani', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Tambah milestone', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Tambah milestone' });
    await dialog.getByLabel('Judul', { exact: true }).fill('Serah terima');
    await dialog.getByRole('button', { name: 'Buka kalender tanggal milestone' }).click();
    const calendar = page.getByRole('dialog', { name: 'Kalender tanggal milestone' });
    await calendar.locator('[data-today] button').click();
    await choose(page, dialog.getByRole('combobox', { name: 'Penanggung jawab (PIC)' }), 'Rani');
    await dialog.getByRole('button', { name: 'Simpan item' }).click();
    await expect(dialog).not.toBeVisible();

    await page.getByRole('tab', { name: 'Kanban' }).click();
    const todo = page.locator('[data-project-lane="todo"]');
    const doing = page.locator('[data-project-lane="doing"]');
    const taskTitle = todo.getByRole('button', { name: 'Serah terima', exact: true });
    await taskTitle.click();
    const editDialog = page.getByRole('dialog', { name: 'Edit milestone' });
    await expect(editDialog).toBeVisible();
    await editDialog.getByRole('button', { name: 'Batal', exact: true }).click();
    const surface = await taskTitle.boundingBox();
    const target = await doing.boundingBox();
    if (!surface || !target) throw new Error('Kanban lane or card surface is missing.');
    await page.mouse.move(surface.x + surface.width / 2, surface.y + surface.height / 2);
    await page.mouse.down();
    await page.mouse.move(target.x + 48, target.y + 130, { steps: 14 });
    await page.mouse.up();
    await expect(doing.getByRole('button', { name: 'Serah terima', exact: true })).toBeVisible();
    await expect(editDialog).not.toBeVisible();

    await doing.getByRole('button', { name: 'Pindah status Serah terima' }).press('Enter');
    await page.getByRole('menuitem', { name: 'Selesai', exact: true }).press('Enter');
    await expect(page.locator('[data-project-lane="done"]').getByText('Serah terima', { exact: true })).toBeVisible();

    await page.getByRole('tab', { name: 'Timeline' }).click();
    await expect(page.locator('[data-timeline-task]')).toContainText('Selesai');
    await page.reload();
    await expect(page.locator('[data-project-lane="done"]')).toContainText('Serah terima');
    await page.setViewportSize({ width: 390, height: 844 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
    await page.getByRole('tab', { name: 'Timeline' }).click();
    await expect(page.getByRole('button', { name: 'Serah terima', exact: true })).toBeVisible();
    await page.getByRole('tab', { name: 'Tagihan' }).click();
    await choose(page, page.getByRole('combobox', { name: 'Milestone (opsional)' }), 'Serah terima');
    await page.getByRole('link', { name: 'Buat invoice', exact: true }).click();
    await expect(page.getByLabel('Judul dan layanan utama')).toHaveValue('Serah terima');
    await page.getByLabel('Harga layanan utama').fill('750000');
    await page.getByRole('button', { name: 'Buka Invoice Builder', exact: true }).click();
    await expect(page).toHaveURL(/\/invoices\/\d+\/edit$/);
    await page.goto(projectPath);
    await page.getByRole('tab', { name: 'Tagihan' }).click();
    await expect(page.getByRole('table', { name: 'Invoice proyek' })).toContainText('Draf');
});
