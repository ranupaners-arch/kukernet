# Uji kelengkapan fitur dan alur KukerNet, KukerKey, KukerHub

Tanggal audit: 20 Desember 2026.
Tujuan: satu peta kerja supaya build berikutnya tidak mengulang pemetaan, tidak kehilangan fitur SumoRouter, dan tidak mencampur fitur selesai dengan fitur yang baru pondasi.

Status:
- **Lokal terbukti**: sudah jalan dan diuji lokal.
- **Pondasi**: UI atau API awal sudah ada, belum tersambung data produksi.
- **Belum**: harus dibangun.
- **Keputusan**: perlu pilihan Ranupane sebelum dibangun.
- **Jangan bangun ulang**: sudah disediakan KukerNet, AxonHub, Paymenter, atau Sumopod.

## Prinsip arsitektur

- KukerNet adalah rumah bisnis dan frontend admin.
- KukerKey dan KukerHub langsung di menu utama KukerNet, tanpa cabang Bisnis.
- Frontend pelanggan KukerKey yang sekarang dipertahankan.
- KukerKey memakai adapter sendiri dan AxonHub headless. Tidak memakai AGPL.
- KukerHub memakai Paymenter headless dan provisioning KukerNet.
- QRIS memakai Sumopod Managed Payment.
- SumoRouter tetap hidup selama uji paralel.
- Tidak deploy ke VPS Bussiness atau produksi tanpa perintah eksplisit targetnya.
- UI variatif mengikuti isi, tetap bahasa visual KukerNet, tidak monoton.
- Engine KukerNet diperkecil bertahap lewat modul opsional, lazy-load, worker terpisah, dan pemangkasan dependency. Bukan rewrite.

## KukerKey

### Akun dan keamanan pelanggan

| Fitur | Status | Catatan |
|---|---|---|
| Register email/password | Lokal terbukti | Adapter lokal |
| Login/logout/session | Lokal terbukti | Session token di-hash |
| Password hashing | Lokal terbukti | scrypt |
| Verifikasi email | Belum | Wajib sebelum produksi |
| Forgot/reset password | Belum | Token sekali pakai dan kedaluwarsa |
| Google login | Belum | Frontend lama sudah mengenal alurnya |
| MFA/TOTP | Belum | Termasuk recovery code |
| Profil dan ubah password | Belum | Kontrak frontend lama harus dipenuhi |
| Notifikasi akun | Belum | Email dan preferensi |
| Announcement | Belum | Owner ke pelanggan |
| Invite/accept invite | Belum | Untuk tim atau akses khusus |
| Blokir email disposable | Belum | Daftar domain dan auto-update |
| Blokir alias email | Belum | Aturan plus addressing |
| Turnstile | Belum | Register dan login sensitif |
| Admin approval user | Belum | Opsional per pengaturan |
| Disable user | Belum | Alasan, audit, key ikut berhenti |
| Hapus akun dan data | Keputusan | Retensi ledger dan hukum |
| Welcome email | Belum di adapter | Job lama SumoRouter tetap jalan selama migrasi |

### API key pelanggan

| Fitur | Status | Catatan |
|---|---|---|
| Buat key `kk-...` | Lokal terbukti | Hanya hash disimpan |
| Mapping key ke AxonHub | Lokal terbukti | Key AxonHub tidak diberikan ke pelanggan |
| Daftar key | Lokal terbukti | Prefix, nama, terakhir dipakai |
| Hapus/revoke key | Lokal terbukti | Harus langsung menolak request |
| Nama key | Lokal terbukti |  |
| Batas model per key | Belum | Adapter menegakkan, bukan profil AxonHub |
| Batas IP per key | Belum | IPv4 dan IPv6 |
| Batas kredit per key | Belum | Per periode |
| RPM per key | Sebagian | Estimasi awal, perlu penegakan penuh |
| TPM per key | Belum | Berdasarkan token nyata |
| Parallel request | Belum | Termasuk streaming |
| Expiry key | Belum |  |
| Budget reset period | Belum | Harian, mingguan, bulanan |
| Redact secrets | Belum | Log dan error tidak membocorkan key |
| Rotasi key | Belum | Key lama dan baru tumpang tindih terbatas |

