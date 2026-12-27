import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { ChevronsUpDown } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "~/components/ui/avatar";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import { authClient } from "~/lib/auth-client";
import { getFallbackAvatarInitials } from "~/lib/utils";
import { api } from "~/utils/api";
import { ModeToggle } from "../ui/modeToggle";
import { SidebarMenuButton } from "../ui/sidebar";

const _AUTO_CHECK_UPDATES_INTERVAL_MINUTES = 7;

export const UserNav = () => {
	const navigate = useNavigate();
	const queryClient = useQueryClient();
	const { data } = api.user.get.useQuery();
	const { data: permissions } = api.user.getPermissions.useQuery();

	// const { mutateAsync } = api.auth.logout.useMutation();

	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<SidebarMenuButton
					size="lg"
					className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
				>
					<Avatar className="h-8 w-8 rounded-lg">
						<AvatarImage
							className="object-cover"
							src={data?.user?.image || ""}
							alt={
								data?.user
									? `Foto profil ${`${data.user.firstName ?? ""} ${data.user.lastName ?? ""}`.trim() || data.user.email}`
									: "Foto profil"
							}
						/>
						<AvatarFallback className="rounded-lg">
							{getFallbackAvatarInitials(
								`${data?.user?.firstName} ${data?.user?.lastName}`.trim(),
							)}
						</AvatarFallback>
					</Avatar>
					<div className="grid flex-1 text-left text-sm leading-tight transition-opacity duration-200 ease-linear group-data-[collapsible=icon]:opacity-0">
						<span className="truncate font-semibold group-data-[collapsible=icon]:text-clip">
							Account
						</span>
						<span className="truncate text-xs group-data-[collapsible=icon]:text-clip">
							{data?.user?.email}
						</span>
					</div>
					<ChevronsUpDown className="ml-auto size-4 transition-opacity duration-200 ease-linear group-data-[collapsible=icon]:opacity-0" />
				</SidebarMenuButton>
			</DropdownMenuTrigger>
			<DropdownMenuContent
				className="w-(--radix-dropdown-menu-trigger-width) min-w-56 rounded-lg"
				side="bottom"
				align="end"
				sideOffset={4}
			>
				<div className="flex items-center justify-between px-2 py-1.5">
					<DropdownMenuLabel className="flex flex-col">
						Akun saya
						<span className="text-xs font-normal text-muted-foreground">
							{data?.user?.email}
						</span>
					</DropdownMenuLabel>
					<ModeToggle />
				</div>
				<DropdownMenuSeparator />
				<DropdownMenuGroup>
					<DropdownMenuItem
						className="cursor-pointer"
						onClick={() => {
							navigate({ to: "/dashboard/settings/profile" });
						}}
					>
						Profil
					</DropdownMenuItem>
					<DropdownMenuItem
						className="cursor-pointer"
						onClick={() => {
							navigate({ to: "/dashboard/projects" });
						}}
					>
						Projects
					</DropdownMenuItem>
					{permissions?.monitoring.read && permissions?.docker.read && (
						<DropdownMenuItem
							className="cursor-pointer"
							onClick={() => {
								navigate({ to: "/dashboard/monitoring" });
							}}
						>
							Pemantauan
						</DropdownMenuItem>
					)}
					{permissions?.traefikFiles.read && (
						<DropdownMenuItem
							className="cursor-pointer"
							onClick={() => {
								navigate({ to: "/dashboard/traefik" });
							}}
						>
							Traefik
						</DropdownMenuItem>
					)}
					{permissions?.docker.read && (
						<DropdownMenuItem
							className="cursor-pointer"
							onClick={() => {
								navigate({ to: "/dashboard/docker" });
							}}
						>
							Docker
						</DropdownMenuItem>
					)}
				</DropdownMenuGroup>
				<DropdownMenuSeparator />
				<DropdownMenuItem
					className="cursor-pointer"
					onClick={async () => {
						await authClient.signOut();
						queryClient.clear();
						await navigate({ to: "/" });
						// await mutateAsync().then(() => {
						// 	router.push("/");
						// });
					}}
				>
					Keluar
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	);
};
