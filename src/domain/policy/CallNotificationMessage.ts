const domainLike = /[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g;

export const neutralizeSpokenText = (value: string): string =>
  value
    .replace(/[\n\r]/g, '')
    .replace(/</g, '（')
    .replace(/>/g, '）')
    .replace(/@/g, '＠')
    .replace(/\*/g, '＊')
    .replace(/_/g, '＿')
    .replace(/~/g, '～')
    .replace(/`/g, '｀')
    .replace(/\[/g, '（')
    .replace(/\]/g, '）')
    .replace(/:\/\//g, '：//')
    .replace(domainLike, (domain) => domain.replaceAll('.', '．'))
    .slice(0, 1000);

export const callNotificationMessage = (input: {
  purpose: string | null;
  companyName: string | null;
  personName: string | null;
  callbackPhoneNumber: string | null;
  callerPhoneNumber: string | null;
  startedAt: string;
  callUrl: string;
}): { subject: string; text: string } => {
  const value = (item: string | null, fallback = '聞き取れませんでした') =>
    item === null || item === '' ? fallback : neutralizeSpokenText(item);
  const time = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Tokyo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
    .format(new Date(input.startedAt))
    .replace(' ', ' ');
  return {
    subject: `電話受付: ${value(input.companyName)}`,
    text: [
      `用件: ${value(input.purpose)}`,
      `会社名: ${value(input.companyName)}`,
      `お名前: ${value(input.personName)}`,
      `折り返し先: ${value(input.callbackPhoneNumber)}`,
      `発信番号: ${value(input.callerPhoneNumber, '非通知')}`,
      `時刻: ${time}`,
      `通話の URL: ${input.callUrl}`,
    ].join('\n'),
  };
};
