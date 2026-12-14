# Follow a job through Relay

## Start the local project

Open Docker Desktop. Use PowerShell in the repository root. The first two commands start the containers and the website.

```powershell
pnpm.cmd db:up
pnpm.cmd dev
```

In a second terminal run `pnpm.cmd workers` to start two independent Node processes. Use `pnpm.cmd worker` instead for just one. Avoid starting extra pairs if two workers already appear in Run history.

## Find the parts

| Component  | Where to see it                                       | Responsibility                                                |
| ---------- | ----------------------------------------------------- | ------------------------------------------------------------- |
| PostgreSQL | Docker Desktop → Containers → relay-preview → db-1    | Remembers runs, dependencies, attempts and permission to work |
| Valkey     | Docker Desktop → Containers → relay-preview → queue-1 | Stores waiting and active BullMQ jobs                         |
| BullMQ     | Inside the Node processes                             | Publishes and delivers jobs                                   |
| Worker     | Run history → Refresh                                 | Executes one eligible simulated step at a time                |

Run `docker ps` to see both containers. Run `docker exec relay-preview-queue-1 valkey-cli ping` to check connectivity. PONG means the Valkey server answered. Your computer uses port 16379. Inside the container Valkey listens on 6379.

## What happens when you click Run test

1. PostgreSQL saves a snapshot and an outbox entry in one transaction. An outbox entry is a durable request to send work.
2. A dispatcher in each worker process looks for eligible entries. Both use the same stable BullMQ job ID for the same delivery. Only run ID, node ID and expected attempt counter go into the job data.
3. One consumer gets the job. PostgreSQL checks the IDs, counter, step state and lease before permitting any work. When another message arrives late, its old counter prevents a second claim.
4. After a step commits, the next ready step becomes eligible. Different runs can execute simultaneously. Steps inside a single run remain serialized.
5. A missing job becomes eligible for publication again after two seconds. An interrupted database claim waits for the ten-second lease to expire. A stalled transport message is separate from a business retry.

## Inspect the outage demonstration

Open Manual HTTP request in Relay and click the clock icon. Refresh shows workers that reported in the previous 12 seconds. Expand a run to see which worker took each attempt. Worker numbers are Windows process IDs and change after a restart.

In pgAdmin select relay → Query Tool. Run this with F5 to see the two tests submitted during the queue outage.

```sql
SELECT r.id, r.state, a.worker, count(*) AS attempts
FROM runs r JOIN step_attempts a
  ON a.workspace = r.workspace AND a.run = r.id
WHERE r.workspace = 'local-preview' AND r.id IN (
  '7e37209d-8b89-4c07-94e3-050348bee5ec',
  '426cd836-2e89-4416-bcd8-4a023734f690'
)
GROUP BY r.id, r.state, a.worker;
```

Both runs should show Succeeded, each with two attempts total across its two steps. HTTP is simulated. No requests went to outside services.

## Automated verification

```powershell
$env:RELAY_DB_TEST='1'
$env:RELAY_QUEUE_TEST='1'
pnpm.cmd check
Remove-Item Env:RELAY_DB_TEST
Remove-Item Env:RELAY_QUEUE_TEST
```

The queue test uses a fresh queue and test workspace, removes one synthetic waiting job, interrupts a temporary consumer, submits duplicates and checks the recorded attempts. It cleans up its own queue. Keep the two Docker services running during the test.
