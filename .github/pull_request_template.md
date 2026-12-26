# Summary

Integrates GNOME Shell notifications and Do Not Disturb mode into the Island. Adds a notification badge and count to the collapsed Pill, a Notifications tab in the Expanded View with activate, action, dismiss, clear-all, and DND controls, and a read-only bridge to `Main.messageTray` and `org.gnome.desktop.notifications` (`show-banners`) that never destroys GNOME notifications when the extension is disabled.

# Changes

- `src/notifications/model.ts`: pure helpers for filtering persistent notifications (excluding transient, feedback, and disabled-source items), sorting newest-first with arrival-order tie-breaking, normalizing plain and markup bodies, formatting same-day vs. older timestamps, and building the Pill accessible name with notification count and DND state.
- `src/notifications/store.ts`: `NotificationStore` bridging `Main.messageTray` sources/notifications and `org.gnome.desktop.notifications` (`show-banners`) into UI snapshots. Supports activate, invoke action, dismiss, clear non-resident notifications, and toggle Do Not Disturb, with full signal cleanup on destroy.
- `src/ui/notifications-panel.ts`: `NotificationsPanel` with DND toggle button, Clear button, empty state, scrollable list of notification cards (icon, source title, timestamp, wrapped title/body, dismiss button, and action buttons), and accessible labels/roles.
- `src/ui/island.ts`: adds the notification badge (icon, count, muted DND style) to the Pill, updates the Pill accessible name via `_syncPill`, adds the Notifications tab to `TabView`, and collapses the Expanded View via `_dismissExpanded` when activating a notification or invoking an action.
- `src/core/controller.ts`: wires `NotificationStore` to `Island` callbacks, pushes the initial snapshot, and destroys the store on extension disable.
- `static/stylesheet.css`: styles for the Pill notification badge/muted state, Notifications panel header, empty state, cards, dismiss button, and action buttons.
- `test/notifications.test.ts`: 5 unit tests covering persistent filtering, sorting, body normalization, timestamp formatting, and Pill accessible name formatting.
- `docs/NOTIFICATION_PLAN.md`: plan document for the GNOME notifications integration.
- `docs/ROADMAP.md`: checks off the GNOME Notifications plan and adds upcoming roadmap items.

# Type of change

- [ ] Bug fix
- [x] New feature
- [ ] Refactor or cleanup
- [ ] Styling only
- [x] Documentation
- [ ] Build or tooling

# How to test

1. `npm install`, then `make dev` (nested shell) or `make deploy` and toggle the extension in your session.
2. Trigger one or more desktop notifications (e.g. `notify-send "Test" "Hello"`). Confirm the notification icon and count appear on the Pill and update when dismissed.
3. Expand the Island and open the Notifications tab. Confirm cards show the app icon/name, timestamp, title, body, and any actions.
4. Click a notification or action button and confirm the Island collapses and the notification activates. Dismiss a single notification and test Clear (non-resident notifications should be cleared).
5. Toggle DND in the Notifications tab and confirm it stays in sync with GNOME's `show-banners` setting and updates the Pill badge/icon state.
6. Confirm System, Calendar, and Prayer tabs still work as expected.

Tested so far: `npm run typecheck` passes, `npm test` passes (22 tests), and `npm run build` succeeds. Not yet tested in a running GNOME Shell 50 session.

# Checklist

- [x] `npm run typecheck` passes
- [x] `npm test` passes
- [x] `npm run build` succeeds
- [ ] Tested on GNOME Shell 50
- [ ] Screenshots or a screen recording attached for UI changes
- [x] README or docs updated if behavior or settings changed
- [x] GSettings schema changes come with a default that suits existing users

Note for reviewers: no new GSettings schema keys were added; Do Not Disturb uses GNOME's existing `org.gnome.desktop.notifications` `show-banners` key.
