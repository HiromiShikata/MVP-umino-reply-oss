export const isAllowedWebhookUrl = (kind: 'slack' | 'teams' | 'google_chat', value: string): boolean => {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (
    url.protocol !== 'https:' ||
    url.username !== '' ||
    url.password !== '' ||
    (url.port !== '' && url.port !== '443')
  )
    return false;
  const host = url.hostname.toLowerCase();
  if (kind === 'slack') return host === 'hooks.slack.com';
  if (kind === 'google_chat') return host === 'chat.googleapis.com' && url.pathname.startsWith('/v1/spaces/');
  return host.endsWith('.logic.azure.com') || host.endsWith('.api.powerplatform.com');
};
