<p align="center"><a href="https://laravel.com" target="_blank"><img src="https://raw.githubusercontent.com/laravel/art/master/logo-lockup/5%20SVG/2%20CMYK/1%20Full%20Color/laravel-logolockup-cmyk-red.svg" width="400" alt="Laravel Logo"></a></p>

## Invoice Ruang Situs

Setelah mengatur `DATABASE_URL`, bangun aset dan siapkan akun pengelola invoice.

```sh
npm install
npm run build
cargo run -- migrate
cargo run -- user:create
cargo run
```

Dasbor di `/` mengadaptasi blok shadcn/ui `dashboard-01`. Halaman `/login` mengadaptasi `login-03`. Komponen dari registry disimpan di `resources/js/components/ui`, dengan token tema di `resources/css/app.css`. Lihat kode blok resmi dengan `npx shadcn@latest view dashboard-01 login-03`.

Bahasa antarmuka awal adalah English. Pilih **Language** di layar masuk, menu profil, atau toolbar Invoice Builder untuk mengganti ke **Bahasa Indonesia**. Preferensi disimpan di browser, dan dokumen invoice serta template email yang sudah tersimpan tetap menggunakan isi yang dipilih saat dibuat.

Masuk dengan akun pengelola untuk membuka dasbor. Tautan yang dibuka sebelum login akan diteruskan setelah login. Buka proyek di **Langganan**, lalu pilih **Buat invoice**. Klik isi blok di **Kanvas** untuk memilihnya. Seret dari permukaan blok ke kolom tujuan atau ke sela baris untuk membuat baris baru. Di layar sentuh, tahan blok sebelum menyeretnya. Seret sudut kiri atau kanan untuk mengubah ukuran. Semua jenis blok dapat memakai lebar 1–12 kolom. Panel **Blok** menyediakan pemilihan baris, kolom awal, lebar, tinggi minimum, dan perataan isi. Di layar kecil, geser kanvas **Dokumen** ke samping untuk mengedit seluruh grid, atau buka **Ponsel** untuk melihat susunan bertumpuk. Posisi dan ukuran tersimpan bersama desain dan dipakai saat ekspor PDF. Pilih **Rincian biaya** untuk mengatur gaya tabel, judul kolom, dan visibilitas kolom jumlah dan harga satuan.

Gunakan pencarian di tab **Elemen** untuk menemukan blok invoice. Klik elemen untuk menambahkan atau mengaturnya. Seret ubin elemen ke blok tujuan atau ke bagian akhir kanvas untuk menempatkannya. Panel **Desain** mengatur tema dokumen, warna aksen, jenis font, ukuran judul dan isi, serta aset merek. **PDF draf** mengekspor perubahan saat ini dengan watermark **DRAF**.

Panel **Tagihan** mendukung hingga delapan item tambahan, diskon nominal, pajak persentase bulat, dan empat metode pembayaran. Pajak dihitung setelah diskon dan dibulatkan ke Rupiah terdekat.

Di **Desain → Template**, pilih tampilan dan warna aksen. **Kertas** menyediakan warna solid, gradasi, pola, dan gambar yang ikut dicetak pada setiap halaman PDF. Pengaturan **Latar area kerja** tersimpan di browser. Buka **Galeri** dari **Kertas** untuk gambar latar atau dari **Aset** untuk logo, tanda tangan, dan stempel. Pilih **Simpan ke galeri** untuk memakai ulang gambar, atau **Pakai di invoice ini** untuk penggunaan sekali. Galeri mengikuti akun pengelola dan setiap invoice menyimpan salinan gambarnya. Jalankan `cargo run -- migrate` untuk menambahkan kolom gambar latar pada database yang sudah ada.

Invoice baru tersimpan sebagai **Draf**. Terbitkan dari detail invoice untuk menetapkan nomor, mengunci rincian tagihan, dan mengarsipkan PDF final. Dokumen lama mempertahankan nomor dan akses asalnya. Terbitkan dokumen lama setelah memeriksa nominal dan pembayaran historisnya. Invoice terbit dapat menerima beberapa pembayaran, nota kredit, atau potongan PPh. Gunakan **Koreksi transaksi** untuk membatalkan catatan yang salah sambil menyimpan alasan. Invoice batal tetap menyimpan PDF asal dan dapat menjadi dasar draf pengganti.

## Pengelolaan tagihan klien

