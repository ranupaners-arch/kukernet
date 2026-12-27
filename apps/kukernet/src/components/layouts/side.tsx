"use client";
import { Link, useRouterState } from "@tanstack/react-router";
import type { inferRouterOutputs } from "@trpc/server";
import {
	Activity,
	BarChartHorizontalBigIcon,
	Bell,
	BlocksIcon,
	BookIcon,
	BotIcon,
	Box,
	Boxes,
	Boxes as BoxesIcon,
	Braces,
	ChevronRight,
	ChevronsUpDown,
	CircleHelp,
	ClipboardList,
	Clock,
	Ellipsis,
	Folder,
	Forward,
	GalleryVerticalEnd,
	GitBranch,
	Globe,
	HardDrive,
	House,
	KeyRound,
	LayoutGrid,
	LifeBuoy,
	Loader2,
	LogIn,
	type LucideIcon,
	Megaphone,
	Network,
	Package,
	Palette,
	Plug,
	Receipt,
	ScrollText,
	Search,
	Server,
	Settings,
	ShieldCheck,
	Smartphone,
	Star,
	Tags,
	Trash2,
	User,
	Users,
	Vault,
	Wallet,
} from "lucide-react";
import { Fragment, useEffect, useState } from "react";
import { toast } from "sonner";
import type { AppRouter } from "@/server/api/root";
import { TruncateTooltip } from "~/components/shared/truncate-tooltip";
import {
	Breadcrumb,
	BreadcrumbItem,
	BreadcrumbLink,
	BreadcrumbList,
} from "~/components/ui/breadcrumb";
import {
	Collapsible,
	CollapsibleContent,
	CollapsibleTrigger,
} from "~/components/ui/collapsible";
import {
	Command,
	CommandEmpty,
	CommandGroup,
	CommandInput,
	CommandItem,
	CommandList,
} from "~/components/ui/command";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "~/components/ui/popover";
import { Separator } from "~/components/ui/separator";
import {
	SIDEBAR_COOKIE_NAME,
	Sidebar,
	SidebarContent,
	SidebarFooter,
	SidebarGroup,
	SidebarGroupLabel,
	SidebarHeader,
	SidebarInset,
	SidebarMenu,
	SidebarMenuButton,
	SidebarMenuItem,
	SidebarMenuSub,
	SidebarMenuSubButton,
	SidebarMenuSubItem,
	SidebarProvider,
	SidebarRail,
	SidebarTrigger,
	useSidebar,
} from "~/components/ui/sidebar";
import { authClient } from "~/lib/auth-client";
import { APP_NAME, DOCS_URL, SUPPORT_URL } from "~/lib/brand";
import type { KukerHubSection, KukerKeySection } from "~/lib/kuker-sections";
import { cn } from "~/lib/utils";
import { api } from "~/utils/api";
import { AddOrganization } from "../dashboard/organization/handle-organization";
import { DialogAction } from "../shared/dialog-action";
import { HeaderActions } from "../shared/header-actions";
import { Logo } from "../shared/logo";
import { Button } from "../ui/button";
import { TimeBadge } from "../ui/time-badge";
import { UpdateServerButton } from "./update-server";
import { UserNav } from "./user-nav";

// The types of the queries we are going to use
type AuthQueryOutput = inferRouterOutputs<AppRouter>["user"]["get"];
type PermissionsOutput =
	inferRouterOutputs<AppRouter>["user"]["getPermissions"];

type EnabledOpts = {
	auth?: AuthQueryOutput;
	permissions?: PermissionsOutput;
};

type SingleNavItem = {
	isSingle?: true;
	title: string;
	group?: string;
	url: string;
	search?: { section: KukerKeySection | KukerHubSection; tab?: string };
	// Section-section tab yang membuat item ini aktif, supaya status
	// aktif tetap tunggal walau tab berpindah section.
	activeSections?: readonly string[];
	// Pathname lain yang membuat item ini aktif (Overview di Home).
	activeUrls?: readonly string[];
	icon?: LucideIcon;
	isEnabled?: (opts: EnabledOpts) => boolean;
};

// NavItem type
// Consists of a single item or a group of items
// If `isSingle` is true or undefined, the item is a single item
// If `isSingle` is false, the item is a group of items
type NavItem =
	| SingleNavItem
	| {
			isSingle: false;
			title: string;
			icon: LucideIcon;
			items: SingleNavItem[];
			isEnabled?: (opts: EnabledOpts) => boolean;
	  };

// ExternalLink type
// Represents an external link item (used for the help section)
type ExternalLink = {
	name: string;
	url: string;
	icon: React.ComponentType<{ className?: string }>;
	isEnabled?: (opts: EnabledOpts) => boolean;
};

// Menu type
// Consists of home, settings, and help items
type Menu = {
	home: NavItem[];
	settings: NavItem[];
	help: ExternalLink[];
};

// KukerKey: 13 baris + 4 label grup. Section yang jadi tab
// (usage-margin, paket, kuota-gratis, pengaturan, dokumentasi,
// integrasi, playground) tidak punya baris sendiri, tapi tetap
// membuka halaman yang benar dan mengaktifkan item induknya.
const kukerKeyItem = (
	title: string,
	group: string | undefined,
	icon: LucideIcon,
	section: KukerKeySection,
	extra?: Partial<SingleNavItem>,
): SingleNavItem => ({
	title,
	group,
	icon,
	url: "/dashboard/kukerkey",
	search: { section },
	...extra,
});

