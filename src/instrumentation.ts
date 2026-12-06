// Persistent scheduler hook: starts the job runner inside the Next.js server process (Node runtime only).
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { startScheduler } = await import('./instrumentation-node');
    startScheduler();
  }
}