Untuk pemakaian freelance, tambah klien lalu buka **Klien → Buat invoice**. Setelah invoice terbit, buka **Catat pembayaran** untuk memasukkan DP atau cicilan. **Belum DP** berarti belum ada pembayaran yang diterima, **Sudah DP** berarti sudah ada pembayaran dan masih ada sisa tagihan, dan **Lunas** berarti sisa tagihan sudah nol. Menu **Piutang** menampilkan tagihan klien yang masih terbuka dan dapat difilter berdasarkan klien serta status DP.

1. Jalankan `cargo run -- migrate` setelah memperbarui aplikasi. Node.js serta dependensi runtime di `package.json` dibutuhkan saat penerbitan PDF di server. Cadangkan database dan `APP_KEY`. PDF final dan lampiran disimpan di database.
2. Satu instalasi melayani satu perusahaan. Untuk mengaktifkan mode tim, tetapkan admin awal dengan `cargo run -- invoice:role`. Setelah mode tim aktif, akun perlu memiliki peran untuk membuka workspace. Buat akun tim melalui `cargo run -- user:create`, lalu tetapkan akses di **Tim invoice**. Finance membuat draf dan mencatat transaksi. Approver menyetujui atau mengembalikan draf. Admin juga dapat menerbitkan langsung. Hanya lihat memberikan akses baca ke invoice perusahaan. Invoice pribadi dari sebelum aktivasi tetap berada di akun pembuat.
3. Buka **Piutang** untuk melihat umur tagihan dan mengunduh CSV. **Transaksi invoice** menampilkan kas masuk, potongan PPh, dan nota kredit untuk periode yang dipilih serta menyediakan ekspor CSV untuk dipetakan ke software akuntansi. **Impor mutasi** menerima transaksi kredit dari CSV berheader `tanggal,referensi,nominal,keterangan`. Gunakan tanggal `YYYY-MM-DD`, nominal Rupiah tanpa pemisah, dan referensi yang berbeda untuk setiap transaksi pada rekening yang sama, lalu cocokkan pembayaran dengan invoice.
4. Langganan yang terhubung ke klien dapat membuat draf otomatis. Isi **Tanggal draf berikutnya** pada detail langganan. Scheduler `invoices:recurring` mengambil jadwal setiap jam. Draf terbit setelah diperiksa oleh staf. Pengingat invoice memakai sisa tagihan dan berhenti untuk invoice yang lunas atau dibatalkan. Invoice yang tidak terhubung ke kontak hanya bisa dibagikan secara manual melalui tautan atau PDF.
5. Aktifkan **Tautan klien** dari detail invoice terbit. Tautan berlaku hingga akhir tanggal kedaluwarsa WITA dan bisa dicabut. Untuk menawarkan pembayaran online, isi `MIDTRANS_SERVER_KEY` serta `MIDTRANS_ORDER_PREFIX` unik untuk instalasi ini. Default memakai sandbox. Daftarkan URL HTTPS `https://domain-anda/api/payments/midtrans/notification` di akun Midtrans. Aplikasi mengecek status dan nominal dari Midtrans sebelum membukukan pembayaran. Refund, chargeback, atau selisih yang perlu diperiksa masuk ke riwayat invoice untuk rekonsiliasi.
6. Gunakan **Dokumen pendukung** untuk menyimpan PDF Faktur Pajak, bukti potong PPh, dan bukti pembayaran. Terbitkan dokumen pajak melalui kanal resmi yang berlaku.

### Pembayaran proyek

Pilih **Durasi langganan**, lalu tentukan **Tanggal website mulai live** dari kalender. Pembayaran pertama jatuh pada tanggal mulai live. Setiap pembayaran memajukan jatuh tempo sesuai durasi yang berlaku saat dicatat. Perubahan durasi berlaku untuk periode berikutnya. Nominal per periode menggunakan jumlah biaya domain, hosting, dan jasa. Pembayaran dicatat oleh pengelola di halaman detail proyek. Jalankan `cargo run -- migrate` untuk memperbarui database yang sudah ada.

### Pengujian invoice

`cargo test` menjalankan pengujian Rust. Pest menggunakan PHP 8.4+ dengan ekstensi cURL untuk menguji alur HTTP aplikasi. Jalankan aplikasi dengan database PostgreSQL khusus pengujian, buat dua akun melalui `user:create`, dan isi variabel `INVOICE_TEST_URL`, `INVOICE_TEST_EMAIL`, `INVOICE_TEST_PASSWORD`, `INVOICE_TEST_OTHER_EMAIL`, serta `INVOICE_TEST_OTHER_PASSWORD` untuk kedua akun itu.

