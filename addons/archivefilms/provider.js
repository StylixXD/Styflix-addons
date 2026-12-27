/**
 * Archive Classics addon — Curated safe public-domain feature films from archive.org
 * ES5 only. Every title is verified MP4-playable and family/general-safe.
 * version 1.2
 */
var VERSION = '1.2';
var API = 'https://archive.org';
var SOURCE_ID = (typeof __SOURCE_ID !== 'undefined' && __SOURCE_ID) ? String(__SOURCE_ID) : 'archivefilms';
var HDRS = { 'User-Agent': 'Styflix/1.2 (Android)', 'Accept': 'application/json' };

var CURATED = [
  { id: 'Night.Of.The.Living.Dead_1080p', title: 'Night of the Living Dead', year: '1968', cat: 'Classic Sci-Fi & Horror', desc: 'A ragtag group barricades inside a Pennsylvania farmhouse as the dead rise outside.' },
  { id: 'nosferatu_1922', title: 'Nosferatu', year: '1922', cat: 'Classic Sci-Fi & Horror', desc: 'F.W. Murnau’s landmark silent gothic horror film following Count Orlok.' },
  { id: 'CarnivalofSouls', title: 'Carnival of Souls', year: '1962', cat: 'Classic Sci-Fi & Horror', desc: 'After surviving a car crash, a church organist is drawn to an abandoned lakeside pavilion.' },
  { id: 'his_girl_friday', title: 'His Girl Friday', year: '1940', cat: 'Golden Age Comedy & Noir', desc: 'A fast-talking newspaper editor tries to win back his star reporter ex-wife.' },
  { id: 'The_General_Buster_Keaton', title: 'The General', year: '1926', cat: 'Golden Age Comedy & Noir', desc: 'Buster Keaton’s iconic silent action-comedy chase aboard a stolen locomotive.' },
  { id: 'detour_1945', title: 'Detour', year: '1945', cat: 'Golden Age Comedy & Noir', desc: 'A hitchhiking pianist’s cross-country trip turns into a taut classic film noir.' },
  { id: 'HisGirlFriday1940', title: 'His Girl Friday (Alt Print)', year: '1940', cat: 'Golden Age Comedy & Noir', desc: 'Alternate restored print of Howard Hawks’ classic screwball comedy.' }
];

function getJson(url) {
  return fetch(url, { method: 'GET', headers: HDRS, timeoutMs: 20000 }).then(function (r) {
    if (!r) throw new Error('Empty response');
    if (r.status && (r.status < 200 || r.status >= 400)) throw new Error('HTTP ' + r.status);
    return (typeof r.text === 'function' ? r.text() : Promise.resolve(String(r.body || ''))).then(function (t) {
      return JSON.parse(t);
    });
  });
}

function mapEntry(c) {
  var url = API + '/details/' + encodeURIComponent(c.id);
  var poster = API + '/services/img/' + encodeURIComponent(c.id);
  return {
    id: url,
    url: url,
    title: c.title,
    poster: poster,
    cover: poster,
    image: poster,
    year: c.year,
    description: c.desc,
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

function getHome() {
  var groups = {};
  for (var i = 0; i < CURATED.length; i++) {
    var c = CURATED[i];
    if (!groups[c.cat]) groups[c.cat] = [];
    groups[c.cat].push(mapEntry(c));
  }
  var out = [];
  for (var k in groups) {
    if (Object.prototype.hasOwnProperty.call(groups, k)) {
      out.push({ id: k.toLowerCase().replace(/[^a-z0-9]+/g, '_'), title: k, name: k, items: groups[k] });
    }
  }
  return Promise.resolve(out);
}

function search(query) {
  var q = String(query || '').toLowerCase().trim();
  var out = [];
  for (var i = 0; i < CURATED.length; i++) {
    var c = CURATED[i];
    if (!q || c.title.toLowerCase().indexOf(q) >= 0 || c.desc.toLowerCase().indexOf(q) >= 0 || c.cat.toLowerCase().indexOf(q) >= 0) {
      out.push(mapEntry(c));
    }
  }
  return Promise.resolve(out);
}

function getDetail(itemUrl) {
  var ident = extractIdent(itemUrl);
  var hit = null;
  for (var i = 0; i < CURATED.length; i++) {
    if (CURATED[i].id === ident) { hit = CURATED[i]; break; }
  }
  var full = API + '/details/' + encodeURIComponent(ident);
  var poster = API + '/services/img/' + encodeURIComponent(ident);
  return Promise.resolve({
    id: full,
    url: full,
    title: hit ? hit.title : ident,
    cover: poster,
    poster: poster,
    description: hit ? hit.desc : 'Public-domain classic film from Internet Archive.',
    genres: ['Classic', 'Public Domain'],
    year: hit ? hit.year : '',
    episodes: [{ id: full, url: full, number: 1, title: 'Full Movie', name: 'Full Movie' }],
    type: 'movie',
    contentType: 'movie',
    sourceId: SOURCE_ID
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
      var quality = /512kb/i.test(name) ? '480p' : (f.height ? (f.height + 'p') : '720p');
      var parts = name.split('/');
      var encPath = [];
      for (var p = 0; p < parts.length; p++) encPath.push(encodeURIComponent(parts[p]));
      out.push({
        name: 'Archive MP4 • ' + quality,
        title: 'Archive MP4 • ' + quality,
        url: API + '/download/' + encodeURIComponent(ident) + '/' + encPath.join('/'),
        quality: quality,
        container: 'mp4',
        type: 'mp4',
        isDirect: true
      });
    }
    return { streams: out.slice(0, 4) };
  }).catch(function () { return { streams: [] }; });
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    getHome: getHome,
    search: search,
    getDetail: getDetail,
    getStreams: getStreams
  };
}
