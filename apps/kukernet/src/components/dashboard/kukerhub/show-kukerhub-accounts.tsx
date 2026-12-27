import { Fragment, useState } from "react";
import { toast } from "sonner";
import {
	KukerEmpty,
	KukerError,
	KukerPagination,
	KukerSearch,
	paginate,
} from "~/components/dashboard/kuker-shared-ui";
import { KukerCardSkeleton } from "~/components/dashboard/kuker-skeleton";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card";
import { Switch } from "~/components/ui/switch";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "~/components/ui/table";
import { fmtDate } from "~/lib/kuker-format";
import { api } from "~/utils/api";
import type { AskConfirm } from "./kukerhub-shared";

// Akun dashboard pelanggan KukerHub (hub.kukerjain.dev): metode login
// (password, Google, passkey, MFA), sesi aktif, notifikasi, riwayat
// perubahan pengaturan, dan toggle kebijakan global + per pelanggan.

const fmtDateTime = fmtDate;

const EVENT_LABEL: Record<string, string> = {
	"profile.updated": "Profil diubah",
	"password.changed": "Password diganti",
	"mfa.enabled": "MFA diaktifkan",
	"mfa.disabled": "MFA dimatikan",
	"mfa.reset_by_admin": "MFA direset admin",
	"session.revoked": "Sesi dicabut",
	"session.revoked_others": "Sesi perangkat lain dicabut",
	"session.revoked_all": "Semua sesi dicabut",
	"notifications.updated": "Notifikasi diubah",
	"google.linked": "Google terhubung",
	"passkey.registered": "Passkey didaftarkan",
	"passkey.removed": "Passkey dihapus",
	"passkey.login": "Masuk dengan passkey",
	"account.disabled": "Akun dinonaktifkan",
	"account.enabled": "Akun diaktifkan",
	"account.deleted": "Akun dihapus pelanggan",
	"policy.updated": "Kebijakan akun diubah admin",
};

type PolicyKey =
	| "google_login"
	| "passkey_login"
	| "mfa_required"
	| "registration"
	| "notifications";

const POLICY_ROWS: Array<{ key: PolicyKey; label: string; hint: string }> = [
	{
		key: "google_login",
		label: "Login Google",
		hint: "Tombol Google di halaman masuk",
	},
	{
		key: "passkey_login",
		label: "Login passkey",
		hint: "Masuk dan daftar passkey",
	},
	{
		key: "mfa_required",
		label: "MFA wajib",
		hint: "Pelanggan wajib authenticator",
	},
	{ key: "registration", label: "Pendaftaran", hint: "Akun baru boleh daftar" },
	{
		key: "notifications",
		label: "Notifikasi",
		hint: "Pengaturan notifikasi pelanggan",
	},
];

