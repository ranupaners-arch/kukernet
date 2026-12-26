import { useState } from "react";
import { Badge } from "~/components/ui/badge";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import { Separator } from "~/components/ui/separator";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "~/components/ui/table";
import { CopyBlock } from "./kukerkey-extra";

const OPENAI_BASE = "https://api.kukerjain.dev/v1";
const ANTHROPIC_BASE = "https://api.kukerjain.dev";

function DocCard({
	title,
	description,
	children,
}: {
	title: string;
	description?: string;
	children: React.ReactNode;
}) {
	return (
		<Card>
			<CardHeader className="p-4 pb-3 sm:p-6 sm:pb-4">
				<CardTitle>{title}</CardTitle>
				{description && (
					<CardDescription className="leading-5">{description}</CardDescription>
				)}
			</CardHeader>
			<CardContent className="flex flex-col gap-3 p-4 pt-0 text-sm leading-6 sm:p-6 sm:pt-0">
				{children}
			</CardContent>
		</Card>
	);
}

const ENDPOINTS: [string, string, string][] = [
	[
		"POST",
		"/v1/chat/completions",
		"Chat format OpenAI, streaming SSE didukung",
	],
	["POST", "/v1/responses", "Responses API format OpenAI"],
	["POST", "/v1/messages", "Messages format Anthropic, header x-api-key"],
	["GET", "/v1/models", "Daftar model yang tersedia untuk key"],
	["POST", "/v1/embeddings", "Embedding teks"],
	["POST", "/v1/images/generations", "Pembuatan gambar"],
	["POST", "/v1/audio/transcriptions", "Transkripsi audio"],
	["GET", "/v1/usage/balance", "Saldo dan pemakaian key"],
];

const ERRORS: [string, string][] = [
	["401", "Key tidak ada, salah, atau sudah dicabut"],
	["402", "Saldo habis atau paket dan kuota tidak mencukupi"],
	["404", "Model atau endpoint tidak ditemukan"],
	["429", "Melewati rate limit RPM atau TPM key"],
];

