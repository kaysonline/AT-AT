import { useEffect, useRef, useState } from "preact/hooks";
import { type Roster as RosterData, fetchRoster, markUnrecordedAbsent, setStudentStatus } from "../api";
import { allAccountedFor, formatDate, isSwipeRight, statusLabel, summaryText } from "../rosterView";

type Choice = "present" | "tardy" | "absent";
const TEXT: Record<string, string> = {
	present: "text-emerald-300",
	tardy: "text-amber-300",
	absent: "text-rose-300",
	excused: "text-sky-300",
};
const EDGE: Record<string, string> = {
	present: "border-emerald-400",
	tardy: "border-amber-400",
	absent: "border-rose-500",
	excused: "border-sky-400",
};

type State = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; data: RosterData };

export function Roster({
	classroomId,
	className,
	teacher,
	onBack,
}: {
	classroomId: string;
	className: string;
	teacher: string;
	onBack: () => void;
}) {
	const [date, setDate] = useState<string | undefined>(undefined); // undefined = today
	const [state, setState] = useState<State>({ status: "loading" });
	const [saveError, setSaveError] = useState<string | null>(null);
	const [saving, setSaving] = useState<Set<string>>(new Set());
	const [confirming, setConfirming] = useState(false);
	const [bulkBusy, setBulkBusy] = useState(false);
	const seq = useRef(0);

	async function load(d = date, quiet = false) {
		const n = ++seq.current;
		if (!quiet) setState({ status: "loading" });
		setSaveError(null);
		try {
			const data = await fetchRoster(classroomId, d);
			if (n === seq.current) setState({ status: "ready", data });
		} catch (e) {
			if (n === seq.current) setState({ status: "error", message: e instanceof Error ? e.message : "Couldn't load" });
		}
	}

	useEffect(() => {
		setConfirming(false);
		load(date);
	}, [date, classroomId]);

	async function change(studentId: string, status: Choice) {
		if (state.status !== "ready") return;
		const { data } = state;
		// Same status again: nothing to save, and no new attendance_history entry
		if (data.students.find((x) => x.id === studentId)?.status === status) return;
		setSaveError(null);
		setSaving((s) => new Set(s).add(studentId));
		const out = await setStudentStatus(classroomId, data.date, studentId, status, teacher);
		setSaving((s) => {
			const next = new Set(s);
			next.delete(studentId);
			return next;
		});
		if (out.kind === "error") {
			setSaveError(out.message);
			return;
		}
		// Re-read so counts and every other row reflect what is actually saved
		await load(data.date, true);
	}

	async function markAllAbsent() {
		if (state.status !== "ready") return;
		setBulkBusy(true);
		setSaveError(null);
		const out = await markUnrecordedAbsent(classroomId, state.data.date, teacher);
		setBulkBusy(false);
		setConfirming(false);
		if (out.kind === "error") setSaveError(out.message);
		await load(state.data.date, true);
	}

	const data = state.status === "ready" ? state.data : null;

	return (
		<div class="flex h-full flex-col pt-[env(safe-area-inset-top)]">
			<header class="flex items-center gap-3 border-b border-slate-700 px-4 py-3">
				<button type="button" onClick={onBack} class="rounded-lg bg-slate-700 px-3 py-2 text-sm font-semibold active:bg-slate-600">
					‹ Scan
				</button>
				<div class="min-w-0 flex-1">
					<p class="truncate font-medium">{className}</p>
					<p class="truncate text-xs text-slate-400">Roster · {teacher}</p>
				</div>
				<button
					type="button"
					onClick={() => load(date)}
					class="rounded-lg bg-slate-700 px-3 py-2 text-sm font-semibold active:bg-slate-600"
				>
					Refresh
				</button>
			</header>

			<main class="min-h-0 flex-1 overflow-y-auto p-4">
				<label class="flex flex-col gap-1">
					<span class="text-sm text-slate-300">Date</span>
					<input
						type="date"
						value={data?.date ?? date ?? ""}
						max={data?.today}
						onChange={(e) => {
							const v = e.currentTarget.value;
							if (v) setDate(data && v === data.today ? undefined : v);
						}}
						class="rounded-xl bg-slate-800 px-4 py-3 text-lg outline-none ring-1 ring-slate-600 focus:ring-2 focus:ring-sky-400"
					/>
				</label>

				{state.status === "loading" && <p class="mt-6 text-slate-300">Loading…</p>}

				{state.status === "error" && (
					<div role="alert" class="mt-4 flex items-center justify-between gap-3 rounded-xl bg-rose-600/20 px-4 py-3 text-sm text-rose-200">
						<span>{state.message}</span>
						<button type="button" onClick={() => load(date)} class="shrink-0 rounded-lg bg-rose-600 px-3 py-1.5 font-semibold active:bg-rose-700">
							Retry
						</button>
					</div>
				)}

				{data && (
					<>
						<section class="mt-4 rounded-xl bg-slate-800 p-4">
							<p class={`font-semibold ${allAccountedFor(data.summary) && data.students.length ? "text-emerald-300" : "text-amber-300"}`}>
								{formatDate(data.date)} · {summaryText(data.summary)}
							</p>
							<dl class="mt-2 grid grid-cols-5 gap-1 text-center text-xs text-slate-300">
								{(
									[
										["Present", data.summary.present],
										["Tardy", data.summary.tardy],
										["Absent", data.summary.absent],
										["Excused", data.summary.excused],
										["Not rec.", data.summary.notRecorded],
									] as const
								).map(([label, n]) => (
									<div key={label}>
										<dd class="text-lg font-bold text-slate-100">{n}</dd>
										<dt>{label}</dt>
									</div>
								))}
							</dl>
						</section>

						{!data.editable && (
							<p class="mt-3 rounded-xl bg-slate-800 px-4 py-3 text-sm text-slate-300">
								Read-only: attendance can only be changed for today
								{data.previousDate ? ` and the previous attendance date (${formatDate(data.previousDate)})` : ""}.
							</p>
						)}

						{data.editable && data.students.length > 0 && (
							<p class="mt-3 text-xs text-slate-400">Swipe a row right: present · clock: tardy · minus: absent</p>
						)}

						{saveError && (
							<p role="alert" class="mt-3 rounded-xl bg-rose-600/20 px-4 py-3 text-sm text-rose-200">
								Not saved: {saveError}
							</p>
						)}

						{data.editable && data.summary.notRecorded > 0 && (
							<div class="mt-3">
								{confirming ? (
									<div class="rounded-xl bg-slate-800 p-4">
										<p class="text-sm">
											Mark {data.summary.notRecorded} student{data.summary.notRecorded === 1 ? "" : "s"} absent for{" "}
											{formatDate(data.date)}?
										</p>
										<div class="mt-3 flex gap-3">
											<button
												type="button"
												disabled={bulkBusy}
												onClick={markAllAbsent}
												class="flex-1 rounded-xl bg-rose-600 py-3 font-semibold disabled:opacity-40 active:bg-rose-700"
											>
												Yes
											</button>
											<button
												type="button"
												disabled={bulkBusy}
												onClick={() => setConfirming(false)}
												class="flex-1 rounded-xl bg-slate-700 py-3 font-semibold active:bg-slate-600"
											>
												No
											</button>
										</div>
									</div>
								) : (
									<button
										type="button"
										onClick={() => setConfirming(true)}
										class="w-full rounded-xl bg-slate-700 py-3 font-semibold active:bg-slate-600"
									>
										Mark all unrecorded absent
									</button>
								)}
							</div>
						)}

						{data.students.length === 0 ? (
							<p class="mt-6 text-slate-300">No students in this class.</p>
						) : (
							<ul class="mt-3 overflow-hidden rounded-xl border border-slate-700 pb-0">
								{data.students.map((s) => (
									<StudentRow
										key={s.id}
										student={s}
										editable={data.editable}
										busy={saving.has(s.id)}
										onSet={(status) => change(s.id, status)}
									/>
								))}
							</ul>
						)}
					</>
				)}
			</main>
		</div>
	);
}

