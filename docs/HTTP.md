# HTTP order lookup

1. Open Templates and choose HTTP order lookup. Select Fetch sample order and leave Local test server, GET and 3000 ms selected.
2. Validate, save the draft and choose Run workflow then Run test. Inspect Fetch sample order for status 200. Order total reads body.order.total and returns 75.
3. Switch to POST and repeat with sample JSON. The local server echoes the input in body.received. Keep the input under 16,000 bytes.
4. Try the error, redirect, oversized response and timeout examples separately. Each should fail the HTTP step and block Order total.

The worker creates a temporary loopback server for the fixture. Preview mode simulates the step. No provider account is required.

## Operator controls

Leave RELAY_HTTP_READ_URLS unset to disable external requests. For private workspaces only, an operator can configure a comma-separated list of exact HTTPS URLs on every worker and restart them. Approve only repeatable, side-effect-free reads of non-sensitive JSON. Test runs can make real requests. Never enter secrets in URLs or payloads because drafts and history persist.

Public mode supports GET without a body. Use a canonical hostname and path without credentials, explicit port, query or fragment. Accept-Language supports English, Hindi and French. Timeout ranges from 250 to 5000 ms. Responses must fit 8 KiB of headers and 64 KiB of uncompressed UTF-8 JSON. External writes and authenticated requests remain disabled.
