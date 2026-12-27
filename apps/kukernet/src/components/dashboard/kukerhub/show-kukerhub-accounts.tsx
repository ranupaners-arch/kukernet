import { useState } from "react";
import { toast } from "sonner";
import { KukerCardSkeleton } from "~/components/dashboard/kuker-skeleton";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card";
import { Switch } from "~/components/ui/switch";
import { fmtDateTimeShort } from "~/lib/kuker-format";
import { api } from "~/utils/api";

// Akun dashboard pelanggan KukerHub (hub.kukerjain.dev): metode login
// (password, Google, passkey, MFA), sesi aktif, notifikasi, riwayat
// perubahan pengaturan, dan toggle kebijakan global + per pelanggan.

const fmtDateTime = fmtDateTimeShort;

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
				{hint ? (
					<p className="truncate text-xs text-muted-foreground">{hint}</p>
				) : null}
			</div>
			<Switch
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
			variant={on ? "default" : "outline"}
			className="shrink-0 whitespace-nowrap"
		>
			{label}
			{on ? "" : " mati"}
		</Badge>
	);
}

export function ShowKukerHubAccounts() {
	const utils = api.useUtils();
	const accounts = api.kukerhub.accounts.useQuery(undefined, {
		staleTime: 30_000,
	});
	const [openId, setOpenId] = useState<string | null>(null);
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
			<Card>
				<CardContent className="p-4 text-sm text-destructive">
					Akun pelanggan belum bisa dimuat. {accounts.error?.message ?? ""}
				</CardContent>
			</Card>
		);
	const data = accounts.data;
	const busy =
		policyUpdate.isPending ||
		accountPolicy.isPending ||
		accountStatus.isPending;

	return (
		<div className="grid gap-4 lg:grid-cols-[320px_1fr]">
			<Card>
				<CardHeader>
					<CardTitle>Metode login dan fitur</CardTitle>
					<p className="text-xs text-muted-foreground">
						Berlaku langsung ke hub.kukerjain.dev.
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
									? "Menunggu OAuth client Google"
									: row.hint
							}
							checked={data.policy[row.key]}
							disabled={busy}
							onChange={(v) => policyUpdate.mutate({ [row.key]: v })}
						/>
					))}
				</CardContent>
			</Card>

			<Card>
				<CardHeader>
					<CardTitle>Akun dashboard pelanggan ({data.items.length})</CardTitle>
				</CardHeader>
				<CardContent>
					{data.items.length === 0 ? (
						<p className="py-6 text-center text-sm text-muted-foreground">
							Belum ada akun pelanggan.
						</p>
					) : (
						data.items.map((a) => (
							<div key={a.id} className="border-b py-3 last:border-0">
								<div className="flex flex-wrap items-center justify-between gap-2">
									<div className="min-w-0">
										<p className="truncate text-sm font-medium">
											{a.name || a.email}
											{a.disabled ? (
												<Badge variant="destructive" className="ml-2">
													Nonaktif
												</Badge>
											) : null}
										</p>
										<p className="truncate text-xs text-muted-foreground">
											{a.email} · {a.services} layanan · {a.sessions_active}{" "}
											sesi aktif
											{a.last_event
												? ` · ${EVENT_LABEL[a.last_event.action] ?? a.last_event.action} ${fmtDateTime(a.last_event.created_at)}`
												: ""}
										</p>
									</div>
									<Button
										size="sm"
										variant="outline"
										onClick={() => setOpenId(openId === a.id ? null : a.id)}
									>
										{openId === a.id ? "Tutup" : "Detail"}
									</Button>
								</div>
								<div className="mt-2 flex flex-wrap gap-1.5">
									<MethodBadge on={a.has_password} label="Password" />
									<MethodBadge on={a.google_linked} label="Google" />
									<MethodBadge
										on={a.passkeys.length > 0}
										label={`Passkey ${a.passkeys.length}`}
									/>
									<MethodBadge on={a.mfa_enabled} label="MFA" />
									<MethodBadge
										on={a.notifications.low_balance_alert}
										label="Notif saldo"
									/>
								</div>

								{openId === a.id ? (
									detail.isLoading || !detail.data ? (
										<div className="mt-3">
											<KukerCardSkeleton label="detail akun" />
										</div>
									) : (
										<div className="mt-3 flex flex-col gap-4 rounded-md border p-3">
											<div>
												<p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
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
																		accountPolicy.mutate({
																			id: a.id,
																			overrides: { [row.key]: v },
																		})
																	}
																/>
															</div>
															{override !== undefined ? (
																<Button
																	size="sm"
																	variant="ghost"
																	onClick={() =>
																		accountPolicy.mutate({
																			id: a.id,
																			overrides: { [row.key]: null },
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
												<p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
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
																	passkeyRemove.mutate({
																		id: a.id,
																		passkeyId: p.id,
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
													<p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
														Sesi aktif ({detail.data.sessions.length})
													</p>
													{detail.data.sessions.length > 0 ? (
														<Button
															size="sm"
															variant="outline"
															disabled={sessionsRevokeAll.isPending}
															onClick={() =>
																sessionsRevokeAll.mutate({ id: a.id })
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
																sessionRevoke.mutate({
																	id: a.id,
																	sessionId: s.id,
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
														onClick={() => mfaReset.mutate({ id: a.id })}
													>
														Reset MFA
													</Button>
												) : null}
												<Button
													size="sm"
													variant={a.disabled ? "default" : "outline"}
													disabled={accountStatus.isPending}
													onClick={() =>
														accountStatus.mutate({
															id: a.id,
															disabled: !a.disabled,
														})
													}
												>
													{a.disabled ? "Aktifkan akun" : "Nonaktifkan akun"}
												</Button>
											</div>

											<div>
												<p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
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
									)
								) : null}
							</div>
						))
					)}
					{data.deleted.length > 0 ? (
						<div className="mt-3 border-t pt-3">
							<p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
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
