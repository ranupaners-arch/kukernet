# Audit Fase 0: Modul Komersial KukerNet

Langkah 1 dari bagian 10 `logic-modul-komersial.md`. Hanya audit statis kode, tidak ada kode fitur, tidak ada yang dijalankan.
Branch `build-basis`. Path relatif ke root repo. Nomor baris diambil dari hasil baca kode; beberapa (ditandai `~`) perkiraan dan harus dicek ulang sebelum patch.

Ringkasan temuan utama:

- **Tidak ada super-admin platform.** Yang ada hanya "instance owner" (`webServerSettings.instanceOwnerId`), dan hampir semua prosedur host-level hanya memakai `adminProcedure` (owner/admin organisasi mana pun).
- **Compose tidak divalidasi sama sekali** (privileged, docker.sock, host bind, `network_mode: host`), jadi setara root di host.
- **Semua tenant berbagi satu overlay `kukernet-network`**; database antar-customer bisa dijangkau lewat nama service.
- **Tidak ada kuota/entitlement di mana pun**, dan limit CPU/RAM bersifat opsional (nullable).
- Fondasi bagus: label `kukernet.organization.id` sudah terpasang di container, queue deploy in-memory dengan concurrency per server, node-schedule sudah dipakai, agent metrics tersimpan di Postgres.

---

## 1. Schema Drizzle aktual

Direktori: `packages/server/src/db/schema/`. Rantai kepemilikan: `organization` ← `project.organizationId` ← `environment.projectId` ← tabel service (`environmentId`). Service punya `serverId` opsional → `server` (yang punya `organizationId` sendiri).

### 1.1 Tabel dan relasi ke organization

| Tabel (pgTable) | File:baris | Kolom kunci | Relasi ke organization |
|---|---|---|---|
| `user` | `user.ts:26` | `id`, `email`, `role` (default `"user"`, `:51`), `banned`, `enablePaidFeatures` | Global; lewat `member` / `organization.ownerId` |
| `organization` | `account.ts:60` | `id`, `name`, `slug`, `metadata` (text, `:68`), `defaultRole`, `ownerId`, `signInRequirement` | Akar |
| `member` | `account.ts:133` | `organizationId`, `userId`, `role` (text bebas), `isDefault`, `can*` boolean (`:150-168`), `accessed*` array (`:169-188`) | Langsung |
| `invitation` | `account.ts:202` | `organizationId`, `email`, `role`, `status`, `expiresAt`, `inviterId` | Langsung |
| `organization_role` | `account.ts:85` | `organizationId`, `role`, `permission` (JSON text), `allowedDomains[]`, `requireHttps` | Langsung |
| `session` | `session.ts:5` | `userId`, `activeOrganizationId` (text, tanpa FK, `:16`) | Referensi lunak |
| `project` | `project.ts:11` | `projectId`, `name`, `env` | Langsung: `organizationId` notNull FK (`:22`) |
| `environment` | `environment.ts:16` | `environmentId`, `projectId` (`:27`), `isDefault`, `env` | Via project |
| `application` | `application.ts:91` | `applicationId`, `appName` unik, `environmentId` (`:234`), `serverId` (`:254`), `buildServerId` | Via environment→project |
| `compose` | `compose.ts:47` | `composeId`, `composeFile`, `command`, `composeType`, `isolatedDeployment` (`:102`, default false), `environmentId` (`:111`), `serverId` (`:135`) | Via environment |
| `postgres` | `postgres.ts:50` | `environmentId` (`:95`), `serverId` (`:99`), `externalPort` | Via environment |
| `mysql` | `mysql.ts:50` | `environmentId` (`:95`), `serverId` (`:99`) | Via environment |
| `mariadb` | `mariadb.ts:50` | `environmentId` (`:97`), `serverId` (`:101`) | Via environment |
| `mongo` | `mongo.ts:50` | `environmentId` (`:93`), `serverId` (`:97`) | Via environment |
| `redis` | `redis.ts:47` | `environmentId` (`:89`), `serverId` (`:93`) | Via environment |
| `libsql` | `libsql.ts:48` | `environmentId` (`:99`), `serverId` (`:103`) | Via environment |
| `domain` | `domain.ts:26` | `host`, `applicationId` / `composeId` / `previewDeploymentId` (nullable) | Via service atau preview |
| `deployment` | `deployment.ts:27` | `applicationId`, `composeId`, `serverId`, `previewDeploymentId`, `scheduleId`, `backupId`, `volumeBackupId`, timestamps, `status` | Tidak langsung (via service/server) |
| `backup` | `backups.ts:35` | `destinationId`, `postgresId`/`mysqlId`/`mariadbId`/`mongoId`/`composeId`/`libsqlId`, `schedule`, `keepLatestCount` | Via service + `destination` |
| `volume_backup` | `volume-backups.ts:23` | FK ke tiap jenis service (`:40-64`), `destinationId`, `cronExpression` | Via service |
| `schedule` | `schedule.ts:21` | `applicationId`, `composeId`, `serverId`, `organizationId` (`:49`, nullable), `cronExpression` | Langsung (nullable) + via service/server |
| `server` | `server.ts:37` | `serverId`, `ipAddress`, `serverType` (deploy/build), `buildsConcurrency`, `agentConfig` | Langsung: `organizationId` notNull FK (`:57`) |
| `mount` | `mount.ts:30` | `type` (bind/volume/file), `hostPath`, `volumeName`, `mountPath`, FK per jenis service | Via service |
| `port` | `port.ts:11` | `applicationId` (`:21`), `publishedPort`, `targetPort` | Via application |
| `preview_deployments` | `preview-deployments.ts:12` | `applicationId` (`:28`), `domainId` (`:33`) | Via application |
| `agent_metric` | `agent-metric.ts:64-85` | `serverId` (nullable), `type`, `host`, `containers` (jsonb) | Via `serverId` saja, **tidak ada `organizationId`** |
| `network` | `network.ts` | `organizationId` | Langsung |
| `tag`, `sandbox` | `tag.ts:22`, `sandbox.ts:59` | | Langsung |

Tidak ada kolom `isPlatformAdmin` / `superadmin` / `isOwner`. `organization` dan `member` tidak punya kolom kuota; `organization.metadata` (text bebas) bisa dipakai sebagai tempat sementara tetapi lebih baik tabel baru sesuai spec 2.x.

