/* Shared by popup.js and background.js (loaded with <script> / importScripts). */
/* global chrome */
var JH = (function () {
  "use strict";

  var SITE_LABEL = {
    wttj: "Welcome to the Jungle",
    indeed: "Indeed",
    hellowork: "HelloWork",
    meteojob: "Meteojob",
  };

  var TAB_PATTERNS = [
    "https://www.welcometothejungle.com/*",
    "https://*.indeed.com/*",
    "https://*.indeed.fr/*",
    "https://www.hellowork.com/*",
    "https://www.meteojob.com/*",
  ];

  var DEFAULTS = { apiUrl: "http://localhost:3000", token: "local-dev", reminders: true, lastConfig: null };

  function getSettings() {
    return new Promise(function (resolve) {
      chrome.storage.local.get(DEFAULTS, function (v) {
        resolve(v);
      });
    });
  }

  function setSettings(patch) {
    return new Promise(function (resolve) {
      chrome.storage.local.set(patch, resolve);
    });
  }

  function normalizeUrl(u) {
    return String(u || "").trim().replace(/\/+$/, "");
  }

  async function apiFetch(path, opts) {
    var s = await getSettings();
    var base = normalizeUrl(s.apiUrl);
    if (!base) throw new Error("Set the dashboard URL first (Connection).");
    var res;
    try {
      res = await fetch(base + path, {
        method: (opts && opts.method) || "GET",
        headers: Object.assign(
          { Authorization: "Bearer " + (s.token || "") },
          opts && opts.body ? { "Content-Type": "application/json" } : {},
        ),
        body: opts && opts.body ? JSON.stringify(opts.body) : undefined,
      });
    } catch (e) {
      throw new Error("Cannot reach the dashboard at " + base + ". Is it running / is the URL right?");
    }
    var data = await res.json().catch(function () {
      return {};
    });
    if (!res.ok) throw new Error(data.error || "Dashboard error " + res.status);
    return data;
  }

  function searchUrls(keyword, location) {
    var q = encodeURIComponent(keyword || "");
    var l = encodeURIComponent(location || "");
    return [
      "https://www.welcometothejungle.com/fr/jobs?query=" + q + "&aroundQuery=" + l,
      "https://fr.indeed.com/jobs?q=" + q + "&l=" + l + "&sort=date",
      "https://www.hellowork.com/fr-fr/emploi/recherche.html?k=" + q + "&l=" + l,
      "https://www.meteojob.com/jobs?what=" + q + "&where=" + l,
    ];
  }

  async function openSearches(keyword) {
    var s = await getSettings();
    var cfg = s.lastConfig;
    try {
      cfg = await apiFetch("/api/ingest/config");
      await setSettings({ lastConfig: cfg });
    } catch (e) {
      /* offline: use the last known preferences */
    }
    var kw = keyword || (cfg && cfg.keywords && cfg.keywords[0]) || "marketing";
    var loc = (cfg && cfg.location) || "";
    searchUrls(kw, loc).forEach(function (url, i) {
      chrome.tabs.create({ url: url, active: i === 0 });
    });
  }

  return {
    SITE_LABEL: SITE_LABEL,
    TAB_PATTERNS: TAB_PATTERNS,
    getSettings: getSettings,
    setSettings: setSettings,
    normalizeUrl: normalizeUrl,
    apiFetch: apiFetch,
    searchUrls: searchUrls,
    openSearches: openSearches,
  };
})();
