import Gio from 'gi://Gio';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as MessageTray from 'resource:///org/gnome/shell/ui/messageTray.js';

import {
    isPersistentNotification,
    normalizeBody,
    sortNotifications,
    type NotificationItem,
} from './model.js';

export interface NotificationEntry extends NotificationItem {
    gicon: Gio.Icon | null;
    iconName: string | null;
}

export interface NotificationSnapshot {
    items: NotificationEntry[];
    doNotDisturb: boolean;
    hasClearable: boolean;
}

interface NotificationRecord {
    id: number;
    order: number;
    source: MessageTray.Source;
}

/**
 * Bridges GNOME Shell's Main.messageTray and desktop Do Not Disturb setting
 * into a clean snapshot for the Island UI. Never destroys GNOME notifications
 * when the extension is disabled.
 */
export class NotificationStore {
    private readonly _traySignals: number[] = [];
    private readonly _sourceSignals = new Map<MessageTray.Source, number[]>();
    private readonly _policySignals = new Map<MessageTray.Source, {policy: MessageTray.NotificationPolicy; id: number}>();
    private readonly _notificationSignals = new Map<MessageTray.Notification, number[]>();
    private readonly _records = new Map<MessageTray.Notification, NotificationRecord>();
    private readonly _byId = new Map<number, MessageTray.Notification>();
    private readonly _desktopNotifications: Gio.Settings | null;

    private _dndSignalId = 0;
    private _nextId = 1;
    private _nextOrder = 1;
    private _destroyed = false;

    constructor(private readonly _onChange: (snapshot: NotificationSnapshot) => void) {
        let desktopSettings: Gio.Settings | null = null;
        try {
            desktopSettings = new Gio.Settings({schema_id: 'org.gnome.desktop.notifications'});
        } catch {
            desktopSettings = null;
        }
        this._desktopNotifications = desktopSettings;
        if (this._desktopNotifications) {
            this._dndSignalId = this._desktopNotifications.connect(
                'changed::show-banners',
                () => this._emit(),
            );
        }

        const tray = Main.messageTray;
        this._traySignals.push(
            tray.connect('source-added', (_tray, source) => {
                this._attachSource(source);
                this._emit();
            }),
            tray.connect('source-removed', (_tray, source) => {
                this._detachSource(source);
                this._emit();
            }),
        );

        for (const source of tray.getSources())
            this._attachSource(source);
    }

    snapshot(): NotificationSnapshot {
        const entries: NotificationEntry[] = [];
        for (const [notification, record] of this._records) {
            const source = record.source;
            const actions = (notification.actions ?? []).map((action, index) => ({
                index,
                label: action.label || 'Open',
            }));
            const entry: NotificationEntry = {
                id: record.id,
                sourceTitle: source.title || 'Notification',
                title: notification.title || source.title || 'Notification',
                body: normalizeBody(notification.body, Boolean(notification.useBodyMarkup)),
                timestampMs: notification.datetime ? notification.datetime.to_unix() * 1000 : null,
                order: record.order,
                resident: Boolean(notification.resident),
                isTransient: Boolean(notification.isTransient),
                forFeedback: Boolean(notification.forFeedback),
                sourceEnabled: source.policy ? Boolean(source.policy.enable) : true,
                actions,
                gicon: notification.gicon ?? source.icon ?? null,
                iconName: notification.iconName ?? source.iconName ?? null,
            };
            if (isPersistentNotification(entry))
                entries.push(entry);
        }

        const items = sortNotifications(entries);
        const doNotDisturb = this._desktopNotifications
            ? !this._desktopNotifications.get_boolean('show-banners')
            : false;

        return {
            items,
            doNotDisturb,
            hasClearable: items.some(item => !item.resident),
        };
    }

    activate(id: number): void {
        this._byId.get(id)?.activate();
    }

    invokeAction(id: number, actionIndex: number): void {
        const notification = this._byId.get(id);
        notification?.actions?.[actionIndex]?.activate();
    }

    dismiss(id: number): void {
        this._byId.get(id)?.destroy(MessageTray.NotificationDestroyedReason.DISMISSED);
    }

