# KukerNet

Platform self-hosted untuk men-deploy aplikasi, database dan Docker Compose,
lengkap dengan domain, SSL (Traefik), backup, monitoring, SSO, SCIM, custom
role, audit log dan whitelabeling. Berbasis Dokploy (Apache-2.0, atribusi di
[`LICENSE`](LICENSE) dan [`NOTICE`](NOTICE)), ditambah dua modul bisnis
owner-only: **KukerKey** (dashboard router AI sendiri: provider, model,
monitor uptime, users, saldo, paket, marketing, log) dan **KukerHub**
(pelanggan, layanan, domain, tagihan QRIS, kuota). Live di
`net.kukerjain.dev`, versi v1.2.9.

## Struktur menu

Sidebar diringkas per 26 Desember 2026 (plan:
[`docs/plan-audit-sidebar.md`](docs/plan-audit-sidebar.md)):

- **KukerNet** (6): Home (Overview jadi tab), Projects, KukerKey, KukerHub,
  Monitoring, Server (Docker, Requests, Traefik, Sandboxes, Schedules).
- **KukerKey** (13 baris): Ringkasan bertab Pemakaian dan Margin; Routing AI
  (Kelola Provider, Kelola Model, Monitor Model); Pelanggan (Users, Virtual
  Keys, Pembayaran, Tiket Support, Marketing bertab Kupon, Paket Token, Token
  gratis, Pengumuman, Afiliasi); Sistem (Request Logs, System Logs, Pengaturan
  bertab Umum, Payment provider, Kunci Admin API); Developer bertab
  Playground, Dokumentasi API, Integrations.
- **KukerHub** (6 baris, berikon): Ringkasan; Pelanggan (Pelanggan, Support);
  Layanan (Layanan bertab Domain dan Kuota, Paket); Tagihan bertab QRIS
  Sumopod.
- **Settings** (5): Profile, Anggota, Server, Integrasi, Lainnya.

Tidak ada halaman dihapus; slug lama (`?section=...`) tetap membuka halaman
yang sama.

## Instal di server

Server Linux kosong (Ubuntu/Debian), port 80, 443 dan 3000 terbuka:

```bash
curl -fsSL https://raw.githubusercontent.com/ranupaners-arch/kukernet-install/main/install.sh | sudo bash
```

Lalu buka `http://<ip-server>:3000` dan buat akun owner. Update berikutnya
bisa dari panel (Settings → Web Server), atau
`... | sudo bash -s update`. Hapus total: `... | sudo bash -s uninstall --yes`.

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
| `APP_IMAGE` | Repo image aplikasi tanpa tag, misal `ghcr.io/ranupaners-arch/kukernet`. Kosong berarti update dari panel nonaktif |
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
- [`docs/expand.md`](docs/expand.md) dan
  [`docs/logic-modul-komersial.md`](docs/logic-modul-komersial.md): rencana
  modul hosting komersial
- [`docs/audit-fase0.md`](docs/audit-fase0.md): audit kode untuk modul itu

## Rilis

Naikkan `version` di `apps/kukernet/package.json`, commit, lalu
`git tag vX.Y.Z && git push origin vX.Y.Z`. Workflow `release.yml` membangun
image `ghcr.io/ranupaners-arch/kukernet` dan `kukernet-agent`.

## Lisensi

Apache License 2.0, lihat [`LICENSE`](LICENSE) dan [`NOTICE`](NOTICE).
Laporan celah keamanan: lihat [`SECURITY.md`](SECURITY.md).