### Model, provider, dan gateway

| Fitur | Status | Catatan |
|---|---|---|
| Katalog 78 model aktif | Lokal terbukti | Sinkron Admin API dan katalog publik cocok |
| 6 model gratis | Lokal terbukti | Rp0 tidak memakan kuota atau saldo |
| 59 label ZDR | Lokal terbukti | Label katalog, bukan klaim mutlak |
| 6 model uncensored | Lokal terbukti | Provider dan harga harus tetap diverifikasi |
| Harga input/output | Lokal terbukti | Nano-rupiah per token |
| Harga cache read/write | Lokal terbukti | Termasuk modal cache |
| Harga off-peak | Sebagian | Data ada, penegakan jadwal perlu uji |
| Harga long context | Sebagian | Data ada, threshold perlu uji |
| Minimum charge | Sebagian | Data ada, perlu uji request kecil |
| Diskon user | Belum | Per user atau grup |
| Modal provider | Lokal terbukti | 5 model inti terisi, guard aktif |
| Guard model tanpa modal | Lokal terbukti | Error `model_cost_missing` |
| Channel Sumopod Reseller | Pondasi | Dry-run 5 model, belum key asli |
| Channel Experiential | Pondasi | Belum key asli di adapter |
| Channel OpenRouter/provider gratis | Pondasi | Kuota dan ketentuan perlu dijaga |
| Provider lain Sumopod, Groq, Gemini, NVIDIA, Pollinations, SambaNova | Belum | Dipetakan dari katalog, belum channel |
| OpenAI chat completions | Lokal terbukti | Mock dan AxonHub lokal |
| Streaming | Lokal terbukti | Usage akhir ditangkap |
| Tool call | Lokal terbukti | AxonHub lokal |
| Anthropic messages | Lokal terbukti | Mapping ke AxonHub, belum provider asli |
| Responses API | Pondasi | Proxy ada, belum uji provider |
| Embeddings | Pondasi | Proxy ada, belum uji provider |
| Decisions API | Belum | Kontrak frontend lama |
| Models API | Lokal terbukti |  |
| Failover provider | Belum | Prioritas, weight, retry, circuit breaker |
| Health check provider | Belum | Probe berkala dan status publik |
| Rate limit provider | Belum | RPM, TPM, parallel, kuota harian |
| Timeout dan retry aman | Belum | Idempotency request |
| Error mapping | Belum | Error provider tidak membocorkan secret |
| Refund upstream gagal | Belum | Reserve dilepas atau saldo kembali |
| Balance habis di tengah stream | Belum | Aturan potong dan stop |
| Cache token accounting | Lokal terbukti | Mock, perlu provider asli |
| Reasoning/vision/context metadata | Lokal terbukti | Dari katalog |
| Playground | Belum | User memakai key dan saldo sendiri |
| Integrasi docs | Belum | Contoh OpenAI, Anthropic, SDK, coding agent |
| Status page | Belum | Provider, gateway, QRIS, insiden |

### Saldo, paket, kuota, dan pembayaran

