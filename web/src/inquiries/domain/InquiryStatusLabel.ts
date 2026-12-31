export const inquiryStatusLabel = (status: 'todo' | 'handoff' | 'done' | 'answered') =>
  ({ todo: '要対応', handoff: '引き継ぎ中', done: '対応済み', answered: '回答済み' })[status];
