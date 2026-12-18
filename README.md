# Relay · Distributed Workflow Automation Platform

Build workflows on a visual canvas, run them across background workers, and inspect the path each input took. Relay stores execution state in PostgreSQL so a lost queue message can be recovered without asking the user to submit the workflow again.

[Run locally](#run-locally) · [Try the workflows](#try-the-workflows) · [Architecture](#architecture) · [Development](#development) · [Documentation](#documentation)

![Relay editor with a manual trigger, an order total condition and two connected branches](docs/images/order.png)

_The Order routing template. An order above 50 follows the upper branch. Every other valid numeric total follows the lower branch._

**Project status** · Local development and private hosted preview. The examples below use sample data and require no cloud account or API key. Some tiles in the editor simulate providers. The hosted preview restricts live integrations and schedule changes.

## Run locally

Use Node.js **24.13 or later in the 24.x series**, pnpm **11.9.0**, Git and a running Docker Engine with Compose. On Windows, start Docker Desktop and open PowerShell. If PowerShell cannot run the pnpm script, use `pnpm.cmd` in place of `pnpm`.

### 1. Prepare the database and queue

```sh
git clone https://github.com/BhaaveshPaatil/Distributed-Workflow-Automation-Platform.git
cd Distributed-Workflow-Automation-Platform
pnpm install --frozen-lockfile
pnpm db:up
```

Already cloned the repository? Start at the install command from the project root. The setup creates local configuration in `apps/web/.env.local`, starts PostgreSQL and Valkey, applies migrations and initializes the credential vault. Keep that file private and preserve its keys when reusing local data.

### 2. Start Relay

Open three terminals in the repository root. Leave all three running.

| Terminal | Command        | What it does                                    |
| -------- | -------------- | ----------------------------------------------- |
| 1        | `pnpm api`     | Starts the NestJS API on port 3100              |
| 2        | `pnpm workers` | Starts two workers to dispatch and execute jobs |
| 3        | `pnpm dev`     | Starts the Next.js editor on port 3000          |

Open **[Relay on localhost](http://127.0.0.1:3000/)**. Use the shared demo for the examples. Sign in to a private workspace before managing credentials.

### 3. Stop without deleting your data

Press **Ctrl+C** in each terminal, then stop the local containers.

```sh
docker compose --env-file apps/web/.env.local -f infrastructure/compose.yaml stop
```

To resume, run `pnpm db:up` and restart the three processes. [Docker guide](docs/DOCKER.md)

## Try the workflows

Open **Templates** and search for **order**. Choose a card to open an editable copy. These screenshots show the web application rendered with sample data.

![Relay template search showing Order routing, Parallel order checks, Order summary and HTTP order lookup](docs/images/templates.png)

### 1. Route an order by value

**Goal** · Check which branch runs, then see how Relay distinguishes a skipped branch from a failed dependency.

1. Open **Order routing** and select **Order over 50**. The condition reads `order.total` and compares it with the number `50`.
2. Select **Validate**, then **Save draft**.
3. Choose **Run workflow**, keep **Normal** selected and use the following trigger input.
4. Select **Run test**. Inspect the step results, then choose **View on canvas** to trace the path.

```json
{
  "message": "Hello from Relay",
  "approved": true,
  "order": { "total": 75 }
}
```

![Condition settings with the true path highlighted in green and the Standard path inactive](docs/images/condition.png)

The live preview uses sample input. A saved test runs through the workers. Both Priority and Standard extract the same `message` field, so **check the step states** to see which branch handled the order.

| Change the input and run again       | Order over 50 | Priority  | Standard  |
| ------------------------------------ | ------------- | --------- | --------- |
| Keep `75`                            | True          | Succeeded | Skipped   |
| Change to `50`                       | False         | Skipped   | Succeeded |
| Replace the order with `"order": {}` | Failed        | Blocked   | Blocked   |

The comparison is strictly greater than 50. A missing field is an error. Relay blocks downstream work because it cannot safely choose a branch.

### 2. Combine two independent results

Open **Parallel order checks**. Validate, save and run it with the same input.

![Two paths extract the message and order total before converging on Combine results](docs/images/parallel.png)

| Step                          | Input or operation                                            | Output                     |
| ----------------------------- | ------------------------------------------------------------- | -------------------------- |
| Manual                        | Receives the trigger JSON                                     | Full order object          |
| Read message → Message output | Extracts `message` and passes it through                      | `"Hello from Relay"`       |
| Read total → Total output     | Extracts `order.total` and preserves its number type          | `75`                       |
| Combine results               | Waits for both active paths and collects values in edge order | `["Hello from Relay", 75]` |

The graph expresses independent paths. The current worker implementation executes one step per run at a time. Multiple workers can progress different runs concurrently.

### 3. Fetch an order and build a summary

Open **Order summary**. Leave the HTTP step on the local test server and run the sample input. The final Map reads `message` from the original trigger and `body.order.total` from the HTTP response.

```json
{ "message": "Hello from Relay", "total": 75 }
```

For a failure exercise, open **HTTP order lookup**, choose the timeout example and run again. The request should fail and **Order total** should be blocked. External HTTP reads require an explicit allowlist and can contact real services during tests. [HTTP controls and examples](docs/HTTP.md)

### 4. Trigger a published version from a webhook

Sign in locally and open **Lead capture**. Choose **Save draft → Versions → Publish saved draft → Enable local webhook**. Follow the [signed webhook exercise](docs/WEBHOOKS.md) to send synthetic data. Keep the signing key private. The Sheets and Slack steps in this template are simulations.

Publishing freezes a version. You can edit the draft without changing the definition used by earlier runs. Open **Executions** to inspect activity across workflows, or **Run history** in the editor for a single workflow.

## Architecture

### Local execution

```mermaid
flowchart LR
    UI["Next.js editor"] -->|JSON| API["NestJS API"]
    API -->|Save run and outbox together| DB[("PostgreSQL")]
    DB -->|Eligible work| D["Dispatcher"]
    D --> Q["BullMQ / Valkey"]
    Q --> W1["Worker 1"]
    Q --> W2["Worker 2"]
    W1 -->|Claim and commit| DB
    W2 -->|Claim and commit| DB
```

The dispatcher runs inside the worker processes. PostgreSQL holds the durable state and decides which attempts may run. Valkey carries jobs between processes.

| If this happens                              | How Relay responds                                                                                                                  |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| A queue message disappears                   | The dispatcher can offer unclaimed work again from the PostgreSQL outbox.                                                           |
| A job arrives twice                          | The worker checks the current step state and attempt token before claiming work.                                                    |
| A worker stops during a step                 | A lease limits ownership. A stale attempt cannot overwrite a newer result.                                                          |
| An external write may already have succeeded | Treat the outcome as uncertain and review it before replaying. Queue delivery alone cannot guarantee exactly-once external effects. |

[Follow a job through the queue](docs/QUEUE.md) · [Execution semantics](docs/EXECUTION_MODEL.md) · [Recovery guide](docs/RECOVERY.md)

### Hosted preview

The root [Vercel configuration](vercel.json) groups the Next.js web service and the NestJS API. The web service calls the API through the internal `RELAY_API_URL` binding. The signed QStash callback at `POST /api/qstash/tick` reaches the API directly.

The hosted worker processes bounded batches using PostgreSQL and Upstash Redis. A short retry can complete within the same request. Longer delays or unfinished batches need another wake-up. The protected `GET /api/ready` route reports database and Redis availability. A healthy response alone does not establish that scheduled delivery is active.

## Development

| Path                                     | Responsibility                                                     |
| ---------------------------------------- | ------------------------------------------------------------------ |
| [apps/web](apps/web)                     | Next.js, React Flow editor, templates, credentials and run history |
| [apps/api](apps/api)                     | NestJS endpoints, account and workspace commands, cloud callbacks  |
| [apps/worker](apps/worker)               | Queue consumers, dispatch and bounded cloud execution              |
| [packages/contracts](packages/contracts) | Shared Zod schemas and TypeScript types                            |
| [packages/engine](packages/engine)       | Graph validation, readiness, routing and mapping                   |
| [packages/database](packages/database)   | PostgreSQL migrations, leases, outbox and persistence              |
| [packages/nodes](packages/nodes)         | Node handlers and integrations                                     |
| [infrastructure](infrastructure)         | Docker Compose and local setup                                     |

### Verify changes

```sh
pnpm check
pnpm build
```

The default checks cover type checking, linting, formatting and tests. For the database and queue integration suites, use an isolated local setup with Docker running. The queue recovery test stops a test worker and removes a test job to exercise recovery.

```powershell
pnpm db:up
$env:RELAY_DB_TEST = '1'
$env:RELAY_QUEUE_TEST = '1'
pnpm check
```

### Troubleshooting

| Symptom                                | First check                                                                                     |
| -------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Editor opens but cannot load workflows | Check the API terminal and open the exact local URL above.                                      |
| A run stays queued                     | Check that the workers are running and use `docker ps` to inspect both containers.              |
| pgAdmin shows the wrong database       | Relay uses host port `55432` for PostgreSQL. A separate local installation often uses `5432`.   |
| Only demo credentials appear           | Open your private workspace and check **Credentials**. Hosted preview restrictions still apply. |

## Documentation

- **Using Relay** · [Builder](docs/BUILDER.md) · [Local API and account recovery](docs/API.md) · [Webhooks](docs/WEBHOOKS.md)
- **Engineering** · [Security](docs/SECURITY.md) · [Architecture decisions](docs/adr/README.md) · [Master blueprint](docs/MASTER_BLUEPRINT.md)
- **Project tracking** · [Roadmap](docs/ROADMAP.md) · [Implementation and test log](docs/STATUS.md)
