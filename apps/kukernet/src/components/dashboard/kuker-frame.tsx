import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Card, CardContent, CardHeader } from "~/components/ui/card";

// Bingkai halaman admin KukerKey/KukerHub, persis halaman Projects
// (components/dashboard/projects/show.tsx): kartu luar bg-sidebar,
// panel dalam bg-background shadow-md, header p-4 sm:p-6, konten
// px-3 sm:px-6 py-8 border-t. Judul h1 + deskripsi satu baris fungsi
// + aksi utama kanan atas, pola header Projects.
export function KukerFrame({
	icon: Icon,
	title,
	description,
	action,
	tabs,
	children,
}: {
	icon: LucideIcon;
	title: string;
	description?: string;
	action?: ReactNode;
	tabs?: ReactNode;
	children: ReactNode;
}) {
	return (
		<div className="w-full min-w-0">
			<Card className="h-full rounded-xl bg-sidebar p-1.5 sm:p-2.5">
				<div className="min-w-0 rounded-xl bg-background shadow-md">
					<div className="flex w-full flex-wrap items-center justify-between gap-4 p-4 sm:p-6">
						<CardHeader className="min-w-0 flex-1 p-0">
							<h1 className="flex min-w-0 flex-row items-center gap-2 text-xl leading-snug font-medium">
								<Icon
									aria-hidden
									className="size-6 shrink-0 self-center text-muted-foreground"
								/>
								<span className="min-w-0 break-words">{title}</span>
							</h1>
							{description ? (
								<p className="text-sm text-muted-foreground">{description}</p>
							) : null}
						</CardHeader>
						{action ? <div className="shrink-0">{action}</div> : null}
					</div>
					<CardContent className="flex min-h-[60vh] min-w-0 flex-col gap-4 space-y-2 border-t px-3 py-8 sm:px-6">
						{tabs}
						{children}
					</CardContent>
				</div>
			</Card>
		</div>
	);
}