export function DokumentasiSection() {
	return (
		<div className="flex flex-col gap-4">
			<DocCard
				title="Base URL dan autentikasi"
				description="Satu key untuk semua model. Format OpenAI memakai base /v1, format Anthropic memakai root."
			>
				<CopyBlock
					text={`OpenAI base URL    ${OPENAI_BASE}\nAnthropic base URL ${ANTHROPIC_BASE}\n\nAuthorization: Bearer <API_KEY>\nx-api-key: <API_KEY>   (format Anthropic)`}
				/>
				<p className="text-muted-foreground">
					Key dibuat pelanggan di dashboard KukerKey, tampil utuh sekali saat
					dibuat. Jangan menaruh key di kode publik atau repo.
				</p>
			</DocCard>

			<DocCard title="Endpoint">
				<div className="overflow-x-auto">
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>Metode</TableHead>
								<TableHead>Path</TableHead>
								<TableHead className="hidden sm:table-cell">Fungsi</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{ENDPOINTS.map(([method, path, desc]) => (
								<TableRow key={path}>
									<TableCell>
										<Badge variant="secondary">{method}</Badge>
									</TableCell>
									<TableCell className="break-all font-medium">
										{path}
									</TableCell>
									<TableCell className="hidden sm:table-cell">{desc}</TableCell>
								</TableRow>
							))}
						</TableBody>
					</Table>
				</div>
			</DocCard>

			<DocCard title="Contoh curl">
				<CopyBlock
					text={`curl ${OPENAI_BASE}/chat/completions \\\n  -H "Authorization: Bearer <API_KEY>" \\\n  -H "Content-Type: application/json" \\\n  -d '{\n    "model": "<MODEL_ID>",\n    "messages": [{"role": "user", "content": "Halo"}]\n  }'`}
				/>
				<CopyBlock
					text={`curl ${ANTHROPIC_BASE}/v1/messages \\\n  -H "x-api-key: <API_KEY>" \\\n  -H "anthropic-version: 2023-06-01" \\\n  -H "Content-Type: application/json" \\\n  -d '{\n    "model": "<MODEL_ID>",\n    "max_tokens": 1024,\n    "messages": [{"role": "user", "content": "Halo"}]\n  }'`}
				/>
			</DocCard>

			<div className="grid gap-4 xl:grid-cols-2">
				<DocCard title="Contoh Python">
					<CopyBlock
						text={`from openai import OpenAI\n\nclient = OpenAI(\n    base_url="${OPENAI_BASE}",\n    api_key="<API_KEY>",\n)\n\nresponse = client.chat.completions.create(\n    model="<MODEL_ID>",\n    messages=[{"role": "user", "content": "Halo"}],\n)\nprint(response.choices[0].message.content)`}
					/>
				</DocCard>
				<DocCard title="Contoh JavaScript">
					<CopyBlock
						text={`import OpenAI from "openai";\n\nconst client = new OpenAI({\n  baseURL: "${OPENAI_BASE}",\n  apiKey: "<API_KEY>",\n});\n\nconst response = await client.chat.completions.create({\n  model: "<MODEL_ID>",\n  messages: [{ role: "user", content: "Halo" }],\n});\nconsole.log(response.choices[0].message.content);`}
					/>
				</DocCard>
			</div>

			<DocCard
				title="Streaming, tool calling, vision, JSON mode, reasoning"
				description="Kemampuan mengikuti model yang dipilih, labelnya ada di halaman Model & Harga."
			>
				<ul className="list-disc flex flex-col gap-1 pl-5 text-muted-foreground">
					<li>
						Streaming: kirim <code>stream: true</code>, balasan datang sebagai
						Server-Sent Events potongan demi potongan.
					</li>
					<li>
						Tool calling: kirim daftar <code>tools</code>, model membalas
						panggilan fungsi yang dijalankan aplikasi pelanggan.
					</li>
					<li>
						Vision: model berlabel vision menerima gambar di isi pesan format
						OpenAI atau Anthropic.
					</li>
					<li>
						JSON mode: minta keluaran JSON lewat <code>response_format</code>{" "}
						pada model yang mendukung.
					</li>
					<li>
						Reasoning: model reasoning mengembalikan token berpikir, token itu
						ikut ditagih sebagai output.
					</li>
				</ul>
			</DocCard>

			<DocCard
				title="Penagihan dan rate limit"
				description="Harga per 1M token input dan output, lihat halaman Model & Harga untuk angka live."
			>
				<ul className="list-disc flex flex-col gap-1 pl-5 text-muted-foreground">
					<li>
						Token paket dipakai sebelum saldo, kuota gratis mengikuti aturan
						paketnya.
					</li>
					<li>
						Token cache ditagih mengikuti harga cache model bila provider
						melaporkannya.
					</li>
					<li>Model gratis Rp0 tidak memotong saldo.</li>
					<li>
						Rate limit per key berupa RPM dan TPM, melewatinya membalas 429.
						Limit key diatur saat key dibuat.
					</li>
					<li>Saldo habis membalas 402, top up QRIS mulai Rp10.000.</li>
				</ul>
			</DocCard>

			<DocCard title="Error">
				<div className="overflow-x-auto">
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>Kode</TableHead>
								<TableHead>Arti</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{ERRORS.map(([code, desc]) => (
								<TableRow key={code}>
									<TableCell>
										<Badge variant="destructive">{code}</Badge>
									</TableCell>
									<TableCell>{desc}</TableCell>
								</TableRow>
							))}
						</TableBody>
					</Table>
				</div>
			</DocCard>
		</div>
	);
}

type Integration = {
	name: string;
	kind: "Coding agent" | "Chat dan workflow" | "SDK";
	steps: string[];
	config: string;
};

const openAiConfig = (extra = "") =>
	`Base URL  ${OPENAI_BASE}\nAPI Key   <API_KEY>\nModel     <MODEL_ID>${extra}`;

