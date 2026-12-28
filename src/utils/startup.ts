type StepStatus = "pending" | "ok" | "failed";

/** What GET /health shows: only names and states, never an error message */
export const startupStatus: Record<string, StepStatus> = {};

/**
 * Runs one startup step. A failure is logged and never stops the server: on
 * Vercel a stopped server answers without CORS headers, for every request.
 */
export const runStep = async (name: string, step: () => Promise<unknown>) => {
  startupStatus[name] = "pending";

  try {
    await step();
    startupStatus[name] = "ok";
    console.log(`Startup: ${name} ok`);
  } catch (error) {
    startupStatus[name] = "failed";
    console.error(`Startup: ${name} FAILED`, error);
  }
};
