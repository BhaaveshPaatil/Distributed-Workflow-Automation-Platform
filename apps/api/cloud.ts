import { pool } from '@workflow/database';
import { callbackServer } from './callback.ts';
import { cloudHandlers } from './cloud-handlers.ts';

const { port, url, receiver, wake, web } = await cloudHandlers(process.env);
await pool().query('SELECT workspace,workflow,next_at FROM schedules LIMIT 0');
const server = callbackServer(url, receiver, wake, web);
server.listen(port, '0.0.0.0');
for (const signal of ['SIGTERM', 'SIGINT']) {
  process.once(signal, () => server.close(() => void pool().end()));
}
