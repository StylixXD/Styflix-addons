/**
 * MangaKatana addon — mangakatana.com (manga & manhwa reader)
 * ES5 only. Reads chapter image arrays from thzq script block.
 * version 1.1
 */
var VERSION = '1.1';
var ORIGIN = 'https://mangakatana.com';
var SOURCE_ID = (typeof __SOURCE_ID !== 'undefined' && __SOURCE_ID) ? String(__SOURCE_ID) : 'mangakatana';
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

function parseList(html) {
  var out = [], seen = {};
  var re = /<div class="item"[\s\S]*?<img[^>]+src="([^"]+)"[\s\S]*?<h3 class="title"[^>]*>[\s\S]*?<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
  var m;
  while ((m = re.exec(html)) !== null && out.length < 24) {
    var cov = abs(m[1]);
    var href = abs(m[2]);
    var title = strip(m[3]);
    if (!title || seen[href]) continue;
    seen[href] = 1;
    out.push({
      id: href,
      url: href,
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
  var hot = get(ORIGIN + '/manga').then(function (html) {
    return { id: 'popular', title: 'Popular Manga', name: 'Popular Manga', items: parseList(html).slice(0, 18) };
  }).catch(function () { return { id: 'popular', title: 'Popular Manga', items: [] }; });

  var latest = get(ORIGIN + '/').then(function (html) {
    return { id: 'latest', title: 'Latest Chapters', name: 'Latest Chapters', items: parseList(html).slice(0, 18) };
  }).catch(function () { return { id: 'latest', title: 'Latest Chapters', items: [] }; });

  return Promise.all([hot, latest]).then(function (secs) {
    var res = [];
    for (var i = 0; i < secs.length; i++) if (secs[i].items && secs[i].items.length) res.push(secs[i]);
    return res;
  });
}

function search(query) {
  var q = encodeURIComponent(String(query || '').trim());
  return get(ORIGIN + '/?search=' + q + '&search_by=book_name').then(function (html) {
    return parseList(html);
  }).catch(function () { return []; });
}

function parseChaptersFromHtml(html) {
  var out = [], seen = {};
  var re = /<div class="chapter"[\s\S]*?<a[^>]+href="(https?:\/\/mangakatana\.com\/manga\/[^"]+\/c[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
  var m;
  while ((m = re.exec(html)) !== null) {
    var href = m[1];
    if (seen[href]) continue;
    seen[href] = 1;
    var title = strip(m[2]) || 'Chapter';
    var numM = /c(\d+(?:\.\d+)?)/i.exec(href) || /(\d+(?:\.\d+)?)/.exec(title);
    out.push({
      id: href,
      url: href,
      number: numM ? numM[1] : String(out.length + 1),
      title: title,
      name: title
    });
  }
  out.reverse();
  return out;
}

function getDetail(mangaUrl) {
  var full = abs(mangaUrl);
  return get(full).then(function (html) {
    var titleM = /<h1 class="heading"[^>]*>([\s\S]*?)<\/h1>/i.exec(html);
    var covM = /<div class="cover"[\s\S]*?<img[^>]+src="([^"]+)"/i.exec(html);
    var descM = /<div class="summary"[\s\S]*?<p[^>]*>([\s\S]*?)<\/p>/i.exec(html);
    var cov = covM ? abs(covM[1]) : '';
    var genres = [];
    var gRe = /<a[^>]+class="text_0"[^>]*>([^<]+)<\/a>/gi;
    var gm;
    while ((gm = gRe.exec(html)) !== null && genres.length < 12) genres.push(strip(gm[1]));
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
    var m = /var\s+thzq\s*=\s*\[([^\]]+)\]/i.exec(html);
    if (!m) return [];
    var out = [], seen = {};
    var uRe = /['"](https?:\/\/[^'"]+)['"]/g;
    var um;
    while ((um = uRe.exec(m[1])) !== null) {
      var u = um[1];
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
