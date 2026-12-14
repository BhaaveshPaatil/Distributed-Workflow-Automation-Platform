# How a test run survives an interruption

The website accepts a test, PostgreSQL remembers what is ready, and a separate Node.js worker processes steps. PostgreSQL runs inside Docker. The worker runs on Windows and appears in its PowerShell terminal, outside Docker Desktop.

## Starting after a reboot

Start Docker Desktop and open PowerShell in the repository. Run these commands in the first terminal.

```powershell
pnpm.cmd db:up
pnpm.cmd dev
```

In a second PowerShell window in the same folder run `pnpm.cmd worker`. Leave both terminals open. The first serves the editor. The second processes test runs. Use Ctrl+C in the worker terminal to stop taking new steps. Restart with the same command.

## See what happened in pgAdmin

Open Relay Database → Databases → relay. Right-click relay, select **Query Tool**, paste this read-only query and press F5.

```sql
SELECT r.id AS run_id, v.name, r.state AS run_state,
       s.ordinal + 1 AS step, s.state AS step_state,
       a.token AS attempt, a.state AS attempt_state, a.started, a.ended
FROM runs r
JOIN versions v ON v.workspace = r.workspace AND v.id = r.version
JOIN steps s ON s.workspace = r.workspace AND s.run = r.id
LEFT JOIN step_attempts a ON a.workspace = s.workspace
    AND a.run = s.run AND a.node = s.node
WHERE r.workspace = 'local-preview'
  AND r.id = 'eb559163-00a3-41e1-9aab-b3b72971540d'
ORDER BY s.ordinal, a.token;
```

The saved demonstration has three rows. Step 1 succeeded once. Step 2 expired on its first attempt and succeeded on its second. The step state shows the final outcome. The attempt state tells you how it got there. Replace the run ID with another ID from **Run history** to inspect another test.

## Try a safe pause

1. When you control the worker terminal and have just one worker, stop it with Ctrl+C.
2. In the website, open a saved workflow and choose **Run workflow → Run test**. The message should say **Waiting for worker**. Close the dialog if you like.
3. Start `pnpm.cmd worker` again. In the editor open the clock icon and click **Refresh** to see the completed run. Starting a new test creates a separate run.
4. To exercise the more difficult mid-step interruption automatically, run the [database test suite](DOCKER.md#developer-verification). It uses synthetic data in isolated test workspaces.

Use sample inputs only. The database holds an encrypted copy of the input and intermediate results for recovery. Access to that copy expires five minutes after completion. The running worker removes expired copies on a 30-second sweep. If stopped, cleanup resumes on restart. Keep the generated checkpoint key in apps/web/.env.local private and intact. Pending work needs that key.

## Queue delivery

See [the queue walkthrough](QUEUE.md) for two-worker startup and inspecting worker assignments.