### 1.2 Letak resource limit

Semua kolom `text` nullable tanpa default, kecuali `replicas`. Diparse di `calculateResources` (`packages/server/src/utils/docker/utils.ts:648-673`): memori sebagai bytes, CPU sebagai NanoCPUs.

| Tabel | `memoryLimit/Reservation`, `cpuLimit/Reservation` | `shmSize` | `replicas` | JSON swarm (nullable) |
|---|---|---|---|---|
| `application` | `application.ts:133-136` | `:137` | `:212` integer default 1 notNull | `:199-210` (health, restart, placement, update, rollback, mode, labels, network, stopGrace, endpointSpec, logDriver, ulimits) |
| `postgres` | `postgres.ts:68-72` | `:73` | `:90` | `:78-89` |
| `mysql` | `mysql.ts:69-72` | `:73` | `:90` | `:78-89` |
| `mariadb` | `mariadb.ts:70-73` | `:74` | `:92` | `:80-91` |
| `mongo` | `mongo.ts:67-70` | `:71` | `:88` | `:76-87` |
| `redis` | `redis.ts:63-66` | `:67` | `:87` | `:78-86` |
| `libsql` | `libsql.ts:68-71` | tidak ada | `:90` | tidak diekstrak |
| `compose` | **tidak ada** | tidak ada | tidak ada | tidak ada. Limit hanya dari isi compose file |

`replicas` hanya dipakai bila `modeSwarm` kosong (`utils/docker/utils.ts:675-725`).

### 1.3 Label Docker yang memetakan container → organization

`packages/server/src/utils/docker/kukernet-labels.ts:1-27` (`buildKukernetLabels`) menghasilkan `kukernet.organization.id`, `kukernet.project.id`, `kukernet.project`, `kukernet.environment.id`, `kukernet.environment`, `kukernet.application.id`, `kukernet.application`, opsional `kukernet.service`.

| Jenis | Titik pasang |
|---|---|
| Application | `utils/builders/index.ts:210-221` (label di `ContainerSpec.Labels`, **bukan** label service) |
| Database | `utils/databases/{postgres,mysql,mariadb,mongo,redis,libsql}.ts` (mis. `postgres.ts:103-105`) |
| Compose | `utils/docker/domain.ts:233-247` (per service dalam compose) |

Catatan: saat `service.update`, label service dipertahankan apa adanya (`builders/index.ts:271-274`); label KukerNet hanya di level container. Mapping metering per organization sudah mungkin lewat label ini, tetapi agent belum membacanya (bagian 7).

---

## 2. Titik enforcement kuota (spec 3.3)

Router: `apps/kukernet/server/api/routers/`. Tidak ada satu pun pengecekan kuota. Pola umum: `protectedProcedure` + cek di badan (`checkServiceAccess(ctx, projectId, "create")` dll). Tidak ada choke point tunggal; hook paling mendekati adalah `addNewService` / `addNewProject` / `addNewEnvironment` (dipanggil setelah create), tetapi itu terlambat untuk reserve (spec butuh reserve sebelum create).

### 2.1 Create / naik resource lewat tRPC

| Router | Prosedur | File:baris | Resource | Guard sekarang |
|---|---|---|---|---|
| project | `create` | `project.ts:85` | project + env default | `checkProjectAccess("create")` `:89` |
| project | `duplicate` | `project.ts:776` | env + N service | `checkProjectAccess("create")` `:805` |
| environment | `create` | `environment.ts:39` | environment | `checkEnvironmentCreationPermission` `:43` |
| environment | `duplicate` | `environment.ts:273` | env + service | hanya `read` `:277`, perlu dicek isi |
| application | `create` | `application.ts:96` | service | `checkServiceAccess("create")` `:103` |
| application | `deployNginxQuickstart` | `application.ts:153` | service + deploy | `:164` |
| application | `update` (cpu/mem/replicas) | `application.ts:784` | limit | `service:["create"]` `:787`, **tanpa batas atas** |
| application | `setHighAvailability` | `application.ts:979` | replika swarm | `:987` |
| application | `deploy` / `redeploy` | `application.ts:884` / `:453` | job build | `deployment:["create"]` |
| application | `start` | `application.ts:431` | menyalakan service | `:434` |
| application | `dropDeployment` | `application.ts:1048` | upload zip + build | `:1064` |
| application | `move` | `application.ts:1125` | pindah env | `:1134` |
| compose | `create` | `compose.ts:96` | service | `:103` |
| compose | `update` | `compose.ts:205` | isi compose | `service:["create"]` `:208` |
| compose | `deployTemplate` | `compose.ts:567` | compose + domain + mount | `:579`; `baseUrl` dari user |
| compose | `processTemplate` | `compose.ts:816` | terapkan template | `:825` |
| compose | `import` | `compose.ts:950` | impor base64 | `:959` |
| compose | `deploy` / `redeploy` | `compose.ts:426` / `:465` | job build | `deployment:["create"]` |
| compose | `start` | `compose.ts:518` | start stack | `:521` |
| compose | `randomizeCompose` / `isolatedDeployment` | `compose.ts:377` / `:393` | tulis ulang compose | `:380` / `:396` |
| ai | `deploy` | `ai.ts:418` | compose dari template AI | `withPermission("ai","read")` saja; badan cek `:423` |
| postgres | `create` / `update` / `deploy` / `saveExternalPort` | `postgres.ts:64` / `:405` / `:231` / `:198` | DB / limit / port host | `:71`, `:409`, `:234`, `:201` |
| mysql | idem | `mysql.ts:63` / `:396` / `:227` / `:194` | | `update` `:401` |
| mariadb | idem | `mariadb.ts:63` / `:378` / `:223` / `:190` | | `:383` |
| mongo | idem | `mongo.ts:62` / `:400` / `:228` / `:195` | | `:405` |
| redis | idem | `redis.ts:60` / `:381` / `:251` / `:218` | | `:386` |
| libsql | idem | `libsql.ts:51` / `:401` / `:239` / `:177` | | `saveExternalPorts` `:181`; izin `update` belum dibaca |
| domain | `create` | `domain.ts:42` | domain + rute Traefik | `domain:["create"]` `:57/62/70`, `assertDomainAllowed` |
| domain | `generateDomain` | `domain.ts:116` | host acak | `withPermission("domain","create")` |
| mount | `create` | `mount.ts:31` | volume/bind/file | `volume:["create"]` `:34`, `assertCanUseBindMount` |
| port | `create` | `port.ts:18` | port publish | `:22` |
| volume-backups | `create` / `runManually` | `volume-backups.ts:89` / `:280` | jadwal backup | `:112` / `:294` |
| backup | `create` | `backup.ts:91` | jadwal backup DB | `backup:["create"]` `:103` |
| backup | `manualBackup*` | `backup.ts:246-412` | backup sekali jalan | per service |
| schedule | `create` | `schedule.ts:32` | cron job | `schedule:["create"]` `:43/47` |
| preview-deployment | `redeploy` | `preview-deployment.ts:59` | job build | `:71-75` |
| server | `create` | `server.ts:100` | remote server | `withPermission("server","create")` |
| server | `update` / `updateBuildsConcurrency` | `server.ts:567` / `:611` | konfigurasi | idem |
| cluster | `addWorker` / `addManager` | `cluster.ts:89` / `:124` | node swarm | idem |
| transfer | `start` | `transfer.ts:9` | pindah service ke server lain | `:20` |
| project-export-import | `import` | `project-export-import.ts:75` | buat ulang project | `assertTransferPermission` `:84` |
| sandbox | `create` / `exec` | `sandbox.ts:39` / `:101` | sandbox | `withPermission("sandbox","create")` |
| organization | `create` | `organization.ts:34` | organisasi baru | hanya instance owner (cek di badan) |
| organization | `inviteMember` | `organization.ts:472` | undangan (insert `:558`) | `member:["create"]` + verifikasi sensitif |
| user | `createUserWithCredentials` / `sendInvitation` / `createApiKey` | `user.ts:728` / `:753` / `:648` | user / undangan / API key | idem |
| registry / destination | `create` | `registry.ts:28` / `destination.ts:87` | | `withPermission` |

