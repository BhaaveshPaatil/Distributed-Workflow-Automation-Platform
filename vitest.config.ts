import { defineConfig } from 'vitest/config';
export default defineConfig({
  test: { environment: 'node', include: ['{apps,packages,tests}/**/*.{test,spec}.{ts,tsx}'] },
});
