# KukerNet

Platform self-hosted untuk men-deploy aplikasi, database dan Docker Compose,
lengkap dengan domain, SSL (Traefik), backup, monitoring, SSO, SCIM, custom
role, audit log dan whitelabeling.

Status: sedang dirombak. Rencana dan progresnya ada di [`rombak.md`](rombak.md).

## Menjalankan di lokal

Satu perintah dari root repo:

```bash
pnpm run dev    # atau: npm run dev
```

Saat pertama kali jalan, skrip `scripts/dev.mjs` menyiapkan yang belum ada,
semuanya di dalam repo (folder `.tools/`, di-ignore git):

1. Node 24 (diunduh kalau Node di mesin bukan versi 24)
2. `node_modules` lewat `pnpm install`
3. `apps/kukernet/.env`, termasuk `BETTER_AUTH_SECRET` acak
4. Postgres lokal (`embedded-postgres`), kecuali sudah ada yang listen di port
   5432
5. Migrasi database

Lalu dev server menyala di port dari `PORT` di `.env` (default 3000).
`Ctrl-C` mematikan server dan Postgres.

Syarat: macOS atau Linux, koneksi internet saat pertama kali jalan. Docker
hanya dibutuhkan untuk benar-benar men-deploy aplikasi.

## Konfigurasi

Variabel di `apps/kukernet/.env`:

| Variabel | Fungsi |
|---|---|
| `DATABASE_URL` | Koneksi Postgres |
| `PORT` | Port dev server |
| `BETTER_AUTH_SECRET` | Secret sesi dan enkripsi. Dibuat otomatis oleh `pnpm run dev` |
| `APP_IMAGE` | Repo image aplikasi tanpa tag (Docker Hub, misal `namespace/kukernet`). Kosong berarti update dari panel nonaktif |
| `AGENT_IMAGE` | Image agent monitoring. Default `kukernet-agent:latest` |
| `TEMPLATES_BASE_URL` | Katalog template. Default `https://template.kukerjain.dev` |

Contoh lengkap ada di `apps/kukernet/.env.example`.

## Perintah lain

```bash
pnpm run test                 # test (vitest) untuk apps/kukernet
pnpm run typecheck            # typecheck semua paket
pnpm run format-and-lint      # biome
pnpm run docker:build:canary  # build image lokal kukernet:canary
```

Image agent monitoring dibangun dari root repo:

```bash
docker build -f Dockerfile.agent -t kukernet-agent .
```

## Struktur

| Path | Isi |
|---|---|
| `apps/kukernet` | Aplikasi utama: UI (TanStack Start), API tRPC, websocket, cron dan worker deploy |
| `packages/server` | Logika bersama: database (drizzle), auth, service, setup Docker/Traefik |
| `apps/agent` | Agent metrik (Go) yang dipasang di setiap server |
| `scripts` | Skrip dev lokal |
| `docs` | Dokumentasi |

## Dokumentasi

- [`docs/template-kukerjain.md`](docs/template-kukerjain.md): cara membangun
  katalog template di `template.kukerjain.dev`
- [`rombak.md`](rombak.md): rencana rombak dan keputusan yang sudah diambil
