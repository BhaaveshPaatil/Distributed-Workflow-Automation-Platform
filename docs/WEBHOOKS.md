# Receive a local webhook

Use only synthetic data. Relay listens on this computer at 127.0.0.1 port 3100. No cloud account is required. Keep the endpoint local.

1. Sign in to [Relay](http://127.0.0.1:3000/). Open Templates and select Lead capture. This example starts with Webhook. The Sheets and Slack actions remain simulated.
2. Choose Save draft, Versions, Publish saved draft and Enable local webhook. Copy the URL into the first prompt of the sender. Keep Versions open until you have copied the signing key into the second prompt.
3. Open PowerShell and run the following commands.

```powershell
Set-Location 'D:\Distributed Workflow Automation Platform'
.\infrastructure\send-webhook.ps1 -EventId 'enquiry-001'
```

4. Paste the URL when asked. Use Copy signing key in Relay and paste it into the masked prompt. Clear the clipboard afterward. Keep the key private. A lost key requires disabling and enabling the webhook again.
5. A first delivery returns a request ID and duplicate false. Repeat with the same event ID and unchanged data to get the original request ID and duplicate true. Use a new ID for another event. Open Executions and search for the request ID to see the result.

Use Disable webhook to stop deliveries. Trashing the workflow disables all its URLs. Restoring a draft leaves them disabled. New publications have separate endpoints. Disable older versions explicitly when replacing them.

## Sender contract

Send a POST with application/json and at most 16,000 UTF-8 bytes to the generated /api/webhooks/{endpoint} URL on port 3100. Use a server-side client without a browser Origin. Supply X-Relay-Timestamp as Unix seconds within five minutes, X-Relay-Event as 1 to 128 ASCII letters, digits, underscores, colons, periods or hyphens, and X-Relay-Signature as lowercase hex HMAC-SHA256. The key is the literal ASCII text shown once. Sign the timestamp, period, event ID, period and exact body bytes in order. Reformatting JSON changes the signature. A retry may use a fresh timestamp with a new signature.

New events return 202 after the transaction commits. Identical retries return 200. Conflicting bodies for one ID return 409. Stale or invalid signatures return 401. Invalid input returns 400, disabled endpoints with valid signatures return 404, oversized bodies return 413 and unsupported media return 415. The local API limits webhook requests to 240 per process per minute and accepts up to 60 new events per version per rolling minute. A limit returns 429. These are preview defaults. Deduplication records persist until an explicit retention policy is implemented.
