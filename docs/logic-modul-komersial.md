# Logic Modul Komersial KukerNet Hosting

Dokumen logic siap implementasi untuk modul komersial native di fork Dokploy KukerNet.
Disusun 18 Desember 2026. Status: desain, belum ada kode yang dibangun.

## 0. Ringkasan keputusan

- **Jalur utama: modul native di fork KukerNet** (TypeScript, satu dashboard), bukan pasang
  Paymenter terpisah. Paymenter terpisah lebih cepat jadi, tapi customer punya dua dashboard
  dan VPS 2 core / 8 GB menanggung PHP + MariaDB + Redis tambahan.
- Logic yang ditiru, bukan kode yang ditempel:
  - **Paymenter** (MIT, Laravel): lifecycle billing hosting — product → plan → price,
    invoice berulang, cron harian, suspend overdue, terminate, job provisioning
    create/suspend/unsuspend/terminate/upgrade.
  - **Tsuru** (BSD-3): quota reserve/release — reservasi sebelum create resource,
    release kalau gagal, error quota exceeded yang eksplisit.
  - **Pterodactyl** (MIT): bedakan `limits` (CPU/memory/disk) dan `feature_limits`
    (database/backup/allocation); suspend menghentikan proses dan memblokir akses,
    data tetap ada.
  - **OpenMeter** (Apache-2.0): konsep entitlement — usage dihitung terus,
    entitlement menentukan boleh/tidak. Model datanya saja; stack Kafka/ClickHouse-nya
    tidak dipasang.
  - **cAdvisor + Prometheus/VictoriaMetrics** (Apache-2.0): sumber metering container.
- Target awal: **hosting privat 3–5 customer dikenal**, aplikasi ringan, billing manual
  dulu boleh, asal status subscription dan invoice tercatat di sistem. Pendaftaran publik
  dibuka hanya setelah kuota, suspend, backup, dan anti-abuse terbukti jalan.
- VPS acuan: 2 core / 8 GB RAM. Kapasitas jual realistis 3–5 customer
  (aplikasi + database sendiri) atau 5–10 aplikasi ringan. CPU bottleneck utama,
  build diantrekan satu per satu. Tidak menjanjikan SLA.

## 1. Audit schema/API — kondisi sekarang

### 1.1 Yang sudah terverifikasi di dashboard KukerNet (v1.0.1, 18 Des 2026)

Audit read-only dashboard `net.kukerjain.dev` (dulu kukernet.kukerjain.dev) menemukan:

**Sudah ada (fondasi teknis kuat):**
- Multi-organization dengan org switcher dan "Add organization".
- Users: Owner/Member, undangan email, Project Assignments per user
  (user hanya melihat project yang ditugaskan), Custom Roles dengan preset
  Viewer/Developer/Deployer/DevOps dan permission granular per area
  (Projects, Services, Domains, Environment, Deployments, Backups, Docker, Traefik,
  Servers/terminal, Sandboxes, Users, Settings).
- Custom role bisa membatasi suffix domain yang diizinkan, memblokir subdomain
  reserved, dan mewajibkan HTTPS.
- Identity verification saat sign-in, SSO (OIDC/SAML), SCIM, 2FA/passkey, session,
  audit log dengan export.
- Per-service resource limit di tab Advanced: CPU limit/reservation, memory
  limit/reservation, SHM size, ulimits, replica count, volume, network, port,
  redirect, basic-auth.
- Backup: Volume Backups per service (terjadwal + restore), Overview > Backups,
  backup database server ke S3, S3 Destinations. **Belum dikonfigurasi**:
  nol backup, tidak ada destinasi S3.
- Usage visibility parsial: hitungan Home (projects/services/deploys/status),
  Overview, disk usage Docker server-wide, Monitoring + Requests per domain.
  **Monitoring agent belum terdeploy dan request analytics belum aktif**, jadi kosong.
- Domain custom + domain acak (dadu), sertifikat/HTTPS, Git provider,
  preview deployment, cron schedule, notifikasi (Slack/Discord/Telegram/email/webhook),
  remote server, container registry, secret, DNS provider, whitelabeling, API/CLI key.

**Belum ada (lapisan komersial — isi dokumen ini):**
- Billing: tidak ada plan/paket, harga, metode pembayaran, invoice, subscription,
  trial, suspend karena tidak bayar. Edit organisasi hanya nama/logo.
- Kuota per customer/organisasi/project: tidak ada batas jumlah project, service,
  domain, total CPU/RAM, storage, bandwidth, menit build. Limit hanya per service
  dan diset manual. Customer bisa membuat resource tanpa batas selama permission-nya ada.
- Metering per customer: tidak ada CPU/RAM-hours, bandwidth, storage per tenant,
  tidak ada tampilan usage vs kuota.
- Onboarding: hanya undangan. Tidak ada signup publik, checkout, provisioning otomatis,
  tiket support (hanya link Support).
- Lifecycle/abuse: tidak ada suspend/terminate customer, kontrol abuse/spam,
  throttling bandwidth.

**Belum terverifikasi (wajib dicek di fork sebelum coding):**
- Menu infrastruktur benar-benar tersembunyi untuk role customer (butuh akun member uji).
- Permission default role Member persisnya apa.
- Whitelabeling tidak punya toggle visibilitas menu eksplisit.
- Retensi backup.
- API bisa membuat organization dan user secara programatis atau tidak.

### 1.2 Struktur upstream Dokploy yang jadi acuan

Dari struktur publik Dokploy (monorepo TypeScript, pnpm workspaces):

