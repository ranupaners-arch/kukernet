# Peta Dashboard Admin KukerKey dan Celah KukerNet

Sumber: pemetaan dashboard admin KukerKey (SumoRouter) 26 Desember 2026,
perintah Ranupane "pelajari semua fitur dan docs yang ada, terapkan di
kukerkey di kukernet". Dokumen ini acuan supaya pemetaan tidak hilang dan
tahap pembangunan berikutnya tidak mengulang pemetaan.

## Struktur dashboard admin, 27 area

Sidebar Ringkasan: Quick Start, Integrations, Usage, Kuota Token Gratis,
Paket Token. Build: Dokumentasi API, Playground, API Keys, Models.
Akun: Tagihan, Pengaturan Akun, Afiliasi, Bantuan. Insight: Laporan,
Usage Analytics, Request Logs. Routing AI: Kelola Provider, Kelola
Model, Monitor Model. Pelanggan: Users, Virtual Keys, Pembayaran, Tiket
Support, Marketing. Sistem: System Logs, Payment provider, Pengaturan.

Detail tiap area:

- Quick Start: saldo, API keys, pemakaian 30 hari, grafik harian,
  langkah buat key, uji curl, pasang di tools, endpoint OpenAI `/v1`
  dan Anthropic root, model populer harga per 1M token.
- Integrations: 18 integrasi. Coding agent OpenCode, Claude Code, Codex,
  Cursor, Cline, Roo Code, Kilo Code, Continue, Aider, Windsurf, Zed,
  Gemini CLI; chat Open WebUI, LibreChat, n8n, LangChain; SDK OpenAI
  dan Anthropic. Tiap integrasi langkah bernomor dan blok konfigurasi
  yang bisa disalin.
- Usage: rentang 7/30/90 hari, biaya, request, token, per model, per
  API key, request terakhir.
- Kuota Token Gratis: sisa, terpakai, reset, riwayat klaim, redeem
  kode, klaim sekali per hari tidak terakumulasi.
- Paket Token user: paket aktif, katalog, riwayat, token paket dipakai
  sebelum saldo.
- Dokumentasi API: base OpenAI `https://api.kukerjain.dev/v1` dan
  Anthropic root, Bearer dan `x-api-key`, endpoint chat/completions,
  responses, messages, models, embeddings, images/generations,
  audio/transcriptions, usage/balance, format response dan streaming
  SSE, error 401/402/429/404, contoh curl Python JavaScript, tool
  calling, vision, JSON mode, reasoning, penagihan per token dan cache,
  rate limit.
- Playground: pilih model dan key, temperature, max tokens, system
  prompt, chat, token dan biaya per balasan.
- API Keys: nama, key ter-mask, status, terakhir dipakai, limit kredit,
  periode budget, model diizinkan, kedaluwarsa, allowlist IP, RPM, TPM,
  key utuh tampil sekali.
- Models: 77 model, cari, filter gratis, provider, konteks, harga input
  output per 1M, kemampuan vision tools reasoning, salin ID.
- Tagihan: saldo IDR USD, kurs, riwayat, top up QRIS VA e-wallet,
  kupon.
- Pengaturan Akun: profil, password, 2FA, sesi, notifikasi, hapus akun.
- Afiliasi: link referral, statistik, komisi, pencairan.
- Bantuan: FAQ, tiket saya, form tiket kategori prioritas subjek pesan
  lampiran.
- Laporan admin: pendapatan, user baru aktif, request, token, biaya
  provider, margin, grafik, model dan user teratas.
- Usage Analytics: filter tanggal timezone, pendapatan biaya margin,
  per model provider user.
- Request Logs: waktu user key model provider status token biaya user
  provider latensi IP, filter, auto-refresh, detail routing fallback
  dan error.
- Kelola Provider: nama base URL protokol jumlah key kesehatan model
  prioritas bobot, uji koneksi, routing fallback health check, form
  header kustom timeout.
- Kelola Model: 77 model, harga input output cache, markup, sinkron
  provider, markup massal, tab Fallback dan Retry, tab Custom Error.
- Monitor Model: status online degraded down, latensi, keberhasilan,
  probe.
- Users: statistik, cari, filter, saldo, top up, pemakaian, keys,
  detail user tab top up keys request aktivitas, tambah kurangi saldo,
  nonaktifkan, reset password, buat key.
- Virtual Keys: key terkelola admin, pemilik, limit, terpakai, model,
  kedaluwarsa.
- Pembayaran: statistik, filter, invoice user jenis metode jumlah biaya
  status, detail gateway, tandai lunas manual, cek status.
- Tiket Support admin: statistik, filter, thread, catatan internal,
  status prioritas assignee.
- Marketing: Kupon, Paket Token admin, Token gratis dan kode redeem,
  Pengumuman, Afiliasi admin.
- System Logs: audit admin, payment webhook, system logs, audit logs,
  proses ulang webhook.
- Payment provider: provider gateway sandbox production, kredensial
  ter-mask, webhook URL, channel QRIS VA e-wallet biaya dan batas, kurs
  USD IDR, minimum maksimum top up, kedaluwarsa invoice.
- Pengaturan 9 tab: Umum, Metode login termasuk Turnstile yang
  dimatikan 26 Desember 2026 atas perintah Ranupane, Email SMTP dan
  template, Support, Rate limit, Headless, Log, Tools, Admin API dan
  MCP.

