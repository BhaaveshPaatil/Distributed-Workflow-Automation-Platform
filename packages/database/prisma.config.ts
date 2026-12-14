import { defineConfig } from 'prisma/config';
import { loadEnvFile } from 'node:process';
if (!process.env.MIGRATION_URL) loadEnvFile('../../apps/web/.env.local');
export default defineConfig({
  schema: 'prisma/schema.prisma',
  datasource: { url: process.env.MIGRATION_URL! },
});