- `apps/dokploy/` — Next.js dashboard + tRPC API; `pages/api/` berisi trpc, auth,
  deploy webhook, provider, stripe; `pages/dashboard/` halaman terautentikasi;
  `components/dashboard/` komponen fitur (application, compose, database, docker,
  monitoring, project, organization, roles, audit-logs, sso, whitelabeling, dll);
  `components/layouts/` DashboardLayout, sidebar, user-nav.
- `packages/server/` — `@dokploy/server`, business logic bersama.
- `apps/monitoring/`, `apps/schedules/` — aplikasi pendamping.
- Database PostgreSQL via Drizzle ORM; migrasi di folder `drizzle/`.
  Aliran tipe: drizzle schema → `createInsertSchema` (drizzle-zod) →
  `apiCreateX`/`apiUpdateX` → tRPC router → `RouterInputs`/`RouterOutputs` di client.
  Modul komersial mengikuti aliran yang sama, jangan duplikasi tipe.
- Hierarki resource: **Organization → Project → Environment →**
  applications / compose / postgres|mysql|mongo|mariadb|redis / domains.
  Membuat resource butuh `environmentId`, bukan `projectId`.
- API dua lapis: REST/OpenAPI `GET|POST /api/<procedure>` (body JSON polos,
  auth header `x-api-key`) dan tRPC `GET|POST /api/trpc/<procedure>`
  (body dibungkus `{"json": ...}`). Kompatibilitas per endpoint, tidak seragam.
  Semua mutasi POST. Contoh: `project.all`, `project.one`, `project.create`,
  `application.one`, `application.create`, `application.deploy`.

Catatan: fork KukerNet bisa sudah menyimpang dari upstream (rebrand v1.0.1,
menu Sandboxes, Requests, kartu ringkasan Home). **Langkah implementasi pertama
adalah audit fork**: petakan schema Drizzle aktual (organization, user, member,
project, environment, application, compose, database, domain, deployment),
router tRPC aktual, mekanisme permission/custom role, cron/schedule yang ada,
dan cara start/stop service dipanggil dari server. Dokumen ini menulis logic
di atas nama konsep; nama tabel/kolom final mengikuti hasil audit fork.

### 1.3 Prinsip penempelan modul

1. **Satu pintu**: modul komersial hidup di schema, router, dan dashboard yang sama.
   Tidak ada panel kedua.
2. **Enforcement di server**, di semua mutation create/update resource.
   Menyembunyikan tombol di UI bukan enforcement; customer bisa bypass lewat API.
3. **Tenant = organization.** Satu customer = satu organization. Subscription,
   kuota, invoice, usage semuanya menempel ke organization, bukan user perorangan.
   User di dalam organization adalah anggota tim customer.
4. **Admin platform ≠ Owner organization.** Admin KukerNet (Ranupane) adalah
   super-admin lintas organization; Owner adalah pemilik organization customer.
   Jangan campur dua konsep ini di permission.
5. **Semua transisi status tercatat** di audit log + tabel event billing,
   supaya sengketa "saya sudah bayar tapi mati" bisa ditelusuri.
6. **Idempotency di mana-mana**: webhook pembayaran, job suspend/terminate,
   provisioning. Callback dobel tidak boleh mengaktifkan dua kali.

## 2. Model data

Tabel baru, semua dengan `id` (text/uuid mengikuti konvensi fork), `createdAt`,
`updatedAt`. Uang disimpan sebagai integer rupiah (`amountIdr`), tidak ada float
untuk uang. Waktu disimpan UTC, ditampilkan WIB.

### 2.1 `plans`
Paket yang dijual admin.

| Kolom | Tipe | Catatan |
|---|---|---|
| `name` | text | mis. Starter, Basic, Pro Kecil |
| `slug` | text unik | |
| `description` | text | |
| `priceIdr` | integer | harga per periode |
| `periodDays` | integer | 30 untuk bulanan |
| `isActive` | boolean | plan nonaktif tidak bisa dibeli baru, subscription lama tetap jalan |
| `sortOrder` | integer | urutan tampil |

### 2.2 `plan_entitlements`
Batas paket, satu baris per plan (atau kolom JSON terstruktur; baris terpisah
lebih gampang di-query dan diubah). Mengikuti pemisahan Pterodactyl:
resource limits vs feature limits.

Resource limits (total per organization):
- `maxCpuMilli` — total CPU semua service, mis. 500 = 0,5 core.
- `maxMemoryMb` — total RAM semua service.
- `maxDiskMb` — total volume + database.
- `maxBandwidthGbPerPeriod` — kuota transfer per periode billing.

Feature limits (jumlah):
- `maxProjects`, `maxServices` (application + compose), `maxDatabases`,
  `maxDomains`, `maxBackups` (jadwal backup aktif), `maxEnvironmentsPerProject`,
  `maxMembers`, `maxConcurrentBuilds` (awal: 1 untuk semua),
  `buildMinutesPerPeriod`, `logRetentionDays`, `backupRetentionDays`.

Nilai `-1` = unlimited (hanya untuk plan internal admin). `0` = tidak boleh.

Contoh plan awal untuk VPS 2 core / 8 GB (angka awal, wajib divalidasi hasil ukur):

| Plan | Harga acuan | Service | Database | RAM total | CPU total | Disk |
|---|---|---|---|---|---|---|
| Starter | tentukan | 1 aplikasi ringan | 1 kecil | 512 MB | 250m | 2 GB |
| Basic | tentukan | 2 aplikasi | 1 | 1 GB | 500m | 5 GB |
| Pro Kecil | tentukan | 3–4 service | 2 | 2 GB | 1000m | 10 GB |

