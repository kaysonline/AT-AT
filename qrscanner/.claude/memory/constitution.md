# QR Scanner Constitution

Rules that every spec, plan and code change in this project must follow.
MUST = required. SHOULD = default; a plan may depart from it if it says why.
Lines marked **DECIDE** are open choices. Settle each one, then remove the marker.

## Purpose and scope

A teacher scans a student's QR code with a phone and the student is marked present or tardy.
Single-period language school: each student belongs to exactly one classroom.
Anything outside taking, correcting and exporting attendance needs a spec that justifies it.

## Core principles

### I. Attendance data is trustworthy
- There MUST be at most one attendance record per student per school day.
- Scans MUST be idempotent: a repeat scan returns the existing record unchanged.
- `attendance_record` holds current state; `attendance_history` is the full log.
  History MUST be written by database triggers, never by application code.
- Application code MUST NOT delete attendance records or history. Use the `voided` status.
- The school day MUST come from `localDate()` (America/Denver). Timestamps are stored as UTC ISO 8601.

### II. The server decides
- Every rule MUST be enforced by the API or database. UI checks are for convenience only.
- All request input MUST be validated with Zod (`@hono/zod-validator`) before use.
- SQL MUST use bound parameters. Never build SQL from input strings.

### III. Student privacy
- A student QR code MUST contain only the student id: no name or class.
- Collect and return only the student data a feature needs.
- Real student data MUST NOT appear in the repo, seed files, tests or logs.
- Every `/api/*` route except `/api/ping` MUST require an authenticated user.
  **DECIDE:** Cloudflare Access, or another method. Not enforced in the code today.
- The recorded user SHOULD come from the authenticated identity, not the request body.
  **DECIDE:** today it is the teacher-typed `scannedBy` name.

### IV. Built for a phone in a classroom
- The scanning flow MUST work on a phone browser without installing anything.
- Every scan MUST give a clear success, duplicate or failure result, with a short reason on failure.
- A network or server failure MUST NOT look like a successful scan.
- Sound and vibration SHOULD accompany the visual result, and MUST NOT block scanning if unavailable.

### V. Simple by default
- One Worker, one D1 database, one static UI. New Cloudflare services or runtime
  dependencies MUST be justified in the plan.

## Technology constraints

- TypeScript in strict mode.
- API: Hono on Cloudflare Workers. Database: D1. Validation: Zod.
- UI: Preact, Tailwind CSS, Vite.
- Tests: Vitest with the Cloudflare plugin.
- Follow `CLAUDE.md` for retrieving current Cloudflare documentation.

## Code conventions

- Layout: `src/routes`, `src/services`, `src/schemas`, `src/lib`, `src/middleware`; UI in `ui/src`.
- Business rules MUST live in `src/services`. Routes parse, call and respond.
  Simple read-only queries MAY stay in a route.
- Expected failures MUST use the `AppError` classes. API errors return `{ "error": "message" }`.
- Internal errors MUST NOT expose details to the client.
- JSON fields are camelCase; database columns are snake_case.
- Indentation is tabs, line endings LF (`.editorconfig`).
  **DECIDE:** `.prettierrc` asks for single quotes, but much of the code uses double quotes.

## Database changes

- Schema changes MUST be a new file in `migrations/`. Never edit a migration that has been applied remotely.
- New tables SHOULD use auto-increment integer ids. Existing `classroom` and `student` ids are text.
- Run `wrangler types` after changing bindings.

## Testing

- New or changed behavior MUST have tests under `test/`, mirroring the source path.
- Tests MUST cover the success case and the main failure cases.
- Keep tests focused; no coverage target.

## Spec-driven workflow

1. **Spec** (`_specs/<slug>.md`, from `_specs/template.md`): what and why, no implementation detail.
2. **Clarify**: every open question is answered in the spec before planning starts.
3. **Plan** (`_plans/<slug>.md`): files, approach, tests, verification. Check it against this constitution.
4. **Implement** on the feature branch (`claude/feature/<slug>`).
5. **Verify**. All of these MUST pass before merge:
   - `npx vitest run`
   - `npx tsc -p tsconfig.json`
   - `npm run typecheck:ui`
   - `npm run build:ui` when `ui/` changed, with the rebuilt `public/` committed
   - a manual check on a phone when the scanning flow changed
     (**DECIDE:** how the phone reaches a test build)

If implementation shows the spec is wrong, update the spec first, then the code.
`npm run deploy` is run by a person. Remote migrations are applied before the code that needs them.

## Governance

- This file takes precedence over specs and plans. A conflict is fixed in the plan,
  or by amending this file in its own change.
- Amendments bump the version: major for removing or reversing a rule,
  minor for adding one, patch for wording.

**Version:** 0.1.0 (draft) · **Ratified:** 2016-12-18 · **Last amended:** 2026-12-13
