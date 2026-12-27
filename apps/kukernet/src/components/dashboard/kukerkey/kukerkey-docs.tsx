import { Plug } from "lucide-react";
import { useState } from "react";
import {
	KukerEmpty,
	KukerSearch,
} from "~/components/dashboard/kuker-shared-ui";
import { Badge } from "~/components/ui/badge";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "~/components/ui/card";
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
	id,
	title,
	description,
	children,
}: {
	id: string;
	title: string;
	description?: string;
	children: React.ReactNode;
}) {
	return (
		<Card id={id} className="min-w-0 scroll-mt-24">
			<CardHeader>
				<CardTitle>{title}</CardTitle>
				{description && (
					<CardDescription className="leading-5">{description}</CardDescription>
				)}
			</CardHeader>
			<CardContent className="flex min-w-0 flex-col gap-3 text-sm leading-6">
				{children}
			</CardContent>
		</Card>
	);
}

const ENDPOINTS: [string, string, string][] = [
	["POST", "/v1/chat/completions", "Chat OpenAI, streaming SSE"],
	["POST", "/v1/responses", "Responses OpenAI"],
	["POST", "/v1/messages", "Messages Anthropic, x-api-key"],
	["GET", "/v1/models", "Daftar model untuk kunci ini"],
	["POST", "/v1/embeddings", "Embedding teks"],
	["POST", "/v1/images/generations", "Pembuatan gambar"],
	["POST", "/v1/audio/transcriptions", "Transkripsi audio"],
	["GET", "/v1/usage/balance", "Saldo dan pemakaian kunci ini"],
];

const ERRORS: [string, string][] = [
	["401", "Kunci salah/tidak ada/dicabut"],
	["402", "Saldo/paket/kuota tidak cukup"],
	["404", "Model atau endpoint tidak ditemukan"],
	["429", "Batas laju RPM/TPM terlampaui"],
];