Harga tidak ditetapkan dokumen ini; itu keputusan bisnis Ranupane.
Patokan: biaya VPS Rp90.000/bulan, 3–5 customer harus menutup biaya + margin.

### 2.3 `subscriptions`
Satu organization maksimal satu subscription aktif (riwayat lama tetap disimpan).

| Kolom | Tipe | Catatan |
|---|---|---|
| `organizationId` | FK | |
| `planId` | FK | |
| `status` | enum | `trial`, `active`, `past_due`, `suspended`, `cancelled`, `terminated` |
| `currentPeriodStart`, `currentPeriodEnd` | timestamp | |
| `trialEndsAt` | timestamp nullable | |
| `graceEndsAt` | timestamp nullable | akhir masa tenggang past_due |
| `suspendedAt`, `suspendReason` | | `nonpayment`, `abuse`, `admin`, `customer_request` |
| `cancelAtPeriodEnd` | boolean | |
| `priceIdrSnapshot` | integer | harga terkunci saat beli; perubahan harga plan tidak mengubah subscription berjalan sampai renewal berikutnya disetujui |
| `entitlementsSnapshot` | jsonb | salinan entitlement saat periode berjalan, supaya edit plan tidak diam-diam mengubah hak customer di tengah periode |

### 2.4 `invoices` dan `invoice_items`
Mengikuti Paymenter: invoice punya item, pembayaran tercatat sebagai transaksi.

`invoices`: `organizationId`, `subscriptionId`, `number` (unik, mis.
`KKN-202612-0001`), `status` (`draft`, `pending`, `paid`, `overdue`,
`cancelled`, `refunded`), `subtotalIdr`, `discountIdr`, `totalIdr`,
`dueAt`, `paidAt`, `periodStart`, `periodEnd`, `kind`
(`initial`, `renewal`, `upgrade`, `addon`, `manual`).

`invoice_items`: `invoiceId`, `description`, `quantity`, `unitPriceIdr`,
`amountIdr`, `referenceType` + `referenceId` (subscription/upgrade).

Aturan: satu invoice renewal pending per subscription per periode
(unique constraint parsial) — cron yang jalan dua kali tidak membuat invoice dobel.

### 2.5 `payments`
`invoiceId`, `provider` (`manual`, `midtrans`, `tripay`, …),
`providerReference` (order id / transaction id provider, unik),
`method` (`qris`, `transfer`, `ewallet`, …), `amountIdr`,
`status` (`pending`, `settled`, `failed`, `expired`, `refunded`),
`rawPayload` jsonb (payload webhook terakhir, untuk audit; jangan simpan secret),
`settledAt`.

Unique `providerReference` adalah kunci idempotency webhook.

### 2.6 `quota_reservations`
Reservasi sementara pola Tsuru.

| Kolom | Catatan |
|---|---|
| `organizationId` | |
| `resourceKind` | `project`, `service`, `database`, `domain`, `backup`, `cpu`, `memory`, `disk` |
| `amount` | jumlah yang direservasi (count, milli-CPU, MB) |
| `status` | `held`, `committed`, `released`, `expired` |
| `expiresAt` | reservasi basi otomatis dilepas job pembersih |
| `referenceId` | id resource hasil create, diisi saat commit |

### 2.7 `usage_daily`
Agregasi metering per hari, hasil job dari cAdvisor/Traefik/deployment.

`organizationId`, `serviceKind`, `serviceId`, `date`,
`cpuSeconds`, `memoryMbHours`, `networkRxBytes`, `networkTxBytes`,
`diskMb` (snapshot), `buildSeconds`, `requestCount`, `errorCount`.
Unique `(organizationId, serviceId, date)`, upsert.

### 2.8 `subscription_events`
Jejak audit lifecycle: `subscriptionId`, `event`
(`created`, `invoice_issued`, `payment_settled`, `activated`, `past_due`,
`suspended`, `unsuspended`, `plan_changed`, `cancelled`, `terminated`,
`quota_exceeded`, `admin_override`), `actor` (`system`, `admin:<id>`,
`customer:<id>`, `webhook:<provider>`), `detail` jsonb, `createdAt`.

### 2.9 `service_suspension_snapshots`
Sebelum suspend, catat status tiap service supaya unsuspend hanya menyalakan
yang sebelumnya running.

`subscriptionId`, `serviceKind`, `serviceId`, `wasRunning` boolean,
`stoppedAt`, `restoredAt` nullable.

### 2.10 `provisioning_jobs` (atau pakai queue yang sudah ada)
Dokploy memakai BullMQ. Job komersial menumpang queue yang sama bila memungkinkan:
`kind` (`provision`, `suspend`, `unsuspend`, `terminate`, `upgrade`),
`subscriptionId`, `status`, `attempts`, `lastError`, `idempotencyKey` unik.
Kalau queue existing tidak cocok, tabel ini jadi antrean sederhana yang
diproses cron/worker. Job harus aman diulang (idempotent).

## 3. Quota — pola reserve/release (Tsuru)

### 3.1 Apa yang dihitung

Usage saat ini dihitung dari database KukerNet, bukan dari metering:
jumlah project, service (application + compose), database, domain, jadwal backup,
anggota, dan **jumlah limit** CPU/RAM/disk yang dipasang di semua service
(tab Advanced). Yang dibatasi adalah limit yang dijanjikan, bukan pemakaian
aktual sesaat — itu yang membuat VPS tidak overcommit. Metering (bagian 6)
untuk visibilitas dan bandwidth, bukan untuk admission control awal.

