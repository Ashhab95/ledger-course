import { defineConfig } from 'vitest/config';

// Unit tests for the course app pieces that run in Node: the diagram kit and the helper server's markdown pipeline.
export default defineConfig({
  test: {
    include: ['course/diagrams/src/**/*.spec.ts', 'course/server/src/**/*.spec.ts'],
    environment: 'node',
  },
});
