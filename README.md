# EazZy Apps

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![GitHub stars](https://img.shields.io/github/stars/deveazzy/EazZyProject?style=social)](https://github.com/deveazzy/EazZyProject/stargazers)
[![GitHub forks](https://img.shields.io/github/forks/deveazzy/EazZyProject?style=social)](https://github.com/deveazzy/EazZyProject/network/members)
[![GitHub issues](https://img.shields.io/github/issues/deveazzy/EazZyProject)](https://github.com/deveazzy/EazZyProject/issues)

**EazZy Apps** adalah platform aplikasi bisnis gratis untuk UMKM dan usaha kecil: toko online, katalog produk, manajemen pesanan, stok, pegawai, laporan penjualan, dan chat pelanggan dalam satu aplikasi. Dibangun dengan **FastAPI**, **PostgreSQL**, dan **JavaScript ES Modules** yang ringan serta siap pakai.

- **Live demo:** https://apps.eaz-zy.site
- **Repositori:** https://github.com/deveazzy/EazZyProject
- **Lisensi:** MIT

## Sorotan

- **Toko online publik** dengan halaman toko, katalog produk, keranjang, checkout, pelacakan pesanan, dan halaman SEO.
- **Dashboard toko lengkap**: ringkasan, produk, pesanan, pelanggan, kategori, promo, pengeluaran, retur, ulasan, pegawai, laporan, dan analitik.
- **Pembayaran langsung ke pemilik toko** dengan konfirmasi, unggah bukti bayar, dan QR code.
- **Chat pelanggan & notifikasi** dengan widget chat publik dan dukungan web push (Firebase Cloud Messaging opsional).
- **Manajemen tim & peran**: pemilik usaha, pegawai, dan admin platform dengan kontrol akses berbasis peran.
- **Tema terang & gelap** dan **dua bahasa Indonesia / Inggris** dengan preferensi tersimpan di browser.
- **Autentikasi & keamanan**: sesi cookie `HttpOnly`, Argon2, JWT, rate limit, serta header CSP/HSTS.
- **Aset lokal**: CSS, JavaScript, font, dan library vendor tersedia di dalam repositori tanpa ketergantungan CDN.

## Pratinjau

| Beranda | Toko Online Publik |
| --- | --- |
| ![Beranda EazZy Apps](docs/screenshots/home-dark.png) | ![Toko Online Publik](docs/screenshots/storefront-dark.png) |

| Dashboard Toko | Halaman Donasi |
| --- | --- |
| ![Dashboard Toko](docs/screenshots/dashboard-dark.png) | ![Halaman Donasi](docs/screenshots/donasi-dark.png) |

## Halaman utama

| Kategori | Route |
| --- | --- |
| Publik | `/`, `/toko/:slug`, `/lacak`, `/donasi`, `/masuk`, `/daftar` |
| Dashboard toko | `/app/ringkasan`, `/app/produk`, `/app/pesanan`, `/app/pelanggan`, `/app/kategori`, `/app/promo`, `/app/pengeluaran`, `/app/retur`, `/app/ulasan`, `/app/pegawai`, `/app/laporan`, `/app/analitik`, `/app/chat-toko`, `/app/toko`, `/app/akun` |
| Admin platform | `/app/admin`, `/app/admin/toko`, `/app/admin/pengguna`, `/app/admin/pesanan`, `/app/admin/log`, `/app/chat-platform` |

## Tumpukan teknologi

- **Python 3.12+** dengan **FastAPI** dan **Uvicorn** untuk API dan layanan backend.
- **PostgreSQL** dengan **SQLAlchemy async** (`asyncpg`) dan **Alembic** untuk migrasi database.
- **Pydantic Settings** untuk konfigurasi environment.
- **Keamanan:** `pwdlib` (Argon2), PyJWT, dan middleware keamanan aplikasi.
- **Media:** Pillow untuk pemrosesan gambar produk.
- **Frontend:** JavaScript ES Modules, HTML, dan CSS ter-build di `public/`.
- **Integrasi opsional:** Google OAuth dan Firebase Cloud Messaging (Web Push).

## Struktur proyek

```text
.
├── app/
│   ├── main.py                # Entry point FastAPI & middleware keamanan
│   ├── models.py              # Model database SQLAlchemy
│   ├── schemas.py             # Skema request/response
│   ├── api/
│   │   ├── router.py          # Registrasi seluruh route API
│   │   └── routes/            # Auth, toko, produk, pesanan, admin, chat, SEO, dll.
│   ├── core/                  # Konfigurasi, dependency, dan keamanan
│   └── services/              # Logika bisnis (pesanan, chat, notifikasi, push, media)
├── alembic/                   # Migrasi database
├── public/                    # Document root frontend
│   ├── index.html
│   ├── css/                   # CSS ter-build (apps, dashboard, komponen)
│   ├── js/                    # ES Modules (main, core, pages-public, pages-dashboard, dll.)
│   └── assets/                # Logo, favicon, font, dan vendor lokal
├── scripts/                   # Utilitas admin & operasional
├── docs/screenshots/          # Screenshot untuk README
├── storage/                   # Media runtime (tidak di-commit)
├── .env.example                # Contoh variabel lingkungan
├── alembic.ini
├── requirements.txt
├── requirements.lock
└── LICENSE
```

## Menjalankan secara lokal

### Prasyarat

- Python **3.12+**.
- PostgreSQL (disarankan 13+).
- Browser modern (Chrome/Firefox/Edge/Safari).
- Web server seperti Nginx untuk menyajikan `public/` dan meneruskan `/api/` ke Uvicorn.

### Langkah cepat

```bash
git clone https://github.com/deveazzy/EazZyProject.git
cd EazZyProject

python3 -m venv venv
source venv/bin/activate
pip install -r requirements.lock

cp .env.example .env
# Sesuaikan DATABASE_URL, SECRET_KEY, ALLOWED_ORIGINS, dll.

alembic upgrade head
python scripts/create_admin.py --email admin@example.com --credentials-file /tmp/admin-cred.txt

uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Untuk frontend, sajikan folder `public/` melalui web server dan arahkan request `/api/` ke layanan Uvicorn di port `8000`. Untuk deployment produksi, gunakan HTTPS di balik reverse proxy dan pastikan `PUBLIC_BASE_URL` serta `ALLOWED_ORIGINS` sesuai domain Anda.

### Konfigurasi

Salin `.env.example` menjadi `.env`, lalu sesuaikan nilai yang dibutuhkan. File `.env` bersifat lokal dan tidak boleh di-commit. Variabel utama:

- `DATABASE_URL` — koneksi PostgreSQL (`postgresql+asyncpg://...`)
- `SECRET_KEY` — kunci acak panjang untuk sesi/JWT
- `ALLOWED_ORIGINS` — origin frontend yang diizinkan
- `PUBLIC_BASE_URL` — URL publik aplikasi
- `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` — opsional untuk login Google
- `FCM_*` — opsional untuk Web Push/Firebase

## Verifikasi

```bash
python3 -m compileall -q app alembic scripts
find public -name '*.js' -not -path '*/assets/vendor/*' -print0 | xargs -0 -n1 node --check
python scripts/smoke_test.py
```

## Kontribusi

Kontribusi sangat diterima:

1. **Fork** repositori ini.
2. Buat branch fitur (`git switch -c fitur/nama-fitur`).
3. Lakukan perubahan dengan tetap menjaga gaya kode dan tanpa menyertakan data sensitif.
4. Commit dengan pesan yang deskriptif.
5. Buat **Pull Request** ke branch `main`.

## Sponsor

Jika proyek ini bermanfaat, Anda dapat mendukung pengembangan berkelanjutan melalui [GitHub Sponsors](https://github.com/sponsors/deveazzy).

## Lisensi

Dirilis di bawah [MIT License](LICENSE). Anda bebas menggunakan, memodifikasi, dan mendistribusikan kode ini dengan tetap menyertakan lisensi asli.

---

**EazZy Studio** — *EazZy Apps, Smart Apps Free For Everyone*  
https://eaz-zy.site