Service yang stopped/suspended tetap dihitung kuotanya (resource-nya masih
dipesan), kecuali admin memutuskan lain. Ini harus tertulis di syarat layanan.

### 3.2 Alur reserve → create → commit/release

Semua mutation create yang mengonsumsi kuota melewati pembungkus yang sama:

```
async function withQuota(orgId, demands, createFn):
  reservation = reserveQuota(orgId, demands)   # transaksi DB, lock baris subscription/org
  try:
    resource = createFn()                       # create asli Dokploy
    commitReservation(reservation, resource.id)
    return resource
  catch error:
    releaseReservation(reservation)
    throw error
```

`reserveQuota` dalam satu transaksi:
1. Ambil subscription aktif organization; tidak ada / status `suspended` /
   `terminated` → tolak `SUBSCRIPTION_INACTIVE`.
2. Hitung usage sekarang + reservasi `held` yang belum kedaluwarsa.
3. Untuk tiap demand: `usage + held + demand <= entitlement`?
   Tidak → tolak `QUOTA_EXCEEDED` dengan detail
   `{ resource, limit, used, requested }` supaya UI bisa menampilkan
   "RAM paket Basic 1 GB, terpakai 768 MB, permintaan 512 MB".
4. Tulis baris `quota_reservations` status `held`, `expiresAt = now + 10 menit`.

Locking: `SELECT ... FOR UPDATE` pada baris subscription (atau advisory lock
per organization) selama transaksi reserve. Ini yang mencegah dua request
barengan sama-sama lolos di batas terakhir — inti pelajaran Tsuru.

Commit: reservasi jadi `committed` + `referenceId`. Setelah commit, usage
dihitung dari resource aslinya, reservasi committed tidak dihitung dobel
(abaikan committed saat menghitung held; atau hapus barisnya setelah commit —
pilih satu, konsisten).

Release: hapus/tandai `released`. Job pembersih tiap 5 menit melepas
reservasi `held` yang lewat `expiresAt` (proses create mati di tengah).

### 3.3 Titik enforcement

Wajib dipasang di mutation server berikut (nama final mengikuti audit fork):

- `project.create`, `environment.create`
- `application.create`, `compose.create`
- create database semua jenis (postgres/mysql/mariadb/mongo/redis/libsql)
- `domain.create` (termasuk domain acak dadu — tetap dihitung)
- create jadwal backup / volume backup
- undang anggota organization
- update limit service di Advanced (naikkan CPU/RAM/replica = demand selisihnya;
  replica mengalikan limit per replica)
- deploy/redeploy saat `past_due`/`suspended` (bagian 5)
- preview deployment (mengonsumsi service + build; hitung sebagai service sementara
  atau batasi jumlahnya terpisah)

Update yang menurunkan limit tidak butuh reservasi. Hapus resource otomatis
membebaskan kuota karena usage dihitung dari resource yang ada.

### 3.4 Downgrade dan kuota menyusut

Kalau plan turun atau entitlement diperkecil di bawah usage sekarang
(Tsuru mengizinkan keadaan ini): resource yang sudah ada **tidak dimatikan
paksa**, tapi create baru ditolak sampai usage di bawah limit, dan dashboard
menampilkan peringatan "pemakaian melebihi paket". Downgrade berlaku periode
berikutnya (bagian 4.5) supaya keadaan ini jarang terjadi.

### 3.5 Build queue

`maxConcurrentBuilds = 1` per organization dan **antrean build global 1**
di VPS sekarang. Deploy yang mengantre menampilkan status antre, bukan gagal.
Build minutes dicatat dari riwayat deployment untuk kuota
`buildMinutesPerPeriod`; melewati kuota = deploy baru ditolak sampai periode
berikutnya atau upgrade (bukan overage berbayar di tahap awal).

## 4. Billing — lifecycle Paymenter

### 4.1 State machine subscription

```
            bayar invoice awal
  (order) ───────────────────► active ──invoice renewal terbit──► active
      │                          │  ▲                                │
      │ invoice awal             │  │ bayar                        │ lewat dueAt
      │ tidak dibayar            │  │                                ▼
      ▼                          │  └────────────── past_due ◄───────┘
  cancelled                      │                     │ lewat graceEndsAt
                                 │                     ▼
                                 │                 suspended
                                 │                     │ bayar invoice
                                 │                     ├────────► active (unsuspend)
                                 │                     │ lewat retensi
                                 │                     ▼
                                 └─ cancel ─► cancelled ─► terminated (data dihapus)
```

Status tambahan: `trial` sebelum pembayaran pertama bila trial dibuka
(awal: tanpa trial publik; trial hanya pemberian admin).

### 4.2 Cron harian billing

Meniru `CronJob` Paymenter, jalan sekali sehari (mis. 01:00 WIB) + aman
dijalankan ulang kapan pun (idempotent). Tugasnya berurutan:

1. **Terbitkan invoice renewal** untuk subscription `active`/`past_due` yang
   `currentPeriodEnd` dalam H-7 (konfigurasi `invoiceLeadDays = 7`),
   belum punya invoice renewal pending untuk periode itu.
2. **Batalkan order menggantung**: invoice `initial` pending lewat
   `orderCancelDays = 3` hari → invoice `cancelled`, subscription `cancelled`,
   provisioning tidak pernah jalan.
