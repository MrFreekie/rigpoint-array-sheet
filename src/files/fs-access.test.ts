import { afterEach, describe, expect, it, vi } from 'vitest';
import { pickSaveLocation } from './fs-access';

afterEach(() => vi.unstubAllGlobals());

describe('pickSaveLocation', () => {
  it('returns null when the person cancels', async () => {
    vi.stubGlobal('window', { showSaveFilePicker: async () => Promise.reject(new DOMException('cancelled', 'AbortError')) });
    expect(await pickSaveLocation('a.arraysheet.json')).toBeNull();
  });

  it('asks the person to press Save again when the browser says the press was too long ago, in plain words', async () => {
    vi.stubGlobal('window', { showSaveFilePicker: async () => Promise.reject(new DOMException('Must be handling a user gesture to show a file picker.', 'SecurityError')) });
    await expect(pickSaveLocation('a.arraysheet.json')).rejects.toThrow('Press Save again. Nothing was saved.');
    await expect(pickSaveLocation('a.arraysheet.json')).rejects.not.toThrow(/user gesture/);
  });

  it('lets any other failure through as it is', async () => {
    vi.stubGlobal('window', { showSaveFilePicker: async () => Promise.reject(new Error('disk full')) });
    await expect(pickSaveLocation('a.arraysheet.json')).rejects.toThrow('disk full');
  });
});
