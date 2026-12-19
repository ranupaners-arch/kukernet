export interface KukernetResourceMetadata {
	organizationId: string;
	projectId: string;
	projectName: string;
	environmentId: string;
	environmentName: string;
	applicationId: string;
	applicationName: string;
	serviceName?: string;
}

const KUKERNET_LABEL_PREFIX = "kukernet";

export const buildKukernetLabels = (
	metadata: KukernetResourceMetadata,
): Record<string, string> => ({
	[`${KUKERNET_LABEL_PREFIX}.organization.id`]: metadata.organizationId,
	[`${KUKERNET_LABEL_PREFIX}.project.id`]: metadata.projectId,
	[`${KUKERNET_LABEL_PREFIX}.project`]: metadata.projectName,
	[`${KUKERNET_LABEL_PREFIX}.environment.id`]: metadata.environmentId,
	[`${KUKERNET_LABEL_PREFIX}.environment`]: metadata.environmentName,
	[`${KUKERNET_LABEL_PREFIX}.application.id`]: metadata.applicationId,
	[`${KUKERNET_LABEL_PREFIX}.application`]: metadata.applicationName,
	...(metadata.serviceName
		? { [`${KUKERNET_LABEL_PREFIX}.service`]: metadata.serviceName }
		: {}),
});
