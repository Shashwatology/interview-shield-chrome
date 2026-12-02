import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { fresh, updateGate, LEASE_MS, MAX_RUN_MS } from "../server/gate.ts";
import { browserFindings, invite, matchUrl, TAYO } from "../extension/rules.js";
import { demoServer } from "../server/demo.mjs";

const run = randomUUID(),
  t = 100_000;
const begin = () =>
  updateGate(undefined, { type: "shield-begin", run, desktop: false }, t);
const sample = (g, seq, outcome, at) =>
  updateGate(g, { type: "shield-sample", run, sequence: seq, outcome }, at);
function passed() {
  let g = begin();
  for (let i = 0; i < 3; i++) g = sample(g, i + 1, "clear", t + 1500 * i);
  return g;
}
test("a burst and a replay cannot satisfy three spaced checks", () => {
  let g = sample(begin(), 1, "clear", t);
  g = sample(g, 2, "clear", t + 10);
  assert.equal(g.count, 1);
  assert.throws(() => sample(g, 2, "clear", t + 1500));
  assert.equal(fresh(g, t + 2000), false);
  assert.ok(fresh(passed(), t + 3001));
});
test("match, unavailable, stale, withdrawal and timeout hold the gate", () => {
  for (const outcome of ["match", "unavailable"]) {
    let g = sample(passed(), 4, outcome, t + 5000);
    assert.equal(g.status, "held");
    g = sample(g, 5, "clear", t + 6000);
    assert.equal(g.count, 0);
    g = updateGate(g, { type: "shield-retry", run }, t + 7000);
    for (let i = 0; i < 3; i++)
      g = sample(g, i + 6, "clear", t + 7000 + i * 1500);
    assert.ok(fresh(g, t + 10001));
  }
  const g = passed();
  assert.equal(fresh(g, g.sampleAt + LEASE_MS), false);
  assert.equal(sample(g, 4, "clear", g.sampleAt + LEASE_MS).status, "held");
  const stopped = updateGate(g, { type: "shield-stop", run }, t + 3500);
  assert.throws(() => sample(stopped, 4, "clear", t + 4000));
  assert.throws(() => sample(g, 4, "clear", t + MAX_RUN_MS));
  assert.throws(() =>
    updateGate(
      g,
      {
        type: "shield-sample",
        outcome: "clear",
        run: randomUUID(),
        sequence: 4,
      },
      t + 4000,
    ),
  );
});
test("rules match DNS boundaries, pending navigation and enabled names only", () => {
  assert.equal(matchUrl("https://app.parakeet-ai.com/more"), "ParakeetAI");
  for (const s of [
    "https://notcluely.com",
    "https://cluely.com.example.org/",
    "https://example.org/?site=cluely.com",
    "file:///cluely.com",
  ])
    assert.equal(matchUrl(s), undefined);
  assert.deepEqual(
    browserFindings(
      [{ url: "https://example.org", pendingUrl: "https://CHATGPT.COM./" }],
      [
        { enabled: false, type: "extension", name: "Cluely" },
        { enabled: true, type: "extension", name: "Cluely tips" },
        { enabled: true, type: "theme", name: "Cluely" },
        { enabled: true, type: "extension", name: "PARAKEET AI" },
      ],
    ),
    ["ChatGPT · open tab", "ParakeetAI · enabled extension"],
  );
});
test("private invites are bound to the expected origin, candidate key and room", () => {
  const fragment = "#room=" + "a".repeat(20) + "&key=" + "b".repeat(64);
  assert.equal(invite(TAYO + "/shield" + fragment).origin, TAYO);
  for (const link of [
    "https://example.org/shield" + fragment,
    TAYO + "/shield#room=abc",
    TAYO + "/elsewhere" + fragment,
  ])
    assert.throws(() => invite(link));
});
test("HTTP practice question enforces the gate on every request", async (tcase) => {
  let now = t;
  const server = demoServer(() => now);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  tcase.after(() => new Promise((resolve) => server.close(resolve)));
  const origin = "chrome-extension://ghdobfekknpcfipemlinhihkpmgkafki";
  const base = "http://127.0.0.1:" + server.address().port;
  const post = (path, method, body, headers = {}) =>
    fetch(base + path, {
      method,
      headers: { origin, "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
    });
  assert.equal(
    (await post("/demo", "POST", {}, { origin: "https://example.org" })).status,
    403,
  );
  const c = await (await post("/demo", "POST", {})).json();
  const act = (body) =>
    post("/api/shield/" + c.id, "PATCH", body, { "x-tayo-invite": c.key });
  const question = { type: "demo-question" };
  assert.equal((await act(question)).status, 409);
  await act({ type: "shield-begin", run, desktop: false });
  for (let i = 1; i <= 3; i++) {
    await act({ type: "shield-sample", run, sequence: i, outcome: "clear" });
    now += 1500;
  }
  assert.equal((await act(question)).status, 200);
  now += LEASE_MS;
  assert.equal((await act(question)).status, 409);
  await act({ type: "shield-stop", run });
  assert.equal((await act(question)).status, 404);
});
