import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card";

// Bingkai halaman admin KukerKey/KukerHub, persis halaman Projects
// (components/dashboard/projects/show.tsx): kartu luar bg-sidebar,
// panel dalam bg-background shadow-md, header p-4 sm:p-6, konten
// px-3 sm:px-6 py-8 border-t. Judul singkat saja, tanpa nama produk
// berulang dan tanpa deskripsi.
export function KukerFrame({
	icon: Icon,
	title,
	tabs,
	children,
}: {
	icon: LucideIcon;
	title: string;
	tabs?: ReactNode;
	children: ReactNode;
}) {
	return (
		<div className="w-full">
			<Card className="h-full bg-sidebar p-1.5 sm:p-2.5 rounded-xl">
				<div className="rounded-xl bg-background shadow-md">
					<div className="flex justify-between gap-4 w-full items-center flex-wrap p-4 sm:p-6">
						<CardHeader className="flex-1 p-0">
							<CardTitle className="text-xl flex flex-row gap-2">
								<Icon className="size-6 text-muted-foreground self-center shrink-0" />
								{title}
							</CardTitle>
						</CardHeader>
					</div>
					<CardContent className="space-y-2 px-3 sm:px-6 py-8 border-t gap-4 flex flex-col min-h-[60vh]">
						{tabs}
						{children}
					</CardContent>
				</div>
			</Card>
		</div>
	);
}
