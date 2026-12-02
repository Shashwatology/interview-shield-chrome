/** Shared by the local demo and the Tayo room adapter. Times are assigned by the server. */
export const LEASE_MS = 65_000;
export const MIN_PASS_MS = 1_200;
export const MAX_RUN_MS = 90 * 60_000;
export type Outcome = "clear" | "match" | "unavailable";
export type Gate = {
  run: string;
  desktop: boolean;
  since: number;
  sequence: number;
  count: number;
  sampleAt: number;
  countedAt: number;
  status: "checking" | "clear" | "held" | "stopped";
};
export type GateAction =
  | { type: "shield-begin"; run: string; desktop: boolean }
  | { type: "shield-sample"; run: string; sequence: number; outcome: Outcome }
  | { type: "shield-retry" | "shield-stop"; run: string };

export function fresh(g: Gate | undefined, now: number) {
  return (
    !!g &&
    g.status === "clear" &&
    now - g.sampleAt < LEASE_MS &&
    now - g.since < MAX_RUN_MS
  );
}

export function updateGate(
  prior: Gate | undefined,
  a: GateAction,
  now: number,
): Gate {
  if (a.type === "shield-begin") {
    if (typeof a.run !== "string" || !/^[a-f0-9-]{36}$/.test(a.run) || typeof a.desktop !== "boolean")
      throw Error("Invalid session request.");
    if (
      prior &&
      prior.run !== a.run &&
      prior.status !== "stopped" &&
      now - (prior.sampleAt || prior.since) < LEASE_MS &&
      now - prior.since < MAX_RUN_MS
    )
      throw Error("Another checker is connected to this room.");
    if (prior?.run === a.run) throw Error("Use a new session identifier.");
    return {
      run: a.run,
      desktop: a.desktop,
      since: now,
      sequence: 0,
      count: 0,
      sampleAt: 0,
      countedAt: 0,
      status: "checking",
    };
  }
  if (!prior || prior.run !== a.run)
    throw Error("The checking session has changed.");
  if (a.type === "shield-stop")
    return { ...prior, status: "stopped", count: 0 };
  if (prior.status === "stopped" || now - prior.since >= MAX_RUN_MS)
    throw Error("Checking session ended.");
  if (a.type === "shield-retry")
    return {
      ...prior,
      count: 0,
      countedAt: 0,
      sampleAt: 0,
      status: "checking",
    };
  if (
    a.type !== "shield-sample" ||
    !["clear", "match", "unavailable"].includes(a.outcome) ||
    !Number.isSafeInteger(a.sequence) ||
    a.sequence <= prior.sequence
  )
    throw Error("Invalid or repeated sample.");
  const g = { ...prior, sequence: a.sequence, sampleAt: now };
  if (
    a.outcome !== "clear" ||
    prior.status === "held" ||
    (prior.sampleAt > 0 && now - prior.sampleAt >= LEASE_MS)
  ) {
    return { ...g, count: 0, status: "held" };
  }
  if (prior.count === 0 || now - prior.countedAt >= MIN_PASS_MS) {
    g.count = Math.min(3, prior.count + 1);
    g.countedAt = now;
  }
  g.status = g.count === 3 ? "clear" : "checking";
  return g;
}
