/** The view simulator is a dev/demo tool. It is off in production unless explicitly enabled. */
export const simulatorEnabled =
  process.env.NODE_ENV === "development" ||
  process.env.ENABLE_SIMULATOR === "1";