| Fitur | Status | Catatan |
|---|---|---|
| Saldo rupiah | Lokal terbukti | Nano-rupiah |
| Ledger | Lokal terbukti | Semua mutasi punya sebab |
| Top-up QRIS Sumopod | Lokal terbukti mock | Belum sandbox asli |
| Webhook signature | Lokal terbukti | Svix HMAC dan token |
| Webhook duplikat | Lokal terbukti | Tidak kredit dua kali |
| Amount mismatch | Lokal terbukti | Ditolak |
| Order pending/failed/expired | Lokal terbukti | Rekonsiliasi order lama belum |
| Cancel top-up lokal | Lokal terbukti | Sumopod tidak punya cancel/status endpoint |
| Minimum/maksimum top-up | Lokal terbukti | Rp10.000 sampai Rp10.000.000 |
| Fee dan net amount | Lokal terbukti | Dicatat dari respons Sumopod |
| Settlement dan payout | Belum | Laporan dan rekonsiliasi |
| Refund top-up | Keputusan | Kebijakan dan jalur Sumopod |
| Redeem code | Belum | Sekali pakai, expiry, audit |
| Paket Coba | Lokal terbukti | 3M token, Rp15.000, 14 hari |
| Paket Hemat | Lokal terbukti | 10M token, Rp39.000, 30 hari |
| Paket GLM | Lokal terbukti | 30M token, Rp49.000, 30 hari |
| Paket Uncen | Lokal terbukti | 3M token, Rp59.000, 30 hari |
| Maksimum satu paket aktif | Lokal terbukti | Per user |
| Beli paket dari saldo | Lokal terbukti |  |
| Beli paket langsung QRIS | Belum | Order paket dan webhook |
| Expiry paket | Sebagian | Perlu job dan notifikasi |
| Sisa token paket | Lokal terbukti |  |
| Model yang termasuk paket | Sebagian | Perlu penegakan per paket |
| Kuota gratis 1M/hari 3 hari | Lokal terbukti | Sejak signup |
| Model Rp0 di luar kuota | Lokal terbukti | Tidak memakan saldo |
| Urutan entitlement | Lokal terbukti | Rp0, kuota gratis, paket, saldo |
| Reserve dan settle request | Lokal terbukti | Retry tidak dobel potong |
| Saldo tidak cukup 402 | Lokal terbukti |  |
| Low balance alert | Belum | Email atau WhatsApp owner/user |
| Invoice/receipt | Belum | Top-up dan paket |
| Pajak dan laporan keuangan | Keputusan | Format laporan owner |
| Affiliate/referral | Belum | Kode, komisi, payout, anti-abuse |
| Promo/diskon | Belum | Kode, periode, batas user |
| Abuse paket | Belum | Manual dulu, jangan hourly tanpa perintah |

### Usage, margin, dan owner

| Fitur | Status | Catatan |
|---|---|---|
| Usage summary | Lokal terbukti | Request, token, cache |
| Usage log per request | Lokal terbukti | Model, status, latency, sumber entitlement |
| Revenue per request | Lokal terbukti |  |
| Modal per request | Lokal terbukti | Bergantung modal katalog |
| Margin per request | Lokal terbukti | GLM perlu pantau cache |
| Analytics harian | Belum | Request, error, token, revenue, modal, margin |
| Analytics per model | Belum |  |
| Analytics per user | Belum |  |
| Analytics per provider | Belum |  |
| Error rate dan latency | Belum | TTFT dan TPS bila tersedia |
| Export CSV | Belum | Usage, pembayaran, user |
| Audit log owner | Belum | Semua perubahan admin |
| User management | Pondasi UI | Detail, saldo, key, request, aktivitas |
| Model management | Pondasi UI | Aktif, harga, modal, label, limit |
| Provider management | Pondasi UI | Channel, health, kuota, failover |
| Harga dan margin guard | Pondasi UI | Peringatan harga di bawah modal |
| Pembayaran owner | Pondasi UI | Order, webhook, settlement |
| Paket dan kuota owner | Pondasi UI | CRUD paket dan grant kuota |
| Support ticket | Belum | Pelanggan dan owner |
| Pengaturan auth | Belum | Google, verifikasi, disposable, Turnstile |
| Pengaturan email | Belum | SMTP, template, test kirim |
| Pengaturan branding | Belum | Nama, logo, URL, bahasa, timezone |
| Pengaturan pembayaran | Belum | Provider, min/max, kurs, channel |
| Notifikasi owner | Belum | Signup, top-up, error, saldo provider |
| Backup dan restore | Belum | Database, katalog, konfigurasi |
| Migrasi user/saldo | Belum | Password dan key lama tidak dibawa |
| Rollback SumoRouter | Belum | DNS, ledger, key baru, komunikasi user |

## KukerHub

### Produk, order, dan tagihan

