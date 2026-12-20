import { ArrowRight, KeyRound } from "lucide-react";
import { Badge } from "~/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import { Separator } from "~/components/ui/separator";
import { api } from "~/utils/api";

const labels: Record<string, string> = {
	ringkasan: "Ringkasan",
	user: "User",
	"model-provider": "Model dan Provider",
	harga: "Harga",
	pembayaran: "Pembayaran",
	"paket-kuota": "Paket dan Kuota",
	"usage-margin": "Usage dan Margin",
	support: "Support",
	pengaturan: "Pengaturan",
};

function StatusRow({ label, ready }: { label: string; ready: boolean }) {
	return (
		<div className="flex items-center justify-between gap-4 py-3">
			<span className="text-sm">{label}</span>
			<Badge variant={ready ? "default" : "outline"}>{ready ? "Tersambung" : "Belum diset"}</Badge>
		</div>
	);
}

export function ShowKukerKey() {
	const { data, isLoading, error } = api.kukerkey.summary.useQuery();
	if (isLoading) return <p className="text-sm text-muted-foreground">Memuat KukerKey...</p>;
	if (error || !data) return <p className="text-sm text-destructive">KukerKey belum bisa dimuat.</p>;
	return (
		<div className="flex flex-col gap-6">
			<header className="flex flex-wrap items-start justify-between gap-4">
				<div>
					<div className="flex items-center gap-2">
						<KeyRound className="size-6" />
						<h1 className="text-2xl font-semibold">KukerKey</h1>
						<Badge variant="secondary">Pondasi</Badge>
					</div>
					<p className="mt-1 text-sm text-muted-foreground">Router AI, saldo, paket, pembayaran, usage, dan margin.</p>
				</div>
			</header>

			<div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(320px,420px)]">
				<Card>
					<CardHeader>
						<CardTitle>Alur request</CardTitle>
						<CardDescription>Pelanggan tetap memakai frontend KukerKey yang sekarang.</CardDescription>
					</CardHeader>
					<CardContent>
						<div className="flex flex-wrap items-center gap-2 text-sm">
							{["Pelanggan", "Adapter KukerKey", "AxonHub", "Provider"].map((item, index, items) => (
								<span key={item} className="flex items-center gap-2">
									<span className="rounded-md border px-3 py-2">{item}</span>
									{index < items.length - 1 && <ArrowRight className="size-4 text-muted-foreground" />}
								</span>
							))}
						</div>
						<p className="mt-4 text-sm text-muted-foreground">Saldo, paket, kuota gratis, harga, modal, dan margin dijaga adapter sebelum request diteruskan.</p>
					</CardContent>
				</Card>

				<Card>
					<CardHeader>
						<CardTitle>Sambungan</CardTitle>
						<CardDescription>Status konfigurasi, bukan data produksi.</CardDescription>
					</CardHeader>
					<CardContent>
						<StatusRow label="Adapter KukerKey" ready={data.adapterConfigured} />
						<Separator />
						<StatusRow label="AxonHub" ready={data.axonhubConfigured} />
						<Separator />
						<StatusRow label="QRIS Sumopod" ready={data.sumopodQrisConfigured} />
					</CardContent>
				</Card>
			</div>

			<section>
				<h2 className="mb-3 text-base font-medium">Area pengelolaan</h2>
				<div className="overflow-hidden rounded-xl border">
					{data.sections.map((section, index) => (
						<div key={section}>
							{index > 0 && <Separator />}
							<div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
								<span className="text-sm font-medium">{labels[section] || section}</span>
								<span className="text-sm text-muted-foreground">Disiapkan di KukerNet</span>
							</div>
						</div>
					))}
				</div>
			</section>
		</div>
	);
}
