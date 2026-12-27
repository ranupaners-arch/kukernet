import { Skeleton } from "~/components/ui/skeleton";

// Skeleton halaman admin Kuker: bentuknya mendekati isi (header + kartu)
// supaya tidak ada layout shift saat data datang.
export function KukerPageSkeleton({ label }: { label: string }) {
	return (
		<div
			className="flex min-w-0 flex-col gap-4"
			role="status"
			aria-label={`Memuat ${label}`}
		>
			<div className="flex items-center gap-2">
				<Skeleton className="size-6 shrink-0" />
				<Skeleton className="h-6 w-56 max-w-full" />
			</div>
			<div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
				{[0, 1, 2, 3].map((i) => (
					<Skeleton key={i} className="h-28 w-full" />
				))}
			</div>
			<Skeleton className="h-64 w-full" />
			<Skeleton className="h-40 w-full" />
		</div>
	);
}

export function KukerCardSkeleton({ label }: { label: string }) {
	return (
		<div role="status" aria-label={`Memuat ${label}`}>
			<Skeleton className="h-40 w-full" />
		</div>
	);
}
