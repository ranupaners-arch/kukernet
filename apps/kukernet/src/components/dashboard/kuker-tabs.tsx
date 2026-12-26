import { Link } from "@tanstack/react-router";
import type { LucideIcon } from "lucide-react";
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
// bookmark dan tombol back tetap benar. Di mobile bar-nya bisa
// digeser menyamping, label tidak terpotong.
export function KukerTabs({ items }: { items: KukerTabItem[] }) {
	return (
		<nav aria-label="Tab halaman" className="max-w-full overflow-x-auto">
			<div className="flex w-max min-w-full gap-1 rounded-lg bg-muted p-1 sm:w-fit">
				{items.map((item) => (
					<Link
						key={item.label}
						to={item.to}
						search={item.search}
						aria-current={item.active ? "page" : undefined}
						className={cn(
							"flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-sm whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground",
							item.active &&
								"bg-background font-medium text-foreground shadow-sm",
						)}
					>
						{item.icon && <item.icon className="size-4 shrink-0" />}
						<span>{item.label}</span>
					</Link>
				))}
			</div>
		</nav>
	);
}
