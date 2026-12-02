import assert from "node:assert/strict";
import {mkdtemp, rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {chromium} from "playwright";

const extension = process.env.SHIELD_TEST_EXTENSION || fileURLToPath(new URL("../extension/", import.meta.url));
const profile = await mkdtemp(path.join(tmpdir(), "interview-shield-test-"));
const id = "ghdobfekknpcfipemlinhihkpmgkafki";
let context;
try {
  context = await chromium.launchPersistentContext(profile, {
    executablePath: process.env.SHIELD_TEST_CHROME || chromium.executablePath(),
    headless: true, ignoreDefaultArgs: ["--disable-extensions"],
    args: ["--enable-unsafe-extension-debugging"], viewport: {width:1280, height:900}
  });
  const session = await context.browser().newBrowserCDPSession();
  assert.equal((await session.send("Extensions.loadUnpacked", {path:extension})).id, id);
  await context.setOffline(true);
  const control = await context.newPage();
  await control.goto("chrome-extension://"+id+"/panel.html");
  const errors = [];
  control.on("pageerror", e => errors.push(e.message));
  assert(await control.locator("#start").isDisabled());
  const popupURL = await control.evaluate(() => chrome.action.getPopup({}));
  assert(popupURL.endsWith("/panel.html?toolbar=1"));
  // Exercise the actual toolbar window and use its own Run button.
  await control.evaluate(() => chrome.action.openPopup());
  await control.waitForFunction(() => chrome.extension.getViews({type:"popup"})[0]?.document.querySelector("#fullview:not([hidden])"));
  await control.evaluate(() => {
    const doc = chrome.extension.getViews({type:"popup"})[0].document;
    doc.querySelector("#consent").click();
    doc.querySelector("#start").click();
  });
  await control.getByText("Three checks passed.", {exact:true}).waitFor({timeout:15000});
  assert.equal(await control.evaluate(() => chrome.action.getBadgeText({})), "ON");
  await control.evaluate(() => chrome.extension.getViews({type:"popup"})[0]?.close());
  await control.locator("#question").click();
  await control.locator("#prompt").waitFor();
  // Closing all views leaves the service worker responsible for detecting a background tab.
  await control.close();
  const neutral = await context.newPage();
  const flagged = await context.newPage();
  await flagged.route("https://chatgpt.com/**", r => r.fulfill({body:"Local test fixture", contentType:"text/plain"}));
  await flagged.goto("https://chatgpt.com/test");
  await neutral.bringToFront();
  const worker = context.serviceWorkers().find(w => w.url().includes(id));
  assert(worker);
  for (let i=0; i<50 && await worker.evaluate(() => chrome.action.getBadgeText({})) !== "HOLD"; i++) {
    await new Promise(resolve => setTimeout(resolve,100));
  }
  assert.equal(await worker.evaluate(() => chrome.action.getBadgeText({})), "HOLD");
  const panel = await context.newPage();
  await panel.goto(popupURL);
  await panel.getByText("Browser check on hold.", {exact:true}).waitFor();
  assert.match(await panel.locator("#matches").innerText(), /ChatGPT/);
  assert(await panel.locator("#prompt").isHidden());
  await flagged.close();
  await panel.locator("#retry").click();
  await panel.getByText("Three checks passed.", {exact:true}).waitFor({timeout:15000});
  await panel.locator("#stop").click();
  await panel.locator("#setup").waitFor();
  assert(await panel.locator("#start").isDisabled());
  assert.equal(await panel.evaluate(() => chrome.action.getBadgeText({})), "");
  assert.equal(await panel.evaluate(async () => Boolean((await chrome.storage.session.get("session")).session)), false);
  assert.deepEqual(errors, []);
  console.log("Passed: original manifest, real toolbar popup, consent, offline three-pass check, practice question, background hold, recovery and stop.");
} finally {
  await context?.close();
  await rm(profile, {recursive:true,force:true,maxRetries:4,retryDelay:100});
}
