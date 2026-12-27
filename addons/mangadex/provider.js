/**
 * MangaDex addon — official free public REST API (api.mangadex.org)
 * ES5 only. Safe + suggestive English manga catalog, search, chapters, and pages.
 * version 1.1
 */
var VERSION = '1.1';
var API = 'https://api.mangadex.org';
var COVERS = 'https://uploads.mangadex.org/covers';
var SOURCE_ID = (typeof __SOURCE_ID !== 'undefined' && __SOURCE_ID) ? String(__SOURCE_ID) : 'mangadex';
var HDRS = {
  'User-Agent': 'Styflix/1.2 (Android)',
  'Accept': 'application/json'
};
var IMG_HDRS = {
  'User-Agent': 'Styflix/1.2 (Android)'
};

function getJson(url) {
  return fetch(url, { method: 'GET', headers: HDRS, timeoutMs: 25000 }).then(function (r) {
    if (!r) throw new Error('Empty response');
    if (r.status && (r.status < 200 || r.status >= 400)) throw new Error('HTTP ' + r.status);
    return (typeof r.text === 'function' ? r.text() : Promise.resolve(String(r.body || ''))).then(function (t) {
      return JSON.parse(t);
    });
  });
}

function pickTitle(titleObj, altTitles) {
  if (titleObj) {
    if (titleObj.en) return titleObj.en;
    if (titleObj['ja-ro']) return titleObj['ja-ro'];
    if (titleObj['ko-ro']) return titleObj['ko-ro'];
    for (var k in titleObj) {
      if (Object.prototype.hasOwnProperty.call(titleObj, k) && titleObj[k]) return titleObj[k];
    }
  }
  if (altTitles && altTitles.length) {
    for (var i = 0; i < altTitles.length; i++) {
      if (altTitles[i] && altTitles[i].en) return altTitles[i].en;
    }
  }
  return 'Untitled';
}

function pickDesc(descObj) {
  if (!descObj) return '';
  if (descObj.en) return String(descObj.en);
  for (var k in descObj) {
    if (Object.prototype.hasOwnProperty.call(descObj, k) && descObj[k]) return String(descObj[k]);
  }
  return '';
}

function extractCover(manga) {
  var rels = manga && manga.relationships ? manga.relationships : [];
  for (var i = 0; i < rels.length; i++) {
    if (rels[i].type === 'cover_art' && rels[i].attributes && rels[i].attributes.fileName) {
      return COVERS + '/' + manga.id + '/' + rels[i].attributes.fileName + '.512.jpg';
    }
  }
  return '';
}

function extractAuthor(manga) {
  var rels = manga && manga.relationships ? manga.relationships : [];
  for (var i = 0; i < rels.length; i++) {
    if ((rels[i].type === 'author' || rels[i].type === 'artist') && rels[i].attributes && rels[i].attributes.name) {
      return rels[i].attributes.name;
    }
  }
  return '';
}

function mapManga(m) {
  var attrs = m.attributes || {};
  var url = 'https://mangadex.org/title/' + m.id;
  return {
    id: url,
    url: url,
    title: pickTitle(attrs.title, attrs.altTitles),
    poster: extractCover(m),
    cover: extractCover(m),
    image: extractCover(m),
    description: pickDesc(attrs.description).replace(/\r\n/g, ' ').slice(0, 320),
    year: attrs.year ? String(attrs.year) : '',
    status: attrs.status || '',
    type: 'manga',
    contentType: 'manga',
    sourceId: SOURCE_ID
  };
}

function extractId(input) {
  var s = String(input || '').trim();
  var m = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i.exec(s);
  return m ? m[0] : s;
}

function getHome(opts) {
  var page = (opts && opts.page) ? Number(opts.page) : 1;
  var offset = (page - 1) * 16;
  var baseParams = '&availableTranslatedLanguage%5B%5D=en&contentRating%5B%5D=safe&contentRating%5B%5D=suggestive&includes%5B%5D=cover_art&limit=16&offset=' + offset;
  var popular = getJson(API + '/manga?order%5BfollowedCount%5D=desc' + baseParams).then(function (j) {
    var data = (j && j.data) ? j.data : [];
    var items = [];
    for (var i = 0; i < data.length; i++) items.push(mapManga(data[i]));
    return { id: 'popular', title: 'Most Followed', name: 'Most Followed', items: items };
  }).catch(function () { return { id: 'popular', title: 'Most Followed', items: [] }; });

  var latest = getJson(API + '/manga?order%5BlatestUploadedChapter%5D=desc' + baseParams).then(function (j) {
    var data = (j && j.data) ? j.data : [];
    var items = [];
    for (var i = 0; i < data.length; i++) items.push(mapManga(data[i]));
    return { id: 'latest', title: 'Latest Updates', name: 'Latest Updates', items: items };
  }).catch(function () { return { id: 'latest', title: 'Latest Updates', items: [] }; });

  var topRated = getJson(API + '/manga?order%5Brating%5D=desc' + baseParams).then(function (j) {
    var data = (j && j.data) ? j.data : [];
    var items = [];
    for (var i = 0; i < data.length; i++) items.push(mapManga(data[i]));
    return { id: 'top_rated', title: 'Top Rated Manga', name: 'Top Rated Manga', items: items };
  }).catch(function () { return { id: 'top_rated', title: 'Top Rated Manga', items: [] }; });

  return Promise.all([popular, latest, topRated]).then(function (secs) {
    var out = [];
    for (var i = 0; i < secs.length; i++) {
      if (secs[i].items && secs[i].items.length) out.push(secs[i]);
    }
    return out;
  });
}

