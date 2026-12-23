# Plan: Classroom Attendance View

## Context
Spec: `qrscanner/_specs/classroom-attendance-view.md`. Teachers get a roster page for the class they selected. It shows every student's status for a chosen date. It lets them mark students absent and override earlier statuses, but only for today and the previous attendance date.

What the existing code already gives us:
- `attendance_record` has `source IN ('scan','manual')`, `last_updated_by`, `last_updated_date_time` and `UNIQUE (student_id, attendance_date)`. Manual overrides can be an upsert on that row.
- `attendance_history` plus the insert/update triggers already keep every earlier status, which is what the spec's answer on history requires. No new work is needed.
- `student.active` exists. The roster lists active students only.
- `src/lib/dates.ts` `localDate()` gives the school's calendar day (Mountain time). The server decides what "today" is, not the device clock.
- The UI is a single Preact `App` with no router. The selected class and teacher name are in `localStorage`.

No migration is needed.

Answers from the spec's Open Questions:
- "Previous attendance date" is the most recent date before today that has at least one attendance record for an active student in the class. Weekends and holidays are skipped.
- Earlier values must be kept: when a record is overridden, the previous value goes into `attendance_history`. The existing update trigger already does this (see the upsert below), and tests check it.
- Present, tardy and absent can all be set manually.
- No notes or reasons on overrides.
- The page is only reachable for the class selected on the name page.
- The roster is sorted alphabetically by name, then id.

Decided (also added to the spec): the schema also has `excused` and `voided` statuses.
- `excused` is shown as its own label. It cannot be chosen on this page, but it can be overridden with present, tardy or absent. Bulk-absent leaves it unchanged.
- `voided` is treated as not recorded: shown and counted as not recorded, replaced when the teacher sets a status, and replaced by bulk-absent.

## Server

1. **`src/lib/dates.ts`**: add small pure helpers.
   - `isIsoDate(s)`: format and calendar validity (rejects `2026-02-30`).
   - `isEditableDate(date, today, previousDate)`: true if `date === today` or `date === previousDate`. Anything after `today` is false.
2. **New `src/services/roster.service.ts`** (all take `db` and an injectable `now`, like `recordScan`).
   - `getRoster(db, classroomId, date?, now)`:
     - Throws `NotFoundError("Unknown class")` if the class is missing.
     - Defaults `date` to today. Throws a 400-class error for a future date.
     - `previousDate`: `SELECT MAX(attendance_date)` from `attendance_record` joined to active students in the class, where the date is before today.
     - Roster: active students in the class `LEFT JOIN` their record for `date`, ordered by `name COLLATE NOCASE, id`.
     - Returns `{ classroomId, date, today, previousDate, editable, students, summary }`.
       - Each student: `{ id, name, status | null, source | null, lastUpdatedBy | null, lastUpdatedDateTime | null }`. `status` is null when there is no record or the record is `voided`, so both count as not recorded.
       - `summary`: counts of `present`, `tardy`, `absent`, `excused` and `notRecorded`, so the totals are computed in one place and always match the list.
   - `setStatus(db, { classroomId, studentId, date, status, updatedBy }, now)`:
     - Checks the student exists, is active and is in `classroomId`. Otherwise `NotFoundError` or `ConflictError`, as in `recordScan`.
     - Checks the date is editable, using the same `previousDate` query. Otherwise `ConflictError("This date can't be edited")`. This is the server-side lock, so a crafted request cannot change older or future dates.
     - Upserts: `INSERT ... ON CONFLICT (student_id, attendance_date) DO UPDATE SET student_status, source = 'manual', last_updated_by, last_updated_date_time`. One row per student per date, so there are no duplicates. The existing update trigger copies the new status, source, user and time into `attendance_history`, so each earlier value stays on file. The trigger fires only when status or source changes, so re-saving an identical status adds no history.
     - Returns the saved row so the UI shows exactly what was persisted.
   - `markUnrecordedAbsent(db, { classroomId, date, updatedBy }, now)`:
     - Same class and editable-date checks.
     - One `INSERT ... SELECT` of `'absent'`, source `'manual'`, for active class students with no record for `date`, with `ON CONFLICT (student_id, attendance_date) DO UPDATE SET ... WHERE student_status = 'voided'`. Voided records become absent (history is written by the trigger). Every other existing record, including excused and a scan that lands mid-request, is never touched.
     - Returns the number of rows created.
