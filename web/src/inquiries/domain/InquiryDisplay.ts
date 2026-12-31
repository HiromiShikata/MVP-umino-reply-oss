export const formatInquiryTime = (iso: string) =>
  new Intl.DateTimeFormat('ja-JP', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Tokyo',
  }).format(new Date(iso));

const japanTimeFormat = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('ja-JP', { ...options, timeZone: 'Asia/Tokyo' });

export const formatInquiryMessageTime = (iso: string) =>
  japanTimeFormat({ hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso));

export const formatInquiryMessageDate = (iso: string) =>
  japanTimeFormat({ month: 'numeric', day: 'numeric' }).format(new Date(iso));

export const inquiryRequesterLabel = (channel: 'web' | 'phone') => (channel === 'web' ? 'Web の訪問者' : '番号非表示');
