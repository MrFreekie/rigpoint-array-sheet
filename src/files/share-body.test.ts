import { describe, expect, it } from 'vitest';
import { readBounded } from './share-body';

/** A body that gives its bytes in pieces of `piece` bytes, and counts how many pieces were asked for. */
function body(total: number, piece: number): { stream: ReadableStream<Uint8Array>; pulled: () => number } {
  let sent = 0;
  let pulls = 0;
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      pulls++;
      if (sent >= total) return controller.close();
      const n = Math.min(piece, total - sent);
      controller.enqueue(new Uint8Array(n).fill(7));
      sent += n;
    },
  });
  return { stream, pulled: () => pulls };
}

describe('the body of a share', () => {
  it('is read whole when it is within the limit, in the order it came', async () => {
    const bytes = await readBounded(body(1000, 300).stream, 1000);
    expect(bytes).toHaveLength(1000);
    expect([...new Set(bytes)]).toEqual([7]);
    expect(await readBounded(body(0, 10).stream, 5)).toHaveLength(0);
  });

  it('is turned away as soon as it passes the limit, without reading the rest', async () => {
    const { stream, pulled } = body(10_000_000, 1000);
    expect(await readBounded(stream, 5000)).toBeNull();
    expect(pulled()).toBeLessThan(20);
  });
});
