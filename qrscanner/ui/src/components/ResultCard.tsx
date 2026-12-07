export type ScanDisplay =
	| { kind: "ok"; name: string; status: string }
	| { kind: "dup"; name: string; status: string; time: string }
	| { kind: "error"; message: string };

const styles = {
	ok: "bg-emerald-500",
	dup: "bg-amber-400 text-slate-900",
	error: "bg-rose-600",
} as const;

const okButton = {
	ok: "bg-white/25 active:bg-white/40",
	dup: "bg-slate-900/15 active:bg-slate-900/30",
	error: "bg-white/25 active:bg-white/40",
} as const;

export function ResultCard({ result, onOk }: { result: ScanDisplay; onOk: () => void }) {
	return (
		<div
			role="status"
			aria-live="assertive"
			class={`rounded-2xl p-5 shadow-2xl ${styles[result.kind]}`}
		>
			{result.kind === "ok" && (
				<>
					<p class="text-sm font-medium uppercase tracking-wide opacity-90">
						{result.status === "tardy" ? "Marked tardy" : "Marked present"}
					</p>
					<p class="mt-1 text-3xl font-bold leading-tight">{result.name}</p>
				</>
			)}
			{result.kind === "dup" && (
				<>
					<p class="text-sm font-medium uppercase tracking-wide opacity-80">Already checked in today</p>
					<p class="mt-1 text-3xl font-bold leading-tight">{result.name}</p>
					<p class="mt-1 text-sm opacity-80">
						{result.status} at {result.time}
					</p>
				</>
			)}
			{result.kind === "error" && (
				<>
					<p class="text-sm font-medium uppercase tracking-wide opacity-90">Scan failed</p>
					<p class="mt-1 text-xl font-semibold leading-snug">{result.message}</p>
				</>
			)}
			<button
				type="button"
				autofocus
				onClick={onOk}
				class={`mt-4 w-full rounded-xl py-3 text-lg font-semibold ${okButton[result.kind]}`}
			>
				OK
			</button>
		</div>
	);
}
