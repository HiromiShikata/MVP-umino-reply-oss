export interface ServerSentEvent {
  readonly event: string;
  readonly data: string;
}

const parseBlock = (block: string): ServerSentEvent | null => {
  let event = 'message';
  const dataLines: string[] = [];
  for (const line of block.split('\n')) {
    if (line.startsWith('event:')) {
      event = line.slice('event:'.length).trim();
    } else if (line.startsWith('data:')) {
      dataLines.push(line.slice('data:'.length).replace(/^ /, ''));
    }
  }
  return dataLines.length === 0 ? null : { event, data: dataLines.join('\n') };
};

export async function* readServerSentEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<ServerSentEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let chunk = await reader.read();
  while (!chunk.done) {
    buffer += decoder.decode(chunk.value, { stream: true });
    const blocks = buffer.split('\n\n');
    buffer = blocks.pop() ?? '';
    for (const block of blocks) {
      const parsed = parseBlock(block);
      if (parsed !== null) {
        yield parsed;
      }
    }
    chunk = await reader.read();
  }
  buffer += decoder.decode();
  const last = parseBlock(buffer);
  if (last !== null) {
    yield last;
  }
}
