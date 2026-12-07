import { useEffect, useRef, useState } from "preact/hooks";
import { postScan } from "./api";
import { ResultCard, type ScanDisplay } from "./components/ResultCard";
import { Scanner } from "./components/Scanner";
import { feedback } from "./feedback";

const NAME_KEY = "scannedBy";
// After the banner is dismissed, the same code is ignored for this long (the QR is usually still in frame)
const REPEAT_COOLDOWN_MS = 2500;

export function App() {
	const [scannedBy, setScannedBy] = useState(() => localStorage.getItem(NAME_KEY) ?? "");
	const [editing, setEditing] = useState(!scannedBy);
	const [tardy, setTardy] = useState(false);
	const [result, setResult] = useState<ScanDisplay | null>(null);
	const [count, setCount] = useState(0);

	const busy = useRef(false);
	const last = useRef<{ text: string; at: number } | null>(null);
	// true while a result banner is showing: scanning is paused until the teacher taps OK
	const bannerOpen = useRef(false);
	// Latest values for the scan callback, which is captured once by the scanner
	const live = useRef({ scannedBy, tardy });
	live.current = { scannedBy, tardy };

	function show(r: ScanDisplay) {
		bannerOpen.current = true;
		setResult(r);
	}

	function dismiss() {
		bannerOpen.current = false;
		if (last.current) last.current.at = Date.now(); // restart cooldown from the moment of OK
		setResult(null);
	}

	async function handleScan(raw: string) {
		const studentId = raw.trim();
		const now = Date.now();
		if (busy.current || bannerOpen.current || !studentId) return;
		if (last.current?.text === studentId && now - last.current.at < REPEAT_COOLDOWN_MS) return;
		busy.current = true;
		last.current = { text: studentId, at: now };
		try {
			const out = await postScan({ studentId, ...live.current });
			if (out.kind === "error") {
				feedback("error");
				show({ kind: "error", message: out.message });
			} else if (out.data.alreadyScanned) {
				feedback("dup");
				show({
					kind: "dup",
					name: out.data.student.name,
					status: out.data.record.status,
					time: new Date(out.data.record.lastUpdatedDateTime).toLocaleTimeString([], {
						hour: "numeric",
						minute: "2-digit",
					}),
				});
			} else {
				feedback("ok");
				setCount((n) => n + 1);
				show({ kind: "ok", name: out.data.student.name, status: out.data.record.status });
			}
		} finally {
			busy.current = false;
		}
	}

	function saveName(name: string) {
		const n = name.trim();
		if (!n) return;
		localStorage.setItem(NAME_KEY, n);
		setScannedBy(n);
		setEditing(false);
	}

	if (editing) return <NameForm initial={scannedBy} onSave={saveName} />;

	return (
		<div class="flex h-full flex-col pt-[env(safe-area-inset-top)]">
			<header class="flex items-center justify-between gap-3 border-b border-slate-700 px-4 py-3">
				<button type="button" onClick={() => setEditing(true)} class="min-w-0 text-left">
					<span class="block text-xs text-slate-400">Scanning as</span>
					<span class="block truncate font-medium">{scannedBy}</span>
				</button>
				<span class="text-sm text-slate-300" aria-label="Scans this session">
					{count} checked in
				</span>
				<label class="flex shrink-0 cursor-pointer items-center gap-2 select-none">
					<span class={`text-sm font-medium ${tardy ? "text-amber-300" : "text-slate-300"}`}>Tardy</span>
					<input
						type="checkbox"
						role="switch"
						checked={tardy}
						onChange={(e) => setTardy(e.currentTarget.checked)}
						class="peer sr-only"
					/>
					<span class="relative h-7 w-12 rounded-full bg-slate-600 transition peer-checked:bg-amber-400 peer-focus-visible:ring-2 peer-focus-visible:ring-sky-400 after:absolute after:left-0.5 after:top-0.5 after:h-6 after:w-6 after:rounded-full after:bg-white after:transition peer-checked:after:translate-x-5" />
				</label>
			</header>

			<main class="relative min-h-0 flex-1">
				<Scanner onScan={handleScan} />
				{tardy && (
					<div class="absolute inset-x-0 top-0 bg-amber-400 py-1 text-center text-sm font-semibold text-slate-900">
						Tardy mode: scans will be marked tardy
					</div>
				)}
				{result && (
					<div class="absolute inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))]">
						<ResultCard result={result} onOk={dismiss} />
					</div>
				)}
			</main>
		</div>
	);
}

function NameForm({ initial, onSave }: { initial: string; onSave: (name: string) => void }) {
	const [value, setValue] = useState(initial);
	return (
		<form
			class="mx-auto flex h-full max-w-sm flex-col justify-center gap-4 p-6"
			onSubmit={(e) => {
				e.preventDefault();
				onSave(value);
			}}
		>
			<h1 class="text-2xl font-bold">Attendance Scanner</h1>
			<label class="flex flex-col gap-2">
				<span class="text-slate-300">Your name</span>
				<input
					autofocus
					value={value}
					onInput={(e) => setValue(e.currentTarget.value)}
					autocomplete="name"
					class="rounded-xl bg-slate-800 px-4 py-3 text-lg outline-none ring-1 ring-slate-600 focus:ring-2 focus:ring-sky-400"
					placeholder="e.g. Ms. Rivera"
				/>
			</label>
			<button
				type="submit"
				disabled={!value.trim()}
				class="rounded-xl bg-sky-500 px-6 py-3 text-lg font-semibold disabled:opacity-40 active:bg-sky-600"
			>
				Start scanning
			</button>
		</form>
	);
}