const kukerKeyNavItems: SingleNavItem[] = [
	kukerKeyItem("Ringkasan", "Utama", LayoutGrid, "ringkasan", {
		activeSections: ["ringkasan", "usage-margin"],
	}),
	kukerKeyItem("Kelola Provider", "Routing AI", Network, "provider"),
	kukerKeyItem("Kelola Model", "Routing AI", BoxesIcon, "model-provider"),
	kukerKeyItem("Monitor Model", "Routing AI", Activity, "monitor"),
	kukerKeyItem("Pengguna", "Pelanggan", Users, "user"),
	kukerKeyItem("Kunci Virtual", "Pelanggan", KeyRound, "virtual-keys"),
	kukerKeyItem("Pembayaran", "Pelanggan", Wallet, "pembayaran"),
	kukerKeyItem("Tiket Bantuan", "Pelanggan", LifeBuoy, "tiket"),
	kukerKeyItem("Marketing", "Pelanggan", Megaphone, "marketing", {
		search: { section: "marketing", tab: "kupon" },
		activeSections: ["marketing", "paket", "kuota-gratis"],
	}),
	kukerKeyItem("Log Request", "Sistem", ScrollText, "request-logs"),
	kukerKeyItem("Log Sistem", "Sistem", ClipboardList, "system-logs"),
	kukerKeyItem("Pengaturan", "Sistem", Settings, "pengaturan-sistem", {
		search: { section: "pengaturan-sistem", tab: "umum" },
		activeSections: ["pengaturan-sistem", "pengaturan"],
	}),
	kukerKeyItem("Developer", undefined, Braces, "playground", {
		activeSections: ["playground", "dokumentasi", "integrasi"],
	}),
];

// KukerHub: 6 baris + 3 label grup, berikon. Domain dan Kuota jadi
// tab Layanan, QRIS Sumopod jadi tab Tagihan.
const kukerHubItem = (
	title: string,
	group: string | undefined,
	icon: LucideIcon,
	section: KukerHubSection,
	extra?: Partial<SingleNavItem>,
): SingleNavItem => ({
	title,
	group,
	icon,
	url: "/dashboard/kukerhub",
	search: { section },
	...extra,
});

const kukerHubNavItems: SingleNavItem[] = [
	kukerHubItem("Ringkasan", "Utama", LayoutGrid, "ringkasan"),
	kukerHubItem("Pelanggan", "Pelanggan", Users, "pelanggan"),
	kukerHubItem("Bantuan", "Pelanggan", LifeBuoy, "support"),
	kukerHubItem("Layanan", "Layanan", Server, "layanan", {
		activeSections: ["layanan", "domain", "kuota-metering"],
	}),
	kukerHubItem("Paket", "Layanan", Package, "paket"),
	kukerHubItem("Tagihan", undefined, Receipt, "tagihan", {
		activeSections: ["tagihan", "pengaturan"],
	}),
];

