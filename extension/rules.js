export const tools = [
  {
    label: "ParakeetAI",
    host: "parakeet-ai.com",
    names: ["ParakeetAI", "Parakeet AI"],
  },
  { label: "Cluely", host: "cluely.com", names: ["Cluely"] },
  {
    label: "Interview Coder",
    host: "interviewcoder.co",
    names: ["Interview Coder"],
  },
  {
    label: "Final Round AI",
    host: "finalroundai.com",
    names: ["Final Round AI"],
  },
  { label: "LockedIn AI", host: "lockedinai.com", names: ["LockedIn AI"] },
  { label: "ChatGPT", host: "chatgpt.com", names: [] },
  { label: "Claude", host: "claude.ai", names: [] },
  { label: "Gemini", host: "gemini.google.com", names: [] },
  { label: "Microsoft Copilot", host: "copilot.microsoft.com", names: [] },
  { label: "Perplexity", host: "perplexity.ai", names: [] },
];
export function matchUrl(value) {
  try {
    const u = new URL(value);
    if (!["http:", "https:"].includes(u.protocol)) return;
    const host = u.hostname.toLowerCase().replace(/\.$/, "");
    return tools.find((t) => host === t.host || host.endsWith("." + t.host))
      ?.label;
  } catch {
    return;
  }
}
export function browserFindings(tabs, extensions) {
  const findings = new Set();
  for (const tab of tabs) {
    for (const url of [tab.url, tab.pendingUrl]) {
      const name = matchUrl(url);
      if (name) findings.add(name + " · open tab");
    }
  }
  for (const item of extensions) {
    if (!item.enabled || item.type !== "extension") continue;
    const rule = tools.find((t) =>
      t.names.some((n) => n.toLowerCase() === item.name.trim().toLowerCase()),
    );
    if (rule) findings.add(rule.label + " · enabled extension");
  }
  return [...findings].sort();
}
export const TAYO = "https://tayo-topaz.vercel.app";
export const DEMO = "http://127.0.0.1:43187";
export function invite(value) {
  let u;
  try {
    u = new URL(value);
  } catch {
    throw Error("Paste the full private candidate invitation.");
  }
  const p = new URLSearchParams(u.hash.slice(1)),
    id = p.get("room"),
    key = p.get("key");
  if (
    u.origin !== TAYO ||
    u.pathname !== "/shield" ||
    u.username ||
    u.password ||
    !/^[a-zA-Z0-9]{20}$/.test(id || "") ||
    !/^[a-f0-9]{64}$/.test(key || "")
  )
    throw Error(
      "Use a private Tayo /shield invitation with a room and candidate key.",
    );
  return { origin: TAYO, id, key };
}
