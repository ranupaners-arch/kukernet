// Formatter bersama admin KukerKey/KukerHub. Instance Intl dibuat sekali
// di module level, bukan per panggilan render.

const numFmt = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });
const dateTimeFmt = new Intl.DateTimeFormat("id-ID", {
	day: "numeric",
	month: "short",
	year: "numeric",
	hour: "2-digit",
	minute: "2-digit",
	timeZone: "Asia/Jakarta",
});
const dateFmt = new Intl.DateTimeFormat("id-ID", {
	day: "numeric",
	month: "short",
	year: "numeric",
	timeZone: "Asia/Jakarta",
});
const dateTimeShortFmt = new Intl.DateTimeFormat("id-ID", {
	day: "numeric",
	month: "short",
	hour: "2-digit",
	minute: "2-digit",
	timeZone: "Asia/Jakarta",
});
const relativeFmt = new Intl.RelativeTimeFormat("id-ID", { numeric: "always" });
const jakartaDayFmt = new Intl.DateTimeFormat("en-CA", {
	year: "numeric",
	month: "2-digit",
	day: "2-digit",
	timeZone: "Asia/Jakarta",
});

export const fmtNum = (value: number) => numFmt.format(value);

const compactFmt = new Intl.NumberFormat("id-ID", {
	notation: "compact",
	maximumFractionDigits: 1,
});
export const fmtCompact = (value: number) => compactFmt.format(value);

const dayFmt = new Intl.DateTimeFormat("id-ID", {
	day: "numeric",
	month: "short",
	timeZone: "Asia/Jakarta",
});
export const fmtDay = (value: string) => {
	const date = parse(value);
	return date ? dayFmt.format(date) : value;
};

// Nol hasil pembulatan tidak boleh tampil "Rp-0".
export const fmtIdr = (value: number) => {
	const rounded = Math.round(value);
	return `Rp${numFmt.format(rounded === 0 ? 0 : rounded)}`;
};

// Uang kecil tidak dibulatkan menyesatkan: -0,32 tampil "-Rp0,32",
// bukan "Rp0". Nilai < Rp100 yang tidak bulat tampil 2 desimal.
export const fmtIdrPrecise = (value: number) => {
	const abs = Math.abs(value);
	if (abs >= 0.00005 && abs < 1) {
		return `${value < 0 ? "-" : ""}Rp${abs.toLocaleString("id-ID", {
			minimumFractionDigits: 2,
			maximumFractionDigits: 4,
		})}`;
	}
	if (abs < 100 && !Number.isInteger(value)) {
		return `${value < 0 ? "-" : ""}Rp${abs.toLocaleString("id-ID", {
			minimumFractionDigits: 2,
			maximumFractionDigits: 2,
		})}`;
	}
	return value < 0 ? `-${fmtIdr(abs)}` : fmtIdr(value);
};

// Periode metering "2026-12" -> "Des 2026".
const periodFmt = new Intl.DateTimeFormat("id-ID", {
	month: "short",
	year: "numeric",
	timeZone: "Asia/Jakarta",
});
export const fmtPeriod = (value: string | null | undefined) => {
	if (!value) return "-";
	const match = /^(\d{4})-(\d{2})$/.exec(value);
	if (!match) return value;
	return periodFmt.format(
		new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 15)),
	);
};

// Metering tidak dibulatkan hilang: 0,4 GB tetap "0,4".
export const fmtGb = (value: number) =>
	value.toLocaleString("id-ID", { maximumFractionDigits: 2 });

const parse = (value: string | null | undefined) => {
	if (!value) return null;
	const date = new Date(value);
	return Number.isNaN(date.getTime()) ? null : date;
};

export const fmtDate = (value: string | null | undefined) => {
	if (!value) return "-";
	const date = parse(value);
	return date ? dateTimeFmt.format(date) : value;
};

export const fmtDateOnly = (value: string | null | undefined) => {
	if (!value) return "-";
	const date = parse(value);
	return date ? dateFmt.format(date) : value;
};

export const fmtDateTimeShort = (value: string | null | undefined) => {
	if (!value) return "-";
	const date = parse(value);
	return date ? dateTimeShortFmt.format(date) : value;
};

export const fmtAgo = (value: string) => {
	const date = parse(value);
	if (!date) return "";
	const diffMs = date.getTime() - Date.now();
	const minutes = Math.round(diffMs / 60_000);
	if (Math.abs(minutes) < 1) return "baru saja";
	if (Math.abs(minutes) < 60) return relativeFmt.format(minutes, "minute");
	const hours = Math.round(minutes / 60);
	if (Math.abs(hours) < 24) return relativeFmt.format(hours, "hour");
	return relativeFmt.format(Math.round(hours / 24), "day");
};

// Tanggal hari ini di Asia/Jakarta (YYYY-MM-DD). toISOString() memakai UTC,
// jadi pagi WIB (00:00-06:59) masih tanggal kemarin.
export const todayJakarta = (from = new Date()) => jakartaDayFmt.format(from);

export const plusMonthJakarta = () => {
	const [year = 1970, month = 1, day = 1] = todayJakarta()
		.split("-")
		.map(Number);
	const next = new Date(Date.UTC(year, month, day));
	return todayJakarta(next);
};
