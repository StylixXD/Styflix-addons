/**
 * MangaNato addon — natomanga.com (JSON search + chapter API + WebP reader)
 * ES5 only. No Cloudflare required.
 * version 1.0
 */
var VERSION = '1.0';
var ORIGIN = 'https://www.natomanga.com';
var SOURCE_ID = (typeof __SOURCE_ID !== 'undefined' && __SOURCE_ID) ? String(__SOURCE_ID) : 'natomanga';
var UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
var HDRS = {
  'User-Agent': UA,
  'Referer': ORIGIN + '/',
  'Accept': 'text/html,application/xhtml+xml,application/json'
};
var JSON_HDRS = {
  'User-Agent': UA,
  'Referer': ORIGIN + '/',
  'Accept': 'application/json',
  'X-Requested-With': 'XMLHttpRequest'
};
var IMG_HDRS = {
  'User-Agent': UA,
  'Referer': ORIGIN + '/'
};

function getText(url, headers) {
  return fetch(url, { method: 'GET', headers: headers || HDRS, timeoutMs: 25000 }).then(function (r) {
    if (!r) throw new Error('Empty response');
    if (r.status && (r.status < 200 || r.status >= 400)) throw new Error('HTTP ' + r.status);
    return (typeof r.text === 'function') ? r.text() : String(r.body || '');
  });
}

