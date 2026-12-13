<?php

declare(strict_types=1);

it('redirects guests to login and restores the requested page', function () {
    $browser = new InvoiceClient();
    foreach (['/', '/subscriptions/create', '/invoices'] as $path) {
        $response = $browser->request('GET', $path);
        expect($response['status'])->toBe(302)->and($response['location'])->toBe('/login');
    }
    $browser->login('INVOICE_TEST_EMAIL', 'INVOICE_TEST_PASSWORD', '/invoices');
});

it('shares the account summary only for the signed-in session', function () {
    $browser = new InvoiceClient();
    expect($browser->page('/login', 'Auth/Login')['profile'])->toBeNull();

    $browser->login('INVOICE_TEST_EMAIL', 'INVOICE_TEST_PASSWORD');
    $profile = $browser->page('/', 'Subscriptions/Overview')['profile'];
    expect(array_keys($profile))->toEqualCanonicalizing(['name', 'email', 'invoice_role'])
        ->and($profile['name'])->not->toBeEmpty()
        ->and($profile['email'])->toBe(getenv('INVOICE_TEST_EMAIL'));

    $logout = $browser->request('DELETE', '/logout');
    expect($logout['status'])->toBeIn([302, 303])
        ->and($logout['location'])->toBe('/login')
        ->and($browser->request('GET', '/')['location'])->toBe('/login')
        ->and($browser->page('/login', 'Auth/Login')['profile'])->toBeNull();
});

it('rejects a project brief upload without changing the project list', function () {
    $browser = new InvoiceClient();
    $browser->login('INVOICE_TEST_EMAIL', 'INVOICE_TEST_PASSWORD');
    $before = $browser->page('/projects', 'Projects/Index')['projects'];
    $response = $browser->request('POST', '/projects/brief-import', [
        'document' => new CURLStringFile('Not a PDF', 'brief.pdf', 'application/pdf'),
    ], ['Accept: application/json']);

    expect($response['status'])->toBe(422)
        ->and(json_decode($response['body'], true, flags: JSON_THROW_ON_ERROR)['code'])->toBe('invalid_pdf')
        ->and($browser->page('/projects', 'Projects/Index')['projects'])->toBe($before);
});

it('tracks annual payments from the live date and ignores repeated updates', function () {
    $manager = new InvoiceClient();
    $manager->login('INVOICE_TEST_EMAIL', 'INVOICE_TEST_PASSWORD');
    $data = [
        'project_name' => 'Website Tahunan '.bin2hex(random_bytes(4)),
        'client_name' => 'Studio Rimba',
        'domain' => 'studiorimba.id',
        'hosting' => 'Cloud Hosting',
        'domain_price' => '150000',
        'hosting_price' => '500000',
        'service_price' => '350000',
    ];
    $created = $manager->request('POST', '/subscriptions', [...$data, 'live_on' => '2024-02-29']);
    expect($created['status'])->toBeIn([302, 303]);
    $project = $created['location'];
    $payment = $project.'/payment';
    $subscription = $manager->page($project, 'Subscriptions/Show')['subscription'];
    expect($subscription['live_on'])->toBe('2024-02-29')
        ->and($subscription['payment']['next_payment_on'])->toBe('2024-02-29')
        ->and($subscription['payment']['renewal_on'])->toBe('2025-02-28')
        ->and($subscription['payment']['next_payment_amount'])->toBe(1_000_000);

    $guest = new InvoiceClient();
    $guest->request('GET', $project);
    expect($guest->request('PATCH', $payment, ['previous_periods' => '0', 'paid_periods' => '1'])['location'])
        ->toBe('/login');

    $first = ['previous_periods' => '0', 'paid_periods' => '1'];
    expect($manager->request('PATCH', $payment, $first)['location'])->toBe($project);
    $manager->request('PATCH', $payment, $first);
    $manager->request('PUT', $project, [...$data, 'service_price' => '0']);
    $subscription = $manager->page($project, 'Subscriptions/Show')['subscription'];
    expect($subscription['paid_periods'])->toBe(1)
        ->and($subscription['live_on'])->toBe('2024-02-29')
        ->and($subscription['payment']['next_payment_on'])->toBe('2025-02-28')
        ->and($subscription['payment']['next_payment_amount'])->toBe(650_000);

    $manager->request('PATCH', $payment, ['previous_periods' => '1', 'paid_periods' => '2']);
    $subscription = $manager->page($project, 'Subscriptions/Show')['subscription'];
    expect($subscription['paid_periods'])->toBe(2)
        ->and($subscription['payment']['next_payment_on'])->toBe('2026-02-28');
    $manager->request('DELETE', $project);
});

