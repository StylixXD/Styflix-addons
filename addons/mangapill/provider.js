/**
 * MangaPill addon — mangapill.com (fast clean HTML manga reader)
 * ES5 only. No Cloudflare required.
 * version 1.1
 */
var VERSION = '1.1';
var ORIGIN = 'https://mangapill.com';
var SOURCE_ID = (typeof __SOURCE_ID !== 'undefined' && __SOURCE_ID) ? String(__SOURCE_ID) : 'mangapill';
var HDRS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  'Referer': ORIGIN + '/',
  'Accept': 'text/html,application/xhtml+xml'
};
var IMG_HDRS = {
  'User-Agent': HDRS['User-Agent'],
  'Referer': ORIGIN + '/'
};

function get(url) {
  return fetch(url, { method: 'GET', headers: HDRS, timeoutMs: 25000 }).then(function (r) {
    if (!r) throw new Error('Empty response');
    if (r.status && (r.status < 200 || r.status >= 400)) throw new Error('HTTP ' + r.status);
    return (typeof r.text === 'function') ? r.text() : String(r.body || '');
  });
}

function dec(s) {
  return String(s || '')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&nbsp;/g, ' ');
}

function strip(s) {
  return dec(String(s || '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').replace(/^ | $/g, '');
}

function abs(u) {
  if (!u) return '';
  if (/^https?:/i.test(u)) return u;
  if (u.indexOf('//') === 0) return 'https:' + u;
  return ORIGIN + (u.charAt(0) === '/' ? u : '/' + u);
}

function parseCards(html) {
  var out = [], seen = {};
  var re = /<a[^>]+href="(\/manga\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
  var m;
  var blocks = html.split('<div class="mt-3');
  for (var i = 0; i < blocks.length; i++) {
    // Generic card parsing by matching manga links paired with nearby data-src cover
    while ((m = re.exec(html)) !== null) {
      var href = m[1];
      if (seen[href]) continue;
      var inner = m[2];
      var imgM = /data-src="([^"]+)"/i.exec(inner) || /src="(https?:\/\/[^"]+)"/i.exec(inner);
      var altM = /alt="([^"]+)"/i.exec(inner);
      var title = strip(altM ? altM[1] : inner.replace(/<img[^>]*>/gi, '')); if (title.length > 6 && title.length % 2 === 1) { var h = title.length / 2 | 0; if (title.charAt(h) === ' ' && title.slice(0, h) === title.slice(h + 1)) title = title.slice(0, h); }
      if (!title || title.length < 2) continue;
      if (!imgM && out.length > 0 && seen[href] === undefined) {
        // Check if text-only link follows an image link for same href
        continue;
      }
      seen[href] = 1;
      var full = abs(href);
      var cov = imgM ? abs(imgM[1]) : '';
      out.push({
        id: full,
        url: full,
        title: title,
        poster: cov,
        cover: cov,
        image: cov,
        type: 'manga',
        contentType: 'manga',
        sourceId: SOURCE_ID
      });
    }
    break;
  }
  return out;
}

function getHome() {
  var hot = get(ORIGIN + '/').then(function (html) {
    var items = parseCards(html).slice(0, 20);
    return { id: 'trending', title: 'Trending Manga', name: 'Trending Manga', items: items };
  }).catch(function () { return { id: 'trending', title: 'Trending Manga', items: [] }; });

  var recent = get(ORIGIN + '/chapters').then(function (html) {
    var out = [], seen = {};
    var re = /<a[^>]+href="(\/manga\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
    var m;
    while ((m = re.exec(html)) !== null && out.length < 20) {
      var href = m[1];
      if (seen[href]) continue;
      var title = strip(m[2]);
      if (!title || title.length < 2) continue;
      seen[href] = 1;
      var full = abs(href);
      out.push({ id: full, url: full, title: title, poster: '', cover: '', type: 'manga', contentType: 'manga', sourceId: SOURCE_ID });
    }
    return { id: 'recent', title: 'Recently Updated', name: 'Recently Updated', items: out };
  }).catch(function () { return { id: 'recent', title: 'Recently Updated', items: [] }; });

  return Promise.all([hot, recent]).then(function (secs) {
    var res = [];
    for (var i = 0; i < secs.length; i++) if (secs[i].items && secs[i].items.length) res.push(secs[i]);
    return res;
  });
}