### 2.2 Jalur non-tRPC yang membuat deployment

Routing: `apps/kukernet/server/server.ts:71-115`. Semua memanggil `myQueue.add("deployments", ...)`.

| Path | Handler | File:baris | Auth |
|---|---|---|---|
| `POST /api/deploy/github` | `routes/deploy/github.ts` | tag `:134-206`, push `:226-329`, preview PR `:376-530` | HMAC webhook (`:76-89`), tanpa sesi |
| `POST /api/deploy/<refreshToken>` | `routes/deploy/refresh-token.ts` | queue `:283` | token di URL, wajib `autoDeploy` |
| `POST /api/deploy/compose/<refreshToken>` | `routes/deploy/compose.ts` | queue `:206` | token, `autoDeploy` `:48-52` |
| `/api/*` lainnya | `routes/openapi.ts` (`server.ts:115`) | | API key; semua mutasi di 2.1 terjangkau lewat REST |

Batas satu-satunya yang ada: `previewLimit` per aplikasi (default 3, `github.ts:468-473`). Preview baru dibuat lewat `createPreviewDeployment` (`packages/server/src/services/preview-deployment.ts:185`) dan melewati semua `checkService*`.

### 2.3 Jalur yang melewati hook `addNew*` (perlu dijaga eksplisit)

`project.duplicate`, `environment.duplicate`, `project-export-import.import`, `transfer.start`, webhook preview (`createPreviewDeployment`), `createComposeByTemplate`.

### 2.4 Saran tempat pasang `withQuota`

Bungkus di lapisan service (`packages/server/src/services/{application,compose,postgres,...}.ts` fungsi `createX`) bukan hanya router, supaya `duplicate`/`import`/template/webhook ikut tercakup. Untuk update limit: `application.update` (`application.ts:784`) dan `*.update` setiap router database.

---

## 3. Sistem permission

### 3.1 Middleware (`apps/kukernet/server/api/trpc.ts`)

| Procedure | Baris | Perilaku |
|---|---|---|
| `publicProcedure` | `:168-230` | `auditedProcedure`, tanpa auth |
| `signInRequirementProcedure` | `:187-205` | tolak bila `session.signInBlock` (2FA/passkey wajib), kecuali whitelist |
| `protectedProcedure` | `:240-254` | wajib sesi+user. **Tanpa cek izin** |
| `adminProcedure` | `:274-290` | `ctx.user.role` harus persis `"owner"` atau `"admin"` pada organisasi aktif. Custom role gagal |
| `cliProcedure` | `:256-272` | sama dengan admin |
| `ownerProcedure` | `:292-297` | admin + `role === "owner"` |
| `selfHostedProcedure` | `:299-301` | alias `protectedProcedure` (sisa `IS_CLOUD`, sudah tidak ada) |
| `instanceOwnerProcedure` | `:303-312` | `isInstanceOwner(ctx.user.id)` |
| `withPermission(resource, action)` | `:370-378` | `protectedProcedure` + `checkPermission` |
| `withAnyPermission` | `:380-398` | lolos bila salah satu aksi true |
| `requireSensitiveVerification` | `:341-352` | gerbang verifikasi aksi sensitif |
| `createTRPCContext` | `:94-122` | `validateRequest` → `activeOrganizationId` & `role` |

Mayoritas router resource memakai `protectedProcedure` lalu cek di badan: `checkServiceAccess`, `checkServicePermissionAndAccess`, `checkProjectAccess`, `checkEnvironmentAccess` (`packages/server/src/services/permission.ts:293-443`).

### 3.2 Resolusi role