export function DokumentasiSection() {
	return (
		<div className="flex min-w-0 flex-col gap-4">
			<nav aria-label="Daftar isi dokumentasi" className="flex flex-wrap gap-2">
				{[
					["#dok-base-url", "Base URL"],
					["#dok-endpoint", "Endpoint"],
					["#dok-curl", "curl"],
					["#dok-sdk", "Python & JavaScript"],
					["#dok-fitur", "Fitur model"],
					["#dok-tagihan", "Penagihan"],
					["#dok-error", "Error"],
				].map(([href, label]) => (
					<a
						key={href}
						href={href}
						className="inline-flex min-h-11 items-center rounded-lg border px-3 text-sm font-medium hover:bg-muted sm:min-h-9"
					>
						{label}
					</a>
				))}
			</nav>
			<DocCard
				id="dok-base-url"
				title="Base URL dan autentikasi"
				description="OpenAI: base /v1. Anthropic: root."
			>
				<CopyBlock
					text={`OpenAI base URL    ${OPENAI_BASE}\nAnthropic base URL ${ANTHROPIC_BASE}\n\nAuthorization: Bearer <API_KEY>\nx-api-key: <API_KEY>   (format Anthropic)`}
				/>
				<p className="text-muted-foreground">
					Kunci API tampil utuh sekali saat dibuat. Jangan taruh di kode
					publik/repo.
				</p>
			</DocCard>

			<DocCard id="dok-endpoint" title="Endpoint">
				<Table>
					<TableHeader>
						<TableRow>
							<TableHead>Metode</TableHead>
							<TableHead>Path</TableHead>
							<TableHead>Fungsi</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{ENDPOINTS.map(([method, path, desc]) => (
							<TableRow key={path}>
								<TableCell>
									<Badge
										variant={method === "GET" ? "blue" : "green"}
										className="h-auto min-h-5 px-2 py-0.5"
									>
										{method}
									</Badge>
								</TableCell>
								<TableCell className="break-all font-medium">{path}</TableCell>
								<TableCell className="min-w-40">{desc}</TableCell>
							</TableRow>
						))}
					</TableBody>
				</Table>
			</DocCard>

			<DocCard id="dok-curl" title="Contoh curl">
				<CopyBlock
					text={`curl ${OPENAI_BASE}/chat/completions \\\n  -H "Authorization: Bearer <API_KEY>" \\\n  -H "Content-Type: application/json" \\\n  -d '{\n    "model": "<MODEL_ID>",\n    "messages": [{"role": "user", "content": "Halo"}]\n  }'`}
				/>
				<CopyBlock
					text={`curl ${ANTHROPIC_BASE}/v1/messages \\\n  -H "x-api-key: <API_KEY>" \\\n  -H "anthropic-version: 2023-06-01" \\\n  -H "Content-Type: application/json" \\\n  -d '{\n    "model": "<MODEL_ID>",\n    "max_tokens": 1024,\n    "messages": [{"role": "user", "content": "Halo"}]\n  }'`}
				/>
			</DocCard>

			<div
				id="dok-sdk"
				className="grid min-w-0 gap-4 scroll-mt-24 xl:grid-cols-2"
			>
				<DocCard id="dok-python" title="Contoh Python">
					<CopyBlock
						text={`from openai import OpenAI\n\nclient = OpenAI(\n    base_url="${OPENAI_BASE}",\n    api_key="<API_KEY>",\n)\n\nresponse = client.chat.completions.create(\n    model="<MODEL_ID>",\n    messages=[{"role": "user", "content": "Halo"}],\n)\nprint(response.choices[0].message.content)`}
					/>
				</DocCard>
				<DocCard id="dok-javascript" title="Contoh JavaScript">
					<CopyBlock
						text={`import OpenAI from "openai";\n\nconst client = new OpenAI({\n  baseURL: "${OPENAI_BASE}",\n  apiKey: "<API_KEY>",\n});\n\nconst response = await client.chat.completions.create({\n  model: "<MODEL_ID>",\n  messages: [{ role: "user", content: "Halo" }],\n});\nconsole.log(response.choices[0].message.content);`}
					/>
				</DocCard>
			</div>

			<DocCard
				id="dok-fitur"
				title="Streaming, tool calling, vision, JSON mode, reasoning"
				description="Sesuai label model di Kelola Model."
			>
				<ul className="list-disc flex flex-col gap-1 pl-5 text-muted-foreground">
					<li>
						Streaming: <code>stream: true</code>, balasan SSE per potongan.
					</li>
					<li>
						Tool calling: kirim <code>tools</code>, model membalas panggilan
						fungsi.
					</li>
					<li>Vision: model berlabel vision menerima gambar.</li>
					<li>
						JSON mode: <code>response_format</code> pada model pendukung.
					</li>
					<li>Reasoning: token berpikir ditagih sebagai output.</li>
				</ul>
			</DocCard>

			<DocCard
				id="dok-tagihan"
				title="Penagihan dan batas laju"
				description="Harga per 1 juta token di Kelola Model."
			>
				<ul className="list-disc flex flex-col gap-1 pl-5 text-muted-foreground">
					<li>Paket sebelum saldo; kuota gratis sesuai aturannya.</li>
					<li>Cache mengikuti harga cache model bila dilaporkan provider.</li>
					<li>Model gratis Rp0 tidak memotong saldo.</li>
					<li>Batas laju RPM/TPM per kunci, lewat = 429.</li>
					<li>Saldo habis = 402. Isi saldo QRIS mulai Rp10.000.</li>
				</ul>
			</DocCard>

			<DocCard id="dok-error" title="Error">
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
									<Badge variant="red" className="h-auto min-h-5 px-2 py-0.5">
										{code}
									</Badge>
								</TableCell>
								<TableCell>{desc}</TableCell>
							</TableRow>
						))}
					</TableBody>
				</Table>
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
		config: `model_provider = "kukerkey"\n\n[model_providers.kukerkey]\nname = "KukerKey"\nbase_url = "${OPENAI_BASE}"\nenv_key = "KUKERKEY_API_KEY"\nwire_api = "responses"`,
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
			"Buka Windsurf Settings, Cascade, Model Provider",
			"Tambah provider OpenAI Compatible",
			"Isi base URL, API key, dan model ID persis dari katalog",
		],
		config: openAiConfig(),
	},
	{
		name: "Zed",
		kind: "Coding agent",
		steps: [
			"Buka Agent Settings, LLM Providers, Add Provider (OpenAI-compatible)",
			"Isi api_url dan daftarkan model di available_models",
			"Kunci dimasukkan di UI provider Zed atau env KUKERKEY_API_KEY, bukan di settings.json",
		],
		config: `{\n  "language_models": {\n    "openai_compatible": {\n      "kukerkey": {\n        "api_url": "${OPENAI_BASE}",\n        "available_models": [\n          { "name": "<MODEL_ID>", "display_name": "KukerKey", "max_tokens": 128000 }\n        ]\n      }\n    }\n  }\n}`,
	},
	{
		name: "Gemini CLI",
		kind: "Coding agent",
		steps: [
			"Gemini CLI memakai format Gemini, bukan OpenAI: base URL root tanpa /v1",
			"Pilih Use Gemini API Key di menu /auth, bukan login Google",
			"Hanya model Gemini di katalog yang bisa dipakai di CLI ini",
		],
		config: `export GOOGLE_GEMINI_BASE_URL=${ANTHROPIC_BASE}\nexport GEMINI_API_KEY=<API_KEY>\ngemini -m <MODEL_GEMINI_ID>`,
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
	const [kind, setKind] = useState("semua");
	const items = INTEGRATIONS.filter((item) => {
		const q = query.trim().toLowerCase();
		const matchesQuery =
			!q ||
			`${item.name} ${item.kind} ${item.steps.join(" ")}`
				.toLowerCase()
				.includes(q);
		return matchesQuery && (kind === "semua" || item.kind === kind);
	});
	return (
		<div className="flex min-w-0 flex-col gap-4">
			<div className="flex flex-wrap items-center gap-3">
				<KukerSearch
					value={query}
					onChange={setQuery}
					placeholder="Cari nama, jenis, atau langkah integrasi"
					label="Cari integrasi"
				/>
				<select
					aria-label="Filter jenis integrasi"
					className="h-11 rounded-lg border border-input bg-transparent px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 sm:h-10"
					value={kind}
					onChange={(e) => setKind(e.target.value)}
				>
					<option value="semua">Semua jenis</option>
					<option value="Coding agent">Coding agent</option>
					<option value="Chat dan workflow">Chat dan workflow</option>
					<option value="SDK">SDK</option>
				</select>
				<p className="min-w-0 text-sm break-all text-muted-foreground">
					{items.length} dari {INTEGRATIONS.length} integrasi · base URL{" "}
					{OPENAI_BASE}
				</p>
			</div>
			<p className="text-sm text-muted-foreground">
				Langkah dicek ulang per alat (28 Des 2026): format OpenAI, Anthropic,
				atau Gemini sesuai alatnya. Nama menu bisa berubah mengikuti versi.
			</p>
			<div className="grid min-w-0 gap-4 xl:grid-cols-2">
				{items.map((item) => (
					<Card key={item.name} className="min-w-0">
						<CardHeader>
							<div className="flex flex-wrap items-center gap-2">
								<CardTitle className="flex items-center gap-2">
									<Plug className="size-4 shrink-0" />
									{item.name}
								</CardTitle>
								<Badge variant="blue" className="h-auto min-h-5 px-2 py-0.5">
									{item.kind}
								</Badge>
							</div>
						</CardHeader>
						<CardContent className="flex min-w-0 flex-col gap-3 text-sm leading-6">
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
			{items.length === 0 ? (
				<KukerEmpty text="Tidak ada integrasi cocok dengan pencarian/filter." />
			) : null}
		</div>
	);
}