function StudentRow({
	student: s,
	editable,
	busy,
	onSet,
}: {
	student: RosterData["students"][number];
	editable: boolean;
	busy: boolean;
	onSet: (status: Choice) => void;
}) {
	const fg = useRef<HTMLDivElement>(null);
	const drag = useRef<{ x: number; y: number; dx: number; dy: number } | null>(null);
	const [dragging, setDragging] = useState(false);

	function move(e: PointerEvent) {
		const d = drag.current;
		if (!d || !fg.current) return;
		const dx = e.clientX - d.x;
		const dy = e.clientY - d.y;
		// Follow the finger only for a mostly-horizontal rightward drag
		d.dx = Math.abs(dx) > Math.abs(dy) * 1.5 ? Math.max(0, Math.min(dx, 140)) : 0;
		fg.current.style.transform = d.dx ? `translateX(${d.dx}px)` : "";
		d.dy = dy;
	}

	function end() {
		const d = drag.current;
		drag.current = null;
		setDragging(false);
		if (fg.current) fg.current.style.transform = "";
		if (d && !busy && isSwipeRight(d.dx, d.dy)) onSet("present");
	}

	const status = s.status;
	return (
		<li class="relative overflow-hidden border-b border-slate-700 bg-emerald-600 last:border-b-0">
			<div class="absolute inset-0 flex items-center pl-4 text-sm font-semibold">✓ Present</div>
			<div
				ref={fg}
				onPointerDown={(e) => {
					if (!editable || busy || (e.target as HTMLElement).closest("button")) return;
					drag.current = { x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
					setDragging(true);
					e.currentTarget.setPointerCapture(e.pointerId);
				}}
				onPointerMove={move}
				onPointerUp={end}
				onPointerCancel={() => {
					drag.current = null;
					setDragging(false);
					if (fg.current) fg.current.style.transform = "";
				}}
				style={{ touchAction: "pan-y" }}
				class={`relative flex min-h-11 select-none items-center gap-2 border-l-4 bg-slate-800 py-1 pl-3 pr-2 ${
					status ? EDGE[status] : "border-transparent"
				} ${dragging ? "" : "transition-transform"}`}
			>
				<div class="min-w-0 flex-1">
					<p class="truncate text-sm font-medium">{s.name}</p>
					{s.source === "manual" && s.lastUpdatedBy && (
						<p class="truncate text-[11px] leading-tight text-slate-400">Manual by {s.lastUpdatedBy}</p>
					)}
				</div>
				<span class={`w-20 shrink-0 text-right text-xs ${status ? TEXT[status] : "text-slate-400"}`}>
					{statusLabel(status)}
				</span>
				{editable && (
					<>
						<IconButton label={`Mark ${s.name} tardy`} on={status === "tardy"} onColor="bg-amber-400 text-slate-900" disabled={busy} onClick={() => onSet("tardy")}>
							<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
								<circle cx="12" cy="12" r="9" />
								<path d="M12 7v5l3 2" />
							</svg>
						</IconButton>
						<IconButton label={`Mark ${s.name} absent`} on={status === "absent"} onColor="bg-rose-600 text-white" disabled={busy} onClick={() => onSet("absent")}>
							<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
								<circle cx="12" cy="12" r="9" />
								<path d="M8 12h8" />
							</svg>
						</IconButton>
					</>
				)}
			</div>
		</li>
	);
}

function IconButton({
	label,
	on,
	onColor,
	disabled,
	onClick,
	children,
}: {
	label: string;
	on: boolean;
	onColor: string;
	disabled: boolean;
	onClick: () => void;
	children: preact.ComponentChildren;
}) {
	return (
		<button
			type="button"
			aria-label={label}
			aria-pressed={on}
			disabled={disabled}
			onClick={onClick}
			class={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg disabled:opacity-50 ${on ? onColor : "bg-slate-700 active:bg-slate-600"}`}
		>
			{children}
		</button>
	);
}
