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
| /api/workspace | previewSchedule          | cron, zone                                               |
| /api/workspace | credentials              | none, owner only                                         |
| /api/workspace | createCredential         | label, secret                                            |
| /api/workspace | replaceCredential        | id, revision, label, secret                              |
| /api/workspace | revokeCredential         | id, revision                                             |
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

## Execution search

The monitor command accepts optional query, workflow, status, from and until fields. Query matches a literal case-insensitive substring of the stored workflow name at execution time or the run UUID. Workflow uses the stable workflow ID. Status accepts Created, Running, Succeeded, Failed, TimedOut or Cancelled. Use ISO UTC timestamps for the inclusive lower and exclusive upper boundaries on creation time. Both supplied bounds must be strictly increasing.

The Executions page converts inclusive local calendar dates to these boundaries. The summary cards count the whole workspace. The Failed card includes timeouts. The Failed option in the status selector matches only failures. Clear filters returns to the first page. Run duration is in milliseconds and each step log contains attempt timing and worker identity.

See [local webhook delivery](WEBHOOKS.md). Authenticated owners use enableHook with workflow id and published version UUID, or disableHook with those fields and the current endpoint UUID. The signing key is returned only at enablement.

## HTTP node settings

Workflow nodes can carry http settings with mode (preview, fixture or public), method, url, timeoutMs, fixture and language. See [HTTP actions](HTTP.md) for limits and output examples.

## Handler versions

Node data accepts an optional integer handlerVersion. Parsed graphs and sanitized exports pin version 1. Unknown step names, unsupported versions and incompatible settings fail validation. HTTP settings are reserved for HTTP actions.

## Map settings

Single value accepts optional sourceId and path. Omitting sourceId uses current input. Omitting path defaults to message and an empty path selects the entire value. Alternatively supply fields, an array of 1 to 12 objects with key, optional sourceId and path. Output keys must be unique, trimmed, safe names up to 48 characters without dots. Paths support up to 128 characters.

## Visual schedules and drafts

Choose Executions > Schedule, select a saved workflow and choose Daily, Weekly, Monthly or Advanced. Preview returns three UTC instants rendered in the chosen time zone. A preview does not create work. Enable replaces the workflow's schedule. Use Disable under Active schedules to stop future runs.

Save a new draft once. Toggle Autosave on for the current editor session. After a 1.5 second pause Relay saves eligible edits with the current revision. Check the save indicator before leaving. A conflict pauses autosave. Preserve your changes separately before reloading a newer version. Publishing and schedule updates remain explicit.

## Local credential manager

Sign in, then open Credentials. Use a non-sensitive name and a synthetic test key of 1 to 4096 printable ASCII characters without spaces. Replace requires a new value. Revoke removes the local encrypted value and is irreversible in Relay. Revoke separately at the provider if needed. Metadata includes id, label, revision, updated and revoked. See [key handling](SECURITY.md) before storing credentials.

## Telegram simulation

Open Templates > Telegram message demo. The Manual trigger supplies sample JSON. Map extracts message. Select Telegram to inspect the simulated output or change the sample chat. Save, run a test and expand Telegram. The result includes simulated=true and delivered=false. Choose Previous step as text for a string or Input message field for an object with a message string. Automatic mode accepts either. The simulation accepts nonblank text up to 4,096 UTF-16 code units.

Optional node data.telegram settings are mode (simulation only), chat (Demo chat or Team updates), source (auto, text or message) and credentialId (workspace UUID reference). Omitting settings uses a demo bot. Private owners can select synthetic keys from Credentials. Preview models the response without verifying the reference. Never put an actual token into trigger input, step names or messages.

## 17 December 2026 | Telegram credential scope and send guard

Credential creation and replacement accept provider general (default) or telegram. Replacement must match the original provider. Lists include provider and usage, a distinct list of draft and version names including test snapshots.

## 17 December 2026 | Telegram delivery review

Signed-in Telegram test runs accept scenario telegramLost. History and monitor steps include optional delivery metadata. Send resolveTelegram with requestId, node and decision confirm or retry. Anonymous review returns 403. Duplicate or unavailable decisions return 409.

## 17 December 2026 | One-time Telegram delivery

A signed-in owner may submit sendTelegram with confirm true, requestId, node, credential, revision, chat (positive numeric string) and exact text. Only successful normal manual Telegram simulations are eligible. 202 means queued. History and monitor expose manual status queued, expired, rejected, limited, uncertain or sent.

## 17 December 2026 | Private chat lookup

Private findTelegramChat accepts a Telegram credential ID (id), revision and relay- prefixed 12-hex code. Returns only chat as a string on a unique match.

## 17 December 2026 | Automatic Telegram schedules

scheduleTelegram extends the one-time request with cron and zone. It requires a signed-in owner, confirm true, a recent successful normal manual run, the exact stored graph and output, an active Telegram key revision and a private numeric chat. An existing enabled schedule must be disabled first. Monitor lists automatic schedules. Disable stops future dispatch.

## 17 December 2026 | Telegram editor actions

Authenticated telegramDestination and saveTelegramDestination read, set or forget the private destination for a saved workflow and Telegram node. runTelegram checks workflowRevision, credential revision, exact chat and text, then starts one live run or configures a schedule when schedule is provided. Progress includes the delivery receipt.

## 18 December 2026 | Telegram message fields

runTelegram schedule accepts optional calendar true. The client substitutes named values before submission. Only date, time and weekday placeholders remain dynamic in an approved calendar schedule.