| Fitur | Status | Catatan |
|---|---|---|
| Katalog paket VPS/hosting | Belum | CPU, RAM, disk, bandwidth, domain, database |
| Harga bulanan/tahunan | Keputusan | Termasuk promo dan pajak |
| Order | Belum | Paymenter headless |
| Invoice | Belum | Paymenter |
| QRIS Sumopod | Pondasi | Gateway extension Paymenter belum |
| Webhook pembayaran | Belum | Idempotent dan rekonsiliasi |
| Perpanjangan | Belum | Reminder, grace period, suspend |
| Upgrade/downgrade | Belum | Prorata dan perubahan kuota |
| Refund dan kredit | Keputusan | Kebijakan |
| Kupon/promo | Belum |  |
| Affiliate | Keputusan | Jangan bangun sebelum ada kebutuhan |
| Pajak/invoice resmi | Keputusan |  |
| Dunning | Belum | Pengingat gagal bayar |

### Provisioning dan layanan

| Fitur | Status | Catatan |
|---|---|---|
| Buat project KukerNet | Belum | Per pelanggan atau layanan |
| Buat environment | Belum |  |
| Deploy aplikasi GitHub | Jangan bangun ulang | KukerNet sudah punya |
| Deploy Compose | Jangan bangun ulang | KukerNet sudah punya |
| Template satu klik | Jangan bangun ulang | Katalog 804 template eksternal |
| Domain dan HTTPS | Jangan bangun ulang | KukerNet dan Traefik |
| Subdomain pelanggan | Keputusan | Pola domain dan wildcard |
| Database Postgres/MySQL/Redis | Jangan bangun ulang | KukerNet sudah punya |
| Backup database | Jangan bangun ulang | Perlu kebijakan paket |
| Restore backup | Belum | Uji restore nyata |
| Stop/start/restart | Jangan bangun ulang | KukerNet |
| Suspend tanpa hapus data | Belum | Stop saja, bukan delete |
| Unsuspend | Belum | Start dan cek health |
| Terminate | Belum | Backup, retensi, hapus terarah |
| Transfer layanan | Keputusan | Antar pelanggan |
| Clone layanan | Keputusan |  |
| Snapshot | Keputusan |  |
| Log dan terminal | Jangan bangun ulang | Akses pelanggan harus dibatasi |
| Monitoring CPU/RAM/disk | Jangan bangun ulang | KukerNet, perlu view pelanggan |
| Bandwidth metering | Belum | Sumber data dan akurasi |
| Kuota CPU/RAM | Belum | Docker resource limit |
| Kuota disk/volume | Belum | Penegakan dan peringatan |
| Kuota domain/database/project | Belum | Reserve sebelum provisioning |
| Build queue | Belum | Satu build berat pada satu waktu |
| Fair use | Keputusan | Aturan CPU, bandwidth, abuse |
| Abuse dan keamanan | Belum | Mining, spam, phishing, malware |
| Support ticket | Belum | Paymenter atau modul KukerNet |
| Status layanan | Belum | Health, insiden, maintenance |
| SLA | Keputusan | Jangan janji sebelum kapasitas terbukti |

### Owner KukerHub

| Fitur | Status | Catatan |
|---|---|---|
| Ringkasan pelanggan/layanan/tagihan | Pondasi UI |  |
| Pelanggan | Pondasi UI | Detail, layanan, invoice, support |
| Paket | Pondasi UI | CRUD dan kuota |
| Layanan | Pondasi UI | Provision, suspend, unsuspend, terminate |
| Domain | Pondasi UI | DNS, HTTPS, expiry |
| Tagihan | Pondasi UI | Order, invoice, pembayaran, refund |
| Kuota dan metering | Pondasi UI | CPU, RAM, disk, bandwidth |
| Support | Pondasi UI | Tiket dan SLA internal |
| Pengaturan | Pondasi UI | Paymenter, QRIS, provisioning, retensi |
| Audit log | Belum | Semua aksi owner dan sistem |
| Kapasitas server | Belum | Sisa CPU, RAM, disk, slot pelanggan |
| Laporan margin hosting | Belum | Pendapatan vs biaya VPS |
| Backup owner | Belum | Paymenter, KukerNet, konfigurasi |

## KukerNet engine

### Inti yang dipertahankan

- Login, organisasi, role, audit log.
- Project, environment, aplikasi, Compose.
- GitHub deploy, domain, HTTPS, database, backup.
- Monitoring, log, terminal, template.
- KukerKey dan KukerHub sebagai modul langsung.
- API tRPC dan OpenAPI.
- Agent server dan remote server.

