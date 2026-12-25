# MEMORA — Arsip Memori Cloud Pribadi

> **"Your moments, always within reach."**  
> *Abadikan hari ini. Simpan selamanya. Kunjungi kembali kapan saja.*

**MEMORA** adalah aplikasi arsip pribadi berbasis cloud untuk satu pemilik (*single-owner*) guna menyimpan, mengatur, dan mengunjungi kembali foto serta video pribadi dalam kualitas asli. Berbeda dengan media sosial, MEMORA **tidak memiliki pendaftaran publik, feed sosial, profil publik, ataupun tautan berbagi publik**.

---

## Ringkasan Arsitektur

- **Frontend & Backend**: Next.js (App Router, TypeScript, Tailwind CSS, Lucide icons, PWA)
- **Autentikasi**: Supabase Auth (Email/Password, Reset Password, opsional Google OAuth) dengan pembatasan pemilik tunggal di sisi server (`MEMORA_OWNER_EMAIL` / `MEMORA_OWNER_USER_ID`), atau mode lokal tanpa login (`MEMORA_DISABLE_AUTH=true`)
- **Database**: Supabase PostgreSQL + Prisma ORM (`users`, `media`, `albums`, `album_media`, `user_settings`, `upload_sessions`, `storage_usage`) + Supabase Row Level Security ([`supabase/rls.sql`](supabase/rls.sql))
- **Cloud Storage**: Bucket privat **Cloudflare R2** via API kompatibel S3 di balik antarmuka `StorageProvider` ([`src/lib/storage/provider.ts`](src/lib/storage/provider.ts)) agar penyedia storage mudah diganti di masa depan
- **Pemrosesan Media**: `sharp` + `exifr` untuk pembuatan thumbnail gambar dan ekstraksi metadata EXIF; ekstraksi thumbnail frame video di browser melalui `<video>` + `<canvas>`
- **Ekspor & Unduhan**: *Signed download URL* berjangka pendek untuk file asli + ekspor ZIP di sisi server (`jszip`) untuk banyak file sekaligus atau satu album penuh

---

## 1. Prasyarat

- Node.js 20+ (disarankan Node 22 LTS)
- Akun & project [Supabase](https://supabase.com) (PostgreSQL + Auth)
- Bucket privat [Cloudflare R2](https://developers.cloudflare.com/r2/) (tanpa akses publik)
- *(Opsional)* Akun [Vercel](https://vercel.com) untuk hosting produksi & akses PWA di HP

---

## 2. Instalasi

```bash
npm install
cp .env.example .env.local
```

Lalu lengkapi isi `.env.local` menggunakan panduan di bawah ini.

---

## 3. Konfigurasi Supabase (Database & Auth)

1. Buat project baru di **[supabase.com](https://supabase.com)**.
2. **Ambil Connection String Database**:
   - Klik tombol **Connect** di dashboard Supabase (atau buka **Project Settings → Database**), pilih tab **ORMs → Prisma**:
     - `DATABASE_URL`: salin URL **Transaction pooler** (port `6543`, `?pgbouncer=true`).
     - `DIRECT_URL`: salin URL **Direct connection** / **Session pooler** (port `5432`).
   - Ganti `[YOUR-PASSWORD]` dengan password database Anda.
3. **Konfigurasi Auth (Opsional jika ingin pakai Login)**:
   - Di **Authentication → Providers → Email**, matikan **"Allow new users to sign up"** lalu buat satu akun pemilik secara manual di **Authentication → Users → Add User**.
   - Jika menggunakan Google OAuth, aktifkan provider Google dan tambahkan `http://localhost:3000/auth/callback` serta `https://domain-anda.vercel.app/auth/callback` pada **Authentication → URL Configuration → Redirect URLs**.
   - Isi `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, dan `MEMORA_OWNER_EMAIL` di `.env.local`.
   - *(Jika ingin membuka aplikasi tanpa halaman login, cukup set `MEMORA_DISABLE_AUTH=true` di `.env.local`.)*

---

## 4. Migrasi Database & RLS

Push schema Prisma ke database Supabase PostgreSQL:

```bash
npx prisma generate
npx prisma db push
```

*(Opsional jika memakai Supabase Auth)* Buka **SQL Editor** di dashboard Supabase lalu jalankan isi file [`supabase/rls.sql`](supabase/rls.sql) untuk mengaktifkan Row Level Security pada seluruh tabel.

---

## 5. Konfigurasi Cloudflare R2 (Bucket Privat)

1. Di Cloudflare Dashboard, buka **R2 Object Storage → Create bucket** (misalnya `memora-private`).
2. **Pastikan bucket tetap privat** (jangan aktifkan `r2.dev` public URL atau custom public domain).
3. Buka **R2 → Manage R2 API Tokens → Create API Token** dengan izin **Object Read & Write** khusus untuk bucket `memora-private`.
4. Salin `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, dan `R2_ENDPOINT` ke `.env.local`.
5. **Atur CORS Policy pada Bucket R2** (wajib agar browser dapat meng-upload langsung ke R2 menggunakan *signed URL*):
   Di **Settings → CORS Policy** bucket R2 Anda, tambahkan:

   ```json
   [
     {
       "AllowedOrigins": [
         "http://localhost:3000",
         "https://project-memora-anda.vercel.app"
       ],
       "AllowedMethods": ["GET", "PUT", "HEAD"],
       "AllowedHeaders": ["Content-Type", "Content-Length"],
       "ExposeHeaders": ["ETag"],
       "MaxAgeSeconds": 3600
     }
   ]
   ```

---

## 6. Menjalankan di Lokal & Pengujian

```bash
# Menjalankan server development
npm run dev

# Menjalankan unit test
npm test

# Verifikasi build produksi
npm run build
```

Buka **http://localhost:3000** di browser Anda.

---

## 7. Deploy ke Vercel & Install PWA di HP

1. Push repository ini ke GitHub.
2. Buka [vercel.com/new](https://vercel.com/new), pilih repository Anda pada bagian **Import Git Repository**, lalu klik **Import**.
3. Masukkan seluruh variabel environment dari `.env.example` ke **Vercel → Project Settings → Environment Variables** (tambahkan `MEMORA_DISABLE_AUTH=true` jika ingin tanpa login).
4. Pastikan `NEXT_PUBLIC_APP_URL` sesuai dengan domain Vercel Anda, lalu perbarui **CORS Policy** di R2 dan **Redirect URLs** di Supabase dengan domain produksi tersebut.
5. Klik **Deploy**.
6. **Install sebagai PWA di HP**:
   - **Android (Chrome)**: Buka URL HTTPS Vercel Anda → menu `⋮` → **Install app / Tambahkan ke layar utama**.
   - **iPhone / iPad (Safari)**: Buka URL HTTPS Vercel Anda → tombol **Share** → **Add to Home Screen**.

---

## 8. Strategi Backup, Pemulihan & Pertimbangan Biaya

- **Biaya Cloudflare R2**: R2 mengenakan biaya penyimpanan sekitar \$0,015/GB-bulan dengan **$0 biaya egress (unduh)**, sehingga sangat hemat untuk mengunduh atau memutar foto dan video berkualitas asli.
- **Backup Database**: Aktifkan backup harian otomatis di Supabase (atau jalankan `pg_dump` menggunakan `DIRECT_URL`) agar seluruh metadata, caption, album, serta pengaturan rasio aspek tetap aman.
- **Ketahanan File Asli**: Seluruh file asli disimpan di `originals/<userId>/<tahun>/<bulan>/...` di dalam bucket privat R2 dan tidak pernah ditimpa oleh pengaturan crop/rasio tampilan.
