# QueUp 2.0

**Save the video. Skip the extra tab.** QueUp is a local-first YouTube watch queue for desktop Chrome. Save videos while browsing, reorder them and choose what to play next. No Google authorization, backend, YouTube Data API or playlist edits.

[Website](https://queup.io/) · [Chrome Web Store](https://chromewebstore.google.com/detail/queup/fldmblmmafcjlpgnoppjdpkfkkeejnkk) · [Privacy](https://queup.io/privacy.html) · [Support](https://github.com/nikolay/queup/issues)

![QueUp watch queue with three saved videos](site/assets/share.png)

## Using QueUp

- Select **+ Que** on a YouTube watch page or recommendation. Select the checkmarked **Que** button to remove it.
- Right-click a YouTube link and choose **Save to Que**, or press **Alt+Shift+Q** (Option+Shift+Q on Mac) on a video. Customize the shortcut at `chrome://extensions/shortcuts`.
- Use **Open Que** on YouTube for the side panel, or open the toolbar popup. Drag a row by its handle or focus the handle and press the up/down arrows. Use **Undo** after removing a row.
- Select a video to play it, or choose **Play next** to advance from a queued video, wrapping to the first item. Playback uses the active YouTube tab if possible. QueUp does not start a new video automatically.
- In settings, optionally enable **Remove finished videos**. This uses the main player's end event on standard watch pages, not watch history, previews, ads or a percentage threshold.

## Data and upgrades

By default, saved IDs, available titles, durations, order and settings live in this Chrome profile. Opening the queue uses bundled illustrations, not requests to thumbnail servers. The extension only adds controls on `https://www.youtube.com/*`.

**Chrome Sync is optional and off by default.** Enable it separately on each device. Enabling merges the local queue first, deduplicating by ID. Chrome handles replication according to your browser settings. The queue is a single snapshot (up to 8,100 serialized bytes); simultaneous edits on different devices are last-write-wins. Oversized writes are rejected. Disable sync to continue locally. Disabling leaves the synced copy in place; remove entries with sync enabled to remove them there too.

**Coming from 1.x?** The extension clears its old playlist cache and session data, not your private YouTube playlist. Your new queue starts empty. Save videos again from the playlist if you want them in QueUp. To revoke an old authorization, visit [Google Account connections](https://myaccount.google.com/connections). QueUp 2 never reads or modifies Watch Later or the old Que playlist.

## Development

Use Node.js 24 and Chrome 116 or newer. From the repository root:

```sh
npm ci
npm run build
```

At `chrome://extensions`, turn on Developer mode and choose **Load unpacked** with the `extension/` directory. After editing TypeScript, rebuild, reload the extension and refresh open YouTube tabs. No developer credentials are needed.

- `src/queue.ts`: queue operations and URL validation. `src/background.ts`: service worker, serialized storage changes, badge, shortcuts and context menu.
- `src/content.ts`: YouTube controls and optional playback cleanup. `src/popup.ts`: shared popup and side panel.
- `extension/`: manifest, UI, icons and ignored `build/` output. Only this directory is packaged.
- `site/`: static GitHub Pages site for queup.io. Preview with a static server rooted there. The public links use the canonical domain.

## Checks and assets

```sh
npm run check
npx playwright install chromium
npm run test:browser
npm run promo
```

The checks verify generated bitmaps, TypeScript, manifest permissions, version alignment and queue operations. Browser tests load the unpacked extension into an isolated Chromium profile with synthetic YouTube pages and media. They do not connect to a personal account or test cross-device replication. Set `QUEUP_SHOTS` to a directory to capture previews. Before releasing, smoke-test the actual YouTube layouts, shortcuts, context menu and side panel in Chrome.

Run `npm run assets` after editing the logo, channel banner or `assets/bitmaps.json`. The generator uses @resvg/resvg-js and bundled Figtree. The build copies Bricolage Grotesque and its license from Fontsource. `npm run promo` captures the actual popup with sample videos, then renders the site preview, social card and Chrome Web Store graphics. Commit updated static assets. CI runs the checks and uploads generated artwork for inspection.

## Publishing

GitHub Pages deploys `site/` via the Pages workflow. Update the Chrome Web Store dashboard separately using [listing copy, permissions and media](store-assets/listing.md). Review both the listing and privacy disclosures before submitting 2.0. Package uploads do not update those fields.

Match the version in the extension manifest, package and lockfile. Run **Tag Extension Release** and check `confirm_publish`. After pushing `extension-v<version>`, it starts **Publish Chrome Extension** on that exact tag. Pushing a matching tag directly with Git also starts publishing. Both paths submit for review and request automatic publication after approval.

Check the separate **Publish Chrome Extension** run for the upload and submission result. If dispatch failed and no publish run exists for the tag, rerun only the failed dispatch job. Do not upload the same version twice. Manual publishing also supports upload-only and staged publishing; **Release Approved Chrome Extension** releases an approved staged version.

Publishing uses repository secrets `CWS_EXTENSION_ID`, `CWS_PUBLISHER_ID` and `CWS_SERVICE_ACCOUNT_JSON` for the Chrome Web Store API, not for the extension. Keep the existing publisher service account and its token creation access. The workflow requires `CWS_CRX_PRIVATE_KEY` and refuses unsigned uploads. It produces a `queup-upload-public-key` artifact containing only the matching RSA public key for **Package > Verified CRX uploads**. Store enforcement is a separate dashboard setting. Keep the private key backed up securely outside the repository. Never put publisher credentials in the extension.

Sponsorship links are configured in [FUNDING.yml](.github/FUNDING.yml).