3. **Tandai overdue**: invoice pending lewat `dueAt` → `overdue`;
   subscription `active` yang periodenya habis dan invoice renewal belum
   dibayar → `past_due`, `graceEndsAt = currentPeriodEnd + graceDays (3)`,
   kirim peringatan.
4. **Suspend**: `past_due` lewat `graceEndsAt` → enqueue job suspend (bagian 5),
   status `suspended`, `suspendedAt`, reason `nonpayment`.
5. **Terminate**: `suspended` lewat `retentionDays = 14` hari sejak suspend
   (konfigurasi; 14–30) → enqueue job terminate (bagian 5.4).
6. **Peringatan**: H-7, H-3, H-1 sebelum jatuh tempo; saat past_due;
   saat suspend; H-3 sebelum terminate. Kanal: email dulu, WhatsApp menyusul.
7. Bersihkan reservasi kuota kedaluwarsa, invoice draft basi.

Semua angka hari adalah konfigurasi platform, bukan hardcode tersebar.

### 4.3 Pembayaran dan webhook

Tahap awal dua jalur, urutan prioritas:

1. **Manual/QRIS statis + konfirmasi admin** — customer bayar, admin klik
   "tandai lunas" di dashboard. Sistem tetap membuat invoice dan payment
   `provider = manual`. Ini cukup untuk 3–5 customer pertama.
2. **Gateway QRIS (Midtrans/Tripay)** — checkout membuat payment `pending`
   dengan `providerReference` = order id; webhook settlement:
   - verifikasi signature provider sebelum apa pun;
   - cari payment by `providerReference`; sudah `settled` → jawab 200, selesai
     (idempotent, callback dobel aman);
   - cocokkan nominal dengan invoice; selisih → catat, jangan aktifkan,
     alert admin;
   - tandai payment `settled`, invoice `paid`, lalu jalankan aktivasi (4.4)
     dalam transaksi + enqueue provisioning bila perlu.
   - webhook `expired`/`failed` → payment ditandai, invoice tetap pending
     sampai dueAt, customer bisa membuat pembayaran baru.

Jangan pernah mengaktifkan subscription dari redirect browser customer;
hanya webhook terverifikasi atau konfirmasi admin.

### 4.4 Aktivasi setelah bayar

Satu fungsi `activateSubscription(subscription, invoice)` dipakai semua jalur:

- Invoice `initial`: status → `active`, periode = sekarang s.d. +`periodDays`,
  enqueue provisioning (bagian 7) bila organization belum terprovision.
- Invoice `renewal` saat `active`/`past_due`: periode diperpanjang dari
  `currentPeriodEnd` lama (bukan dari tanggal bayar, supaya bayar awal tidak
  rugi dan bayar telat dalam grace tidak dapat hari gratis).
- Invoice renewal saat `suspended`: perpanjang periode dari tanggal bayar
  (masa suspend tidak dihitung sebagai layanan), enqueue unsuspend.
- Catat `subscription_events`, kirim email kuitansi.

### 4.5 Upgrade/downgrade

MVP sederhana dan adil:
- **Upgrade**: berlaku segera. Selisih harga prorata sisa periode diterbitkan
  sebagai invoice `upgrade`; entitlement baru aktif setelah invoice lunas.
  Resource yang sudah jalan tidak disentuh.
- **Downgrade**: berlaku periode berikutnya, tanpa refund. Saat periode baru
  mulai, entitlement menyusut; aturan 3.4 berlaku.
- Prorata upgrade boleh disederhanakan jadi "bayar selisih penuh periode ini"
  di tahap manual, asal tertulis jelas ke customer sebelum bayar.

### 4.6 Kupon, kredit, pajak

Di luar MVP. Schema invoice sudah punya `discountIdr` supaya kupon bisa
ditambah tanpa migrasi menyakitkan. Pajak: harga tampil adalah harga bayar;
urusan pajak dicatat di luar sistem sampai skala menuntut.

## 5. Suspend, unsuspend, terminate — pola Pterodactyl

### 5.1 Prinsip

Suspend = proses berhenti + akses diblokir, **data, domain, dan konfigurasi
tetap utuh**. Customer masih bisa login, melihat project, dan membayar;
tidak bisa start/deploy/create. Ini beda dari menghapus.

### 5.2 Job suspend

1. Snapshot status semua service organization ke
   `service_suspension_snapshots` (`wasRunning`).
2. Stop semua application/compose/database lewat mekanisme stop Dokploy yang
   sama dengan tombol Stop di dashboard (jangan `docker kill` dari luar;
   status di database Dokploy harus konsisten).
3. Blokir di lapisan API: semua mutation create/deploy/start/restart dari
   anggota organization ditolak `SUBSCRIPTION_SUSPENDED`. Baca tetap boleh.
   Blokir ini di server, bukan cuma UI.
4. Domain tetap terdaftar di Traefik; pengunjung melihat error gateway.
   Opsi lanjutan: halaman "situs sedang tidak aktif" — di luar MVP.
5. Catat event, kirim notifikasi ke customer + admin.

Job idempotent: suspend organization yang sudah suspended = no-op sukses.
Kegagalan stop satu service tidak menggagalkan seluruh job; catat per service,
retry dengan backoff, alert admin bila gagal 3 kali.

### 5.3 Job unsuspend

1. Hanya jalan setelah invoice lunas (4.4) atau override admin beralasan.
2. Nyalakan kembali **hanya** service dengan `wasRunning = true`.
   Service yang memang dimatikan customer sebelum suspend tetap mati.
