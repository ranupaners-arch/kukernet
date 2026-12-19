# Membangun katalog template di `template.kukerjain.dev`

Panduan ini menjelaskan apa yang dibaca KukerNet dari situs template, cara
menyusun file-nya, dan cara mengetes sebelum domainnya siap.

Semua perilaku di sini diambil dari kode:

- `packages/server/src/templates/github.ts`: mengambil file dari situs template
- `packages/server/src/templates/processors.ts`: memproses `template.toml`
- `apps/kukernet/server/api/routers/compose.ts` (`templates`, `getTags`,
  `deployTemplate`): memakai hasilnya
- `apps/kukernet/src/components/dashboard/project/add-template.tsx`: tampilan

## 1. Cara kerjanya

Situs template cukup berupa **file statis**. Tidak perlu backend, database
atau API.

```
Browser ──(buka "Add Template")──▶ KukerNet server
                                     │
                                     ├─ GET <base>/meta.json            daftar template + tag
                                     │
Browser ◀──(daftar)──────────────────┘
Browser ──GET <base>/blueprints/<id>/<logo>──▶ situs template      (tag <img>, langsung dari browser)

Browser ──(klik Deploy)──▶ KukerNet server
                             ├─ GET <base>/blueprints/<id>/template.toml
                             ├─ GET <base>/blueprints/<id>/docker-compose.yml
                             └─ GET <base>/blueprints/<id>/<logo>   disimpan sebagai ikon layanan
```

Hal yang perlu diketahui:

- `meta.json`, `template.toml`, `docker-compose.yml` dan logo untuk ikon diambil
  **oleh server KukerNet**, bukan oleh browser. Jadi tidak perlu header CORS.
- Logo di daftar template dimuat browser lewat tag `<img>`. Ini juga tidak
  butuh CORS, tapi situsnya harus bisa diakses dari browser pengguna.
- Setiap request punya batas waktu **10 detik**.
- Kalau `meta.json` gagal diambil (situs belum ada, 404, timeout), daftar
  template kosong dan UI menampilkan "No templates found". Halaman tidak rusak.
- `<base>` adalah base URL katalog. Defaultnya `https://template.kukerjain.dev`,
  dan bisa diganti lewat env `TEMPLATES_BASE_URL` di server
  (`packages/server/src/constants/index.ts`). Pengguna juga bisa mengisi base
  URL lain di kolom **Base URL** pada dialog Add Template. Nilai itu disimpan di
  `localStorage` browser. Garis miring di akhir base URL dibuang otomatis.

## 2. Struktur folder

Letakkan file berikut di root situs `template.kukerjain.dev`:

```
template.kukerjain.dev/
├── meta.json
└── blueprints/
    ├── uptime-kuma/
    │   ├── docker-compose.yml
    │   ├── template.toml
    │   └── logo.svg
    └── n8n/
        ├── docker-compose.yml
        ├── template.toml
        └── logo.png
```

Aturan:

- Nama folder di `blueprints/` **harus sama persis** dengan `id` di
  `meta.json`. URL-nya dibentuk dari `id` itu.
- Nama file `docker-compose.yml` dan `template.toml` tidak bisa diganti.
- Nama file logo bebas, asal sama dengan field `logo` di `meta.json`. Format
  yang dikenali: `png`, `jpg`, `jpeg`, `svg`, `webp`, `gif`.
- Logo yang dipakai sebagai ikon layanan dibatasi sekitar **1,5 MB** (setelah
  base64 maksimal 2 MB). Logo yang lebih besar tetap tampil di daftar, tapi
  layanan dibuat tanpa ikon.

## 3. `meta.json`

Satu array berisi semua template. Field yang dibaca:

| Field | Wajib | Isi |
|---|---|---|
| `id` | ya | Nama folder di `blueprints/`. Huruf kecil dan `-` |
| `name` | ya | Nama tampilan |
| `description` | ya | Deskripsi singkat |
| `version` | ya | Versi aplikasi (teks bebas) |
| `logo` | ya | Nama file logo di folder template |
| `links.github` | ya | URL repo aplikasinya |
| `links.website` | tidak | Situs resmi aplikasi |
| `links.docs` | tidak | Dokumentasi aplikasi |
| `tags` | ya | Array tag. Dipakai filter tag di UI |

Contoh:

