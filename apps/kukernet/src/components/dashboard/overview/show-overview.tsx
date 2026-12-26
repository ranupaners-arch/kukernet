import { ShowOverviewBackups } from "~/components/dashboard/overview/show-overview-backups";
import { ShowOverviewDeployments } from "~/components/dashboard/overview/show-overview-deployments";
import { ShowOverviewDomains } from "~/components/dashboard/overview/show-overview-domains";
import { ShowOverviewServices } from "~/components/dashboard/overview/show-overview-services";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs";
import { api } from "~/utils/api";

export const OVERVIEW_DEFAULT_TAB = "services";

// Isi Overview, dipakai route /dashboard/overview dan tab Overview
// di Home. Tab yang tidak diizinkan permission jatuh ke Services.
export function ShowOverview({
	tab,
	onTabChange,
}: {
	tab: string;
	onTabChange: (value: string) => void;
}) {
	const { data: permissions } = api.user.getPermissions.useQuery();
	const canSeeBackups =
		!!permissions?.backup.read && !!permissions?.volumeBackup.read;
	const canSeeDomains = !!permissions?.domain.read;
	const canSeeDeployments = !!permissions?.deployment.read;

	const activeTab =
		(tab === "backups" && !canSeeBackups) ||
		(tab === "domains" && !canSeeDomains) ||
		(tab === "deployments" && !canSeeDeployments)
			? OVERVIEW_DEFAULT_TAB
			: tab;

	return (
		<Tabs value={activeTab} onValueChange={onTabChange}>
			<TabsList className="max-w-full overflow-x-auto">
				<TabsTrigger value="services">Services</TabsTrigger>
				{canSeeBackups && <TabsTrigger value="backups">Backups</TabsTrigger>}
				{canSeeDomains && <TabsTrigger value="domains">Domains</TabsTrigger>}
				{canSeeDeployments && (
					<TabsTrigger value="deployments">Deployments</TabsTrigger>
				)}
			</TabsList>
			<TabsContent value="services">
				<ShowOverviewServices />
			</TabsContent>
			{canSeeBackups && (
				<TabsContent value="backups">
					<ShowOverviewBackups />
				</TabsContent>
			)}
			{canSeeDomains && (
				<TabsContent value="domains">
					<ShowOverviewDomains />
				</TabsContent>
			)}
			{canSeeDeployments && (
				<TabsContent value="deployments">
					<ShowOverviewDeployments />
				</TabsContent>
			)}
		</Tabs>
	);
}