3. Cabut blokir API, status → `active`, catat event, notifikasi.

### 5.4 Terminate

Setelah retensi lewat dan peringatan terakhir terkirim:
1. Buat backup terakhir database/volume ke S3 bila terkonfigurasi;
   simpan `backupRetentionDays` lalu hapus.
2. Hapus service, database, domain, project, environment organization.
3. Organization ditandai `terminated`, tidak bisa dipakai lagi;
   akun user tetap ada (bisa order ulang jadi organization baru).
4. Invoice pending dibatalkan. Catat event.

Terminate manual oleh admin butuh konfirmasi dua langkah + alasan tertulis.
Tidak ada terminate otomatis untuk reason `abuse` tanpa keputusan admin.

### 5.5 Suspend karena abuse

Admin bisa suspend kapan saja dengan reason `abuse` + catatan.
Unsuspend abuse hanya oleh admin, tidak otomatis oleh pembayaran.
Jalur banding: email/WhatsApp ke admin, dicatat di event.

## 6. Metering — cAdvisor

### 6.1 Arsitektur ringan

```
container customer ──► cAdvisor ──► Prometheus/VictoriaMetrics (retensi 30 hari)
                                        │
Traefik access log ────────────────┐    ▼
riwayat deployment KukerNet ───────┴─► job agregasi harian ──► usage_daily
                                                                      │
                                              dashboard customer/admin┘
```

- cAdvisor membaca CPU, memory, network, filesystem per container.
  Ringan dibanding OpenMeter/Lago; cocok untuk VPS 2 core.
- Prometheus atau VictoriaMetrics single-node, retensi pendek (15–30 hari),
  karena agregat jangka panjang hidup di `usage_daily`.
- Mapping container → organization/service lewat label Docker.
  **Audit fork wajib memastikan** container aplikasi/compose/database diberi
  label yang memuat id service dan organization, atau bisa ditambah saat deploy.
  Tanpa mapping ini metering per customer tidak bisa dipercaya.
- Bandwidth dan request dari access log Traefik per domain → organization.
- Build minutes dari tabel deployment yang sudah ada.

### 6.2 Aturan pakai metering

- Tahap pertama metering **read-only untuk visibilitas dan peringatan**:
  halaman usage customer (usage vs kuota), admin melihat customer terboros,
  alert bila bandwidth mendekati kuota (80%, 100%).
- **Tidak ada overage billing** sampai angka metering terbukti akurat
  minimal satu periode penuh dibanding cek manual `docker stats`/log.
- Melewati kuota bandwidth: peringatan dulu; penegakan (throttle/suspend)
  keputusan admin sampai ada kebijakan tertulis.
- Metering tidak menggantikan admission control kuota (bagian 3):
  yang dijual adalah limit yang dipesan.

### 6.3 Yang ditampilkan

Customer: per service dan total — CPU rata-rata/puncak, RAM rata-rata/puncak,
bandwidth periode ini vs kuota, disk terpakai vs kuota, build minutes,
request dan error. Admin: semua customer terurut pemakaian, total VPS,
service crash-loop, build mengantre, backup terakhir, sertifikat gagal,
subscription akan kedaluwarsa.

Monitoring agent bawaan KukerNet yang belum terdeploy: deploy dulu dan nilai
apakah datanya cukup, sebelum menambah cAdvisor. Jangan pasang dua sistem
metering yang tumpang tindih tanpa alasan.

## 7. Onboarding dan provisioning

### 7.1 Alur target

1. Daftar email + verifikasi email + captcha.
2. Pilih plan.
3. Invoice `initial` terbit, bayar QRIS (atau manual tahap awal).
4. Webhook/konfirmasi lunas → provisioning job:
   - buat organization customer;
   - buat project awal + environment `production`;
   - pasang custom role **Customer** terbatas (7.2) untuk owner organization;
   - subscription `active` dengan entitlement snapshot plan;
   - kirim email selamat datang berisi langkah deploy pertama.
5. Customer masuk dashboard, hanya melihat organization/project miliknya.

Provisioning idempotent per subscription: job jalan dua kali tidak membuat
organization dobel (kunci: `subscription.organizationId` + idempotency key job).

### 7.2 Role Customer

Custom role bawaan yang dibuat sekali oleh admin platform, permission minimal:

- Boleh: project/service/database/domain/environment milik organization-nya,
  deployment, log, backup miliknya, usage & billing organization-nya.
- Tidak boleh: Docker, Traefik File System, Servers/terminal, Sandboxes,
  Settings global, Users lintas organization, registry, whitelabeling,
  membuat organization baru, mengubah limit melebihi kuota (enforcement bagian 3).
- Batasan domain: suffix subdomain KukerNet yang diizinkan, subdomain reserved
  diblokir, HTTPS wajib — memakai fitur custom role yang sudah ada.

Wajib diuji dengan akun member sungguhan sebelum customer pertama masuk:
menu infrastruktur benar-benar hilang dan API-nya menolak, bukan cuma UI.

### 7.3 Mode peluncuran

- **Fase privat (sekarang)**: pendaftaran hanya undangan/approval admin.
  Admin membuat organization + subscription + invoice manual, customer
  diundang email. Alur otomatis dibangun di belakang mode ini.
- **Fase terbatas**: checkout QRIS otomatis, tetap approval sebelum provisioning
  atau sesudah bayar dengan refund manual bila ditolak.
