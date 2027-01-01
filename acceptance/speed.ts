export class NotImplementedError extends Error {}

export const measureFirstCharacter = async (url: URL, init: RequestInit): Promise<number> => {
  const started = performance.now();
  const response = await fetch(url, init);
  if (response.status === 501)
    throw new NotImplementedError(`${url.pathname} answers 501 in the running product (not implemented yet)`);
  if (!response.ok) throw new Error(`${url.pathname} answered ${response.status}`);
  if (!response.body) throw new Error(`${url.pathname} has no readable body`);
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  const answerArrived = (event: Record<string, unknown>): boolean =>
    (typeof event.text === 'string' && event.text.length > 0) ||
    (typeof event.message === 'object' &&
      event.message !== null &&
      'body' in event.message &&
      typeof event.message.body === 'string' &&
      event.message.body.length > 0);
  const parseEvent = (block: string): Record<string, unknown> | undefined => {
    const data = block
      .split(/\r?\n/)
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice('data:'.length).trim())
      .join('');
    return data.length > 0 ? (JSON.parse(data) as Record<string, unknown>) : undefined;
  };
  const processEvents = (): boolean => {
    const blocks = buffer.split(/\r?\n\r?\n/);
    buffer = blocks.pop() ?? '';
    for (const block of blocks) {
      const event = parseEvent(block);
      if (event && answerArrived(event)) return true;
    }
    return false;
  };
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) {
        buffer += decoder.decode();
        if (processEvents() || (buffer.length > 0 && answerArrived(parseEvent(buffer) ?? {}))) {
          return performance.now() - started;
        }
        throw new Error(`${url.pathname} ended before any answer character`);
      }
      buffer += decoder.decode(chunk.value, { stream: true });
      if (processEvents()) return performance.now() - started;
    }
  } finally {
    await reader.cancel();
  }
};

export const nearestRank = (samples: readonly number[], percentile: number): number => {
  if (samples.length === 0) throw new Error('no samples');
  const sorted = [...samples].sort((left, right) => left - right);
  const index = Math.min(sorted.length, Math.max(1, Math.ceil((percentile / 100) * sorted.length)));
  return sorted[index - 1] ?? Number.NaN;
};
