import { Link } from "@tanstack/react-router";
import type { LucideIcon } from "lucide-react";
import { useEffect, useRef } from "react";
import { cn } from "~/lib/utils";

export type KukerTabItem = {
	label: string;
	icon?: LucideIcon;
	to: string;
	search?: Record<string, string | undefined>;
	active: boolean;
};

// Bar tab untuk halaman yang digabung jadi satu item sidebar.
// Tab adalah tautan sungguhan (parameter section/tab di URL), jadi
// bookmark dan tombol back tetap benar. Semantik tablist/tab +
// aria-selected seperti ui/tabs native, target sentuh >=44px di
// mobile, tab aktif digeser masuk layar, dan tepi kanan memudar
// sebagai petunjuk masih bisa digeser.
export function KukerTabs({ items }: { items: KukerTabItem[] }) {
	const activeRef = useRef<HTMLAnchorElement | null>(null);
	useEffect(() => {
		activeRef.current?.scrollIntoView({
			block: "nearest",
			inline: "nearest",
		});
	}, [items]);
	return (
		<div className="relative max-w-full">
			<nav
				aria-label="Tab halaman"
				className="max-w-full overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
			>
				<div
					role="tablist"
					className="flex w-max min-w-full gap-1 rounded-lg bg-muted p-1 sm:w-fit"
				>
					{items.map((item) => (
						<Link
							key={item.label}
							ref={item.active ? activeRef : undefined}
							to={item.to}
							search={item.search}
							role="tab"
							aria-selected={item.active}
							aria-current={item.active ? "page" : undefined}
							className={cn(
								"flex min-h-11 shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none sm:min-h-9",
								item.active && "bg-background text-foreground shadow-sm",
							)}
						>
							{item.icon && (
								<item.icon aria-hidden className="size-4 shrink-0" />
							)}
							<span>{item.label}</span>
						</Link>
					))}
				</div>
			</nav>
			<div
				aria-hidden
				className="pointer-events-none absolute inset-y-0 right-0 w-8 rounded-r-lg bg-gradient-to-l from-background to-transparent sm:hidden"
			/>
		</div>
	);
}
