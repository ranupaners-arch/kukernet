import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
	return twMerge(clsx(inputs));
}

export async function generateSHA256Hash(text: string) {
	const encoder = new TextEncoder();
	const data = encoder.encode(text);
	const hashBuffer = await crypto.subtle.digest("SHA-256", data);
	const hashArray = Array.from(new Uint8Array(hashBuffer));
	return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}

const timestampFmt = new Intl.DateTimeFormat("id-ID", {
	day: "numeric",
	month: "short",
	year: "numeric",
	hour: "2-digit",
	minute: "2-digit",
	timeZone: "Asia/Jakarta",
});
const tickDayFmt = new Intl.DateTimeFormat("id-ID", {
	month: "short",
	day: "numeric",
	timeZone: "Asia/Jakarta",
});
const tickTimeFmt = new Intl.DateTimeFormat("id-ID", {
	hour: "2-digit",
	minute: "2-digit",
	timeZone: "Asia/Jakarta",
});

export function formatTimestamp(timestamp: string | number | undefined) {
	const date =
		typeof timestamp === "number"
			? new Date(timestamp)
			: typeof timestamp === "string" && timestamp.includes("T")
				? new Date(timestamp)
				: null;
	if (!date || Number.isNaN(date.getTime())) return "Tanggal tidak valid";
	return timestampFmt.format(date);
}

export function formatChartTick(value: number, domain: [number, number]) {
	const date = new Date(value);
	if (domain[1] - domain[0] > 24 * 60 * 60 * 1000) {
		return tickDayFmt.format(date);
	}
	return tickTimeFmt.format(date);
}

export function getFallbackAvatarInitials(
	fullName: string | undefined,
): string {
	if (typeof fullName === "undefined" || fullName === "") return "CN";
	const [name = "", surname = ""] = fullName.split(" ");
	if (surname === "") {
		return name.substring(0, 2).toUpperCase();
	}
	return (name.charAt(0) + surname.charAt(0)).toUpperCase();
}

/** "1 service", "2 services". */
export function pluralize(count: number, noun: string) {
	return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

/** True when any of the values contains the search text (case-insensitive); an empty search matches everything. */
export function matchesSearch(
	search: string,
	...values: (string | null | undefined)[]
) {
	const term = search.trim().toLowerCase();
	return (
		term === "" || values.some((value) => value?.toLowerCase().includes(term))
	);
}
