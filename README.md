# MEMORA — Personal Private Cloud Memory Archive

> **"Your moments, always within reach."**  
> *Capture today. Keep it forever. Revisit anytime.*

MEMORA is a single-owner, private cloud-based archive for storing, organizing, and revisiting personal photos and videos at original quality. Unlike social media platforms, MEMORA has **no public registration, no social feeds, no public profiles, and no public sharing links**.

---

## Architecture Overview

- **Frontend & Backend**: Next.js (App Router, TypeScript, Tailwind CSS, Lucide icons)
- **Authentication**: Supabase Auth (Email/Password, Password Reset, optional Google OAuth) with strict server-side single-owner enforcement (`MEMORA_OWNER_EMAIL` / `MEMORA_OWNER_USER_ID`)
- **Database**: Supabase PostgreSQL + Prisma ORM (`users`, `media`, `albums`, `album_media`, `user_settings`, `upload_sessions`, `storage_usage`) + Supabase Row Level Security (`supabase/rls.sql`)
- **Cloud Storage**: Cloudflare R2 private bucket via S3-compatible API behind a provider-agnostic `StorageProvider` interface (`src/lib/storage/provider.ts`)
- **Media Processing**: `sharp` + `exifr` for server-side image thumbnails and EXIF extraction; browser `<video>` + `<canvas>` frame extraction for video thumbnails without server FFmpeg overhead
- **Exports**: Short-lived signed download URLs for original files + server-side `jszip` export for multi-file and album ZIPs

---

## 1. Prerequisites

- Node.js 20+ (recommended Node 22 LTS)
- A [Supabase](https://supabase.com) project (Auth + PostgreSQL)
- A [Cloudflare R2](https://developers.cloudflare.com/r2/) bucket (Private, no public access)
- (Optional) [Vercel](https://vercel.com) account for production hosting

---

## 2. Installation

```bash
npm install
cp .env.example .env.local
```

Fill in `.env.local` using the guides below.

---

## 3. Supabase Configuration

1. Create a new Supabase project.
2. **Disable Public Signups**:
   - Go to **Authentication → Providers → Email** and disable **"Allow new users to sign up"** (or create your single owner user manually in **Authentication → Users → Add User**).
   - If using Google OAuth, enable the Google provider and add `http://localhost:3000/auth/callback` and `https://your-domain.com/auth/callback` to **Authentication → URL Configuration → Redirect URLs**. Even if another Google account attempts to sign in, MEMORA's `/auth/callback` immediately rejects and signs out any user whose email does not match `MEMORA_OWNER_EMAIL`.
3. **Copy Credentials** into `.env.local`:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `DATABASE_URL` (Transaction pooler, port `6543`)
   - `DIRECT_URL` (Direct connection, port `5432`)
   - `MEMORA_OWNER_EMAIL` (your exact owner email)

---

## 4. Database Migration & RLS

Push the Prisma schema to your Supabase PostgreSQL database:

```bash
npx prisma generate
npx prisma db push
```

Then open the **Supabase SQL Editor** and run [`supabase/rls.sql`](supabase/rls.sql) to enable Row Level Security policies on all tables.

---

## 5. Cloudflare R2 Configuration (Private Bucket)

1. In Cloudflare Dashboard, go to **R2 Object Storage → Create bucket** (e.g. `memora-private`).
2. **Keep the bucket strictly private** (do **not** enable `r2.dev` public URLs or custom public domains).
3. Go to **R2 → Manage R2 API Tokens → Create API Token** with **Object Read & Write** permissions scoped to `memora-private`.
4. Copy `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, and `R2_ENDPOINT` into `.env.local`.
5. **Configure CORS on the R2 bucket** (required for direct browser uploads via signed URLs):
   In your R2 bucket **Settings → CORS Policy**, add:

   ```json
   [
     {
       "AllowedOrigins": [
         "http://localhost:3000",
         "https://your-memora-domain.vercel.app"
       ],
       "AllowedMethods": ["GET", "PUT", "HEAD"],
       "AllowedHeaders": ["Content-Type", "Content-Length"],
       "ExposeHeaders": ["ETag"],
       "MaxAgeSeconds": 3600
     }
   ]
   ```

---

## 6. Local Development & Testing

```bash
# Start development server
npm run dev

# Run unit tests
npm test

# Typecheck & production build check
npm run build
```

---

## 7. Production Deployment (Vercel)

1. Push your repository to GitHub/GitLab.
2. Import the project in Vercel.
3. Add all variables from `.env.example` to **Vercel → Project Settings → Environment Variables**.
4. Ensure `NEXT_PUBLIC_APP_URL` matches your production domain and update your R2 CORS policy and Supabase Redirect URLs with your production URL.
5. Deploy!

---

## 8. Backup, Recovery & Cost Considerations

- **Cloudflare R2 Cost**: R2 charges \$0.015/GB-month for storage with **$0 egress fees**, making original-quality photo and video downloads and streaming highly cost-effective.
- **Database Backups**: Enable Supabase automated daily backups (or run `pg_dump` against `DIRECT_URL`) so metadata, captions, albums, and non-destructive aspect ratio/crop settings are backed up.
- **Object Storage Durability**: Original media lives in `originals/<userId>/<year>/<month>/...` in R2. Never run destructive bucket policies without a verified backup.