Pola UI: kartu statistik, filter dan pencarian, tabel berpaginasi,
dialog form, toggle status, toast. Harga per 1M token, saldo IDR USD,
penagihan usage.

## Audit KukerNet sebelum tahap pertama

Sudah ada, owner-only, read-only dari Admin API: Ringkasan, Pengguna,
Model & Harga, Pembayaran, Pemakaian dan Margin, Kunci Admin API.
Form kunci Admin API kosong menunggu paste Ranupane; tanpa kunci data
tidak tampil, dan itu disengaja.

## Endpoint Admin API yang terbukti ada

Terdokumentasi: users, payments, models, analytics, audit, settings
ai/payment/auth/branding/email, users/{id}/topups|keys|requests|activity.

Ditemukan lewat probe GET read-only 26 Desember 2026, belum
terdokumentasi di connector: `/providers`, `/packages`, `/coupons`,
`/announcements`, `/tickets`, `/affiliates`, `/virtual-keys`, `/logs`,
`/settings/support`, `/settings/headless`. Semua menjawab 200 dengan
data asli. Bentuk field tercatat di router `kukerkey.ts`.

Tidak ada, 404 saat diprobe: `/keys`, `/request-logs`, `/requests`,
`/marketing`, `/free-quota`, `/quota`, `/monitor`, `/health`,
`/free-tokens`, `/redeem-codes`, `/settings/general`,
`/settings/rate-limit`, `/settings/log`, `/settings/tools`,
`/settings/admin-api`, `/webhooks`, `/payment-providers`.

## Daftar celah

Bisa langsung dibangun dari Admin API, read-only:

- Laporan dan Usage Analytics dari `/analytics` (sebagian sudah ada).
- Users dari `/users`, detail per user dari sub-endpoint-nya.
- Virtual Keys dari `/virtual-keys`, key hanya prefix ter-mask.
- Kelola Provider, tampilan dari `/providers`, kredensial ter-mask.
- Kelola Model, tampilan dari `/models`.
- Request Logs dari `/logs`.
- Pembayaran dari `/payments`.
- Tiket Support dari `/tickets`.
- Marketing dari `/coupons`, `/packages`, `/announcements`,
  `/affiliates`.
- System Logs dari `/audit`.
- Payment provider dan Pengaturan, tampilan dari `/settings/*`,
  kredensial hanya hint ter-mask.
- Dokumentasi API dan Integrations, konten statis base
  `api.kukerjain.dev`.

Butuh endpoint yang belum ada atau belum terbukti:

- Kuota Token Gratis dan kode redeem, tidak ada endpoint admin.
- Monitor Model, tidak ada endpoint kesehatan model.
- Playground, butuh key pelanggan dan jalur chat dari KukerNet,
  keputusan keamanan tersendiri.
- Quick Start, Usage, API Keys, Tagihan, Pengaturan Akun, Afiliasi,
  Bantuan versi pelanggan adalah halaman akun pelanggan, bukan admin;
  di KukerNet hanya ringkasan adminnya yang relevan.
- Tulis: ubah harga model, markup, sinkron, status user, kredit saldo,
  buat key, tandai lunas, balas tiket, ubah pengaturan. Endpoint tulis
  sebagian ada, tetapi tahap pertama read-only; tiap tulis butuh
  perintah Ranupane untuk perubahan persis itu.

Tetap di dashboard SumoRouter untuk sekarang:

- Pengelolaan paket dan kuota gratis sisi pelanggan.
- Pembuatan Admin API key dan 2FA.
- Semua tulis yang belum diperintah.

## Tahap pertama, 26 Desember 2026

Menu KukerKey diperluas meniru struktur dashboard. Halaman yang
datanya tersedia dari Admin API berfungsi read-only: Ringkasan,
Pengguna, Model & Harga, Provider, Virtual Keys, Paket Token,
Pembayaran, Pemakaian dan Margin, Request Logs, Tiket Support,
Marketing, System Logs, Pengaturan Sistem. Dokumentasi API dan
Integrations konten statis lengkap. Halaman tanpa data dibuat kerangka
jujur bertanda belum tersambung: Kuota Gratis, Monitor Model,
Playground. Tidak ada data palsu. Belum deploy dan belum push,
menunggu perintah Ranupane.

## Arah baru 26 Desember 2026: adapter sendiri

Ranupane memutuskan tanpa ketergantungan dashboard dan saldo ke
SumoRouter. Dashboard KukerKey di KukerNet membaca dan menulis ke adapter
router sendiri (foundation `kukernet-business-foundation`, dokumen
`docs/dashboard-adapter-sendiri.md`): user, saldo, ledger, paket, kuota
gratis, harga jual markup sendiri, kupon, pengumuman, tiket, pembayaran,
log, analytics, monitor, playground, audit, keamanan. Sumopod hanya satu
upstream model lewat AxonHub plus provider lain yang disiapkan dari daftar
`/providers` KukerKey (11 provider; Experiential dan lainnya menunggu key
provider, tidak diklaim tersambung). QRIS Sumopod tetap pembayaran.
Admin API SumoRouter hanya fallback baca-saja berlabel legacy dan sumber
katalog modal saat sinkron. BazaarLink tanpa persetujuan tertulis resale
dan gemini-app2api dilarang. Belum deploy; gerbang server tujuan ada di
dokumen foundation tersebut.