- Statement: `packages/server/src/lib/access-control.ts:14-56`. Role statis `ownerRole` (`:92`), `adminRole` (`:134`, sama dengan owner minus hapus organisasi), `memberRole` (`:179`).
- `memberRole`: baca `service/environment/ac`; penuh untuk `volume, deployment, envVars, backup, volumeBackup, schedule, domain`; kosong untuk `project, docker, traefikFiles, api, server, sshKeys, gitProviders, registry, destination, sandbox, member`.
- `enterpriseOnlyResources` (`access-control.ts:63-85`): untuk owner/admin cek dilewati; untuk member **ikut berlaku** lewat role statis. Custom role memakainya penuh.
- `resolveRole` (`permission.ts:53-83`): role statis, atau gabung baris `organization_role`. `checkPermission` (`:85-136`) memanggil `findMemberByUserId` (UNAUTHORIZED bila bukan anggota), lalu `role.authorize`, lalu fallback kolom legacy `can*` untuk role `member` (`getLegacyOverrides` `:150-186`).
- Cakupan per-resource untuk non-owner/admin: `member.accessedProjects/Environments/Services/Servers`.
- Custom role dibuat lewat better-auth `dynamicAccessControl` (`lib/auth.ts:764-775`, maks 10 per organisasi) dan router `custom-role.ts`. `allowedDomains` / `requireHttps` hanya berlaku bila role **custom** dengan pola tidak kosong (`permission.ts:554-571`).

### 3.3 Super-admin platform vs owner organisasi

**Tidak ada super-admin platform terpisah.** Yang ada:

| Konsep | Lokasi | Catatan |
|---|---|---|
| Instance owner | `packages/server/src/services/admin.ts:60-74, 110`, `webServerSettings.instanceOwnerId`; di-set saat sign-up pertama (`lib/auth.ts:543-551`) | Fallback: owner tertua |
| Dipakai oleh | `updateS3EnvAuth` (`settings.ts:485`), `ownership-transfer.ts`, `organization.create` (cek inline) | Hanya itu |
| Plugin better-auth `admin({ adminRoles: [] })` | `lib/auth.ts:784` | Tidak ada admin role, praktis nonaktif |
| `user.role` global | `user.ts:51`, ditimpa jadi role organisasi di `auth.ts:~977` | Bukan role platform |

Akibat: prosedur host-level (`settings.ts`: `reloadServer :134`, `cleanAllDeploymentQueue :143`, `updateServer :592`, `updateTraefikConfig ~:540-561`, `writeTraefikEnv :821`, `togglePanelPort :855`, `updateTraefikPorts :1061`, `setupGPU :1021`, clean* `:250-312`) hanya diguard `adminProcedure`. Tanpa `serverId`, `assertServerAccess` langsung lolos (`packages/server/src/services/server.ts:347-349`) dan perintah jalan di Docker/filesystem host panel. Semua owner/admin organisasi mana pun memegang host.
Spec 1.3 poin 4 (admin platform ≠ owner organisasi) **belum ada** dan harus dibangun: pakai `instanceOwnerProcedure` (atau flag baru) untuk semua prosedur billing admin, `settings.*` host-level, `docker.*`, `swarm.*`, `cluster.*`, dan terminal lokal.

### 3.4 Pembuatan user dan organisasi

| Aspek | Perilaku | File:baris |
|---|---|---|
| Sign-up | Hook `before`: tanpa token undangan, ditolak "Admin is already created" bila sudah ada owner. Dengan header `x-kukernet-token` (id undangan) email harus sama dan undangan `pending`/belum kedaluwarsa. SSO dan SCIM lolos | `lib/auth.ts:492-538` |
| User pertama | Hook `after`: set `instanceOwnerId`, buat "My Organization" + member `owner` `isDefault` | `lib/auth.ts:540-624` |
| Undangan | `organization.inviteMember`, tolak role owner, hanya owner/admin boleh undang admin, kedaluwarsa 48 jam | `organization.ts:472-573` |
| Penerimaan undangan | lewat sign-up token atau endpoint plugin organization (tidak ditemukan prosedur `accept` di router) | `user.ts:591-600` (list) |
| `organization.create` | `protectedProcedure`, tetapi badan wajib instance owner, tanpa batas jumlah | `organization.ts:34-97` |
| Sesi | `activeOrganizationId` diisi dari membership default; request divalidasi ulang terhadap `member` | `auth.ts:626-667`, `:826-996` |
| API key | terikat satu organisasi lewat `metadata.organizationId`; `user.createApiKey` butuh `api:["read"]` (member biasa tidak punya) | `user.ts:648-686`, `auth.ts:~840-900` |
| SSO/SCIM | peran dari `organization.defaultRole` | `services/default-role.ts:5-35` |

Konsekuensi untuk onboarding (spec 7): signup publik saat ini ditutup oleh hook `before`; provisioning otomatis harus membuat user+organisasi+member lewat DB/service langsung (bukan endpoint publik), dan `organization.create` harus dipanggil dengan konteks instance owner atau fungsi service tersendiri.

### 3.5 Kepemilikan resource

Helper: `assertOrganizationOwns` (`permission.ts:293-310`), `findServiceOrganizationId` (`:252-268`), `assertServiceInOrganization`, `assertProjectInOrganization`. Entitas milik organisasi/server memakai pola inline `x.organizationId !== ctx.session.activeOrganizationId` (docker, ssh-key, certificate, destination). Pada sampel yang dibaca, tidak ada prosedur dengan input id tanpa cek organisasi, kecuali yang tercantum di bagian 6.

---

## 4. Stop / start / restart service

| Jenis | Router (stop / start / reload) | Mekanisme | Status |
|---|---|---|---|
| Application | `application.ts:409-429` / `:431-451` / `:315-340` | `stopService` / `startService` (+ varian Remote) di `packages/server/src/utils/docker/utils.ts:113-129` / `:434-450` | `idle` / `done` |
| postgres | `postgres.ts:174-196` / `:149-172` / `:373` | sama | `idle` / `done` |
| mysql | `mysql.ts:170` / `:145` / `:298` | sama | idem |
| mariadb | `mariadb.ts:165` / `:141` / `:346` | sama | idem |
| mongo | `mongo.ts:170` / `:145` / `:299` | sama | idem |
| redis | `redis.ts:194-217` / `:136-159` / `:161-192` | sama | idem |
| libsql | `libsql.ts:152-170` / `:127-150` / `:369` | sama | idem |
| Compose `docker-compose` | `compose.ts:502-517` / `:518-533`; fungsi `services/compose.ts:531-570` (`stopCompose`), `:502-529` (`startCompose`) | stop: `docker compose -p <app> stop`; start: baca config terpasang lalu `docker compose -p <app> start` (`utils/builders/compose.ts:212+`) | `idle` / `done` |
| Compose `stack` | sama | stop: `docker stack rm <app>` (`services/compose.ts:557`); **start tidak menjalankan apa pun** (hanya set status `done`), perlu redeploy | `idle` / `done` |

