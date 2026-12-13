import { defineConfig, devices } from '@playwright/test';

const baseURL = process.env.INVOICE_TEST_URL;
if (!baseURL) throw new Error('Set INVOICE_TEST_URL to your isolated test application.');

export default defineConfig({
    testDir: './tests/e2e',
    workers: 1,
    timeout: 60_000,
    use: {
        ...devices['Desktop Chrome'],
        baseURL,
        trace: 'retain-on-failure',
        screenshot: 'only-on-failure',
    },
});
