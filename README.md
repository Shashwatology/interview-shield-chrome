# Interview Shield

**A fair interview starts here.**

Interview Shield checks a consenting candidate’s Chrome profile for listed tools and sends a small status report to an interview room. The server requires three consecutive passes. A later match places the room on hold and shows the candidate what to close. The Windows companion can also match five known desktop process names.

![Two folded speech bubbles facing each other](extension/art.webp)

## Try it in Chrome

You need desktop Chrome 120 or later and Node.js 24 or later for local practice. The extension has no build step. Extract the complete download first.

1. On Windows, double-click **Start local practice.cmd** in the project folder. On another platform, run `npm start` there. Keep the terminal open. The server listens on this computer at port 43187.
2. Open `chrome://extensions`, enable **Developer mode**, select **Load unpacked**, and choose the **extension** folder that contains `manifest.json`.
3. Open **Interview Shield** from Chrome’s extensions menu. Choose **Local practice**, review the scope, tick the consent box, and click **Run three checks**. Grant Chrome’s requested permissions.
4. Once the three checks pass, select **Open practice question**. Open a background tab at `chatgpt.com`. Return to the panel to see the match and hold. Close the tab, choose **Run three fresh checks**, and open the question again.
5. Select **Stop checks and leave** to withdraw consent. Close the terminal when you finish practicing.

For a repeatable first run, use a spare Chrome profile with the listed sites closed. A site’s help page also counts. Closing the panel leaves the session active. Reopen the extension to see its status or stop. A session ends after 90 minutes. To remove the extension and its permissions, use **Remove** on its entry in Chrome.

## Optional Windows checks

From the project root in PowerShell, run `.\native\windows\Install.ps1`. This builds the supplied C# source, runs its fixture test and registers a native messaging host for the current Windows user. The script requires the Windows .NET Framework C# compiler. Keep the manifest’s public key so the unpacked extension retains its registered ID.

Choose **Include Windows apps** before giving consent. The companion checks process names in your Windows session and returns only recognized names. Its absence, refusal or failure puts that session on hold. The companion is an unsigned development build. To remove it, stop checking and run `.\native\windows\Uninstall.ps1`.

## Connect a Tayo pilot room

The separate repository includes a tested Tayo adapter in `integration/tayo-extension.patch`, based on commit `e41d22965f69b720e7c4d0cf66752f3c69660450`. Apply it to the Tayo source checkout and deploy through its normal release process to enable **Chrome extension preflight** in shared rooms. Local practice works independently.

```shell
git apply --check /path/to/tayo-extension.patch
git apply /path/to/tayo-extension.patch
cd tayo-web
node --test tests/extension-room.test.mjs tests/shield.test.mjs tests/shield-rooms.test.mjs tests/observer.test.mjs
```

A pilot host creates a shared room in this new mode. The candidate opens the private invitation, agrees to the Tayo room notice, then pastes the same invitation into the extension’s **Tayo invitation** tab and consents to device checks. The extension accepts invitations from the configured Tayo HTTPS origin and uses the existing candidate header. The invitation key stays in Chrome session storage and travels only to its room origin. A fresh result lets the host start. The server checks freshness on room reads, start, follow-ups, and observer admission. After a hold, the candidate repeats three checks and the host starts the room again.

## Detection and privacy

| Signal | Rule | Candidate action |
| --- | --- | --- |
| Open Chrome tab | Listed hostname or its subdomain, including background tabs | Close the tab |
| Enabled extension | Exact listed display name, case insensitive | Disable the extension |
| Windows process, when selected | Exact listed process name in the current Windows session | Quit the app |
| Missing selected permission, checker failure or stale signal | Gate held | Restore the selected check or contact the host |

See the complete domain and extension name list in [the matching rules](extension/rules.js). The Windows list comes from Tayo’s checker. The privacy notice is available before consent. Tab contents, unrelated names, full URLs, audio, screenshots and keystrokes are outside the reporting format. Only the candidate sees individual matches. The server receives the outcome, run identifier, sequence and chosen scope. Tayo records state changes and server times. Local practice keeps rooms in memory and removes records on successful withdrawal or expiry. The existing Tayo shared-room retention and host deletion rules apply to shared sessions.

Browser changes trigger checks during a session. A visible panel also checks about every five seconds. The background alarm requests a check every 30 seconds, subject to Chrome scheduling. The server lease expires **65 seconds** after its last accepted sample. On a disconnected client, the lease bounds continued access to server-protected actions. Screens or meeting links already delivered to participants cannot be recalled.

For platform limits, vendor evidence and the scope of the pilot, see [the feasibility note](RESEARCH.md).

## Development

Run `npm test` on Node 24+. This checks hostname boundaries, exact name matching, invitation validation, timing, replay rejection, stale and missing results, recovery and the protected HTTP endpoint. Run `.\native\windows\Install.ps1 -BuildOnly` to compile and fixture-test the companion without registering it.

To reproduce the browser smoke test, stop the practice server, run `npm ci`, `npx playwright install chromium`, then `npm run test:browser`. It loads the shipped manifest in Chrome for Testing. It then uses a disposable manifest with browser permissions pre-granted to exercise the consent checkbox, three passes, hold, recovery and withdrawal. The ChatGPT URL is intercepted locally with a test page. The optional native check uses synthetic names in its self-test.

The extension, practice server and native host have no npm runtime dependencies. Original Google Flow artwork is in [brand](brand/). Geist is bundled under its [font license](extension/Geist-LICENSE.txt).

*Your consent starts the checks. You can stop them at any time.*
