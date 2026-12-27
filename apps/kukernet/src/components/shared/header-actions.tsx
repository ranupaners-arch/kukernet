import { Search } from "lucide-react";
import { Button } from "~/components/ui/button";
import { ModeToggle } from "~/components/ui/modeToggle";

// Aksi header yang selalu terlihat: pencarian global (dulu hanya
// Ctrl/Cmd+J tanpa petunjuk) dan toggle tema (dulu tersembunyi di
// dropdown akun).
export function HeaderActions() {
	return (
		<div className="flex shrink-0 items-center gap-2">
			<Button
				variant="outline"
				size="sm"
				aria-label="Cari proyek atau layanan (Ctrl+J)"
				title="Cari (Ctrl+J)"
				onClick={() =>
					window.dispatchEvent(new CustomEvent("kukernet:open-search"))
				}
				className="gap-2 text-muted-foreground"
			>
				<Search aria-hidden className="size-4" />
				<span className="hidden lg:inline">Cari…</span>
				<kbd className="hidden rounded border bg-muted px-1 text-[10px] font-medium lg:inline">
					Ctrl+J
				</kbd>
			</Button>
			<ModeToggle />
		</div>
	);
}
