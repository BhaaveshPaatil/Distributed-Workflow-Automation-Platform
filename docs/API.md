# Relay local API

Use PowerShell from the repository root. Start Docker Desktop and run `pnpm db:up`. In three separate terminals run `pnpm api`, `pnpm workers` and `pnpm dev`. Leave them open. Visit http://127.0.0.1:3000. The browser talks to Next.js on port 3000. Its two handlers forward JSON to NestJS on 127.0.0.1 port 3100. NestJS makes the database calls. The workers continue to use PostgreSQL and Valkey independently.

## Recover a local account

Only the trusted developer who controls the local installation should perform this operation. In a private fourth terminal run `pnpm recovery`. Enter the account email. Copy the displayed code into **Sign in or register → Forgot password?** and choose a new password of 12 to 128 characters. Sign in again. Close the terminal and clear the clipboard. Never send the code to anyone.

Issuing a replacement invalidates the previous code. Each code lasts 15 minutes. No email is sent. Anyone with access to the local operator command can reset any local account, so keep this installation private.

## Preview endpoints

Both endpoints use POST with application/json and require the matching browser Origin. The account cookie is HttpOnly. Callers should obtain the current workspace from who and pass it as X-Relay-Workspace on workspace requests. A stale selection returns HTTP 409. The server determines ownership from the session. Guests share local-preview.

| Path           | JSON action              | Other fields                                             |
| -------------- | ------------------------ | -------------------------------------------------------- |
| /api/account   | who, logout              | none                                                     |
| /api/account   | login, register          | email, password                                          |
| /api/account   | reset                    | code, password                                           |
| /api/workspace | load, save               | seed for load or draft for save                          |
| /api/workspace | run                      | id, requestId, graph, raw, optional scenario and timeout |
| /api/workspace | progress, cancel, review | requestId                                                |
| /api/workspace | history                  | id, offset                                               |
| /api/workspace | monitor                  | filter, offset                                           |
| /api/workspace | schedule                 | id, revision, graph, cron, zone                          |
| /api/workspace | disable                  | id                                                       |
| /api/workspace | workers                  | none                                                     |

See packages/contracts/index.ts for validated shapes. Run returns HTTP 202 and a requestId. Account mutations return an ok flag. Invalid requests return 400, failed authentication 401, rejected origins 403, oversized input 413 and unavailable dependencies 503. Use synthetic inputs only. Run `node infrastructure/verify-preview.mjs` to exercise both endpoints against running services.

## Account settings and sharing

Open [the OpenAPI 3.1 document](http://127.0.0.1:3000/api/openapi) while the web server runs. The request shapes are generated from the same Zod contracts as NestJS. Success responses use broad JSON types in this preview.

Sign in and select Account settings. Save a display name and workspace name. A second registered user can select their account ID there and share it with you privately. Paste that ID under Member account ID. Choosing Add read-only member grants access immediately. The member can reopen settings and expand Shared with me. Choose Remove to revoke future reads.

Each of these POST /api/account actions requires the current session and the caller's own workspace from who.

| Action   | Additional fields | Effect                                      |
| -------- | ----------------- | ------------------------------------------- |
| settings | none              | Fetch profile, members and shared summaries |
| profile  | display, name     | Update both names, each 1 to 60 characters  |
| grant    | member            | Add a different registered account by UUID  |
| revoke   | member            | Remove that account's access                |

Successful responses include id, display, name, members and shared. The latter lists workspace IDs, workspace names and active workflow summaries. A missing cookie returns 401. Ownership failures and invalid grants return 403.

## Workflow versions

Save a valid draft with a graph and open Versions. Publish saved draft creates an immutable local snapshot. Test a version with sample JSON and inspect Run history. Restore to editor loads its name and graph without changing stored data. Save the draft and publish again to create a new version. Existing schedules retain their own snapshots.

Use POST /api/workspace with the workflow id and one of these actions.

| Action      | Additional fields                             | Result                                             |
| ----------- | --------------------------------------------- | -------------------------------------------------- |
| publish     | revision                                      | Version id and publication number                  |
| versions    | offset                                        | Ten summaries plus a possible next-page marker row |
| version     | version UUID                                  | Saved name and graph                               |
| testVersion | version UUID, requestId UUID, raw JSON string | 202 with requestId                                 |

Use Templates then Import JSON to try [the sample graph](example-workflow.json). Export template is in the saved workflow menu. The file contains layout, step types and links. Reconfigure labels and paths before use. No local history or credentials are transferred.

## Dashboard

Send dashboard to /api/workspace with days equal to 7 or 30. Days are UTC calendar dates including today. The response contains one row per day, including empty dates, and the five latest executions in that period. The graph counts runs by start date. Success rate divides successes by successes plus failures and timeouts. Cancelled and active runs are excluded from this rate. No completed outcomes displays a dash.

The statuses action returns the latest published number, schedule flag and most recent run state for each current workflow. A publication badge indicates an existing version even if the draft has newer edits. An enabled schedule takes badge priority. Both views refresh every 15 seconds while visible.
