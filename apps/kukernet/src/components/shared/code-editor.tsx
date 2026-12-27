import { type ComponentProps, lazy, Suspense } from "react";
import type { CodeEditor as CodeEditorInner } from "./code-editor-inner";

const LazyCodeEditor = lazy(() =>
	import("./code-editor-inner").then((module) => ({
		default: module.CodeEditor,
	})),
);

export const CodeEditor = (props: ComponentProps<typeof CodeEditorInner>) => (
	<Suspense
		fallback={
			<div className="flex min-h-32 items-center justify-center rounded-md border text-sm text-muted-foreground">
				Memuat editor...
			</div>
		}
	>
		<LazyCodeEditor {...props} />
	</Suspense>
);
