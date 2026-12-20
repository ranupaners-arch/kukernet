import { Server } from "lucide-react";
import { Badge } from "~/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import { Separator } from "~/components/ui/separator";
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

const lifecycle = ["Order", "Bayar QRIS", "Provisioning", "Aktif", "Suspend bila perlu"];

export function ShowKukerHub() {
	const { data, isLoading, error } = api.kukerhub.summary.useQuery();
	if (isLoading) return <p className="text-sm text-muted-foreground">Memuat KukerHub...</p>;
	if (error || !data) return <p className="text-sm text-destructive">KukerHub belum bisa dimuat.</p>;
	return (
		<div className="flex flex-col gap-6">
			<header>
				<div className="flex items-center gap-2">
					<Server className="size-6" />
					<h1 className="text-2xl font-semibold">KukerHub</h1>
					<Badge variant="secondary">Pondasi</Badge>
				</div>
				<p className="mt-1 text-sm text-muted-foreground">VPS, hosting, pelanggan, layanan, domain, dan tagihan.</p>
			</header>

			<Card>
				<CardHeader>
					<CardTitle>Siklus layanan</CardTitle>
					<CardDescription>Paymenter mengurus order dan tagihan, KukerNet mengurus provisioning.</CardDescription>
				</CardHeader>
				<CardContent>
					<ol className="grid gap-3 md:grid-cols-5">
						{lifecycle.map((item, index) => (
							<li key={item} className="rounded-lg border p-3">
								<span className="text-xs text-muted-foreground">Langkah {index + 1}</span>
								<p className="mt-1 text-sm font-medium">{item}</p>
							</li>
						))}
					</ol>
				</CardContent>
			</Card>

			<div className="grid gap-4 lg:grid-cols-2">
				<Card>
					<CardHeader>
						<CardTitle>Sambungan bisnis</CardTitle>
						<CardDescription>Status konfigurasi saat ini.</CardDescription>
					</CardHeader>
					<CardContent className="flex flex-col gap-3">
						<div className="flex items-center justify-between gap-4">
							<span className="text-sm">Paymenter</span>
							<Badge variant={data.paymenterConfigured ? "default" : "outline"}>{data.paymenterConfigured ? "Tersambung" : "Belum diset"}</Badge>
						</div>
						<Separator />
						<div className="flex items-center justify-between gap-4">
							<span className="text-sm">QRIS Sumopod</span>
							<Badge variant={data.sumopodQrisConfigured ? "default" : "outline"}>{data.sumopodQrisConfigured ? "Tersambung" : "Belum diset"}</Badge>
						</div>
					</CardContent>
				</Card>

				<Card>
					<CardHeader>
						<CardTitle>Prinsip layanan</CardTitle>
						<CardDescription>Keputusan dasar sebelum pelanggan masuk.</CardDescription>
					</CardHeader>
					<CardContent>
						<ul className="list-disc space-y-2 pl-5 text-sm text-muted-foreground">
							<li>Suspend menghentikan layanan tanpa menghapus data.</li>
							<li>Terminate hanya sesudah backup dan masa retensi.</li>
							<li>Kuota CPU, RAM, disk, domain, dan database dicek sebelum provisioning.</li>
						</ul>
					</CardContent>
				</Card>
			</div>

			<section>
				<h2 className="mb-3 text-base font-medium">Area pengelolaan</h2>
				<div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
					{data.sections.map((section) => (
						<div key={section} className="rounded-lg border px-4 py-3 text-sm font-medium">
							{labels[section] || section}
						</div>
					))}
				</div>
			</section>
		</div>
	);
}