const INTEGRATIONS: Integration[] = [
	{
		name: "OpenCode",
		kind: "Coding agent",
		steps: [
			"Tambah provider kustom format OpenAI",
			"Isi base URL dan API key KukerKey",
			"Pilih model dari katalog KukerKey",
		],
		config: `{\n  "provider": {\n    "kukerkey": {\n      "npm": "@ai-sdk/openai-compatible",\n      "options": {\n        "baseURL": "${OPENAI_BASE}",\n        "apiKey": "<API_KEY>"\n      }\n    }\n  }\n}`,
	},
	{
		name: "Claude Code",
		kind: "Coding agent",
		steps: [
			"Set variabel lingkungan Anthropic ke KukerKey",
			"Jalankan claude seperti biasa",
			"Model mengikuti ANTHROPIC_MODEL",
		],
		config: `export ANTHROPIC_BASE_URL=${ANTHROPIC_BASE}\nexport ANTHROPIC_AUTH_TOKEN=<API_KEY>\nexport ANTHROPIC_MODEL=<MODEL_ID>`,
	},
	{
		name: "Codex",
		kind: "Coding agent",
		steps: [
			"Tambah model provider kustom di konfigurasi Codex",
			"Isi base URL format OpenAI dan API key",
			"Jadikan provider itu bawaan",
		],
		config: `model_provider = "kukerkey"\n\n[model_providers.kukerkey]\nname = "KukerKey"\nbase_url = "${OPENAI_BASE}"\nenv_key = "KUKERKEY_API_KEY"`,
	},
	{
		name: "Cursor",
		kind: "Coding agent",
		steps: [
			"Buka Settings, Models",
			"Aktifkan OpenAI API Key dan Override OpenAI Base URL",
			"Isi key dan base URL KukerKey, tambah model ID",
		],
		config: openAiConfig(),
	},
	{
		name: "Cline",
		kind: "Coding agent",
		steps: [
			"Pilih API Provider OpenAI Compatible",
			"Isi base URL dan API key",
			"Pilih model ID KukerKey",
		],
		config: openAiConfig(),
	},
	{
		name: "Roo Code",
		kind: "Coding agent",
		steps: [
			"Buat profil API baru format OpenAI Compatible",
			"Isi base URL dan API key",
			"Pilih model ID KukerKey",
		],
		config: openAiConfig(),
	},
	{
		name: "Kilo Code",
		kind: "Coding agent",
		steps: [
			"Pilih provider OpenAI Compatible",
			"Isi base URL dan API key",
			"Pilih model ID KukerKey",
		],
		config: openAiConfig(),
	},
	{
		name: "Continue",
		kind: "Coding agent",
		steps: [
			"Tambah model di konfigurasi Continue",
			"Provider openai dengan apiBase KukerKey",
			"Isi apiKey dan model ID",
		],
		config: `models:\n  - name: KukerKey\n    provider: openai\n    model: <MODEL_ID>\n    apiBase: ${OPENAI_BASE}\n    apiKey: <API_KEY>`,
	},
	{
		name: "Aider",
		kind: "Coding agent",
		steps: [
			"Set OPENAI_API_BASE dan OPENAI_API_KEY",
			"Jalankan aider dengan model KukerKey",
		],
		config: `export OPENAI_API_BASE=${OPENAI_BASE}\nexport OPENAI_API_KEY=<API_KEY>\naider --model openai/<MODEL_ID>`,
	},
	{
		name: "Windsurf",
		kind: "Coding agent",
		steps: [
			"Buka pengaturan model kustom",
			"Tambah endpoint format OpenAI",
			"Isi base URL, API key, dan model ID",
		],
		config: openAiConfig(),
	},
	{
		name: "Zed",
		kind: "Coding agent",
		steps: [
			"Buka pengaturan Assistant",
			"Tambah provider OpenAI kustom",
			"Isi api_url dan API key KukerKey",
		],
		config: `{\n  "language_models": {\n    "openai": {\n      "api_url": "${OPENAI_BASE}"\n    }\n  }\n}`,
	},
	{
		name: "Gemini CLI",
		kind: "Coding agent",
		steps: [
			"Arahkan endpoint format OpenAI ke KukerKey bila versi CLI mendukung provider kustom",
			"Isi API key KukerKey dan model ID",
		],
		config: openAiConfig(),
	},
	{
		name: "Open WebUI",
		kind: "Chat dan workflow",
		steps: [
			"Admin Settings, Connections",
			"Tambah koneksi OpenAI API",
			"Isi URL dan key KukerKey, model termuat otomatis",
		],
		config: `URL  ${OPENAI_BASE}\nKey  <API_KEY>`,
	},
	{
		name: "LibreChat",
		kind: "Chat dan workflow",
		steps: [
			"Tambah endpoint kustom di librechat.yaml",
			"Isi baseURL dan apiKey KukerKey",
			"Daftarkan model ID yang dipakai",
		],
		config: `endpoints:\n  custom:\n    - name: "KukerKey"\n      apiKey: "<API_KEY>"\n      baseURL: "${OPENAI_BASE}"\n      models:\n        default: ["<MODEL_ID>"]`,
	},
	{
		name: "n8n",
		kind: "Chat dan workflow",
		steps: [
			"Buat kredensial OpenAI baru",
			"Isi Base URL dan API Key KukerKey",
			"Pakai kredensial itu di node AI",
		],
		config: openAiConfig(),
	},
	{
		name: "LangChain",
		kind: "Chat dan workflow",
		steps: [
			"Pakai ChatOpenAI dengan base_url KukerKey",
			"Isi api_key dan model ID",
		],
		config: `from langchain_openai import ChatOpenAI\n\nllm = ChatOpenAI(\n    base_url="${OPENAI_BASE}",\n    api_key="<API_KEY>",\n    model="<MODEL_ID>",\n)`,
	},
	{
		name: "OpenAI SDK",
		kind: "SDK",
		steps: [
			"Arahkan base_url SDK ke KukerKey",
			"API key dan model ID seperti biasa",
		],
		config: `client = OpenAI(base_url="${OPENAI_BASE}", api_key="<API_KEY>")`,
	},
	{
		name: "Anthropic SDK",
		kind: "SDK",
		steps: [
			"Arahkan base_url SDK ke root KukerKey",
			"API key dikirim sebagai x-api-key oleh SDK",
		],
		config: `client = Anthropic(base_url="${ANTHROPIC_BASE}", api_key="<API_KEY>")`,
	},
];