function getJson(url, headers) {
  return getText(url, headers || JSON_HDRS).then(function (t) {
    return JSON.parse(t);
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
  var s = String(u).replace(/\\\//g, '/').trim();
  if (/^https?:/i.test(s)) return s;
  if (s.indexOf('//') === 0) return 'https:' + s;
  return ORIGIN + (s.charAt(0) === '/' ? s : '/' + s);
}

function extractSlug(mangaUrl) {
  var m = /\/manga\/([^/?#]+)/i.exec(String(mangaUrl || ''));
  return m ? m[1] : String(mangaUrl || '').replace(/^\/+|\/+$/g, '');
}

function parseSearchJson(arr) {
  var out = [], seen = {};
  if (!arr || !arr.length) return out;
  for (var i = 0; i < arr.length; i++) {
    var it = arr[i];
    if (!it) continue;
    var url = abs(it.url || (it.slug ? '/manga/' + it.slug : ''));
    if (!url || seen[url]) continue;
    seen[url] = 1;
    var title = strip(it.name || it.title || '');
    if (!title) continue;
    var cov = abs(it.thumb || it.cover || it.image || '');
    out.push({
      id: url,
      url: url,
      title: title,
      poster: cov,
      cover: cov,
      image: cov,
      description: it.author ? ('By ' + strip(it.author)) : '',
      type: 'manga',
      contentType: 'manga',
      sourceId: SOURCE_ID
    });
  }
  return out;
}

function parseListHtml(html) {
  var out = [], seen = {};
  var re = /<a[^>]+href="(https:\/\/www\.natomanga\.com\/manga\/([^"/#?]+))"[^>]*>([\s\S]*?)<\/a>/gi;
  var m;
  while ((m = re.exec(html)) !== null && out.length < 30) {
    var url = m[1];
    var slug = m[2];
    if (seen[slug]) continue;
    var inner = m[3];
    var imgM = /<img[^>]+(?:data-src|src)=["']([^"']+)["']/i.exec(inner);
    if (!imgM) continue;
    var altM = /alt=["']([^"']+)["']/i.exec(inner);
    var title = strip(altM ? altM[1] : inner);
    if (!title || title.length < 2) continue;
    seen[slug] = 1;
    var cov = abs(imgM[1]);
    out.push({
      id: url,
      url: url,
      title: title,
      poster: cov,
      cover: cov,
      image: cov,
      type: 'manga',
      contentType: 'manga',
      sourceId: SOURCE_ID
    });
  }
  return out;
}

function getHome() {
  var popular = getText(ORIGIN + '/genre/all?type=topview&page=1', HDRS).then(function (html) {
    return { id: 'popular', title: 'Popular Manga', name: 'Popular Manga', items: parseListHtml(html).slice(0, 20) };
  }).catch(function () { return { id: 'popular', title: 'Popular Manga', items: [] }; });

  var latest = getText(ORIGIN + '/genre/all?page=1', HDRS).then(function (html) {
    return { id: 'latest', title: 'Latest Updates', name: 'Latest Updates', items: parseListHtml(html).slice(0, 20) };
  }).catch(function () { return { id: 'latest', title: 'Latest Updates', items: [] }; });

  return Promise.all([popular, latest]).then(function (secs) {
    var res = [];
    for (var i = 0; i < secs.length; i++) if (secs[i].items && secs[i].items.length) res.push(secs[i]);
    return res;
  });
}

function search(query) {
  var q = encodeURIComponent(String(query || '').trim());
  if (!q) return Promise.resolve([]);
  return getJson(ORIGIN + '/home/search/json?searchword=' + q, JSON_HDRS)
    .then(function (data) {
      return parseSearchJson(data).slice(0, 24);
    })
    .catch(function () { return []; });
}

function fetchChaptersApi(slug) {
  var apiUrl = ORIGIN + '/api/manga/' + encodeURIComponent(slug) + '/chapters?limit=5000&offset=0';
  var hdrs = {
    'User-Agent': UA,
    'Referer': ORIGIN + '/manga/' + slug,
    'Accept': 'application/json'
  };
  return getJson(apiUrl, hdrs).then(function (json) {
    var list = (json && json.data && json.data.chapters) ? json.data.chapters : [];
    var out = [], seen = {};
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (!c || !c.chapter_slug) continue;
      if (seen[c.chapter_slug]) continue;
      seen[c.chapter_slug] = 1;
      var chUrl = ORIGIN + '/manga/' + slug + '/' + c.chapter_slug;
      var num = (c.chapter_num !== undefined && c.chapter_num !== null) ? String(c.chapter_num) : '';
      if (!num) {
        var nm = /(\d+(?:\.\d+)?)/.exec(String(c.chapter_name || c.chapter_slug));
        num = nm ? nm[1] : String(out.length + 1);
      }
      var title = strip(c.chapter_name || ('Chapter ' + num));
      out.push({
        id: chUrl,
        url: chUrl,
        number: num,
        title: title,
        name: title,
        date: c.updated_at ? String(c.updated_at).slice(0, 10) : ''
      });
    }
    out.sort(function (a, b) {
      var na = parseFloat(a.number) || 0;
      var nb = parseFloat(b.number) || 0;
      return na - nb;
    });
    return out;
  });
}

function getChapters(mangaUrl) {
  var slug = extractSlug(mangaUrl);
  if (!slug) return Promise.resolve([]);
  return fetchChaptersApi(slug).catch(function () { return []; });
}

function getDetail(mangaUrl) {
  var full = abs(mangaUrl);
  var slug = extractSlug(full);
  return Promise.all([
    getText(full, HDRS).catch(function () { return ''; }),
    fetchChaptersApi(slug).catch(function () { return []; })
  ]).then(function (pair) {
    var html = pair[0] || '';
    var chapters = pair[1] || [];
    var titleM = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html);
    var imgM = /<div[^>]+class="[^"]*manga-info-pic[^"]*"[^>]*>[\s\S]*?<img[^>]+src=["']([^"']+)["']/i.exec(html) ||
               /<meta[^>]+property="og:image"[^>]+content="([^"]+)"/i.exec(html);
    var descM = /<div[^>]+id="contentBox"[^>]*>([\s\S]*?)<\/div>/i.exec(html) ||
                /<meta[^>]+property="og:description"[^>]+content="([^"]+)"/i.exec(html);
    var cov = imgM ? abs(imgM[1]) : '';
    return {
      id: full,
      url: full,
      title: strip(titleM ? titleM[1] : slug.replace(/-/g, ' ')),
      cover: cov,
      poster: cov,
      description: strip(descM ? descM[1] : ''),
      genres: [],
      status: '',
      author: '',
      chapters: chapters,
      episodes: chapters,
      type: 'manga',
      contentType: 'manga',
      sourceId: SOURCE_ID
    };
  });
}

function collectPages(chapterUrl) {
  var full = abs(chapterUrl);
  return getText(full, HDRS).then(function (html) {
    var marker = html.indexOf('container-chapter-reader');
    var slice = marker >= 0 ? html.slice(marker, marker + 160000) : html;
    var endDiv = slice.indexOf('</div>');
    if (marker >= 0 && endDiv > 0) slice = slice.slice(0, endDiv);

    var out = [], seen = {};
    var re = /<img[^>]+(?:data-src|src)\s*=\s*["'](https?:\/\/[^"']+\.(?:webp|jpg|jpeg|png)(?:\?[^"']*)?)["']/gi;
    var m;
    while ((m = re.exec(slice)) !== null) {
      var u = m[1];
      if (/logo|icon|avatar|thumb|banner|badge|og-image/i.test(u)) continue;
      if (!seen[u]) { seen[u] = 1; out.push(u); }
    }
    return out;
  }).catch(function () { return []; });
}

function getPages(chapterUrl) {
  return collectPages(chapterUrl).then(function (images) {
    var out = [];
    for (var i = 0; i < images.length; i++) {
      out.push({ url: images[i], index: i, headers: IMG_HDRS });
    }
    return out;
  });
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