- **Fase publik**: hanya setelah anti-abuse (bagian 8) dan backup terbukti.

### 7.4 Pengalaman deploy customer

Error harus diterjemahkan jadi tindakan, bukan log mentah. Contoh nyata
18 Des 2026: deploy `asml-clone` gagal "No start command could be found".
Untuk customer pesan itu harus jadi "Start command belum ditemukan — isi
perintah untuk menjalankan aplikasimu" dengan field yang langsung bisa diisi.
Katalog pesan error ramah untuk kegagalan umum: start command kosong,
port tidak cocok, build gagal, domain belum mengarah, kuota habis.

## 8. Keamanan dan anti-abuse

Menjalankan kode customer di container yang berbagi kernel host bukan isolasi
sekuat VM. Untuk customer dikenal risikonya terkelola; untuk publik jauh
lebih besar. Dasar pengamanannya:

- Registrasi approval/manual di fase awal, verifikasi email, captcha.
- Kuota keras bagian 3 di semua resource; limit per service selalu terpasang,
  tidak ada service tanpa limit CPU/RAM.
- Larangan container privileged, mount Docker socket, mount filesystem host.
  Audit: apakah compose customer bisa meminta itu lewat dashboard/API?
  Kalau bisa, blokir di server untuk role Customer.
- Network antar-organization dipisahkan; secret/environment tidak terlihat
  tenant lain.
- Egress dibatasi sebisa mungkin agar tidak dipakai spam, mining, scanning,
  serangan. Minimal: monitoring egress + suspend cepat.
- Alert admin: CPU/RAM/disk VPS, container crash-loop, backup gagal,
  sertifikat gagal, login mencurigakan.
- Tombol suspend satu klik untuk admin (bagian 5.5).
- Syarat layanan + kebijakan abuse tertulis sebelum customer berbayar pertama:
  yang dilarang, hak suspend, retensi data setelah terminate, batas tanggung
  jawab, tidak ada SLA di fase awal.
- Backup database terjadwal ke S3 di luar VPS + **uji restore**, bukan cuma
  membuat backup. Backup di disk VPS yang sama tidak dihitung backup.

## 9. Permukaan API dan UI baru

### 9.1 Router tRPC baru (nama mengikuti konvensi fork)

- `billing.plan.all` (publik untuk halaman harga), `billing.plan.create/update`
  (admin).
- `billing.subscription.mine`, `billing.subscription.all` (admin),
  `billing.subscription.suspend/unsuspend/cancel` (admin, beralasan).
- `billing.invoice.mine`, `billing.invoice.one`, `billing.invoice.markPaid`
  (admin), `billing.invoice.cancel` (admin).
- `billing.checkout.create` — buat invoice initial + payment gateway.
- `quota.usage` — usage vs entitlement organization aktif.
- `usage.summary`, `usage.byService` — dari `usage_daily`.
- Webhook HTTP biasa (bukan tRPC): `POST /api/webhooks/payment/<provider>`,
  verifikasi signature, idempotent.
- Semua prosedur customer memvalidasi keanggotaan organization di server;
  prosedur admin memvalidasi super-admin platform.

### 9.2 Halaman dashboard

Customer:
- **Usage & Billing**: plan aktif, periode, kuota vs terpakai (bar per resource),
  invoice + tombol bayar, riwayat pembayaran, peringatan jatuh tempo/suspend.
- Banner status di semua halaman bila `past_due`/`suspended` berisi tindakan
  yang harus dilakukan (bayar invoice nomor sekian), bukan sekadar peringatan.

Admin platform:
- **Customers**: daftar organization, plan, status, periode, usage terbesar,
  aksi suspend/unsuspend/terminate/override kuota.
- **Plans**: CRUD plan + entitlement.
- **Invoices**: semua invoice, tandai lunas manual, batalkan.
- **Platform health**: total resource VPS, antrean build, backup terakhir,
  subscription kedaluwarsa terdekat.

Bahasa UI customer disederhanakan: Aplikasi, Database, Domain, Log, Tagihan.
Istilah internal Dokploy tidak ditampilkan ke customer.

## 10. Urutan implementasi

Disusun ulang setelah audit Fase 0 (`docs/audit-fase0.md`, commit 37a1d7576).
Audit menunjukkan isolasi antar-tenant belum ada sama sekali, jadi isolasi
dikerjakan sebelum kuota dan billing.

0. **Audit fork** — selesai. Keluaran: `docs/audit-fase0.md`.
1. **Super-admin platform dan role Customer.** Tambah konsep admin platform
   (berbasis `webServerSettings.instanceOwnerId` atau flag baru di `user`),
   pisahkan dari owner organisasi. Semua prosedur tingkat host (`settings.*`
   Traefik/update/clean, `docker.*`, `swarm.*`, `cluster.*`, terminal host,
   server remote) hanya untuk admin platform. Owner organisasi customer
   tidak lagi setara admin host. Uji dengan akun admin dan akun customer.
2. **Isolasi tenant.**
   - Validasi Compose di server untuk non-admin platform: tolak
     `privileged`, `cap_add`, `devices`, `network_mode`/`pid`/`ipc: host`,
     mount `docker.sock`, bind mount path host; berlaku juga untuk compose
     dari git saat deploy dan field `command` compose.
   - Aplikasi: bind mount pakai daftar izin, kunci `networkSwarm`,
     `endpointSpecSwarm` dan opsi swarm mentah lain untuk customer.
   - Network per organisasi menggantikan `kukernet-network` bersama untuk
     service customer; Traefik tetap terhubung ke semua.
   - Domain: host unik lintas organisasi, daftar domain terlarang, label
     `traefik.*` di compose customer ditolak.
   - Cek kepemilikan di terminal/log container, router `docker.*`,
     `application.one`/`compose.one` (env hanya dengan `envVars:read`).
   - Limit CPU/RAM wajib untuk service customer.
