# Plan Audit Sidebar KukerNet

Tanggal: 26 Desember 2026. Status: selesai diimplementasikan di v1.2.9 (semua tahap, belum deploy).
Sumber: `apps/kukernet/src/components/layouts/side.tsx` (v1.2.8, commit 7717088),
`apps/kukernet/src/lib/kuker-sections.ts`, renderer section KukerKey/KukerHub.
Tujuan Ranupane: menu tidak banyak, tidak membingungkan, pola SumoRouter
(Routing AI / Pelanggan / Sistem).

## 1. Inventaris saat ini

### KukerNet (grup Home) — 11 item tingkat atas

Home, Projects, Overview, Monitoring, KukerKey (collapsible),
KukerHub (collapsible), Schedules, Sandboxes, Traefik File System,
Docker, Requests.

### KukerKey — 19 section, 22 baris menu, 5 label grup

| Grup | Item |
|---|---|
| Ringkasan | Ringkasan, Dokumentasi API, Integrations, Playground |
| Insight | Pemakaian dan Margin, Request Logs |
| Routing AI | Kelola Provider, Kelola Model, Monitor Model |
| Pelanggan | Users, Virtual Keys, Pembayaran, Tiket Support, Marketing |
| Marketing (submenu) | Kupon, Paket Token, Token gratis, Pengumuman, Afiliasi |
| Sistem | System Logs, Payment provider, Pengaturan |

### KukerHub — 9 item, tanpa ikon, tanpa grup

Ringkasan, Pelanggan, Paket, Layanan, Domain, Tagihan,
Kuota dan Pemakaian, Support, QRIS Sumopod.

### Settings — 20 item

Web Server, Profile, Sessions, Remote Servers, Deployments, Users,
Audit Logs, SSH Keys, AI, Tags, Git, Registry, Logs & Metrics, Secrets,
DNS Providers, S3 Destinations, Certificates, Notifications, SSO,
Whitelabeling. Ditambah grup Extra: Documentation, Support (link luar).

### Total

Semua terbuka: ±70 baris (9 tunggal + KukerKey 28 termasuk label grup +
KukerHub 10 + Settings 20 + Extra 2). Itu sebabnya terasa banyak:
tiga produk (KukerNet, KukerKey, KukerHub) dan 20 menu bawaan Dokploy
tampil setara di satu sidebar.

## 2. Temuan: duplikat, tumpang tindih, membingungkan

1. **Marketing empat item satu halaman.** Kupon, Pengumuman, Afiliasi, dan
   induk Marketing semuanya `section=marketing` tanpa parameter tab.
   Klik yang mana pun membuka halaman yang sama persis, dan status aktif
   menyala bersamaan. Ini duplikat murni.
2. **Nama dan slug tertukar.** Slug `pengaturan-sistem` berlabel
   "Payment provider", slug `pengaturan` berlabel "Pengaturan" tetapi
   isinya form kunci Admin API. Orang mencari pengaturan pembayaran dan
   pengaturan umum akan salah klik.
3. **Lima pintu ringkasan.** Home, Overview, Monitoring, Ringkasan
   KukerKey, Ringkasan KukerHub. Home dan Overview isinya beririsan.
4. **Tujuh menu berbau log/monitor.** Monitoring, Monitor Model, Requests,
   Request Logs, System Logs, Audit Logs, Logs & Metrics. "Requests"
   (Traefik) vs "Request Logs" (KukerKey) paling mudah tertukar.
5. **Pembayaran tersebar empat tempat.** Pembayaran (KukerKey), Payment
   provider (KukerKey), Tagihan (KukerHub), QRIS Sumopod (KukerHub).
6. **Paket dan kuota dobel antar produk.** Paket Token vs Paket,
   Token gratis/Kuota Gratis vs Kuota dan Pemakaian. Wajar beda produk,
   tapi labelnya tidak membedakan.