// Menu items
// Consists of unfiltered home, settings, and help items
// The items are filtered based on the user's role and permissions
// The `isEnabled` function is called to determine if the item should be displayed
const MENU: Menu = {
	// 6 item tingkat atas. Overview jadi tab di Home (route
	// /dashboard/overview tetap hidup), menu infra masuk grup Server.
	home: [
		{
			isSingle: true,
			title: "Beranda",
			url: "/dashboard/home",
			icon: House,
			activeUrls: ["/dashboard/overview"],
		},
		{
			isSingle: true,
			title: "Proyek",
			url: "/dashboard/projects",
			icon: Folder,
		},
		{
			isSingle: false,
			title: "KukerKey",
			icon: KeyRound,
			items: kukerKeyNavItems,
			isEnabled: ({ auth }) => auth?.role === "owner",
		},
		{
			isSingle: false,
			title: "KukerHub",
			icon: Boxes,
			items: kukerHubNavItems,
			isEnabled: ({ auth }) => auth?.role === "owner",
		},
		{
			isSingle: true,
			title: "Pemantauan",
			url: "/dashboard/monitoring",
			icon: BarChartHorizontalBigIcon,
			isEnabled: ({ permissions }) => !!permissions?.monitoring.read,
		},
		{
			isSingle: false,
			title: "Infrastruktur",
			icon: Server,
			items: [
				{
					title: "Docker",
					url: "/dashboard/docker",
					icon: BlocksIcon,
					isEnabled: ({ permissions }) => !!permissions?.docker.read,
				},
				{
					title: "Permintaan",
					url: "/dashboard/requests",
					icon: Forward,
					isEnabled: ({ permissions }) => !!permissions?.docker.read,
				},
				{
					title: "Sistem Berkas Traefik",
					url: "/dashboard/traefik",
					icon: GalleryVerticalEnd,
					isEnabled: ({ permissions }) => !!permissions?.traefikFiles.read,
				},
				{
					title: "Kotak Pasir",
					url: "/dashboard/sandboxes",
					icon: Box,
					isEnabled: ({ permissions }) => !!permissions?.sandbox.read,
				},
				{
					title: "Jadwal",
					url: "/dashboard/schedules",
					icon: Clock,
					isEnabled: ({ permissions }) => !!permissions?.organization.update,
				},
			],
		},
	],

	// 5 item tingkat atas. Gate permission per anak dipertahankan;
	// grup hilang bila semua anaknya terfilter.
	settings: [
		{
			isSingle: false,
			title: "Akun",
			icon: User,
			items: [
				{
					title: "Profil",
					url: "/dashboard/settings/profile",
					icon: User,
				},
				{
					title: "Sesi",
					icon: Smartphone,
					url: "/dashboard/settings/sessions",
				},
			],
		},
		{
			isSingle: true,
			title: "Anggota",
			icon: Users,
			url: "/dashboard/settings/users",
			isEnabled: ({ permissions }) => !!permissions?.member.read,
		},
		{
			isSingle: false,
			title: "Server",
			icon: Server,
			items: [
				{
					title: "Server Web",
					url: "/dashboard/settings/server",
					icon: Activity,
					isEnabled: ({ permissions }) => !!permissions?.organization.update,
				},
				{
					title: "Server Jarak Jauh",
					url: "/dashboard/settings/servers",
					icon: Server,
					isEnabled: ({ permissions }) => !!permissions?.server.read,
				},
				{
					title: "Penyebaran",
					url: "/dashboard/settings/deployments",
					icon: Boxes,
					isEnabled: ({ permissions }) => !!permissions?.server.read,
				},
				{
					title: "Kunci SSH",
					icon: KeyRound,
					url: "/dashboard/settings/ssh-keys",
					isEnabled: ({ permissions }) => !!permissions?.sshKeys.read,
				},
				{
					title: "Sertifikat",
					url: "/dashboard/settings/certificates",
					icon: ShieldCheck,
					isEnabled: ({ permissions }) => !!permissions?.certificate.read,
				},
				{
					title: "Penyedia DNS",
					url: "/dashboard/settings/dns",
					icon: Globe,
					isEnabled: ({ permissions }) => !!permissions?.dnsProvider.read,
				},
			],
		},
		{
			isSingle: false,
			title: "Integrasi",
			icon: Plug,
			items: [
				{
					title: "Git",
					url: "/dashboard/settings/git-providers",
					icon: GitBranch,
					isEnabled: ({ permissions }) => !!permissions?.gitProviders.read,
				},
				{
					title: "Registri",
					url: "/dashboard/settings/registry",
					icon: Package,
					isEnabled: ({ permissions }) => !!permissions?.registry.read,
				},
				{
					title: "Tujuan S3",
					url: "/dashboard/settings/destinations",
					icon: HardDrive,
					isEnabled: ({ permissions }) => !!permissions?.destination.read,
				},
				{
					title: "Notifikasi",
					url: "/dashboard/settings/notifications",
					icon: Bell,
					isEnabled: ({ permissions }) => !!permissions?.notification.read,
				},
				{
					title: "Rahasia",
					url: "/dashboard/settings/secrets",
					icon: Vault,
					isEnabled: ({ permissions }) => !!permissions?.vaultProvider.create,
				},
				{
					title: "Log & Metrik",
					url: "/dashboard/settings/logs-and-metrics",
					icon: ScrollText,
					isEnabled: ({ permissions }) => !!permissions?.telemetryProvider.read,
				},
				{
					title: "AI",
					icon: BotIcon,
					url: "/dashboard/settings/ai",
					isEnabled: ({ permissions }) =>
						!!(
							permissions?.ai.read ||
							permissions?.ai.create ||
							permissions?.ai.update ||
							permissions?.ai.delete
						),
				},
			],
		},
		{
			isSingle: false,
			title: "Lainnya",
			icon: Ellipsis,
			items: [
				{
					title: "Label",
					url: "/dashboard/settings/tags",
					icon: Tags,
					isEnabled: ({ permissions }) => !!permissions?.tag.read,
				},
				{
					title: "SSO",
					url: "/dashboard/settings/sso",
					icon: LogIn,
					isEnabled: ({ permissions }) => !!permissions?.organization.update,
				},
				{
					title: "Label Putih",
					url: "/dashboard/settings/whitelabeling",
					icon: Palette,
					isEnabled: ({ auth }) => auth?.role === "owner",
				},
				{
					title: "Log Audit",
					icon: ClipboardList,
					url: "/dashboard/settings/audit-logs",
					isEnabled: ({ permissions }) => !!permissions?.auditLog.read,
				},
			],
		},
	],

	help: [
		{
			name: "Dokumentasi KukerNet",
			url: DOCS_URL,
			icon: BookIcon,
		},
		{
			name: "Bantuan KukerNet",
			url: SUPPORT_URL,
			icon: CircleHelp,
		},
	],
};

/**
 * Creates a menu based on the current user's role and permissions
 * @returns a menu object with the home, settings, and help items
 */
