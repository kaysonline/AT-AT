# Plan: Class Selection Dropdown

## Context
Spec: `qrscanner/_specs/class-selection-dropdown.md`. The name page currently collects only the teacher's name. The teacher must now also pick a class from the database, and scans of students outside that class must be rejected.

Answers from the spec's Open Questions:
- Reject students who are not in the selected class.
- Do not store the class on attendance records.
- Show the class on the scanning screen.
- List classes alphabetically, and never auto-select.

No migration is needed: `classroom` and `student.classroom_id` already exist.

## Server

1. **New `src/routes/classes.ts`**, mounted in `src/index.ts` as `/api/classes` (same pattern as `src/routes/ping.ts` and `students.ts`).
   - `GET /` returns `{ classes: [{ id, name }] }`, using `SELECT id, name FROM classroom ORDER BY name COLLATE NOCASE, id`.
2. **`src/schemas/scan.schema.ts`**: add `classroomId: requiredString("classroomId")`.
3. **`src/services/attendance.service.ts`** (`recordScan`): also select `classroom_id`. After the existing unknown and inactive checks, throw `ConflictError("Student is not in this class")` (from `src/errors.ts`) on a mismatch.
   - The check runs before the insert, so nothing is written, including for a student already checked in today.
   - `classroomId` is sent with each scan only to validate it. It is not stored.
   - It is required, so an already-open old page gets "classroomId is required" until reloaded.

`errorHandler` and `ResultCard` already display the rejection, so neither changes.

## UI (`ui/src`)

4. **`api.ts`**: add `fetchClasses()`, which throws on a network error or non-OK response. Add `classroomId` to the `postScan` body.
5. **New `canStart.ts`**: a pure function, `canStart(name, classroomId, classes)`, true only if the trimmed name is non-empty and `classroomId` is in `classes`. This one rule covers loading, a failed load, an empty list and a stale saved class.
6. **`app.tsx`**:
   - State: keep the selected class as `{ id, name }` in `localStorage` under `classroom`, so the header can show it immediately after a reload. Treat unreadable values as unset.
   - Start on the form if either the name or the class is missing.
   - Load the class list in `App` on mount and whenever the form opens, tracking loading, error and ready, with a retry.
   - Once loaded, if the saved class is missing, clear it and show the form. Otherwise refresh its saved name.
   - If the check fails while on the scanning screen, stay there. The server still validates each scan.
   - Add `classroomId` to the `live` ref so the scan callback sends the current value.
   - `NameForm`: add a native `<select>`, styled like the name input, with a disabled "Select a class" placeholder.
     - Show "Loading classes…", an error with a Retry button, or "No classes available" as appropriate.
     - Use `canStart` for both the button's `disabled` state and the submit handler, so keyboard submit follows the same rule.
     - Prefill the name and class.
   - Header: show the class name with the teacher's name, truncated if long. Tapping it still reopens the form.
7. **Rebuild** with `npm run build:ui`. `public/` is tracked in git, so the new built assets belong in the change.

## Tests (`test/`)

- **`helpers/db.ts`**: no change needed (it seeds class `c1`).
- **New `routes/classes.spec.ts`**: returns every class once, sorted, including duplicate names. Returns an empty list when there are none (delete students first because of the foreign key).
- **New `ui/canStart.spec.ts`**: name only, class only, neither, both, whitespace-only name, and a class not in the list.
- **`routes/scan.spec.ts` and `services/attendance.service.spec.ts`**: pass `classroomId: "c1"` in existing calls. Add cases for a wrong class (409, no record written) and a missing `classroomId` (400).

## Verification

1. `npx vitest run`, `npm run typecheck:ui` and `npm run build:ui`.
2. Local data: apply migrations and `seed/seed1.sql` as in `README.md`. Add a second class to the local database only, with `npx wrangler d1 execute attendance-db --local --command "INSERT INTO classroom (id, name) VALUES ('cls_2','Another Class')"`.
3. Run `npx wrangler dev` and check:
   - The button enables only with both fields filled.
   - The name and class survive a reload.
   - With only `scannedBy` saved, the form appears with the name prefilled.
   - A `cls_1` student scanned under "Another Class" is rejected, and accepted under "Demo Class". Test with a QR code from `/api/students/stu_k3p9x2/qr`.
