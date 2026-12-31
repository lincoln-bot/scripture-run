/// <reference lib="webworker" />
import { clientsClaim } from "workbox-core";
import {
  addPlugins,
  cleanupOutdatedCaches,
  createHandlerBoundToURL,
  precacheAndRoute,
} from "workbox-precaching";
import { RangeRequestsPlugin } from "workbox-range-requests";
import { NavigationRoute, registerRoute } from "workbox-routing";

declare const self: ServiceWorkerGlobalScope;

// Activate updates without interrupting a run with a forced page refresh.
void self.skipWaiting();
clientsClaim();
cleanupOutdatedCaches();
// Android's audio element requests byte ranges even for locally cached MP3s.
addPlugins([new RangeRequestsPlugin()]);
precacheAndRoute(self.__WB_MANIFEST, {
  ignoreURLParametersMatching: [/^utm_/, /^fbclid$/, /^(safe|perf|starter)$/],
});

// Mirror the host's SPA fallback offline. Cached pages such as android.html
// match first, and scripts, models and audio never take this navigation route.
registerRoute(
  new NavigationRoute(createHandlerBoundToURL("/index.html"), {
    denylist: [/\.apk(?:\?|$)/i],
  }),
);
