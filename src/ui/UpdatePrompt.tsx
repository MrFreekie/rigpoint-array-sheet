// Offline readiness and "Update available, reload". A new version waits until the person chooses to
// reload. It never replaces the app in the middle of an edit.

import { useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';

const UPDATE_CHECK_MS = 60 * 60 * 1000;

/** Set once the person has been told the app works offline, so a later visit does not say it again. */
const OFFLINE_TOLD = 'rigpoint-offline-told';

/** True the first time only, on this device. A browser that keeps nothing says it each time, which is harmless. */
function firstTimeTold(): boolean {
  try {
    if (localStorage.getItem(OFFLINE_TOLD) !== null) return false;
    localStorage.setItem(OFFLINE_TOLD, '1');
  } catch {
    // Storage is refused: say it, as there is no way to know it was said before.
  }
  return true;
}

export function UpdatePrompt({ dirty }: { dirty: boolean }) {
  // "Ready to work offline" is said once for this install, in the page under the header, where it covers no button or box, and it stays
  // until it is dismissed, so it is not gone before it is read and does not move the page when it goes.
  const [told, setTold] = useState(false);
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onOfflineReady() {
      setTold(firstTimeTold());
    },
    onRegisteredSW(_url, registration) {
      // A laptop left open on site still hears about new versions.
      if (registration) setInterval(() => void registration.update().catch(() => undefined), UPDATE_CHECK_MS);
    },
  });

  const reload = () => {
    if (
      dirty &&
      !window.confirm(
        'Reload to update? Your unsaved changes are kept by autosave in this browser and will be offered back after the reload.',
      )
    ) {
      return;
    }
    void updateServiceWorker(true);
  };

  if (needRefresh) {
    return (
      <section className="banner banner-check" aria-labelledby="update-heading" role="status">
        <h2 id="update-heading">Update available, reload</h2>
        <p>A new version of the app is ready. It will be used after you reload.</p>
        <p className="banner-actions">
          <button type="button" className="button primary" onClick={reload}>
            Reload
          </button>
        </p>
      </section>
    );
  }
  if (told) {
    return (
      <p className="banner" role="status" data-testid="offline-ready">
        Ready to work offline: the app is stored in this browser.{' '}
        <button type="button" className="button" onClick={() => setTold(false)}>
          Dismiss
        </button>
      </p>
    );
  }
  return null;
}
