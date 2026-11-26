-- Migration number: 0001 	 2026-11-23T05:51:43.233Z
CREATE TABLE classroom (
  id   TEXT PRIMARY KEY,
  name TEXT NOT NULL
);

CREATE TABLE student (
  id           TEXT PRIMARY KEY,
  name         TEXT NOT NULL,
  classroom_id TEXT NOT NULL REFERENCES classroom(id),
  active       INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1))
);
CREATE INDEX idx_student_classroom ON student(classroom_id);

CREATE TABLE attendance_record (
  id                     TEXT PRIMARY KEY,
  student_id             TEXT NOT NULL REFERENCES student(id),
  attendance_date        TEXT NOT NULL
    CHECK (attendance_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  student_status         TEXT NOT NULL
    CHECK (student_status IN ('present', 'late', 'absent', 'excused', 'voided')),
  source                 TEXT NOT NULL
    CHECK (source IN ('scan', 'manual')),
  last_updated_by        TEXT NOT NULL,
  last_updated_date_time TEXT NOT NULL,
  UNIQUE (student_id, attendance_date)
);

CREATE TABLE attendance_history (
  id                   TEXT PRIMARY KEY,
  attendance_record_id TEXT NOT NULL REFERENCES attendance_record(id),
  student_status       TEXT NOT NULL,
  source               TEXT NOT NULL,
  recorded_by          TEXT NOT NULL,
  record_date_time     TEXT NOT NULL
);
CREATE INDEX idx_history_record ON attendance_history(attendance_record_id);

CREATE TRIGGER attendance_record_ai
AFTER INSERT ON attendance_record
BEGIN
  INSERT INTO attendance_history
    (id, attendance_record_id, student_status, source, recorded_by, record_date_time)
  VALUES
    (lower(hex(randomblob(16))), NEW.id, NEW.student_status, NEW.source,
     NEW.last_updated_by, NEW.last_updated_date_time);
END;

CREATE TRIGGER attendance_record_au
AFTER UPDATE ON attendance_record
WHEN OLD.student_status IS NOT NEW.student_status OR OLD.source IS NOT NEW.source
BEGIN
  INSERT INTO attendance_history
    (id, attendance_record_id, student_status, source, recorded_by, record_date_time)
  VALUES
    (lower(hex(randomblob(16))), NEW.id, NEW.student_status, NEW.source,
     NEW.last_updated_by, NEW.last_updated_date_time);
END;