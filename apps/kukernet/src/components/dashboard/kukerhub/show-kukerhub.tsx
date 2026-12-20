import { Badge } from "~/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import { api } from "~/utils/api";

const labels: Record<string, string> = {
	ringkasan: "Ringkasan",
	pelanggan: "Pelanggan",
	paket: "Paket",
	layanan: "Layanan",
	domain: "Domain",
	tagihan: "Tagihan",
	"kuota-metering": "Kuota dan Metering",
	support: "Support",
	pengaturan: "Pengaturan",
};

export function ShowKukerHub() {
	const { data, isLoading, error } = api.kukerhub.summary.useQuery();
	if (isLoading) return <p className="text-sm text-muted-foreground">Memuat KukerHub...</p>;
	if (error || !data) return <p className="text-sm text-destructive">KukerHub belum bisa dimuat.</p>;
	return (
		<div className="flex flex-col gap-4">
			<div>
				<h1 className="text-2xl font-semibold">KukerHub</h1>
				<p className="text-sm text-muted-foreground">VPS, hosting, pelanggan, layanan, domain, dan tagihan.</p>
			</div>
			<div className="flex flex-wrap gap-2">
				<Badge variant="secondary">Pondasi</Badge>
				<Badge variant={data.paymenterConfigured ? "default" : "outline"}>Paymenter {data.paymenterConfigured ? "tersambung" : "belum diset"}</Badge>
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