Detail penting:

- `stopService`: `docker service scale <appName>=0` (`utils.ts:113`). **Menelan error** (log lalu return error, tidak throw), jadi router tetap set status `idle` walau gagal. Job suspend harus memverifikasi sendiri (`docker service ps`/inspect replicas).
- `startService`: `docker service scale <appName>=1` (`utils.ts:434`). **Selalu 1**, mengabaikan `replicas` terkonfigurasi. Untuk unsuspend service dengan replicas > 1 perlu scale ke nilai `replicas` dari DB (`modeSwarm` bila ada).
- Tidak ada prosedur `restart`; `reload` setara: aplikasi = `mechanizeDockerContainer` (`builders/index.ts:124`, update service dengan ForceUpdate); database = stop lalu start.
- Stop **menjaga data**: scale 0 tidak menyentuh volume, mount, domain. `docker compose stop` juga menjaga container. `docker stack rm` menghapus service tetapi volume bernama tetap ada. `removeService` (`utils.ts:452-468`, `docker service rm`) hanya dipakai delete/rebuild/transfer. `down --volumes` hanya pada deploy `freshVolumes` (`services/compose.ts:302, 423`) dan delete.
- Varian remote: fungsi `*Remote` memakai `execAsyncRemote(serverId, cmd)` bila `serverId` ada.
- Untuk suspend sesuai spec 5.2 gunakan fungsi service-layer di atas (bukan memanggil router), sambil menulis `service_suspension_snapshots` dari kolom `applicationStatus`/`composeStatus`. Stack compose butuh strategi unsuspend sendiri (redeploy dari config tersimpan).
- Blokir API saat suspend: tambahkan guard di `checkServicePermissionAndAccess` / `checkServiceAccess` (`permission.ts:358-413`) dan `checkProjectAccess`, plus di endpoint webhook/refresh-token (`routes/deploy/*`), karena jalur itu tidak lewat tRPC.

---

## 5. Queue dan cron

### 5.1 Queue deployment

- **In-memory**, bukan BullMQ/Redis. `apps/kukernet/server/queues/in-memory-queue.ts`. Partisi per `serverId` (`LOCAL_PARTITION="__local__"`), FIFO per grup (`application:<id>` / `compose:<id>`), maksimal `concurrency` job paralel per partisi (`drainPartition ~:220`).
- Concurrency: `queues/concurrency.ts:12-37` (`resolveBuildsConcurrency`): lokal dari `webServerSettings.buildsConcurrency` (`settings.updateBuildsConcurrency`, `settings.ts:~506`), remote dari `server.buildsConcurrency`; minimum 1.
- Singleton `myQueue` di `queues/queueSetup.ts` (`globalThis.__kukernetDeploymentQueue`). Opsi `removeOnComplete` diabaikan. Worker: `processDeploymentJob` di `queues/deployments-queue.ts`. Tipe job: `queues/queue-types.ts`.
- Antrean **hilang saat restart**; `initCancelDeployments()` (`packages/server/src/utils/startup/cancel-deployments.ts`, dipanggil `server.ts:~307`) menandai deployment `running` jadi `cancelled`.
- Konsekuensi spec 3.5: batas global 1 build di VPS = set `buildsConcurrency=1`. Tidak ada batas concurrent per organisasi; harus ditambah di `getGroup`/`drainPartition` atau pengecekan sebelum `myQueue.add`. Tidak ada antrean job billing; job suspend/provisioning perlu mekanisme sendiri (tabel `provisioning_jobs` sesuai spec 2.10).

### 5.2 Cron

Semua memakai **node-schedule** (`scheduleJob`), tanpa croner. Startup di `apps/kukernet/server/server.ts` fungsi `main()` (`~:296-335`), blok `isProd`: `createDefaultMiddlewares`, `initializeNetwork`, `reloadTraefikDynamicConfig`, `initCronJobs`, `initSchedules`, `initVolumeBackupsCronJobs`, `sendKukernetRestartNotifications`. Di luar `isProd`: `initAgentMetricsJob()` lalu `startDeploymentWorker()`.

| Job | Jadwal | Lokasi |
|---|---|---|
| Docker cleanup lokal & per server | `50 23 * * *` (`constants/index.ts:19`) | `packages/server/src/utils/backups/index.ts:24+` |
| Backup DB/compose per baris `backup` | kolom `schedule` | `utils/backups/utils.ts:26+` |
| Log cleanup | `webServerSettings.logCleanupCron` | `utils/access-log/handler.ts:22` |
| Schedule user | kolom `cronExpression` | `utils/schedules/index.ts`, `utils/schedules/utils.ts:20-35` |
| Volume backup | `cronExpression` | `utils/volume-backups/index.ts`, `utils.ts:73` |
| `agent-metrics` | `* * * * *` | `services/agent-metrics.ts:307-309` |

Hook cron billing harian: modul baru `initBillingJob()` (mis. `packages/server/src/services/billing/cron.ts`) dengan `scheduleJob("billing-daily", "0 18 * * *" /* 01:00 WIB = 18:00 UTC */, fn)`, dipanggil di `server.ts` di blok `isProd` setelah `initVolumeBackupsCronJobs()`. Job harus idempotent karena tidak ada lock lintas-instance (satu proses).

---

## 6. Celah isolasi tenant (spec bagian 8)

"Member" = role statis `member`. Tingkat: Kritis / Tinggi / Sedang.