7. **Users tiga kali.** Users (Settings, anggota KukerNet), Users
   (KukerKey, pelanggan API), Pelanggan (KukerHub).
8. **Support tiga kali.** Tiket Support, Support KukerHub, Support link
   luar di Extra.
9. **Dokumentasi tiga kali.** Dokumentasi API, Integrations,
   Documentation link luar. Ditambah Playground: empat item developer
   yang jarang dibuka harian, memakan grup teratas KukerKey.
10. **Pemakaian dan Margin beririsan Ringkasan.** Grafik traffic dan
    margin yang sama tampil di dua section. Slug `usage-margin` bahkan
    tidak punya cabang renderer sendiri, jatuh ke default `UsageSection`.
11. **KukerHub tanpa ikon dan tanpa grup**, beda perlakuan dari KukerKey.
12. **Menu infra Dokploy jarang dipakai** untuk kerja harian bisnis:
    Schedules, Sandboxes, Traefik File System, Docker, Requests, dan di
    Settings: SSO, Whitelabeling, AI, Tags, Registry, Secrets,
    DNS Providers, S3 Destinations, Certificates, Logs & Metrics.
    Tetap perlu ada, tidak perlu setara menu bisnis.

## 3. Usulan struktur baru

Prinsip: yang dibuka harian di atas dan sedikit; yang jarang masuk tab
di dalam halaman atau grup collapsible; tidak ada halaman dihapus,
hanya pintu masuknya yang digabung. Slug lama tetap hidup lewat
`resolveKukerKeySection` dan pemetaan sejenis untuk KukerHub.

### KukerNet — 11 menjadi 6

```
Home            (Overview jadi tab di Home)
Projects
KukerKey        (collapsible, struktur di bawah)
KukerHub        (collapsible, struktur di bawah)
Monitoring
Server          (collapsible: Docker, Requests, Traefik File System,
                 Sandboxes, Schedules)
```

Alasan: Home/Overview satu pintu. Lima menu infra jadi satu grup
"Server", tetap satu klik lebih jauh tapi tidak memenuhi sidebar.

### KukerKey — 22 baris + 5 label menjadi 13 baris + 4 label

```
Ringkasan                     (tab: Ringkasan | Pemakaian dan Margin)
Routing AI
  Kelola Provider
  Kelola Model
  Monitor Model
Pelanggan
  Users
  Virtual Keys
  Pembayaran
  Tiket Support
  Marketing                   (tab: Kupon | Paket Token | Token gratis
                               | Pengumuman | Afiliasi)
Sistem
  Request Logs
  System Logs
  Pengaturan                  (tab: Umum | Payment provider | Kunci Admin API)
Developer                     (tab: Playground | Dokumentasi API | Integrations)
```

Penggabungan dan alasannya:

- Pemakaian dan Margin jadi tab Ringkasan: grafiknya sama, satu tempat
  melihat uang dan traffic. Grup "Insight" hilang.
- Marketing satu item dengan tab sungguhan (`section=marketing&tab=kupon`
  dst): menghilangkan duplikat empat item satu halaman, submenu tanpa
  ikon hilang. Paket Token dan Token gratis tetap di Marketing sesuai
  pola SumoRouter, tapi sebagai tab yang benar-benar berbeda.
- Pengaturan satu item tiga tab: nama kembali jujur, Payment provider
  dan kunci Admin API tidak lagi menyamar. Grup Sistem tinggal 3 item.
- Dokumentasi, Integrations, Playground jadi satu item Developer di
  bawah: tetap ada untuk uji dan rujukan, tidak memimpin sidebar.
- Request Logs pindah ke Sistem: log berkumpul dengan System Logs,
  sejajar pola SumoRouter.

### KukerHub — 9 menjadi 6, berikon, bergrup

```
Ringkasan
Pelanggan
  Pelanggan
  Support
Layanan
  Layanan                     (tab: Layanan | Domain | Kuota dan Pemakaian)
  Paket
Tagihan                       (tab: Tagihan | QRIS Sumopod)
```