```sh
composer install
composer test
```

Playwright menggunakan `INVOICE_TEST_URL`, `INVOICE_TEST_EMAIL`, dan `INVOICE_TEST_PASSWORD` dari aplikasi pengujian yang sama. Gunakan database pengujian terpisah karena skenario membuat langganan dan invoice.

```sh
npx playwright install chromium
npm run test:e2e
```

## About Laravel

Laravel for Rust is a full-stack web framework built for ambitious applications. We believe building software should be a productive, rewarding experience from day one. Laravel gives you everything you need out of the box by handling the foundational pieces of modern web development, such as:

- [Simple, fast routing engine](https://laravel.com/rust/docs/routing).
- Modern frontends in React or Vue with [Inertia](https://laravel.com/rust/docs/inertia).
- Expressive [request validation](https://laravel.com/rust/docs/validation).
- Multiple back-ends for [session](https://laravel.com/rust/docs/session) and [cache](https://laravel.com/rust/docs/cache) storage.
- Expressive, intuitive [database ORM](https://laravel.com/rust/docs/models).
- Database agnostic [schema migrations](https://laravel.com/rust/docs/migrations).
- [Robust background job processing](https://laravel.com/rust/docs/queues).
- [Concurrent task management](https://laravel.com/rust/docs/tasks).
- [Durable, fault-tolerant workflows](https://laravel.com/rust/docs/workflows).
- [Real-time event broadcasting](https://laravel.com/rust/docs/broadcasting).

Laravel is accessible, powerful, and provides tools required for large, robust applications.

## Learning Laravel

Laravel for Rust has extensive and thorough [documentation](https://laravel.com/rust/docs), making it a breeze to get started with the framework. If you're new to Laravel for Rust, start with the [installation guide](https://laravel.com/rust/docs/installation).

## Code of Conduct

In order to ensure that the Laravel community is welcoming to all, please review and abide by the [Code of Conduct](https://laravel.com/docs/contributions#code-of-conduct).

## Security Vulnerabilities

Please review [our security policy](https://github.com/laravel/rust/security/policy) on how to report security vulnerabilities.

## License

Laravel for Rust is open-sourced software licensed under the [MIT license](https://opensource.org/licenses/MIT).

## Klien, profil bisnis, dan laba rugi

Jalankan `cargo run -- migrate` setelah memperbarui aplikasi. Tambahkan kontak di **Klien**, lalu tautkan kontak tersebut dari form langganan. **Profil bisnis** menyediakan nama penerbit, alamat, dan catatan yang terisi otomatis pada invoice baru.

Isi modal domain, hosting, dan jasa di form langganan. Gunakan 0 untuk komponen tanpa modal dan kosongkan nominal yang belum diketahui. **Laba rugi** menampilkan estimasi satu periode per proyek dan hasil pembayaran berdasarkan tanggal pencatatan. Ketika pembayaran dicatat, harga dan modal saat itu disalin ke laporan. Pembayaran sebelum fitur ini belum memiliki catatan nominal historis.

## Proyek, Kanban, dan timeline

Jalankan migrasi lalu buka **Proyek → Buat proyek**. Pilih klien, isi brief, dan tambahkan tugas atau milestone. Tambahkan anggota lewat **Tim** agar mereka bisa dipilih sebagai PIC. Anggota pada tab ini tercatat sebagai kontak proyek.

Seret dari permukaan kartu ke status yang dituju atau gunakan menu **Pindah status** pada kartu. **Timeline** menampilkan jadwal dan status dari tugas yang sama. Buka **Tagihan** untuk membuat draf invoice atau menautkan invoice milikmu untuk klien tersebut. Kamu juga bisa memilih milestone sebelum membuat atau menautkan invoice. Arsipkan proyek lewat **Edit proyek** untuk menyimpan riwayatnya dalam mode baca.

### Isi Project Brief dari PDF

Pasang Poppler pada runtime server sehingga `pdfinfo` dan `pdftotext` tersedia melalui `PATH`. Pada Debian atau Ubuntu, keduanya tersedia dari paket `poppler-utils`. Atur variabel berikut di server dan mulai ulang aplikasi.

```dotenv
AI_BASE_URL=https://api.openai.com/v1
AI_API_KEY=
AI_MODEL=
AI_RESPONSE_FORMAT=json_schema
```

Isi API key dan ID model dari provider OpenAI-compatible yang kamu gunakan. Untuk provider yang mendukung JSON mode tanpa skema, set `AI_RESPONSE_FORMAT=json_object`. Server memanggil `/chat/completions` pada URL dasar itu. Beri reverse proxy waktu lebih dari 25 detik dan batas body multipart minimal 2 MiB ditambah 64 KiB.

Buka **Projects → Create Project → Project Brief**, pilih PDF dengan teks yang bisa disalin, lalu klik **Isi brief dengan AI**. Batasnya 2 MiB dan 20 halaman. Server mengirim teks yang diekstrak ke provider. Draf mengikuti bahasa utama teks PDF dan merangkum tujuan dalam paragraf, dengan ruang lingkup, deliverables, dan referensi sebagai daftar. Hasil mengisi bagian yang kosong dan muncul sebagai saran untuk bagian yang sudah ditulis. Tinjau isi sebelum memilih **Simpan proyek**.

## Pengingat pembayaran otomatis

1. Buka **Pengingat → Konfigurasi kanal**. Untuk **Email · Resend**, isi API key dan alamat dari domain yang sudah diverifikasi. Pengaturan `MAIL_MAILER=resend`, `RESEND_API_KEY`, dan `MAIL_FROM_ADDRESS` di server juga dapat digunakan.
2. Untuk **WhatsApp resmi · Meta**, isi access token, Phone Number ID, versi Graph API, nama template dan bahasanya. Gunakan template utility yang sudah disetujui Meta dengan empat parameter teks pada body, berurutan **nama klien**, **nama proyek**, **tanggal jatuh tempo**, dan **nominal Rupiah**. Variabel `WHATSAPP_*` di `.env.example` menjadi nilai cadangan.
3. Untuk **WhatsApp tidak resmi · WAHA**, jalankan gateway WAHA di jaringan internal atau gunakan HTTPS. Tetapkan `WAHA_BASE_URL` di server, hubungkan sesi WhatsApp di WAHA, lalu isi nama sesi dan API key di Ruang Situs. Gateway ini bergantung pada sesi WhatsApp yang sudah terhubung. Pilih Meta atau WAHA di pengaturan jadwal sesuai koneksi yang ingin digunakan.
4. Lengkapi kontak dan izin pengingat per klien. Nomor WhatsApp memakai format internasional seperti `+6281234567890`. Aktifkan jadwal dan tentukan jumlah hari sebelum jatuh tempo. Scheduler memeriksa langganan setiap 15 menit pada pukul 09.00–17.59 WITA. Pengingat awal dikirim sekali dalam rentang yang dipilih per kanal. Pengingat hari jatuh tempo dapat dikirim sekali lagi.

Pengiriman yang gagal dijadwalkan ulang hingga lima kali dengan jeda minimal 15 menit di jam aktif scheduler. Riwayat menyimpan jumlah percobaan dan alasan kegagalan terakhir. Jika percobaan habis, perbaiki penyebabnya lalu gunakan **Buat pengingat baru**. Pengingat pengganti memiliki catatan dan jatah percobaan sendiri. Untuk hasil yang belum terkonfirmasi, periksa riwayat penyedia terlebih dahulu.

5. `npm run dev` menjalankan scheduler lokal. Di server, jalankan `cargo run -- schedule:work` sebagai layanan, atau panggil `schedule:run` setiap menit melalui cron. Gunakan cache bersama seperti database jika menjalankan lebih dari satu instance.

Buka **Pengingat → Template email** untuk mengubah subjek, memformat isi dengan editor rich text, dan menyisipkan data klien. Pratinjau memuat contoh atau invoice tersimpan dari akun. Pengingat untuk invoice terbit melampirkan PDF final dan menyebutkan sisa tagihan. Pengingat pada alur lama tetap bisa memuat rincian langganan. Jalankan scheduler dari direktori aplikasi dengan Node.js yang sesuai dengan `package.json` dan dependensi produksi terpasang (`npm ci --omit=dev` pada direktori runtime).

Kredensial yang disimpan dari aplikasi dienkripsi dengan `APP_KEY`. Pertahankan kunci aplikasi antar-deploy. Kolom kredensial yang dibiarkan kosong akan mempertahankan nilai tersimpan atau memakai konfigurasi server. Status **Diterima penyedia** menandakan permintaan diterima provider. Jika gagal atau hasil pengiriman tidak terkonfirmasi, periksa riwayat provider sebelum mengirim ulang.
