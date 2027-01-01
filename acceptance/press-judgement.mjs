export const PRESS_LIMIT_MS = 3000;

export const judgePress = ({ pressedAt, lastChangeAt, settled, limitMs }) => {
  if (pressedAt === null) return { verdict: 'not-pressed', elapsedMs: null };
  if (!settled) return { verdict: 'unsettled', elapsedMs: null };
  if (lastChangeAt === null || lastChangeAt < pressedAt) return { verdict: 'dead', elapsedMs: null };
  const elapsedMs = lastChangeAt - pressedAt;
  return { verdict: elapsedMs <= limitMs ? 'responded' : 'slow', elapsedMs };
};