| # | Celah | Tingkat | File:baris | Titik blok minimal |
|---|---|---|---|---|
| 1 | **Compose raw tanpa validasi.** `composeFile` bebas: `privileged`, `cap_add`, `network_mode: host`, `pid: host`, `devices`, `security_opt`, mount `/var/run/docker.sock`, bind host apa pun. Hasil grep: tidak ada validator di jalur compose; `updateCompose` meneruskan input mentah | Kritis | `compose.ts:205-219` (`update`), `:567` (`deployTemplate`), `:816`, `:950`; skema `db/schema/compose.ts:214`; eksekusi `docker compose up` di `utils/builders/compose.ts:~176` | `assertComposeSafe(parsedYaml)` di `update`/`deployTemplate`/`import`, **dan** di deploy pada file akhir (`utils/docker/domain.ts` `addDomainToCompose` `~:291-300, 535`) karena compose dari git tidak lewat router. Tolak untuk non-owner/admin: `privileged`, `cap_add`, `devices`, `pid`, `ipc`, `userns_mode`, `network_mode: host`, `security_opt`, `sysctls`, volume sumber path absolut/`docker.sock`, `container_name`, `labels: traefik.*`, network eksternal |
| 2 | Compose dari git/`composePath` tidak dicek | Kritis | `utils/docker/domain.ts:71-100, 291-298`; `utils/builders/compose.ts:22-65` | Validator sama, setelah `loadDockerCompose` sebelum `writeDomainsToCompose` |
| 3 | Field `command` compose: `sanitizeCommand` hanya memblok metakarakter shell; argumen `docker` lain bebas (`-f /path`, `--env-file`, `run -v /:/h --privileged`) karena string diawali `docker ` | Kritis | `utils/builders/compose.ts:106-152` (sanitize), `:65`, `:158-159`; skema `schema/compose.ts:95,217` | Wajibkan token pertama `compose`/`stack`, tolak `-f`, `--file`, `--project-directory`, `--env-file`, `-H`, `--context`, `--privileged`, `-v`. Paling aman: batasi `command` ke owner/admin di `compose.update` |
| 4 | `network_mode`/network antar compose + template `baseUrl` dari user: member menunjuk host sendiri, memasukkan compose arbitrer | Tinggi | `compose.ts:567-640, 686-706` | Abaikan `input.baseUrl` untuk non-admin |
| 5 | **Satu overlay bersama `kukernet-network`.** App default join (`services/network.ts:358`), compose join kecuali `isolatedDeployment` (default false, `schema/compose.ts:102`), DB join (`setup/postgres-setup.ts:29`, `utils/databases/*`). Overlay `--attachable` (`setup/server-setup.ts:458-468`). Tenant lain bisa menjangkau DB lewat nama service. Network per-org ada (`network.ts`) tetapi opsional | Kritis | lihat kolom kiri | Buat overlay per organisasi saat provisioning; ubah default `services/network.ts:358`; `isolatedDeployment` default true; Traefik saja yang join ke semua network org |
| 6 | Bind mount aplikasi: deny-list, bukan allow-list. Member boleh `/home /opt /srv /mnt /tmp /var/lib/<selain docker> /var/log /var/www`; tanpa resolusi symlink; tanpa cek `..` pada `filePath` mount tipe file | Tinggi | `packages/server/src/services/mount.ts:429-473`; dipanggil `routers/mount.ts:37,137`; konsumsi `utils/docker/utils.ts:783-790` | Ganti ke allow-list `/srv/tenants/<orgId>/` di `isBlockedHostPath`; tolak `..` di router mount |
| 7 | Swarm JSON passthrough: `networkSwarm.Target` bebas (bisa network tenant lain/`ingress`), `placementSwarm`, `endpointSpecSwarm` (publish port host), `modeSwarm` | Tinggi | `application.ts:784-866`; `db/schema/application.ts:412-419`; `utils/docker/utils.ts:690-780`; `services/network.ts:342-360` | Validasi `Target` terhadap `network.organizationId`; batasi tiga field ke owner/admin. `privileged`/`cap_add`/host network **tidak bisa** diset lewat spec swarm aplikasi |
| 8 | Router `docker.*`: aksi start/stop/kill/remove, `getConfig` (`docker inspect` = env secret container siapa pun), `getContainers` (semua container host) hanya butuh `docker:read` + akses server; tidak ada cek container milik organisasi. Tanpa `serverId` = host panel. Member statis `docker: []`, tetapi owner/admin org mana pun, atau custom role/legacy `canAccessToDocker`, kena | Tinggi | `routers/docker.ts:42-260`; `services/docker.ts:8-24,77-82,515-519` | Resolusi label `com.docker.swarm.service.name`/compose project container ke service organisasi aktif; filter `getContainers`; mutasi minta izin tersendiri; dan batasi tanpa-`serverId` ke instance owner |
| 9 | `docker.getContainersByAppNameMatch` hanya `service:read`, input `appName` string bebas, tanpa cek kepemilikan | Sedang | `docker.ts:239` | cek `appName` milik service organisasi aktif |
| 10 | WSS terminal/log container: bila `serviceId` ada, kepemilikan dicek lewat label; **bila tidak ada, cek dilewati** untuk pemegang `docker:read` | Tinggi | `wss/authorize.ts:20-55`; `wss/docker-container-terminal.ts:86-91`; `wss/docker-container-logs.ts:~98-110`; `wss/container-ownership.ts:79-111` | Wajibkan `serviceId` untuk non-instance-owner atau cek label container terhadap organisasi |
| 11 | WSS terminal host lokal: owner/admin organisasi mana pun = root shell di host panel | Kritis | `wss/authorize.ts:77-110`; `wss/terminal.ts:19-21,101-113` | Wajibkan instance owner untuk `serverId` kosong/`local` |
| 12 | `isServiceContainerName` mengembalikan `true` untuk `docker-compose` apa pun (stats tidak terikat service) | Sedang | `wss/authorize.ts:63-72` | Untuk compose cocokkan label project = `appName` service |
| 13 | **Domain/Traefik:** `getDomainRestriction` mengembalikan `null` (tanpa batas) untuk role statis termasuk member; `assertNoTraefikLabels` ikut tidak aktif. Member bisa memasang `traefik.*` di `labelsSwarm` dan label compose, domain apa pun. Tidak ada cek unik/reserved host (grep `services/domain.ts` dan router: tidak ada) | Kritis | `permission.ts:554-571, 658-679`; `routers/domain.ts:42-80,146-190,230`; `application.ts:787-790` | Default restriksi `*.kukernet.kukerjain.dev` untuk member; cek unik + daftar reserved di `domain.create/update` |
| 14 | Editor file Traefik (`traefikFiles:write`) menerima YAML arbitrer; member statis `traefikFiles: []`, tetapi owner/admin tenant punya, dan editor global menyentuh host bila `serverId` kosong | Tinggi | `application.ts:1029-1124`; `settings.ts:638-699` | Batasi ke instance owner; cek kepemilikan host |
| 15 | Port eksternal database: `saveExternalPort` boleh publish port host apa pun (hanya cek konflik) | Tinggi | `postgres.ts:198-229` (serupa di mysql/mariadb/mongo/redis/libsql) | Gate role + rentang port per organisasi |
| 16 | **Limit CPU/RAM opsional.** Kolom nullable tanpa default; `calculateResources` menghasilkan `undefined`; compose tanpa limit | Tinggi | `utils/docker/utils.ts:648-670`; `schema/application.ts:133-136` | Default + batas atas dari entitlement di `calculateResources`; injeksi `deploy.resources.limits` untuk compose di `domain.ts` |
| 17 | Secret: `application.one` dan `compose.one` mengembalikan `env`, `buildArgs`, `buildSecrets` tanpa cek `envVars:read` (hanya `password`/`refreshToken` yang di-null) | Sedang | `application.ts:256-314` (return `:306-312`); `compose.ts:147-199` | Strip bila `!hasPermission(envVars:read)`; cek juga `one` database |
| 18 | `mount` router: cek org/izin dibungkus `if (serviceId)`; mount tanpa kolom service id melewati semua cek (belum dipastikan baris itu bisa ada) | Sedang | `routers/mount.ts:53-168` | Wajibkan service id atau tolak |
| 19 | `deployment.allByType` cabang `else { checkPermission(...) }` tanpa cek organisasi pada baris | Sedang | `routers/deployment.ts:196-198` | Cek organisasi pada id yang tidak ter-resolve ke service |
| 20 | Build tidak dibatasi CPU/memori; Dockerfile tenant dijalankan di host/build server | Sedang | `utils/builders/docker-file.ts` (belum dibaca) | cap resource build |
| 21 | Webhook refresh-token: path tak dikenal jatuh ke deploy | Sedang | `routes/deploy/refresh-token.ts:~640` | pastikan tolak path tak dikenal; tambah cek suspend |

