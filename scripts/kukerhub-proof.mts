// Bukti lokal KukerHub: RDAP asli, agregasi metering + kuota, dan siklus
// provisioning adapter (create/suspend/unsuspend/terminate) dengan adapter
// in-memory yang memenuhi antarmuka yang sama dengan adapter KukerNet.
// Jalankan: apps/kukernet/node_modules/.bin/tsx scripts/kukerhub-proof.mts
// Tanpa Docker di mesin ini, container asli tidak dijalankan di sini; adapter
// KukerNet melaporkan itu jujur lewat health() dan status error per layanan.
import assert from "node:assert/strict";
import { summarizeServiceMetering } from "../apps/kukernet/server/utils/kukerhub-metering";
import type {
	ProvisionInput,
	ProvisioningAdapter,
} from "../apps/kukernet/server/utils/kukerhub-provisioning";
import { checkDomainAvailability } from "../apps/kukernet/server/utils/kukerhub-rdap";

// 1. RDAP registry asli.
const registered = await checkDomainAvailability("kukerjain.dev");
assert.equal(registered.available, false);
assert.ok(registered.registrar, "registrar harus terbaca dari RDAP");
console.log(
	`RDAP kukerjain.dev: terdaftar, registrar ${registered.registrar}, kedaluwarsa ${registered.expiresAt}`,
);

const candidate = `kukerhub-uji-${Date.now().toString(36)}.com`;
const available = await checkDomainAvailability(candidate);
assert.equal(available.available, true);
assert.equal(available.purchaseConnected, false);
console.log(
	`RDAP ${candidate}: kemungkinan tersedia, pembelian belum tersambung`,
);

// 2. Kolektor metering: dua entri periode sama dijumlahkan, kuota diperingatkan.
const summary = summarizeServiceMetering(
	"svc-1",
	[
		{
			serviceId: "svc-1",
			period: "2026-11",
			bandwidthGb: 40,
			storageGb: 5,
			cpuPercent: 50,
		},
		{
			serviceId: "svc-1",
			period: "2026-12",
			bandwidthGb: 60,
			storageGb: 8,
			cpuPercent: 80,
		},
		{
			serviceId: "svc-1",
			period: "2026-12",
			bandwidthGb: 55,
			storageGb: 4,
			cpuPercent: 100,
		},
		{
			serviceId: "svc-lain",
			period: "2026-12",
			bandwidthGb: 999,
			storageGb: 999,
			cpuPercent: 999,
		},
	],
	{ bandwidthGb: 100, storageGb: 20, cpuCores: 1 },
);
assert.equal(summary.series.length, 2);
assert.equal(summary.series[1]?.bandwidthGb, 115);
assert.equal(summary.series[1]?.cpuPercent, 90);
assert.equal(summary.bandwidth.level, "exceeded");
assert.equal(summary.cpu.level, "warning");
assert.equal(summary.level, "exceeded");
assert.ok(summary.warnings.some((w) => w.includes("melewati kuota")));
console.log(
	`Metering: seri ${JSON.stringify(summary.series)} level ${summary.level} peringatan ${summary.warnings.length}`,
);

// 3. Siklus provisioning lewat antarmuka adapter.
class InMemoryAdapter implements ProvisioningAdapter {
	readonly name = "in-memory-proof";
	private containers = new Map<string, string>();
	async health() {
		return { connected: true, note: "adapter bukti in-memory" };
	}
	async create(input: ProvisionInput) {
		const ref = `proof-${input.serviceId}`;
		this.containers.set(ref, "running");
		return { ref, appName: input.label, note: "container dibuat" };
	}
	async suspend(ref: string) {
		this.containers.set(ref, "stopped");
		return { note: "container dihentikan" };
	}
	async unsuspend(ref: string) {
		this.containers.set(ref, "running");
		return { note: "container dijalankan lagi" };
	}
	async terminate(ref: string) {
		this.containers.delete(ref);
		return { note: "container dihapus" };
	}
	async status(ref: string) {
		const state = this.containers.get(ref);
		return {
			exists: Boolean(state),
			composeStatus: state ?? null,
			appName: state ? ref : null,
		};
	}
}

const adapter: ProvisioningAdapter = new InMemoryAdapter();
const created = await adapter.create({
	organizationId: "org-proof",
	userId: "user-proof",
	serviceId: "svc-1",
	label: "vps-toko-01",
});
assert.equal((await adapter.status(created.ref)).composeStatus, "running");
await adapter.suspend(created.ref);
assert.equal((await adapter.status(created.ref)).composeStatus, "stopped");
await adapter.unsuspend(created.ref);
assert.equal((await adapter.status(created.ref)).composeStatus, "running");
await adapter.terminate(created.ref);
assert.equal((await adapter.status(created.ref)).exists, false);
console.log(
	"Provisioning: create -> suspend -> unsuspend -> terminate lolos antarmuka adapter",
);

// 4. Rate limit endpoint publik (webhook 60/menit, cek domain 30/menit).
const { rateLimitAllow } = await import(
	"../apps/kukernet/server/utils/kukerhub-rate-limit"
);
const now = Date.now();
for (let i = 0; i < 60; i++) {
	assert.equal(rateLimitAllow("webhook:proof", 60, 60_000, now), true);
}
assert.equal(rateLimitAllow("webhook:proof", 60, 60_000, now), false);
assert.equal(rateLimitAllow("webhook:proof", 60, 60_000, now + 61_000), true);
assert.equal(rateLimitAllow("webhook:ip-lain", 60, 60_000, now), true);
console.log(
	"Rate limit: 60/menit lolos, ke-61 ditolak, jendela baru lolos lagi",
);

console.log("BUKTI KUKERHUB LOKAL: SEMUA LOLOS");
