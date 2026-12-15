/**
 * Reads server-sent events until the stream ends. The browser's own EventSource cannot send
 * a sign-in token. Only event names matter here: the dashboard reloads to get the details.
 */
export async function readEvents(
  body: ReadableStream<Uint8Array>,
  onEvent: (type: string) => void,
): Promise<void> {
  const reader = body.pipeThrough(new TextDecoderStream() as TransformStream<Uint8Array, string>).getReader();
  let rest = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    const lines = (rest + value).split('\n');
    rest = lines.pop() ?? ''; // the last line may still be arriving
    for (const line of lines) {
      if (line.startsWith('event:')) onEvent(line.slice(6).trim());
    }
  }
}