Yang sudah baik: cek org via `assertServiceInOrganization` di jalur service; WSS ber-`serviceId` memverifikasi label container; deployment log path divalidasi (`wss/listen-deployment.ts:36-90`); container id divalidasi regex (`docker.ts:30`); sandbox/server terminal remote butuh `server:terminal`.

---

## 7. Monitoring (bahan metering, spec 6)

Agent: Go, `apps/agent/` (`main.go`, `config.go`, `docker.go`, `host.go`).

| Aspek | Fakta | Lokasi |
|---|---|---|
| Interval | env `INTERVAL`, default 60 detik; kirim pertama 5 detik | `apps/agent/config.go:29,46`, `main.go:25` |
| Per container | `cpu` (%, delta), `memUsed` (minus inactive_file), `memLimit`, `netRx`/`netTx` (bytes/detik, semua interface), `diskRead`/`diskWrite` (blkio bytes/detik), `id`, `name`, `image`, `state`, `health` | `apps/agent/docker.go` (Docker socket API `stats?one-shot`, 8 paralel) |
| Host | cpu, load, mem, swap, disk used/total, disk I/O, net, uptime. **Disk per container tidak ada** | `host.go` |
| Label yang dikirim | hanya `com.docker.swarm.service.name` (`service`) dan `com.docker.compose.project` (`project`). **Label `kukernet.*` tidak diteruskan** | `docker.go`, skema `services/agent-metrics.ts:~70-90` |
| Ingest | `POST /api/agent/metrics`, body maks 2 MB, token Bearer | `routes/agent/metrics.ts`, `server.ts:~72`, `ingestAgentMetrics` (`services/agent-metrics.ts:~140`) |
| Penyimpanan | Postgres tabel `agent_metric` (`agent-metric.ts:64-85`), kolom `host`/`containers`/`info` jsonb, **tanpa `organizationId`** | |
| Rollup | 1m→10m→20m→120m→480m, tiap menit oleh job `agent-metrics` | `services/agent-metrics.ts:14-24`, `:307-309` |
| Retensi | 1m: 1 jam; 10m: 12 jam; 20m: 24 jam; 120m: 7 hari; 480m: `retentionDays` (default 30) | `services/agent-metrics.ts:26-30, 270+` |
| Baca | `server.getAgentMetrics`, `getAgentLatestContainers`, `getAgentContainerMetrics` (`routers/server.ts:635-670`, `monitoring:read`) | |
| Pencocokan service | `matchesApp`/`belongsToService` mencocokkan nama container/service/project terhadap `appName` | `services/agent-metrics.ts` |

Implikasi: metering per organisasi dimungkinkan tanpa cAdvisor. Dua opsi: (a) join `appName` → service → organisasi di sisi server saat agregasi `usage_daily`; (b) ubah agent agar meneruskan `kukernet.organization.id` (sudah ada di `dockerContainer.Labels`). Kekurangan untuk spec: tidak ada disk per container, tidak ada bandwidth per domain (Traefik access log tidak dibahas di audit ini), data 1 menit hanya 1 jam sehingga job agregasi harian harus membaca tipe `120m`/`480m` atau memajukan rollup. Spec 6 sendiri menyuruh menilai agent bawaan dulu sebelum menambah cAdvisor; hasil audit: agent bawaan sudah cukup untuk CPU/RAM/jaringan.

---

## Peta file yang akan disentuh

### Fase 2: Kuota + suspend manual

