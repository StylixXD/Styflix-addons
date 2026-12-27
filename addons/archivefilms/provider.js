/**
 * Archive Classic Films addon — Internet Archive public-domain movies (archive.org)
 * ES5 only. Direct MP4 streaming, official JSON API.
 * version 1.1
 */
var VERSION = '1.1';
var API = 'https://archive.org';
var SOURCE_ID = (typeof __SOURCE_ID !== 'undefined' && __SOURCE_ID) ? String(__SOURCE_ID) : 'archivefilms';
var HDRS = { 'User-Agent': 'Styflix/1.2 (Android)', 'Accept': 'application/json' };

function getJson(url) {
  return fetch(url, { method: 'GET', headers: HDRS, timeoutMs: 25000 }).then(function (r) {
    if (!r) throw new Error('Empty response');
    if (r.status && (r.status < 200 || r.status >= 400)) throw new Error('HTTP ' + r.status);
    return (typeof r.text === 'function' ? r.text() : Promise.resolve(String(r.body || ''))).then(function (t) {
      return JSON.parse(t);
    });
  });
}

function mapDoc(doc) {
  var id = doc.identifier;
  var url = API + '/details/' + encodeURIComponent(id);
  var poster = API + '/services/img/' + encodeURIComponent(id);
  var desc = doc.description;
  if (Object.prototype.toString.call(desc) === '[object Array]') desc = desc.join(' ');
  return {
    id: url,
    url: url,
    title: doc.title ? String(doc.title) : id,
    poster: poster,
    cover: poster,
    image: poster,
    year: doc.year ? String(doc.year) : '',
    description: String(desc || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 260),
    type: 'movie',
    contentType: 'movie',
    sourceId: SOURCE_ID
  };
}

function extractIdent(u) {
  var s = String(u || '').trim();
  var m = /\/details\/([^/?#]+)/.exec(s);
  return m ? decodeURIComponent(m[1]) : s;
}

function queryRow(title, qStr) {
  var url = API + '/advancedsearch.php?q=' + encodeURIComponent(qStr) +
    '&fl[]=identifier,title,year,description&sort[]=downloads+desc&rows=18&output=json';
  return getJson(url).then(function (j) {
    var docs = (j && j.response && j.response.docs) ? j.response.docs : [];
    var items = [];
    for (var i = 0; i < docs.length; i++) items.push(mapDoc(docs[i]));
    return { id: title.toLowerCase().replace(/\s+/g, '_'), title: title, name: title, items: items };
  }).catch(function () { return { id: title, title: title, items: [] }; });
}

function getHome() {
  var filter = 'mediatype:movies AND format:MPEG4 -subject:erotica -title:sex -subject:adult';
  return Promise.all([
    queryRow('Classic Sci-Fi & Horror', filter + ' AND collection:SciFi_Horror'),
    queryRow('Film Noir & Mystery', filter + ' AND collection:Film_Noir'),
    queryRow('Classic Comedy & Action', filter + ' AND collection:comedy_films'),
    queryRow('Classic Cartoons', filter + ' AND collection:animationandcartoons')
  ]).then(function (secs) {
    var out = [];
    for (var i = 0; i < secs.length; i++) if (secs[i].items && secs[i].items.length) out.push(secs[i]);
    return out;
  });
}

function search(query) {
  var clean = String(query || '').trim().replace(/["']/g, '');
  if (!clean) return Promise.resolve([]);
  var qStr = 'mediatype:movies AND format:MPEG4 AND collection:feature_films AND title:(' + clean + ') -subject:erotica -title:sex';
  return queryRow('Search', qStr).then(function (sec) { return sec.items || []; });
}

function getDetail(itemUrl) {
  var ident = extractIdent(itemUrl);
  return getJson(API + '/metadata/' + encodeURIComponent(ident)).then(function (j) {
    var md = (j && j.metadata) ? j.metadata : {};
    var full = API + '/details/' + encodeURIComponent(ident);
    var poster = API + '/services/img/' + encodeURIComponent(ident);
    var desc = md.description;
    if (Object.prototype.toString.call(desc) === '[object Array]') desc = desc.join(' ');
    return {
      id: full,
      url: full,
      title: md.title ? String(md.title) : ident,
      cover: poster,
      poster: poster,
      description: String(desc || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '),
      genres: ['Classic', 'Public Domain'],
      year: md.year ? String(md.year) : '',
      episodes: [{ id: full, url: full, number: '1', title: 'Full Movie', name: 'Full Movie' }],
      type: 'movie',
      contentType: 'movie',
      sourceId: SOURCE_ID
    };
  });
}

function getStreams(itemUrl) {
  var ident = extractIdent(itemUrl);
  return getJson(API + '/metadata/' + encodeURIComponent(ident)).then(function (j) {
    var files = (j && j.files) ? j.files : [];
    var out = [];
    for (var i = 0; i < files.length; i++) {
      var f = files[i];
      var name = String(f.name || '');
      if (!/\.mp4$/i.test(name)) continue;
      if (/_512kb\.mp4$/i.test(name) && out.length > 0) continue;
      var quality = /512kb/i.test(name) ? '480p' : (f.height ? (f.height + 'p') : 'HD');
      out.push({
        name: 'Archive MP4 • ' + quality,
        title: name,
        url: API + '/download/' + encodeURIComponent(ident) + '/' + encodeURIComponent(name).replace(/%2F/g, '/'),
        quality: quality,
        type: 'mp4',
        isDirect: true
      });
    }
    return out.slice(0, 4);
  }).catch(function () { return []; });
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    getHome: getHome,
    search: search,
    getDetail: getDetail,
    getStreams: getStreams
  };
}
