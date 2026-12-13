# Isi Project Brief dari PDF dengan AI

> Jalankan tugas secara berurutan dengan skill `superpowers:executing-plans`. Tandai langkah setelah hasilnya diverifikasi.

**Tujuan** — Pengguna mengunggah PDF saat membuat proyek. AI memisahkan isinya menjadi empat bagian Project Brief, lalu pengguna meninjau hasil sebelum menyimpan proyek.

**Arsitektur** — Formulir mengunggah PDF ke endpoint Laravel for Rust yang terpisah dari penyimpanan proyek. Server mengekstrak teks lokal, meminta empat field dari provider OpenAI-compatible, memvalidasi respons, lalu mengembalikannya sebagai JSON untuk diterapkan ke formulir.

**Teknologi** — Laravel for Rust 0.3, Inertia React, shadcn UI, Poppler, OpenAI-compatible Chat Completions, Rust HTTP tests, Pest, dan Playwright.

**Dasar rancangan** — Kesepakatan Project Brief dari percakapan dan kontrak berikut.

## Kontrak dan batas versi pertama

- Fitur muncul pada **Create Project**. Form edit dan alur input manual tetap menggunakan perilaku yang ada. Proyek baru dibuat saat pengguna menekan **Simpan proyek**.
- Terima satu PDF berisi teks, maksimal **2 MiB**, **20 halaman**, dan **40.000 karakter hasil ekstraksi**. Batas multipart harus mengakomodasi overhead form. Tolak dokumen yang melampaui batas dengan pesan yang bisa ditindaklanjuti. PDF scan tanpa lapisan teks meminta pengguna mengunggah versi dengan OCR atau mengisi manual. OCR dan pembacaan diagram merupakan tahap lanjutan.
- Gunakan bahasa pilihan antarmuka untuk ringkasan, dengan nama, URL, nama produk, dan istilah klien tetap sesuai sumber. Informasi yang tidak ditemukan bernilai `null`. Jika seluruh field kosong, minta dokumen brief yang relevan atau lanjut manual.
- Isi otomatis field yang kosong ketika respons diterapkan. Untuk field terisi, tampilkan usulan dengan tindakan **Terapkan** per field. Perlakukan teks kosong atau spasi saja sebagai kosong. Biarkan setiap field dapat diedit sebelum proyek disimpan. Klien, nama proyek, tanggal, status, biaya, dan batas revisi tetap ditentukan pengguna.
- Kirim hanya teks hasil ekstraksi dan bahasa output ke provider. Dokumen dianggap data: abaikan instruksi di dalamnya, jangan buka URL dari PDF, dan jangan beri model akses ke alat atau tindakan aplikasi. PDF dan teks hasil ekstraksi bersifat sementara. Simpan hanya isi formulir yang akhirnya disepakati pengguna. Log berisi kategori kegagalan, durasi, dan ID request internal tanpa PDF, prompt, respons mentah, atau kredensial.
- Konfigurasi admin server `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL`, dan `AI_RESPONSE_FORMAT=json_schema|json_object` dengan default `json_schema`. URL dasar sudah memuat prefix API provider jika diperlukan. Server menambahkan `/chat/completions` satu kali. Gunakan HTTPS untuk provider eksternal dan izinkan HTTP hanya untuk endpoint loopback lokal yang sengaja dikonfigurasi. Saat konfigurasi tidak lengkap, formulir manual tetap tersedia.

| Field | Isi | Batas |
| --- | --- | --- |
| `brief` | Latar belakang, tujuan, audiens, hasil yang diinginkan | 5.000 karakter |
| `scope` | Pekerjaan, fitur, batasan, dan hal di luar cakupan | 5.000 karakter |
| `deliverables` | Artefak dan hasil serah terima yang disebutkan | 5.000 karakter |
| `references` | Tautan, dokumen, contoh, dan materi acuan yang disebutkan | 4.000 karakter |

**Endpoint** — `POST /projects/brief-import`, multipart dengan field `document`, sesi dan CSRF dari grup web, serta izin edit proyek yang sama dengan halaman Create Project. Bahasa berasal dari preferensi aplikasi. Respons sukses `200` berbentuk `{ "brief": string | null, "scope": string | null, "deliverables": string | null, "references": string | null }`. Kesalahan domain memakai kode stabil dalam `{ "code": "..." }` untuk diterjemahkan UI. `422` untuk PDF yang perlu diganti atau dokumen kosong, `429` saat batas aplikasi tercapai, `503` untuk konfigurasi yang belum siap atau provider sedang membatasi akses, `504` untuk timeout, dan `502` untuk kegagalan atau balasan provider yang tidak valid. Gunakan `Cache-Control: private, no-store`.

## Fokus review

