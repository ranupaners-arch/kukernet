# QRIS Sumopod sandbox di KukerHub

Dibangun lokal 23 Desember 2026. Belum deployment, belum memakai kunci
sandbox asli, belum ada transaksi sandbox atau live. Yang terbukti lokal
memakai mock Sumopod (lihat bukti fase 3).

## Yang dibangun

- `apps/kukernet/server/utils/sumopod-payment.ts`: konfigurasi dari env,
  `createSumopodPayment` (POST `{base}/api/v1/payments`, header `x-api-key`,
  body `order_id`, `amount`, `currency: "IDR"`, `expires_in_hours: 24`,
  `payment_method_type_code: "QRIS"`, return URL opsional), dan
  `verifySumopodWebhook` (token `x-webhook-token` timing-safe bila ada,
  selain itu Svix HMAC-SHA256 dengan secret `whsec_` di-base64-decode atas
  `svix-id.svix-timestamp.rawBody`). QR payload (`qr_string`/`qr_payload`/
  `qr_code`) disimpan dan ditampilkan apa adanya hanya bila respons
  Sumopod memuatnya.
- tRPC `kukerhub.invoiceCreateQris` (owner-only): tagihan belum lunas dibuatkan
  QRIS sejumlah `amountRupiah`. Payment pending yang belum kedaluwarsa dipakai
  ulang; selain itu `order_id` baru `kukerhub-<invoiceId>-<timestamp>`.
  Tanpa API key, hasilnya terstruktur "belum dikonfigurasi" dan UI
  menampilkannya apa adanya.
- Webhook `POST /api/webhooks/sumopod` tanpa login, tanda tangan wajib:
  tanda tangan salah 401 tanpa efek; event/order tidak dikenal dan nominal
  tidak cocok ditolak 4xx tanpa efek; `payment.completed` menandai tagihan
  lunas (`paidAt` dari `data.paid_at` bila ada); `payment.failed`/
  `payment.expired` hanya mengubah `paymentStatus` bila belum lunas;
  `payment.test` diterima tanpa efek. Idempotent per event
  (`kukerhub_payment_event.eventKey` unik, dari `svix-id` bila ada),
  pengulangan membalas 200 `duplicate` tanpa efek ganda.
- UI KukerHub section Tagihan: tombol "Buat QRIS sandbox/live" sesuai
  environment, status pembayaran, link pembayaran, QR payload mono yang bisa
  disalin, dan kedaluwarsa. Section Pengaturan menampilkan status QRIS
  (environment, host base URL, webhook secret/token terisi atau tidak)
  tanpa nilai secret.

## Env yang harus diisi Ranupane lewat secure flow

Jangan pernah menaruh nilai asli di repo, chat, atau dokumen ini.

- `SUMOPOD_PAYMENT_ENV=sandbox` (default) atau `live`
- `SUMOPOD_PAYMENT_API_KEY` (kunci sandbox untuk uji)
- `SUMOPOD_PAYMENT_BASE_URL` opsional; default sandbox
  `https://api-pay-sandbox.sumopod.com`, live `https://api-pay.sumopod.com`
- `SUMOPOD_WEBHOOK_SIGNING_SECRET` (`whsec_...` dari dashboard Sumopod)
- `SUMOPOD_WEBHOOK_TOKEN` opsional
- `SUMOPOD_SUCCESS_RETURN_URL` / `SUMOPOD_CANCEL_RETURN_URL` opsional

Peringatan: jangan memakai kunci produksi/live untuk uji. Sandbox dan live
memakai server dan kunci berbeda.

## Urutan menyambung kunci sandbox asli

1. Isi env di atas lewat secure flow dengan kunci sandbox, restart KukerNet.
2. Expose URL webhook publik `https://<host-kukernet>/api/webhooks/sumopod`
   dan daftarkan di dashboard Sumopod sandbox (signing secret-nya yang
   diisi ke `SUMOPOD_WEBHOOK_SIGNING_SECRET`).
3. Buat tagihan uji di KukerHub, klik "Buat QRIS sandbox", cek link/QR muncul.
4. Bayar di sandbox Sumopod.
5. Cek tagihan jadi lunas satu kali; kirim ulang webhook yang sama dari
   dashboard bila bisa, hasilnya harus `duplicate` dan tetap lunas satu kali.

## Status provider adapter

Terbukti di foundation (`kukernet-business-foundation`): adapter lokal,
AxonHub lokal, katalog sync, dan QRIS mock (create payment + webhook
idempotent dengan mock). Di KukerNet fase ini: alur yang sama terbukti lokal
dengan mock Sumopod, termasuk tanda tangan salah ditolak dan pengulangan
webhook tidak melunasi dua kali.

Masih menunggu: kunci sandbox Sumopod asli + webhook secret lewat secure
flow, URL webhook publik, pembayaran sandbox asli sampai `completed`/
`failed`/`expired`, kunci provider asli untuk provisioning, rekonsiliasi,
refund, dan QRIS live uang asli.
