// Scanning can start only with a non-blank name and a class that is in the loaded list.
// `classes` is null while the list is loading or failed to load.
export function canStart(name: string, classroomId: string, classes: readonly { id: string }[] | null): boolean {
	if (!name.trim() || !classroomId || !classes) return false;
	return classes.some((c) => c.id === classroomId);
}