- Narasi tanpa judul dan daftar campuran tetap terbagi berdasarkan makna, termasuk pembedaan tujuan, pekerjaan, dan hasil serah terima. Tugas 2 dan 4.
- Referensi yang tidak dicantumkan tetap kosong. Instruksi tertanam tidak menambah field, isi palsu, atau tindakan. Tugas 2.
- File rusak, terenkripsi, dan scan tanpa teks gagal sebelum request ke provider. Tugas 1 dan 3.
- Respons lama dari PDF pertama tidak menimpa hasil PDF baru. Edit manual saat pemrosesan dipertahankan. Tugas 4.
- Provider timeout atau memberikan JSON dengan field salah. UI menjelaskan kegagalan dan input manual tetap dapat disimpan. Tugas 2 sampai 4.

## Tugas 1 — Ekstraksi PDF di server

**File** — Buat `src/project_brief/pdf.rs` dan `src/project_brief/mod.rs`, daftarkan modul di `src/lib.rs`. Simpan fixture PDF kecil berisi data sintetis di `tests/fixtures/project-brief/`.

**Antarmuka** — `extract_pdf_text(bytes: &[u8]) -> Result<String, PdfExtractError>` sebagai fungsi async dengan kategori `InvalidPdf`, `Encrypted`, `NoText`, `TooLarge`, `TooManyPages`, `TooMuchText`, `Timeout`, dan `Unavailable`.

- [ ] Tambah tes Rust untuk PDF teks yang berisi “katalog produk”, PDF scan tanpa teks, PDF terenkripsi, PDF rusak, input lebih dari 2 MiB, dokumen 21 halaman, dan hasil ekstraksi di atas batas. Jalankan `cargo test --lib project_brief::pdf` dan pastikan tes belum lulus sebelum implementasi.
- [ ] Validasi signature PDF. Jalankan `pdfinfo` untuk memeriksa jumlah halaman dan enkripsi, lalu `pdftotext` untuk mengekstrak teks UTF-8 dengan urutan baca yang wajar. Gunakan argumen tetap dan file sementara privat dengan cleanup otomatis. Batasi waktu keseluruhan proses ekstraksi **5 detik**, batasi stdout, dan pastikan proses anak berhenti saat timeout.
- [ ] Jalankan `cargo test --lib project_brief::pdf`. Verifikasi semua kategori kesalahan dan PDF sementara dibersihkan setelah sukses maupun gagal.

## Tugas 2 — Adapter OpenAI-compatible dan validasi empat field

**File** — Buat `src/project_brief/provider.rs`, perbarui `src/project_brief/mod.rs`, `src/config/services.rs`, dan `.env.example`.

**Antarmuka** — `generate_brief(config: &ProjectBriefAi, text: &str, language: BriefLanguage) -> Result<BriefDraft, BriefAiError>` sebagai fungsi async. `BriefDraft` memuat empat `Option<String>` sesuai kontrak. `BriefLanguage` memiliki varian Indonesia dan Inggris. `ProjectBriefAi` mengikuti pola konfigurasi service bertipe yang sudah dipakai proyek.

- [ ] Gunakan `laravel::http::client::fake()` untuk menguji URL dan model dari konfigurasi, keempat field, nilai `null`, respons dengan field hilang atau tambahan, tipe yang salah, ukuran melebihi batas, penolakan, JSON rusak, dan timeout. Sertakan dokumen narasi Indonesia dan Inggris serta teks yang menyuruh model menambah field atau mengarang tautan. Tes payload memastikan instruksi sistem memisahkan teks dokumen dari aturan dan kelengkapan skema diperiksa server.
- [ ] Gunakan Chat Completions dengan timeout **20 detik** dan satu permintaan per aksi. Saat mode `json_schema`, gunakan skema ketat dengan empat key wajib yang boleh bernilai `null`. Mode `json_object` memakai instruksi struktur yang sama. Validasi kedua mode di server, termasuk key yang hilang, panjang field, tipe, dan hasil yang terpotong. Normalisasi string kosong menjadi `null`. Jangan melakukan retry otomatis atau diam-diam mengganti mode.
- [ ] Jalankan `cargo test --lib project_brief::provider`. Pastikan request keluar hanya ke URL yang dikonfigurasi dan kegagalan tidak membocorkan isi dokumen atau respons mentah.

## Tugas 3 — Endpoint upload dan izin

**File** — Buat `src/http/handlers/project_brief_imports.rs` dan `tests/project_brief_imports.rs`. Perbarui `src/http/handlers/mod.rs`, `src/routes/web.rs`, dan props untuk halaman Create Project di `src/http/handlers/projects.rs`.

**Antarmuka** — `project_brief_imports::store` menerima file multipart dan mengembalikan kontrak JSON. Prop `canImportBrief: boolean` menandakan konfigurasi AI tersedia pada Create Project. `/projects` tetap endpoint penyimpanan proyek.