3. **New `src/schemas/roster.schema.ts`** (zod, same `requiredString` style as `scan.schema.ts`).
   - Query: `date` optional, must be `YYYY-MM-DD`.
   - Body for set-status: `status` in `present | tardy | absent`, and `updatedBy` required.
   - Body for bulk-absent: `updatedBy` required.
4. **`src/routes/classes.ts`**: add three routes (keeps the class-scoped URLs together; the roster service holds the logic).
   - `GET /api/classes/:classId/attendance?date=` returns the roster payload. 404 for an unknown class, 400 for a bad or future date.
   - `PUT /api/classes/:classId/attendance/:date/students/:studentId` with `{ status, updatedBy }` returns the saved record. 409 if the date is locked or the student is not in the class.
   - `POST /api/classes/:classId/attendance/:date/absent-unrecorded` with `{ updatedBy }` returns `{ created }`. 409 if the date is locked.
   - Use the existing `zValidator` pattern with the `{ error }` 400 response.

`errorHandler` already maps `AppError` to JSON, so it does not change. If a 400-class error type is needed for a future date, add `BadRequestError` to `src/errors.ts` next to `NotFoundError` and `ConflictError`.

## UI (`ui/src`)

5. **`api.ts`**: add `fetchRoster(classroomId, date?)`, `setStudentStatus(...)` and `markUnrecordedAbsent(...)`, with types for the roster payload. Reads throw on a network or non-OK response (like `fetchClasses`) so the page can offer a retry. Writes return `{ kind: "ok" | "error", message }`, like `postScan`.
6. **New `rosterView.ts`**: pure helpers, easy to unit test.
   - `statusLabel(status)`.
   - `isSwipeRight(dx, dy)`: true for a mostly-horizontal drag to the right of at least 60px, so vertical scrolling is never mistaken for a swipe.
   - `summaryText(summary)` and `allAccountedFor(summary)` (true when `notRecorded === 0`).
   - `canEditDate(payload)`, which reads the server's `editable` flag. The client does not recompute the window.
7. **New `components/Roster.tsx`**: the page.
   - Header: class name, teacher name, and a Back button to scanning.
   - Date picker: a native `<input type="date">` with `max` set to the server's `today`, defaulting to today. The server's `today` replaces the device clock.
   - Summary strip: counts per status, plus a clear "N students not recorded yet" or "All students accounted for" line.
   - Student list: one compact row per student (about 34px): a colored left edge, the name, and the status as short text on the right ("Not recorded" in muted text, so it differs from Absent). For manual records, a small "Manual by <name>" appears under the name only when there is room, as a second line of small text.
   - Editing, shown only when `editable`, per row:
     - Two small icon buttons: a clock for tardy and a circled minus for absent, with accessible labels and `aria-pressed` for the current status. Pressing the button for the current status does nothing and sends no request, so no history entry is written.
     - Swipe right (pointer events, using `isSwipeRight`): sets present. This is the only way to mark present, by decision (no present button, no keyboard alternative). The row follows the finger a short distance with a green "Present" reveal, and snaps back after the save. `touch-action: pan-y` lets vertical scrolling work normally. A press that lands on a button never starts a swipe.
     - Each change saves at once. The row shows the new status after the save, and an inline "Not saved" message appears if it fails, so a status that was not saved is never left on screen. Input on a row is ignored until its save finishes.
     - A one-line hint under the summary: "Swipe right: present · clock: tardy · minus: absent".
   - "Mark all unrecorded absent": enabled only when `notRecorded > 0`, with a confirm step that states the count. It refetches the roster afterward. There is deliberately no "mark everyone present" action.
   - Read-only dates: a banner saying editing is limited to today and the previous attendance date (naming it when one exists), with no edit controls.
   - States: loading, error with Retry, empty roster ("No students in this class"), and a Refresh button to pick up scans from other devices.
   - Layout built for a phone: a single dense column, with rows at least 34px high so the whole row is a tap target, and a list that scrolls.
