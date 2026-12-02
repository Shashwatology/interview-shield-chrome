import assert from "node:assert/strict";
import {mkdtemp,cp,readFile,writeFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {chromium} from "playwright";
import {demoServer} from "../server/demo.mjs";

const root=fileURLToPath(new URL("../",import.meta.url));
const sandbox=await mkdtemp(path.join(tmpdir(),"interview-shield-test-"));
const fixture=path.join(sandbox,"extension");
const id="ghdobfekknpcfipemlinhihkpmgkafki";
const server=demoServer();
let context;
try {
  await new Promise((ok,fail)=>server.once("error",fail).listen(43187,"127.0.0.1",ok));
  context=await chromium.launchPersistentContext(path.join(sandbox,"profile"),{
    executablePath:process.env.SHIELD_TEST_CHROME || chromium.executablePath(),
    headless:true,ignoreDefaultArgs:["--disable-extensions"],
    args:["--enable-unsafe-extension-debugging"],viewport:{width:1280,height:900}
  });
  const browserSession=await context.browser().newBrowserCDPSession();
  const page=await context.newPage();
  const real=await browserSession.send("Extensions.loadUnpacked",{path:path.join(root,"extension")});
  assert.equal(real.id,id);
  await page.goto("chrome-extension://"+id+"/panel.html");
  assert(await page.locator("#start").isDisabled());
  await page.goto("about:blank");
  await browserSession.send("Extensions.uninstall",{id});
  // Headless Chrome does not present an interactive native permission dialog.
  // Only the test copy pre-grants these two capabilities. All application code is identical.
  await cp(path.join(root,"extension"),fixture,{recursive:true});
  const file=path.join(fixture,"manifest.json"),m=JSON.parse(await readFile(file,"utf8"));
  m.permissions.push("tabs","management");m.optional_permissions=["nativeMessaging"];
  await writeFile(file,JSON.stringify(m));
  assert.equal((await browserSession.send("Extensions.loadUnpacked",{path:fixture})).id,id);
  await page.goto("chrome-extension://"+id+"/panel.html");
  const errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.locator("#consent").check();await page.locator("#start").click();
  const clear=page.getByText("Three checks passed.",{exact:true});
  await clear.waitFor({timeout:15000});
  await page.locator("#question").click();await page.locator("#prompt").waitFor();
  const flagged=await context.newPage();
  await flagged.route("https://chatgpt.com/**",r=>r.fulfill({body:"Fixture",contentType:"text/plain"}));
  await flagged.goto("https://chatgpt.com/fixture");await page.bringToFront();
  await page.getByText("Interview on hold.",{exact:true}).waitFor({timeout:10000});
  assert.match(await page.locator("#matches").innerText(),/ChatGPT/);
  assert(await page.locator("#prompt").isHidden());
  await flagged.close();await page.locator("#retry").click();await clear.waitFor({timeout:15000});
  await page.locator("#stop").click();await page.locator("#setup").waitFor();
  assert(await page.locator("#start").isDisabled());assert.deepEqual(errors,[]);
  console.log("Passed manifest loading, consent, three checks, protected question, live hold, recheck and withdrawal.");
} finally {
  await context?.close();
  if(server.listening)await new Promise(ok=>server.close(ok));
  await rm(sandbox,{recursive:true,force:true,maxRetries:4,retryDelay:100});
}
