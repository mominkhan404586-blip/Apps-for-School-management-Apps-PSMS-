/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-8abc6ea3'], (function (workbox) { 'use strict';

  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "pwa-maskable-512x512.png",
    "revision": "9597eb9082cef07e72b238d1ca6025fa"
  }, {
    "url": "pwa-512x512.png",
    "revision": "a92e8cd5ba97e339938fed95c1063b90"
  }, {
    "url": "pwa-192x192.png",
    "revision": "9a2eb41b9d67302738428c465e7626e3"
  }, {
    "url": "official-app-icon.png",
    "revision": "0a7c2d939786cf5c38a9266d096f4da8"
  }, {
    "url": "icon.svg",
    "revision": "e558c623ef3a1c86f9bc54e5c2141119"
  }, {
    "url": "favicon.png",
    "revision": "4e8f09fa9a63723bc82cfe3b62071efb"
  }, {
    "url": "favicon.ico",
    "revision": "35211c3d6f66697f2c7e0c0cf588ebef"
  }, {
    "url": "favicon-48x48.png",
    "revision": "cabcf07d85bf82f217ac8cc37b511abb"
  }, {
    "url": "favicon-32x32.png",
    "revision": "e3c8380d42da2e068657cb6695afdc0c"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "3a142eeb4e414f891dd450e2ab82af67"
  }, {
    "url": "assets/workbox-window.prod.es5-Bd17z0YL.js",
    "revision": null
  }, {
    "url": "assets/vendor-ui-jG0KD7y2.js",
    "revision": null
  }, {
    "url": "assets/vendor-react-DCv6mZ83.js",
    "revision": null
  }, {
    "url": "assets/vendor-qr-CPC48jVs.js",
    "revision": null
  }, {
    "url": "assets/vendor-firebase-DCuGbIsy.js",
    "revision": null
  }, {
    "url": "assets/vendor-charts-C7e0-Crg.js",
    "revision": null
  }, {
    "url": "assets/rolldown-runtime-XKyaHtl9.js",
    "revision": null
  }, {
    "url": "assets/index-P_SlLB4S.css",
    "revision": null
  }, {
    "url": "assets/index-DcEQXemi.js",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "3a142eeb4e414f891dd450e2ab82af67"
  }, {
    "url": "favicon-32x32.png",
    "revision": "e3c8380d42da2e068657cb6695afdc0c"
  }, {
    "url": "favicon-48x48.png",
    "revision": "cabcf07d85bf82f217ac8cc37b511abb"
  }, {
    "url": "favicon.ico",
    "revision": "35211c3d6f66697f2c7e0c0cf588ebef"
  }, {
    "url": "favicon.png",
    "revision": "4e8f09fa9a63723bc82cfe3b62071efb"
  }, {
    "url": "official-app-icon.png",
    "revision": "0a7c2d939786cf5c38a9266d096f4da8"
  }, {
    "url": "pwa-192x192.png",
    "revision": "9a2eb41b9d67302738428c465e7626e3"
  }, {
    "url": "pwa-512x512.png",
    "revision": "a92e8cd5ba97e339938fed95c1063b90"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "9597eb9082cef07e72b238d1ca6025fa"
  }, {
    "url": "manifest.webmanifest",
    "revision": "8310c673bcdef20151b17431c098bf80"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(({
    request
  }) => request.mode === "navigate" || request.destination === "document", new workbox.NetworkOnly(), 'GET');
  workbox.registerRoute(({
    url
  }) => url.pathname.startsWith("/api/"), new workbox.NetworkFirst({
    "cacheName": "psms-api-cache",
    "networkTimeoutSeconds": 5,
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 50,
      maxAgeSeconds: 86400
    })]
  }), 'GET');
  workbox.registerRoute(({
    url
  }) => /\/(?:favicon[^/]*|apple-touch-icon\.png|official-app-icon\.png|pwa-[^/]+\.png|manifest\.webmanifest)$/i.test(url.pathname), new workbox.NetworkFirst({
    "cacheName": "psms-site-icons-v2",
    "networkTimeoutSeconds": 3,
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 20,
      maxAgeSeconds: 86400
    })]
  }), 'GET');
  workbox.registerRoute(({
    request
  }) => request.destination === "image", new workbox.CacheFirst({
    "cacheName": "psms-image-cache-v2",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 100,
      maxAgeSeconds: 2592000
    })]
  }), 'GET');

}));
