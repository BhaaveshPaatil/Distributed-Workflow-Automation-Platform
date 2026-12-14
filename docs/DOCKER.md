# Docker and PostgreSQL on your laptop

## Find the database

Open Docker Desktop from Windows Start. If the window is hidden, use the whale icon in the taskbar notification area and open the dashboard. Select **Containers**, then expand **relay-preview**. The row **db-1** runs PostgreSQL. The full name in PowerShell is **relay-preview-db-1**.

| Docker Desktop tab | What you see       | What it means                                      |
| ------------------ | ------------------ | -------------------------------------------------- |
| Images             | postgres:17-alpine | The downloaded software used to create a container |
| Containers         | db-1               | The PostgreSQL process running inside Docker       |
| Volumes            | relay-preview_db   | The database files, kept across restarts           |

Docker sign-in is separate from the database login. PostgreSQL runs locally. No cloud database account is required. The website's server connects as relay_app to database relay. The port mapping 55432:5432 connects Windows port 55432 to the database's internal port 5432. This speaks PostgreSQL, so opening the port as a web page won't list tables.

## First exercise

Open PowerShell. Run these commands one at a time.

```powershell
Set-Location 'D:\Distributed Workflow Automation Platform'
docker ps
docker exec relay-preview-db-1 psql -U relay_app -d relay -c "\dt"
docker exec relay-preview-db-1 psql -U relay_app -d relay -c "SELECT id, state, created FROM runs WHERE workspace='local-preview' ORDER BY created DESC LIMIT 5"
```

1. The first command selects the project folder. The second lists running containers. Look for healthy.
2. Docker exec runs a command inside the container. The psql client comes with the image. The flags -U and -d select the database role and database. The -c flag executes one command and exits. The backslash command lists tables.
3. The last command reads the five newest website tests. Open Manual HTTP request in Relay, run a test and repeat the query. The new ID also appears in the editor under **Run history**. Expand the row for its step outcomes and snapshot.

To practice SQL interactively, use `docker exec -it relay-preview-db-1 psql -U relay_app -d relay`. Enter `\dt` to list tables or `\q` to leave. Inside this local container psql uses a Unix socket. The website uses a password over TCP. Keep apps/web/.env.local private. It contains credentials for both the application and migrations.

## Start and stop

With Docker Desktop running, execute `pnpm db:up` from the project folder. It prepares local credentials on first use, starts Compose, waits for database health and applies migrations. Then use `pnpm dev` if the website is stopped. Start `pnpm.cmd workers` in a second terminal for background runs. Visit [Relay](http://127.0.0.1:3000). If PowerShell blocks pnpm.ps1, use pnpm.cmd instead.

Use the square Stop button on db-1 to pause database use and the triangular Start button to resume. The website cannot load or save while the database is stopped. Avoid deleting the volume or using the Compose volume removal flag. A volume survives a restart but is not a backup.

## Follow one save

Browser → Next.js local API → database package → PostgreSQL → Docker volume. The server checks the draft revision before updating. A stale edit returns a conflict. See [the recovery guide](RECOVERY.md) for test execution, encrypted checkpoints and the attempt log.

## Developer verification

From the repository root after starting the database, run the following in PowerShell.

```powershell
$env:RELAY_DB_TEST='1'
pnpm check
Remove-Item Env:RELAY_DB_TEST
```

The database test writes isolated synthetic fixtures under a random test workspace. The preview UI uses a single shared local workspace. Keep the site on localhost until authentication and access controls are implemented.

## Queue container

Compose also starts queue-1. See [the queue walkthrough](QUEUE.md) for why this container runs alongside PostgreSQL.