    clearAll(): void {
        const toDismiss: MessageTray.Notification[] = [];
        for (const [notification, record] of this._records) {
            const sourceEnabled = record.source.policy ? Boolean(record.source.policy.enable) : true;
            if (!notification.resident && isPersistentNotification({
                isTransient: Boolean(notification.isTransient),
                forFeedback: Boolean(notification.forFeedback),
                sourceEnabled,
            }))
                toDismiss.push(notification);
        }
        for (const notification of toDismiss)
            notification.destroy(MessageTray.NotificationDestroyedReason.DISMISSED);
    }

    toggleDoNotDisturb(): void {
        if (!this._desktopNotifications)
            return;
        const showBanners = this._desktopNotifications.get_boolean('show-banners');
        this._desktopNotifications.set_boolean('show-banners', !showBanners);
    }

    destroy(): void {
        this._destroyed = true;

        if (this._desktopNotifications && this._dndSignalId) {
            this._desktopNotifications.disconnect(this._dndSignalId);
            this._dndSignalId = 0;
        }

        const tray = Main.messageTray;
        for (const id of this._traySignals)
            tray.disconnect(id);
        this._traySignals.length = 0;

        for (const source of [...this._sourceSignals.keys()])
            this._detachSource(source);

        for (const notification of [...this._notificationSignals.keys()])
            this._detachNotification(notification);

        this._records.clear();
        this._byId.clear();
    }

    private _emit(): void {
        if (!this._destroyed)
            this._onChange(this.snapshot());
    }

    private _attachSource(source: MessageTray.Source): void {
        if (this._sourceSignals.has(source))
            return;

        const ids = [
            source.connect('notification-added', (_src, notification) => {
                this._attachNotification(source, notification);
                this._emit();
            }),
            source.connect('notification-removed', (_src, notification) => {
                this._detachNotification(notification);
                this._emit();
            }),
            source.connect('destroy', () => {
                this._detachSource(source);
                this._emit();
            }),
        ];
        this._sourceSignals.set(source, ids);

        if (source.policy) {
            const policyId = source.policy.connect('notify::enable', () => this._emit());
            this._policySignals.set(source, {policy: source.policy, id: policyId});
        }

        for (const notification of source.notifications)
            this._attachNotification(source, notification);
    }

    private _detachSource(source: MessageTray.Source): void {
        const ids = this._sourceSignals.get(source);
        if (ids) {
            for (const id of ids)
                source.disconnect(id);
            this._sourceSignals.delete(source);
        }

        const policyEntry = this._policySignals.get(source);
        if (policyEntry) {
            policyEntry.policy.disconnect(policyEntry.id);
            this._policySignals.delete(source);
        }

        for (const [notification, record] of [...this._records]) {
            if (record.source === source)
                this._detachNotification(notification);
        }
    }

    private _attachNotification(
        source: MessageTray.Source,
        notification: MessageTray.Notification,
    ): void {
        if (this._records.has(notification))
            return;

        const id = this._nextId++;
        this._records.set(notification, {id, order: this._nextOrder++, source});
        this._byId.set(id, notification);

        const ids = [
            notification.connect('destroy', () => {
                this._detachNotification(notification);
                this._emit();
            }),
            notification.connect('notify::title', () => this._emit()),
            notification.connect('notify::body', () => this._emit()),
            notification.connect('notify::datetime', () => this._emit()),
            notification.connect('notify::is-transient', () => this._emit()),
            notification.connect('notify::for-feedback', () => this._emit()),
            notification.connect('notify::resident', () => this._emit()),
            notification.connect('action-added', () => this._emit()),
            notification.connect('action-removed', () => this._emit()),
        ];
        this._notificationSignals.set(notification, ids);
    }

    private _detachNotification(notification: MessageTray.Notification): void {
        const ids = this._notificationSignals.get(notification);
        if (ids) {
            for (const id of ids)
                notification.disconnect(id);
            this._notificationSignals.delete(notification);
        }

        const record = this._records.get(notification);
        if (record) {
            this._byId.delete(record.id);
            this._records.delete(notification);
        }
    }
}