function ToggleRow({
	label,
	hint,
	checked,
	disabled,
	onChange,
}: {
	label: string;
	hint?: string;
	checked: boolean;
	disabled?: boolean;
	onChange: (v: boolean) => void;
}) {
	return (
		<div className="flex items-center justify-between gap-3 py-2">
			<div className="min-w-0">
				<p className="text-sm font-medium">{label}</p>
				{hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
			</div>
			<Switch
				aria-label={label}
				checked={checked}
				disabled={disabled}
				onCheckedChange={onChange}
			/>
		</div>
	);
}

function MethodBadge({ on, label }: { on: boolean; label: string }) {
	return (
		<Badge
			variant={on ? "green" : "blank"}
			className="h-auto min-h-5 shrink-0 px-2 py-0.5 whitespace-nowrap"
		>
			{label}
			{on ? " aktif" : " tidak aktif"}
		</Badge>
	);
}

export function ShowKukerHubAccounts({
	askConfirm,
}: {
	askConfirm: AskConfirm;
}) {
	const utils = api.useUtils();
	const accounts = api.kukerhub.accounts.useQuery(undefined, {
		staleTime: 30_000,
	});
	const [openId, setOpenId] = useState<string | null>(null);
	const [query, setQuery] = useState("");
	const [page, setPage] = useState(1);
	const detail = api.kukerhub.accountDetail.useQuery(
		{ id: openId ?? "" },
		{ enabled: !!openId, staleTime: 30_000 },
	);
	const invalidate = () => {
		utils.kukerhub.accounts.invalidate();
		if (openId) utils.kukerhub.accountDetail.invalidate({ id: openId });
	};
	const opts = (success: string) => ({
		onSuccess: () => {
			invalidate();
			toast.success(success);
		},
		onError: (e: { message: string }) => toast.error(e.message),
	});
	const policyUpdate = api.kukerhub.policyUpdate.useMutation({
		...opts("Kebijakan login diperbarui."),
		onMutate: async (input) => {
			await utils.kukerhub.accounts.cancel();
			const previous = utils.kukerhub.accounts.getData();
			utils.kukerhub.accounts.setData(undefined, (old) =>
				old ? { ...old, policy: { ...old.policy, ...input } } : old,
			);
			return { previous };
		},
		onError: (e, _input, context) => {
			if (context?.previous)
				utils.kukerhub.accounts.setData(undefined, context.previous);
			toast.error(e.message);
		},
	});
	const accountPolicy = api.kukerhub.accountPolicyUpdate.useMutation(
		opts("Kebijakan akun diperbarui."),
	);
	const sessionRevoke = api.kukerhub.accountSessionRevoke.useMutation(
		opts("Sesi dicabut."),
	);
	const sessionsRevokeAll = api.kukerhub.accountSessionsRevokeAll.useMutation(
		opts("Semua sesi dicabut."),
	);
	const accountStatus = api.kukerhub.accountStatus.useMutation({
		...opts("Status akun diperbarui."),
		onMutate: async (input) => {
			await utils.kukerhub.accounts.cancel();
			const previous = utils.kukerhub.accounts.getData();
			utils.kukerhub.accounts.setData(undefined, (old) =>
				old
					? {
							...old,
							items: old.items.map((a) =>
								a.id === input.id ? { ...a, disabled: input.disabled } : a,
							),
						}
					: old,
			);
			return { previous };
		},
		onError: (e, _input, context) => {
			if (context?.previous)
				utils.kukerhub.accounts.setData(undefined, context.previous);
			toast.error(e.message);
		},
	});
	const mfaReset = api.kukerhub.accountMfaReset.useMutation(
		opts("MFA direset, pelanggan masuk lagi tanpa authenticator."),
	);
	const passkeyRemove = api.kukerhub.accountPasskeyRemove.useMutation(
		opts("Passkey dihapus."),
	);

	if (accounts.isLoading) return <KukerCardSkeleton label="akun pelanggan" />;
	if (accounts.error || !accounts.data)
		return (
			<KukerError
				message={accounts.error?.message ?? "Akun pelanggan belum bisa dimuat."}
				onRetry={() => accounts.refetch()}
			/>
		);
	const data = accounts.data;
	const busy =
		policyUpdate.isPending ||
		accountPolicy.isPending ||
		accountStatus.isPending;
	const filteredAccounts = data.items.filter((a) => {
		const q = query.trim().toLowerCase();
		return !q || `${a.name} ${a.email}`.toLowerCase().includes(q);
	});
	const accountPage = paginate(filteredAccounts, page, 20);

	return (
		<div className="grid gap-4 lg:grid-cols-[320px_1fr]">
			<Card>
				<CardHeader>
					<CardTitle>Metode login</CardTitle>
					<p className="text-xs text-muted-foreground">
						{data.google_configured ? "" : " Google: belum tersambung."}
					</p>
				</CardHeader>
				<CardContent>
					{POLICY_ROWS.map((row) => (
						<ToggleRow
							key={row.key}
							label={row.label}
							hint={
								row.key === "google_login" && !data.google_configured
									? "Belum tersambung: OAuth client Google belum diisi di server, tombol Google tidak tampil ke pelanggan"
									: row.hint
							}
							checked={data.policy[row.key]}
							disabled={busy}
							onChange={(v) =>
								askConfirm({
									title: `${v ? "Aktifkan" : "Matikan"} ${row.label} untuk semua pelanggan?`,
									description: row.hint,
									actionLabel: v ? "Aktifkan" : "Matikan",
									destructive: !v,
									onConfirm: () => policyUpdate.mutateAsync({ [row.key]: v }),
								})
							}
						/>
					))}
				</CardContent>
			</Card>

			<Card>
				<CardHeader>
					<CardTitle>Pelanggan ({data.items.length})</CardTitle>
					<p className="text-sm text-muted-foreground">
						Satu daftar akun pelanggan. Detail berisi kebijakan, passkey, sesi,
						MFA, dan riwayat.
					</p>
					<KukerSearch
						value={query}
						onChange={(v) => {
							setQuery(v);
							setPage(1);
						}}
						placeholder="Cari nama atau email pelanggan"
						label="Cari pelanggan"
						className="mt-2"
					/>
				</CardHeader>
				<CardContent>
					{filteredAccounts.length === 0 ? (
						<KukerEmpty
							text={
								query
									? "Tidak ada pelanggan cocok dengan pencarian."
									: "Belum ada akun pelanggan."
							}
						/>
					) : (
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Pelanggan</TableHead>
									<TableHead className="hidden lg:table-cell">
										Metode login
									</TableHead>
									<TableHead className="hidden text-right sm:table-cell">
										Layanan
									</TableHead>
									<TableHead className="hidden text-right sm:table-cell">
										Sesi aktif
									</TableHead>
									<TableHead>Aksi</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{accountPage.rows.map((a) => (
									<Fragment key={a.id}>
										<TableRow>
											<TableCell className="max-w-64 whitespace-normal">
												<span className="block truncate font-medium">
													{a.name || a.email}
													{a.disabled ? (
														<Badge variant="destructive" className="ml-2">
															Nonaktif
														</Badge>
													) : null}
												</span>
												<span
													className="block truncate text-xs text-muted-foreground"
													title={a.email}
												>
													{a.email}
												</span>
												{a.last_event ? (
													<span className="block truncate text-xs text-muted-foreground">
														{EVENT_LABEL[a.last_event.action] ??
															a.last_event.action}{" "}
														{fmtDateTime(a.last_event.created_at)}
													</span>
												) : null}
											</TableCell>
											<TableCell className="hidden whitespace-normal lg:table-cell">
												<div className="flex flex-wrap gap-1.5">
													<MethodBadge on={a.has_password} label="Password" />
													<MethodBadge on={a.google_linked} label="Google" />
													<MethodBadge
														on={a.passkeys.length > 0}
														label={`Passkey ${a.passkeys.length}`}
													/>
													<MethodBadge on={a.mfa_enabled} label="MFA" />
													<MethodBadge
														on={a.notifications.low_balance_alert}
														label="Notifikasi saldo"
													/>
												</div>
											</TableCell>
											<TableCell className="hidden text-right tabular-nums sm:table-cell">
												{a.services}
											</TableCell>
											<TableCell className="hidden text-right tabular-nums sm:table-cell">
												{a.sessions_active}
											</TableCell>
											<TableCell>
												<Button
													size="sm"
													variant="outline"
													aria-expanded={openId === a.id}
													onClick={() =>
														setOpenId(openId === a.id ? null : a.id)
													}
												>
													{openId === a.id ? "Tutup" : "Detail"}
												</Button>
											</TableCell>
										</TableRow>
										{openId === a.id ? (
											<TableRow>
												<TableCell
													colSpan={5}
													className="whitespace-normal bg-muted/30"
												>
													{detail.isLoading || !detail.data ? (
														<div className="mt-3">
															<KukerCardSkeleton label="detail akun" />
														</div>
													) : (
														<div className="mt-3 flex flex-col gap-4 rounded-md border p-3">
															<div>
																<p className="text-xs uppercase tracking-wider text-muted-foreground">
																	Kebijakan akun ini
																</p>
																{POLICY_ROWS.filter(
																	(r) => r.key !== "registration",
																).map((row) => {
																	const override = a.policy_overrides[row.key];
																	return (
																		<div
																			key={row.key}
																			className="flex items-center justify-between gap-3"
																		>
																			<div className="min-w-0 flex-1">
																				<ToggleRow
																					label={row.label}
																					hint={
																						override === undefined
																							? "Ikut global"
																							: "Diatur khusus akun ini"
																					}
																					checked={a.policy[row.key]}
																					disabled={busy}
																					onChange={(v) =>
																						askConfirm({
																							title: `${v ? "Aktifkan" : "Matikan"} ${row.label} untuk ${a.email}?`,
																							description:
																								"Kebijakan khusus akun ini, mengalahkan pengaturan global.",
																							actionLabel: v
																								? "Aktifkan"
																								: "Matikan",
																							destructive: !v,
																							onConfirm: () =>
																								accountPolicy.mutateAsync({
																									id: a.id,
																									overrides: { [row.key]: v },
																								}),
																						})
																					}
																				/>
																			</div>
																			{override !== undefined ? (
																				<Button
																					size="sm"
																					variant="ghost"
																					onClick={() =>
																						askConfirm({
																							title: `Kembalikan ${row.label} ${a.email} ke pengaturan global?`,
																							description:
																								"Pengaturan khusus akun ini dihapus.",
																							actionLabel: "Ikut global",
																							onConfirm: () =>
																								accountPolicy.mutateAsync({
																									id: a.id,
																									overrides: {
																										[row.key]: null,
																									},
																								}),
																						})
																					}
																				>
																					Ikut global
																				</Button>
																			) : null}
																		</div>
																	);
																})}
															</div>

															<div>
																<p className="text-xs uppercase tracking-wider text-muted-foreground">
																	Passkey terdaftar
																</p>
																{a.passkeys.length === 0 ? (
																	<p className="py-1 text-sm text-muted-foreground">
																		Belum ada passkey.
																	</p>
																) : (
																	a.passkeys.map((p) => (
																		<div
																			key={p.id}
																			className="flex flex-wrap items-center justify-between gap-2 py-1.5 text-sm"
																		>
																			<span className="min-w-0 truncate">
																				{p.name}
																				<span className="text-muted-foreground">
																					{" "}
																					· daftar {fmtDateTime(p.created_at)}
																					{p.last_used_at
																						? ` · terakhir ${fmtDateTime(p.last_used_at)}`
																						: ""}
																					{p.backed_up ? " · tersinkron" : ""}
																				</span>
																			</span>
																			<Button
																				size="sm"
																				variant="outline"
																				disabled={passkeyRemove.isPending}
																				onClick={() =>
																					askConfirm({
																						title: `Hapus passkey ${p.name} milik ${a.email}?`,
																						description:
																							"Passkey ini tidak bisa dipakai masuk lagi. Pelanggan bisa mendaftarkan passkey baru.",
																						actionLabel: "Hapus passkey",
																						destructive: true,
																						onConfirm: () =>
																							passkeyRemove.mutateAsync({
																								id: a.id,
																								passkeyId: p.id,
																							}),
																					})
																				}
																			>
																				Hapus
																			</Button>
																		</div>
																	))
																)}
															</div>

															<div>
																<div className="flex items-center justify-between gap-2">
																	<p className="text-xs uppercase tracking-wider text-muted-foreground">
																		Sesi aktif ({detail.data.sessions.length})
																	</p>
																	{detail.data.sessions.length > 0 ? (
																		<Button
																			size="sm"
																			variant="outline"
																			disabled={sessionsRevokeAll.isPending}
																			onClick={() =>
																				askConfirm({
																					title: `Cabut semua sesi ${a.email}?`,
																					description:
																						"Pelanggan keluar dari semua perangkat dan harus masuk lagi.",
																					actionLabel: "Cabut semua sesi",
																					destructive: true,
																					onConfirm: () =>
																						sessionsRevokeAll.mutateAsync({
																							id: a.id,
																						}),
																				})
																			}
																		>
																			Cabut semua
																		</Button>
																	) : null}
																</div>
																{detail.data.sessions.map((s) => (
																	<div
																		key={s.id}
																		className="flex flex-wrap items-center justify-between gap-2 py-1.5 text-sm"
																	>
																		<span>
																			Masuk {fmtDateTime(s.created_at)}
																			<span className="text-muted-foreground">
																				{" "}
																				· berakhir {fmtDateTime(s.expires_at)}
																			</span>
																		</span>
																		<Button
																			size="sm"
																			variant="outline"
																			disabled={sessionRevoke.isPending}
																			onClick={() =>
																				askConfirm({
																					title: `Cabut sesi ${a.email}?`,
																					description:
																						"Perangkat itu keluar dan harus masuk lagi.",
																					actionLabel: "Cabut sesi",
																					destructive: true,
																					onConfirm: () =>
																						sessionRevoke.mutateAsync({
																							id: a.id,
																							sessionId: s.id,
																						}),
																				})
																			}
																		>
																			Cabut
																		</Button>
																	</div>
																))}
															</div>

															<div className="flex flex-wrap gap-2">
																{a.mfa_enabled ? (
																	<Button
																		size="sm"
																		variant="outline"
																		disabled={mfaReset.isPending}
																		onClick={() =>
																			askConfirm({
																				title: `Reset MFA ${a.email}?`,
																				description:
																					"Authenticator pelanggan dimatikan. Pelanggan masuk lagi tanpa MFA dan bisa mengaktifkannya ulang.",
																				actionLabel: "Reset MFA",
																				destructive: true,
																				onConfirm: () =>
																					mfaReset.mutateAsync({ id: a.id }),
																			})
																		}
																	>
																		Reset MFA
																	</Button>
																) : null}
																<Button
																	size="sm"
																	variant={
																		a.disabled ? "outline" : "destructive"
																	}
																	disabled={accountStatus.isPending}
																	onClick={() =>
																		askConfirm({
																			title: a.disabled
																				? `Aktifkan akun ${a.email}?`
																				: `Nonaktifkan akun ${a.email}?`,
																			description: a.disabled
																				? "Pelanggan bisa masuk lagi."
																				: "Pelanggan tidak bisa masuk dan sesi aktif dicabut. Layanan dan tagihan tetap tercatat.",
																			actionLabel: a.disabled
																				? "Aktifkan akun"
																				: "Nonaktifkan akun",
																			destructive: !a.disabled,
																			onConfirm: () =>
																				accountStatus.mutateAsync({
																					id: a.id,
																					disabled: !a.disabled,
																				}),
																		})
																	}
																>
																	{a.disabled
																		? "Aktifkan akun"
																		: "Nonaktifkan akun"}
																</Button>
															</div>

															<div>
																<p className="text-xs uppercase tracking-wider text-muted-foreground">
																	Riwayat pengaturan
																</p>
																{detail.data.events.length === 0 ? (
																	<p className="py-1 text-sm text-muted-foreground">
																		Belum ada perubahan tercatat.
																	</p>
																) : (
																	detail.data.events.slice(0, 20).map((e) => (
																		<p
																			key={e.id}
																			className="py-1 text-sm text-muted-foreground"
																		>
																			<span className="text-foreground">
																				{EVENT_LABEL[e.action] ?? e.action}
																			</span>{" "}
																			· {fmtDateTime(e.created_at)}
																			{e.actor !== "customer"
																				? ` · oleh ${e.actor}`
																				: ""}
																		</p>
																	))
																)}
															</div>
														</div>
													)}
												</TableCell>
											</TableRow>
										) : null}
									</Fragment>
								))}
							</TableBody>
						</Table>
					)}
					<KukerPagination
						page={accountPage.page}
						total={filteredAccounts.length}
						pageSize={20}
						onPage={setPage}
					/>
					{data.deleted.length > 0 ? (
						<div className="mt-3 border-t pt-3">
							<p className="text-xs uppercase tracking-wider text-muted-foreground">
								Akun dihapus pelanggan
							</p>
							{data.deleted.map((d) => (
								<p
									key={d.user_id}
									className="py-1 text-sm text-muted-foreground"
								>
									{d.name || d.email} · {d.email} · {fmtDateTime(d.deleted_at)}
								</p>
							))}
						</div>
					) : null}
				</CardContent>
			</Card>
		</div>
	);
}