function search(query) {
  var q = encodeURIComponent(String(query || '').trim());
  return get(ORIGIN + '/search?q=' + q).then(function (html) {
    return parseCards(html).slice(0, 24);
  }).catch(function () { return []; });
}

function parseChaptersFromHtml(html) {
  var out = [], seen = {};
  var re = /<a[^>]+href="(\/chapters\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
  var m;
  while ((m = re.exec(html)) !== null) {
    var href = m[1];
    if (seen[href]) continue;
    seen[href] = 1;
    var t = strip(m[2]) || 'Chapter';
    var numM = /(\d+(?:\.\d+)?)/.exec(t);
    var full = abs(href);
    out.push({
      id: full,
      url: full,
      number: numM ? numM[1] : String(out.length + 1),
      title: t,
      name: t
    });
  }
  out.reverse();
  return out;
}

function getDetail(mangaUrl) {
  var full = abs(mangaUrl);
  return get(full).then(function (html) {
    var titleM = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html);
    var imgM = /data-src="(https:\/\/[^"]*mangapill[^"]+)"/i.exec(html) || /<img[^>]+class="[^"]*lazy[^"]*"[^>]+data-src="([^"]+)"/i.exec(html);
    var descM = /<p[^>]+class="text-sm text--secondary"[^>]*>([\s\S]*?)<\/p>/i.exec(html);
    var genres = [];
    var gRe = /href="\/search\?genre=[^"]+"[^>]*>([^<]+)<\/a>/gi;
    var gm;
    while ((gm = gRe.exec(html)) !== null && genres.length < 12) genres.push(strip(gm[1]));
    var cov = imgM ? abs(imgM[1]) : '';
    return {
      id: full,
      url: full,
      title: strip(titleM ? titleM[1] : ''),
      cover: cov,
      poster: cov,
      description: strip(descM ? descM[1] : ''),
      genres: genres,
      status: '',
      author: '',
      chapters: parseChaptersFromHtml(html),
      episodes: [],
      type: 'manga',
      contentType: 'manga',
      sourceId: SOURCE_ID
    };
  });
}

function getChapters(mangaUrl) {
  return get(abs(mangaUrl)).then(parseChaptersFromHtml).catch(function () { return []; });
}

function collectPages(chapterUrl) {
  return get(abs(chapterUrl)).then(function (html) {
    var out = [], seen = {};
    var re = /data-src="(https:\/\/[^"]+\.(?:jpg|jpeg|png|webp)[^"]*)"/gi;
    var m;
    while ((m = re.exec(html)) !== null) {
      var u = m[1];
      if (!seen[u]) { seen[u] = 1; out.push(u); }
    }
    return out;
  }).catch(function () { return []; });
}

function getPages(chapterUrl) {
  return collectPages(chapterUrl).then(function (images) { var out = []; for (var i = 0; i < images.length; i++) out.push({ url: images[i], index: i, headers: IMG_HDRS }); return out; });
}

function getStreams(chapterUrl) {
  return collectPages(chapterUrl).then(function (images) {
    var out = [];
    for (var i = 0; i < images.length; i++) {
      out.push({ name: 'Page ' + (i + 1), url: images[i], type: 'image', headers: IMG_HDRS });
    }
    return out;
  });
}

function getChapterContent(chapterUrl) {
  return getPages(chapterUrl);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    getHome: getHome,
    search: search,
    getDetail: getDetail,
    getChapters: getChapters,
    getPages: getPages,
    getStreams: getStreams,
    getChapterContent: getChapterContent
  };
}