8. **`app.tsx`**:
   - Add `view: "scan" | "roster"`. Use simple state rather than a router, to keep with the current structure. The page is entered from the scanning header with a new "Roster" button.
   - Show the roster only when a class and name are set. Leaving the scan view unmounts the camera `Scanner`, so the camera is released while on the roster page.
   - Keep `scannedBy` and `classroom` flowing in as props. Reopening the name form still works as today.
9. **Rebuild** with `npm run build:ui`. `public/` is tracked in git, so the built assets belong in the change.

## Tests (`test/`)

- **`test/helpers/db.ts`**: leave as is (class `c1`, active `s1`, inactive `s2`). Add more students and a second class inside the specs.
- **New `lib/dates.spec.ts` additions**: `isIsoDate` and `isEditableDate` cases for today, previous, older and future.
- **New `services/roster.service.spec.ts`** (with a fixed `now`):
  - Roster returns each active student once, with present, tardy, absent and not-recorded states. Inactive students and students from other classes are absent.
  - A student with no record has `status: null`, not "absent". Summary counts match the list.
  - `previousDate` skips dates with no records (a Friday record seen from a Monday).
  - No earlier records means `previousDate` is null and only today is editable.
  - `setStatus` on an unscanned student creates a manual absent record.
  - `setStatus` over a scanned record updates the same row (no duplicate), sets source `manual`, and leaves `attendance_history` with both the scan entry and the manual entry, in order.
  - A second override (absent to present) adds a third history entry, so every earlier value stays on file.
  - `setStatus` is accepted for today and the previous date, and rejected for an older date and a future date.
  - Wrong class or inactive student is rejected.
  - `markUnrecordedAbsent` creates records only for unrecorded students, replaces voided records, and leaves existing records (present, tardy, absent, excused) unchanged.
  - An excused student is returned as `excused` and counted in `summary.excused`; a voided record is returned with `status: null` and counted as not recorded.
  - `setStatus` overrides an excused or voided record with a manual status.
- **New `routes/roster.spec.ts`**: GET returns the payload and 404 for an unknown class. 400 for a malformed or future date. PUT validates `status` and `updatedBy` (400) and returns 409 for a locked date. POST bulk-absent returns the `created` count.
- **New `ui/rosterView.spec.ts`**: `allAccountedFor` and the summary text, plus `isSwipeRight` (right and mostly horizontal, too short, leftward, and vertical scrolls).
- **`routes/scan.spec.ts`**: add one case that a manual absent record makes a later scan return `alreadyScanned: true` with the existing record untouched. This confirms scan behavior is unchanged.

## Verification

1. `npx vitest run`, `npm run typecheck:ui` and `npm run build:ui`.
2. Local data: apply migrations and `seed/seed1.sql` as in `README.md`. Insert attendance rows for a few earlier dates (a recent one, one a week back) with `npx wrangler d1 execute attendance-db --local --command "..."`.
3. Run `npx wrangler dev` and check on a phone-sized viewport:
   - The roster lists all four seeded students. Scan one, then confirm it shows as present and the other three as not recorded.
   - "Mark all unrecorded absent" asks for confirmation, then marks only the three.
   - The tardy and absent buttons persist after a reload and show "Manual by <name>". Swiping right marks present. Pressing the button for the current status adds no history entry (check `attendance_history`). Vertical scrolling on the list does not change any student.
   - Today and the previous attendance date are editable. An older date shows the read-only banner, and a future date cannot be picked.
   - A direct request to `PUT` an older date returns 409.
   - Going offline and changing a status shows an error and reverts the row.
   - The scanner still works after returning from the roster, and a student already marked manually returns `alreadyScanned`.
