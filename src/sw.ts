/// <reference lib="webworker" />
// Service worker: precaches the app shell (including the PDF reader) so the app works with no
// network, waits for the person before updating, and receives files shared from Android
// (share_target). It never sends anything anywhere.

import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { MAX_FILE_BYTES, MAX_PDF_BYTES } from './files/limits';
import { readBounded } from './files/share-body';
import { SHARE_ACTION, SHARE_CACHE, SHARE_FIELD, SHARE_FORM_OVERHEAD_BYTES, SHARE_KEY, SHARE_NAME_HEADER, SHARE_PARAM, shareNameToHeader } from './files/share-constants';

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: (string | { url: string; revision: string | null })[] };

const scope = self.registration.scope;
const sharePath = new URL(SHARE_ACTION, scope).pathname;

// Before Workbox's routes: Workbox only handles GET, the share arrives as a POST.
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method === 'POST' && url.pathname === sharePath) {
    event.respondWith(receiveShare(event.request));
  }
});

async function receiveShare(request: Request): Promise<Response> {
  const back = (marker: string) => Response.redirect(new URL(`./?${SHARE_PARAM}=${marker}`, scope).href, 303);
  const most = Math.max(MAX_FILE_BYTES, MAX_PDF_BYTES);
  // The size the sender states is looked at first when there is one: a browser does not always give it to a service worker.
  const stated = Number(request.headers.get('content-length'));
  if (Number.isFinite(stated) && stated > most + SHARE_FORM_OVERHEAD_BYTES) return back('too-large');
  try {
    // Either way the body is counted as it is read, and dropped when it passes the limit, so a huge body never fills the memory.
    const bytes = request.body ? await readBounded(request.body, most + SHARE_FORM_OVERHEAD_BYTES) : new Uint8Array();
    if (bytes === null) return back('too-large');
    const form = await new Response(bytes, { headers: { 'content-type': request.headers.get('content-type') ?? '' } }).formData();
    const file = form.get(SHARE_FIELD);
    if (!(file instanceof File)) return back('none');
    if (file.size > most) return back('too-large');
    const cache = await caches.open(SHARE_CACHE);
    await cache.put(
      SHARE_KEY,
      new Response(file, {
        headers: { 'Content-Type': file.type || 'application/octet-stream', [SHARE_NAME_HEADER]: shareNameToHeader(file.name) },
      }),
    );
    return back('1');
  } catch {
    // A body that cannot be read, or a cache that will not take the file: the person is told, and the app opens as usual.
    return back('failed');
  }
}

precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();
// Any navigation (including ?shared=1) gets the cached app shell, so it opens offline.
registerRoute(new NavigationRoute(createHandlerBoundToURL('index.html')));

// The new version waits until the person chooses "Reload" in the update prompt.
self.addEventListener('message', (event) => {
  if ((event.data as { type?: string } | null)?.type === 'SKIP_WAITING') void self.skipWaiting();
});
