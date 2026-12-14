import { createInterface } from 'node:readline/promises';
import { issueRecovery, pool } from '@workflow/database';
if (!process.stdin.isTTY || !process.stdout.isTTY)
  throw Error('Run in a private interactive terminal');
const prompt = createInterface({ input: process.stdin, output: process.stdout });
try {
  const code = await issueRecovery(await prompt.question('Relay account email? '));
  process.stdout.write(
    code ? 'Private one-time code (15 minutes)\n' + code + '\n' : 'No local account found.\n',
  );
} finally {
  prompt.close();
  await pool().end();
}
