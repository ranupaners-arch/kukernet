import { Badge } from "~/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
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

export function ShowKukerKey() {
	const { data, isLoading, error } = api.kukerkey.summary.useQuery();
	if (isLoading) return <p className="text-sm text-muted-foreground">Memuat KukerKey...</p>;
	if (error || !data) return <p className="text-sm text-destructive">KukerKey belum bisa dimuat.</p>;
	return (
		<div className="flex flex-col gap-4">
			<div>
				<h1 className="text-2xl font-semibold">KukerKey</h1>
				<p className="text-sm text-muted-foreground">Router AI, saldo, paket, pembayaran, usage, dan margin.</p>
			</div>
			<div className="flex flex-wrap gap-2">
				<Badge variant="secondary">Pondasi</Badge>
				<Badge variant={data.adapterConfigured ? "default" : "outline"}>Adapter {data.adapterConfigured ? "tersambung" : "belum diset"}</Badge>
				<Badge variant={data.axonhubConfigured ? "default" : "outline"}>AxonHub {data.axonhubConfigured ? "tersambung" : "belum diset"}</Badge>
				<Badge variant={data.sumopodQrisConfigured ? "default" : "outline"}>QRIS Sumopod {data.sumopodQrisConfigured ? "tersambung" : "belum diset"}</Badge>
			</div>
			<div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
				{data.sections.map((section) => (
					<Card key={section}>
						<CardHeader>
							<CardTitle>{labels[section] || section}</CardTitle>
							<CardDescription>Bagian ini disiapkan di KukerNet.</CardDescription>
						</CardHeader>
						<CardContent className="text-sm text-muted-foreground">Belum ada data produksi yang ditampilkan.</CardContent>
					</Card>
				))}
			</div>
		</div>
	);
}
