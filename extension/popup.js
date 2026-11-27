/* Job Hunter Agent — popup. Every scan starts from a click here. */
/* global chrome, JH */
(function () {
  "use strict";

  var $ = function (id) {
    return document.getElementById(id);
  };
  var pending = []; // [{ site, pageUrl, pageType, listings }]

  function setStatus(el, text, tone) {
    el.textContent = text || "";
    el.className = "status" + (tone ? " " + tone : "");
  }

  async function activeTab() {
    var tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    return tabs[0];
  }

  async function scanTab(tabId) {
    await chrome.scripting.executeScript({ target: { tabId: tabId }, files: ["extractors.js"] });
    var res = await chrome.scripting.executeScript({
      target: { tabId: tabId },
      func: function () {
        return globalThis.JobHunterExtractors.extract(document, location.href);
      },
    });
    return res && res[0] ? res[0].result : null;
  }

  function showResults(results) {
    pending = results.filter(function (r) {
      return r && r.site && r.listings.length;
    });
    var total = pending.reduce(function (n, r) {
      return n + r.listings.length;
    }, 0);
    var warnings = [];
    results.forEach(function (r) {
      if (r && r.warnings) warnings.push.apply(warnings, r.warnings);
    });
    var preview = $("preview");
    preview.textContent = "";
    pending.forEach(function (r) {
      r.listings.slice(0, 25).forEach(function (l) {
        var li = document.createElement("li");
        li.textContent = l.title;
        var small = document.createElement("small");
        small.textContent = [l.company, l.location, JH.SITE_LABEL[r.site]].filter(Boolean).join(", ");
        li.appendChild(small);
        preview.appendChild(li);
      });
    });
    $("result").hidden = total === 0;
    $("result-summary").textContent =
      total + " offer" + (total === 1 ? "" : "s") + " found" + (pending.length > 1 ? " in " + pending.length + " tabs" : "") +
      (pending.length === 1 && pending[0].pageType === "detail" ? " (full offer page)" : "") + ". Review, then send.";
    setStatus($("status"), total === 0 ? warnings[0] || "No offer found." : warnings.length ? warnings[0] : "", total === 0 ? "warn" : "");
  }

  async function onScan() {
    setStatus($("status"), "Scanning…");
    try {
      var tab = await activeTab();
      showResults([await scanTab(tab.id)]);
    } catch (e) {
      setStatus($("status"), "Cannot read this tab: " + e.message, "error");
    }
  }

  async function onScanAll() {
    setStatus($("status"), "Scanning open job tabs…");
    var tabs = await chrome.tabs.query({ url: JH.TAB_PATTERNS });
    var results = [];
    for (var i = 0; i < tabs.length; i++) {
      try {
        results.push(await scanTab(tabs[i].id));
      } catch (e) {
        /* discarded or restricted tab: skip */
      }
    }
    if (!tabs.length) setStatus($("status"), "No open tab from the four supported sites.", "warn");
    else showResults(results);
  }

  async function onSend() {
    $("send").disabled = true;
    setStatus($("status"), "Sending…");
    var inserted = 0;
    var updated = 0;
    try {
      for (var i = 0; i < pending.length; i++) {
        var r = pending[i];
        var data = await JH.apiFetch("/api/ingest", {
          method: "POST",
          body: { source: r.site, pageUrl: r.url, pageType: r.pageType, extensionVersion: r.version, listings: r.listings },
        });
        inserted += data.inserted;
        updated += data.updated;
      }
      setStatus($("status"), "Sent: " + inserted + " new, " + updated + " updated. Scores appear on the dashboard shortly.", "ok");
      $("result").hidden = true;
      pending = [];
    } catch (e) {
      setStatus($("status"), e.message, "error");
    } finally {
      $("send").disabled = false;
    }
  }

  async function onSave() {
    var url = JH.normalizeUrl($("api-url").value);
    if (!/^https?:\/\//.test(url)) {
      setStatus($("conn-status"), "Enter a URL starting with https:// (or http://localhost:3000).", "error");
      return;
    }
    var origin = new URL(url).origin;
    var builtIn = /^http:\/\/(localhost|127\.0\.0\.1):3000$/.test(origin) || /\.vercel\.app$/.test(new URL(url).hostname);
    if (!builtIn) {
      var granted = await chrome.permissions.request({ origins: [origin + "/*"] });
      if (!granted) {
        setStatus($("conn-status"), "Permission to contact " + origin + " was refused.", "error");
        return;
      }
    }
    await JH.setSettings({ apiUrl: url, token: $("token").value.trim(), reminders: $("reminders").checked });
    setStatus($("conn-status"), "Saved.", "ok");
    refreshDashboardLink();
    loadConfig();
  }

  async function onTest() {
    setStatus($("conn-status"), "Testing…");
    try {
      var cfg = await JH.apiFetch("/api/ingest/config");
      await JH.setSettings({ lastConfig: cfg });
      setStatus($("conn-status"), "Connected to the dashboard of " + cfg.ownerName + ".", "ok");
      fillKeywords(cfg);
    } catch (e) {
      setStatus($("conn-status"), e.message, "error");
    }
  }

  function fillKeywords(cfg) {
    var sel = $("keyword");
    sel.textContent = "";
    var kws = (cfg && cfg.keywords && cfg.keywords.length ? cfg.keywords : ["marketing"]).slice(0, 5);
    kws.forEach(function (k) {
      var o = document.createElement("option");
      o.value = k;
      o.textContent = k + (cfg && cfg.location ? " in " + cfg.location : "");
      sel.appendChild(o);
    });
    if (cfg && cfg.ownerName) $("owner").textContent = "for " + cfg.ownerName;
  }

  async function loadConfig() {
    var s = await JH.getSettings();
    fillKeywords(s.lastConfig);
    try {
      var cfg = await JH.apiFetch("/api/ingest/config");
      await JH.setSettings({ lastConfig: cfg });
      fillKeywords(cfg);
    } catch (e) {
      /* not connected yet */
    }
  }

  async function refreshDashboardLink() {
    var s = await JH.getSettings();
    $("dashboard-link").href = JH.normalizeUrl(s.apiUrl) || "#";
  }

  async function init() {
    var s = await JH.getSettings();
    $("api-url").value = s.apiUrl || "";
    $("token").value = s.token || "";
    $("reminders").checked = Boolean(s.reminders);
    if (!s.token || s.token === "local-dev") $("connection").open = !/localhost/.test(s.apiUrl || "");
    refreshDashboardLink();

    var tab = await activeTab();
    var site = null;
    try {
      var host = new URL(tab.url).hostname;
      site = /welcometothejungle\.com$/.test(host) ? "wttj" : /indeed\.(com|fr)$/.test(host) ? "indeed" : /hellowork\.com$/.test(host) ? "hellowork" : /meteojob\.com$/.test(host) ? "meteojob" : null;
    } catch (e) {
      site = null;
    }
    if (site) {
      $("site").textContent = JH.SITE_LABEL[site];
    } else {
      $("site").textContent = "Not a supported job site";
      $("site").classList.add("unsupported");
      $("scan").disabled = true;
    }

    $("scan").addEventListener("click", onScan);
    $("scan-all").addEventListener("click", onScanAll);
    $("send").addEventListener("click", onSend);
    $("save").addEventListener("click", onSave);
    $("test").addEventListener("click", onTest);
    $("open-searches").addEventListener("click", function () {
      JH.openSearches($("keyword").value);
    });
    loadConfig();
  }

  init();
})();
