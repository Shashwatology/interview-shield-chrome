import { tools } from "./rules.js";
const $ = (id) => document.getElementById(id);
if (location.search === "?toolbar=1") {
  document.documentElement.classList.add("toolbar");
  $("fullview").hidden = false;
}
let practice = true,
  active = false,
  busy = false,
  lastPulse = 0,
  latestPhase = "idle";
const notice = (msg) => {
  $("notice").textContent = msg || "";
  $("notice").hidden = !msg;
};
async function call(type, fields = {}) {
  const result = await chrome.runtime.sendMessage({ type, ...fields });
  if (!result || result.error)
    throw Error(result?.error || "Reopen the extension and try again.");
  return result;
}
function updateStart() {
  $("start").disabled =
    busy || !$("consent").checked || (!practice && !$("invite").value.trim());
}
function mode(isPractice) {
  practice = isPractice;
  $("practice").setAttribute("aria-pressed", String(practice));
  $("tayo").setAttribute("aria-pressed", String(!practice));
  $("linkwrap").hidden = practice;
  $("modehint").textContent = practice
    ? "Run three checks in this Chrome profile. Results stay on this device."
    : "Open your Tayo invitation and accept the room notice first. Your host must select Chrome extension preflight.";
  notice("");
  updateStart();
}
function paint(s) {
  const wasActive = active;
  active = s.phase !== "idle";
  latestPhase = s.phase;
  $("setup").hidden = active;
  $("active").hidden = !active;
  if (!active) {
    if (wasActive) {
      $("consent").checked = false;
      $("invite").value = "";
      $("prompt").hidden = true;
      updateStart();
    }
    if (s.notice) notice(s.notice);
    return;
  }
  $("location").textContent = s.practice
    ? "Standalone browser check"
    : "Tayo interview room";
  $("status").textContent = {
    checking: "Checking your session…",
    clear: "Three checks passed.",
    held: s.practice ? "Browser check on hold." : "Interview on hold.",
  }[s.phase];
  $("explain").textContent =
    s.detail ||
    (s.phase === "held"
      ? "Close the listed tab or app, or disable the listed extension. Then run the checks again."
      : s.phase === "clear"
        ? s.practice
          ? "No listed tools matched. The check continues when you close this popup."
          : "Your host can now start the interview. Checks continue during the session."
        : "Checking open tabs and enabled extensions. You can reopen Interview Shield to see the result.");
  $("count").textContent = s.count + " of 3 required passes";
  document
    .querySelectorAll(".progress i")
    .forEach((p, i) => p.classList.toggle("done", i < s.count));
  $("matches").replaceChildren(
    ...s.findings.map((name) => {
      const li = document.createElement("li");
      li.textContent = name;
      return li;
    }),
  );
  $("coverage").textContent = s.desktop
    ? "Checking this Chrome profile and listed Windows process names."
    : "Checking this Chrome profile. Windows apps are outside this session’s scope.";
  $("last").textContent = s.last
    ? "Last check at " + new Date(s.last).toLocaleTimeString()
    : "Waiting for the first check.";
  $("retry").hidden = s.phase !== "held";
  $("question").hidden = !s.practice || s.phase !== "clear";
  if (s.phase !== "clear") $("prompt").hidden = true;
}
async function act(fn) {
  if (busy) return;
  busy = true;
  notice("");
  updateStart();
  try {
    const s = await fn();
    paint(s);
    if (s.question) {
      $("prompt").textContent = s.question;
      $("prompt").hidden = false;
    }
  } catch (e) {
    notice(e.message);
  } finally {
    busy = false;
    updateStart();
  }
}
$("listed").textContent =
  "Listed sites (including subdomains): " +
  tools.map((t) => t.host).join(", ") +
  ". Extension names: " +
  tools.flatMap((t) => t.names).join(", ") +
  ".";
$("practice").onclick = () => mode(true);
$("tayo").onclick = () => mode(false);
$("consent").onchange = updateStart;
$("invite").oninput = updateStart;
$("start").onclick = () =>
  act(async () => {
    const desktop = $("desktop").checked;
    if (desktop && !await chrome.permissions.request({permissions:["nativeMessaging"]}))
      throw Error(
        "Permission was declined. You can review the scope and try again.",
      );
    const result = await call("begin", {
      practice,
      desktop,
      invitation: $("invite").value.trim(),
      consent: $("consent").checked,
    });
    $("invite").value = "";
    return result;
  });
$("stop").onclick = () => act(() => call("stop"));
$("retry").onclick = () => act(() => call("retry"));
$("question").onclick = () => act(() => call("question"));
async function refresh() {
  if (busy || document.hidden) return;
  try {
    const pulse =
      active && latestPhase === "clear" && Date.now() - lastPulse >= 5000;
    if (pulse) lastPulse = Date.now();
    const s = await call(pulse ? "pulse" : "status");
    if (!busy) paint(s);
  } catch (e) {
    notice(e.message);
  }
}
refresh();
setInterval(refresh, 900);
document.addEventListener("visibilitychange", refresh);