it('renews monthly from the original calendar day and preserves payments when a period changes', function () {
    $manager = new InvoiceClient();
    $manager->login('INVOICE_TEST_EMAIL', 'INVOICE_TEST_PASSWORD');
    $data = [
        'project_name' => 'Website Fleksibel '.bin2hex(random_bytes(4)),
        'client_name' => 'Studio Rimba',
        'domain' => 'rimba.id',
        'hosting' => 'Cloud Hosting',
        'domain_price' => '10000',
        'hosting_price' => '50000',
        'service_price' => '40000',
        'live_on' => '2028-01-31',
    ];
    foreach ([0, 121] as $invalidMonths) {
        $invalid = $manager->request('POST', '/subscriptions', [...$data, 'period_months' => $invalidMonths], ['Accept: application/json']);
        expect($invalid['status'])->toBe(422)
            ->and(json_decode($invalid['body'], true, flags: JSON_THROW_ON_ERROR)['errors'])->toHaveKey('period_months');
    }
    $created = $manager->request('POST', '/subscriptions', [...$data, 'period_months' => '1']);
    expect($created['status'])->toBeIn([302, 303]);
    $project = $created['location'];
    $payment = $project.'/payment';
    $subscription = $manager->page($project, 'Subscriptions/Show')['subscription'];
    expect($subscription['period_months'])->toBe(1)
        ->and($subscription['payment']['renewal_on'])->toBe('2028-02-29')
        ->and($subscription['payment']['next_payment_amount'])->toBe(100_000);

    $manager->request('PATCH', $payment, ['previous_periods' => '0', 'paid_periods' => '1', 'period_months' => '1']);
    $manager->request('PATCH', $payment, ['previous_periods' => '1', 'paid_periods' => '2', 'period_months' => '1']);
    $subscription = $manager->page($project, 'Subscriptions/Show')['subscription'];
    expect($subscription['payment']['next_payment_on'])->toBe('2028-03-31')
        ->and($subscription['payment']['covered_months'])->toBe(2);

    expect($manager->request('PUT', $project, [...$data, 'period_months' => '60'])['status'])->toBeIn([302, 303]);
    $manager->request('PATCH', $payment, ['previous_periods' => '2', 'paid_periods' => '3', 'period_months' => '1']);
    $subscription = $manager->page($project, 'Subscriptions/Show')['subscription'];
    expect($subscription['period_months'])->toBe(60)
        ->and($subscription['paid_periods'])->toBe(2)
        ->and($subscription['payment']['next_payment_on'])->toBe('2028-03-31');

    $manager->request('PATCH', $payment, ['previous_periods' => '2', 'paid_periods' => '3', 'period_months' => '60']);
    $subscription = $manager->page($project, 'Subscriptions/Show')['subscription'];
    expect($subscription['payment']['next_payment_on'])->toBe('2033-03-31');
    $manager->request('PATCH', $payment, ['previous_periods' => '3', 'paid_periods' => '2', 'period_months' => '60']);
    $subscription = $manager->page($project, 'Subscriptions/Show')['subscription'];
    expect($subscription['payment']['next_payment_on'])->toBe('2028-03-31');

    $manager->request('PUT', $project, [...$data, 'live_on' => '']);
    $subscription = $manager->page($project, 'Subscriptions/Show')['subscription'];
    expect($subscription['live_on'])->toBeNull()->and($subscription['period_months'])->toBe(60);
    $manager->request('DELETE', $project);
});

