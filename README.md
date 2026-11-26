



### Database Tables

```mermaid
erDiagram
    CLASSROOM ||--o{ STUDENT : assigned
    CLASSROOM {
        string id PK
        string name
    }
    STUDENT {
        string id PK
        string name
        string classroomId FK
    }
    STUDENT ||--o{ ATTENDANCE_RECORD : has
    ATTENDANCE_RECORD {
        string id PK
        string studentId FK, UK "unique with attendanceDate"
        date attendanceDate UK "unique with studentId"
        string status
        string source
        string lastUpdatedBy
        datetime lastUpdatedDateTime
    }
    ATTENDANCE_RECORD ||--|{ ATTENDANCE_HISTORY : has
    ATTENDANCE_HISTORY {
        string id PK
        string attendanceRecordId FK
        string status
        string source
        string recordedBy
        datetime recordDateTime
    }
```


## Commands

```
npx wrangler dev
```


```
npx wrangler d1 migrations apply attendance-db --local
```

```
Remove-Item -Recurse -Force .wrangler\state
```

```
npx wrangler d1 execute attendance-db --local --file=./seed/seed1.sql
```


```
npx wrangler d1 execute attendance-db --local --command "SELECT * FROM student"
```


```
npx wrangler d1 execute attendance-db --local --command "INSERT INTO attendance_record (id, student_id, attendance_date, student_status, source, last_updated_by, last_updated_date_time) VALUES ('rec_2', 'stu_k3p9x2', '2026-11-23', 'present', 'scan', 'teacher@school.org', '2026-11-23T16:00:00Z')" 
```