function createMenuForAuthUser(opts: {
	auth?: AuthQueryOutput;
	permissions?: PermissionsOutput;
	whitelabeling?: {
		docsUrl?: string | null;
		supportUrl?: string | null;
	} | null;
}): Menu {
	const enabled = (item: {
		isEnabled?: (o: EnabledOpts) => boolean;
	}): boolean =>
		!item.isEnabled ||
		item.isEnabled({ auth: opts.auth, permissions: opts.permissions });

	// Gate per item dipertahankan: anak grup difilter satu-satu dan
	// grup hilang bila semua anaknya terfilter.
	const filterNavItems = (items: NavItem[]): NavItem[] =>
		items.flatMap((item): NavItem[] => {
			if (!enabled(item)) return [];
			if (item.isSingle === false) {
				const children = item.items.filter(enabled);
				return children.length ? [{ ...item, items: children }] : [];
			}
			return [item];
		});

	// Apply whitelabeling URL overrides to help items
	const helpItems = MENU.help.filter(enabled).map((item) => {
		if (opts.whitelabeling?.docsUrl && item.name === "Dokumentasi KukerNet") {
			return { ...item, url: opts.whitelabeling.docsUrl };
		}
		if (opts.whitelabeling?.supportUrl && item.name === "Bantuan KukerNet") {
			return { ...item, url: opts.whitelabeling.supportUrl };
		}
		return item;
	});

	return {
		home: filterNavItems(MENU.home),
		settings: filterNavItems(MENU.settings),
		help: helpItems,
	};
}

/**
 * Item aktif bila pathname cocok. Item ber-tab (search.section)
 * aktif bila section saat ini termasuk grup tabnya, jadi status
 * aktif selalu tunggal.
 */
function isActiveRoute(
	item: SingleNavItem,
	pathname: string,
	searchStr?: string,
): boolean {
	const normalizedItemUrl = item.url?.replace("/projects", "/project");
	const normalizedPathname = pathname?.replace("/projects", "/project");

	if (!normalizedPathname) return false;

	if (item.activeUrls?.includes(normalizedPathname)) return true;

	if (item.search || item.activeSections) {
		if (normalizedPathname !== normalizedItemUrl) return false;
		const currentSection =
			new URLSearchParams(searchStr ?? "").get("section") ?? "ringkasan";
		return item.activeSections
			? item.activeSections.includes(currentSection)
			: currentSection === item.search?.section;
	}

	if (normalizedPathname === normalizedItemUrl) return true;

	if (normalizedPathname.startsWith(normalizedItemUrl)) {
		const nextChar = normalizedPathname.charAt(normalizedItemUrl.length);
		return nextChar === "/";
	}

	return false;
}

/**
 * Finds the active nav item based on the current pathname
 * @returns the active nav item with `SingleNavItem` type or undefined if none is active
 */
function findActiveNavItem(
	navItems: NavItem[],
	pathname: string,
	searchStr?: string,
): { item: SingleNavItem; parentTitle?: string } | undefined {
	const found = navItems.find((item) =>
		item.isSingle !== false
			? isActiveRoute(item, pathname, searchStr)
			: item.items.some((subItem) =>
					isActiveRoute(subItem, pathname, searchStr),
				),
	);

	if (!found) return undefined;
	if (found.isSingle !== false) {
		return { item: found };
	}

	const subItem = found.items.find((entry) =>
		isActiveRoute(entry, pathname, searchStr),
	);
	return subItem ? { item: subItem, parentTitle: found.title } : undefined;
}

function SubNavItem({
	subItem,
	pathname,
	searchStr,
}: {
	subItem: SingleNavItem;
	pathname: string;
	searchStr?: string;
}) {
	const isSubActive = isActiveRoute(subItem, pathname, searchStr);
	return (
		<SidebarMenuSubItem>
			<SidebarMenuSubButton
				asChild
				isActive={isSubActive}
				className={cn(isSubActive && "bg-primary/15 font-medium text-primary")}
			>
				<Link
					to={subItem.url}
					search={subItem.search}
					className="flex w-full min-w-0 items-center"
				>
					{subItem.icon && (
						<span className="mr-2 shrink-0">
							<subItem.icon
								className={cn(
									"h-4 w-4 text-muted-foreground",
									isSubActive && "text-primary",
								)}
							/>
						</span>
					)}
					<span className="min-w-0 truncate">{subItem.title}</span>
				</Link>
			</SidebarMenuSubButton>
		</SidebarMenuSubItem>
	);
}

