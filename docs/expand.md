# Expand KukerNet — Rencana Ekspansi ke Hosting

Disusun 19 Desember 2026. Dokumen ini peta ekspansinya, detail logic modul
komersial ada di `logic-modul-komersial.md` di folder yang sama.

## 1. Titik berangkat

- KukerNet adalah panel deploy hasil modifikasi, live di kukernet.kukerjain.dev,
  versi terpasang v1.1.2 (Swagger diperbaiki), uji fungsional penuh di v1.1.0
  (18 Des 2026 malam). Keenam fitur eks-Enterprise sudah ditulis ulang, sisa kode
  berlisensi Apache 2.0, jadi boleh dipakai untuk layanan berbayar.
- Fondasi yang sudah jalan dan teruji: organisasi dan custom role, undangan
  member dengan menu terbatas, deploy dari GitHub, image, dan Docker Compose,
  database, domain custom dengan HTTPS otomatis, preview deployment, backup
  ke Cloudflare R2, monitoring, audit log, API key, notifikasi webhook,
  email provider SMTP Sumopod.
- Katalog template live di template.kukerjain.dev (19 Des 2026): 804 template
  siap deploy, meta.json dan blueprints, CORS aktif, SSL aktif.
- Infrastruktur: satu VPS 2 core / 8 GB RAM, biaya Rp90.000/bulan.
- Yang belum ada: lapisan komersial. Tidak ada paket, harga, invoice, kuota
  per customer, metering, onboarding mandiri, dan suspend karena tidak bayar.

## 2. Arah ekspansi

KukerNet disewakan sebagai hosting kecil yang dikelola manual di awal,
bukan hosting publik massal.

- Target awal 3–5 customer yang dikenal, aplikasi ringan plus database.
  Kapasitas realistis VPS ini 3–5 customer seperti itu, atau 5–10 aplikasi
  ringan, atau banyak situs statis.
- CPU adalah bottleneck utama. Build diantrekan satu per satu.
- Tidak menjanjikan SLA. Ini hosting privat dengan pengelolaan langsung,
  nilai jualnya kemudahan deploy dan pendampingan, bukan uptime korporat.
- Pendaftaran publik hanya dibuka setelah kuota, suspend, backup, dan
  anti-abuse terbukti jalan.

## 3. Strategi produk

1. **Satu dashboard.** Modul komersial dibangun native di fork KukerNet,
   bukan memasang panel billing terpisah. Customer tidak punya dua dashboard,
   VPS tidak menanggung stack tambahan.
2. **Tenant adalah organization.** Satu customer satu organization.
   Subscription, kuota, invoice, dan usage menempel ke organization.
3. **Enforcement di server.** Batas kuota ditegakkan di semua mutation
   create/update resource, bukan sekadar menyembunyikan tombol di UI.
4. **Template sebagai etalase.** 804 template di template.kukerjain.dev
   membuat customer awam bisa deploy aplikasi jadi dalam hitungan klik.
5. **AI sebagai pembeda.** Fitur AI bawaan (generate compose dari bahasa
   manusia, analisis log) diarahkan memakai KukerKey sebagai provider,
   lalu dikembangkan jadi AI yang bertindak: mengusulkan perbaikan deploy
   gagal yang tinggal disetujui customer, dan memilihkan template dari
   katalog berdasarkan kebutuhan customer. Token AI jalan di saldo customer,
   margin token masuk ke KukerKey.
6. **Dua produk saling mengisi.** Customer hosting adalah calon customer
   KukerKey, customer KukerKey adalah calon customer hosting.

## 4. Yang dibangun, urutan fase

Detail tiap fase ada di `logic-modul-komersial.md` bab 10. Urutan disusun
ulang setelah audit Fase 0 (`docs/audit-fase0.md`): isolasi antar-tenant
belum ada, jadi dikerjakan sebelum kuota dan billing.

- **Fase 0 — audit fork.** Selesai, `docs/audit-fase0.md`.
- **Fase 1 — super-admin platform dan role Customer.** Pisahkan admin
  platform dari owner organisasi. Fitur tingkat host (Traefik, update
  server, Docker, Swarm, terminal host, server remote) hanya untuk admin
  platform.
