export interface NotificationActionItem {
    index: number;
    label: string;
}

export interface NotificationItem {
    id: number;
    sourceTitle: string;
    title: string;
    body: string;
    timestampMs: number | null;
    order: number;
    resident: boolean;
    isTransient: boolean;
    forFeedback: boolean;
    sourceEnabled: boolean;
    actions: NotificationActionItem[];
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const ENTITY_MAP: Record<string, string> = {
    '&amp;': '&',
    '&lt;': '<',
    '&gt;': '>',
    '&quot;': '"',
    '&apos;': "'",
};

export function isPersistentNotification(
    item: Pick<NotificationItem, 'isTransient' | 'forFeedback' | 'sourceEnabled'>,
): boolean {
    return item.sourceEnabled && !item.isTransient && !item.forFeedback;
}

export function sortNotifications<T extends Pick<NotificationItem, 'timestampMs' | 'order'>>(
    items: readonly T[],
): T[] {
    return [...items].sort((a, b) => {
        const timeDiff = (b.timestampMs ?? -1) - (a.timestampMs ?? -1);
        if (timeDiff !== 0)
            return timeDiff;
        return b.order - a.order;
    });
}

export function normalizeBody(body: string | null | undefined, useMarkup: boolean): string {
    if (!body)
        return '';
    let text = body;
    if (useMarkup) {
        text = text
            .replace(/<[^>]*>/g, '')
            .replace(/&(amp|lt|gt|quot|apos);/g, match => ENTITY_MAP[match] ?? match);
    }
    return text.replace(/\s+/g, ' ').trim();
}

export function formatNotificationTime(timestampMs: number | null, now: Date): string {
    if (timestampMs === null || !Number.isFinite(timestampMs))
        return '';
    const date = new Date(timestampMs);
    const sameDay =
        date.getFullYear() === now.getFullYear() &&
        date.getMonth() === now.getMonth() &&
        date.getDate() === now.getDate();
    if (sameDay) {
        const h = String(date.getHours()).padStart(2, '0');
        const m = String(date.getMinutes()).padStart(2, '0');
        return `${h}:${m}`;
    }
    return `${MONTHS[date.getMonth()]} ${date.getDate()}`;
}

export function formatPillAccessibleName(
    time: string,
    metric: string,
    notificationCount: number,
    doNotDisturb: boolean,
): string {
    let name = `${time}; ${metric}`;
    if (notificationCount > 0) {
        const noun = notificationCount === 1 ? 'notification' : 'notifications';
        name += `; ${notificationCount} ${noun}`;
    }
    if (doNotDisturb)
        name += '; Do Not Disturb on';
    return name;
}
