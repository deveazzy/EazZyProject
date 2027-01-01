# EazZy Apps

Platform aplikasi bisnis gratis untuk UMKM dan usaha kecil: toko online, katalog produk, manajemen pesanan, stok, pegawai, laporan penjualan, dan chat pelanggan dalam satu aplikasi.

- **Situs live:** https://apps.eaz-zy.site
- **Lisensi:** MIT (lihat `LICENSE`)
- **Bahasa antarmuka:** Indonesia & Inggris

## Pratinjau Aplikasi

<table>
  <tr>
    <td align="center" width="50%"><img src="docs/screenshots/home-dark.png" alt="Beranda EazZy Apps"><br><sub>Beranda</sub></td>
    <td align="center" width="50%"><img src="docs/screenshots/storefront-dark.png" alt="Toko online publik EazZy Apps"><br><sub>Toko Online Publik</sub></td>
  </tr>
  <tr>
    <td align="center" width="50%"><img src="docs/screenshots/dashboard-dark.png" alt="Dashboard toko EazZy Apps"><br><sub>Dashboard Toko</sub></td>
    <td align="center" width="50%"><img src="docs/screenshots/donasi-dark.png" alt="Halaman donasi EazZy Apps"><br><sub>Halaman Donasi</sub></td>
  </tr>
</table>

## Fitur

- **Toko online publik:** halaman toko, katalog produk, keranjang, checkout, pelacakan pesanan, dan halaman SEO.
- **Dashboard toko:** ringkasan, produk, pesanan, stok, promosi, pengeluaran, retur, ulasan, laporan, dan analitik.
- **Manajemen tim & toko:** akun pemilik, pegawai, peran, dan pengaturan toko.
- **Pelanggan & chat:** widget chat publik, notifikasi, dan dukungan web push (FCM opsional).
- **Admin platform:** manajemen toko, pengguna, log, dan kesehatan layanan.
- **Autentikasi:** sesi cookie `HttpOnly`, login email/kata sandi, Google OAuth (opsional), reset kata sandi, dan proteksi rate limit.
- **Aset lokal:** CSS, JavaScript, dan vendor disimpan di `public/assets` tanpa ketergantungan CDN.

## Tumpukan Teknologi

- **Backend:** Python, FastAPI, SQLAlchemy (async), Alembic, PostgreSQL (`asyncpg`)
- **Frontend:** JavaScript ES Modules, HTML, CSS (aset ter-build ada di `public/`)
- **Media & keamanan:** Pillow, `pwdlib` (Argon2), PyJWT, header keamanan CSP/HSTS
- **Opsional:** Google OAuth, Firebase Cloud Messaging (Web Push)

## Struktur Proyek

```text
.
├── app/                  # Aplikasi FastAPI (API, model, layanan, konfigurasi)
├── alembic/              # Migrasi database
├── alembic.ini
├── public/               # Frontend statis (index.html, js, css, assets)
├── scripts/              # Util operasional (admin, backup, smoke test, alert)
├── storage/              # Direktori runtime media & bukti pembayaran (tidak di-commit)
├── requirements.txt
├── requirements.lock
└── .env.example
```

## Menjalankan Lokal

Prasyarat: Python 3.12+ dan PostgreSQL.

```bash
git clone https://github.com/deveazzy/EazZyProject.git
cd EazZyProject

python3 -m venv venv
source venv/bin/activate
pip install -r requirements.lock

cp .env.example .env
# Edit .env: sesuaikan DATABASE_URL, SECRET_KEY, ALLOWED_ORIGINS, dll.

# Buat database PostgreSQL terlebih dahulu, lalu jalankan migrasi:
alembic upgrade head

# Buat akun administrator:
python scripts/create_admin.py --email admin@example.com --credentials-file /tmp/admin-cred.txt

# Jalankan API + frontend statis
uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Untuk pengembangan, arahkan `PUBLIC_BASE_URL`/`ALLOWED_ORIGINS` ke alamat lokal Anda dan sajikan folder `public/` melalui web server (nginx) atau reverse proxy ke aplikasi FastAPI.

## Konfigurasi

Semua konfigurasi dibaca dari environment / file `.env`. Lihat `.env.example` untuk daftar lengkap. File `.env`, `.smoke.env`, `.secrets`, folder `backups/`, `venv/`, dan data runtime `storage/` **tidak boleh** di-commit.

## Skrip Operasional

```bash
# Smoke test read-only (opsional dengan kredensial lewat environment)
python scripts/smoke_test.py

# Backup aplikasi + database
python scripts/backup_apps.py

# Email alert operasional (butuh ALERT_EMAIL & SMTP)
python scripts/alert_mail.py --test
```

## Keamanan

- Jangan pernah commit kredensial, token, service account, atau data pengguna.
- Gunakan `SECRET_KEY` acak yang panjang di produksi dan HTTPS di balik reverse proxy.
- Jalankan aplikasi sebagai pengguna non-root dengan izin minimal.
- Laporkan masalah keamanan secara privat kepada pemelihara proyek.

## Kontribusi

1. Fork repositori ini.
2. Buat branch fitur (`git switch -c fitur/nama-fitur`).
3. Lakukan perubahan dan commit dengan pesan deskriptif.
4. Buat Pull Request ke branch `main`.

## Lisensi

Proyek ini dilisensikan di bawah **MIT License**. Lihat file `LICENSE`.

---

**EazZy Apps — Smart Apps Free For Everyone**