3. **Kuota + suspend manual admin** — tabel plans/entitlements/subscriptions,
   reserve/release di titik enforcement 3.3 (daftar lengkap di audit bagian 2,
   termasuk `duplicate`, `import`, `transfer`, preview, template),
   suspend/unsuspend manual. Perbaiki dulu tiga jebakan stop/start: error
   stop ditelan, start selalu 1 replika, compose start butuh redeploy.
4. **Invoice + pembayaran manual** — invoice, markPaid, cron billing (hook di
   blok `isProd` `server.ts`), aktivasi, peringatan email. Jualan privat
   mulai di sini.
5. **Backup S3 + uji restore + monitoring agent terdeploy.** Backup dan agent
   sudah jalan; yang tersisa uji restore di VPS kosong.
6. **Metering read-only** — tambah `organizationId` ke `agent_metric` (dari
   label `kukernet.organization.id`), agregasi `usage_daily`, halaman usage.
   Disk per container belum dikumpulkan agent.
7. **QRIS gateway + checkout + provisioning otomatis**, tetap approval.
8. **Onboarding publik** — hanya setelah 1–7 stabil satu periode billing penuh.
9. Overage, kupon, kredit, dunning lanjutan — hanya bila data menuntut.

Setiap tahap selesai = teruji dengan akun customer sungguhan di dashboard
dan lewat API, bukan hanya unit test. Satu tahap per sesi kerja, satu rilis
per tahap.

## 11. Kriteria penerimaan (uji wajib)

Kuota:
- Dua request create bersamaan di batas kuota: tepat satu lolos.
- Create gagal di tengah: kuota kembali utuh (release), tidak ada reservasi bocor.
- Naikkan limit service melewati total kuota: ditolak dengan detail angka.
- Bypass lewat API langsung (tanpa UI): tetap ditolak.
- Downgrade di bawah usage: resource lama jalan, create baru ditolak.

Billing:
- Cron jalan dua kali sehari yang sama: tidak ada invoice dobel.
- Webhook settlement dikirim dua kali: subscription aktif sekali, periode
  bertambah sekali.
- Webhook nominal salah: tidak aktif, admin teralert.
- Bayar renewal awal: periode menyambung dari akhir periode lama.
- Tidak bayar: past_due tepat waktu, suspend setelah grace, terminate
  setelah retensi, peringatan terkirim di tiap tahap.

Suspend:
- Suspend menghentikan semua service, data utuh, customer bisa login dan bayar,
  tidak bisa start/deploy/create lewat UI maupun API.
- Unsuspend hanya menyalakan yang sebelumnya running.
- Suspend abuse tidak terbuka oleh pembayaran.

Metering:
- Angka usage per organization cocok dengan cek manual container selama
  periode uji; selisih dijelaskan.
- Container tanpa label mapping terdeteksi dan teralert, bukan diam-diam
  tidak terhitung.

Onboarding:
- Daftar → bayar → provisioning: organization, project, role, kuota benar;
  job provisioning diulang tidak menggandakan apa pun.
- Akun Customer tidak melihat dan tidak bisa memanggil menu/API infrastruktur.

## 12. Keputusan yang masih di tangan Ranupane

1. Harga Starter/Basic/Pro Kecil dan isi entitlement finalnya.
2. Gateway QRIS: Midtrans atau Tripay (cek biaya, syarat akun, webhook).
3. Angka hari: invoice lead, grace, retensi terminate, retensi backup.
4. Domain subdomain customer: sudah diputuskan, pola `*.kukernet.kukerjain.dev`
   (customer mendapat subdomain di bawah domain KukerNet sendiri; domain
   custom tetap bisa dipasang customer yang paketnya mengizinkan).
5. Syarat layanan dan kebijakan abuse — teksnya perlu disetujui sebelum
   customer berbayar pertama.
6. Kapan fase privat naik ke checkout otomatis, dan kapan (kalau pernah)
   pendaftaran publik dibuka.

## 13. Sumber logic

- Paymenter — https://github.com/Paymenter/Paymenter (MIT):
  lifecycle invoice/suspend/terminate, job provisioning per transisi status.
- Tsuru — https://github.com/tsuru/tsuru (BSD-3):
  quota reserve/release per user/app, error quota exceeded.
- Pterodactyl Panel — https://github.com/pterodactyl/panel (MIT):
  limits vs feature_limits, suspend yang mempertahankan data.
- OpenMeter — https://github.com/openmeterio/openmeter (Apache-2.0):
  konsep entitlement dan usage; model saja, bukan stack-nya.
- cAdvisor — https://github.com/google/cadvisor (Apache-2.0):
  metering CPU/memory/network/filesystem per container.
- Dokploy — https://github.com/Dokploy/dokploy:
  fondasi organization/project/environment/service, tRPC, Drizzle, BullMQ.
- Audit dashboard KukerNet v1.0.1, 18 Desember 2026 (read-only):
  kondisi fitur ada/belum ada di bagian 1.1.

Logic ditiru sebagai pola; kode repo lain tidak ditempel. Lisensi tiap repo
tetap perlu dicek ulang bila nanti ada kode yang benar-benar diambil.