function search(query, page) {
  var q = encodeURIComponent(String(query || '').trim());
  var pg = page ? Number(page) : 1;
  var offset = (pg - 1) * 20;
  var url = API + '/manga?title=' + q + '&limit=20&offset=' + offset +
    '&order%5BfollowedCount%5D=desc&availableTranslatedLanguage%5B%5D=en&contentRating%5B%5D=safe&contentRating%5B%5D=suggestive&includes%5B%5D=cover_art';
  return getJson(url).then(function (j) {
    var data = (j && j.data) ? j.data : [];
    var out = [];
    for (var i = 0; i < data.length; i++) out.push(mapManga(data[i]));
    return out;
  }).catch(function () { return []; });
}

function getChapters(mangaUrl) {
  var id = extractId(mangaUrl);
  var url = API + '/manga/' + id + '/feed?translatedLanguage%5B%5D=en&order%5Bchapter%5D=asc&includeEmptyPages=0&limit=500';
  return getJson(url).then(function (j) {
    var data = (j && j.data) ? j.data : [];
    var out = [], seen = {};
    for (var i = 0; i < data.length; i++) {
      var c = data[i];
      var attrs = c.attributes || {};
      var pages = Number(attrs.pages || 0);
      if (pages <= 0) continue;
      var num = attrs.chapter ? String(attrs.chapter) : String(i + 1);
      if (seen[num]) continue;
      seen[num] = 1;
      var title = attrs.title ? ('Ch. ' + num + ' — ' + attrs.title) : ('Chapter ' + num);
      var chUrl = 'https://mangadex.org/chapter/' + c.id;
      out.push({
        id: chUrl,
        url: chUrl,
        number: num,
        title: title,
        name: title,
        pages: pages
      });
    }
    return out;
  }).catch(function () { return []; });
}

function getDetail(mangaUrl) {
  var id = extractId(mangaUrl);
  var detailJob = getJson(API + '/manga/' + id + '?includes%5B%5D=cover_art&includes%5B%5D=author&includes%5B%5D=artist').then(function (j) {
    var m = j && j.data ? j.data : null;
    if (!m) throw new Error('Manga not found');
    var attrs = m.attributes || {};
    var genres = [];
    var tags = attrs.tags || [];
    for (var i = 0; i < tags.length && genres.length < 12; i++) {
      var tn = tags[i].attributes && tags[i].attributes.name ? tags[i].attributes.name.en : '';
      if (tn) genres.push(tn);
    }
    var full = 'https://mangadex.org/title/' + m.id;
    return {
      id: full,
      url: full,
      title: pickTitle(attrs.title, attrs.altTitles),
      cover: extractCover(m),
      poster: extractCover(m),
      description: pickDesc(attrs.description),
      genres: genres,
      status: attrs.status || '',
      author: extractAuthor(m),
      chapters: [],
      episodes: [],
      type: 'manga',
      contentType: 'manga',
      sourceId: SOURCE_ID
    };
  });
  return Promise.all([detailJob, getChapters(mangaUrl)]).then(function (res) {
    var det = res[0];
    det.chapters = res[1] || [];
    return det;
  });
}

function collectPages(chapterUrl) {
  var cid = extractId(chapterUrl);
  return getJson(API + '/at-home/server/' + cid).then(function (j) {
    if (!j || !j.baseUrl || !j.chapter || !j.chapter.hash) return [];
    var host = String(j.baseUrl).replace(/\/+$/, '');
    var hash = j.chapter.hash;
    var files = (j.chapter.dataSaver && j.chapter.dataSaver.length) ? j.chapter.dataSaver : (j.chapter.data || []);
    var folder = (j.chapter.dataSaver && j.chapter.dataSaver.length) ? 'data-saver' : 'data';
    var out = [];
    for (var i = 0; i < files.length; i++) {
      out.push(host + '/' + folder + '/' + hash + '/' + files[i]);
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
