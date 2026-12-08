// Hand a file the app has just made to the device's own share sheet, so it can go straight into a message or an email.
// The app sends nothing itself: the person picks where it goes, or closes the sheet.

/** Blocked: the browser wants a fresh tap, which happens when making the file took too long after the last one. */
export type ShareOutcome = 'shared' | 'cancelled' | 'blocked' | 'failed';

/** Whether this browser can put a PDF in a share sheet. The Share buttons are only shown where it can. */
export function canShareFiles(): boolean {
  try {
    const sample = new File([''], 'sample.pdf', { type: 'application/pdf' });
    return typeof navigator.share === 'function' && navigator.canShare?.({ files: [sample] }) === true;
  } catch {
    return false;
  }
}

export async function shareFile(file: File): Promise<ShareOutcome> {
  try {
    await navigator.share({ files: [file] });
    return 'shared';
  } catch (e) {
    const name = e instanceof Error || e instanceof DOMException ? e.name : '';
    if (name === 'AbortError') return 'cancelled';
    return name === 'NotAllowedError' ? 'blocked' : 'failed';
  }
}
