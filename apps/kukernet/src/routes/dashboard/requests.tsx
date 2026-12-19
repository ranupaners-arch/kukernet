import { createFileRoute } from "@tanstack/react-router";
import { ShowRequests } from "~/components/dashboard/requests/show-requests";

export const Route = createFileRoute("/dashboard/requests")({
	component: Requests,
});

function Requests() {
	return <ShowRequests />;
}
