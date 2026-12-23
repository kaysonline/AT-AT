export type ScanResponse = {
	alreadyScanned: boolean;
	student: { id: string; name: string };
	record: {
		id: number;
		attendanceDate: string;
		status: string;
		source: string;
		lastUpdatedBy: string;
		lastUpdatedDateTime: string;
	};
};

export type ScanOutcome =
	| { kind: "ok"; data: ScanResponse }
	| { kind: "error"; message: string; network?: boolean };

export type Classroom = { id: string; name: string };

// Throws on network errors and non-OK responses so the caller can show a retry
export async function fetchClasses(): Promise<Classroom[]> {
	const res = await fetch("/api/classes");
	if (!res.ok) throw new Error(`Request failed (${res.status})`);
	const json = (await res.json()) as { classes: Classroom[] };
	return json.classes;
}

export async function postScan(body: {
	studentId: string;
	scannedBy: string;
	classroomId: string;
	tardy: boolean;
}): Promise<ScanOutcome> {
	let res: Response;
	try {
		res = await fetch("/api/scan", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(body),
		});
	} catch {
		return { kind: "error", message: "Can't reach the server. Check your connection.", network: true };
	}
	const json = (await res.json().catch(() => null)) as (Partial<ScanResponse> & { error?: string }) | null;
	if (!res.ok) return { kind: "error", message: json?.error ?? `Request failed (${res.status})` };
	return { kind: "ok", data: json as ScanResponse };
}

export type RosterStudent = {
	id: string;
	name: string;
	// null = not recorded
	status: string | null;
	source: string | null;
	lastUpdatedBy: string | null;
	lastUpdatedDateTime: string | null;
};

export type RosterSummary = { present: number; tardy: number; absent: number; excused: number; notRecorded: number };

export type Roster = {
	classroomId: string;
	date: string;
	today: string;
	previousDate: string | null;
	editable: boolean;
	students: RosterStudent[];
	summary: RosterSummary;
};

export type WriteOutcome<T = unknown> = { kind: "ok"; data: T } | { kind: "error"; message: string };

// Throws on network errors and non-OK responses so the page can show a retry
export async function fetchRoster(classroomId: string, date?: string): Promise<Roster> {
	const qs = date ? `?date=${encodeURIComponent(date)}` : "";
	const res = await fetch(`/api/classes/${encodeURIComponent(classroomId)}/attendance${qs}`);
	if (!res.ok) {
		const json = (await res.json().catch(() => null)) as { error?: string } | null;
		throw new Error(json?.error ?? `Request failed (${res.status})`);
	}
	return (await res.json()) as Roster;
}

async function write<T>(url: string, method: string, body: unknown): Promise<WriteOutcome<T>> {
	let res: Response;
	try {
		res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
	} catch {
		return { kind: "error", message: "Can't reach the server. Check your connection." };
	}
	const json = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
	if (!res.ok) return { kind: "error", message: json?.error ?? `Request failed (${res.status})` };
	return { kind: "ok", data: json as T };
}

export function setStudentStatus(
	classroomId: string,
	date: string,
	studentId: string,
	status: "present" | "tardy" | "absent",
	updatedBy: string,
) {
	return write<{
		record: { status: string; source: string; lastUpdatedBy: string; lastUpdatedDateTime: string };
	}>(
		`/api/classes/${encodeURIComponent(classroomId)}/attendance/${date}/students/${encodeURIComponent(studentId)}`,
		"PUT",
		{ status, updatedBy },
	);
}

export function markUnrecordedAbsent(classroomId: string, date: string, updatedBy: string) {
	return write<{ created: number }>(
		`/api/classes/${encodeURIComponent(classroomId)}/attendance/${date}/absent-unrecorded`,
		"POST",
		{ updatedBy },
	);
}