export function IntegrasiSection() {
	const [query, setQuery] = useState("");
	const items = INTEGRATIONS.filter((item) =>
		item.name.toLowerCase().includes(query.trim().toLowerCase()),
	);
	return (
		<div className="flex flex-col gap-4">
			<div className="flex flex-wrap items-center gap-3">
				<Input
					className="max-w-sm"
					placeholder="Cari integrasi"
					value={query}
					onChange={(e) => setQuery(e.target.value)}
				/>
				<p className="text-sm text-muted-foreground">
					{items.length} dari {INTEGRATIONS.length} integrasi, base URL{" "}
					{OPENAI_BASE}
				</p>
			</div>
			<div className="grid gap-4 xl:grid-cols-2">
				{items.map((item) => (
					<Card key={item.name}>
						<CardHeader className="p-4 pb-3 sm:p-6 sm:pb-4">
							<div className="flex flex-wrap items-center gap-2">
								<CardTitle>{item.name}</CardTitle>
								<Badge variant="secondary">{item.kind}</Badge>
							</div>
						</CardHeader>
						<CardContent className="flex flex-col gap-3 p-4 pt-0 text-sm leading-6 sm:p-6 sm:pt-0">
							<ol className="list-decimal flex flex-col gap-1 pl-5 text-muted-foreground">
								{item.steps.map((step) => (
									<li key={step}>{step}</li>
								))}
							</ol>
							<Separator />
							<CopyBlock text={item.config} />
						</CardContent>
					</Card>
				))}
			</div>
			{items.length === 0 && (
				<p className="text-sm text-muted-foreground">
					Tidak ada integrasi yang cocok dengan pencarian.
				</p>
			)}
		</div>
	);
}
