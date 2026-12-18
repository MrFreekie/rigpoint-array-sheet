import { describe, expect, it } from 'vitest';
import { qrMatrix } from '../print/qr';
import { estimateWidth } from '../print/array-image';
import { layoutRiggingPage } from '../print/pdf-layout';
import { CLOUD_URL_MAX, cloudUrlOf, isCloudUrl } from './cloud-url';

describe('cloud link', () => {
  it('accepts a short web address and nothing else', () => {
    for (const ok of ['https://example.com/a1', 'http://example.com', 'https://bit.ly/3xYz']) expect(isCloudUrl(ok)).toBe(true);
    for (const bad of ['', 'example.com', 'ftp://example.com', 'javascript:alert(1)', 'https://', 'https://exa mple.com', 'https://u:p@example.com', `https://example.com/${'a'.repeat(CLOUD_URL_MAX)}`]) expect(isCloudUrl(bad)).toBe(false);
  });

  it('refuses an address with a bracket, backslash, angle bracket, quote mark or character outside plain ASCII, which mean something inside a PDF string', () => {
    for (const bad of ['https://a.co/)/S/JavaScript/JS(app.alert(1)', 'https://a.co/x)', 'https://a.co/(x', 'https://a.co/x\\', 'https://a.co/<x>', 'https://a.co/"x', "https://a.co/'x", 'https://a.co/caf\u00e9', 'https://a.co/\u202ex', 'https://a.co/\u{1F600}']) expect(isCloudUrl(bad)).toBe(false);
    expect(isCloudUrl('https://a.co/x%29%28%5C?q=1&r=2#top')).toBe(true);
  });

  it('prints only a valid address', () => {
    expect(cloudUrlOf({ cloudUrl: ' https://example.com/x ' })).toBe('https://example.com/x');
    expect(cloudUrlOf({ cloudUrl: 'nonsense' })).toBe('');
    expect(cloudUrlOf({})).toBe('');
  });

  it('puts the heading, the invitation, the address, a QR code and two link areas under the notes, and nothing without one', () => {
    const base = { rows: [], fixations: [], subtitle: '', notes: 'Hello', qr: qrMatrix('https://example.test/'), qrUrl: 'https://example.test/' };
    const url = 'https://example.com/a1';
    const laid = layoutRiggingPage({ ...base, cloud: { url, qr: qrMatrix(url) } }, estimateWidth);
    const texts = laid.ops.flatMap((o) => (o.op === 'text' ? [o.text] : []));
    expect(texts).toContain('Cloud Link');
    expect(texts).toContain(url);
    expect(texts.join(' ')).toContain('most up to date');
    expect(texts.indexOf('Notes')).toBeLessThan(texts.indexOf('Cloud Link'));
    expect(laid.links).toHaveLength(2);
    expect(laid.links!.every((l) => l.url === url && l.w > 0 && l.h > 0)).toBe(true);
    const none = layoutRiggingPage(base, estimateWidth);
    expect(none.links).toEqual([]);
    expect(none.ops.some((o) => o.op === 'text' && o.text === 'Cloud Link')).toBe(false);
  });
});