function SidebarNavItem({
	item,
	pathname,
	searchStr,
}: {
	item: NavItem;
	pathname: string;
	searchStr?: string;
}) {
	const isSingle = item.isSingle !== false;
	const isActive = isSingle
		? isActiveRoute(item, pathname, searchStr)
		: item.items.some((subItem) => isActiveRoute(subItem, pathname, searchStr));
	const [open, setOpen] = useState(isActive);

	useEffect(() => {
		if (isActive) setOpen(true);
	}, [isActive]);

	return (
		<Collapsible
			asChild
			open={open}
			onOpenChange={setOpen}
			className="group/collapsible"
		>
			<SidebarMenuItem>
				{isSingle ? (
					<SidebarMenuButton
						asChild
						tooltip={item.title}
						className={cn(isActive && "bg-primary/15 font-medium text-primary")}
					>
						<Link
							to={item.url}
							search={item.search}
							className="flex w-full items-center gap-2"
						>
							{item.icon && (
								<item.icon className={cn(isActive && "text-primary")} />
							)}
							<span>{item.title}</span>
						</Link>
					</SidebarMenuButton>
				) : (
					<>
						<CollapsibleTrigger asChild>
							<SidebarMenuButton tooltip={item.title} isActive={isActive}>
								{item.icon && <item.icon />}
								<span>{item.title}</span>
								{item.items?.length && (
									<ChevronRight className="ml-auto transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" />
								)}
							</SidebarMenuButton>
						</CollapsibleTrigger>
						<CollapsibleContent>
							<SidebarMenuSub>
								{item.items?.map((subItem, index) => (
									<Fragment key={subItem.title}>
										{subItem.group &&
											subItem.group !== item.items?.[index - 1]?.group && (
												<li
													key={`group-${subItem.group}`}
													className="px-2 pt-3 pb-1 text-xs font-medium text-muted-foreground"
												>
													{subItem.group}
												</li>
											)}
										<SubNavItem
											key={subItem.title}
											subItem={subItem}
											pathname={pathname}
											searchStr={searchStr}
										/>
									</Fragment>
								))}
							</SidebarMenuSub>
						</CollapsibleContent>
					</>
				)}
			</SidebarMenuItem>
		</Collapsible>
	);
}

interface Props {
	children: React.ReactNode;
}

function LogoWrapper() {
	return <SidebarLogo />;
}

