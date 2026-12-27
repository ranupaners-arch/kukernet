import { Skeleton } from "~/components/ui/skeleton";

// Skeleton halaman admin Kuker: bentuk mengikuti section asli dan
// TANPA judul (frame sudah berjudul) supaya tidak dobel / layout
// shift. variant: ringkasan (stat+chart), tabel, kartu, form.
export function KukerPageSkeleton({
	label,
	variant = "ringkasan",
}: {
	label: string;
	variant?: "ringkasan" | "tabel" | "kartu" | "form";
}) {
	return (
		<div
			className="flex min-w-0 flex-col gap-4"
			role="status"
			aria-busy="true"
			aria-label={`Memuat ${label}`}
		>
			{variant === "ringkasan" ? (
				<>
					<div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
						{[0, 1, 2, 3].map((i) => (
							<Skeleton key={i} className="h-28 w-full" />
						))}
					</div>
					<Skeleton className="h-72 w-full" />
					<div className="grid gap-4 lg:grid-cols-2">
						<Skeleton className="h-40 w-full" />
						<Skeleton className="h-40 w-full" />
					</div>
				</>
			) : variant === "tabel" ? (
				<>
					<Skeleton className="h-11 w-full max-w-sm" />
					<div className="flex flex-col gap-2 rounded-xl border p-4">
						{[0, 1, 2, 3, 4, 5].map((i) => (
							<Skeleton key={i} className="h-10 w-full" />
						))}
					</div>
				</>
			) : variant === "form" ? (
				<div className="grid gap-4 lg:grid-cols-2">
					<Skeleton className="h-72 w-full" />
					<Skeleton className="h-72 w-full" />
				</div>
			) : (
				<div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
					{[0, 1, 2, 3, 4, 5].map((i) => (
						<Skeleton key={i} className="h-40 w-full" />
					))}
				</div>
			)}
		</div>
	);
}

export function KukerCardSkeleton({ label }: { label: string }) {
	return (
		<div role="status" aria-busy="true" aria-label={`Memuat ${label}`}>
			<Skeleton className="h-40 w-full" />
		</div>
	);
}
