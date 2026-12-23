import { db } from "@kukernet/server/db";
import { mobilePushTokens } from "@kukernet/server/db/schema";
import { eq, inArray } from "drizzle-orm";

export interface ExpoPushMessage {
	title: string;
	body: string;
	data?: Record<string, string>;
}

// Kirim push ke semua perangkat mobile terdaftar di organisasi lewat
// Expo Push Service. Token tidak pernah dikembalikan ke client.
export const sendExpoPushToOrganization = async (
	organizationId: string,
	message: ExpoPushMessage,
): Promise<{ sent: number; removed: number }> => {
	const rows = await db
		.select({ token: mobilePushTokens.token })
		.from(mobilePushTokens)
		.where(eq(mobilePushTokens.organizationId, organizationId));
	if (rows.length === 0) return { sent: 0, removed: 0 };

	const apiUrl =
		process.env.EXPO_PUSH_API_URL || "https://exp.host/--/api/v2/push/send";
	const accessToken = process.env.EXPO_PUSH_ACCESS_TOKEN;
	const response = await fetch(apiUrl, {
		method: "POST",
		headers: {
			"Content-Type": "application/json",
			Accept: "application/json",
			...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
		},
		body: JSON.stringify(
			rows.map((row) => ({
				to: row.token,
				title: message.title,
				body: message.body,
				data: message.data ?? {},
				sound: "default",
				channelId: "default",
			})),
		),
		signal: AbortSignal.timeout(10000),
	});
	if (!response.ok) {
		throw new Error(`Expo Push Service menjawab HTTP ${response.status}`);
	}
	const payload = (await response.json().catch(() => ({}))) as {
		data?: Array<{ status?: string; details?: { error?: string } }>;
	};
	const tickets = Array.isArray(payload.data) ? payload.data : [];
	const deadTokens = rows
		.filter(
			(_, index) =>
				tickets[index]?.status === "error" &&
				tickets[index]?.details?.error === "DeviceNotRegistered",
		)
		.map((row) => row.token);
	if (deadTokens.length > 0) {
		await db
			.delete(mobilePushTokens)
			.where(inArray(mobilePushTokens.token, deadTokens));
	}
	return {
		sent: tickets.filter((ticket) => ticket.status === "ok").length,
		removed: deadTokens.length,
	};
};

// Push tidak boleh menjatuhkan alur utama (deployment, webhook pembayaran).
export const sendExpoPushSafe = async (
	organizationId: string,
	message: ExpoPushMessage,
): Promise<void> => {
	try {
		await sendExpoPushToOrganization(organizationId, message);
	} catch (error) {
		console.error("[expo-push] gagal mengirim push", error);
	}
};
