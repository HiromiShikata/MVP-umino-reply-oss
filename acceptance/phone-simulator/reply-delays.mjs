export const replyDelaysByConnection = (entries) => {
  const pendingReplyAtByConnection = new Map();
  const completedDelays = [];
  for (const entry of entries) {
    if (typeof entry.connection !== 'number' || entry.direction !== 'out') continue;
    if (entry.type === 'input_audio_buffer.speech_stopped') {
      pendingReplyAtByConnection.set(entry.connection, Date.parse(entry.at));
    } else if (entry.type === 'response.output_audio.delta') {
      const replyAt = pendingReplyAtByConnection.get(entry.connection);
      if (replyAt !== undefined) {
        completedDelays.push(Date.parse(entry.at) - replyAt);
        pendingReplyAtByConnection.delete(entry.connection);
      }
    }
  }
  return completedDelays.map((delay) => Math.round(delay));
};

export const mapAtMost = async (items, limit, operation) => {
  if (!Number.isInteger(limit) || limit < 1) throw new RangeError('limit must be a positive integer');
  const results = new Array(items.length);
  let nextIndex = 0;
  const worker = async () => {
    while (true) {
      const index = nextIndex;
      nextIndex += 1;
      if (index >= items.length) return;
      results[index] = await operation(items[index], index);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
};
