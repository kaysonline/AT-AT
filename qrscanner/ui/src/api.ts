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
