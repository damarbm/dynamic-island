import Atk from 'gi://Atk';
import Clutter from 'gi://Clutter';
import Pango from 'gi://Pango';
import St from 'gi://St';

import {formatNotificationTime} from '../notifications/model.js';
import type {NotificationEntry, NotificationSnapshot} from '../notifications/store.js';

export interface NotificationsPanelCallbacks {
    onActivate: (id: number) => void;
    onAction: (id: number, actionIndex: number) => void;
    onDismiss: (id: number) => void;
    onClearAll: () => void;
    onToggleDoNotDisturb: () => void;
}

export class NotificationsPanel {
    readonly actor: St.BoxLayout;

    private readonly _dndButton: St.Button;
    private readonly _dndIcon: St.Icon;
    private readonly _clearButton: St.Button;
    private readonly _empty: St.BoxLayout;
    private readonly _scroll: St.ScrollView;
    private readonly _list: St.BoxLayout;

    constructor(private readonly _callbacks: NotificationsPanelCallbacks) {
        const title = new St.Label({
            text: 'Notifications',
            style_class: 'dynamic-island-notifications-title',
            x_expand: true,
            y_align: Clutter.ActorAlign.CENTER,
        });

        this._dndIcon = new St.Icon({
            icon_name: 'preferences-system-notifications-symbolic',
            icon_size: 14,
        });
        const dndContent = new St.BoxLayout({
            style_class: 'dynamic-island-notif-header-button-content',
            y_align: Clutter.ActorAlign.CENTER,
        });
        dndContent.add_child(this._dndIcon);
        dndContent.add_child(new St.Label({
            text: 'DND',
            y_align: Clutter.ActorAlign.CENTER,
        }));

        this._dndButton = new St.Button({
            style_class: 'dynamic-island-notif-header-button',
            accessible_name: 'Do Not Disturb',
            accessible_role: Atk.Role.TOGGLE_BUTTON,
            can_focus: true,
            child: dndContent,
        });
        this._dndButton.connect('clicked', () => this._callbacks.onToggleDoNotDisturb());

        this._clearButton = new St.Button({
            label: 'Clear',
            style_class: 'dynamic-island-notif-header-button',
            accessible_name: 'Clear all notifications',
            can_focus: true,
            visible: false,
        });
        this._clearButton.connect('clicked', () => this._callbacks.onClearAll());

        const header = new St.BoxLayout({
            style_class: 'dynamic-island-notifications-header',
            x_expand: true,
        });
        header.add_child(title);
        header.add_child(this._dndButton);
        header.add_child(this._clearButton);

        this._empty = new St.BoxLayout({
            style_class: 'dynamic-island-notifications-empty',
            accessible_name: 'No notifications',
            accessible_role: Atk.Role.STATUSBAR,
            vertical: true,
            x_align: Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.CENTER,
            x_expand: true,
            y_expand: true,
        });
        this._empty.add_child(new St.Icon({
            icon_name: 'preferences-system-notifications-symbolic',
            icon_size: 32,
            x_align: Clutter.ActorAlign.CENTER,
        }));
        this._empty.add_child(new St.Label({
            text: 'No notifications',
            x_align: Clutter.ActorAlign.CENTER,
        }));

        this._list = new St.BoxLayout({
            style_class: 'dynamic-island-notifications-list',
            vertical: true,
            x_expand: true,
        });

        this._scroll = new St.ScrollView({
            style_class: 'dynamic-island-notifications-scroll',
            hscrollbar_policy: St.PolicyType.NEVER,
            vscrollbar_policy: St.PolicyType.AUTOMATIC,
            overlay_scrollbars: true,
            x_expand: true,
            y_expand: true,
            visible: false,
            child: this._list,
        });

        this.actor = new St.BoxLayout({
            style_class: 'dynamic-island-notifications',
            accessible_name: 'Notifications',
            accessible_role: Atk.Role.PANEL,
            vertical: true,
            x_expand: true,
            y_expand: true,
        });
        this.actor.add_child(header);
        this.actor.add_child(this._empty);
        this.actor.add_child(this._scroll);
    }

    setNotifications(snapshot: NotificationSnapshot, now: Date): void {
        this._dndIcon.icon_name = snapshot.doNotDisturb
            ? 'notifications-disabled-symbolic'
            : 'preferences-system-notifications-symbolic';
        this._dndButton.accessible_name = snapshot.doNotDisturb
            ? 'Do Not Disturb, on'
            : 'Do Not Disturb, off';
        if (snapshot.doNotDisturb) {
            this._dndButton.add_style_class_name('dynamic-island-notif-dnd-active');
            this._dndButton.add_accessible_state(Atk.StateType.CHECKED);
        } else {
            this._dndButton.remove_style_class_name('dynamic-island-notif-dnd-active');
            this._dndButton.remove_accessible_state(Atk.StateType.CHECKED);
        }

        this._clearButton.visible = snapshot.hasClearable;
        this._list.destroy_all_children();

        if (snapshot.items.length === 0) {
            this._empty.show();
            this._scroll.hide();
            return;
        }

        this._empty.hide();
        this._scroll.show();

        for (const item of snapshot.items)
            this._list.add_child(this._buildCard(item, now));
    }