function SidebarLogo() {
	const { state } = useSidebar();
	const { data: branding } = api.whitelabeling.getPublic.useQuery(undefined, {
		staleTime: 5 * 60 * 1000,
	});
	const appName = branding?.appName || APP_NAME;
	const { data: user } = api.user.get.useQuery(undefined, {
		staleTime: 60_000,
	});
	const { data: session } = api.user.session.useQuery(undefined, {
		staleTime: 60_000,
	});
	const {
		data: organizations,
		refetch,
		isLoading,
	} = api.organization.all.useQuery(undefined, { staleTime: 60_000 });
	const { mutateAsync: deleteOrganization, isPending: isRemoving } =
		api.organization.delete.useMutation();
	const { mutateAsync: setDefaultOrganization, isPending: isSettingDefault } =
		api.organization.setDefault.useMutation();
	const { isMobile } = useSidebar();
	const { data: activeOrganization } = api.organization.active.useQuery(
		undefined,
		{ staleTime: 60_000 },
	);

	const { data: invitations, refetch: refetchInvitations } =
		api.user.getInvitations.useQuery(undefined, { staleTime: 60_000 });
	const { data: ownershipTransfer } = api.ownershipTransfer.incoming.useQuery(
		undefined,
		{ staleTime: 60_000 },
	);
	const pendingCount = (invitations?.length ?? 0) + (ownershipTransfer ? 1 : 0);

	const [_activeTeam, setActiveTeam] = useState<
		typeof activeOrganization | null
	>(null);
	const [organizationSelectorOpen, setOrganizationSelectorOpen] =
		useState(false);

	useEffect(() => {
		if (activeOrganization) {
			setActiveTeam(activeOrganization);
		}
	}, [activeOrganization]);

	const renderNotificationBell = (buttonClassName?: string) => (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button
					aria-label="Notifikasi"
					variant="ghost"
					size="icon"
					className={cn("relative", buttonClassName)}
				>
					<Bell className="size-4" />
					{pendingCount > 0 && (
						<span className="absolute top-0 right-0 flex size-4 items-center justify-center rounded-full bg-primary text-xs text-primary-foreground">
							{pendingCount}
						</span>
					)}
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="start" side={"right"} className="w-80">
				<DropdownMenuLabel>Undangan menunggu</DropdownMenuLabel>
				<div className="flex flex-col gap-2">
					{ownershipTransfer && (
						<DropdownMenuItem
							asChild
							className="flex flex-col items-start gap-1 p-3"
						>
							<Link to="/ownership-transfer">
								<div className="font-medium">Instance ownership transfer</div>
								<div className="text-xs text-muted-foreground break-words">
									From: {ownershipTransfer.fromUser.email}
								</div>
								<div className="text-xs text-muted-foreground">
									Expires:{" "}
									{new Date(ownershipTransfer.expiresAt).toLocaleString(
										"id-ID",
										{ timeZone: "Asia/Jakarta" },
									)}
								</div>
							</Link>
						</DropdownMenuItem>
					)}
					{invitations && invitations.length > 0 ? (
						invitations.map((invitation) => (
							<div key={invitation.id} className="flex flex-col gap-2">
								<DropdownMenuItem
									className="flex flex-col items-start gap-1 p-3"
									onSelect={(e) => e.preventDefault()}
								>
									<div className="font-medium">
										{invitation?.organization?.name}
									</div>
									<div className="text-xs text-muted-foreground">
										Expires:{" "}
										{new Date(invitation.expiresAt).toLocaleString("id-ID", {
											timeZone: "Asia/Jakarta",
										})}
									</div>
									<div className="text-xs text-muted-foreground">
										Role: {invitation.role}
									</div>
								</DropdownMenuItem>
								<DialogAction
									title="Accept Invitation"
									description="Are you sure you want to accept this invitation?"
									type="default"
									onClick={async () => {
										const { error } =
											await authClient.organization.acceptInvitation({
												invitationId: invitation.id,
											});

										if (error) {
											toast.error(
												error.message || "Error accepting invitation",
											);
										} else {
											toast.success("Invitation accepted successfully");
											await refetchInvitations();
											await refetch();
										}
									}}
								>
									<Button size="sm" variant="secondary">
										Accept Invitation
									</Button>
								</DialogAction>
							</div>
						))
					) : pendingCount === 0 ? (
						<DropdownMenuItem disabled>
							Tidak ada undangan menunggu
						</DropdownMenuItem>
					) : null}
				</div>
			</DropdownMenuContent>
		</DropdownMenu>
	);

	return (
		<>
			{isLoading ? (
				<div className="flex flex-row gap-2 items-center justify-center text-sm text-muted-foreground min-h-[5vh] pt-4">
					<Loader2 className="animate-spin size-4" />
				</div>
			) : (
				<SidebarMenu className="gap-0">
					<div className="flex items-center">
						{/* Organization Logo and Selector */}
						<SidebarMenuItem className="min-w-0 flex-1">
							{/* pl-1 keeps the 24px logo box on the same axis as the 16px nav icons in both states. */}
							<Popover
								open={organizationSelectorOpen}
								onOpenChange={setOrganizationSelectorOpen}
							>
								<PopoverTrigger asChild>
									<SidebarMenuButton
										size="lg"
										className="pl-1 data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground group-data-[collapsible=icon]:p-1!"
									>
										<div className="flex min-w-0 flex-1 items-center gap-2">
											<div className="flex size-6 shrink-0 items-center justify-center rounded-sm border">
												<Logo
													className="size-5 transition-all group-data-[collapsible=icon]:size-4"
													logoUrl={activeOrganization?.logo || undefined}
												/>
											</div>
											<div className="flex flex-col items-start min-w-0 flex-1 transition-opacity duration-200 ease-linear group-data-[collapsible=icon]:opacity-0">
												<span className="text-[11px] leading-tight text-muted-foreground truncate max-w-full">
													{appName}
												</span>
												<div className="flex items-center gap-1.5 min-w-0 w-full">
													<TruncateTooltip
														text={
															activeOrganization?.name ?? "Select Organization"
														}
														className="text-sm font-medium"
													/>
												</div>
											</div>
										</div>
										<ChevronsUpDown className="ml-auto shrink-0 transition-opacity duration-200 ease-linear group-data-[collapsible=icon]:opacity-0" />
									</SidebarMenuButton>
								</PopoverTrigger>
								<PopoverContent
									className="w-96 p-0"
									align="start"
									side={isMobile ? "bottom" : "right"}
									sideOffset={4}
								>
									<Command>
										<CommandInput
											placeholder="Cari organisasi..."
											className="h-9"
										/>
										<CommandList className="max-h-[min(60vh,24rem)]">
											<CommandEmpty>Tidak ada organisasi cocok.</CommandEmpty>
											<CommandGroup heading="Organisasi">
												{organizations?.map((org) => {
													const isDefault =
														org.members?.[0]?.isDefault ?? false;
													return (
														<CommandItem
															key={org.id}
															value={org.name}
															onSelect={async () => {
																setOrganizationSelectorOpen(false);
																await authClient.organization.setActive({
																	organizationId: org.id,
																});
																window.location.reload();
															}}
															className="flex items-center justify-between gap-1"
														>
															<div className="flex min-w-0 flex-1 items-center gap-2">
																<div className="flex size-6 shrink-0 items-center justify-center rounded-sm border">
																	<Logo
																		className={cn(
																			"transition-all",
																			state === "collapsed"
																				? "size-4"
																				: "size-5",
																		)}
																		logoUrl={org.logo ?? undefined}
																	/>
																</div>
																<span className="truncate">{org.name}</span>
															</div>

															<div
																className="flex shrink-0 items-center gap-2"
																onClick={(e) => e.stopPropagation()}
																onKeyDown={(e) => e.stopPropagation()}
															>
																<Button
																	aria-label="Bintang"
																	variant="ghost"
																	size="icon"
																	className={cn(
																		"group",
																		isDefault
																			? "hover:bg-yellow-500/10"
																			: "hover:bg-blue-500/10",
																	)}
																	isLoading={isSettingDefault && !isDefault}
																	disabled={isDefault}
																	onClick={async (e) => {
																		if (isDefault) return;
																		e.stopPropagation();
																		await setDefaultOrganization({
																			organizationId: org.id,
																		})
																			.then(() => {
																				refetch();
																				toast.success(
																					"Default organization updated",
																				);
																			})
																			.catch((error) => {
																				toast.error(
																					error?.message ||
																						"Error setting default organization",
																				);
																			});
																	}}
																	title={
																		isDefault
																			? "Default organization"
																			: "Set as default"
																	}
																>
																	{isDefault ? (
																		<Star
																			fill="#eab308"
																			stroke="#eab308"
																			className="size-4 text-yellow-500"
																		/>
																	) : (
																		<Star
																			fill="none"
																			stroke="currentColor"
																			className="size-4 text-gray-400 group-hover:text-blue-500 transition-colors"
																		/>
																	)}
																</Button>
																{org.ownerId === session?.user?.id && (
																	<>
																		<AddOrganization organizationId={org.id} />
																		<DialogAction
																			title="Delete Organization"
																			description="Are you sure you want to delete this organization?"
																			type="destructive"
																			onClick={async () => {
																				await deleteOrganization({
																					organizationId: org.id,
																				})
																					.then(() => {
																						refetch();
																						toast.success(
																							"Organization deleted successfully",
																						);
																					})
																					.catch((error) => {
																						toast.error(
																							error?.message ||
																								"Error deleting organization",
																						);
																					});
																			}}
																		>
																			<Button
																				aria-label="Hapus"
																				variant="ghost"
																				size="icon"
																				className="group hover:bg-red-500/10"
																				isLoading={isRemoving}
																			>
																				<Trash2 className="size-4 text-primary group-hover:text-red-500" />
																			</Button>
																		</DialogAction>
																	</>
																)}
															</div>
														</CommandItem>
													);
												})}
											</CommandGroup>
										</CommandList>
										{user?.isInstanceOwner && (
											<div className="border-t p-1">
												<AddOrganization />
											</div>
										)}
									</Command>
								</PopoverContent>
							</Popover>
						</SidebarMenuItem>

						{/* Expanded slot: the bell shrinks out of the row while the sidebar collapses. Visibility is transitioned so it stays visible until the animation ends. */}
						<SidebarMenuItem className="ml-2 w-10 shrink-0 transition-[width,margin,opacity,visibility] duration-200 ease-linear group-data-[collapsible=icon]:invisible group-data-[collapsible=icon]:ml-0 group-data-[collapsible=icon]:w-0 group-data-[collapsible=icon]:overflow-hidden group-data-[collapsible=icon]:opacity-0">
							{renderNotificationBell()}
						</SidebarMenuItem>
					</div>

					{/* Collapsed slot: the bell row grows under the logo instead of jumping into place. */}
					<SidebarMenuItem className="invisible grid grid-rows-[0fr] opacity-0 transition-[grid-template-rows,margin,opacity,visibility] duration-200 ease-linear group-data-[collapsible=icon]:visible group-data-[collapsible=icon]:mt-2 group-data-[collapsible=icon]:grid-rows-[1fr] group-data-[collapsible=icon]:opacity-100">
						<div className="min-h-0 overflow-hidden">
							{renderNotificationBell("size-8 p-1.5")}
						</div>
					</SidebarMenuItem>
				</SidebarMenu>
			)}
		</>
	);
}