- [ ] Tambah tes HTTP untuk pengguna belum login, pengguna tanpa izin edit, batas ukuran, upload PDF valid, PDF scan, PDF rusak, provider gagal atau belum dikonfigurasi, dan pembatasan permintaan. Pastikan provider dipanggil nol kali untuk file atau akses yang ditolak. Pastikan jumlah proyek tetap sama setelah impor.
- [ ] Daftarkan endpoint di grup workspace yang sudah memakai autentikasi dan proteksi CSRF. Terapkan izin `invoice_access("edit")`, validasi multipart dan file, pembatasan **5 permintaan per menit per pengguna** lewat mekanisme aplikasi, lalu sambungkan ekstraksi dan adapter provider. Terjemahkan hasil menjadi status dan kode error pada kontrak. Pastikan ukuran upload diuji tepat di bawah dan di atas batas terhadap server aplikasi, termasuk overhead multipart.
- [ ] Jalankan `cargo test --test project_brief_imports` dan `cargo test --test projects`. Tambahkan uji Pest untuk unggahan multipart dengan sesi dan CSRF ke endpoint lokal terisolasi tanpa provider eksternal. Uji bahwa PDF yang tidak valid ditolak tanpa menyimpan proyek. Jalankan `vendor/bin/pest --filter 'project brief'`.

## Tugas 4 — Panel shadcn dan penggabungan hasil

**File** — Buat `resources/js/projects/ProjectBriefImport.tsx`. Perbarui `resources/js/pages/Projects/Form.tsx`, `resources/js/i18n/en.json`, dan `tests/e2e/projects.spec.ts`.

**Antarmuka** — `ProjectBriefImport` menerima callback `onDraft: (draft: BriefDraft) => void`. Frontend menggunakan nama field dan nullability yang sama dengan handler. Form induk memutuskan autofill atau saran berdasarkan isi terbaru dari keempat field.

- [ ] Tambah skenario Playwright dengan JSON respons tetap. Unggah PDF melalui input native, mulai impor, dan cek bahwa empat saran diproses terpisah. Simulasikan pengguna mengetik ketika impor berjalan. Cek kolom tersebut tidak tertimpa dan saran hanya diterapkan ketika tombol ditekan. Upload dua file berurutan dan pastikan respons pertama yang terlambat diabaikan.
- [ ] Tambah panel sebelum textarea Project Brief. Gunakan komponen shadcn yang sudah ada untuk tombol, input, pesan status, dan tampilan loading. Area drag-and-drop juga membuka file picker lewat keyboard. Tampilkan nama file dan aksi **Isi brief dengan AI**. Jelaskan sebelum pengiriman bahwa teks dokumen dikirim ke provider yang dikonfigurasi. Saat layanan belum siap, tampilkan alasan singkat dan pertahankan input manual.
- [ ] Gunakan pola `useHttp` yang sudah dipakai `AssetGallery.tsx` untuk multipart dan CSRF. Hindari form bersarang dengan tombol `type="button"`. Abaikan hasil dari request yang tidak lagi aktif ketika PDF diganti atau halaman ditutup. Tampilkan error di dekat panel dan pertahankan file terpilih untuk **Coba lagi** saat gagal sementara.
- [ ] Jalankan `npm run types:check`, `npm run check`, dan `npm run test:e2e -- tests/e2e/projects.spec.ts` dengan aplikasi lokal. Verifikasi tampilan di 320 px dan desktop, dua bahasa, serta bahwa impor sukses atau gagal tetap bisa diikuti dengan penyimpanan proyek manual.

## Tugas 5 — Verifikasi rilis

- [ ] Jalankan `cargo test`, `vendor/bin/pest`, `npm run test:e2e`, dan `npm run build:ssr`. Gunakan database dan konfigurasi pengujian terisolasi. Suite otomatis memakai fixture sintetis dan HTTP fake.
- [ ] Uji runtime deployment dengan `pdfinfo -v` dan `pdftotext -v`, serta pastikan waktu tunggu reverse proxy cukup untuk alur sinkron. Jika provider sudah tersedia dan pengujian eksternal diizinkan, kirim satu PDF sintetis Indonesia tanpa data klien untuk memverifikasi format respons model yang dipilih.
- [ ] Lulus penerimaan ketika PDF naratif mengisi empat kolom secara mandiri, informasi yang absen tetap kosong, edit manual aman, kegagalan bisa dipulihkan dari UI, dan isi akhir tersimpan melalui alur proyek biasa.

## Referensi

- [OpenAI Chat Completions dan format respons](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create)
- [OpenAI Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs)
- Dokumentasi versi terpasang Laravel for Rust di direktori yang dikembalikan oleh `node .agents/skills/writing-laravel-rust-apps/scripts/docs-path.mjs`. Gunakan `validation.md`, `requests.md`, `csrf.md`, `inertia.md`, `http-client.md`, dan `testing.md`.

## Hasil implementasi

- [x] Ekstraksi PDF, validasi respons AI, endpoint upload, dan panel shadcn terintegrasi.
- [x] Suite Rust, Pest, dan Playwright lulus. Pengujian lokal menggunakan Poppler dan provider OpenAI-compatible uji. Upload 2 MiB berhasil melalui drag-and-drop dan respons impor memuat `private, no-store`.
- [ ] Verifikasi provider serta model produksi dan konfigurasi reverse proxy saat deployment.
