import { createFileRoute } from "@tanstack/react-router";
import { ShowKukerHub } from "~/components/dashboard/kukerhub/show-kukerhub";

export const Route = createFileRoute("/dashboard/kukerhub")({
	component: ShowKukerHub,
});