function MobileCloser() {
	const href = useRouterState({
		select: (s) => (s.resolvedLocation ?? s.location).href,
	});
	const { setOpenMobile, isMobile } = useSidebar();

	useEffect(() => {
		if (isMobile) {
			setOpenMobile(false);
		}
	}, [href, isMobile, setOpenMobile]);

	return null;
}

export default function Page({ children }: Props) {
	const [defaultOpen, setDefaultOpen] = useState<boolean | undefined>(
		undefined,
	);
	const [isLoaded, setIsLoaded] = useState(false);

	useEffect(() => {
		const cookieValue = document.cookie
			.split("; ")
			.find((row) => row.startsWith(`${SIDEBAR_COOKIE_NAME}=`))
			?.split("=")[1];

		setDefaultOpen(cookieValue === undefined ? true : cookieValue === "true");
		setIsLoaded(true);
	}, []);

	const pathname = useRouterState({
		select: (s) => (s.resolvedLocation ?? s.location).pathname,
	});
	const searchStr = useRouterState({
		select: (s) => (s.resolvedLocation ?? s.location).searchStr,
	});
	const { data: auth } = api.user.get.useQuery(undefined, {
		staleTime: 60_000,
	});
	const { data: permissions } = api.user.getPermissions.useQuery(undefined, {
		staleTime: 60_000,
	});
	const { data: kukernetVersion } = api.settings.getKukernetVersion.useQuery(
		undefined,
		{ staleTime: 60 * 60_000 },
	);
	const { data: whitelabeling } = api.whitelabeling.get.useQuery(undefined, {
		staleTime: 5 * 60 * 1000,
		refetchOnWindowFocus: false,
	});

	const includesProjects = pathname?.includes("/dashboard/project");

	const {
		home: filteredHome,
		settings: filteredSettings,
		help,
	} = createMenuForAuthUser({
		auth,
		permissions,
		whitelabeling,
	});

	const activeNav = findActiveNavItem(
		[...filteredHome, ...filteredSettings],
		pathname,
		searchStr,
	);
	const activeItem = activeNav?.item;

	if (!isLoaded) {
		return <div className="w-full h-screen bg-background" />; // Placeholder mientras se carga
	}

	return (
		<SidebarProvider
			defaultOpen={defaultOpen}
			open={defaultOpen}
			onOpenChange={(open) => {
				setDefaultOpen(open);

				// biome-ignore lint/suspicious/noDocumentCookie: this sets the cookie to keep the sidebar state.
				document.cookie = `${SIDEBAR_COOKIE_NAME}=${open}`;
			}}
			style={
				{
					"--sidebar-width": "19.5rem",
					"--sidebar-width-mobile": "19.5rem",
				} as React.CSSProperties
			}
		>
			<MobileCloser />
			<Sidebar collapsible="icon" variant="floating">
				<SidebarHeader>
					{/* <SidebarMenuButton
						className="group-data-[collapsible=icon]:p-0!"
						size="lg"
					> */}
					<LogoWrapper />
					{/* </SidebarMenuButton> */}
				</SidebarHeader>
				<SidebarContent>
					<div className="px-2 pt-2 group-data-[collapsible=icon]:hidden">
						<Button
							type="button"
							variant="outline"
							className="h-11 w-full justify-start gap-2 text-muted-foreground sm:h-9"
							onClick={() =>
								document.dispatchEvent(
									new KeyboardEvent("keydown", {
										code: "KeyJ",
										ctrlKey: true,
										bubbles: true,
									}),
								)
							}
						>
							<Search className="size-4" />
							<span className="min-w-0 flex-1 truncate text-left">
								Cari proyek atau pengaturan
							</span>
							<kbd className="rounded border bg-muted px-1.5 py-0.5 text-[11px] font-medium">
								Ctrl J
							</kbd>
						</Button>
					</div>
					<SidebarGroup>
						<SidebarGroupLabel>Utama</SidebarGroupLabel>
						<SidebarMenu>
							{filteredHome.map((item) => (
								<SidebarNavItem
									key={item.title}
									item={item}
									pathname={pathname}
									searchStr={searchStr}
								/>
							))}
						</SidebarMenu>
					</SidebarGroup>
					<SidebarGroup>
						<SidebarGroupLabel>Pengaturan</SidebarGroupLabel>
						<SidebarMenu className="gap-1">
							{filteredSettings.map((item) => (
								<SidebarNavItem
									key={item.title}
									item={item}
									pathname={pathname}
									searchStr={searchStr}
								/>
							))}
						</SidebarMenu>
					</SidebarGroup>
					<SidebarGroup className="group-data-[collapsible=icon]:hidden">
						<SidebarGroupLabel>Bantuan</SidebarGroupLabel>
						<SidebarMenu>
							{help.map((item: ExternalLink) => (
								<SidebarMenuItem key={item.name}>
									<SidebarMenuButton asChild>
										<a
											href={item.url}
											target="_blank"
											rel="noopener noreferrer"
											className="flex w-full items-center gap-2"
										>
											<span className="mr-2">
												<item.icon className="h-4 w-4" />
											</span>
											<span>{item.name}</span>
										</a>
									</SidebarMenuButton>
								</SidebarMenuItem>
							))}
						</SidebarMenu>
					</SidebarGroup>
				</SidebarContent>
				<SidebarFooter>
					<SidebarMenu className="flex flex-col gap-2">
						{permissions?.organization.update && (
							<SidebarMenuItem>
								<UpdateServerButton />
							</SidebarMenuItem>
						)}
						<SidebarMenuItem>
							<UserNav />
						</SidebarMenuItem>
						{(whitelabeling?.footerText || kukernetVersion) && (
							// -mt-2 cancels the parent gap so the collapsed row takes no space.
							<div className="grid grid-rows-[1fr] overflow-hidden transition-[grid-template-rows,margin,opacity] duration-200 ease-linear group-data-[collapsible=icon]:-mt-2 group-data-[collapsible=icon]:grid-rows-[0fr] group-data-[collapsible=icon]:opacity-0">
								{/* On desktop the text keeps the expanded footer width, so long footers wrap the same way during the animation and do not reflow. */}
								<div className="flex min-h-0 w-full flex-col gap-2 px-3 text-center text-xs text-muted-foreground md:w-[calc(var(--sidebar-width)-2rem)]">
									{whitelabeling?.footerText && (
										<div>{whitelabeling.footerText}</div>
									)}
									{kukernetVersion && <div>Version {kukernetVersion}</div>}
								</div>
							</div>
						)}
					</SidebarMenu>
				</SidebarFooter>
				<SidebarRail />
			</Sidebar>
			<SidebarInset>
				{!includesProjects && (
					<header className="flex h-16 shrink-0 items-center gap-2 transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-12">
						<div className="flex items-center justify-between w-full px-4">
							<div className="flex items-center gap-2">
								<SidebarTrigger className="-ml-1" />
								<Separator orientation="vertical" className="mr-2 h-4" />
								<Breadcrumb>
									<BreadcrumbList>
										<BreadcrumbItem className="block">
											<BreadcrumbLink asChild>
												<Link
													to={activeItem?.url || "/"}
													search={activeItem?.search}
													className="flex items-center gap-1.5"
												>
													{activeNav?.parentTitle &&
													activeNav.parentTitle !== activeItem?.title
														? `${activeNav.parentTitle} / ${activeItem?.title}`
														: activeItem?.title}
												</Link>
											</BreadcrumbLink>
										</BreadcrumbItem>
									</BreadcrumbList>
								</Breadcrumb>
							</div>
							<div className="flex items-center gap-2">
								<HeaderActions />
								<TimeBadge />
							</div>
						</div>
					</header>
				)}

				<div className="flex flex-col w-full p-2 pt-0 sm:p-4 sm:pt-0">
					{children}
				</div>
			</SidebarInset>
		</SidebarProvider>
	);
}