    private _buildCard(item: NotificationEntry, now: Date): St.BoxLayout {
        const icon = new St.Icon({
            style_class: 'dynamic-island-notif-icon',
            icon_size: 16,
            y_align: Clutter.ActorAlign.CENTER,
        });
        if (item.gicon)
            icon.gicon = item.gicon;
        else
            icon.icon_name = item.iconName || 'dialog-information-symbolic';

        const appLabel = new St.Label({
            text: item.sourceTitle,
            style_class: 'dynamic-island-notif-app',
            x_expand: true,
            y_align: Clutter.ActorAlign.CENTER,
        });
        appLabel.clutter_text.ellipsize = Pango.EllipsizeMode.END;

        const timeText = formatNotificationTime(item.timestampMs, now);
        const timeLabel = new St.Label({
            text: timeText,
            style_class: 'dynamic-island-notif-time',
            y_align: Clutter.ActorAlign.CENTER,
        });

        const meta = new St.BoxLayout({
            style_class: 'dynamic-island-notif-meta',
            x_expand: true,
        });
        meta.add_child(icon);
        meta.add_child(appLabel);
        if (timeText)
            meta.add_child(timeLabel);

        const titleLabel = new St.Label({
            text: item.title,
            style_class: 'dynamic-island-notif-title',
            x_expand: true,
        });
        titleLabel.clutter_text.line_wrap = true;
        titleLabel.clutter_text.line_wrap_mode = Pango.WrapMode.WORD_CHAR;
        titleLabel.clutter_text.ellipsize = Pango.EllipsizeMode.NONE;

        const textBox = new St.BoxLayout({
            style_class: 'dynamic-island-notif-text',
            vertical: true,
            x_expand: true,
        });
        textBox.add_child(meta);
        textBox.add_child(titleLabel);

        if (item.body) {
            const bodyLabel = new St.Label({
                text: item.body,
                style_class: 'dynamic-island-notif-body',
                x_expand: true,
            });
            bodyLabel.clutter_text.line_wrap = true;
            bodyLabel.clutter_text.line_wrap_mode = Pango.WrapMode.WORD_CHAR;
            bodyLabel.clutter_text.ellipsize = Pango.EllipsizeMode.NONE;
            textBox.add_child(bodyLabel);
        }

        const accessibleParts = [item.sourceTitle, item.title];
        if (item.body)
            accessibleParts.push(item.body);
        if (timeText)
            accessibleParts.push(timeText);

        const mainButton = new St.Button({
            style_class: 'dynamic-island-notif-main',
            accessible_name: accessibleParts.join(', '),
            can_focus: true,
            x_expand: true,
            child: textBox,
        });
        mainButton.connect('clicked', () => this._callbacks.onActivate(item.id));

        const dismissButton = new St.Button({
            style_class: 'dynamic-island-notif-dismiss',
            accessible_name: `Dismiss ${item.title}`,
            can_focus: true,
            y_align: Clutter.ActorAlign.START,
            child: new St.Icon({
                icon_name: 'window-close-symbolic',
                icon_size: 14,
            }),
        });
        dismissButton.connect('clicked', () => this._callbacks.onDismiss(item.id));

        const topRow = new St.BoxLayout({
            style_class: 'dynamic-island-notif-top',
            x_expand: true,
        });
        topRow.add_child(mainButton);
        topRow.add_child(dismissButton);

        const card = new St.BoxLayout({
            style_class: 'dynamic-island-notif-card',
            accessible_role: Atk.Role.SECTION,
            vertical: true,
            x_expand: true,
        });
        card.add_child(topRow);

        if (item.actions.length > 0) {
            const actionsRow = new St.BoxLayout({
                style_class: 'dynamic-island-notif-actions',
                x_expand: true,
            });
            for (const action of item.actions) {
                const actionButton = new St.Button({
                    label: action.label,
                    style_class: 'dynamic-island-notif-action',
                    accessible_name: `${action.label}, ${item.title}`,
                    can_focus: true,
                    x_expand: true,
                });
                actionButton.connect('clicked', () => this._callbacks.onAction(item.id, action.index));
                actionsRow.add_child(actionButton);
            }
            card.add_child(actionsRow);
        }

        return card;
    }
}