### Kandidat modul opsional

- AI Compose dan log analysis.
- SCIM dan SSO lanjutan.
- Swarm dan cluster.
- Provider Git selain yang dipakai.
- Provider database yang tidak dijual.
- Notification provider yang tidak dipakai.
- Vault provider.
- Sandbox.
- Forward auth.
- Registry dan destination khusus.
- Fitur enterprise yang tidak dipakai owner.

Modul opsional harus bisa dimatikan tanpa memuat dependency beratnya. Menghapus fitur permanen hanya sesudah audit pemakaian dan keputusan Ranupane.

### Peringan engine

| Pekerjaan | Status | Ukuran keberhasilan |
|---|---|---|
| Baseline RAM/CPU idle | Belum | Angka sebelum dan sesudah |
| Baseline image dan bundle | Sebagian | UI 19 MB, server 12 MB, node_modules dev 1,4 GB |
| Lazy-load chart/editor/terminal/log | Belum | Bundle awal turun |
| Pisah worker deploy/build/backup | Belum | Panel tetap responsif saat build |
| Build queue satu per satu | Belum | CPU tidak jenuh oleh banyak build |
| Feature flag modul | Belum | Modul mati tidak dimuat |
| Pangkas dependency | Belum | Image dan install turun |
| Cache template eksternal | Sebagian | Katalog tidak dibundel |
| Batas resource panel/worker | Belum | Panel tidak mati karena worker |
| Health dan restart policy | Sebagian | KukerNet live sehat |
| Update Node aman | Belum | Image KukerNet masih Node lama |
| Backup dan restore panel | Belum | Uji restore, bukan hanya backup |

## Alur wajib

### KukerKey pelanggan baru

1. Landing membuka katalog dan harga.
2. Register email atau Google.
3. Verifikasi email dan Turnstile.
4. Kuota gratis 3 hari aktif.
5. Welcome email terkirim.
6. User membuat API key.
7. Quickstart memberi base URL dan contoh request.
8. Request pertama memakai kuota gratis atau model Rp0.
9. Usage muncul dan sisa kuota berkurang.
10. User top-up QRIS atau beli paket.
11. Webhook mengkredit saldo sekali.
12. Request berikutnya memakai paket atau saldo.
13. Low balance memberi peringatan sebelum habis.

### KukerKey request

1. Key diverifikasi dari hash.
2. User dan key dicek aktif.
3. Model dicek ada, aktif, dan diizinkan key.
4. Modal model dicek. Model berbayar tanpa modal ditolak.
5. Rate limit, TPM, dan parallel dicek.
6. Entitlement dipilih: Rp0, kuota gratis, paket, saldo.
7. Estimasi biaya direserve dengan request ID.
8. AxonHub memilih channel provider sehat.
9. Streaming atau non-streaming diteruskan.
10. Usage nyata dibaca, termasuk cache dan tool call.
11. Harga jual, modal, dan margin dihitung.
12. Reserve disettle sekali.
13. Usage log dan audit tersimpan.
14. Error upstream melepas reserve atau refund sesuai aturan.

### KukerKey top-up

1. User memilih nominal.
2. Adapter membuat order pending.
3. Sumopod membuat QRIS dan payment link.
4. User membayar.
5. Webhook diverifikasi signature atau token.
6. Order dan nominal dicocokkan.
7. Event duplikat diabaikan.
8. Saldo dikredit sekali dan ledger ditulis.
9. User melihat status paid dan receipt.
10. Order pending lama direkonsiliasi.
11. Failed dan expired tidak mengkredit saldo.

### KukerKey paket

1. User memilih paket.
2. Sistem cek belum ada paket aktif lain.
3. Bayar dari saldo atau QRIS.
4. Paket aktif dengan token, model, dan expiry.
5. Request mengurangi token paket.
6. Sisa token dan expiry terlihat.
7. Paket habis atau kedaluwarsa kembali ke saldo.
8. Perpanjangan tidak menghapus riwayat usage.

### KukerHub pelanggan baru