it('stores a private invoice snapshot and preserves assets across edits', function () {
    $owner = new InvoiceClient();
    $owner->login('INVOICE_TEST_EMAIL', 'INVOICE_TEST_PASSWORD');
    $subscriptionData = [
        'project_name' => 'Website Pest '.bin2hex(random_bytes(4)),
        'client_name' => 'Studio Rimba',
        'domain' => 'studiorimba.id',
        'hosting' => 'Cloud Hosting',
        'domain_price' => '150000',
        'hosting_price' => '500000',
        'service_price' => '350000',
    ];
    $created = $owner->request('POST', '/subscriptions', $subscriptionData);
    expect($created['status'])->toBeIn([302, 303]);
    $subscription = $created['location'];
    expect($subscription)->toMatch('~^/subscriptions/\d+$~');

    $form = $owner->page($subscription.'/invoices/create', 'Invoices/Form');
    expect($form['project']['total'])->toBe(1_000_000);

    $data = [
        'title' => 'Invoice Proyek',
        'sender_name' => 'Ruang Situs',
        'issued_on' => '2026-12-10',
        'due_on' => '2026-12-24',
        'layout' => 'classic',
        'accent' => '#594389',
        'notes' => 'Pembayaran melalui transfer bank.',
    ];
    $blocks = array_map(
        static fn (string $id): array => ['id' => $id, 'width' => 'full', 'align' => 'left'],
        ['payments', 'title', 'logo', 'sender', 'client', 'issued_on', 'due_on', 'project', 'items', 'total', 'notes', 'signature', 'stamp'],
    );
    $blocks[0] = ['id' => 'payments', 'width' => 'half', 'align' => 'center', 'width_percent' => 75, 'min_height' => 110];
    $blocks[0]['grid'] = ['column' => 6, 'span' => 7, 'starts_row' => true];
    $design = [
        'blocks' => $blocks,
        'density' => 'compact',
        'payments' => [
            ['method' => 'Transfer bank', 'provider' => 'Bank Rimba', 'account' => '0012345678', 'holder' => 'Ruang Situs'],
            ['method' => 'Tunai', 'provider' => '', 'account' => '', 'holder' => ''],
        ],
        'table' => ['style' => 'striped', 'description' => 'Layanan digital', 'amount' => 'Jumlah bayar', 'quantity' => true, 'unit_price' => true],
        'typography' => ['font' => 'serif', 'title_size' => 30, 'body_size' => 12],
        'paper' => ['kind' => 'gradient', 'start' => '#ccd7ff', 'end' => '#ffd0bd', 'direction' => 'diagonal'],
    ];
    $billing = [
        'extras' => [['label' => 'Pemeliharaan tambahan', 'quantity' => 2, 'unit_price' => 125000]],
        'discount' => 100000,
        'tax_rate' => 11,
    ];
    $invalid = $owner->request('POST', $subscription.'/invoices', [
        ...$data,
        'due_on' => '2026-12-09',
        'accent' => 'orange',
        'logo' => new CURLStringFile('This is plain text.', 'logo.png', 'image/png'),
    ], ['Accept: application/json']);
    expect($invalid['status'])->toBe(422)
        ->and(json_decode($invalid['body'], true, flags: JSON_THROW_ON_ERROR)['errors'])
        ->toHaveKeys(['due_on', 'accent', 'logo']);

    $invalidDesign = $owner->request('POST', $subscription.'/invoices', [
        ...$data,
        'customization' => json_encode([...$design, 'blocks' => array_fill(0, count($blocks), $blocks[0])], JSON_THROW_ON_ERROR),
    ], ['Accept: application/json']);
    expect($invalidDesign['status'])->toBe(422)
        ->and(json_decode($invalidDesign['body'], true, flags: JSON_THROW_ON_ERROR)['errors'])
        ->toHaveKey('customization');

    foreach ([['width_percent' => 39], ['min_height' => 721], ['grid' => ['column' => 10, 'span' => 4]]] as $invalidSize) {
        $invalidBlocks = $blocks;
        $invalidBlocks[0] = [...$blocks[0], ...$invalidSize];
        $invalidResize = $owner->request('POST', $subscription.'/invoices', [
            ...$data,
            'customization' => json_encode([...$design, 'blocks' => $invalidBlocks], JSON_THROW_ON_ERROR),
        ], ['Accept: application/json']);
        expect($invalidResize['status'])->toBe(422)
            ->and(json_decode($invalidResize['body'], true, flags: JSON_THROW_ON_ERROR)['errors'])->toHaveKey('customization');
    }

    $invalidFont = $owner->request('POST', $subscription.'/invoices', [
        ...$data,
        'customization' => json_encode([...$design, 'typography' => ['font' => 'serif', 'title_size' => 90]], JSON_THROW_ON_ERROR),
    ], ['Accept: application/json']);
    expect($invalidFont['status'])->toBe(422)
        ->and(json_decode($invalidFont['body'], true, flags: JSON_THROW_ON_ERROR)['errors'])->toHaveKey('customization');

    foreach ([['kind' => 'solid', 'color' => 'red'], ['kind' => 'image', 'fit' => 'cover', 'overlay' => 50]] as $invalidPaper) {
        $response = $owner->request('POST', $subscription.'/invoices', [
            ...$data,
            'customization' => json_encode([...$design, 'paper' => $invalidPaper], JSON_THROW_ON_ERROR),
        ], ['Accept: application/json']);
        expect($response['status'])->toBe(422);
        expect(json_decode($response['body'], true, flags: JSON_THROW_ON_ERROR)['errors'])->toHaveKey('customization');
    }

    $hiddenTotal = array_map(static fn (array $block): array => $block['id'] === 'total' ? [...$block, 'hidden' => true] : $block, $blocks);
    $invalidVisibility = $owner->request('POST', $subscription.'/invoices', [
        ...$data,
        'customization' => json_encode([...$design, 'blocks' => $hiddenTotal], JSON_THROW_ON_ERROR),
    ], ['Accept: application/json']);
    expect($invalidVisibility['status'])->toBe(422)
        ->and(json_decode($invalidVisibility['body'], true, flags: JSON_THROW_ON_ERROR)['errors'])->toHaveKey('customization');

    $invalidDiscount = $owner->request('POST', $subscription.'/invoices', [
        ...$data,
        'customization' => json_encode([...$design, 'billing' => [...$billing, 'discount' => 2_000_000]], JSON_THROW_ON_ERROR),
    ], ['Accept: application/json']);
    expect($invalidDiscount['status'])->toBe(422)
        ->and(json_decode($invalidDiscount['body'], true, flags: JSON_THROW_ON_ERROR)['errors'])
        ->toHaveKey('customization');

    $png = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAACXBIWXMAAA7EAAAOxAGVKw4bAAAAC0lEQVQImWNgQAYAAA4AAbGa6gYAAAAASUVORK5CYII=', true);
    $upload = new CURLStringFile($png, 'asset.png', 'image/png');
    $json = ['Accept: application/json'];
    $invalidAsset = $owner->request('POST', '/invoice-assets', [
        'kind' => 'logo', 'name' => 'Invalid', 'image' => new CURLStringFile('text', 'logo.png', 'image/png'),
    ], $json);
    expect($invalidAsset['status'])->toBe(422);
    $assetName = 'Logo Studio '.bin2hex(random_bytes(4));
    $galleryUpload = $owner->request('POST', '/invoice-assets', [
        'kind' => 'logo', 'name' => $assetName, 'image' => $upload,
    ], $json);
    expect($galleryUpload['status'])->toBe(201);
    $asset = json_decode($galleryUpload['body'], true, flags: JSON_THROW_ON_ERROR);
    expect($asset['name'])->toBe($assetName)->and($asset)->not->toHaveKey('data_url');
    $assetUrl = '/invoice-assets/'.$asset['id'];
    $image = $owner->request('GET', $assetUrl);
    expect($image['status'])->toBe(200)->and(hash('sha256', $image['body']))->toBe(hash('sha256', $png));
    $logoGallery = $owner->request('GET', '/invoice-assets?kind=logo', null, $json);
    $stampGallery = $owner->request('GET', '/invoice-assets?kind=stamp', null, $json);
    expect(json_decode($logoGallery['body'], true, flags: JSON_THROW_ON_ERROR))->toContain($asset)
        ->and(json_decode($stampGallery['body'], true, flags: JSON_THROW_ON_ERROR))->not->toContain($asset);
    expect($owner->request('POST', $subscription.'/invoices', [
        ...$data, 'stamp_asset_id' => $asset['id'],
    ], $json)['status'])->toBe(422);

    $createdInvoice = $owner->request('POST', $subscription.'/invoices', [
        ...$data,
        'customization' => json_encode($design, JSON_THROW_ON_ERROR),
        'logo_asset_id' => $asset['id'],
        'signature' => $upload,
        'stamp' => $upload,
        'background_image' => $upload,
    ]);
    expect($createdInvoice['status'])->toBeIn([302, 303]);
    $invoice = $createdInvoice['location'];
    expect($invoice)->toMatch('~^/invoices/\d+$~');
    $saved = $owner->page($invoice, 'Invoices/Show')['invoice'];

    expect($saved['project']['total'])->toBe(1_000_000)
        ->and($saved['due_on'])->toBe('2026-12-24')
        ->and($saved['customization'])->toEqual($design)
        ->and($saved['logo'])->toStartWith('data:image/png;base64,')
        ->and($saved['signature'])->toBe($saved['logo'])
        ->and($saved['stamp'])->toBe($saved['logo']);
    expect($saved['background_image'])->toBe($saved['logo']);

    $other = new InvoiceClient();
    $other->login('INVOICE_TEST_OTHER_EMAIL', 'INVOICE_TEST_OTHER_PASSWORD');
    $otherGallery = $other->request('GET', '/invoice-assets?kind=logo', null, $json);
    expect(json_decode($otherGallery['body'], true, flags: JSON_THROW_ON_ERROR))->not->toContain($asset)
        ->and($other->request('GET', $assetUrl)['status'])->toBe(404)
        ->and($other->request('POST', $subscription.'/invoices', [
            ...$data, 'logo_asset_id' => $asset['id'],
        ], $json)['status'])->toBe(422);
    expect($other->request('GET', $invoice)['status'])->toBe(404)
        ->and($other->request('PUT', $invoice, [], ['Accept: application/json'])['status'])->toBe(404);

    expect($owner->request('PUT', $subscription, [...$subscriptionData, 'service_price' => '800000'])['status'])
        ->toBeIn([302, 303]);
    $updatedDesign = [...$design, 'billing' => $billing];
    expect($owner->request('PUT', $invoice, [
        ...$data,
        'layout' => 'minimal',
        'accent' => '#214C4E',
        'remove_stamp' => '1',
        'remove_background_image' => '1',
        'customization' => json_encode($updatedDesign, JSON_THROW_ON_ERROR),
    ])['status'])->toBeIn([302, 303]);

    $updated = $owner->page($invoice, 'Invoices/Show')['invoice'];
    expect($updated['project']['total'])->toBe(1_000_000)
        ->and($updated['layout'])->toBe('minimal')
        ->and($updated['accent'])->toBe('#214C4E')
        ->and($updated['logo'])->toBe($saved['logo'])
        ->and($updated['stamp'])->toBeNull()
        ->and($updated['background_image'])->toBeNull()
        ->and($updated['customization'])->toEqual($updatedDesign);

    $list = $owner->page('/invoices', 'Invoices/Index')['invoices'];
    $summary = array_find($list, static fn (array $item): bool => $item['id'] === $updated['id']);
    expect($summary)->not->toBeNull()->not->toHaveKey('logo')
        ->and($summary['total'])->toBe(1_276_500);

    expect($owner->request('DELETE', $subscription)['status'])->toBeIn([302, 303]);
    expect($owner->page($invoice, 'Invoices/Show')['invoice']['subscription_id'])->toBeNull();
    expect($owner->request('DELETE', '/logout')['status'])->toBeIn([302, 303]);
    expect($owner->request('GET', $invoice)['location'])->toBe('/login');
});

