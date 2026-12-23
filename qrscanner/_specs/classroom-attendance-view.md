# Spec for Classroom Attendance View

branch: claude/feature/classroom-attendance-view

## Summary

A new page lets a teacher see the attendance status of every student in a class for a chosen date. Scanning only records attendance for students whose QR code was scanned, so this page lets the teacher confirm that everyone was accounted for, mark absent the students who were not in the class, and manually override previously recorded attendance. Overrides are allowed only for today and the previous attendance date. A date picker lets the teacher choose which date to view.

## Functional Requirements

- A new page shows the roster of the selected class, listing every student enrolled in that class, with each student's attendance status for the selected date.
- The class shown is the class the teacher selected on the name entry page, and the page is reachable from the scanning screen and back again.
- The page displays the selected class, the selected date, and the teacher's name.
- Each student shows one of these statuses for the selected date: present, tardy, absent, excused, or not recorded (no attendance taken yet).
- An excused status can only come from existing data; it is shown as its own label and cannot be chosen on this page, but a teacher can override it with present, tardy, or absent.
- A record that has been voided is treated as not recorded: it is shown as not recorded, counted as not recorded, and is replaced when the teacher marks the student.
- Students with no attendance record for the date are clearly distinguished from students explicitly marked absent, so the teacher can see who has not been accounted for.
- A summary at the top shows counts per status (present, tardy, absent, excused, not recorded) and makes it obvious when attendance has not been taken for every student.
- A date picker lets the teacher choose the date to view. It defaults to the current date.
- Past dates beyond the previous attendance date can be viewed but are read-only. Future dates cannot be selected.
- For today and the previous attendance date, the teacher can change any student's status: mark a student absent, present, or tardy, including overriding a status recorded by scanning or by an earlier manual change.
- Each student is a single compact row showing the name and current status, so a whole class fits on a phone screen with little scrolling.
- Each row has two small icon buttons: one marks the student tardy and one marks the student absent. Pressing the button for the status a student already has changes nothing and saves nothing.
- Swiping a row to the right marks that student present. Swiping is the only way to mark present; there is no present button and no keyboard alternative. Vertical scrolling and short or mostly vertical drags must not be mistaken for a swipe.
- Every button press or swipe saves immediately and the row shows the saved status; there is no separate save step.
- Only real changes are saved, so earlier values are not repeatedly added to the attendance history.
- The previous attendance date is the most recent earlier date on which attendance exists for the class, not simply yesterday, so weekends and holidays do not lock out corrections.
- Students not scanned can be marked absent individually. A single action to mark all "not recorded" students absent at once is available, with a confirmation step. There is no equivalent action to mark everyone present.
- Changes are saved to the database and are visible immediately on the page and to the scanning flow for that date.
- Manual changes record who made them (the teacher's name) and when, and are distinguishable from scanned records.
- Read-only dates show a clear indication that editing is not allowed and why.
- The page is usable on a phone screen.

## Possible Edge Cases

- The class has no enrolled students: the page tells the teacher there are no students to show.
- The roster or attendance data is still loading or fails to load: the teacher sees a clear message and can retry.
- A save fails (offline or server error): the status shown reverts or flags the failure, and the teacher can retry; the page never shows a status that was not saved.
- Attendance is scanned on another device while the page is open: the teacher can refresh to see the latest state, and a stale edit does not silently hide a newer scan.
- The date rolls over to the next day while the page is open: the editable window updates accordingly.
- No previous attendance date exists for the class: only today is editable.
- A student has more than one attendance record for the same date: the page shows the single effective status and an override updates it rather than creating conflicting entries.
- A student was scanned as present and the teacher marks them absent (or the reverse): the override replaces the earlier status.
- A student who is not enrolled in the class but has a record for that date: the page shows enrolled students only.
- A very large class: the list stays usable and scannable on a small screen.
- A teacher attempts to edit a read-only date through any means: the change is rejected.

## Acceptance Criteria

- Every student enrolled in the selected class appears exactly once for the selected date, with the correct status.
- Students with no record show as not recorded, not as absent.
- The summary counts match the listed statuses.
- Today is selected by default, and future dates cannot be chosen.
- On today and the previous attendance date, a teacher can mark a student absent, present, or tardy, and the change persists after reloading the page.
- The tardy and absent buttons on a row set that status; swiping the row right sets present; present can be set no other way.
- Pressing the button for a student's current status does not save or add a history entry.
- Each student takes one compact row, and the page offers no "mark everyone present" action.
- On any other past date, the page shows attendance but no editing is possible, and the server rejects attempts to change it.
- Marking all unrecorded students absent affects only students shown as not recorded (no record or a voided record) for that date, leaves excused and all other statuses unchanged, and happens only after confirmation.
- Excused students are shown as excused, and voided records are shown as not recorded.
- Manual changes show who made them and can be told apart from scanned records.
- Scanning and tardy mode continue to behave as they do today, and scanned attendance appears on this page.

## Open Questions

- Should "previous attendance date" mean the most recent earlier date with attendance for the class, or strictly the previous calendar day? This spec assumes the most recent earlier date with attendance. - It is the most recent earlier date with attendance
- Should a manually overridden record keep a history of earlier values, or just the latest value with who and when? This spec assumes only the latest value with who and when. - If there was an earlier value for a record it should also be in the attendance_hitory table.
- Should tardy be settable manually, or only present and absent? This spec assumes all three. - Yes all three
- Should the teacher be able to add a note or reason with an override? This spec assumes not. - Correct
- Should the page be reachable by any teacher for any class, or only for the class selected on the name entry page? This spec assumes only the selected class. - Correct
- Should the roster be sorted alphabetically by student name? Alphabetical order is the suggested default. - Yes
- How should a teacher mark attendance quickly, and which gesture marks present? Compact rows with small icon buttons for tardy and absent; swipe right marks present, and swiping is the only way to mark present (no keyboard alternative). Tap-to-cycle was rejected because cycling would fill attendance_history with unnecessary records. There is no "mark everyone present" action, only the existing mark-all-unrecorded-absent action.

## Testing Guidelines

Create a test file(s) in the ./test folder for the new feature, and create meaningful tests for the following cases, without going too heavy:

- The class roster for a date returns every enrolled student exactly once, with present, tardy, absent, or not recorded status.
- A student with no record is reported as not recorded rather than absent.
- Marking a student absent who was not scanned creates a record for that date.
- Setting the status a student already has adds no new history entry.
- A swipe marks a student present, replacing any earlier status.
- Overriding a scanned status replaces it rather than creating a duplicate record.
- Edits are accepted for today and the previous attendance date, and rejected for older dates and future dates.
- The previous attendance date skips dates with no attendance, such as weekends.
- Marking all unrecorded students absent leaves existing records unchanged, including excused, and replaces voided records.
- An excused student is shown as excused and a voided record is shown as not recorded.