- **Fase 2 — isolasi tenant.** Validasi Compose dan aplikasi di server,
  network per organisasi, domain unik dan label Traefik terkunci, cek
  kepemilikan terminal/log/Docker/secret, limit CPU/RAM wajib.
- **Fase 3 — kuota dan suspend manual.** Tabel plans, plan\_entitlements,
  subscriptions, quota\_reservations, subscription\_events, snapshot suspend.
  Pola reserve/release di semua titik pembuatan resource.
- **Fase 4 — invoice dan pembayaran manual.** Lifecycle subscription,
  cron harian, invoice, tandai lunas manual, aktivasi. Jualan privat mulai
  di sini.
- **Fase 5 — uji restore backup** di VPS kosong.
- **Fase 6 — metering.** Monitoring bawaan dikaitkan ke organisasi,
  agregasi harian, tampilan usage lawan kuota.
- **Fase 7 — QRIS dan checkout** dengan webhook idempotent, provisioning
  otomatis dengan approval.
- **Fase 8 — onboarding publik dan anti-abuse.** Daftar, pilih paket, bayar,
  deteksi penyalahgunaan, suspend karena abuse.

Billing manual boleh di fase awal, asal status subscription dan invoice
tercatat di sistem sejak customer pertama.

## 5. Paket awal, acuan

Angka awal untuk divalidasi hasil ukur, harga keputusan pemilik.
Patokan: biaya VPS Rp90.000/bulan, 3–5 customer harus menutup biaya
plus margin.

| Paket | Service | Database | RAM total | CPU total | Disk |
| --- | --- | --- | --- | --- | --- |
| Starter | 1 aplikasi ringan | 1 kecil | 512 MB | 250m | 2 GB |
| Basic | 2 aplikasi | 1 | 1 GB | 500m | 5 GB |
| Pro Kecil | 3–4 service | 2 | 2 GB | 1000m | 10 GB |

## 6. Perbaikan panel yang menyertai ekspansi

- Forward auth: Google OIDC terkonfigurasi dan auth.kukerjain.dev hidup, tapi
  domain terproteksi masih terbuka setelah sign out. Kode yang memasang
  middleware ke router Traefik tidak berubah saat rombak. Dugaan pertama:
  cookie sesi proxy di `.kukerjain.dev` masih tersimpan, karena sign out dari
  panel atau Google tidak menghapusnya. Uji ulang di jendela incognito, lalu cek
  `middlewares:` di `/etc/kukernet/traefik/dynamic/<appName>.yml`. Forward auth
  hanya berlaku untuk Application, bukan Docker Compose. Harus beres sebelum
  proteksi domain dijual.
- Network dan path: sudah sesuai. Server memakai `kukernet-network` dan
  `/etc/kukernet` sejak rebrand, sama dengan rujukan di katalog template.
- Katalog template: sudah muncul di panel (804 template). Server membaca
  `meta.json` setiap daftar dibuka, jadi update katalog cukup di situs
  template.kukerjain.dev. Situs katalog wajib menyertakan file `LICENSE` MIT
  dari sumbernya.
- Kapasitas build: build Node/Next memakan hampir seluruh CPU VPS 2 core selama
  beberapa menit. Pertimbangkan build di CI (GitHub Actions) dan deploy dari
  image untuk customer.

## 7. Keputusan yang masih di tangan pemilik

- Harga tiap paket dan periode billing.
- Gateway pembayaran QRIS yang dipakai.
- Masa tenggang sebelum suspend, dan masa retensi data sebelum terminate.
- Pola subdomain customer.
- Syarat layanan, termasuk batas penggunaan yang dilarang.
- Kapan pendaftaran publik dibuka.

## 8. Kriteria siap jualan

- Customer bisa daftar, bayar, dan deploy tanpa dibantu manual, atau
  dibantu manual dengan status tercatat rapi di sistem.
- Kuota tidak bisa ditembus lewat UI maupun API.
- Tenant tidak bisa mengakses file host, container, atau data tenant lain
  lewat Compose, template, terminal, maupun API.
- Suspend dan unsuspend teruji, data customer selamat melewati keduanya.
- Backup terjadwal jalan dan restore pernah diuji.
- Webhook pembayaran dobel tidak mengaktifkan subscription dua kali.
- Semua transisi status tercatat di audit log.