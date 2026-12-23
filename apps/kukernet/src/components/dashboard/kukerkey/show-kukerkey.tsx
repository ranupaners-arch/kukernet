import { ArrowRight, KeyRound } from "lucide-react";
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
	KUKERKEY_SECTIONS,
	type KukerKeySection,
	kukerKeySectionLabel,
} from "~/lib/kuker-sections";
import { cn } from "~/lib/utils";
import { api } from "~/utils/api";

function StatusRow({ label, ready }: { label: string; ready: boolean }) {
	return (
		<div className="flex items-center justify-between gap-3 py-3">
			<span className="min-w-0 text-sm leading-snug">{label}</span>
			<Badge
				className="shrink-0 whitespace-nowrap"
				variant={ready ? "default" : "outline"}
			>
				{ready ? "Tersambung" : "Belum diset"}
			</Badge>
		</div>
	);
}

export function ShowKukerKey({
	section = "ringkasan",
}: {
	section?: KukerKeySection;
}) {
	const { data, isLoading, error } = api.kukerkey.summary.useQuery();
	if (isLoading)
		return <p className="text-sm text-muted-foreground">Memuat KukerKey...</p>;
	if (error || !data)
		return (
			<p className="text-sm text-destructive">KukerKey belum bisa dimuat.</p>
		);
	return (
		<div className="flex min-w-0 flex-col gap-5 sm:gap-6">
			<header className="flex flex-wrap items-start justify-between gap-4">
				<div>
					<div className="flex items-center gap-2">
						<KeyRound className="size-6" />
						<h1 className="text-[22px] leading-tight font-semibold sm:text-2xl">
							KukerKey · {kukerKeySectionLabel(section)}
						</h1>
						<Badge variant="secondary">Pondasi</Badge>
					</div>
					<p className="mt-1 max-w-xl text-sm leading-5 text-muted-foreground">
						Section {kukerKeySectionLabel(section)} masih pondasi dan belum
						tersambung data produksi. Router AI, saldo, paket, pembayaran,
						usage, dan margin disiapkan di sini.
					</p>
				</div>
			</header>

			<div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(320px,420px)]">
				<Card>
					<CardHeader className="p-4 pb-3 sm:p-6 sm:pb-4">
						<CardTitle>Alur request</CardTitle>
						<CardDescription className="leading-5">
							Pelanggan tetap memakai frontend KukerKey yang sekarang.
						</CardDescription>
					</CardHeader>
					<CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
						<ol className="grid grid-cols-2 gap-2 text-sm sm:flex sm:flex-wrap sm:items-center">
							{["Pelanggan", "Adapter KukerKey", "AxonHub", "Provider"].map(
								(item, index, items) => (
									<li
										key={item}
										className="flex min-w-0 items-center gap-2 sm:gap-2"
									>
										<span className="flex min-h-11 w-full min-w-0 flex-col justify-center rounded-md border px-3 py-2 leading-snug sm:w-auto sm:min-h-0">
											<span className="text-[11px] text-muted-foreground sm:hidden">
												Langkah {index + 1}
											</span>
											<span className="font-medium sm:font-normal">{item}</span>
										</span>
										{index < items.length - 1 && (
											<ArrowRight className="hidden size-4 shrink-0 text-muted-foreground sm:block" />
										)}
									</li>
								),
							)}
						</ol>
						<p className="mt-4 text-sm leading-6 text-muted-foreground">
							Saldo, paket, kuota gratis, harga, modal, dan margin dijaga
							adapter sebelum request diteruskan.
						</p>
					</CardContent>
				</Card>

				<Card>
					<CardHeader className="p-4 pb-3 sm:p-6 sm:pb-4">
						<CardTitle>Sambungan</CardTitle>
						<CardDescription className="leading-5">
							Status konfigurasi, bukan data produksi.
						</CardDescription>
					</CardHeader>
					<CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
						<StatusRow
							label="Adapter KukerKey"
							ready={data.adapterConfigured}
						/>
						<Separator />
						<StatusRow label="AxonHub" ready={data.axonhubConfigured} />
						<Separator />
						<StatusRow
							label="QRIS Sumopod"
							ready={data.sumopodQrisConfigured}
						/>
					</CardContent>
				</Card>
			</div>

			<section>
				<h2 className="mb-3 text-base font-medium">Area pengelolaan</h2>
				<div className="overflow-hidden rounded-xl border">
					{data.sections.map((item, index) => (
						<div key={item}>
							{index > 0 && <Separator />}
							<div
								aria-current={item === section ? "page" : undefined}
								className={cn(
									"grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3",
									item === section && "bg-primary/10 text-primary",
								)}
							>
								<span className="min-w-0 text-sm leading-snug font-medium">
									{KUKERKEY_SECTIONS.find((entry) => entry.slug === item)
										?.label || item}
								</span>
								<span className="text-right text-xs leading-snug text-muted-foreground sm:text-sm">
									{item === section ? "Aktif" : "Disiapkan di KukerNet"}
								</span>
							</div>
						</div>
					))}
				</div>
			</section>
		</div>
	);
}
