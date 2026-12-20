import { createFileRoute } from "@tanstack/react-router";
import { ShowKukerKey } from "~/components/dashboard/kukerkey/show-kukerkey";

export const Route = createFileRoute("/dashboard/kukerkey")({
	component: ShowKukerKey,
});
