# GNOME Notifications Plan

## Goal

Add a Notifications tab to the Expanded View and a compact indicator in the Pill
so users can read, act on, and dismiss GNOME notifications (such as app update
alerts) later without needing access to the stock top-bar clock menu that the
Island covers.

## Decisions

- Read notifications directly from GNOME Shell's existing `Main.messageTray`
  (`getSources()`, `source-added`, `source-removed`, and per-source
  `notification-added` / `notification-removed` signals). Do not replace or
  intercept the D-Bus notification daemon.
- Filter out `isTransient` and `forFeedback` notifications so only persistent
  notifications meant to be read later (app updates, messages, system alerts)
  appear in the list.
- Sort notifications newest-first by `datetime` (falling back to arrival order).
- Bind Do Not Disturb directly to GNOME's own `org.gnome.desktop.notifications`
  `show-banners` GSettings key (DND is `!show-banners`) instead of inventing a
  separate setting, keeping the Island in sync with GNOME Quick Settings.
- Keep notification cards inside a vertical `St.ScrollView` so the Expanded View
  keeps a stable height regardless of how many notifications are queued.
- Keep pure filtering, sorting, and timestamp/accessibility formatting logic in
  a GNOME-independent module (`src/notifications/model.ts`) so it is unit-tested
  with plain Node, matching `src/metrics/proc.ts` and `src/prayer/`.
- Render notification bodies as plain text (stripping or escaping markup safely)
  to avoid Pango markup errors from untrusted app text.
- On extension `disable()`, disconnect all `MessageTray` and GSettings listeners
  without destroying GNOME's notifications.

## Architecture

- **`src/notifications/model.ts`** *(GNOME-independent)*:
  - Plain data structures (`NotificationItem`, `NotificationActionItem`).
  - Filtering (`isTransient`, `forFeedback`, disabled source policy),
    newest-first sorting, body text normalization, and accessible summary
    formatting.
- **`src/notifications/store.ts`** *(GNOME Shell bridge)*:
  - Subscribes to `Main.messageTray`, each `MessageTray.Source`, each
    `MessageTray.Notification`, and `org.gnome.desktop.notifications`
    (`changed::show-banners`).
  - Tracks every connected signal ID per object so removal and `destroy()` leave
    zero dangling handlers.
  - Exposes actions: `activate(id)`, `invokeAction(id, actionIndex)`,
    `dismiss(id)`, `clearAll()` (non-resident notifications only),
    `toggleDoNotDisturb()`, and `destroy()`.
- **`src/ui/notifications-panel.ts`**:
  - Implements the Notifications tab panel for `TabView`.
  - Header with title, Do Not Disturb toggle button, and `Clear` button
    (hidden/disabled when no clearable notifications exist).
  - Empty state (`No notifications`) matching `PrayerPanel`'s centered layout.
  - Scrollable list of notification cards showing app icon, app name,
    timestamp, title, wrapped body text, optional action buttons (e.g.,
    `Update`, `Open`), and a dismiss button.
  - Activating a notification or action collapses the Island so the target app
    can take focus cleanly.
- **`src/ui/island.ts` & `src/core/controller.ts`**:
  - Add a compact unread/count indicator in the Pill (hidden when count is 0,
    with a subtle muted state when DND is enabled) and include the count in the
    Pill's `accessible_name`.
  - Add the Notifications tab to `TabView` (`iconName: 'preferences-system-notifications-symbolic'`).
    Keep tab labels concise (or adjust tab padding / `min-width`) so 4 tabs fit
    cleanly without crowding.

## Implementation

- [ ] Add GNOME-independent notification model, filtering, sorting, and
  formatting in `src/notifications/model.ts`.
- [ ] Add `NotificationStore` in `src/notifications/store.ts` wrapping
  `Main.messageTray` and `org.gnome.desktop.notifications` (`show-banners`).
- [ ] Add `NotificationsPanel` in `src/ui/notifications-panel.ts` with header
  (DND toggle + Clear), empty state, scrollable cards, action buttons, and
  dismiss controls.
- [ ] Add the Pill notification indicator and register the Notifications tab in
  `src/ui/island.ts` and `static/stylesheet.css`.
- [ ] Wire `NotificationStore` lifecycle and callbacks in
  `src/core/controller.ts`.
- [ ] Ensure full keyboard accessibility (`can_focus`, `Atk.Role`, accessible
  names for cards, actions, dismiss, DND, and Clear).

## Verification

- [ ] Unit tests in `test/notifications.test.ts`:
  - Filtering out `isTransient` and `forFeedback` notifications.
  - Newest-first sorting and fallback ordering when timestamps match or are missing.
  - Plain-text body normalization and Pill accessible-name formatting.
- [ ] `npm run typecheck`, `npm test`, and `npm run build`.
- [ ] Nested GNOME Shell 50 smoke test (`make dev`):
  - Send test notifications via `notify-send` (normal, with `--action`, and
    transient) and verify only persistent ones appear in the Notifications tab.
  - Verify Pill indicator appears and updates on arrival, dismissal, and Clear.
  - Verify clicking a notification or action activates it and collapses the Island.
  - Verify DND toggle stays in sync with `gsettings get org.gnome.desktop.notifications show-banners`.
  - Verify enable/disable cycles cleanly with no errors or leaked signals.

## Completion Criteria

- Persistent notifications (such as app update alerts) remain readable in the
  Notifications tab after their banner disappears.
- Users can activate notifications, trigger notification actions, dismiss
  individual items, or clear all non-resident notifications.
- Do Not Disturb reflects and updates GNOME's system `show-banners` setting.
- Pill shows a compact indicator only when relevant and updates its accessible
  name.
- Extension disable leaves GNOME's own notification state intact and disconnects
  all signal handlers.
