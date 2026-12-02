import { browserFindings, TAYO, invite, tools } from "./rules.js";
import { updateGate, fresh, MAX_RUN_MS } from "./gate.js";

const local = chrome.storage.session;
const alarm = "shield-session";
const state = async () => (await local.get("session")).session;
const save = (session) => local.set({ session });
let chain = Promise.resolve();
function serialize(fn) {
  const next = chain.then(fn, fn);
  chain = next.catch(() => {});
  return next;
}
function required(desktop) {
  return {
    permissions: [
      "tabs",
      "management",
      ...(desktop ? ["nativeMessaging"] : []),
    ],
  };
}
function view(s) {
  if (!s) return { phase: "idle" };
  return {
    phase: s.phase,
    count: s.count,
    desktop: s.desktop,
    practice: s.practice === true,
    findings: s.findings,
    detail: s.detail,
    last: s.last,
    expires: s.expires,
  };
}
async function request(origin, path, method, body, key) {
  let response;
  try {
    response = await fetch(origin + path, {
      method,
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(4500),
      headers: {
        "Content-Type": "application/json",
        ...(key ? { "x-tayo-invite": key } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  } catch {
    throw Error("Tayo could not be reached. Check your connection.");
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok)
    throw Error(data.error || "The server could not verify this session.");
  return data;
}
async function room(s, action) {
  if (s.practice) {
    if (action.type === "demo-question") {
      if (!fresh(s.gate, Date.now())) throw Error("Run three fresh checks to open the practice question.");
      return {question:"Describe a technical decision you made. What evidence changed your mind?"};
    }
    s.gate = updateGate(s.gate, action, Date.now());
    return {room:{gate:s.gate}};
  }
  if (s.origin !== TAYO) throw Error("End this session and start a new browser check.");
  return request(
    s.origin,
    "/api/shield/" + s.id,
    action ? "PATCH" : "GET",
    action,
    s.key,
  );
}
let cancelled = false;
async function badge(phase) {
  await chrome.action.setBadgeBackgroundColor({
    color: phase === "held" ? "#a34327" : "#204f49",
  });
  await chrome.action.setBadgeText({
    text: { checking: "…", clear: "ON", held: "HOLD" }[phase] || "",
  });
}
async function begin(m) {
  if (await state()) throw Error("End the current session first.");
  if (
    m.consent !== true ||
    typeof m.desktop !== "boolean" ||
    !(await chrome.permissions.contains(required(m.desktop)))
  )
    throw Error("Agree to the checks and grant the requested permissions.");
  cancelled = false;
  let conn;
  if (m.practice === true) conn = { practice:true };
  else {
    conn = invite(m.invitation);
    const result = await room(conn);
    if (result.actor !== "candidate" || result.room?.mode !== "extension")
      throw Error(
        "Ask the host for a room created with Chrome extension preflight.",
      );
    if (!result.room.consent)
      throw Error(
        "Open the private invitation in Tayo and agree to the room notice first.",
      );
  }
  const s = {
    ...conn,
    run: crypto.randomUUID(),
    desktop: m.desktop,
    sequence: 0,
    phase: "checking",
    count: 0,
    findings: [],
    detail: "",
    last: 0,
    expires: Date.now() + MAX_RUN_MS,
  };
  await room(s, { type: "shield-begin", run: s.run, desktop: s.desktop });
  await save(s);
  watching = true;
  await chrome.alarms.create(alarm, { periodInMinutes: 0.5 });
  await badge("checking");
  schedule(0);
  return view(s);
}
async function nativeFindings() {
  let timer;
  try {
    const report = await Promise.race([
      chrome.runtime.sendNativeMessage("org.tayo.interview_shield", {
        type: "scan",
      }),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(Error()), 3500);
      }),
    ]);
    if (
      report?.ok !== true ||
      !Array.isArray(report.matches) ||
      !report.matches.every((n) =>
        tools.some((t) => t.names.length && t.label === n),
      )
    )
      throw Error();
    return report.matches.map((n) => n + " · Windows process");
  } catch {
    throw Error(
      "Windows checker unavailable. Install the companion or end this session to choose browser-only checks.",
    );
  } finally {
    clearTimeout(timer);
  }
}
async function scan() {
  let s = await state();
  if (!s || cancelled || s.phase === "held") return view(s);
  if (Date.now() >= s.expires) return stop();
  let outcome = "clear",
    findings = [],
    detail = "";
  try {
    if (!(await chrome.permissions.contains(required(s.desktop))))
      throw Error(
        "A check permission was removed. End this session and grant access to check again.",
      );
    const [tabs, extensions] = await Promise.all([
      chrome.tabs.query({}),
      chrome.management.getAll(),
    ]);
    findings = browserFindings(tabs, extensions);
    if (s.desktop && !cancelled) findings.push(...(await nativeFindings()));
    if (findings.length) outcome = "match";
  } catch (e) {
    outcome = "unavailable";
    detail = e.message || "Chrome could not complete a check.";
  }
  if (cancelled) return view(s);
  s.sequence++;
  await save(s); // Reserve the sequence before sending, including across worker restarts.
  try {
    const result = await room(s, {
      type: "shield-sample",
      run: s.run,
      sequence: s.sequence,
      outcome,
    });
    const gate = result.room.gate;
    if (!gate || gate.run !== s.run)
      throw Error("Room response could not be verified.");
    s.phase =
      gate.status === "clear"
        ? "clear"
        : gate.status === "checking"
          ? "checking"
          : "held";
    s.count = gate.count;
    if (s.phase === "held" && !detail && !findings.length)
      detail = "The previous check expired. Run three fresh checks.";
  } catch (e) {
    s.phase = "held";
    s.count = 0;
    detail = e.message;
  }
  s.last = Date.now();
  s.findings = findings;
  s.detail = detail;
  await save(s);
  await badge(s.phase);
  if (s.phase === "checking") schedule(1500);
  return view(s);
}
let pending = false,
  timer;
function schedule(delay = 120) {
  if (pending) return;
  pending = true;
  timer = setTimeout(() => {
    serialize(async () => {
      pending = false;
      await scan();
    }).catch(() => {});
  }, delay);
}
async function retry() {
  const s = await state();
  if (!s || cancelled) throw Error("Start a new session.");
  await room(s, { type: "shield-retry", run: s.run });
  s.phase = "checking";
  s.count = 0;
  s.detail = "";
  s.findings = [];
  await save(s);
  await badge(s.phase);
  schedule(0);
  return view(s);
}
async function stop() {
  cancelled = true;
  watching = false;
  clearTimeout(timer);
  pending = false;
  const s = await state();
  await local.remove("session");
  await chrome.alarms.clear(alarm);
  await badge("idle");
  let notice = "Session ended. Checks have stopped.";
  if (s)
    try {
      await room(s, { type: "shield-stop", run: s.run });
    } catch {
      notice =
        "Checks stopped here. The server gate expires within 65 seconds of its last report.";
    }
  await releasePermissions();
  return { phase: "idle", notice };
}
async function releasePermissions() {
  const optional = chrome.runtime.getManifest().optional_permissions || [];
  const granted = (await chrome.permissions.getAll()).permissions || [];
  const permissions = granted.filter((p) => optional.includes(p));
  if (permissions.length) await chrome.permissions.remove({ permissions });
}
chrome.runtime.onStartup.addListener(() => {
  serialize(async () => {
    if (!(await state())) {
      await releasePermissions();
      await chrome.alarms.clear(alarm);
      await badge("idle");
    }
  }).catch(() => {});
});
chrome.runtime.onMessage.addListener((m, sender, respond) => {
  if (
    sender.id !== chrome.runtime.id ||
    ![chrome.runtime.getURL("panel.html"), chrome.runtime.getURL("panel.html?toolbar=1")].includes(sender.url)
  )
    return;
  if (m.type === "stop") cancelled = true;
  serialize(async () => {
    switch (m.type) {
      case "status": {
        const s = await state();
        if (s && Date.now() >= s.expires) return stop();
        return view(s);
      }
      case "begin":
        try {
          return await begin(m);
        } catch (error) {
          if (!(await state())) await releasePermissions();
          throw error;
        }
      case "retry":
        return retry();
      case "stop":
        return stop();
      case "pulse":
        return scan();
      case "question": {
        const checked = await scan(),
          s = await state();
        if (!s || !s.practice || checked.phase !== "clear")
          throw Error(
            "Complete the checks before opening the practice question.",
          );
        const answer = await room(s, { type: "demo-question" });
        return { ...view(s), question: answer.question };
      }
      default:
        throw Error("Unknown action.");
    }
  }).then(respond, (e) => respond({ error: e.message }));
  return true;
});
// Event listeners must exist as the worker starts. Only a consented session processes events.
let watching = false;
const restored = state().then(s => { watching = Boolean(s && Date.now() < s.expires); });
function onBrowserChange() {
  restored.then(() => { if (watching && !cancelled) schedule(); });
}
for (const event of ["onInstalled","onUninstalled","onEnabled","onDisabled"]) {
  chrome.management[event].addListener(onBrowserChange);
}
chrome.tabs.onUpdated.addListener(onBrowserChange);
chrome.tabs.onCreated.addListener(onBrowserChange);
chrome.tabs.onRemoved.addListener(onBrowserChange);
chrome.permissions.onRemoved.addListener(onBrowserChange);
chrome.alarms.onAlarm.addListener((a) => {
  if (a.name === alarm)
    serialize(async () => {
      const s = await state();
      if (s && Date.now() >= s.expires) return stop();
      return scan();
    }).catch(() => {});
});
