/*
 * Job Hunter Agent — page extractors (Manifest V3 content script).
 *
 * Injected on demand into the active tab when the user clicks "Scan".
 * It only READS the page the user is already looking at: no clicks,
 * no navigation, no CAPTCHA solving, no request to the job site.
 *
 * Strategy, most reliable first:
 *   1. schema.org JobPosting JSON-LD (offer pages expose it for SEO)
 *   2. site-specific search-result card layouts
 *   3. a generic offer-page fallback (h1 + largest description block)
 *
 * Also loadable in Node/jsdom for unit tests (module.exports).
 */
(function (root) {
  "use strict";

  var VERSION = "1.0.0";
  /** Reference time for relative dates during one extract() call (tests inject it). */
  var SCAN_NOW = null;

  var SITES = [
    ["wttj", /(^|\.)welcometothejungle\.com$/i],
    ["indeed", /(^|\.)indeed\.(com|fr)$/i],
    ["hellowork", /(^|\.)hellowork\.com$/i],
    ["meteojob", /(^|\.)meteojob\.com$/i],
  ];

  function detectSite(url) {
    var host;
    try {
      host = new URL(url).hostname;
    } catch (e) {
      return null;
    }
    for (var i = 0; i < SITES.length; i++) if (SITES[i][1].test(host)) return SITES[i][0];
    return null;
  }

  // ------------------------------------------------------------ text helpers

  var SKIP_TAGS = { SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, SVG: 1, TEMPLATE: 1, BUTTON: 1, "MAT-ICON": 1, IFRAME: 1, SELECT: 1 };
  var BLOCK_TAGS = {
    DIV: 1, P: 1, LI: 1, UL: 1, OL: 1, H1: 1, H2: 1, H3: 1, H4: 1, H5: 1, H6: 1, SECTION: 1, ARTICLE: 1,
    HEADER: 1, FOOTER: 1, TR: 1, TD: 1, TH: 1, TABLE: 1, DL: 1, DT: 1, DD: 1, BR: 1, ASIDE: 1, MAIN: 1,
    NAV: 1, FIGURE: 1, FIGCAPTION: 1, BLOCKQUOTE: 1, PRE: 1, HR: 1, FORM: 1,
  };

  function clean(s) {
    if (s == null) return null;
    var t = String(s).replace(/ /g, " ").replace(/\s+/g, " ").trim();
    return t || null;
  }

  /** Visible-ish text of an element, split into lines at block boundaries (deterministic, layout-free). */
  function textLines(el) {
    var out = [];
    var cur = "";
    function flush() {
      var t = clean(cur);
      if (t) out.push(t);
      cur = "";
    }
    function walk(node) {
      if (node.nodeType === 3) {
        cur += node.nodeValue;
        return;
      }
      if (node.nodeType !== 1) return;
      var tag = node.tagName.toUpperCase();
      if (SKIP_TAGS[tag]) return;
      if (node.hidden || node.getAttribute("aria-hidden") === "true") return;
      var cls = typeof node.className === "string" ? node.className : "";
      if (/material-(icons|symbols)/.test(cls)) return;
      var block = BLOCK_TAGS[tag];
      if (block) flush();
      for (var i = 0; i < node.childNodes.length; i++) walk(node.childNodes[i]);
      if (block) flush();
    }
    if (el) walk(el);
    flush();
    return out;
  }

  /**
   * Lines as the user sees them. In a real browser innerText follows the CSS
   * layout (flex items, display:block spans…); detached/unrendered nodes and
   * jsdom fall back to the deterministic tag-based walker above.
   */
  function linesOf(el) {
    if (!el) return [];
    var rendered = typeof el.innerText === "string" && typeof el.getClientRects === "function" && el.getClientRects().length > 0;
    if (rendered) {
      return el.innerText
        .split(/\n+/)
        .map(clean)
        .filter(Boolean);
    }
    return textLines(el);
  }

  function text(el) {
    return el ? clean(linesOf(el).join(" ")) : null;
  }

  function abs(href, base) {
    try {
      return new URL(href, base).href;
    } catch (e) {
      return null;
    }
  }

  function htmlToText(html, doc) {
    if (!html) return null;
    var s = String(html);
    if (!/[<&]/.test(s)) return clean(s);
    try {
      var Parser = (doc && doc.defaultView && doc.defaultView.DOMParser) || root.DOMParser;
      var parsed = new Parser().parseFromString(s, "text/html");
      return textLines(parsed.body).join("\n") || null;
    } catch (e) {
      return clean(s.replace(/<[^>]+>/g, " "));
    }
  }

  var NOISE = /^(voir l['’]offre|voir l['’]annonce|candidature simplifi[ée]e|candidature facile|nouveau|nouvelle offre|new|super recruteur|suivi de candidature|ajouter l['’]offre.*|favorite|favori|annonce|sponsoris[ée]e?|urgent|recrutement urgent|postuler|apply now|save|enregistrer|employeur actif.*|r[ée]pond g[ée]n[ée]ralement.*|place|sunny|bolt|work|schedule|euro|location_on|partager|share)$/i;
  var RE_SALARY = /€|\beur\b|k€|salaire|brut|par an|\/\s?an\b|par mois|\/\s?mois|par heure|\/\s?h\b|indemnit/i;
  var RE_CONTRACT = /^(cdi|cdd|int[ée]rim|stage|alternance|apprentissage|contrat (pro|d['’]apprentissage|de professionnalisation)|freelance|ind[ée]pendant|saisonnier|v\.?i\.?e\b|temps plein|temps partiel|full[- ]time|part[- ]time|interim|graduate program|job [ée]tudiant)/i;
  var RE_REMOTE = /t[ée]l[ée]travail|remote|hybride|full remote/i;
  var RE_DATE = /^(publi[ée]e?\s+)?(il y a|hier|aujourd|today|yesterday|à l['’]instant|posted|actualis|\d+\s*(jours?|days?|heures?|hours?|min))/i;
  var RE_LOCATION = /\(\d{2,3}\)|\s-\s\d{2,3}\b|\b\d{5}\b|\b(paris|lyon|marseille|lille|bordeaux|toulouse|nantes|nice|rennes|strasbourg|montpellier|grenoble|la d[ée]fense|neuilly|boulogne|france|cedex|[îi]le-de-france)\b/i;

  /** Assign the free-text lines of a card to location / contract / salary / remote / date. */
  function classifyLines(lines, exclude) {
    var r = { location: null, contractType: null, salary: null, remote: null, dateText: null };
    var skip = {};
    (exclude || []).forEach(function (x) {
      if (x) skip[x.toLowerCase()] = 1;
    });
    lines.forEach(function (line) {
      if (!line || skip[line.toLowerCase()] || NOISE.test(line) || line.length > 160) return;
      if (!r.dateText && RE_DATE.test(line)) r.dateText = line;
      else if (!r.salary && RE_SALARY.test(line) && /\d/.test(line)) r.salary = line;
      else if (!r.remote && RE_REMOTE.test(line) && line.length < 60) r.remote = line;
      else if (!r.contractType && RE_CONTRACT.test(line)) r.contractType = line;
      else if (!r.location && RE_LOCATION.test(line) && line.length < 80) r.location = line;
    });
    return r;
  }

  /** "il y a 3 jours", "Publiée il y a 5 jours", "hier", "2 days ago"… → ISO date (approximate). */
  function parseRelativeDate(s, now) {
    if (!s) return null;
    var t = String(s).toLowerCase();
    var base = new Date(now || SCAN_NOW || Date.now());
    var ms = { minute: 6e4, heure: 36e5, hour: 36e5, jour: 864e5, day: 864e5, semaine: 6048e5, week: 6048e5, mois: 2592e6, month: 2592e6 };
    if (/aujourd|today|à l['’]instant|just posted|instant/.test(t)) return base.toISOString();
    if (/\bhier\b|yesterday/.test(t)) return new Date(base.getTime() - ms.jour).toISOString();
    var m = t.match(/(\d+)\+?\s*(minutes?|min|heures?|h\b|hours?|jours?|j\b|days?|semaines?|weeks?|mois|months?)/);
    if (!m) return null;
    var n = Number(m[1]);
    var unit = m[2];
    var key = /^min/.test(unit) ? "minute" : /^(heure|h$|hour)/.test(unit) ? "heure" : /^(jour|j$|day)/.test(unit) ? "jour" : /^(semaine|week)/.test(unit) ? "semaine" : "mois";
    return new Date(base.getTime() - n * ms[key]).toISOString();
  }

  // ------------------------------------------------------------------ JSON-LD

  function asArray(x) {
    return x == null ? [] : Array.isArray(x) ? x : [x];
  }

  function jsonLdJobPostings(doc) {
    var out = [];
    var scripts = doc.querySelectorAll('script[type="application/ld+json"]');
    for (var i = 0; i < scripts.length; i++) {
      var data;
      try {
        data = JSON.parse(scripts[i].textContent);
      } catch (e) {
        continue;
      }
      var stack = asArray(data).slice();
      var guard = 0;
      while (stack.length && guard++ < 500) {
        var n = stack.pop();
        if (!n || typeof n !== "object") continue;
        if (asArray(n["@type"]).indexOf("JobPosting") !== -1) out.push(n);
        if (Array.isArray(n["@graph"])) stack.push.apply(stack, n["@graph"]);
        if (Array.isArray(n.itemListElement)) {
          n.itemListElement.forEach(function (e) {
            stack.push(e && e.item ? e.item : e);
          });
        }
      }
    }
    return out;
  }

  var EMPLOYMENT = {
    FULL_TIME: "Temps plein", PART_TIME: "Temps partiel", CONTRACTOR: "Freelance", TEMPORARY: "CDD / Intérim",
    INTERN: "Stage", VOLUNTEER: "Bénévolat", PER_DIEM: "Journalier", OTHER: null,
  };

  function formatSalary(bs) {
    if (!bs) return null;
    if (typeof bs === "string" || typeof bs === "number") return clean(bs);
    var v = bs.value || {};
    var cur = bs.currency || v.currency || "EUR";
    var unit = (v.unitText || bs.unitText || "").toString().toLowerCase();
    var unitFr = { year: "/ an", month: "/ mois", hour: "/ heure", day: "/ jour", week: "/ semaine" }[unit] || "";
    var fmt = function (x) {
      return Number(x).toLocaleString("fr-FR");
    };
    if (typeof v === "number") return clean(fmt(v) + " " + cur + " " + unitFr);
    if (v.minValue && v.maxValue) return clean(fmt(v.minValue) + " – " + fmt(v.maxValue) + " " + cur + " " + unitFr);
    if (v.value) return clean(fmt(v.value) + " " + cur + " " + unitFr);
    return null;
  }

  function fromJobPosting(jp, doc, pageUrl) {
    var org = jp.hiringOrganization;
    var company = typeof org === "string" ? org : org && org.name;
    var loc = asArray(jp.jobLocation)[0];
    var addr = loc && loc.address;
    var location = null;
    if (typeof addr === "string") location = addr;
    else if (addr) {
      var dep = addr.postalCode ? String(addr.postalCode).slice(0, 2) : null;
      location = [addr.addressLocality, dep ? "(" + dep + ")" : null].filter(Boolean).join(" ") || addr.addressRegion || null;
    }
    var types = asArray(jp.employmentType).map(function (t) {
      return EMPLOYMENT[String(t).toUpperCase()] !== undefined ? EMPLOYMENT[String(t).toUpperCase()] : String(t);
    }).filter(Boolean);
    var ident = jp.identifier && (jp.identifier.value || jp.identifier["@value"] || jp.identifier);
    return {
      externalId: ident && typeof ident !== "object" ? String(ident) : null,
      url: jp.url ? abs(jp.url, pageUrl) : pageUrl,
      title: clean(jp.title),
      company: clean(company),
      location: clean(location),
      contractType: clean(types.join(", ")),
      salary: formatSalary(jp.baseSalary || jp.estimatedSalary),
      remote: jp.jobLocationType === "TELECOMMUTE" ? "Télétravail" : null,
      description: htmlToText(jp.description, doc),
      publishedAt: jp.datePosted || null,
      contactEmail: null,
    };
  }

  // --------------------------------------------------------- offer-page ids

  var DETAIL_ID = {
    wttj: function (u) {
      var m = u.pathname.match(/\/companies\/([^/]+)\/jobs\/([^/?#]+)/);
      return m ? m[1] + "/" + m[2] : null;
    },
    indeed: function (u) {
      return /\/(viewjob|m\/viewjob|rc\/clk|pagead\/clk)/.test(u.pathname) ? u.searchParams.get("jk") : null;
    },
    hellowork: function (u) {
      var m = u.pathname.match(/\/emplois\/(\d+)\.html/);
      return m ? m[1] : null;
    },
    meteojob: function (u) {
      var m = u.pathname.match(/\/jobs\/(\d+)(?:[/?#]|$)/) || u.pathname.match(/offre-d-emploi-.*?-(\d{5,})(?:[/?#]|$)/);
      return m ? m[1] : null;
    },
  };

  function canonicalUrl(site, id, pageUrl) {
    var u = new URL(pageUrl);
    if (site === "indeed") return u.origin + "/viewjob?jk=" + encodeURIComponent(id);
    if (site === "hellowork") return u.origin + "/fr-fr/emplois/" + id + ".html";
    if (site === "meteojob") return u.origin + "/jobs/" + id;
    if (site === "wttj") {
      var parts = id.split("/");
      var lang = (u.pathname.match(/^\/(fr|en|es|cs|sk)\//) || [null, "fr"])[1];
      return u.origin + "/" + lang + "/companies/" + parts[0] + "/jobs/" + parts[1];
    }
    return pageUrl;
  }

  // ------------------------------------------------------ list extractors

  function linesWithout(card, drop) {
    return linesOf(card).filter(function (l) {
      return drop.indexOf(l) === -1 && !NOISE.test(l);
    });
  }

  function extractIndeedList(doc, pageUrl) {
    var origin = new URL(pageUrl).origin;
    var out = [];
    var seen = {};
    var anchors = doc.querySelectorAll("a[data-jk]");
    for (var i = 0; i < anchors.length; i++) {
      var a = anchors[i];
      var jk = a.getAttribute("data-jk");
      if (!jk || seen[jk]) continue;
      seen[jk] = 1;
      var card = a.closest(".job_seen_beacon, .cardOutline, li, td.resultContent") || a.parentElement;
      var titleEl = a.querySelector("span[title]");
      var title = clean(titleEl ? titleEl.getAttribute("title") : text(a));
      var company = text(card.querySelector('[data-testid="company-name"], .companyName'));
      var location = text(card.querySelector('[data-testid="text-location"], .companyLocation'));
      var salary = text(card.querySelector('[data-testid*="salary-snippet"], .salary-snippet-container, .estimated-salary'));
      var attrs = Array.prototype.map.call(card.querySelectorAll('[data-testid="attribute_snippet_testid"], .metadata'), text).filter(Boolean);
      var contract = attrs.filter(function (t) {
        return RE_CONTRACT.test(t) && t !== salary;
      })[0] || null;
      var snippet = text(card.querySelector('[data-testid="jobsnippet_footer"], .job-snippet, [data-testid="belowJobSnippet"]'));
      var all = linesOf(card).join(" ");
      var dateEl = card.querySelector('[data-testid="myJobsStateDate"], .date');
      out.push({
        externalId: jk,
        url: origin + "/viewjob?jk=" + encodeURIComponent(jk),
        title: title,
        company: company,
        location: location,
        contractType: contract ? contract.replace(/\s*\+\d+$/, "") : null,
        salary: salary,
        remote: RE_REMOTE.test(all) ? (all.match(/(t[ée]l[ée]travail[^.,;]*|remote|hybride)/i) || [null])[0] : null,
        description: snippet,
        publishedAt: parseRelativeDate(dateEl ? text(dateEl) : null),
      });
    }
    // The right-hand pane of a search page shows the selected offer in full.
    var pane = doc.querySelector("#jobDescriptionText");
    var vjk = new URL(pageUrl).searchParams.get("vjk");
    if (pane && vjk) {
      for (var j = 0; j < out.length; j++) if (out[j].externalId === vjk) out[j].description = linesOf(pane).join("\n");
    }
    return out;
  }

  function parseHelloworkAria(aria) {
    var r = {};
    if (!aria) return r;
    var idx = aria.indexOf(", chez ");
    if (idx > 0) {
      var before = aria.slice(0, idx);
      var at = before.lastIndexOf(" à ");
      if (at > 0) r.location = clean(before.slice(at + 3));
    }
    var c = aria.match(/, pour une? ([^,]+)/i);
    if (c) r.contractType = clean(c[1]);
    var s = aria.match(/, avec un salaire de ([^,]+)/i);
    if (s) r.salary = clean(s[1]);
    var t = aria.match(/(t[ée]l[ée]travail[^,]*)/i);
    if (t) r.remote = clean(t[1]);
    return r;
  }

  function extractHelloworkList(doc, pageUrl) {
    var out = [];
    var seen = {};
    var cards = doc.querySelectorAll("li[data-id-storage-item-id], [data-id-storage-target='item']");
    var anchors = [];
    if (cards.length) {
      for (var i = 0; i < cards.length; i++) {
        var a0 = cards[i].querySelector('a[href*="/emplois/"]');
        if (a0) anchors.push([a0, cards[i]]);
      }
    } else {
      var all = doc.querySelectorAll('a[href*="/emplois/"]');
      for (var k = 0; k < all.length; k++) {
        if (/\/emplois\/\d+\.html/.test(all[k].getAttribute("href"))) anchors.push([all[k], all[k].closest("li, article") || all[k].parentElement]);
      }
    }
    anchors.forEach(function (pair) {
      var a = pair[0];
      var card = pair[1];
      var m = (a.getAttribute("href") || "").match(/\/emplois\/(\d+)\.html/);
      var id = (card && card.getAttribute("data-id-storage-item-id")) || (m && m[1]);
      if (!id || seen[id]) return;
      seen[id] = 1;
      var aLines = linesOf(a).filter(function (l) {
        return !NOISE.test(l);
      });
      // The link's title attribute ("<title> - <company>") is the most reliable source.
      var titleAttr = clean(a.getAttribute("title")) || "";
      var split = titleAttr.lastIndexOf(" - ");
      var title = split > 0 ? clean(titleAttr.slice(0, split)) : aLines[0] || null;
      var company = split > 0 ? clean(titleAttr.slice(split + 3)) : aLines[1] || null;
      var aria = parseHelloworkAria(a.getAttribute("aria-label"));
      var rest = classifyLines(linesWithout(card, aLines), [title, company]);
      out.push({
        externalId: id,
        url: abs(a.getAttribute("href"), pageUrl),
        title: title,
        company: company,
        location: aria.location || rest.location,
        contractType: aria.contractType || rest.contractType,
        salary: aria.salary || rest.salary,
        remote: aria.remote || rest.remote,
        description: null,
        publishedAt: parseRelativeDate(rest.dateText),
      });
    });
    return out;
  }

  function extractMeteojobList(doc, pageUrl) {
    var out = [];
    var seen = {};
    var cards = doc.querySelectorAll("article.cc-job-offer, article[class*='job-offer']");
    for (var i = 0; i < cards.length; i++) {
      var card = cards[i];
      var a = card.querySelector('h2 a[href*="/jobs/"], a[href*="/jobs/"]');
      if (!a) continue;
      var m = (a.getAttribute("href") || "").match(/\/jobs\/(\d+)/);
      if (!m || seen[m[1]]) continue;
      seen[m[1]] = 1;
      var title = text(card.querySelector("h2")) || text(a);
      var logo = card.querySelector(".cc-job-offer-logo img[alt], img[alt]");
      var lines = linesWithout(card, [title]);
      var company = clean(logo && logo.getAttribute("alt")) || lines[0] || null;
      var rest = classifyLines(lines, [title, company]);
      out.push({
        externalId: m[1],
        url: abs(a.getAttribute("href"), pageUrl),
        title: title,
        company: company,
        location: rest.location,
        contractType: rest.contractType,
        salary: rest.salary,
        remote: rest.remote,
        description: null,
        publishedAt: parseRelativeDate(rest.dateText),
      });
    }
    return out;
  }

  function humanizeSlug(slug) {
    return clean(
      String(slug || "")
        .replace(/[-_]+/g, " ")
        .replace(/\b\w/g, function (c) {
          return c.toUpperCase();
        }),
    );
  }

  function extractWttjList(doc, pageUrl) {
    var out = [];
    var seen = {};
    var anchors = doc.querySelectorAll('a[href*="/jobs/"]');
    for (var i = 0; i < anchors.length; i++) {
      var a = anchors[i];
      var href = a.getAttribute("href") || "";
      var m = href.match(/\/companies\/([^/]+)\/jobs\/([^/?#]+)/);
      if (!m) continue;
      var id = m[1] + "/" + m[2];
      if (seen[id]) continue;
      seen[id] = 1;
      var card =
        a.closest('[data-testid*="search-results-list-item"]') || a.closest("li") || a.closest("article") ||
        (a.parentElement && a.parentElement.parentElement) || a;
      var heading = card.querySelector("h2, h3, h4");
      var title = text(heading) || linesOf(a)[0] || humanizeSlug(m[2]);
      var logo = card.querySelector("img[alt]");
      var logoAlt = clean(logo && logo.getAttribute("alt"));
      var company = logoAlt && !/logo|cover|image/i.test(logoAlt) ? logoAlt : humanizeSlug(m[1]);
      var rest = classifyLines(linesWithout(card, [title]), [title, company]);
      out.push({
        externalId: id,
        url: canonicalUrl("wttj", id, pageUrl),
        title: title,
        company: company,
        location: rest.location,
        contractType: rest.contractType,
        salary: rest.salary,
        remote: rest.remote,
        description: null,
        publishedAt: parseRelativeDate(rest.dateText),
      });
    }
    return out;
  }

  var LIST = { indeed: extractIndeedList, hellowork: extractHelloworkList, meteojob: extractMeteojobList, wttj: extractWttjList };

  // ------------------------------------------------------- offer-page fallback

  var DESCRIPTION_SELECTORS = {
    indeed: ["#jobDescriptionText"],
    wttj: ['[data-testid="job-section-description"]', '[data-testid="job-section-experience"]'],
    hellowork: ['[data-truncate-text-target="content"]', "section[data-cy='jobDescription']", "#description"],
    meteojob: [".cc-job-offer-description", "[class*='description']"],
  };

  function largestTextBlock(doc) {
    var best = null;
    var bestLen = 0;
    var nodes = doc.querySelectorAll("[class*='description'], [data-testid*='description'], [id*='description'], article, main section");
    for (var i = 0; i < nodes.length && i < 400; i++) {
      var len = (nodes[i].textContent || "").length;
      if (len > bestLen && len < 40000) {
        best = nodes[i];
        bestLen = len;
      }
    }
    return best;
  }

  function extractDetailFromDom(site, doc, pageUrl, id) {
    var h1 = doc.querySelector('h1, [data-testid="jobsearch-JobInfoHeader-title"]');
    var title = text(h1);
    if (title) title = title.replace(/\s*-\s*job post$/i, "").replace(/\s*-\s*offre d['’]emploi$/i, "");
    var parts = [];
    (DESCRIPTION_SELECTORS[site] || []).forEach(function (sel) {
      var el = doc.querySelector(sel);
      if (el) parts.push(linesOf(el).join("\n"));
    });
    if (!parts.length) {
      var block = largestTextBlock(doc);
      if (block) parts.push(linesOf(block).join("\n"));
    }
    var company = null;
    if (site === "indeed") company = text(doc.querySelector('[data-testid="inlineHeader-companyName"], [data-company-name="true"]'));
    var ogSite = doc.querySelector('meta[property="og:title"]');
    if (!title && ogSite) title = clean(ogSite.getAttribute("content"));
    if (!title) return null;
    return {
      externalId: id,
      url: canonicalUrl(site, id, pageUrl),
      title: title,
      company: company,
      location: site === "indeed" ? text(doc.querySelector('[data-testid="inlineHeader-companyLocation"], [data-testid="job-location"]')) : null,
      contractType: null,
      salary: null,
      remote: null,
      description: parts.join("\n\n").slice(0, 20000) || null,
      publishedAt: null,
    };
  }

  // ----------------------------------------------------------------- main

  function looksLikeSecurityCheck(doc) {
    var t = (doc.title || "").toLowerCase();
    if (/just a moment|attention required|captcha|v[ée]rification|security check|are you a robot|access denied/.test(t)) return true;
    return Boolean(doc.querySelector('iframe[src*="captcha"], iframe[src*="challenges.cloudflare.com"], #challenge-form, .g-recaptcha, .h-captcha'));
  }

  function sanitize(l) {
    var o = {};
    ["externalId", "url", "title", "company", "location", "contractType", "salary", "remote", "publishedAt", "contactEmail"].forEach(function (k) {
      var v = l[k];
      o[k] = v == null ? null : clean(String(v).slice(0, k === "url" ? 2000 : 300));
    });
    o.description = l.description ? String(l.description).replace(/\n{3,}/g, "\n\n").trim().slice(0, 20000) : null;
    return o;
  }

  function extract(doc, pageUrl, now) {
    SCAN_NOW = now || Date.now();
    try {
      return extractAt(doc, pageUrl, SCAN_NOW);
    } finally {
      SCAN_NOW = null;
    }
  }

  function extractAt(doc, pageUrl, now) {
    var site = detectSite(pageUrl);
    var result = { version: VERSION, site: site, pageType: "unknown", url: pageUrl, extractedAt: new Date(now).toISOString(), listings: [], warnings: [] };
    if (!site) {
      result.warnings.push("This site is not supported. Open Welcome to the Jungle, Indeed, HelloWork or Meteojob.");
      return result;
    }
    if (looksLikeSecurityCheck(doc)) {
      result.warnings.push("The site is showing a security check. Complete it yourself in the tab, then scan again.");
      return result;
    }
    var u = new URL(pageUrl);
    var detailId = DETAIL_ID[site](u);
    var ld = jsonLdJobPostings(doc).map(function (jp) {
      return fromJobPosting(jp, doc, pageUrl);
    });

    var listings = [];
    if (detailId) {
      result.pageType = "detail";
      var dom = extractDetailFromDom(site, doc, pageUrl, detailId);
      var fromLd = ld[0] || null;
      var detail = fromLd
        ? Object.assign({}, fromLd, {
            externalId: detailId,
            url: canonicalUrl(site, detailId, pageUrl),
            description: fromLd.description || (dom && dom.description),
            company: fromLd.company || (dom && dom.company),
          })
        : dom;
      if (detail) listings.push(detail);
    } else {
      result.pageType = "list";
      listings = LIST[site](doc, pageUrl);
      if (!listings.length && ld.length) {
        listings = ld.filter(function (l) {
          return l.externalId && l.title;
        });
      }
    }

    result.listings = listings
      .map(sanitize)
      .filter(function (l) {
        return l.externalId && l.title && l.title.length >= 2;
      })
      .slice(0, 200);
    if (!result.listings.length) {
      result.warnings.push(
        site === "wttj"
          ? "No offer found. On Welcome to the Jungle, sign in and open a search results page or an offer, then scan again."
          : "No offer found on this page. Open a search results page or an offer page, then scan again.",
      );
    }
    return result;
  }

  var api = {
    VERSION: VERSION,
    detectSite: detectSite,
    extract: extract,
    textLines: textLines,
    linesOf: linesOf,
    classifyLines: classifyLines,
    parseRelativeDate: parseRelativeDate,
    jsonLdJobPostings: jsonLdJobPostings,
    parseHelloworkAria: parseHelloworkAria,
  };
  root.JobHunterExtractors = api;
  if (typeof module === "object" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
