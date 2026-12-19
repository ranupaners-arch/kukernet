import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { DialogAction } from "~/components/shared/dialog-action";
import { Button } from "~/components/ui/button";
import {
	Form,
	FormControl,
	FormDescription,
	FormField,
	FormItem,
	FormLabel,
	FormMessage,
} from "~/components/ui/form";
import { Input } from "~/components/ui/input";
import { Switch } from "~/components/ui/switch";
import { Textarea } from "~/components/ui/textarea";
import { api } from "~/utils/api";

type TextKey =
	| "appName"
	| "appDescription"
	| "logoUrl"
	| "faviconUrl"
	| "customCss"
	| "loginLogoUrl"
	| "supportUrl"
	| "docsUrl"
	| "errorPageTitle"
	| "errorPageDescription"
	| "footerText"
	| "ogImageUrl"
	| "passwordResetGuide"
	| "supportEmail"
	| "logoLightUrl"
	| "loginLogoLightUrl"
	| "faviconLightUrl";
type BrandingForm = Record<TextKey, string | null> & {
	dualModeBranding: boolean;
};

const optionalText = z.string().nullable();
const optionalUrl = optionalText.refine(
	(value) => !value || /^https?:\/\//i.test(value.trim()),
	"Use an http:// or https:// URL",
);
const optionalEmail = optionalText.refine(
	(value) => !value || z.string().email().safeParse(value.trim()).success,
	"Use a valid email address",
);

interface FieldSpec {
	key: TextKey;
	label: string;
	hint?: string;
	multiline?: boolean;
}

const SECTIONS: { title: string; fields: FieldSpec[] }[] = [
	{
		title: "Identity",
		fields: [
			{
				key: "appName",
				label: "App name",
				hint: "Shown in the sidebar, page titles and emails.",
			},
			{
				key: "appDescription",
				label: "Description",
				hint: "Used for the page meta description.",
			},
			{ key: "footerText", label: "Footer text" },
		],
	},
	{
		title: "Images",
		fields: [
			{ key: "logoUrl", label: "Logo URL" },
			{ key: "logoLightUrl", label: "Logo URL (light mode)" },
			{ key: "loginLogoUrl", label: "Login page logo URL" },
			{ key: "loginLogoLightUrl", label: "Login page logo URL (light mode)" },
			{ key: "faviconUrl", label: "Favicon URL" },
			{ key: "faviconLightUrl", label: "Favicon URL (light mode)" },
			{ key: "ogImageUrl", label: "Social preview image URL" },
		],
	},
	{
		title: "Help and errors",
		fields: [
			{ key: "supportUrl", label: "Support URL" },
			{ key: "docsUrl", label: "Documentation URL" },
			{ key: "supportEmail", label: "Support email" },
			{ key: "errorPageTitle", label: "Error page title" },
			{
				key: "errorPageDescription",
				label: "Error page description",
				multiline: true,
			},
			{
				key: "passwordResetGuide",
				label: "Password reset instructions",
				hint: "Shown on the login page for users who forgot their password.",
				multiline: true,
			},
		],
	},
	{
		title: "Advanced",
		fields: [
			{
				key: "customCss",
				label: "Custom CSS",
				hint: "Injected into every page. Use it to override colors or fonts.",
				multiline: true,
			},
		],
	},
];

const EMPTY: BrandingForm = {
	appName: null,
	appDescription: null,
	logoUrl: null,
	faviconUrl: null,
	customCss: null,
	loginLogoUrl: null,
	supportUrl: null,
	docsUrl: null,
	errorPageTitle: null,
	errorPageDescription: null,
	footerText: null,
	ogImageUrl: null,
	passwordResetGuide: null,
	supportEmail: null,
	logoLightUrl: null,
	loginLogoLightUrl: null,
	faviconLightUrl: null,
	dualModeBranding: false,
};

/** Empty inputs are stored as null so the built-in branding applies. */
const toNullable = (value: BrandingForm): BrandingForm => {
	const result = { ...value };
	for (const key of Object.keys(result) as TextKey[]) {
		if (key in EMPTY && typeof result[key] === "string") {
			const trimmed = (result[key] as string).trim();
			result[key] = trimmed === "" ? null : trimmed;
		}
	}
	return result;
};