```json
[
  {
    "id": "uptime-kuma",
    "name": "Uptime Kuma",
    "description": "Monitoring uptime yang mudah dipakai.",
    "version": "1.23.16",
    "logo": "logo.svg",
    "links": {
      "github": "https://github.com/louislam/uptime-kuma",
      "website": "https://uptime.kuma.pet",
      "docs": "https://github.com/louislam/uptime-kuma/wiki"
    },
    "tags": ["monitoring"]
  }
]
```

## 4. `template.toml`

File ini mengatur variabel, domain, environment dan file mount untuk satu
template. Bagian yang dibaca adalah `[variables]` dan `[config]`.

### 4.1 Contoh lengkap

```toml
[variables]
main_domain = "${domain}"
db_password = "${password:32}"
secret_key = "${base64:48}"

[config]

[[config.domains]]
serviceName = "uptime-kuma"
port = 3001
host = "${main_domain}"
# path = "/"           # opsional

[config.env]
UPTIME_KUMA_URL = "https://${main_domain}"
DB_PASSWORD = "${db_password}"
SECRET_KEY = "${secret_key}"
DEBUG = false

[[config.mounts]]
filePath = "/config/app.conf"
content = """
url = https://${main_domain}
password = ${db_password}
"""
```

### 4.2 `[variables]`

Nilai yang dibuat sekali, lalu bisa dirujuk di domain, env dan mount dengan
`${nama_variabel}`. Variabel boleh merujuk variabel lain.

Variabel `APP_NAME` selalu tersedia otomatis. Isinya nama unik layanan compose:
nama project dan `id` template yang di-slugify, lalu 6 karakter acak. Contoh
nyata dari project `uji-template` dan template `uptime-kuma`:
`ujitemplate-uptimekuma-cyokqn`.

### 4.3 Fungsi bawaan

Bisa dipakai di `[variables]`, `host`, `[config.env]` dan `[[config.mounts]]`:

| Sintaks | Hasil |
|---|---|
| `${domain}` | Domain acak `<proyek>-<hash>-<ip-server>.sslip.io` |
| `${password}` / `${password:N}` | Password huruf kecil dan angka, 16 / N karakter |
| `${base64}` / `${base64:N}` | N byte acak dalam base64 (default 32) |
| `${hash}` / `${hash:N}` | Hex acak, 8 / N karakter |
| `${uuid}` | UUID v4 |
| `${jwt}` | JWT HS256 acak (berlaku sampai 2030-01-01) |
| `${jwt:N}` | Bukan JWT: hex dari N byte acak (2N karakter) |
| `${jwt:secret_var:payload_var}` | JWT bertanda tangan dari variabel lain |
| `${timestamp}` / `${timestampms}` | Waktu sekarang dalam milidetik |
| `${timestamps}` | Waktu sekarang dalam detik |
| `${timestampms:2030-01-01}` / `${timestamps:...}` | Waktu tanggal tertentu |
| `${randomPort}` | Angka acak 0–65534 |
| `${username}` / `${email}` | Username / email palsu (faker) |

Tips: buat password dan secret di `[variables]`, lalu rujuk dari env dan mount.
Kalau `${password}` ditulis langsung di dua tempat, hasilnya dua password yang
berbeda.

### 4.4 `[[config.domains]]`

Satu blok per domain.

- `serviceName` (wajib): nama service di `docker-compose.yml`.
- `port` (wajib): port di dalam container yang dituju Traefik.
- `host` (opsional): kalau kosong, domain `sslip.io` acak dibuat otomatis.
- `path` (opsional).

Domain yang tidak lolos pembatasan domain organisasi dilewati, dan
pengguna mendapat daftar domain yang dilewati.

### 4.5 `[config.env]`

Bisa ditulis sebagai tabel (`KEY = "nilai"`) atau array:

```toml
[config]
env = ["KEY_A=nilai", "KEY_B=${db_password}"]
```

Hasilnya masuk ke tab **Environment** layanan compose, satu baris `KEY=nilai`
per entri. Di `docker-compose.yml`, nilai ini dirujuk sebagai `${KEY}`.

### 4.6 `[[config.mounts]]`

Membuat file mount untuk layanan compose. `filePath` adalah path file dan
`content` isinya. Keduanya mendukung variabel.

## 5. `docker-compose.yml`

Compose biasa. Yang perlu dijaga:

