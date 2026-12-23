import { Server } from "lucide-react";
import { Badge } from "~/components/ui/badge";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "~/components/ui/card";
import { Separator } from "~/components/ui/separator";
import {
	KUKERHUB_SECTIONS,
	type KukerHubSection,
	kukerHubSectionLabel,
} from "~/lib/kuker-sections";
import { cn } from "~/lib/utils";
import { api } from "~/utils/api";

const lifecycle = [
	"Order",
	"Bayar QRIS",
	"Provisioning",
	"Aktif",
	"Suspend bila perlu",
];

export function ShowKukerHub({
	section = "ringkasan",
}: {
	section?: KukerHubSection;
}) {
	const { data, isLoading, error } = api.kukerhub.summary.useQuery();
	if (isLoading)
		return <p className="text-sm text-muted-foreground">Memuat KukerHub...</p>;
	if (error || !data)
		return (
			<p className="text-sm text-destructive">KukerHub belum bisa dimuat.</p>
		);
	return (
		<div className="flex min-w-0 flex-col gap-5 sm:gap-6">
			<header>
				<div className="flex items-center gap-2">
					<Server className="size-6" />
					<h1 className="text-[22px] leading-tight font-semibold sm:text-2xl">
						KukerHub · {kukerHubSectionLabel(section)}
					</h1>
					<Badge variant="secondary">Pondasi</Badge>
				</div>
				<p className="mt-1 max-w-xl text-sm leading-5 text-muted-foreground">
					Section {kukerHubSectionLabel(section)} masih pondasi dan belum
					tersambung data produksi. VPS, hosting, pelanggan, layanan, domain,
					dan tagihan disiapkan di sini.
				</p>
			</header>

			<Card>
				<CardHeader className="p-4 pb-3 sm:p-6 sm:pb-4">
					<CardTitle>Siklus layanan</CardTitle>
					<CardDescription className="leading-5">
						Paymenter mengurus order dan tagihan, KukerNet mengurus
						provisioning.
					</CardDescription>
				</CardHeader>
				<CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
					<ol className="grid grid-cols-2 gap-2 sm:gap-3 md:grid-cols-5">
						{lifecycle.map((item, index) => (
							<li
								key={item}
								className="min-w-0 rounded-lg border p-3 last:col-span-2 md:last:col-span-1"
							>
								<span className="text-xs text-muted-foreground">
									Langkah {index + 1}
								</span>
								<p className="mt-1 text-sm leading-snug font-medium">{item}</p>
							</li>
						))}
					</ol>
				</CardContent>
			</Card>

			<div className="grid gap-4 lg:grid-cols-2">
				<Card>
					<CardHeader className="p-4 pb-3 sm:p-6 sm:pb-4">
						<CardTitle>Sambungan bisnis</CardTitle>
						<CardDescription className="leading-5">
							Status konfigurasi saat ini.
						</CardDescription>
					</CardHeader>
					<CardContent className="flex flex-col gap-3 p-4 pt-0 sm:p-6 sm:pt-0">
						<div className="flex items-center justify-between gap-3">
							<span className="min-w-0 text-sm leading-snug">Paymenter</span>
							<Badge
								className="shrink-0 whitespace-nowrap"
								variant={data.paymenterConfigured ? "default" : "outline"}
							>
								{data.paymenterConfigured ? "Tersambung" : "Belum diset"}
							</Badge>
						</div>
						<Separator />
						<div className="flex items-center justify-between gap-3">
							<span className="min-w-0 text-sm leading-snug">QRIS Sumopod</span>
							<Badge
								className="shrink-0 whitespace-nowrap"
								variant={data.sumopodQrisConfigured ? "default" : "outline"}
							>
								{data.sumopodQrisConfigured ? "Tersambung" : "Belum diset"}
							</Badge>
						</div>
					</CardContent>
				</Card>

				<Card>
					<CardHeader className="p-4 pb-3 sm:p-6 sm:pb-4">
						<CardTitle>Prinsip layanan</CardTitle>
						<CardDescription className="leading-5">
							Keputusan dasar sebelum pelanggan masuk.
						</CardDescription>
					</CardHeader>
					<CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
						<ul className="list-disc space-y-2 pl-5 text-sm leading-6 text-muted-foreground">
							<li>Suspend menghentikan layanan tanpa menghapus data.</li>
							<li>Terminate hanya sesudah backup dan masa retensi.</li>
							<li>
								Kuota CPU, RAM, disk, domain, dan database dicek sebelum
								provisioning.
							</li>
						</ul>
					</CardContent>
				</Card>
			</div>

			<section>
				<h2 className="mb-3 text-base font-medium">Area pengelolaan</h2>
				<div className="grid grid-cols-2 gap-2 xl:grid-cols-3">
					{data.sections.map((item) => (
						<div
							key={item}
							aria-current={item === section ? "page" : undefined}
							className={cn(
								"flex min-h-11 min-w-0 items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-sm leading-snug font-medium last:col-span-2 sm:px-4 sm:py-3 xl:last:col-span-1",
								item === section && "border-primary bg-primary/10 text-primary",
							)}
						>
							<span>
								{KUKERHUB_SECTIONS.find((entry) => entry.slug === item)
									?.label || item}
							</span>
							{item === section && (
								<span className="shrink-0 text-xs">Aktif</span>
							)}
						</div>
					))}
				</div>
			</section>
		</div>
	);
}