| File | Perubahan |
|---|---|
| `packages/server/src/db/schema/billing.ts` (baru) + `schema/index.ts` + migrasi `drizzle/` | `plans`, `plan_entitlements`, `subscriptions`, `quota_reservations`, `service_suspension_snapshots`, `subscription_events` |
| `packages/server/src/services/quota.ts` (baru) | `reserveQuota`/`commit`/`release`, penghitung usage dari tabel service |
| `packages/server/src/services/{application,compose,postgres,mysql,mariadb,mongo,redis,libsql,project,environment,domain,mount,port,backup,volume-backups,schedule,preview-deployment,server}.ts` | bungkus fungsi create dengan `withQuota` |
| `apps/kukernet/server/api/routers/` titik 2.1 (`application.ts:784`, `*.update` DB, `organization.ts:472`, `project.ts:776`, `environment.ts:273`, `project-export-import.ts:75`, `transfer.ts:9`) | pasang kuota update limit + duplicate/import |
| `apps/kukernet/server/routes/deploy/{github,refresh-token,compose}.ts` | tolak bila `suspended`; kuota preview |
| `packages/server/src/services/permission.ts` (`checkServiceAccess`, `checkServicePermissionAndAccess`, `checkProjectAccess`, `checkEnvironmentCreationPermission`) | gerbang status subscription |
| `packages/server/src/utils/docker/utils.ts:113-129, 434-450` | unsuspend dengan replicas benar; stop yang melempar error |
| `packages/server/src/services/compose.ts:502-570` | strategi unsuspend stack |
| `packages/server/src/services/suspension.ts` (baru) | job suspend/unsuspend memakai fungsi di atas |
| `apps/kukernet/server/queues/in-memory-queue.ts`, `queueSetup.ts` | batas concurrent per organisasi (opsional) |
| `apps/kukernet/server/api/trpc.ts` | procedure `platformAdminProcedure` berbasis instance owner |
| `apps/kukernet/server/api/routers/billing.ts` (baru) + `root.ts` | `billing.subscription.suspend/unsuspend`, `quota.usage` |
| `packages/server/src/utils/docker/utils.ts:648-673` | default dan batas atas limit |
| `apps/kukernet/components/dashboard/` (baru: `billing/`, `customers/`) | halaman Usage & Billing, Customers |

### Fase 3: Invoice + pembayaran manual

| File | Perubahan |
|---|---|
| `schema/billing.ts` | `invoices`, `invoice_items`, `payments` |
| `services/billing/{invoice,activation,dunning}.ts` (baru) | terbit invoice, `activateSubscription`, state machine |
| `services/billing/cron.ts` (baru) + `apps/kukernet/server/server.ts` (blok `isProd`, setelah `initVolumeBackupsCronJobs`) | cron harian |
| `routers/billing.ts` | `invoice.mine/one/markPaid/cancel` |
| `routes/webhooks/payment/<provider>.ts` (baru) + `server.ts` `staticApiRoutes` (`~:71-90`) | webhook idempotent (fase 6) |
| `utils/notifications` (cari modul email/notifikasi yang ada) | kirim peringatan jatuh tempo |

### Fase 5: Metering

| File | Perubahan |
|---|---|
| `apps/agent/docker.go`, `services/agent-metrics.ts` (skema payload `~:70-90`) | teruskan `kukernet.organization.id`/`kukernet.application.id` |
| `schema/billing.ts` | `usage_daily` |
| `services/usage-aggregation.ts` (baru) + job di `server.ts` | agregasi harian dari `agent_metric` tipe `120m/480m`, `deployment` (build seconds) |
| `routers/billing.ts` (`usage.summary`, `usage.byService`) | tampilan usage |
| Pembacaan log akses Traefik (`utils/access-log/handler.ts`) | bandwidth/request per domain |

### Fase 6-7: Onboarding

| File | Perubahan |
|---|---|
| `packages/server/src/lib/auth.ts:492-538` | hook `before` sign-up (saat ini menutup signup publik), jalur terkontrol |
| `services/provisioning.ts` (baru) | buat org + project + env + role Customer + subscription, idempotent |
| `apps/kukernet/server/api/routers/organization.ts:34-97` | `create` terikat instance owner; sediakan fungsi service tanpa konteks tRPC |
| `lib/access-control.ts` + `custom-role.ts` | role bawaan Customer |
| `services/network.ts` | buat network per organisasi saat provisioning |

### Fase keamanan (lintas fase; wajib sebelum customer pertama)

| File | Perubahan |
|---|---|
| `utils/docker/domain.ts`, `utils/builders/compose.ts:106-152`, `routers/compose.ts:205/567/816/950` | validator compose + kunci `command` (celah 1-4) |
| `services/network.ts:358`, `db/schema/compose.ts:102`, `utils/databases/*.ts`, `setup/postgres-setup.ts` | network per organisasi (celah 5) |
| `services/mount.ts:429-473`, `routers/mount.ts` | allow-list bind (celah 6, 18) |
| `routers/application.ts:784-866` | validasi swarm JSON (celah 7) |
| `routers/docker.ts`, `services/docker.ts`, `wss/{authorize,docker-container-terminal,docker-container-logs,terminal}.ts` | batasi ke instance owner / cek kepemilikan (celah 8-12) |
| `services/permission.ts:554-571, 658-679`, `routers/domain.ts` | restriksi domain default + unik/reserved (celah 13) |
| `routers/settings.ts` (prosedur host-level), `cluster.ts`, `swarm.ts` | ganti `adminProcedure` ke instance owner (bagian 3.3) |
| `routers/{postgres,mysql,mariadb,mongo,redis,libsql}.ts` `saveExternalPort` | gate port (celah 15) |
| `routers/{application,compose}.ts` `one` + `*.one` database | strip secret (celah 17) |
| `routers/deployment.ts:196-198` | cek organisasi (celah 19) |

---

## Hal yang belum terverifikasi (cek sebelum coding)

- Baris `~` dan isi `environment.duplicate`, `libsql.update`, `certificate.create`, `ssh-key.create`, `destination.testConnection`, `custom-role.ts`, `routes/connect.ts`, `utils/builders/docker-file.ts` belum dibaca.
- Pencarian `isPlatformAdmin|superadmin|platformAdmin` di `packages` dan `apps` (`*.ts`, `*.tsx`) diulang dengan grep: nol hasil.
- Efek runtime belum diuji: semua temuan isolasi berasal dari pembacaan kode. Uji dengan akun member sungguhan (spec 7.2) sebelum diperlakukan sebagai fakta.
- Penerimaan undangan untuk user yang sudah ada tidak ditemukan di router; kemungkinan endpoint plugin better-auth.
- Apakah `mount` tanpa service id bisa ada (skema constraint) belum dipastikan.
- Retensi backup, konfigurasi S3 destination, dan label Traefik access log belum diaudit.
