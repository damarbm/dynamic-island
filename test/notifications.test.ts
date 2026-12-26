import assert from 'node:assert/strict';
import {test} from 'node:test';

import {
    formatNotificationTime,
    formatPillAccessibleName,
    isPersistentNotification,
    normalizeBody,
    sortNotifications,
} from '../src/notifications/model.ts';

test('filters out transient, feedback, and disabled-source notifications', () => {
    assert.equal(isPersistentNotification({isTransient: false, forFeedback: false, sourceEnabled: true}), true);
    assert.equal(isPersistentNotification({isTransient: true, forFeedback: false, sourceEnabled: true}), false);
    assert.equal(isPersistentNotification({isTransient: false, forFeedback: true, sourceEnabled: true}), false);
    assert.equal(isPersistentNotification({isTransient: false, forFeedback: false, sourceEnabled: false}), false);
});

test('sorts notifications newest-first with arrival order tie-breaker', () => {
    const sorted = sortNotifications([
        {id: 1, timestampMs: 1000, order: 1},
        {id: 2, timestampMs: 3000, order: 2},
        {id: 3, timestampMs: 3000, order: 4},
        {id: 4, timestampMs: null, order: 5},
    ]);
    assert.deepEqual(sorted.map(item => item.id), [3, 2, 1, 4]);
});

test('normalizes plain and markup notification bodies', () => {
    assert.equal(normalizeBody(null, false), '');
    assert.equal(normalizeBody('  App   updates\nready  ', false), 'App updates ready');
    assert.equal(
        normalizeBody('<b>Firefox</b> &amp; <i>12 others</i> &lt;ready&gt;', true),
        'Firefox & 12 others <ready>',
    );
});

test('formats same-day timestamps as time and older ones as date', () => {
    const now = new Date(2026, 11, 26, 15, 30);
    const earlierToday = new Date(2026, 11, 26, 9, 5).getTime();
    const yesterday = new Date(2026, 11, 25, 22, 0).getTime();

    assert.equal(formatNotificationTime(null, now), '');
    assert.equal(formatNotificationTime(earlierToday, now), '09:05');
    assert.equal(formatNotificationTime(yesterday, now), 'Dec 25');
});

test('formats Pill accessible name with notification count and DND state', () => {
    assert.equal(
        formatPillAccessibleName('Sat, Dec 26 · 20:45', '↓ 0 B/s', 0, false),
        'Sat, Dec 26 · 20:45; ↓ 0 B/s',
    );
    assert.equal(
        formatPillAccessibleName('Sat, Dec 26 · 20:45', '↓ 0 B/s', 1, false),
        'Sat, Dec 26 · 20:45; ↓ 0 B/s; 1 notification',
    );
    assert.equal(
        formatPillAccessibleName('Sat, Dec 26 · 20:45', '↓ 0 B/s', 3, true),
        'Sat, Dec 26 · 20:45; ↓ 0 B/s; 3 notifications; Do Not Disturb on',
    );
});
