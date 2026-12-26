/// <reference lib="webworker" />
import { clientsClaim } from "workbox-core";
import {
  addPlugins,
  cleanupOutdatedCaches,
  precacheAndRoute,
} from "workbox-precaching";
import { RangeRequestsPlugin } from "workbox-range-requests";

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
