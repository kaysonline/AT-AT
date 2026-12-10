## Introduction
This is an application using `Hono` Framework & `Typescript`. The application has a qr scanner which will be used to mark student's attendance.
The application will be opened in a cellphone and scan the code using cellphone camera. The client side application will make `API` calls to the server side to track the attendance and persist in a database.
This project uses [Cloudflare workers](https://developers.cloudflare.com/workers/) with D1 database.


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
        int id PK "auto increment"
        string studentId FK, UK "unique with attendanceDate"
        date attendanceDate UK "unique with studentId"
        string status
        string source
        string lastUpdatedBy
        datetime lastUpdatedDateTime
    }
    ATTENDANCE_RECORD ||--|{ ATTENDANCE_HISTORY : has
    ATTENDANCE_HISTORY {
        int id PK "auto increment"
        int attendanceRecordId FK
        string status
        string source
        string recordedBy
        datetime recordDateTime
    }
```
#### Seed test data in student table

| id | name | classroom_id | active |
|----|------|--------------|--------|
| stu_k3p9x2 | Rohan Gavaskar | cls_1 | 1 |
| stu_m8q4v7 | Meera Nair | cls_1 | 1 |
| stu_t5w2n6 | Arvindh Krishna | cls_1 | 1 |
| stu_t5w2n7 | Karishma Goyal | cls_1 | 1 |

## Commands

- To run application locally:
    ```
    npx wrangler dev
    ```
- To run unit tests:
    ```
    npx vitest run
    ```
- To run database migration locally:
    ```
    npx wrangler d1 migrations apply attendance-db --local
    ```
- To delete the local database before running migration again:
    ```
    Remove-Item -Recurse -Force .wrangler\state
    ```
- To run seed script to populate seed data:
    ```
    npx wrangler d1 execute attendance-db --local --file=./seed/seed1.sql
    ```
- To select all rows from local `student` table:
    ```
    npx wrangler d1 execute attendance-db --local --command "SELECT * FROM student"
    ```
- Insert in to `attendance_record` to test trigger:
    ```
    npx wrangler d1 execute attendance-db --local --command "INSERT INTO attendance_record (student_id, attendance_date, student_status, source, last_updated_by, last_updated_date_time) VALUES ('stu_k3p9x2', '2026-11-23', 'present', 'scan', 'teacher@school.org', '2026-11-23T16:00:00Z')" 
    ```