- Nama service harus sama dengan `serviceName` di `[[config.domains]]`.
- Rujuk env dari `template.toml` dengan `${KEY}`.
- Disarankan memakai `expose` untuk port yang diakses lewat domain, bukan
  `ports`. Traefik meneruskan trafik ke port di dalam container, sehingga port
  tidak perlu dibuka ke host.

Contoh:

```yaml
services:
  uptime-kuma:
    image: louislam/uptime-kuma:1.23.16
    restart: unless-stopped
    expose:
      - 3001
    environment:
      - UPTIME_KUMA_URL=${UPTIME_KUMA_URL}
    volumes:
      - uptime-kuma-data:/app/data

volumes:
  uptime-kuma-data: {}
```

## 6. Menaruhnya online

Pilihan hosting, semuanya cukup karena situsnya statis:

- **Di KukerNet sendiri.** Buat aplikasi static (misalnya image `nginx` atau
  build type static) dari repo katalog, lalu pasang domain
  `template.kukerjain.dev`.
- **Hosting statis lain** seperti GitHub Pages, Cloudflare Pages atau Netlify.

Saran:

- Pakai HTTPS.
- Cache `meta.json` sebentar (misalnya `Cache-Control: max-age=300`), supaya
  template baru cepat terlihat.
- Simpan katalog di repo git tersendiri (misalnya `kukernet-templates`), dengan
  struktur folder persis seperti bagian 2.

## 7. Mengetes sebelum domainnya siap

Di self-hosted, KukerNet boleh mengambil katalog dari `localhost`. Jadi katalog
bisa dites langsung di laptop:

1. Di folder katalog, jalankan server statis:
   ```bash
   cd kukernet-templates
   python3 -m http.server 8080
   ```
2. Pastikan `http://localhost:8080/meta.json` terbuka di browser.
3. Jalankan KukerNet (`pnpm run dev` dari root repo), buka sebuah project, lalu
   **Add Template**.
4. Isi kolom **Base URL** dengan `http://localhost:8080` (tanpa `/` di akhir).
5. Daftar template dan logonya harus muncul. Klik **Deploy** pada satu template,
   lalu cek bahwa:
   - layanan compose terbuat dengan ikon,
   - tab Environment berisi env dari `template.toml`,
   - domain terbuat sesuai `[[config.domains]]`,
   - file mount ada (kalau dipakai).

Deploy sungguhan butuh Docker di mesin itu. Tanpa Docker, langkah 1 sampai 5
tetap bisa mengecek format katalog.

Contoh di bagian 3 sampai 5 sudah dites dengan cara ini. Hasil deploy-nya:

```
appName : ujitemplate-uptimekuma-cyokqn
icon    : data:image/svg+xml;base64,...
env     : UPTIME_KUMA_URL=https://ujitemplate-uptimekuma-302226-127-0-0-1.sslip.io
          SECRET_KEY=<64 karakter base64>
domain  : ujitemplate-uptimekuma-302226-127-0-0-1.sslip.io -> uptime-kuma:3001
```

## 8. Template yang dipakai onboarding

Langkah onboarding untuk akun baru menampilkan tombol untuk empat template
berikut (`apps/kukernet/src/components/dashboard/onboarding/steps/deploy-step.tsx`).
Supaya tombol itu berfungsi, katalog perlu menyediakan `id` dan nama file logo
yang sama persis:

| `id` | File logo |
|---|---|
| `wordpress` | `wordpress.png` |
| `ghost` | `ghost.jpeg` |
| `n8n` | `n8n.png` |
| `uptime-kuma` | `uptime-kuma.png` |

Kalau ingin template unggulan yang berbeda, ubah daftar `CURATED_TEMPLATES` di
file tersebut.

## 9. Checklist sebelum menambah template

- [ ] `id` di `meta.json` sama dengan nama folder di `blueprints/`
- [ ] Folder berisi `docker-compose.yml`, `template.toml` dan file logo
- [ ] `logo` di `meta.json` sama dengan nama file logo
- [ ] `serviceName` di `template.toml` ada di `docker-compose.yml`
- [ ] Password dan secret dibuat di `[variables]`, bukan ditulis ulang
- [ ] `meta.json` valid JSON, dan `template.toml` valid TOML
- [ ] Sudah dites lewat Base URL lokal (bagian 7)

## 10. Catatan lisensi

Kalau menyalin template dari katalog pihak lain,
cek dulu lisensi repo sumbernya. Template yang ditulis sendiri tidak punya
batasan ini.