Alasan: Domain dan Kuota adalah atribut layanan, bukan produk sendiri.
QRIS adalah cara bayar tagihan, duduk di Tagihan. Support dekat
Pelanggan. Ikon Lucide disamakan dengan KukerKey.

### Settings — 20 menjadi 5 + 1 grup

```
Profile                       (tab: Profile | Sessions)
Users                         (anggota KukerNet, label diganti "Anggota")
Server                        (tab/grup: Web Server, Remote Servers,
                               Deployments, SSH Keys, Certificates,
                               DNS Providers)
Integrasi                     (Git, Registry, S3 Destinations,
                               Notifications, Secrets, Logs & Metrics, AI)
Lainnya                       (collapsible tertutup: Tags, SSO,
                               Whitelabeling, Audit Logs)
```

Alasan: yang disentuh hanya saat setup masuk grup, bukan baris setara.
"Users" Settings diganti "Anggota" agar tidak tertukar Users KukerKey.
Extra Documentation/Support tetap di bawah, kecil.

### Ringkasan jumlah

| Bagian | Sebelum | Sesudah |
|---|---|---|
| KukerNet tingkat atas | 11 | 6 |
| KukerKey baris + label | 22 + 5 | 13 + 4 |
| KukerHub baris | 9 | 6 + 3 label |
| Settings baris | 20 | 5 |
| Total semua terbuka | ±70 | ±41 |

Yang terlihat tanpa membuka collapsible turun lebih jauh lagi, karena
KukerKey, KukerHub, Server, dan Lainnya tertutup secara default kecuali
yang sedang aktif (perilaku sekarang sudah begitu).

## 4. Tahapan pengerjaan yang disarankan

1. **Tahap 1, tanpa menghapus route:** tambah parameter tab untuk
   Marketing, Ringkasan, Pengaturan, Developer, dan tab KukerHub;
   susun ulang `kukerKeyNavItems`, `kukerHubNavItems`, dan MENU di
   `side.tsx`; ikon KukerHub. Slug lama dipetakan:
   `usage-margin` ke Ringkasan tab margin, `paket` dan `kuota-gratis`
   ke Marketing tab terkait, `pengaturan-sistem` ke Pengaturan tab
   payment, `dokumentasi`/`integrasi`/`playground` ke Developer.
2. **Tahap 2:** grup Server dan pengelompokan Settings, label Anggota.
   Ini menyentuh menu bawaan Dokploy, kerjakan terpisah agar mudah
   di-rollback.
3. **Verifikasi tiap tahap:** screenshot sidebar desktop dan mobile,
   klik semua item, pastikan status aktif tunggal, bookmark slug lama
   tetap membuka halaman yang benar.

## 5. Risiko

- **Bookmark dan tautan lama** (`?section=...`): aman selama pemetaan
  slug lama dipertahankan, pola `resolveKukerKeySection` sudah ada.
- **Status aktif ganda** bila tab tidak ikut dihitung di `isActiveRoute`;
  harus diperluas menerima parameter tab.
- **Konflik merge upstream Dokploy** di `side.tsx` membesar bila MENU
  bawaan diubah banyak; tahap 2 dipisah untuk itu.
- **Izin/role:** item KukerKey/KukerHub owner-only dan Settings
  ter-gate permission; pengelompokan tidak boleh melonggarkan gate,
  grup tampil bila minimal satu anak lolos.
- **Kebiasaan:** menu yang pindah satu klik lebih dalam (infra, Settings
  jarang) terasa lebih jauh; diterima demi sidebar pendek, dan
  pencarian perintah (search-command) tetap jalan pintasnya.
- **Mobile:** sidebar lebih pendek justru membantu; tetap wajib cek
  viewport sempit karena cek sebelumnya baru desktop.
