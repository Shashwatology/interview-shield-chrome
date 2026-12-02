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

export { fresh, updateGate, LEASE_MS, MIN_PASS_MS, MAX_RUN_MS } from "../extension/gate.js";
