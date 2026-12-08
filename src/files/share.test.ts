import { afterEach, describe, expect, it, vi } from 'vitest';
import { canShareFiles, shareFile } from './share';

const file = new File(['x'], 'sheet.pdf', { type: 'application/pdf' });
const refuses = (name: string) => () => Promise.reject(new DOMException('no', name));

describe('sharing a file', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is offered only where the browser can share files', () => {
    vi.stubGlobal('navigator', {});
    expect(canShareFiles()).toBe(false);
    vi.stubGlobal('navigator', { share: () => Promise.resolve(), canShare: () => false });
    expect(canShareFiles()).toBe(false);
    vi.stubGlobal('navigator', { share: () => Promise.resolve(), canShare: () => true });
    expect(canShareFiles()).toBe(true);
  });

  it('says what became of the share', async () => {
    const share = vi.fn(() => Promise.resolve());
    vi.stubGlobal('navigator', { share });
    expect(await shareFile(file)).toBe('shared');
    expect(share).toHaveBeenCalledWith({ files: [file] });
    for (const [name, outcome] of [['AbortError', 'cancelled'], ['NotAllowedError', 'blocked'], ['DataError', 'failed']] as const) {
      vi.stubGlobal('navigator', { share: refuses(name) });
      expect(await shareFile(file)).toBe(outcome);
    }
  });
});
