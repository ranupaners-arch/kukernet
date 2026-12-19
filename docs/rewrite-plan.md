# Rencana tulis ulang fitur

Enam fitur di bawah ini masih memakai kode dengan lisensi terbatas. Tulis ulang
satu fitur per rilis dengan desain dan struktur sendiri, berdasarkan dokumentasi
`better-auth` dan skema tabel yang sudah ada (skema boleh dipakai ulang). Jangan
salin kode lama; hapus file lama setelah versi baru lolos test.

| Urutan | Fitur | File yang diganti | Status |
|---|---|---|---|
| 1 | Whitelabeling | `server/api/routers/whitelabeling.ts`, `packages/server/src/services/whitelabeling.ts`, `src/components/whitelabeling/*` | ✅ |
| 2 | Audit log | `server/api/routers/audit-log.ts`, `packages/server/src/services/audit-log.ts`, `src/components/audit-logs/*` | ✅ |
| 3 | Custom role | `server/api/routers/custom-role.ts`, `src/components/roles/manage-custom-roles.tsx` | ✅ |
| 4 | Forward auth | `server/api/routers/forward-auth.ts`, `packages/server/src/services/forward-auth.ts`, `src/components/sso/forward-auth-servers.tsx` | ✅ |
| 5 | SSO (OIDC/SAML) | `server/api/routers/sso.ts`, `packages/server/src/services/sso.ts`, `src/components/sso/{register-oidc-dialog,register-saml-dialog,sign-in-with-sso,sso-settings}.tsx` | ✅ |
| 6 | SCIM | `server/api/routers/scim.ts`, `src/components/sso/scim-dialog.tsx` | ✅ |

Path `server/` dan `src/` relatif ke `apps/kukernet/`.

Per fitur: tulis ulang, pertahankan nama prosedur tRPC dan bentuk data supaya
UI lain dan data di database tetap jalan, lalu typecheck, test, uji runtime,
commit, rilis.
