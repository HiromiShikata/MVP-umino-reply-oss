export async function* readServerSentEventData(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let dataLines: string[] = [];
  const consume = (line: string): string | null => {
    if (line === '') {
      if (dataLines.length === 0) {
        return null;
      }
      const data = dataLines.join('\n');
      dataLines = [];
      return data;
    }
    if (line.startsWith('data:')) {
      dataLines.push(line.slice(5).replace(/^ /, ''));
    }
    return null;
  };
  for (;;) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    buffer += decoder.decode(value, { stream: true });
    let newline = buffer.indexOf('\n');
    while (newline >= 0) {
      const line = buffer.slice(0, newline).replace(/\r$/, '');
      buffer = buffer.slice(newline + 1);
      const data = consume(line);
      if (data !== null) {
        yield data;
      }
      newline = buffer.indexOf('\n');
    }
  }
  buffer += decoder.decode();
  if (buffer !== '') {
    const data = consume(buffer.replace(/\r$/, ''));
    if (data !== null) {
      yield data;
    }
  }
  const last = consume('');
  if (last !== null) {
    yield last;
  }
}
