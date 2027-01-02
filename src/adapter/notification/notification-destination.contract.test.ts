import { describe, expect, it } from 'vitest';
import { d1CallEndedNotifier } from './d1CallEndedNotifier';
import { deliverDueNotifications } from './deliverDueNotifications';

describe('notification destination delivery contract', () => {
  it('exposes the notifier and delivery worker entry points', () => {
    expect(typeof d1CallEndedNotifier).toBe('function');
    expect(typeof deliverDueNotifications).toBe('function');
  });
});
