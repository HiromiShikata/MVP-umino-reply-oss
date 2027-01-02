export type NotificationDeliveryFailure = `http_${number}` | 'network_error' | 'mail_error' | 'webhook_unreadable';

export const notificationDeliveryFailure = (error: unknown, kind: 'email' | 'webhook'): NotificationDeliveryFailure => {
  if (kind === 'email') return 'mail_error';
  if (error instanceof Error && /^http_\d+$/.test(error.message)) return error.message as NotificationDeliveryFailure;
  if (error instanceof DOMException && error.name === 'OperationError') return 'webhook_unreadable';
  return 'network_error';
};
