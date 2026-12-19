import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@kukernet/server/db", () => ({
	db: { query: { applications: { findFirst: vi.fn() } } },
}));

vi.mock("@kukernet/server/services/deployment", async (importOriginal) => ({
	...(await importOriginal<
		typeof import("@kukernet/server/services/deployment")
	>()),
	createDeploymentPreview: vi.fn(),
	updateDeploymentStatus: vi.fn(),
	writeDeploymentErrorLog: vi.fn(),
}));

vi.mock(
	"@kukernet/server/services/preview-deployment",
	async (importOriginal) => ({
		...(await importOriginal<
			typeof import("@kukernet/server/services/preview-deployment")
		>()),
		findPreviewDeploymentById: vi.fn(),
		updatePreviewDeployment: vi.fn(),
	}),
);

vi.mock("@kukernet/server/services/github", async (importOriginal) => ({
	...(await importOriginal<
		typeof import("@kukernet/server/services/github")
	>()),
	issueCommentExists: vi.fn(),
	updateIssueComment: vi.fn(),
}));

vi.mock("@kukernet/server/utils/providers/github", async (importOriginal) => ({
	...(await importOriginal<
		typeof import("@kukernet/server/utils/providers/github")
	>()),
	cloneGithubRepository: vi.fn(async () => "git clone;"),
}));

vi.mock("@kukernet/server/utils/builders", async (importOriginal) => ({
	...(await importOriginal<typeof import("@kukernet/server/utils/builders")>()),
	getBuildCommand: vi.fn(async () => "docker build ."),
}));

vi.mock("@kukernet/server/utils/builders/preview", () => ({
	mechanizePreviewDockerContainer: vi.fn(async () => true),
}));

vi.mock("@kukernet/server/utils/process/execAsync", async (importOriginal) => ({
	...(await importOriginal<
		typeof import("@kukernet/server/utils/process/execAsync")
	>()),
	execAsync: vi.fn(),
	execAsyncRemote: vi.fn(),
}));

import { db } from "@kukernet/server/db";
import {
	deployPreviewApplication,
	rebuildPreviewApplication,
} from "@kukernet/server/services/application";
import {
	createDeploymentPreview,
	updateDeploymentStatus,
} from "@kukernet/server/services/deployment";
import {
	issueCommentExists,
	updateIssueComment,
} from "@kukernet/server/services/github";
import {
	findPreviewDeploymentById,
	updatePreviewDeployment,
} from "@kukernet/server/services/preview-deployment";
import { execAsync } from "@kukernet/server/utils/process/execAsync";

const githubDown = new Error("connect ETIMEDOUT api.github.com");

const previewStatuses = () =>
	vi
		.mocked(updatePreviewDeployment)
		.mock.calls.map(([, data]) => data.previewStatus)
		.filter(Boolean);

const input = {
	applicationId: "app-1",
	titleLog: "Preview Deployment",
	descriptionLog: "",
	previewDeploymentId: "preview-1",
};

describe.each([
	["deployPreviewApplication", deployPreviewApplication],
	["rebuildPreviewApplication", rebuildPreviewApplication],
])("%s when the pull request comment cannot be updated", (_name, run) => {
	beforeEach(() => {
		vi.clearAllMocks();
		vi.spyOn(console, "error").mockImplementation(() => undefined);
		vi.mocked(db.query.applications.findFirst).mockResolvedValue({
			applicationId: "app-1",
			name: "web",
			appName: "web-abc",
			sourceType: "github",
			owner: "acme",
			repository: "web",
			githubId: "gh-1",
			serverId: null,
			buildServerId: null,
			previewEnv: "",
			previewBuildArgs: "",
			previewBuildSecrets: "",
		} as never);
		vi.mocked(createDeploymentPreview).mockResolvedValue({
			deploymentId: "dep-1",
			logPath: "/tmp/preview.log",
		} as never);
		vi.mocked(findPreviewDeploymentById).mockResolvedValue({
			previewDeploymentId: "preview-1",
			appName: "preview-web-abc",
			branch: "feature",
			pullRequestNumber: "7",
			pullRequestCommentId: "99",
			domain: { host: "pr-7.example.com", https: false, path: "/" },
		} as never);
		vi.mocked(issueCommentExists).mockResolvedValue(true);
		vi.mocked(execAsync).mockResolvedValue({ stdout: "", stderr: "" });
	});

	it("keeps a deployed build as done", async () => {
		vi.mocked(updateIssueComment)
			.mockResolvedValueOnce(undefined)
			.mockRejectedValue(githubDown);

		await expect(run(input)).resolves.toBe(true);

		expect(updateDeploymentStatus).toHaveBeenCalledWith("dep-1", "done");
		expect(updateDeploymentStatus).not.toHaveBeenCalledWith("dep-1", "error");
		expect(previewStatuses()).toEqual(["done"]);
	});

	it("marks a failed build as error", async () => {
		vi.mocked(execAsync).mockRejectedValue(new Error("docker build failed"));
		vi.mocked(updateIssueComment)
			.mockResolvedValueOnce(undefined)
			.mockRejectedValue(githubDown);

		await expect(run(input)).rejects.toThrow("docker build failed");

		expect(updateDeploymentStatus).toHaveBeenCalledWith("dep-1", "error");
		expect(previewStatuses()).toEqual(["error"]);
	});
});
