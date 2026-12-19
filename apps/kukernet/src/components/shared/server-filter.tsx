import { useNavigate, useSearch } from "@tanstack/react-router";
import { Loader2, ServerIcon } from "lucide-react";
import { Fragment, type ReactNode } from "react";
import { Badge } from "~/components/ui/badge";
import { Card } from "~/components/ui/card";
import { Label } from "~/components/ui/label";
import {
	Select,
	SelectContent,
	SelectGroup,
	SelectItem,
	SelectLabel,
	SelectTrigger,
	SelectValue,
} from "~/components/ui/select";
import { api } from "~/utils/api";

const KUKERNET_SERVER = "kukernet-server";

interface Props {
	children: (serverId?: string) => ReactNode;
}

export const ServerFilter = ({ children }: Props) => {
	const navigate = useNavigate();
	const search = useSearch({ strict: false });
	const { data: servers, isLoading: isLoadingServers } =
		api.server.withSSHKey.useQuery();

	const queryServerId =
		typeof search.serverId === "string" ? search.serverId : undefined;

	const selectedServer = servers?.find(
		(server) => server.serverId === queryServerId,
	);
	const serverId = selectedServer?.serverId;

	const setServerId = (value: string) => {
		navigate({
			to: ".",
			search: (prev) => ({
				...prev,
				serverId: value === KUKERNET_SERVER ? undefined : value,
			}),
			replace: true,
		});
	};

	if (isLoadingServers) {
		return (
			<Card className="bg-sidebar p-2.5 rounded-xl w-full">
				<div className="rounded-xl bg-background shadow-md flex flex-col gap-2 items-center justify-center min-h-[60vh]">
					<span className="text-muted-foreground text-lg font-medium">
						Loading...
					</span>
					<Loader2 className="animate-spin size-8 text-muted-foreground" />
				</div>
			</Card>
		);
	}

	return (
		<div className="flex flex-col gap-4 w-full">
			{!!servers?.length && (
				<div className="flex w-full items-center justify-end gap-3">
					<Label
						htmlFor="server-filter"
						className="text-sm text-muted-foreground whitespace-nowrap"
					>
						Viewing server
					</Label>
					<Select
						value={serverId ?? KUKERNET_SERVER}
						onValueChange={setServerId}
					>
						<SelectTrigger id="server-filter" className="w-fit min-w-[220px]">
							<div className="flex items-center gap-2">
								<ServerIcon className="size-4 text-muted-foreground" />
								<SelectValue placeholder="Select a server" />
							</div>
						</SelectTrigger>
						<SelectContent>
							<SelectGroup>
								<SelectLabel>Servers</SelectLabel>
								<SelectItem value={KUKERNET_SERVER}>
									<div className="flex items-center gap-2">
										<span>KukerNet Server</span>
										<Badge
											variant="secondary"
											className="text-[10px] px-1.5 py-0"
										>
											Local
										</Badge>
									</div>
								</SelectItem>
								{servers.map((server) => (
									<SelectItem key={server.serverId} value={server.serverId}>
										<div className="flex items-center gap-2">
											<span>{server.name}</span>
											<span className="text-xs text-muted-foreground">
												{server.ipAddress}
											</span>
										</div>
									</SelectItem>
								))}
							</SelectGroup>
						</SelectContent>
					</Select>
				</div>
			)}
			<Fragment key={serverId ?? KUKERNET_SERVER}>
				{children(serverId)}
			</Fragment>
		</div>
	);
};
