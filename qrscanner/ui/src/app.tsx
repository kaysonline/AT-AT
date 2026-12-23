import { useEffect, useRef, useState } from "preact/hooks";
import { type Classroom, fetchClasses, postScan } from "./api";
import { canStart } from "./canStart";
import { ResultCard, type ScanDisplay } from "./components/ResultCard";
import { Roster } from "./components/Roster";
import { Scanner } from "./components/Scanner";
import { feedback } from "./feedback";

const NAME_KEY = "scannedBy";
const CLASS_KEY = "classroom";
// After the banner is dismissed, the same code is ignored for this long (the QR is usually still in frame)
const REPEAT_COOLDOWN_MS = 2500;

type ClassList = { status: "loading" } | { status: "error" } | { status: "ready"; classes: Classroom[] };

function loadSavedClassroom(): Classroom | null {
	try {
		const v = JSON.parse(localStorage.getItem(CLASS_KEY) ?? "null");
		return typeof v?.id === "string" && typeof v?.name === "string" ? { id: v.id, name: v.name } : null;
	} catch {
		return null;
	}
}

function saveClassroom(c: Classroom | null) {
	if (c) localStorage.setItem(CLASS_KEY, JSON.stringify({ id: c.id, name: c.name }));
	else localStorage.removeItem(CLASS_KEY);
}

export function App() {
	const [scannedBy, setScannedBy] = useState(() => localStorage.getItem(NAME_KEY) ?? "");
	const [classroom, setClassroom] = useState(loadSavedClassroom);
	const [editing, setEditing] = useState(() => !scannedBy || !classroom);
	const [classList, setClassList] = useState<ClassList>({ status: "loading" });
	const [view, setView] = useState<"scan" | "roster">("scan");
	const [tardy, setTardy] = useState(false);
	const [result, setResult] = useState<ScanDisplay | null>(null);
	const [count, setCount] = useState(0);

	const busy = useRef(false);
	const last = useRef<{ text: string; at: number } | null>(null);
	// true while a result banner is showing: scanning is paused until the teacher taps OK
	const bannerOpen = useRef(false);
	// Latest values for the scan callback, which is captured once by the scanner
	const live = useRef({ scannedBy, classroomId: classroom?.id ?? "", tardy });
	live.current = { scannedBy, classroomId: classroom?.id ?? "", tardy };

	// Only the newest class-list request may update state
	const loadSeq = useRef(0);
	const loadedOnce = useRef(false);

	async function loadClasses() {
		const seq = ++loadSeq.current;
		setClassList({ status: "loading" });
		try {
			const classes = await fetchClasses();
			if (seq === loadSeq.current) setClassList({ status: "ready", classes });
		} catch {
			if (seq === loadSeq.current) setClassList({ status: "error" });
		}
	}

	// Load on startup (to check the saved class) and each time the form opens
	useEffect(() => {
		if (editing || !loadedOnce.current) {
			loadedOnce.current = true;
			loadClasses();
		}
	}, [editing]);

	// Drop a saved class that no longer exists; keep its saved name in sync otherwise.
	// If loading fails while scanning, stay put: the server still validates every scan.
	useEffect(() => {
		if (classList.status !== "ready" || !classroom) return;
		const match = classList.classes.find((c) => c.id === classroom.id);
		if (!match) {
			saveClassroom(null);
			setClassroom(null);
			setEditing(true);
		} else if (match.name !== classroom.name) {
			saveClassroom(match);
			setClassroom(match);
		}
	}, [classList]);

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

	function start(name: string, chosen: Classroom) {
		const n = name.trim();
		if (!n) return;
		localStorage.setItem(NAME_KEY, n);
		saveClassroom(chosen);
		setScannedBy(n);
		setClassroom(chosen);
		setEditing(false);
	}

	if (editing || !classroom) {
		return (
			<NameForm
				initialName={scannedBy}
				initialClassroomId={classroom?.id ?? ""}
				classList={classList}
				onRetry={loadClasses}
				onStart={start}
			/>
		);
	}

	// Leaving the scan view unmounts the camera, so it is released while on the roster
	if (view === "roster") {
		return <Roster classroomId={classroom.id} className={classroom.name} teacher={scannedBy} onBack={() => setView("scan")} />;
	}

	return (
		<div class="flex h-full flex-col pt-[env(safe-area-inset-top)]">
			<header class="flex items-center justify-between gap-3 border-b border-slate-700 px-4 py-3">
				<button type="button" onClick={() => setEditing(true)} class="min-w-0 text-left">
					<span class="block text-xs text-slate-400">Scanning as</span>
					<span class="block truncate font-medium">{scannedBy}</span>
					<span class="block truncate text-xs text-slate-300">{classroom.name}</span>
				</button>
				<span class="text-sm text-slate-300" aria-label="Scans this session">
					{count} checked in
				</span>
				<button
					type="button"
					onClick={() => setView("roster")}
					class="shrink-0 rounded-lg bg-slate-700 px-3 py-2 text-sm font-semibold active:bg-slate-600"
				>
					Roster
				</button>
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

function NameForm({
	initialName,
	initialClassroomId,
	classList,
	onRetry,
	onStart,
}: {
	initialName: string;
	initialClassroomId: string;
	classList: ClassList;
	onRetry: () => void;
	onStart: (name: string, classroom: Classroom) => void;
}) {
	const [value, setValue] = useState(initialName);
	const [classroomId, setClassroomId] = useState(initialClassroomId);
	const classes = classList.status === "ready" ? classList.classes : null;
	// A selection that isn't in the loaded list (e.g. a deleted class) counts as no selection
	const selected = classes?.find((c) => c.id === classroomId);
	const ready = canStart(value, classroomId, classes);

	return (
		<form
			class="mx-auto flex h-full max-w-sm flex-col justify-center gap-4 p-6"
			onSubmit={(e) => {
				e.preventDefault();
				if (ready && selected) onStart(value, selected);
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
			<label class="flex flex-col gap-2">
				<span class="text-slate-300">Class</span>
				<select
					value={selected ? selected.id : ""}
					onChange={(e) => setClassroomId(e.currentTarget.value)}
					disabled={!classes || classes.length === 0}
					class="w-full truncate rounded-xl bg-slate-800 px-4 py-3 text-lg outline-none ring-1 ring-slate-600 focus:ring-2 focus:ring-sky-400 disabled:opacity-60"
				>
					<option value="" disabled>
						{classList.status === "loading"
							? "Loading classes…"
							: classes && classes.length === 0
								? "No classes available"
								: "Select a class"}
					</option>
					{classes?.map((c) => (
						<option key={c.id} value={c.id}>
							{c.name}
						</option>
					))}
				</select>
			</label>
			{classList.status === "error" && (
				<div role="alert" class="flex items-center justify-between gap-3 rounded-xl bg-rose-600/20 px-4 py-3 text-sm text-rose-200">
					<span>Couldn't load classes. Check your connection.</span>
					<button type="button" onClick={onRetry} class="shrink-0 rounded-lg bg-rose-600 px-3 py-1.5 font-semibold active:bg-rose-700">
						Retry
					</button>
				</div>
			)}
			{classes && classes.length === 0 && (
				<p class="text-sm text-slate-400">No classes are set up yet. Ask an administrator to add one.</p>
			)}
			<button
				type="submit"
				disabled={!ready}
				class="rounded-xl bg-sky-500 px-6 py-3 text-lg font-semibold disabled:opacity-40 active:bg-sky-600"
			>
				Start scanning
			</button>
		</form>
	);
}