1. Pelanggan memilih paket.
2. Kapasitas server dicek sebelum order diterima.
3. Order dan invoice dibuat Paymenter.
4. QRIS Sumopod dibayar.
5. Webhook idempotent menandai invoice paid.
6. Provisioning membuat project, environment, layanan, domain, dan database.
7. Kuota CPU, RAM, disk, domain, dan database dipasang.
8. Health check lulus.
9. Pelanggan menerima akses dan panduan.
10. Usage dan tagihan berikutnya tercatat.

### KukerHub suspend dan terminate

1. Invoice lewat grace period.
2. Pelanggan diperingatkan.
3. Layanan distop, data tidak dihapus.
4. Domain menampilkan status suspend bila perlu.
5. Pembayaran masuk, layanan distart dan health dicek.
6. Terminate hanya sesudah keputusan, backup, dan retensi.
7. Hapus hanya resource layanan itu.
8. Audit log mencatat aktor, sebab, dan hasil.

### Migrasi SumoRouter

1. Bekukan kontrak frontend dan data yang dimigrasi.
2. Backend paralel jalan tanpa pelanggan produksi.
3. User, saldo, paket, dan usage direkonsiliasi.
4. Password lama tidak dibawa, user reset atau Google login.
5. Key lama tidak dibawa, key baru diterbitkan.
6. Pelanggan uji memakai domain paralel.
7. Streaming, tool, cache, QRIS, paket, dan margin lulus.
8. Cutover domain dilakukan dengan rollback siap.
9. SumoRouter tetap hidup selama masa rollback.
10. Selisih saldo dan pembayaran ditutup sebelum SumoRouter dimatikan.

## Gerbang penerimaan

### Gerbang 1, akun dan request

- Register, verifikasi, login, reset, Google, MFA.
- Buat, revoke, rotasi key.
- Chat, streaming, tool call, Anthropic, responses, embeddings.
- Cache token, usage, saldo, paket, kuota gratis.
- Saldo habis, rate limit, provider error, refund.

### Gerbang 2, uang

- QRIS sandbox completed, failed, expired, duplikat.
- Top-up, paket, redeem, refund, receipt.
- Ledger cocok dengan order dan webhook.
- Margin model inti tidak bocor.
- Rekonsiliasi settlement Sumopod.

### Gerbang 3, KukerHub

- Order, invoice, QRIS, provisioning.
- Domain, HTTPS, database, backup, restore.
- Kuota CPU, RAM, disk, bandwidth.
- Suspend tanpa hapus data, unsuspend, terminate terarah.
- Kapasitas server tidak oversell.

### Gerbang 4, migrasi dan rollback

- Migrasi user, saldo, paket, usage.
- Key baru dan reset password.
- Cutover domain.
- Rollback ke SumoRouter.
- Laporan selisih nol atau dijelaskan.

### Gerbang 5, engine ringan

- Panel idle terukur.
- Build berat tidak membuat panel mati.
- Modul opsional mati tidak dimuat.
- Bundle awal dan image turun dari baseline.
- Backup dan restore panel lulus.

## Urutan build yang tidak mengulang

1. Kunci kontrak data dan API dari dokumen ini.
2. Selesaikan auth pelanggan dan API key.
3. Sambungkan provider asli satu per satu, mulai Sumopod Reseller.
4. Selesaikan billing, QRIS sandbox, paket, dan margin.
5. Isi UI owner KukerKey dari API nyata, pola variatif per bagian.
6. Sambungkan Paymenter dan QRIS KukerHub.
7. Provisioning KukerHub dan kuota.
8. Isi UI owner KukerHub dari API nyata.
9. Peringan engine KukerNet dengan baseline terukur.
10. Migrasi paralel, gerbang penerimaan, cutover, rollback.

## Keputusan yang belum boleh ditebak

- Harga dan paket KukerHub.
- Grace period, retensi backup, refund.
- Pola subdomain pelanggan.
- SLA dan fair use.
- Affiliate KukerKey dan KukerHub.
- Pajak, invoice resmi, dan laporan keuangan.
- Fitur KukerNet yang boleh dihapus permanen.
- Provider KukerKey berikutnya sesudah Sumopod Reseller.
- Waktu cutover dari SumoRouter.
