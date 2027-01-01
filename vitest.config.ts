import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    include: ['tests/rag/**/*.test.tsx', 'tests/rag/**/*.test.ts', 'tests/roadmap/**/*.test.tsx', 'tests/roadmap/**/*.test.ts', 'tests/lib/**/*.test.tsx', 'tests/lib/**/*.test.ts'],
  },
});