const brandingSchema = z.object({
	...(Object.fromEntries(
		(Object.keys(EMPTY) as (keyof BrandingForm)[])
			.filter((key): key is TextKey => key !== "dualModeBranding")
			.map((key) => [
				key,
				key === "supportEmail"
					? optionalEmail
					: key.endsWith("Url")
						? optionalUrl
						: optionalText,
			]),
	) as Record<TextKey, typeof optionalText>),
	dualModeBranding: z.boolean(),
});

export const WhitelabelingSettings = () => {
	const utils = api.useUtils();
	const { data, isLoading } = api.whitelabeling.get.useQuery();
	const update = api.whitelabeling.update.useMutation();
	const reset = api.whitelabeling.reset.useMutation();

	const form = useForm<BrandingForm>({
		defaultValues: EMPTY,
		resolver: zodResolver(brandingSchema),
	});

	useEffect(() => {
		if (data) {
			form.reset({ ...EMPTY, ...data });
		}
	}, [data, form]);

	const refresh = async () => {
		await Promise.all([
			utils.whitelabeling.get.invalidate(),
			utils.whitelabeling.getPublic.invalidate(),
		]);
	};

	const onSubmit = async (values: BrandingForm) => {
		try {
			await update.mutateAsync({ whitelabelingConfig: toNullable(values) });
			await refresh();
			toast.success("Branding saved. Reload the page to see every change.");
		} catch (error) {
			toast.error((error as Error).message || "Could not save branding");
		}
	};

	const onReset = async () => {
		try {
			await reset.mutateAsync();
			form.reset(EMPTY);
			await refresh();
			toast.success("Branding reset to the defaults");
		} catch (error) {
			toast.error((error as Error).message || "Could not reset branding");
		}
	};

	if (isLoading) {
		return <p className="text-sm text-muted-foreground">Loading…</p>;
	}

	return (
		<Form {...form}>
			<form
				onSubmit={form.handleSubmit(onSubmit)}
				className="flex flex-col gap-8"
			>
				<div>
					<h2 className="text-xl font-semibold">Branding</h2>
					<p className="text-sm text-muted-foreground">
						Replace the name, logos and colors of this panel. Leave a field
						empty to keep the default.
					</p>
				</div>

				{SECTIONS.map((section) => (
					<section key={section.title} className="flex flex-col gap-4">
						<h3 className="font-medium">{section.title}</h3>
						<div className="grid gap-4 md:grid-cols-2">
							{section.fields.map((spec) => (
								<FormField
									key={spec.key}
									control={form.control}
									name={spec.key}
									render={({ field }) => (
										<FormItem
											className={spec.multiline ? "md:col-span-2" : undefined}
										>
											<FormLabel>{spec.label}</FormLabel>
											<FormControl>
												{spec.multiline ? (
													<Textarea
														rows={spec.key === "customCss" ? 8 : 3}
														className={
															spec.key === "customCss"
																? "font-mono text-xs"
																: undefined
														}
														{...field}
														value={field.value ?? ""}
													/>
												) : (
													<Input {...field} value={field.value ?? ""} />
												)}
											</FormControl>
											{spec.hint && (
												<FormDescription>{spec.hint}</FormDescription>
											)}
											<FormMessage />
										</FormItem>
									)}
								/>
							))}
						</div>
						{section.title === "Images" && (
							<FormField
								control={form.control}
								name="dualModeBranding"
								render={({ field }) => (
									<FormItem className="flex flex-row items-center gap-3">
										<FormControl>
											<Switch
												checked={field.value}
												onCheckedChange={field.onChange}
											/>
										</FormControl>
										<div>
											<FormLabel>Separate light mode images</FormLabel>
											<FormDescription>
												Use the "light mode" URLs above when the light theme is
												active.
											</FormDescription>
										</div>
									</FormItem>
								)}
							/>
						)}
					</section>
				))}

				<div className="flex justify-end gap-2">
					<DialogAction
						title="Reset branding?"
						description="Every field goes back to the default KukerNet look."
						type="destructive"
						onClick={onReset}
					>
						<Button type="button" variant="outline" isLoading={reset.isPending}>
							Reset to defaults
						</Button>
					</DialogAction>
					<Button type="submit" isLoading={update.isPending}>
						Save
					</Button>
				</div>
			</form>
		</Form>
	);
};
