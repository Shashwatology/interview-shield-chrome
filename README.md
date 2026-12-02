# TEESRA by Tayo

**Interviewer. Candidate. Teesra kaun?**

TEESRA is a Chrome toolbar extension for consent-based interview checks. Its standalone mode checks listed sites and enabled extensions in your Chrome profile and keeps the results on this device. You can also connect it to a Tayo interview room that supports extension preflight.

![TEESRA](brand/session-preview.png)

## Install TEESRA in Chrome

1. Download **TEESRA-Chrome.zip** from [Releases](https://github.com/Shashwatology/interview-shield-chrome/releases/latest) and extract it. Keep the extracted folder in place while using the extension.
2. Open `chrome://extensions` in desktop Chrome 120 or later. Turn on **Developer mode**, click **Load unpacked**, and select the extracted folder containing **manifest.json**. If you cloned the source repository, select its **extension** folder instead.
3. Find **TEESRA by Tayo** on the extensions page. To keep its status badge visible, open Chrome’s puzzle-piece menu and pin TEESRA.

## Detect a background ChatGPT tab

1. Open `https://chatgpt.com/` in the same Chrome profile as TEESRA. Leave it open and switch to another tab.
2. Open **TEESRA by Tayo** from the toolbar or puzzle-piece menu. Choose **Full view** to follow the recording. Keep **Browser check** selected and **Include Windows apps** unchecked.
3. Tick **I agree to the selected checks before and during this interview**, then click **Run three checks**. Keep the TEESRA tab in front.
4. Look for **Browser check on hold.** In the recorded run, TEESRA listed **ChatGPT · open tab**, showed **0 of 3 required passes**, and changed the toolbar badge to **HOLD**. The match means a ChatGPT tab was open. It does not establish that anyone sent a prompt.
5. To continue, close the ChatGPT tab and choose **Run three fresh checks**. To end the session, choose **Stop checks**.

![Regular Chrome recording showing consent, the inactive ChatGPT tab, and the resulting hold](brand/demo/background-chatgpt.gif)

[Watch the full-resolution MP4](brand/demo/background-chatgpt.mp4?raw=1). The recording shows the installed extension in regular Chrome. Idle time is trimmed, and the ending zooms in on the result.

Chrome grants tab and extension-list access when you load the extension. TEESRA starts reading the lists only after you agree to a session. **Full view** opens the larger panel with the optional Windows companion and Tayo invitation controls. The standalone hold controls the local check and practice question. In an integrated Tayo room, the host’s server also gates room actions.

If you already loaded an older copy from the same folder, replace its files and click **Reload** on the TEESRA card at `chrome://extensions`. If Chrome disables it after the update, review the new permissions and enable the extension. If Chrome says the manifest is missing, select the directory immediately containing `manifest.json`.

## Optional Windows checks

From the project root in PowerShell, run `.\native\windows\Install.ps1`. This builds the supplied C# source, runs its fixture test and registers a native messaging host for the current Windows user. The script requires the Windows .NET Framework C# compiler. Keep the manifest’s public key so the unpacked extension retains its registered ID.

Open **Full view** and choose **Include Windows apps** before giving consent. The companion checks process names in your Windows session and returns only recognized names. Its absence, refusal or failure puts that session on hold. The companion is an unsigned development build. To remove it, stop checking and run `.\native\windows\Uninstall.ps1`.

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

See the complete domain and extension name list in [the matching rules](extension/rules.js). The Windows list comes from Tayo’s checker. The privacy notice is available before consent. Tab contents, unrelated names, full URLs, audio, screenshots and keystrokes are outside the reporting format. Only the candidate sees individual matches. The server receives the outcome, run identifier, sequence and chosen scope. Tayo records state changes and server times. Standalone sessions use Chrome session storage. Stopping checks clears the session, and the extension also cleans up an expired session when it next wakes. The existing Tayo shared-room retention and host deletion rules apply to shared sessions.

Browser changes trigger checks during a session. A visible panel also checks about every five seconds. The background alarm requests a check every 30 seconds, subject to Chrome scheduling. The server lease expires **65 seconds** after its last accepted sample. On a disconnected client, the lease bounds continued access to server-protected actions. Screens or meeting links already delivered to participants cannot be recalled.

For platform limits, vendor evidence and the scope of the pilot, see [the feasibility note](RESEARCH.md).

## Development

Run `npm test` on Node 24+. This checks hostname boundaries, exact name matching, invitation validation, timing, replay rejection, stale and missing results, recovery and the protected HTTP endpoint. Run `.\native\windows\Install.ps1 -BuildOnly` to compile and fixture-test the companion without registering it.

To reproduce the browser test, run `npm ci`, `npx playwright install chromium`, then `npm run test:browser`. It loads the unchanged extension in an isolated Chrome for Testing profile with networking offline. It opens the actual toolbar popup, checks consent, performs three passes, detects a listed tab with the panel closed, and verifies recovery and withdrawal. The ChatGPT URL is intercepted with a local fixture. Set `SHIELD_TEST_EXTENSION` to test an extracted release and `SHIELD_TEST_CHROME` to use a local Chrome for Testing executable.

The Node reference server in `server/` exercises the room HTTP contract in development tests. The toolbar does its standalone checks directly in Chrome.

The extension, practice server and native host have no npm runtime dependencies. Original Google Flow artwork is in [brand](brand/). Geist is bundled under its [font license](extension/Geist-LICENSE.txt).

*Your consent starts the checks. You can stop them at any time.*