final class InvoiceClient
{
    private readonly CurlHandle $session;
    private readonly string $base;

    public function __construct()
    {
        $this->base = rtrim($this->env('INVOICE_TEST_URL'), '/');
        $this->session = curl_init();
        curl_setopt_array($this->session, [
            CURLOPT_COOKIEFILE => '',
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HEADER => true,
            CURLOPT_TIMEOUT => 10,
        ]);
    }

    public function login(string $emailKey, string $passwordKey, string $destination = '/'): void
    {
        $this->request('GET', '/login');
        $response = $this->request('POST', '/login', [
            'email' => $this->env($emailKey),
            'password' => $this->env($passwordKey),
        ]);
        expect($response['location'])->toBe($destination);
    }

    public function page(string $path, string $component): array
    {
        $response = $this->request('GET', $path);
        expect($response['status'])->toBe(200);
        expect(preg_match('~<script\b(?=[^>]*\bdata-page="app")[^>]*>(.*?)</script>~s', $response['body'], $payload))->toBe(1);
        $page = json_decode($payload[1], true, flags: JSON_THROW_ON_ERROR);
        expect($page['component'])->toBe($component);

        return $page['props'];
    }

    public function request(string $method, string $path, ?array $fields = null, array $headers = []): array
    {
        foreach (curl_getinfo($this->session, CURLINFO_COOKIELIST) as $cookie) {
            $parts = explode("\t", $cookie);
            if (($parts[5] ?? '') === 'XSRF-TOKEN') {
                $headers[] = 'X-XSRF-TOKEN: '.rawurldecode($parts[6]);
                break;
            }
        }

        curl_setopt_array($this->session, [
            CURLOPT_URL => $this->base.$path,
            CURLOPT_HTTPHEADER => $headers,
        ]);
        if ($fields === null) {
            curl_setopt($this->session, CURLOPT_HTTPGET, true);
        } else {
            $multipart = array_any($fields, static fn ($field): bool => $field instanceof CURLStringFile);
            curl_setopt($this->session, CURLOPT_POSTFIELDS, $multipart ? $fields : http_build_query($fields));
        }
        curl_setopt($this->session, CURLOPT_CUSTOMREQUEST, $method);

        $response = curl_exec($this->session);
        if ($response === false) {
            throw new RuntimeException(curl_error($this->session));
        }
        $headerSize = curl_getinfo($this->session, CURLINFO_HEADER_SIZE);
        preg_match('/^location:\s*([^\r\n]+)/mi', substr($response, 0, $headerSize), $location);

        return [
            'status' => curl_getinfo($this->session, CURLINFO_RESPONSE_CODE),
            'location' => isset($location[1]) ? (parse_url(trim($location[1]), PHP_URL_PATH) ?: '/') : null,
            'body' => substr($response, $headerSize),
        ];
    }

    private function env(string $name): string
    {
        $value = getenv($name);
        if ($value === false || $value === '') {
            throw new RuntimeException("Set {$name} for the isolated invoice test application.");
        }

        return $value;
    }
}
