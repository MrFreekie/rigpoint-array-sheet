// The body of a shared file is read in pieces and counted as it comes, because a browser does not always state its size before it is
// read. A body over the limit is dropped as soon as the limit is passed, so a huge share never fills the memory of the service worker.

/** The bytes of a body, or null when it holds more than `max`, in which case no more of it is read. */
export async function readBounded(body: ReadableStream<Uint8Array>, max: number): Promise<Uint8Array<ArrayBuffer> | null> {
  const reader = body.getReader();
  const pieces: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > max) {
      await reader.cancel();
      return null;
    }
    pieces.push(value);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const p of pieces) {
    all.set(p, at);
    at += p.length;
  }
  return all;
}
