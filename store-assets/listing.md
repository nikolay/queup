# QueUp 2.0 | Chrome Web Store

## Description

Save the video. Skip the extra tab.

QueUp keeps a watch queue for YouTube right in Chrome. Save a recommendation without leaving the video you're watching. Open the side panel to see what's next, drag videos into order and play them when you're ready.

- Click + Que on a video or recommendation, right-click a YouTube link, or use Alt+Shift+Q (Option+Shift+Q on Mac).
- Open Que from YouTube or the Chrome toolbar.
- Reorder with a mouse or the arrow keys. Undo a removal if you change your mind.
- Choose Play next or pick any saved video. Turn on automatic removal if you want finished videos cleared from the queue.

No Google authorization or YouTube channel required. The queue stays in your Chrome profile by default. Optional Chrome Sync can share small queues across your devices. QueUp has no account system, analytics or queue server.

Upgrading from QueUp 1.x? Your old Que playlist stays on YouTube. The local queue starts empty. Save any videos you want to keep using in QueUp. The extension no longer reads or changes YouTube playlists.

## Listing fields

- Category: Workflow & Planning
- Language: English (United States)
- Homepage: https://queup.io/
- Privacy policy: https://queup.io/privacy.html
- Support: https://github.com/nikolay/queup/issues
- Mature content: Off

## Media

- Store icon: `store-assets/queup-store-icon-128.png`
- Screenshot: `store-assets/queup-screenshot-1280x800.png`
- Small promo tile: `store-assets/queup-small-promo-tile-440x280.png`
- Social preview: `site/assets/share.png`
- Profile avatar: `store-assets/queup-avatar-120.png`
- YouTube channel banner: `store-assets/queup-youtube-channel-2048x1152.png`

## Privacy practices and permission justifications

- Single purpose: Let users save, organize and play a personal queue of YouTube videos in Chrome.
- YouTube site access (`https://www.youtube.com/*`): Add queue controls to watch pages and recommendations, identify video links and metadata, and detect main-player completion for users who opt in to automatic removal.
- Storage: Save the ordered list of selected video IDs, titles, durations and local preferences. Users can opt in to Chrome Sync for the queue.
- Active tab: Read the current video's URL and title when the user invokes QueUp from the toolbar or keyboard. This avoids persistent access to all tabs.
- Context menus: Provide Save to Que for YouTube links the user right-clicks.
- Side panel: Let users manage the queue alongside the current video.
- Remote code: No. All extension scripts, styles, fonts and illustrations ship with the package. Playing a video opens YouTube.
- Data handling: The extension processes YouTube page content and user-selected video links. No viewing history log, analytics, advertising, developer-controlled server or Google OAuth tokens. With sync enabled, Chrome can transmit queue data to Google under the user's Chrome settings.

Before release, replace the old playlist and sign-in copy, remove obsolete identity, tabs and Google API justifications, update media and review the dashboard's data disclosures against the privacy policy. The publishing workflow uploads the package only; it does not make these dashboard edits.
