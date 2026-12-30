// Designupgrade — bakgrunn (Firefox)
// 1) Henter plakat og handling fra TMDB, og husker svaret i 30 dager.
// 2) Henter cover og albuminfo for musikk fra Deezer (og MusicBrainz), uten nøkkel.
// 3) Henter omslag, omtale og oppleser for lydbøker fra Nasjonalbiblioteket, uten nøkkel.
// 4) Henter cover, omtale og stikkord for spill fra Steam-butikken, uten nøkkel.
// 5) Bare under utvikling: laster utvidelsen på nytt når build.txt i mappen
//    endres. Den delen fjernes av tools/lag-utgave.py i den publiserte utgaven.

const api = globalThis.browser ?? globalThis.chrome;

// ---------------------------------------------------------------------------
// Plakat og handling
// ---------------------------------------------------------------------------
const TMDB_API = 'https://api.themoviedb.org/3';
const TMDB_IMG = 'https://image.tmdb.org/t/p/';
const KEEP_DAYS = 30;
const MISS_DAYS = 3;

const STATUS = {
  'Returning Series': 'Pågående', Ended: 'Avsluttet', Canceled: 'Avlyst',
  'In Production': 'I produksjon', Planned: 'Planlagt', Pilot: 'Pilot',
  Released: '', 'Post Production': 'Etterarbeid', Rumored: 'Ryktet',
};

// Nøkkelen alle bruker. Her skal den stå tom: koden ligger åpent på GitHub, så
// tools/lag-utgave.py setter den inn i den ferdige utgaven.
const FELLES_NØKKEL = '';

// Tom bare når mappa kjøres rett fra koden. Da spørres ikke TMDB om noe.
const getKey = async () => FELLES_NØKKEL;

async function tmdb(path, key, params = {}) {
  const url = new URL(TMDB_API + path);
  url.searchParams.set('api_key', key);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const res = await fetch(url, { headers: { accept: 'application/json' } });
  if (!res.ok) {
    const err = new Error('TMDB ' + res.status);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

async function fromTmdb(imdb, key) {
  const found = await tmdb('/find/' + imdb, key, { external_source: 'imdb_id', language: 'nb-NO' });
  let kind = 'movie';
  let id = found.movie_results?.[0]?.id;
  if (!id && found.tv_results?.[0]) { id = found.tv_results[0].id; kind = 'tv'; }
  if (!id && found.tv_episode_results?.[0]) { id = found.tv_episode_results[0].show_id; kind = 'tv'; } // episode → serien
  if (!id) return null;
  return tmdbDetails(kind, id, key, imdb);
}

// Rekkefølgen beskrivelser velges i: norsk («no»), bokmål, nynorsk, så originalspråket
// hvis det er engelsk, dansk eller svensk (engelsk serie → engelsk, dansk serie → dansk),
// ellers engelsk, dansk og svensk.
// Mange norske titler har beskrivelsen under «no» og ikke «nb», så alle oversettelsene
// hentes i samme oppslag.
const NORSK = ['no', 'nb', 'nn'];
function besteBeskrivelse(d) {
  const tr = d.translations?.translations || [];
  const LESBARE = ['en', 'da', 'sv'];
  const orig = LESBARE.includes(d.original_language) ? d.original_language : '';
  const rekkefolge = [...new Set([...NORSK, orig, ...LESBARE].filter(Boolean))];
  for (const sprak of rekkefolge) {
    const hit = tr.find((x) => x.iso_639_1 === sprak && x.data?.overview?.trim());
    if (hit) return hit.data.overview.trim();
  }
  return d.overview || tr.find((x) => x.data?.overview?.trim())?.data.overview.trim() || '';
}

// Versjon på bufferinnholdet. Treff lagret med eldre versjon hentes på nytt én gang (se gammel()).
const DATA_V = 4;

// Sjangrene fra TMDB kommer på norsk der TMDB har en oversettelse (language: nb-NO), men noen
// står bare på engelsk, særlig for serier («Sci-Fi & Fantasy», «Action & Adventure»). De
// oversettes når svaret sendes til siden, så også treff som alt ligger i bufferen blir norske.
const TMDB_SJANGER = {
  Action: 'Action', Adventure: 'Eventyr', Animation: 'Animasjon', Comedy: 'Komedie', Crime: 'Krim',
  Documentary: 'Dokumentar', Drama: 'Drama', Family: 'Familie', Fantasy: 'Fantasy', History: 'Historie',
  Horror: 'Skrekk', Music: 'Musikk', Mystery: 'Mysterium', Romance: 'Romantikk', 'Science Fiction': 'Science fiction',
  'TV Movie': 'TV-film', Thriller: 'Thriller', War: 'Krig', Western: 'Western',
  'Action & Adventure': 'Action og eventyr', Kids: 'Barn', News: 'Nyheter', Reality: 'Reality',
  'Sci-Fi & Fantasy': 'Sci-fi og fantasy', Soap: 'Såpeopera', Talk: 'Talkshow', 'War & Politics': 'Krig og politikk',
};
const norskeSjangre = (f) => (Array.isArray(f?.genres) ? { ...f, genres: f.genres.map((g) => TMDB_SJANGER[g] || g) } : f);

async function tmdbDetails(kind, id, key, imdb) {
  const d = await tmdb(`/${kind}/${id}`, key, { language: 'nb-NO', append_to_response: 'external_ids,translations' });
  const overview = besteBeskrivelse(d);
  return {
    source: 'tmdb',
    v: DATA_V,
    kind,
    imdb: imdb || d.external_ids?.imdb_id || null,
    tmdbId: id,
    tvdbId: d.external_ids?.tvdb_id || null,
    title: d.title || d.name || '',
    year: (d.release_date || d.first_air_date || '').slice(0, 4),
    overview,
    genres: (d.genres || []).map((g) => g.name).slice(0, 5),
    status: STATUS[d.status] ?? '',
    seasons: d.number_of_seasons || 0,
    episodes: d.number_of_episodes || 0,
    runtime: d.runtime || d.episode_run_time?.[0] || 0,
    vote: d.vote_average ? Math.round(d.vote_average * 10) / 10 : 0,
    poster: d.poster_path ? TMDB_IMG + 'w500' + d.poster_path : null,
    thumb: d.poster_path ? TMDB_IMG + 'w154' + d.poster_path : null,
    backdrop: d.backdrop_path ? TMDB_IMG + 'w1280' + d.backdrop_path : null,
  };
}

// Hvilket treff fra tittelsøket som er riktig. TMDB-søket skiller ikke mellom ø og o (eller
// æ/ae, å/a), og sorterer etter popularitet, så «Bløggerne» (NRK) ga «Bloggerne» (TV 2).
// Står det æ, ø, å, ä eller ö i releasenavnet, må treffet ha de samme bokstavene; uten dem i
// releasenavnet godtas begge skrivemåter (releasenavn skrives ofte uten æøå). Lik tittel vinner,
// så tittel som er lik når æøå skrives om, så tittel som begynner likt; ellers TMDB-rekkefølgen.
const TITTEL_NORDISK = /[æøåäö]/;
const tittelEksakt = (s) => String(s || '').normalize('NFC').toLowerCase().replace(/&/g, 'and').replace(/[^\p{L}\p{N}]+/gu, '');
const tittelFoldet = (s) => tittelEksakt(s).replace(/æ/g, 'ae').replace(/[øö]/g, 'o').replace(/[åä]/g, 'a')
  .normalize('NFD').replace(/\p{M}/gu, '').replace(/oe/g, 'o').replace(/aa/g, 'a');
function tittelPoeng(tittel, treff) {
  const qe = tittelEksakt(tittel);
  const qf = tittelFoldet(tittel);
  if (!qe) return 0;
  let poeng = 0;
  let konflikt = false;
  for (const navn of [treff.name, treff.original_name, treff.title, treff.original_title]) {
    if (!navn) continue;
    const ne = tittelEksakt(navn);
    const nf = tittelFoldet(navn);
    if (ne === qe) return 3;
    if (nf === qf) {
      if (TITTEL_NORDISK.test(qe)) konflikt = true; // «Bløggerne» mot «Bloggerne»: en annen serie
      else poeng = Math.max(poeng, 2);
    } else if (nf && qf && (nf.startsWith(qf) || qf.startsWith(nf))) poeng = Math.max(poeng, 1);
  }
  return konflikt && poeng < 2 ? -1 : poeng;
}
// Har flere treff like god tittel, vinner serien eller filmen fra landet releasen er laget for
// (språk fra releasenavnet: «no», «da», «sv» eller «fi»), f.eks. den norske og ikke den danske
// «24 stjerners julekalender».
const SPRÅK_KODER = { no: ['no', 'nb', 'nn'], da: ['da'], sv: ['sv'], fi: ['fi'] };
const SPRÅK_LAND = { no: 'NO', da: 'DK', sv: 'SE', fi: 'FI' };
const fraLandet = (t, språk) => (språk && ((SPRÅK_KODER[språk] || []).includes(t.original_language)
  || (t.origin_country || []).includes(SPRÅK_LAND[språk])) ? 1 : 0);
function velgTittelTreff(tittel, treff, språk = '') {
  const vurdert = treff.map((t, i) => ({ t, i, p: tittelPoeng(tittel, t), l: fraLandet(t, språk) })).filter((x) => x.p >= 0);
  vurdert.sort((a, b) => b.p - a.p || b.l - a.l || a.i - b.i);
  return vurdert[0]?.t || null;
}

// Uten IMDb-id (f.eks. norske programmer): søk på tittel (og år) hos TMDB
async function fromTitle(title, year, kind, key, språk) {
  const params = { query: title, language: 'nb-NO', include_adult: 'false' };
  let path = '/search/multi';
  if (kind === 'tv') { path = '/search/tv'; if (year) params.first_air_date_year = year; }
  if (kind === 'movie') { path = '/search/movie'; if (year) params.year = year; }
  const res = await tmdb(path, key, params);
  const hits = (res.results || []).filter((r) => !r.media_type || r.media_type === 'tv' || r.media_type === 'movie');
  const hit = velgTittelTreff(title, hits, språk);
  if (!hit) return null;
  return tmdbDetails(hit.media_type || kind || 'movie', hit.id, key, null);
}

// Treff lagret før gjeldende språkrekkefølge (DATA_V) hentes på nytt
const gammel = (cached) => cached?.data?.source === 'tmdb' && (cached.data.v || 0) < DATA_V;

async function film(imdb) {
  const cacheKey = 'f:' + imdb;
  const key = await getKey();
  if (!key) return { imdb, source: 'nokey' };
  const cached = (await api.storage.local.get(cacheKey))[cacheKey];
  if (cached) {
    const age = Date.now() - cached.t;
    const stale = cached.miss ? age > MISS_DAYS * 864e5 : age > KEEP_DAYS * 864e5;
    if (!stale && cached.data?.source !== 'imdb' && !gammel(cached)) return cached.data || { imdb, source: 'none' };
  }
  let data = null;
  try { data = await fromTmdb(imdb, key); } catch { return { imdb, source: 'none' }; } // nettverk/feil nøkkel: prøv igjen neste gang
  await api.storage.local.set({ [cacheKey]: data ? { t: Date.now(), data } : { t: Date.now(), miss: true } });
  return data || { imdb, source: 'none' };
}

// Tittelsøk lagret før treffene ble sjekket mot tittelen (SØK_V) hentes på nytt
const SØK_V = 2;
async function filmFromTitle(title, year, kind, språk = '') {
  const key = await getKey();
  if (!key) return { source: 'nokey' };
  if (!title) return { source: 'none' };
  const cacheKey = 's:' + [kind || '', title.toLowerCase(), year || ''].join('|') + (språk ? '|' + språk : '');
  const cached = (await api.storage.local.get(cacheKey))[cacheKey];
  if (cached && cached.sv === SØK_V) {
    const age = Date.now() - cached.t;
    if (age < (cached.miss ? MISS_DAYS : KEEP_DAYS) * 864e5 && !gammel(cached)) return cached.data || { source: 'none' };
  }
  let data = null;
  try { data = await fromTitle(title, year, kind, key, språk); } catch { return { source: 'none' }; }
  await api.storage.local.set({ [cacheKey]: data ? { t: Date.now(), sv: SØK_V, data } : { t: Date.now(), sv: SØK_V, miss: true } });
  return data || { source: 'none' };
}

// Rett på TMDB-id-en (fra en TMDB-lenke i beskrivelsen eller et søk). kind: 'movie' eller 'tv'.
// error: true betyr at TMDB ikke svarte (prøv igjen), ikke at id-en mangler.
async function tmdbPåId(kind, id) {
  const key = await getKey();
  if (!key) return { source: 'nokey' };
  const cacheKey = 't:' + kind + ':' + id;
  const cached = (await api.storage.local.get(cacheKey))[cacheKey];
  if (cached) {
    const age = Date.now() - cached.t;
    if (age < (cached.miss ? MISS_DAYS : KEEP_DAYS) * 864e5 && !gammel(cached)) return cached.data || { source: 'none' };
  }
  let data = null;
  try {
    data = await tmdbDetails(kind, id, key, null);
  } catch (e) {
    if (e.status !== 404) return { source: 'none', error: true, status: e.status || 0 };
  }
  await api.storage.local.set({ [cacheKey]: data ? { t: Date.now(), data } : { t: Date.now(), miss: true } });
  return data || { source: 'none' };
}

const tmdbRef = (r) => (r && ['movie', 'tv'].includes(r.kind) && /^\d{1,9}$/.test(String(r.id)) ? { kind: r.kind, id: String(r.id) } : null);

// TMDB-lenke på siden først (riktig treff hver gang), så IMDb-id. Kjenner ikke TMDB
// IMDb-id-en (nye serier/sesonger mangler ofte koblingen), eller finnes det ingen,
// søkes det på tittel (og år).
async function finnFilm(msg) {
  const imdb = /^tt\d{7,9}$/.test(msg.imdb || '') ? msg.imdb : '';
  const title = msg.title ? String(msg.title).slice(0, 120) : '';
  const year = /^\d{4}$/.test(msg.year || '') ? msg.year : '';
  const kind = ['tv', 'movie'].includes(msg.kind) ? msg.kind : '';
  const språk = Object.hasOwn(SPRÅK_LAND, msg.språk) ? msg.språk : '';
  const ref = tmdbRef(msg.tmdb);
  if (ref) {
    const data = await tmdbPåId(ref.kind, ref.id);
    if (data.source === 'nokey') return data;
    if (data.source === 'tmdb') return imdb && !data.imdb ? { ...data, imdb } : data;
    // Feil id i lenken eller ingen kontakt: vanlig oppslag under
  }
  if (!imdb) return filmFromTitle(title, year, kind, språk);
  const data = await film(imdb);
  if (data.source === 'none' && title) {
    const viaTitle = await filmFromTitle(title, year, kind, språk);
    if (viaTitle.source === 'tmdb') return { ...viaTitle, imdb };
  }
  return data;
}

// Episode av en serie (releasenavn med SxxEyy): tittel, sendedato og handling.
// Nye episoder får ofte handling etter hvert, så treff uten handling hentes på nytt
// etter én dag, ellers etter en uke.
const EPISODE_V = 1;
const GENERISK_EPISODE = /^(episode|episodio|épisode|folge|afsnit|avsnitt|aflevering|jakso|odcinek|del|part)\s*\d+$/i;
function besteNavn(d) {
  const tr = d.translations?.translations || [];
  for (const sprak of [...NORSK, 'en', 'da', 'sv']) {
    const n = tr.find((x) => x.iso_639_1 === sprak && x.data?.name?.trim())?.data.name.trim();
    if (n && !GENERISK_EPISODE.test(n)) return n;
  }
  const n = String(d.name || '').trim();
  return GENERISK_EPISODE.test(n) ? '' : n;
}

async function tmdbEpisode(msg) {
  const id = String(msg.id ?? '');
  const s = Number(msg.s);
  const e = Number(msg.e);
  if (!/^\d{1,9}$/.test(id) || !Number.isInteger(s) || s < 0 || s > 200 || !Number.isInteger(e) || e < 1 || e > 5000) return { source: 'none' };
  const key = await getKey();
  if (!key) return { source: 'nokey' };
  const cacheKey = `e:${id}:${s}:${e}`;
  const cached = (await api.storage.local.get(cacheKey))[cacheKey];
  if (cached && cached.data?.v === EPISODE_V || cached?.miss) {
    const dager = cached.miss || !cached.data.overview ? 1 : 7;
    if (Date.now() - cached.t < dager * 864e5) return cached.data || { source: 'none' };
  }
  let d;
  try {
    d = await tmdb(`/tv/${id}/season/${s}/episode/${e}`, key, { language: 'nb-NO', append_to_response: 'translations' });
  } catch (err) {
    if (err.status === 404) await api.storage.local.set({ [cacheKey]: { t: Date.now(), miss: true } });
    return { source: 'none' };
  }
  const data = {
    source: 'tmdb', v: EPISODE_V, s, e,
    name: besteNavn(d),
    airDate: /^\d{4}-\d{2}-\d{2}$/.test(d.air_date || '') ? d.air_date : '',
    overview: besteBeskrivelse(d),
    runtime: d.runtime || 0,
  };
  await api.storage.local.set({ [cacheKey]: { t: Date.now(), data } });
  return data;
}

// Trailer og neste episode, til torrentsiden (plakat.js). Ett kall når siden åpnes. Neste episode
// flytter seg, så serier spørres på nytt etter tolv timer. For filmer holder det med én gang i uka.
const VIDEO_SPRÅK = 'nb,nn,no,da,sv,en,fi,is,de,fr,es,it,ja,ko,null';
function velgTrailer(videoer, orig, sesong) {
  const poeng = (v) => {
    let p = v.type === 'Trailer' ? 20 : 0;
    p += /^(no|nb|nn)$/.test(v.språk) ? 9 : v.språk === 'en' || (v.språk === orig && /^(da|sv)$/.test(orig)) ? 6 : v.språk === orig ? 3 : 0;
    if (v.offisiell) p += 2;
    const s = v.navn.match(/\b(?:season|sesong|series|säsong|sæson)\s*0?(\d{1,2})\b/i);
    if (sesong && s) p += Number(s[1]) === sesong ? 12 : -12;
    return p;
  };
  return videoer.map((v) => [poeng(v), v]).sort((a, b) => b[0] - a[0] || String(b[1].t).localeCompare(String(a[1].t)))[0]?.[1].key || '';
}
async function tmdbEkstra(msg) {
  const ref = tmdbRef(msg);
  if (!ref) return { source: 'none' };
  const key = await getKey();
  if (!key) return { source: 'nokey' };
  const cacheKey = `x:${ref.kind}:${ref.id}`;
  const cached = (await api.storage.local.get(cacheKey))[cacheKey];
  let data = cached && Date.now() - cached.t < (ref.kind === 'tv' ? 12 * 36e5 : 7 * 864e5) ? cached.data : null;
  if (!data) {
    let d;
    try {
      d = await tmdb(`/${ref.kind}/${ref.id}`, key, { language: 'nb-NO', append_to_response: 'videos', include_video_language: VIDEO_SPRÅK });
    } catch { return { source: 'none' }; }
    const n = d.next_episode_to_air;
    data = {
      orig: d.original_language || '',
      videoer: (d.videos?.results || [])
        .filter((v) => v.site === 'YouTube' && /^(Trailer|Teaser)$/.test(v.type) && /^[\w-]{6,20}$/.test(v.key))
        .map((v) => ({ key: v.key, navn: String(v.name || ''), type: v.type, språk: v.iso_639_1 || '', offisiell: !!v.official, t: v.published_at || '' })).slice(0, 25),
      neste: n && /^\d{4}-\d{2}-\d{2}$/.test(n.air_date || '') ? { s: n.season_number, e: n.episode_number, dato: n.air_date } : null,
    };
    await api.storage.local.set({ [cacheKey]: { t: Date.now(), data } });
  }
  return { source: 'tmdb', trailer: velgTrailer(data.videoer, data.orig, Number(msg.sesong) || 0), neste: data.neste };
}

// Søk med TMDB-id: hva id-en er (film og/eller serie) og hvilken IMDb-id den har.
// Uten type slås begge opp, siden film og serie har hver sin nummerserie.
async function finnTmdbId(msg) {
  const id = String(msg.id);
  const typer = ['movie', 'tv'].includes(msg.kind) ? [msg.kind] : ['movie', 'tv'];
  const svar = await Promise.all(typer.map((k) => tmdbPåId(k, id)));
  if (svar.some((s) => s.source === 'nokey')) return { source: 'nokey', treff: [] };
  if (svar.some((s) => s.status === 401)) return { source: 'badkey', treff: [] };
  const treff = svar.filter((s) => s.source === 'tmdb')
    .map((s) => ({ kind: s.kind, id: String(s.tmdbId), imdb: s.imdb || '', title: s.title, year: s.year }));
  return { treff, error: !treff.length && svar.some((s) => s.error) };
}

// ---------------------------------------------------------------------------
// Musikk: cover og albuminfo fra Deezer. Finner ikke Deezer albumet, spørres
// MusicBrainz (cover fra Cover Art Archive). Ingen nøkkel trengs. Bare artist og
// albumtittel fra releasenavnet sendes.
// ---------------------------------------------------------------------------
const DEEZER = 'https://api.deezer.com';
const MUSICBRAINZ = 'https://musicbrainz.org/ws/2';
const CAA = 'https://coverartarchive.org';
const MUSIKK_V = 1;

// Kallene spres utover: Deezer tåler 50 kall per 5 sekunder, MusicBrainz ett i sekundet
function kø(mellomrom) {
  let neste = 0;
  return async (fn) => {
    const nå = Date.now();
    const start = Math.max(nå, neste);
    neste = start + mellomrom;
    if (start > nå) await new Promise((r) => setTimeout(r, start - nå));
    return fn();
  };
}
const deezerKø = kø(130);
const mbKø = kø(1100);

function deezer(sti, params = {}) {
  return deezerKø(async () => {
    const url = new URL(DEEZER + sti);
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
    const res = await fetch(url);
    if (!res.ok) throw new Error('Deezer ' + res.status);
    const svar = await res.json();
    if (svar.error) throw new Error('Deezer ' + (svar.error.code ?? svar.error.type)); // 4 = for mange kall
    return svar;
  });
}

// MusicBrainz svarer 503 («busy») når serveren har mye å gjøre: ett nytt forsøk, så gis det opp
// (uten å huske det som «ikke funnet»)
function musicbrainz(sti, params = {}) {
  return mbKø(async () => {
    const url = new URL(MUSICBRAINZ + sti);
    for (const [k, v] of Object.entries({ ...params, fmt: 'json' })) url.searchParams.set(k, v);
    for (let forsøk = 0; ; forsøk++) {
      const res = await fetch(url, { headers: { accept: 'application/json' } });
      if (res.status === 503 && forsøk < 1) { await new Promise((r) => setTimeout(r, 2500)); continue; }
      if (!res.ok) throw new Error('MusicBrainz ' + res.status);
      const svar = await res.json();
      if (svar.error) throw new Error('MusicBrainz ' + svar.error);
      return svar;
    }
  });
}

// ---- Releasenavnet: artist, album, år og type ----
// Navnene på siden følger flere mønstre:
//   «Artist - Album (2005)», «Artist - Album 2025 CD FLAC 16-bit 44.1 kHz-GRUPPE»,
//   «Artist-Album-WEB-2024-GRUPPE», «Artist - Album-SINGLE-WEB-NO-2023-GRUPPE»,
//   «Artist.Album.Live.2014.FLAC», «Artist - Diskografi 2009-2025», «VA - Samling (2000)»
const TAGG = new Set(('web webflac web-flac flac mp3 aac alac ogg opus wav dsd cd cdr cdm cds cdep cda 2cd 3cd 4cd 5cd 6cd 7cd 8cd 9cd 10cd ' +
  'vinyl lp 2lp 3lp ep single singel split boxset box remastered remaster deluxe edition limited digipak bonus retail promo proper repack ' +
  'reissue no nor norway norwegian se dk fi int 16bit 24bit 32bit 16-bit 24-bit hi-res hires v0 v2 320 256 192 160 128 vbr cbr kbps ' +
  'hdtracks tidal qobuz itunes spotify bandcamp dl download webdl web-dl tape kassett cassette mc dvd bd bluray sacd hdcd').split(' '));
const erTagg = (t) => TAGG.has(t.toLowerCase()) || /^\d{2,3}(\.\d)?k?hz$/i.test(t) || /^\d{2}bit$/i.test(t) || /^\d+cd$/i.test(t) || /^mp3\/\d+/i.test(t);
const erÅr = (t) => /^(19|20)\d{2}$/.test(t);
const VA = /^(va|v\.a\.|various|various artists|diverse|diverse artister|div\.? artister|blandet|samleplate)$/i;
const DISKO = /\b(diskografi|discografi|discography|diskografien|samlede verk|complete discography)\b/i;
const fjernKlammer = (s) => s.replace(/\[[^\]]*\]|\{[^}]*\}/g, ' ');

// Prikker som ordskille: «Hellbillies.LEVANDE.Live.2014.FLAC», «Chris.Holsten - Bak.en.fasade.(2022)»
const prikker = (s) => s.split(' - ').map((del) => (/\s/.test(del.trim()) ? del : del.replace(/(?<=[^\s.])\.(?=[^\s.])/g, ' '))).join(' - ');

// Scene-stil uten mellomrom rundt bindestrek: delene før første merking (WEB, CD, FLAC …), og året
function sceneDeler(s, minDeler = 2) {
  s = s.replace(/\((?:WEB|CD)\)|\((?=[^)\s]*\d)[A-Za-z0-9.-]{3,}\)/gi, ' '); // «(BH1800-0)», «(5404027349916)», «(WEB)»
  const ut = [];
  let år = '';
  let ferdig = false;
  for (const d of s.split('-').map((x) => x.trim()).filter(Boolean)) {
    if (erÅr(d)) { år = år || d; ferdig = true; continue; }
    if (ferdig) continue;
    if (/^[A-Z]{2,}\d[A-Z0-9]*$/.test(d) && ut.length && ut.length >= minDeler - 1) continue; // katalognummer (DOG117D)
    if (ut.length && d.split(/\s+/).every(erTagg)) { ferdig = true; continue; }
    ut.push(d);
  }
  return { deler: ut, år };
}

function musikkFraNavn(navn) {
  let s = prikker(String(navn).replace(/\.(zip|rar|flac|mp3)$/i, '').replace(/_+/g, ' ').replace(/\s+/g, ' ').trim());
  const paren = [...s.matchAll(/\(\s*((?:19|20)\d{2})\s*\)/g)];
  let år = paren.length ? paren[paren.length - 1][1] : '';
  const disko = DISKO.test(s);
  let artist = '';
  let album = '';
  let scene = false;

  // Uten «Artist - Album»: alt etter (år) er katalognummer og format
  if (paren.length && !/\s[-–—]\s/.test(s)) s = s.slice(0, s.lastIndexOf(paren[paren.length - 1][0]));
  const skille = s.match(/\s+[-–—]\s+/);
  if (skille) {
    artist = s.slice(0, skille.index).trim();
    album = s.slice(skille.index + skille[0].length).trim();
    if (/-(?:\(?[A-Z0-9]+\)?)-/.test(album) || /-((19|20)\d{2})-[\w.]+$/.test(album) || /-(WEB|CD|FLAC|SINGLE|EP)\b/i.test(album)) {
      const sd = sceneDeler(fjernKlammer(album), 1);
      if (sd.deler.length) { album = sd.deler.join(' - '); scene = true; år = år || sd.år; }
    }
  } else if (/\S-\S/.test(s)) {
    const sd = sceneDeler(fjernKlammer(s));
    if (sd.deler.length >= 2) { artist = sd.deler[0]; album = sd.deler.slice(1).join(' '); scene = true; år = år || sd.år; }
    else album = sd.deler.join(' ');
  } else {
    album = s;
  }

  if (paren.length && !scene) {
    const sist = album.lastIndexOf(paren[paren.length - 1][0]);
    if (sist > 0) album = album.slice(0, sist);
  }
  album = fjernKlammer(album).replace(/\s+/g, ' ').trim()
    .replace(/\(\s*(?:19|20)\d{2}[^)]*\)/g, ' ') // «(2017 Remastered + Bonus Album)»
    .replace(/\s(?:19|20)\d{2}\s+(CD|WEB|FLAC|MP3)\b.*$/i, (m) => { år = år || m.trim().slice(0, 4); return ' '; }) // «Utenom 2024 CD FLAC …»
    .replace(/\s(?:19|20)\d{2}$/, (m) => { år = år || m.trim(); return ' '; }) // «Age of Kørka 2022»
    .replace(/\s(FLAC|MP3|CD|WEB)(\s.*)?$/i, ' ')
    .replace(/[([]\s*$/, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\s*[-–]\s*$/, '')
    .trim();
  artist = fjernKlammer(artist).replace(/\(\s*(?:19|20)\d{2}\s*\)/g, ' ').replace(/\s+/g, ' ').trim();
  if (!artist && disko) { // «Radka Tonef Diskografi»
    artist = album.replace(DISKO, ' ').replace(/\b(19|20)\d{2}\s*-\s*(19|20)\d{2}\b/g, ' ').replace(/\bMP3\S*/i, ' ').replace(/\s+/g, ' ').trim();
  }
  const va = VA.test(artist);
  const type = disko ? 'diskografi' : /\b(single|singel|maxi single)\b/i.test(navn) ? 'singel' : /(^|[-\s])EP([-\s]|$)/.test(navn) ? 'ep' : '';
  return { artist: va ? '' : artist, album: disko ? '' : album, år, va, type, scene };
}

// ---- Sammenligning ----
// Små bokstaver uten aksenter (ø→o, æ→ae), uten apostrofer, «Vol. III» = «Volume 3»
const ROMERSK = { i: '1', ii: '2', iii: '3', iv: '4', v: '5', vi: '6', vii: '7', viii: '8', ix: '9', x: '10' };
const norm = (s) => String(s || '').toLowerCase()
  .replace(/ø/g, 'o').replace(/æ/g, 'ae').replace(/å/g, 'a').replace(/ß/g, 'ss').replace(/&/g, ' and ')
  .normalize('NFD').replace(/\p{M}/gu, '')
  .replace(/['‘’`´]/g, '')
  .replace(/\b(vol(?:ume)?|part|pt|del)\b\.?\s*([ivx]+|\d+)\b/g, (_, o, n) => `vol ${ROMERSK[n] || n}`)
  .replace(/[^a-z0-9]+/g, ' ').trim();
const ord = (s) => norm(s).split(' ').filter((w) => w && !['the', 'and', 'og', 'feat', 'ft', 'x', 'with', 'vs'].includes(w));
// Releasenavn skriver ofte «ø» som «oe» og «å» som «aa» («Wideroee» = «Widerøe», «Paa» = «På»).
// Begge sider gjøres like: ø → oe og å → aa først, så oe → o og aa → a.
const nordisk = (s) => norm(String(s || '').replace(/[øØ]/g, 'oe').replace(/[åÅ]/g, 'aa')).replace(/aa/g, 'a').replace(/oe/g, 'o');
// Utgavemerking som ikke skal telle: «(Remastered)», «(Deluxe Edition)», «- EP»
const rensTittel = (t) => String(t).replace(/\s*[([][^)\]]*(remaster|deluxe|edition|version|expanded|anniversary|bonus|mono|stereo|explicit|utgave|single|\bep\b)[^)\]]*[)\]]/gi, ' ').replace(/\s+-\s+(single|ep)$/i, '');
const VA_NAVN = /^(various artists|various|diverse artister|verschiedene interpreten|va)$/i;

// 0 = ikke samme utgivelse. Ellers høyere jo bedre.
function musikkPoeng(k, p) {
  const qa = ord(p.artist);
  const qt = ord(p.album);
  const qall = new Set([...qa, ...qt]);
  const ca = ord(k.artist);
  const ct = ord(rensTittel(k.title));
  if (!ct.length || !qall.size) return 0;
  const tittel = ct.filter((w) => qall.has(w)).length / ct.length; // kandidatens tittel står i navnet
  const kAlle = new Set([...ca, ...ct]);
  const alle = [...qall].filter((w) => kAlle.has(w)).length / qall.size; // navnet står i kandidaten
  const artist = p.va ? (VA_NAVN.test(String(k.artist).trim()) ? 1 : 0.5) : ca.length ? ca.filter((w) => qall.has(w)).length / ca.length : 0;
  if (tittel < 0.8 || alle < 0.5 || artist < 0.5) return 0;
  // «Artist - Album» er sikkert delt: albumtittelen må finnes i kandidatens tittel
  if (!p.scene && qt.length) {
    const ctSett = new Set(ct);
    if (qt.filter((w) => ctSett.has(w)).length / qt.length < 0.6) return 0;
  }
  if (p.va && p.år && k.år && Math.abs(+p.år - +k.år) > 1) return 0; // samlinger: året må stemme
  let s = tittel * 2 + alle + artist;
  if (p.år && k.år && Math.abs(+p.år - +k.år) <= 1) s += 0.4;
  if (p.type && k.type && p.type === k.type) s += 0.2;
  return s;
}

const DZ_TYPE = { album: 'album', single: 'singel', ep: 'ep', compile: 'samling' };
const MB_TYPE = { album: 'album', single: 'singel', ep: 'ep', broadcast: 'album', other: '' };
const SJANGER = {
  Pop: 'Pop', 'Rap/Hip Hop': 'Hiphop', Rock: 'Rock', Dance: 'Dans', 'R&B': 'R&B', Alternative: 'Alternativ', Christian: 'Kristen',
  Electro: 'Elektronika', Folk: 'Folk', Reggae: 'Reggae', Jazz: 'Jazz', Country: 'Country', Classical: 'Klassisk', 'Films/Games': 'Film og spill',
  Metal: 'Metal', 'Soul & Funk': 'Soul og funk', Blues: 'Blues', Kids: 'Barn', 'Latin Music': 'Latin', 'Singer & Songwriter': 'Visesang',
  'Hard Rock': 'Hardrock', 'Indie Rock': 'Indierock', 'Indie Pop': 'Indiepop', 'Techno/House': 'Techno og house', Comedy: 'Humor',
  'African Music': 'Afrikansk', 'Asian Music': 'Asiatisk', 'Brazilian Music': 'Brasiliansk', 'Indian Music': 'Indisk', 'Electro Pop/Electro Rock': 'Elektropop',
};
const sjanger = (g) => SJANGER[g] || g.charAt(0).toUpperCase() + g.slice(1);
const ordListe = (s) => String(s || '').replace(/[()[\]{}"!?.,:;]/g, ' ').split(/\s+/).filter((w) => w && !/^(-|–|&|x|feat\.?|ft\.?|og|and|vs\.?)$/i.test(w));

// Deezer: flere søk, fra det strengeste til det løseste, til ett treffer
async function deezerAlbum(p) {
  const forsøk = [];
  if (p.artist && p.album) forsøk.push(`artist:"${p.artist.replace(/"/g, '')}" album:"${p.album.replace(/"/g, '')}"`);
  forsøk.push([...ordListe(p.artist), ...ordListe(p.album)].join(' '));
  if (ordListe(p.album).length >= 2 || p.album.length >= 6) forsøk.push(ordListe(p.album).join(' '));
  if (ordListe(p.artist).length > 1) forsøk.push([ordListe(p.artist)[0], ...ordListe(p.album)].join(' '));
  for (const q of [...new Set(forsøk)].filter((x) => x.trim())) {
    let best = null;
    for (const a of (await deezer('/search/album', { q, limit: 15 })).data || []) {
      if (!a.md5_image) continue; // uten cover
      const s = musikkPoeng({ title: a.title, artist: a.artist?.name || '', type: DZ_TYPE[a.record_type] || '' }, p);
      if (s && (!best || s > best.s)) best = { a, s };
    }
    if (best) {
      const a = best.a;
      return {
        source: 'deezer', v: MUSIKK_V, kind: 'album', id: a.id,
        artist: a.artist?.name || '', title: a.title, type: DZ_TYPE[a.record_type] || '', tracks: a.nb_tracks || 0,
        cover: a.cover_big, thumb: a.cover_medium, // 500 og 250 piksler
        link: a.link || `https://www.deezer.com/album/${a.id}`, artistLink: a.artist?.link || '',
      };
    }
  }
  return null;
}

async function deezerAlbumDetaljer(data) {
  const a = await deezer('/album/' + data.id);
  let spor = a.tracks?.data || [];
  if ((a.nb_tracks || 0) > spor.length) spor = (await deezer(`/album/${data.id}/tracks`, { limit: 100 })).data || spor; // albumet gir bare 25
  return {
    ...data, detaljer: true,
    year: (a.release_date || '').slice(0, 4), date: a.release_date || '',
    genres: (a.genres?.data || []).map((g) => sjanger(g.name)).slice(0, 4),
    label: a.label || '', tracks: a.nb_tracks || data.tracks, duration: a.duration || 0, fans: a.fans || 0,
    spor: spor.slice(0, 100).map((t) => [t.title_short || t.title, t.duration || 0]),
  };
}

// «Diskografi»: artisten, med bilde og albumliste
async function deezerArtist(p) {
  const mål = ord(p.artist).join(' ');
  if (!mål) return null;
  const treff = ((await deezer('/search/artist', { q: p.artist, limit: 10 })).data || [])
    .filter((a) => ord(a.name).join(' ') === mål)
    .sort((a, b) => (b.nb_fan || 0) - (a.nb_fan || 0))[0];
  if (!treff) return null;
  return {
    source: 'deezer', v: MUSIKK_V, kind: 'artist', id: treff.id, artist: treff.name, title: treff.name,
    albums: treff.nb_album || 0, fans: treff.nb_fan || 0,
    cover: treff.picture_big, thumb: treff.picture_medium, link: treff.link || `https://www.deezer.com/artist/${treff.id}`,
  };
}

async function deezerArtistDetaljer(data) {
  const svar = await deezer(`/artist/${data.id}/albums`, { limit: 100 });
  const album = (svar.data || [])
    .filter((a) => a.record_type === 'album')
    .sort((a, b) => (a.release_date || '').localeCompare(b.release_date || ''))
    .map((a) => [a.title, (a.release_date || '').slice(0, 4)]);
  return { ...data, detaljer: true, album: album.slice(0, 60) };
}

// MusicBrainz: eldre og smalere utgivelser som Deezer ikke har
async function mbAlbum(p) {
  if (!p.album) return null;
  const esc = (s) => s.replace(/([+\-&|!(){}[\]^"~*?:\\/])/g, '\\$1');
  const deler = [`releasegroup:(${esc(p.album)})`];
  if (p.artist) deler.push(`artist:(${esc(p.artist)})`);
  let best = null;
  for (const g of (await musicbrainz('/release-group/', { query: deler.join(' AND '), limit: 10 }))['release-groups'] || []) {
    const k = {
      title: g.title, artist: (g['artist-credit'] || []).map((a) => a.name + (a.joinphrase || '')).join(''),
      år: (g['first-release-date'] || '').slice(0, 4), type: MB_TYPE[(g['primary-type'] || '').toLowerCase()] ?? '',
    };
    const s = musikkPoeng(k, p);
    if (s && (!best || s > best.s)) best = { g, k, s };
  }
  if (!best) return null;
  const id = best.g.id;
  return {
    source: 'musicbrainz', v: MUSIKK_V, kind: 'album', id,
    artist: best.k.artist, title: best.k.title, type: best.k.type, year: best.k.år, date: best.g['first-release-date'] || '',
    // Miniatyrene mangler for noen cover: da brukes originalbildet (coverFull)
    cover: `${CAA}/release-group/${id}/front-500`, thumb: `${CAA}/release-group/${id}/front-250`, coverFull: `${CAA}/release-group/${id}/front`,
    link: `https://musicbrainz.org/release-group/${id}`,
  };
}

async function mbAlbumDetaljer(data) {
  const g = await musicbrainz('/release-group/' + data.id, { inc: 'genres+releases' });
  const genres = (g.genres || []).sort((a, b) => b.count - a.count).map((x) => sjanger(x.name)).slice(0, 4);
  const utg = (g.releases || []).filter((r) => !r.status || r.status === 'Official').sort((a, b) => (a.date || '9').localeCompare(b.date || '9'))[0];
  const ut = { ...data, detaljer: true, genres };
  if (utg) {
    const r = await musicbrainz('/release/' + utg.id, { inc: 'recordings+labels' });
    const spor = (r.media || []).flatMap((m) => (m.tracks || []).map((t) => [t.title, Math.round((t.length || 0) / 1000)]));
    Object.assign(ut, {
      label: r['label-info']?.find((l) => l.label?.name)?.label.name || '',
      tracks: spor.length, duration: spor.reduce((sum, [, l]) => sum + l, 0), spor: spor.slice(0, 100),
    });
  }
  return ut;
}

// Firefox gir ikke nye vertstillatelser når en MV3-utvidelse oppdateres (bare ved ny
// installasjon). MusicBrainz og Nasjonalbiblioteket svarer likevel (CORS), men Deezer
// gjør det ikke. Uten tilgang til Deezer brukes MusicBrainz, og popupen viser en knapp
// som ber om tilgangen.
async function harDeezer() {
  try { return await api.permissions.contains({ origins: [DEEZER + '/*'] }); } catch { return true; }
}

async function finnMusikk(msg) {
  const p = musikkFraNavn(String(msg.navn || '').slice(0, 300));
  const tolket = { artist: p.artist, album: p.album, year: p.år, type: p.type, va: p.va };
  const deezerOk = await harDeezer();
  const artistOppslag = p.type === 'diskografi';
  if (artistOppslag ? !p.artist : !p.album) return { source: 'none', tolket };
  const nøkkel = 'mu:' + (artistOppslag ? ['artist', norm(p.artist)] : ['album', norm(p.artist), norm(p.album), p.va ? 'va' : '', p.år]).join('|');

  const lagret = (await api.storage.local.get(nøkkel))[nøkkel];
  const fersk = lagret && Date.now() - lagret.t < (lagret.miss ? MISS_DAYS : KEEP_DAYS) * 864e5 && (lagret.miss || lagret.data?.v === MUSIKK_V);
  let data = fersk ? lagret.data : null;
  if (fersk && lagret.miss) return { source: 'none', tolket };
  if (!data) {
    try {
      if (artistOppslag) data = deezerOk ? await deezerArtist(p) : null;
      else data = (deezerOk ? await deezerAlbum(p) : null) || (await mbAlbum(p));
    } catch {
      return { source: 'none', tolket, manglerTilgang: !deezerOk }; // nettverk eller for mange kall: prøv igjen neste gang
    }
    // Uten Deezer huskes ikke «ikke funnet», så det prøves igjen når tilgangen er gitt
    if (data || deezerOk) await api.storage.local.set({ [nøkkel]: data ? { t: Date.now(), data } : { t: Date.now(), miss: true } });
    if (!data) return { source: 'none', tolket, manglerTilgang: !deezerOk };
  }
  if (msg.detaljer && !data.detaljer) {
    try {
      if (data.kind === 'artist') data = await deezerArtistDetaljer(data);
      else data = data.source === 'deezer' ? await deezerAlbumDetaljer(data) : await mbAlbumDetaljer(data);
      await api.storage.local.set({ [nøkkel]: { t: Date.now(), data } });
    } catch { /* vis det vi har, prøv detaljene igjen neste gang */ }
  }
  return { ...data, tolket };
}

// ---------------------------------------------------------------------------
// Lydbøker: omslag, omtale, sjangre, forlag og oppleser fra Nasjonalbiblioteket
// (api.nb.no), som har nesten alle bøker utgitt i Norge. Ingen nøkkel. Bare
// forfatter og tittel fra releasenavnet sendes.
// ---------------------------------------------------------------------------
const NB_API = 'https://api.nb.no/catalog/v1/items';
const BOK_V = 1;
const nbKø = kø(250);

function nb(sti = '', params = {}) {
  return nbKø(async () => {
    const url = new URL(NB_API + sti);
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
    const res = await fetch(url, { headers: { accept: 'application/json' } });
    if (!res.ok) throw new Error('NB ' + res.status);
    return res.json();
  });
}

// ---- Releasenavnet: forfatter, tittel, år ----
// «Forfatter - Tittel», «Forfatter - Serie - Tittel (13)», «Etternavn, Fornavn - Tittel»,
// «Forfatter - Tittel - 2025 - M4B - 128kbps», «Forfatter - Tittel (2019) [MP3/64]»,
// «Tittel - Forfatter» (prøves omvendt), samlepakker «(1-3)» slås ikke opp.
// Scenenavn med punktum: «Kjersti.Kvam.Ute.Av.Kontroll.2025.NORWEGiAN.AUDiOBOOK.WEB-DL.AAC-NORViNE».
// Alt fra språket, AUDiOBOOK, kilden eller kodeken og utover er merking, og året står rett foran.
// Hvor forfatteren slutter og tittelen begynner, står ikke i navnet: det avgjøres mot treffene
// hos Nasjonalbiblioteket (nbSceneBok). Til visning gjettes det på to ord til forfatteren (tre med
// en forbokstav: «Rolf.J.Widerøe»), og tre til for hver «og» rett etter
// («Eirik.Kristoffersen.Og.Frode.Kristoffersen.Beredt»).
const SCENE_MERKE = /^(?:norwegian|norsk|nordic|swedish|danish|english|finnish|multi|audiobooks?|lydbok|abook|unabridged|web-?dl|webrip|retail|cdrip|cd|aac|mp3|m4b|m4a|flac|opus|ogg|e-?books?|e-?bok|epub|kepub|pdf|mobi|azw3?|bookbeat|storytel|nextory|ibooks|kobo)$/i; // også e-bøker
function sceneBok(navn) {
  const s = String(navn).trim();
  if (/\s/.test(s) || (s.match(/\./g) || []).length < 3) return null;
  const biter = s.split('.');
  const i = biter.findIndex((b, n) => n > 0 && (SCENE_MERKE.test(b) || SCENE_MERKE.test(b.split('-')[0])));
  if (i < 1) return null;
  let slutt = i;
  let år = '';
  if (i >= 2 && /^(?:18|19|20)\d{2}$/.test(biter[i - 1])) { år = biter[i - 1]; slutt = i - 1; }
  const ord = biter.slice(0, slutt).filter(Boolean);
  if (!ord.length) return null;
  const pakke = /\bsamlet\b|\bsamling\b|\bminipack\b|^\d+-\d+$/i.test(ord.join(' '));
  return { ord, år, pakke };
}

function bokFraNavn(navn) {
  const scene = sceneBok(navn);
  if (scene) {
    let k = scene.ord.length > 2 ? 2 : 0;
    if (k && /^\p{L}$/u.test(scene.ord[1]) && scene.ord.length > 3) k = 3; // «Rolf.J.Widerøe»
    while (k && /^(?:og|and|&)$/i.test(scene.ord[k] || '') && scene.ord.length > k + 3) k += 3;
    const tittel = scene.ord.slice(k).join(' ');
    const forfatter = scene.ord.slice(0, k).join(' ').replace(/\s(og|and)\s/gi, (m) => m.toLowerCase());
    return { forfatter, tittel, deler: [tittel], år: scene.år, pakke: scene.pakke, delNr: '', scene: scene.ord };
  }
  let år = '';
  // Årstallsspenn i tittelen («Dynastiet Romanov 1613-1918», «1939-1945») hører til tittelen:
  // ikke år, ikke samlepakke. Bindestreken byttes med tankestrek, så reglene under lar det være.
  let s = String(navn).replace(/_+/g, ' ')
    .replace(/(^|[^\d])(1\d{3}|20\d{2})\s*-\s*(1\d{3}|20\d{2})(?!\d)/g, (m, f, a, b) => (+a < +b ? `${f}${a}–${b}` : m));
  const pakke = /\(\s*\d+\s*-\s*\d+\s*\)|(^|\s)\d+\s*-\s*\d+(\s|$)|\bsamlet\b|\(samling\)|\bminipack\b/i.test(s) && !/\s-\s(19|20)\d{2}\s-\s/.test(s);
  s = s
    .replace(/\[[^\]]*\]|\{[^}]*\}/g, ' ')
    .replace(/\((?:M4A|M4B|MP3[^)]*|Hørespill|proper|lydbok)\)/gi, ' ')
    .replace(/\s\d{2,3}\s*kp?bp?s\b.*$/i, ' ') // «320kpbs CDRip MP3 Norsk Lydbok by …»
    .replace(/\s-\s((?:18|19|20)\d{2})\s-\s.*$/, (_, y) => { år = y; return ' '; }) // « - 2025 - M4B - 128kbps»
    .replace(/[.\s-]((?:19|20)\d{2})[.\s-]*(m4b|mp3|m4a)?\s*$/i, (_, y) => { år = y; return ' '; }) // «Svanemordet.2021-m4b»
    .replace(/[.\s-](m4b|mp3|m4a|aac|flac)\s*$/i, ' ')
    .replace(/\(\s*((?:19|20)\d{2})\s*\)/g, (_, y) => { år = år || y; return ' '; })
    .replace(/\bREUPPLOAD\b|\bLYDBOK\b/gi, ' ')
    .replace(/\s+/g, ' ').trim();
  let forfatter = '';
  let tittel = s;
  const skille = s.match(/\s+[-–]\s+/);
  if (skille) {
    forfatter = s.slice(0, skille.index).trim();
    tittel = s.slice(skille.index + skille[0].length).trim();
  }
  const komma = forfatter.match(/^([^,\s]+),\s*([^,]+)$/); // «Ambjørnsen, Ingvar»
  if (komma) forfatter = `${komma[2]} ${komma[1]}`;
  const delNr = (tittel.match(/\((\d{1,3})\)/) || [])[1] || ''; // nummer i en serie
  tittel = tittel.replace(/\(\d{1,3}\)/g, ' ').replace(/\s+/g, ' ').trim();
  return { forfatter, tittel, deler: tittel.split(/\s+[-–]\s+/), år, pakke, delNr };
}

const BOK_STOPP = new Set(['the', 'and', 'og', 'en', 'et', 'ei', 'av', 'i', 'a', 'of', 'om', 'til', 'pa', 'med', 'x', 'feat']);
// «Staalesen» = «Stålesen» og «Wideroee» = «Widerøe» (nordisk)
const bokOrd = (s) => nordisk(s).replace(/\b([a-z]) (?=\d)/g, '$1').split(' ').filter((w) => w && !BOK_STOPP.has(w)); // «U-2» = «U2»
const snuNavn = (n) => { const m = String(n).match(/^([^,]+),\s*(.+)$/); return (m ? `${m[2]} ${m[1]}` : String(n)).replace(/\s+/g, ' ').trim(); };
const somNavn = (n) => bokOrd(n).join(' ');

// 0 = ikke samme bok. k: { tittel, forfattere: [] }, del: tittelen som er søkt på
function bokPoeng(k, p, del) {
  const qa = bokOrd(p.forfatter);
  const qt = bokOrd(String(del).replace(/\([^)]*\)/g, ' '));
  const qall = new Set([...qa, ...bokOrd(p.tittel)]);
  const ct = bokOrd(String(k.tittel).split(/\s+:\s+|:\s/)[0]);
  if (!ct.length || !qt.length) return 0;
  const tittel = ct.filter((w) => qall.has(w)).length / ct.length;
  const ctSett = new Set(bokOrd(k.tittel));
  const dekket = qt.filter((w) => ctSett.has(w)).length / qt.length;
  const ca = new Set(bokOrd(k.forfattere.join(' ')));
  const forf = qa.length ? qa.filter((w) => ca.has(w)).length / qa.length : 1;
  if (tittel < 0.8 || dekket < 0.6 || forf < 0.5) return 0;
  return tittel * 2 + dekket + forf;
}

const NORSK_SPRÅK = new Set(['nob', 'nno', 'nor']);
const nbBilde = (it, høyde) => (it._links?.thumbnail_custom?.href || '').replace('{width},{height}', `0,${høyde}`);

// Treffene som er samme bok. poeng(k) gir { s, pp } (pp: tolkningen av navnet som passet) eller null.
function bokTreff(svar, poeng) {
  const treff = [];
  for (const it of svar._embedded?.items || []) {
    const md = it.metadata || {};
    const k = { tittel: (md.title || '').replace(/\s+/g, ' ').trim(), forfattere: (md.creators || []).map(snuNavn), år: md.originInfo?.issued || '' };
    const r = poeng(k);
    if (!r) continue;
    const språk = (md.languages || []).map((l) => l.code);
    treff.push({ it, md, k, s: r.s, pp: r.pp, norsk: !språk.length || språk.some((x) => NORSK_SPRÅK.has(x)), bilde: !!nbBilde(it, 1) });
  }
  return treff;
}

// Norsk utgave med omslag først, så best treff, så året i navnet, så den eldste
function bokSvar(treff) {
  const årAvstand = (t) => (t.pp.år && /^\d{4}/.test(t.k.år) ? Math.abs(+t.k.år.slice(0, 4) - +t.pp.år) : 50);
  treff.sort((a, b) => (b.norsk - a.norsk) || (b.bilde - a.bilde) || (b.s - a.s) || (årAvstand(a) - årAvstand(b)) || a.k.år.localeCompare(b.k.år));
  const { it, md, k, pp } = treff[0];
  const [tittel, under = ''] = k.tittel.split(/\s+:\s+/);
  // Forfatterne som står i navnet («Eirik Kristoffersen og Frode Kristoffersen»), ellers den første
  const iNavnet = new Set(bokOrd(pp.forfatter));
  const navngitte = k.forfattere.filter((n) => { const o = bokOrd(n); return o.length && o.every((w) => iNavnet.has(w)); }).slice(0, 3);
  const forfatter = navngitte.length > 1 ? `${navngitte.slice(0, -1).join(', ')} og ${navngitte[navngitte.length - 1]}`
    : navngitte[0] || k.forfattere[0] || pp.forfatter;
  return {
    source: 'nb', v: BOK_V, kind: 'bok', id: it.id,
    title: tittel.trim(), subtitle: /^(roman|spenningsroman|kriminalroman|krim|thriller|noveller|dikt|fortelling|fortellinger|barnebok)$/i.test(under.trim()) ? '' : under.trim(),
    author: forfatter, creators: k.forfattere, year: (k.år.match(/\d{4}/) || [''])[0], publisher: md.originInfo?.publisher || '',
    cover: nbBilde(it, 600) || '', thumb: nbBilde(it, 300) || '',
    link: `https://www.nb.no/items/${it.id}`,
    // Andre norske utgaver av samme bok, for omtale når denne mangler
    utgaver: treff.filter((t) => t.it.id !== it.id && t.norsk && somNavn(t.k.tittel.split(/\s+:\s+/)[0]) === somNavn(tittel)).slice(0, 3).map((t) => t.it.id),
  };
}

const nbSpørring = (s) => String(s).replace(/[^\p{L}\p{N}\s.'-]/gu, ' ').replace(/\s+/g, ' ').trim();

async function nbBok(p) {
  if (p.scene) return nbSceneBok(p);
  const deler = p.delNr ? [p.deler[p.deler.length - 1], p.tittel] : [p.tittel, p.deler[0]];
  const omvendt = p.forfatter ? { ...p, forfatter: p.tittel, tittel: p.forfatter, deler: [p.forfatter], delNr: '' } : null;
  const forsøk = [];
  for (const del of [...new Set(deler)].filter((t) => bokOrd(t).length)) forsøk.push([p, del, true]);
  forsøk.push([p, deler[0], false]); // bare tittelen: forfatteren kan være skrevet annerledes («JRR Tolkien»)
  if (omvendt) forsøk.push([omvendt, omvendt.tittel, true]); // «Tittel - Forfatter»
  for (const [pp, del, medForfatter] of forsøk) {
    const q = nbSpørring([del.replace(/\([^)]*\)/g, ' '), medForfatter ? pp.forfatter : ''].join(' '));
    if (!q) continue;
    const svar = await nb('', { q, filter: 'mediatype:bøker', size: 25 });
    const treff = bokTreff(svar, (k) => { const s = bokPoeng(k, pp, del); return s ? { s, pp } : null; });
    if (treff.length) return bokSvar(treff);
  }
  return null;
}

// Scenenavn: hele navnet søkes, og hvert treff prøves mot alle måter å dele navnet i forfatter
// og tittel på (forfatteren er de første ordene, oftest to: «Kjersti Kvam», «Jørn Lier Horst»,
// og flere når to har skrevet den: «Eirik Kristoffersen og Frode Kristoffersen»).
// Uten forfatter (bare tittelen i navnet) prøves bare om ingen deling med forfatter passer.
async function nbSceneBok(p) {
  const ord = p.scene;
  const delinger = [];
  for (let n = 0; n <= Math.min(7, ord.length - 1); n++) {
    const tittel = ord.slice(n).join(' ');
    delinger.push({ forfatter: ord.slice(0, n).join(' '), tittel, deler: [tittel], år: p.år, delNr: '' });
  }
  // Står forfatteren først blant opphavspersonene, er det boka selv og ikke for eksempel et
  // teaterprogram om den («1984 : av George Orwell» av Erika Hebbert, Orwell som nummer to)
  const først = (k, d) => (bokOrd(k.forfattere[0] || '').some((w) => bokOrd(d.forfatter).includes(w)) ? 0.5 : 0);
  // Søket hos Nasjonalbiblioteket finner bare bøker med alle ordene, så «Wideroee» finner ikke
  // «Widerøe». Uten treff søkes det med ø og æ for oe og ae, og så uten ordene som kan være skrevet
  // om (oe, ae, aa: «Aass» er et ekte navn, så aa gjøres ikke om til å).
  const søk = [ord.join(' '), ord.map((w) => w.replace(/oe/g, 'ø').replace(/Oe/g, 'Ø').replace(/ae/g, 'æ').replace(/Ae/g, 'Æ')).join(' ')];
  const sikre = ord.filter((w) => !/oe|ae|aa/i.test(w));
  if (sikre.length >= 2 && sikre.length < ord.length) søk.push(sikre.join(' '));
  for (const q of new Set(søk.map(nbSpørring))) {
    if (!q) continue;
    const svar = await nb('', { q, filter: 'mediatype:bøker', size: 40 });
    const finn = (kandidater, bareHovedtittel) => bokTreff(svar, (k) => {
      // Uten forfatter må hovedtittelen alene dekke navnet (ikke «… : av George Orwell»)
      const kk = bareHovedtittel ? { ...k, tittel: k.tittel.split(/\s+:\s+|:\s/)[0] } : k;
      let best = null;
      for (const d of kandidater) {
        const s = bokPoeng(kk, d, d.tittel);
        if (s && (!best || s + først(k, d) > best.s)) best = { s: s + først(k, d), pp: d };
      }
      return best;
    });
    let treff = finn(delinger.filter((d) => d.forfatter), false);
    if (!treff.length) treff = finn(delinger.filter((d) => !d.forfatter), true);
    if (treff.length) return bokSvar(treff);
  }
  return null;
}

// «Romanar» er nynorsk for «Romaner»: én av hver, stor forbokstav
function rensSjangre(liste) {
  const ut = [];
  const sett = new Set((liste || []).map((g) => String(g).toLowerCase()));
  for (const g of liste || []) {
    const l = String(g).toLowerCase();
    if (/ar$/.test(l) && sett.has(l.replace(/ar$/, 'er'))) continue;
    const pen = l.charAt(0).toUpperCase() + l.slice(1);
    if (!ut.includes(pen)) ut.push(pen);
  }
  return ut.slice(0, 4);
}

async function nbBokDetaljer(data) {
  let omtale = '';
  let sjangre = [];
  for (const id of [data.id, ...(data.utgaver || [])].slice(0, 3)) {
    const md = (await nb('/' + encodeURIComponent(id))).metadata || {};
    if (!sjangre.length) sjangre = rensSjangre(md.subject?.genres);
    if (md.summary) { omtale = String(md.summary).trim(); break; }
  }
  // Oppleseren står i lydbokas oppføring («lydopptak»), sammen med forfatter og oversetter
  let oppleser = '';
  let lydÅr = '';
  try {
    const p = { forfatter: data.author, tittel: data.title, deler: [data.title] };
    const svar = await nb('', { q: `${data.title} ${data.author}`, filter: 'mediatype:lydopptak', size: 10 });
    const kjente = new Set((data.creators || []).map(somNavn));
    for (const it of svar._embedded?.items || []) {
      const md = it.metadata || {};
      const k = { tittel: (md.title || '').replace(/\s+/g, ' ').trim(), forfattere: (md.creators || []).map(snuNavn) };
      if (!bokPoeng(k, p, data.title)) continue;
      const andre = k.forfattere.filter((n) => !kjente.has(somNavn(n)));
      if (andre.length) { oppleser = andre.slice(0, 2).join(' og '); lydÅr = (md.originInfo?.issued || '').slice(0, 4); break; }
    }
  } catch { /* uten oppleser */ }
  return { ...data, detaljer: true, summary: omtale, genres: sjangre, narrator: oppleser, audioYear: lydÅr };
}

async function finnLydbok(msg) {
  const p = bokFraNavn(String(msg.navn || '').slice(0, 300));
  const tolket = { author: p.forfatter, title: p.delNr ? p.deler[p.deler.length - 1] : p.tittel, year: p.år, pakke: p.pakke };
  if (p.pakke || !bokOrd(p.tittel).length) return { source: 'none', tolket };
  const nøkkel = 'lb:' + [somNavn(p.forfatter), somNavn(p.tittel), p.år].join('|');
  const lagret = (await api.storage.local.get(nøkkel))[nøkkel];
  // «Ikke funnet» huskes i tre dager (på torrentsiden ti minutter), og bare fra samme versjon av oppslaget
  const levetid = !lagret?.miss ? KEEP_DAYS * 864e5 : msg.torrentside ? 10 * 60e3 : MISS_DAYS * 864e5;
  const fersk = lagret && Date.now() - lagret.t < levetid && (lagret.miss ? lagret.v === BOK_V : lagret.data?.v === BOK_V);
  if (fersk && lagret.miss) return { source: 'none', tolket };
  let data = fersk ? lagret.data : null;
  if (!data) {
    try { data = await nbBok(p); } catch { return { source: 'none', tolket }; } // nettverk: prøv igjen neste gang
    await api.storage.local.set({ [nøkkel]: data ? { t: Date.now(), data } : { t: Date.now(), miss: true, v: BOK_V } });
    if (!data) return { source: 'none', tolket };
  }
  if (msg.detaljer && !data.detaljer) {
    try {
      data = await nbBokDetaljer(data);
      await api.storage.local.set({ [nøkkel]: { t: Date.now(), data } });
    } catch { /* vis det vi har */ }
  }
  return { ...data, tolket };
}

// ---------------------------------------------------------------------------
// Podkaster: omslag, utgiver og sjanger fra Apple Podcasts (iTunes-søket), og på
// torrentsiden også episoden: tittel, dato, lengde og beskrivelse. Ingen nøkkel.
// Bare podkastens navn sendes (og id-en Apple ga den, når episoden slås opp).
// ---------------------------------------------------------------------------
const ITUNES = 'https://itunes.apple.com';
// Søket trenger vertstillatelse: Apple sender Access-Control-Allow-Origin til nettsider, men ikke
// alltid til utvidelser (Firefox stoppet svaret). Uten tillatelsen ber torrentsiden om «Gi tilgang».
async function harItunes() {
  try { return await api.permissions.contains({ origins: [ITUNES + '/*'] }); } catch { return true; }
}
const POD_V = 2; // økes når oppslagene endres: gamle treff og «ikke funnet» hentes da på nytt
// Apple tillater omtrent 20 kall i minuttet: høyst 18 i løpet av ett minutt, med litt luft
// mellom hvert. Svarer Apple 403 eller 429, venter vi et minutt.
const itunesKø = kø(250);
const itunesKall = [];
let itunesPause = 0;
async function itunesTur() {
  for (;;) {
    const nå = Date.now();
    if (nå < itunesPause) throw new Error('iTunes venter');
    while (itunesKall.length && nå - itunesKall[0] >= 60e3) itunesKall.shift();
    if (itunesKall.length < 18) { itunesKall.push(nå); return; }
    await new Promise((r) => setTimeout(r, 60e3 - (nå - itunesKall[0]) + 20));
  }
}
function itunes(sti, params = {}) {
  return itunesKø(async () => {
    await itunesTur();
    const url = new URL(ITUNES + sti);
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
    const res = await fetch(url);
    if (res.status === 403 || res.status === 429) itunesPause = Date.now() + 60e3;
    if (!res.ok) throw new Error('iTunes ' + res.status);
    return res.json();
  });
}

// Kilder i releasenavnet, og merking (språk, format, «komplett»). «Podcast» er ofte en del av
// navnet («Tore og Haralds podcast»), så det ordet regnes ikke som merking.
const POD_KILDE = { podme: 'PodMe', podimo: 'Podimo', storytel: 'Storytel', spotify: 'Spotify' };
const POD_MERKE = /^(?:norwegian|norsk|nordic|swedish|danish|english|multi|web-?dl|webrip|aac|mp3|m4a|m4b|opus|ogg|flac|vbr|proper|repack|komplett|complete|samling)$/i;
const podOrd = (s) => nordisk(s).split(' ').filter((w) => w && w !== 'og' && w !== 'and'); // «Statsraad» = «Statsråd», «Loegnene» = «Løgnene», «&» = «og»
const podBort = (a) => (a.length > 1 && /^(?:podcast|podkast|podden|pod)$/.test(a[a.length - 1]) ? a.slice(0, -1) : a);
const erStart = (a, b) => a.length <= b.length && a.every((w, i) => w === b[i]);
const podDato = (d, m, å) => (+m >= 1 && +m <= 12 && +d >= 1 && +d <= 31 ? `${å}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` : '');

// Én del av navnet («Karibia.2026.12.11.E11.Bård.Har.Syklet.Laks.NORWEGiAN.PODME…»): navnet står
// først, så kommer kilde, merking, år eller dato, sesong og episode. Ordene rett etter datoen eller
// episoden er episodens (eller sesongens) tittel.
function podDel(del) {
  const t = del.split(/[.\s_]+/).filter(Boolean);
  const p = { navnOrd: [], tittelOrd: [], dato: '', til: '', år: '', sesong: '', sesongTil: '', ep: '', epTil: '', kilde: '', komplett: false };
  let forbiNavnet = false;
  let tittel = 0; // 1: ordene som kommer er tittelen, 2: tittelen er ferdig
  for (let i = 0; i < t.length; i++) {
    const w = t[i];
    let merke = i > 0;
    let start = false; // dato, sesong eller episode: tittelen kan komme etter
    let m;
    if (!merke) { /* første ord er alltid navnet */ }
    else if (POD_KILDE[w.toLowerCase()]) p.kilde ||= POD_KILDE[w.toLowerCase()];
    else if (POD_MERKE.test(w) || POD_MERKE.test(w.split('-')[0])) { if (/^(?:komplett|complete)$/i.test(w)) p.komplett = true; }
    else if (/^(?:19|20)\d{2}$/.test(w)) {
      p.år ||= w;
      start = true;
      const a = t[i + 1] || '';
      const b = t[i + 2] || '';
      if (/^\d{1,2}$/.test(a) && /^\d{1,2}$/.test(b) && podDato(b, a, w)) { // 2026.12.11
        p.dato ||= podDato(b, a, w);
        i += 2;
      } else if ((m = a.match(/^(\d{2})(\d{2})(?:-(\d{2})(\d{2}))?$/)) && podDato(m[1], m[2], w)) { // 2026.0712-0912 (dag og måned)
        if (!p.dato) {
          p.dato = podDato(m[1], m[2], w);
          const til = m[3] ? podDato(m[3], m[4], w) : '';
          if (til && til !== p.dato) p.til = til < p.dato ? podDato(m[3], m[4], +w + 1) : til;
        }
        i += 1;
      }
    } else if ((m = w.match(/^((?:19|20)\d{2})-(\d{2})-(\d{2})$/)) && podDato(m[3], m[2], m[1])) { // 2025-03-24
      p.dato ||= podDato(m[3], m[2], m[1]);
      p.år ||= m[1];
      start = true;
    } else if ((m = w.match(/^s(\d{1,3})(?:e(\d{1,4})(?:-e?(\d{1,4}))?)?(?:-s?(\d{1,3}))?$/i))) { // S05, s10e12, s07e10-12, S1-S2
      if (!p.sesong) Object.assign(p, { sesong: String(+m[1]), ep: m[2] ? String(+m[2]) : p.ep, epTil: m[3] ? String(+m[3]) : '', sesongTil: m[4] ? String(+m[4]) : '' });
      start = true;
    } else if ((m = w.match(/^e(?:p(?:isode)?)?(\d{1,4})$/i))) { // E11
      p.ep ||= String(+m[1]);
      start = true;
    } else if (/^\d{1,2}$/.test(w) && /^\d{1,2}$/.test(t[i + 1] || '') && /^\d{2}$/.test(t[i + 2] || '') && podDato(w, t[i + 1], '20' + t[i + 2])) { // 09.07.24
      p.dato ||= podDato(w, t[i + 1], '20' + t[i + 2]);
      i += 2;
      start = true;
    } else merke = false;
    if (!merke) {
      if (!forbiNavnet) p.navnOrd.push(w);
      else if (tittel === 1 && !/^[\d-]+$/.test(w)) p.tittelOrd.push(w);
      continue;
    }
    forbiNavnet = true;
    if (start && tittel === 0) tittel = 1;
    else if (!start && p.tittelOrd.length) tittel = 2;
  }
  return p;
}

// Navnet kan ha flere deler: «Svarttrost - Maurstads Mareritt S1-S2», «Forfulgt - Svarttrost».
function podFraNavn(navn) {
  const s = String(navn).replace(/\[[^\]]*\]|\([^)]*\)/g, ' ').replace(/\.(?:mp3|m4a|m4b|aac|opus|ogg|flac)\s*$/i, ' ')
    .replace(/(\p{L})-(?=(?:19|20)\d{2}(?!\d))/gu, '$1 ').trim(); // «Truecrimepodden-2018»
  const deler = s.split(/\s+[-–—]\s+/).map(podDel).filter((d) => d.navnOrd.length).slice(0, 3);
  const medDato = deler.find((d) => d.dato) || {};
  const medEp = deler.find((d) => d.sesong || d.ep) || {};
  return {
    deler, dato: medDato.dato || '', til: medDato.til || '', år: deler.map((d) => d.år).find(Boolean) || '',
    sesong: medEp.sesong || '', sesongTil: medEp.sesongTil || '', ep: medEp.ep || '', epTil: medEp.epTil || '',
    kilde: deler.map((d) => d.kilde).find(Boolean) || '', komplett: deler.some((d) => d.komplett),
  };
}

// Sjangrene hos Apple, PodMe og Podimo er på engelsk
const POD_SJANGER = {
  Comedy: 'Komedie', 'Comedy Interviews': 'Komedie', Improv: 'Komedie', 'Stand-Up': 'Stand-up', 'Stand-Up Comedy': 'Stand-up', 'Comedy Fiction': 'Komedie',
  News: 'Nyheter', 'Daily News': 'Nyheter', 'News Commentary': 'Nyhetskommentar', 'Business News': 'Næringsliv', 'Tech News': 'Teknologi',
  'Sports News': 'Sport', 'Entertainment News': 'Underholdning', Politics: 'Politikk', Government: 'Politikk', 'True Crime': 'True crime',
  'Society & Culture': 'Samfunn og kultur', Documentary: 'Dokumentar', 'Personal Journals': 'Dagbøker', Relationships: 'Relasjoner',
  Philosophy: 'Filosofi', 'Places & Travel': 'Reise', History: 'Historie', Sports: 'Sport', Football: 'Fotball', Soccer: 'Fotball',
  Running: 'Løping', Wilderness: 'Friluftsliv', Education: 'Utdanning', 'Self-Improvement': 'Selvutvikling', 'Language Learning': 'Språk',
  'How To': 'Gjør det selv', Courses: 'Kurs', 'TV & Film': 'TV og film', 'After Shows': 'TV og film', 'Film Reviews': 'Filmanmeldelser',
  'TV Reviews': 'TV-anmeldelser', 'Film History': 'Filmhistorie', 'Film Interviews': 'Intervjuer', Music: 'Musikk', 'Music Commentary': 'Musikk',
  'Music History': 'Musikkhistorie', 'Music Interviews': 'Musikk', Arts: 'Kunst og kultur', Books: 'Bøker', Food: 'Mat', Design: 'Design',
  'Fashion & Beauty': 'Mote og skjønnhet', 'Performing Arts': 'Scenekunst', 'Visual Arts': 'Kunst', Business: 'Næringsliv', Careers: 'Karriere',
  Entrepreneurship: 'Gründere', Investing: 'Investering', Management: 'Ledelse', Marketing: 'Markedsføring', 'Health & Fitness': 'Helse',
  'Mental Health': 'Psykisk helse', Fitness: 'Trening', Nutrition: 'Kosthold', Medicine: 'Medisin', Sexuality: 'Sex og samliv',
  'Kids & Family': 'Barn og familie', Parenting: 'Foreldre', 'Stories for Kids': 'Barnefortellinger', 'Pets & Animals': 'Dyr',
  Leisure: 'Fritid', Hobbies: 'Hobby', Games: 'Spill', 'Video Games': 'Dataspill', Automotive: 'Bil', 'Home & Garden': 'Hus og hage',
  Science: 'Vitenskap', 'Natural Sciences': 'Naturvitenskap', 'Social Sciences': 'Samfunnsvitenskap', Nature: 'Natur', Technology: 'Teknologi',
  'Religion & Spirituality': 'Religion', Christianity: 'Kristendom', Spirituality: 'Spiritualitet', Fiction: 'Fiksjon', Drama: 'Drama',
  'Science Fiction': 'Science fiction', Interviews: 'Intervjuer', Entertainment: 'Underholdning', Relations: 'Relasjoner',
  Conversation: 'Samtale', Society: 'Samfunn', Health: 'Helse', Sport: 'Sport', Crime: 'Krim', Culture: 'Kultur', Kids: 'Barn',
  Personal: 'Personlig', Lifestyle: 'Livsstil', Economy: 'Økonomi', Knowledge: 'Kunnskap', Audiobooks: 'Lydbøker', Satire: 'Satire',
  // Podimo (sjangeren står på episodene)
  'News & politics': 'Nyheter og politikk', 'True crime & mysteries': 'True crime', 'Personal stories & conversations': 'Personlige historier og samtaler',
  'Health & personal development': 'Helse og personlig utvikling', 'History & religion': 'Historie og religion', 'Culture & leisure': 'Kultur og fritid',
  'Love & Romance': 'Kjærlighet og romantikk', 'Technology & science': 'Teknologi og vitenskap', Family: 'Barn og familie', Sleep: 'Søvn',
};

// 3 = samme navn. 2 = navnet i releasen er starten på podkastens («Friminutt» = «Friminutt med
// Herman og Mikkel»), eller podkastens navn og utgiver («Tett på med Tidens Krav» = «Tett på med TK»
// fra Tidens Krav). 1 = podkastens navn er starten på releasen, og resten er tittelen på episoden
// eller sesongen («Alt fortalt» + «Kvinnene og Marius»).
function podPoeng(r, navnOrd) {
  const navn = podBort(podOrd(navnOrd.join(' ')));
  const samling = podBort(podOrd(r.collectionName));
  if (!navn.length || !samling.length) return 0;
  if (navn.join(' ') === samling.join(' ')) return 3;
  if (erStart(navn, samling)) return 2;
  const kjent = new Set([...samling, ...podOrd(r.artistName)]);
  if (navn.length >= 3 && navn[0] === samling[0] && navn[1] === samling[1] && navn.every((w) => kjent.has(w))) return 2;
  if (erStart(samling, navn) && samling.join('').length >= 5) return 1;
  return 0;
}

function podData(r, s) {
  const bilde = (str) => String(r.artworkUrl600 || r.artworkUrl100 || '').replace(/\/\d+x\d+bb\.(\w+)$/, `/${str}x${str}bb.$1`);
  const sjangre = [];
  for (const g of r.genres || []) {
    const ny = POD_SJANGER[g] || g;
    if (!/^podcasts?$/i.test(g) && !sjangre.includes(ny)) sjangre.push(ny);
  }
  return {
    source: 'itunes', v: POD_V, id: r.collectionId, name: r.collectionName || '', artist: r.artistName || '', genres: sjangre.slice(0, 3),
    cover: bilde(600), thumb: bilde(300), link: String(r.collectionViewUrl || '').replace(/\?uo=\d+$/, ''), tracks: r.trackCount || 0, s,
  };
}

// Ett søk per del av navnet, husket for seg (mange releaser av samme podkast). Svarte Apple uten
// ett eneste treff, søkes det igjen etter seks timer i stedet for tre dager (podkasten kan være ny
// der). På torrentsiden (nytt) søkes det på nytt når podkasten ikke ble funnet for over ti minutter siden.
async function podSøk(navnOrd, nytt = false) {
  const nøkkel = 'pc:' + podOrd(navnOrd.join(' ')).join(' ');
  const lagret = (await api.storage.local.get(nøkkel))[nøkkel];
  const levetid = !lagret?.miss ? KEEP_DAYS * 864e5 : nytt ? 10 * 60e3 : lagret.tom ? 6 * 36e5 : MISS_DAYS * 864e5;
  if (lagret && Date.now() - lagret.t < levetid && (lagret.miss ? lagret.v === POD_V : lagret.data?.v === POD_V)) return lagret.miss ? null : lagret.data;
  const svar = await itunes('/search', { term: navnOrd.join(' '), media: 'podcast', country: 'NO', limit: 10 });
  let best = null;
  for (const r of svar.results || []) {
    const s = podPoeng(r, navnOrd);
    if (s > (best?.s || 0)) best = { r, s };
  }
  const data = best ? podData(best.r, best.s) : null;
  const tom = !(svar.results || []).length;
  await api.storage.local.set({ [nøkkel]: data ? { t: Date.now(), data } : { t: Date.now(), miss: true, v: POD_V, ...(tom && { tom: true }) } });
  return data;
}

const podTekst = (s) => String(s || '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>\s*<p[^>]*>/gi, '\n\n').replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'")
  .replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
// Episodebeskrivelsen uten reklame for verten og lenker alene på en linje, og høyst tre avsnitt
// og rundt 700 tegn (kuttet etter en hel setning)
function podKort(s) {
  const linjer = podTekst(s).split('\n').filter((l) => !/acast\.com\/privacy|hosted on acast|podtrac|personvernerklæring|privacy policy/i.test(l) && !/^\s*(?:https?:\/\/|www\.)\S+\s*$/i.test(l));
  const tekst = linjer.join('\n').replace(/\n{3,}/g, '\n\n').trim().split(/\n{2,}/).slice(0, 3).join('\n\n');
  if (tekst.length <= 700) return tekst;
  const kutt = tekst.slice(0, 700);
  const slutt = Math.max(kutt.lastIndexOf('. '), kutt.lastIndexOf('! '), kutt.lastIndexOf('? '), kutt.lastIndexOf('.\n'));
  return slutt > 300 ? kutt.slice(0, slutt + 1) : kutt.replace(/\s+\S*$/, '') + ' …';
}

// Episoden blant de siste: samme dato som i releasen (Apple oppgir tiden i UTC, så en dag før
// eller etter godtas) og flest felles ord i tittelen. Med dato kreves samme dag eller nesten
// samme tittel, uten dato samme tittel.
function velgEpisode(episoder, dato, tOrd, nr) {
  if (!dato && !tOrd.length) return nrEpisode(episoder, nr);
  let best = null;
  for (const e of episoder) {
    const d = String(e.date || '').slice(0, 10);
    const dager = dato && /^\d{4}-\d{2}-\d{2}$/.test(d) ? Math.abs(Date.parse(d) - Date.parse(dato)) / 864e5 : null;
    const rOrd = new Set(podOrd(e.title));
    const felles = tOrd.length ? tOrd.filter((w) => rOrd.has(w)).length / tOrd.length : 0;
    if (dato ? (dager === null || dager > 1) && felles < 0.8 : felles < 0.6) continue;
    const s = felles * 2 + (dager !== null && dager <= 1 ? 2 - dager : 0);
    if (s > (best?.s || 0)) best = { e, s };
  }
  return best ? { ...best.e, description: podKort(best.e.description) } : null;
}

// Bare episodenummer i releasen («s10e09»): episoden med samme nummer i tittelen («109. …» eller
// «9. …»), publisert fra ti dager før til to dager etter at torrenten ble lastet opp. Ellers ingen.
function nrEpisode(episoder, nr) {
  const opp = Date.parse(nr?.lagtTil || '');
  if (!nr?.ep || !Number.isFinite(opp)) return null;
  let best = null;
  for (const e of episoder) {
    const m = String(e.title || '').match(/^\s*(?:#|episode\s*|ep\.?\s*)?(\d{1,4})\s*[.:)\-–]/i);
    const n = m ? +m[1] : NaN;
    if (n !== +nr.ep && !(n >= 100 && n % 100 === +nr.ep)) continue;
    const dager = (opp - Date.parse(String(e.date || '').slice(0, 10))) / 864e5;
    if (!(dager >= -2 && dager <= 10)) continue;
    if (!best || Math.abs(dager) < best.d) best = { e, d: Math.abs(dager) };
  }
  return best ? { ...best.e, description: podKort(best.e.description) } : null;
}

// Husket episode (eller at den ikke fantes) for nøkkelen, ellers hent(): episodene som
// [{ title, date, minutes, description, link }]
async function podEpisode(nøkkel, dato, tittel, hent, nr) {
  const tOrd = podOrd(tittel);
  const medNr = !dato && !tOrd.length && nr?.ep && nr.lagtTil;
  if (!dato && !tOrd.length && !medNr) return null;
  nøkkel += `|${dato}|${tOrd.join(' ')}${medNr ? `|e${nr.ep}@${nr.lagtTil}` : ''}`;
  const lagret = (await api.storage.local.get(nøkkel))[nøkkel];
  if (lagret && Date.now() - lagret.t < (lagret.miss ? MISS_DAYS : KEEP_DAYS) * 864e5) return lagret.miss ? null : lagret.data;
  const ep = velgEpisode(await hent(), dato, tOrd, nr);
  await api.storage.local.set({ [nøkkel]: ep ? { t: Date.now(), data: ep } : { t: Date.now(), miss: true } });
  return ep;
}

function itunesEpisode(data, dato, tittel, nr) {
  return podEpisode('pe:' + data.id, dato, tittel, async () => {
    const nylig = dato && Date.now() - Date.parse(dato) < 60 * 864e5;
    const svar = await itunes('/lookup', { id: data.id, media: 'podcast', entity: 'podcastEpisode', country: 'NO', limit: nylig ? 60 : 200 });
    return (svar.results || []).filter((r) => r.wrapperType === 'podcastEpisode' || r.kind === 'podcast-episode').map((r) => ({
      title: r.trackName || '', date: r.releaseDate || '', minutes: Math.round((r.trackTimeMillis || 0) / 60000),
      description: r.description || r.shortDescription || '', link: String(r.trackViewUrl || '').replace(/[?&]uo=\d+$/, ''),
    }));
  }, nr);
}

// Podkastens beskrivelse fra siden hos Apple Podcasts: schema.org-dataene står øverst i siden, så
// bare begynnelsen leses (siden er over et halvt megabyte).
const APPLE_PODCASTS = 'https://podcasts.apple.com';
const appleSideKø = kø(500);
async function harApplePodcasts() {
  try { return await api.permissions.contains({ origins: [APPLE_PODCASTS + '/*'] }); } catch { return true; }
}
async function itunesBeskrivelse(data) {
  if (!String(data.link || '').startsWith(APPLE_PODCASTS + '/')) return '';
  const nøkkel = 'pd:' + data.id;
  const lagret = (await api.storage.local.get(nøkkel))[nøkkel];
  if (lagret && Date.now() - lagret.t < (lagret.miss ? MISS_DAYS : KEEP_DAYS) * 864e5) return lagret.miss ? '' : lagret.data;
  const res = await appleSideKø(() => fetch(data.link));
  if (!res.ok || !res.body) throw new Error('Apple ' + res.status);
  const leser = res.body.getReader();
  const dekoder = new TextDecoder();
  let tekst = '';
  let beskrivelse = '';
  try {
    for (let ferdig = false; !ferdig && tekst.length < 400000;) {
      const { done, value } = await leser.read();
      if (done) break;
      tekst += dekoder.decode(value, { stream: true });
      for (const m of tekst.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)) {
        try {
          const d = JSON.parse(m[1]);
          if (/Series$/.test(d?.['@type'] || '') && d.description) { beskrivelse = podKort(d.description); ferdig = true; }
        } catch { /* annen JSON-LD */ }
      }
      if (/<\/head>/i.test(tekst)) break; // dataene står i head
    }
  } finally {
    leser.cancel().catch(() => {});
  }
  await api.storage.local.set({ [nøkkel]: beskrivelse ? { t: Date.now(), data: beskrivelse } : { t: Date.now(), miss: true } });
  return beskrivelse;
}

// ---------- PodMe ----------
// Mange podkaster finnes bare hos PodMe. Podkasten slås opp på adressen laget av navnet i releasen
// («Storefri.Med.Mikkel.Og.Herman» = storefri-med-mikkel-og-herman), uten søk. Episodene står ikke
// i det åpne API-et, men podkastens side hos PodMe viser de åtte siste (schema.org-data i siden).
const PODME_API = 'https://api.podme.com/web/api/v2';
const PODME = 'https://podme.com';
const podmeKø = kø(300);
async function harPodme() {
  try { return await api.permissions.contains({ origins: ['https://api.podme.com/*', PODME + '/*'] }); } catch { return true; }
}
const podmeSlug = (s) => String(s).toLowerCase().replace(/æ/g, 'ae').replace(/ø/g, 'o').replace(/å/g, 'a')
  .normalize('NFD').replace(/\p{M}/gu, '').replace(/['‘’`´]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

function podmeData(d, s) {
  const sjangre = [];
  for (const c of d.categories || []) {
    const ny = POD_SJANGER[c.name] || c.name;
    if (c.name && !/premium/i.test(c.name) && !sjangre.includes(ny)) sjangre.push(ny);
  }
  return {
    source: 'podme', v: POD_V, id: d.id, slug: d.slug, name: d.title || '', artist: /^podme$/i.test(d.authorFullName || '') ? '' : d.authorFullName || '',
    genres: sjangre.slice(0, 3), cover: d.mediumImageUrl || d.imageUrl || '', thumb: d.smallImageUrl || d.imageUrl || '',
    link: `${PODME}/no/podkast/${encodeURIComponent(d.slug)}/`, description: podKort(d.description), tracks: 0, s,
  };
}

// PodMe sin oversikt over podkastene (sitemap), så navnet i releasen finner adressen også når den
// skiller seg litt fra navnet: «Tore.og.Haralds.podcast» = tore-og-haralds-podkast, «rss-» foran
// og «-2» bak. Hentes på nytt hver dag.
async function podmeKatalog() {
  const lagret = (await api.storage.local.get('pmk')).pmk;
  if (lagret && Date.now() - lagret.t < 864e5 && Array.isArray(lagret.data)) return lagret.data;
  const hent = async (url) => {
    const res = await podmeKø(() => fetch(url));
    if (!res.ok) throw new Error('PodMe ' + res.status);
    return res.text();
  };
  const kart = [...(await hent(`${PODME}/no/sitemap.xml`)).matchAll(/<loc>(https:\/\/podme\.com\/no\/sitemap-podcasts-\d+\.xml)<\/loc>/g)].map((m) => m[1]).slice(0, 5);
  const slugger = [];
  for (const url of kart) {
    for (const m of (await hent(url)).matchAll(/<loc>https:\/\/podme\.com\/no\/podkast\/([a-z0-9-]+)\/?<\/loc>/g)) slugger.push(m[1]);
  }
  await api.storage.local.set({ pmk: { t: Date.now(), data: slugger } });
  return slugger;
}
const podmeNøkkel = (slug) => podBort(podOrd(slug.replace(/^rss-/, '').replace(/-\d+$/, '').replace(/-/g, ' '))).join(' ');

async function podmeSøk(navnOrd, nytt = false) {
  const slug = podmeSlug(navnOrd.join(' '));
  if (!slug) return null;
  const nøkkel = 'pm:' + slug;
  const lagret = (await api.storage.local.get(nøkkel))[nøkkel];
  const levetid = !lagret?.miss ? KEEP_DAYS * 864e5 : nytt ? 10 * 60e3 : MISS_DAYS * 864e5;
  if (lagret && Date.now() - lagret.t < levetid && (lagret.miss ? lagret.v === POD_V : lagret.data?.v === POD_V)) return lagret.miss ? null : lagret.data;
  let data = null;
  const kandidater = [slug, slug.replace(/aa/g, 'a')]; // «Paa» = «på»
  try {
    const mål = podBort(podOrd(navnOrd.join(' '))).join(' ');
    kandidater.unshift(...(await podmeKatalog()).filter((s) => podmeNøkkel(s) === mål).sort((a, b) => a.length - b.length));
  } catch { /* oversikten er bare til hjelp */ }
  for (const s of new Set(kandidater)) {
    const res = await podmeKø(() => fetch(`${PODME_API}/podcast/slug/${encodeURIComponent(s)}`, { headers: { Accept: 'application/json' } }));
    if (res.status === 404) continue;
    if (!res.ok) throw new Error('PodMe ' + res.status);
    const d = await res.json();
    // Navnet må stemme (adressen kan høre til en annen podkast med nesten samme navn)
    const poeng = d?.title ? podPoeng({ collectionName: d.title, artistName: d.authorFullName }, navnOrd) : 0;
    if (poeng >= 2) { data = podmeData(d, poeng); break; }
  }
  await api.storage.local.set({ [nøkkel]: data ? { t: Date.now(), data } : { t: Date.now(), miss: true, v: POD_V } });
  return data;
}

const isoMinutter = (v) => {
  const m = String(v || '').match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  return m ? Math.round((+m[1] || 0) * 60 + (+m[2] || 0) + (+m[3] || 0) / 60) : 0;
};
function podmeEpisode(data, dato, tittel, nr) {
  return podEpisode('pq:' + data.slug, dato, tittel, async () => {
    const res = await podmeKø(() => fetch(data.link));
    if (!res.ok) throw new Error('PodMe ' + res.status);
    const html = await res.text();
    let serie = null;
    for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
      try { const d = JSON.parse(m[1]); if (d?.['@type'] === 'PodcastSeries') serie = d; } catch { /* annen JSON-LD */ }
    }
    return (serie?.hasPart || []).map((e) => ({
      title: String(e.name || '').trim(), date: e.datePublished || '', minutes: isoMinutter(e.duration),
      description: e.description || '', link: /^https:\/\/podme\.com\//.test(e.url || '') ? e.url : '',
    }));
  }, nr);
}

// ---------- Podimo ----------
// Podimo har mange podkaster som bare finnes der («Duellen» med Fredrik Solvang), og et likt navn
// hos Apple er ofte en helt annen podkast. Adressen kan ikke lages av navnet (duellen_solvang), så
// den finnes i Podimos oversikt over norske podkaster (sitemap). Podkastens side har schema.org-data
// tidlig i siden: navn, programleder, omslag, beskrivelse og de 15 siste episodene med tittel, dato,
// lengde og sjanger. Bare begynnelsen av siden leses (den er rundt et halvt megabyte).
const PODIMO = 'https://podimo.com';
const podimoKø = kø(300);
async function harPodimo() {
  try { return await api.permissions.contains({ origins: [PODIMO + '/*'] }); } catch { return true; }
}

// Oversikten (rundt 7000 podkaster) hentes på nytt hver dag, og bare én gang om flere sider ber om
// den samtidig. Nøkkelen til hver adresse (som podOrd lager den) regnes ut én gang.
let podimoOversikt = null; // { t, nøkler: [[slug, nøkkel]] }
let podimoHenter = null;
async function podimoKatalog() {
  if (podimoOversikt && Date.now() - podimoOversikt.t < 864e5) return podimoOversikt.nøkler;
  podimoHenter ||= (async () => {
    let lagret = (await api.storage.local.get('pik')).pik;
    if (!(lagret && Date.now() - lagret.t < 864e5 && Array.isArray(lagret.data))) {
      const hent = async (url) => {
        const res = await podimoKø(() => fetch(url));
        if (!res.ok) throw new Error('Podimo ' + res.status);
        return res.text();
      };
      const kart = [...(await hent(`${PODIMO}/sitemap_index.xml`)).matchAll(/<loc>(https:\/\/podimo\.com\/sitemaps\/nb-NO-podcast-\d+\.xml)<\/loc>/g)].map((m) => m[1]).slice(0, 5);
      const slugger = [];
      for (const url of kart) {
        for (const m of (await hent(url)).matchAll(/<loc>https:\/\/podimo\.com\/no\/shows\/([^<\/?#\s]+)<\/loc>/g)) slugger.push(m[1]);
      }
      if (!slugger.length) throw new Error('Podimo: tom oversikt');
      lagret = { t: Date.now(), data: slugger };
      await api.storage.local.set({ pik: lagret });
    }
    podimoOversikt = { t: lagret.t, nøkler: lagret.data.map((s) => [s, podBort(podOrd(s)).join(' ')]) };
    return podimoOversikt.nøkler;
  })().finally(() => { podimoHenter = null; });
  return podimoHenter;
}

// Podkastens side: schema.org-dataene (podkasten og de siste episodene). Siden huskes i ti minutter,
// så episoden på torrentsiden ikke trenger å hente den en gang til.
const podimoSider = new Map();
async function podimoSide(slug) {
  const husket = podimoSider.get(slug);
  if (husket && Date.now() - husket.t < 10 * 60e3) return husket.side;
  const res = await podimoKø(() => fetch(`${PODIMO}/no/shows/${encodeURIComponent(slug)}`));
  if (res.status === 404) return null;
  if (!res.ok || !res.body) throw new Error('Podimo ' + res.status);
  const leser = res.body.getReader();
  const dekoder = new TextDecoder();
  let tekst = '';
  let data = null;
  try {
    while (!data && tekst.length < 400000) {
      const { done, value } = await leser.read();
      if (done) break;
      tekst += dekoder.decode(value, { stream: true });
      const m = tekst.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
      if (m) { try { data = [JSON.parse(m[1])].flat(); } catch { data = []; } }
    }
  } finally {
    leser.cancel().catch(() => {});
  }
  const serie = data?.find((d) => d?.['@type'] === 'PodcastSeries');
  const side = serie?.name ? { serie, episoder: data.filter((d) => d?.['@type'] === 'PodcastEpisode') } : null;
  podimoSider.set(slug, { t: Date.now(), side });
  if (podimoSider.size > 20) podimoSider.delete(podimoSider.keys().next().value);
  return side;
}

function podimoData(slug, side, s) {
  const { serie, episoder } = side;
  const sjangre = [];
  for (const g of episoder.flatMap((e) => [e.genre || []].flat())) {
    const ny = POD_SJANGER[g] || g;
    if (g && !sjangre.includes(ny)) sjangre.push(ny);
  }
  const vert = String(serie.author?.name || '').trim();
  return {
    source: 'podimo', v: POD_V, id: slug, slug, name: String(serie.name).trim(), artist: /^podimo$/i.test(vert) ? '' : vert,
    genres: sjangre.slice(0, 3), cover: serie.image || '', thumb: serie.image || '',
    link: `${PODIMO}/no/shows/${encodeURIComponent(slug)}`, description: podKort(serie.description), tracks: episoder.length, s,
  };
}

// Navnet i releasen mot oversikten: samme navn, navnet er starten på adressen («Duellen» =
// duellen_solvang), eller alle ordene i adressen står i navnet. Høyst fire sider hentes, og navnet
// på siden må stemme (podPoeng 2 eller 3).
async function podimoSøk(navnOrd, nytt = false) {
  const mål = podBort(podOrd(navnOrd.join(' '))).join(' ');
  if (!mål) return null;
  const nøkkel = 'pi:' + mål;
  const lagret = (await api.storage.local.get(nøkkel))[nøkkel];
  const levetid = !lagret?.miss ? KEEP_DAYS * 864e5 : nytt ? 10 * 60e3 : MISS_DAYS * 864e5;
  if (lagret && Date.now() - lagret.t < levetid && (lagret.miss ? lagret.v === POD_V : lagret.data?.v === POD_V)) return lagret.miss ? null : lagret.data;
  const målOrd = mål.split(' ');
  const kandidater = [];
  for (const [slug, k] of await podimoKatalog()) {
    if (!k) continue;
    const kOrd = k.split(' ');
    const r = k === mål ? 0 : k.startsWith(mål + ' ') ? 1 : kOrd.length >= 2 && kOrd[0] === målOrd[0] && kOrd.every((w) => målOrd.includes(w)) ? 2 : -1;
    if (r >= 0) kandidater.push({ slug, r, n: k.length });
  }
  kandidater.sort((a, b) => a.r - b.r || a.n - b.n);
  let data = null;
  for (const { slug } of kandidater.slice(0, 4)) {
    const side = await podimoSide(slug);
    if (!side) continue;
    const poeng = podPoeng({ collectionName: side.serie.name, artistName: side.serie.author?.name }, navnOrd);
    if (poeng >= 2 && poeng > (data?.s || 0)) data = podimoData(slug, side, poeng);
    if (data?.s === 3) break;
  }
  await api.storage.local.set({ [nøkkel]: data ? { t: Date.now(), data } : { t: Date.now(), miss: true, v: POD_V } });
  return data;
}

function podimoEpisode(data, dato, tittel, nr) {
  return podEpisode('pj:' + data.slug, dato, tittel, async () => ((await podimoSide(data.slug))?.episoder || []).map((e) => ({
    title: String(e.name || '').trim(), date: e.datePublished || '', minutes: isoMinutter(e.duration),
    description: e.description || '', link: /^https:\/\/podimo\.com\//.test(e.url || '') ? e.url : '',
  })), nr);
}

async function finnPodcast(msg) {
  const p = podFraNavn(String(msg.navn || '').slice(0, 300));
  const tolket = { navn: '', undertittel: '', dato: p.dato, til: p.til, år: p.år, sesong: p.sesong, sesongTil: p.sesongTil, ep: p.ep, epTil: p.epTil, kilde: p.kilde, komplett: p.komplett };
  if (!p.deler.length) return { source: 'none', tolket };
  // Hver del søkes for seg. Gir flere deler treff («Forfulgt - Svarttrost»), vinner det beste
  // navnet, og så podkasten med flest episoder.
  let treff = null;
  let feil = false; // en tjeneste svarte ikke (nettverk, eller for mange søk): ingenting huskes, prøv igjen senere
  // Releaser fra Podimo: Podimo først. Podkastene der finnes sjelden hos Apple, og et likt navn hos
  // Apple er ofte en annen podkast («Duellen» fra TV2 Nord). Uten kilde i navnet prøves Podimo sist.
  let tilgangPodimo = true;
  const søkPodimo = async () => {
    tilgangPodimo = await harPodimo();
    for (const [k, d] of tilgangPodimo ? p.deler.entries() : []) {
      if (/^\d+$/.test(d.navnOrd[0])) continue;
      let data = null;
      try { data = await podimoSøk(d.navnOrd, !!msg.detaljer); } catch { feil = true; continue; }
      if (data && (!treff || data.s > treff.data.s)) treff = { data, k };
    }
  };
  if (p.kilde === 'Podimo') await søkPodimo();
  // Uten tilgang til Podimo bes det om den (på torrentsiden), i stedet for å gjette hos Apple
  const tilgang = p.kilde === 'Podimo' && !tilgangPodimo ? false : await harItunes();
  for (const [k, d] of tilgang && !treff ? p.deler.entries() : []) {
    if (/^\d+$/.test(d.navnOrd[0])) continue; // «183 episoder»
    let data = null;
    try { data = await podSøk(d.navnOrd, !!msg.detaljer); } catch { feil = true; continue; }
    if (data && (!treff || data.s > treff.data.s || (data.s === treff.data.s && data.tracks > treff.data.tracks))) treff = { data, k };
  }
  // Ikke hos Apple: PodMe (med mindre releasen er fra en annen tjeneste, som Podimo)
  let tilgangPodme = true;
  if (!treff && (!p.kilde || p.kilde === 'PodMe')) {
    tilgangPodme = await harPodme();
    for (const [k, d] of tilgangPodme ? p.deler.entries() : []) {
      if (/^\d+$/.test(d.navnOrd[0])) continue;
      let data = null;
      try { data = await podmeSøk(d.navnOrd, !!msg.detaljer); } catch { feil = true; continue; }
      if (data && (!treff || data.s > treff.data.s)) treff = { data, k };
    }
  }
  if (!treff && !p.kilde) await søkPodimo();
  const k = treff ? treff.k : 0;
  const hoved = p.deler[k];
  const under = [];
  if (treff?.data.s === 1) {
    // Resten av navnet etter podkastens («Alt fortalt» + «Kvinnene og Marius»)
    const mål = podBort(podOrd(treff.data.name)).join(' ');
    for (let n = 1; n < hoved.navnOrd.length; n++) {
      if (podBort(podOrd(hoved.navnOrd.slice(0, n).join(' '))).join(' ') === mål) { under.push(hoved.navnOrd.slice(n).join(' ')); break; }
    }
  }
  // De andre delene, men ikke utgiveren («Svart Sirkel - Bergens Tidende podcast»)
  const utgiver = new Set(treff ? podOrd(treff.data.artist) : []);
  for (const [i, d] of p.deler.entries()) {
    const o = podBort(podOrd(d.navnOrd.join(' ')));
    if (i !== k && o.length && !o.every((w) => utgiver.has(w))) under.push(d.navnOrd.join(' '));
  }
  for (const d of p.deler) if (d.tittelOrd.length) under.push(d.tittelOrd.join(' '));
  tolket.navn = hoved.navnOrd.join(' ');
  tolket.undertittel = under.join(' – ');
  if (!treff) return { source: 'none', tolket, ...(feil && { feil: true }), ...((!tilgang || !tilgangPodme || !tilgangPodimo) && { manglerTilgang: true }) };
  // Episoden bare når releasen er én episode (dato eller episodenummer), ikke en hel sesong eller
  // flere dager samlet
  let episode = null;
  const tittel = p.deler.map((d) => d.tittelOrd.join(' ')).find(Boolean) || '';
  const lagtTil = String(msg.lagtTil || '').match(/^\d{4}-\d{2}-\d{2}/)?.[0] || ''; // når torrenten ble lastet opp
  if (msg.detaljer && !p.til && (p.dato || (p.ep && (tittel || lagtTil)))) {
    try {
      episode = await ({ podme: podmeEpisode, podimo: podimoEpisode }[treff.data.source] || itunesEpisode)(treff.data, p.dato, tittel, { ep: p.ep, lagtTil });
    } catch { episode = null; }
  }
  // Releaser fra PodMe: lenke til podkasten der også (og beskrivelsen derfra), når Apple har den
  // samme podkasten
  let podmeLink = '';
  let description = treff.data.description || '';
  if (msg.detaljer && treff.data.source === 'itunes' && p.kilde === 'PodMe' && (await harPodme())) {
    for (const ord of [String(treff.data.name).split(/\s+/), hoved.navnOrd]) {
      let pm = null;
      try { pm = await podmeSøk(ord); } catch { break; }
      if (pm) { podmeLink = pm.link; description ||= pm.description; break; }
    }
  }
  // Podkastens beskrivelse fra Apple når releasen ikke er én episode med egen beskrivelse
  if (msg.detaljer && treff.data.source === 'itunes' && !description && !episode?.description && (await harApplePodcasts())) {
    try { description = await itunesBeskrivelse(treff.data); } catch { description = ''; }
  }
  return { ...treff.data, tolket, episode, ...(podmeLink && { podmeLink }), ...(description && { description }), detaljer: !!msg.detaljer };
}

// ---------------------------------------------------------------------------
// Spill: cover, omtale, stikkord, utvikler og utgivelsesdato fra Steam-butikken.
// Ingen nøkkel. Bare tittelen fra releasenavnet (eller Steam-id-en fra en
// Steam-lenke i beskrivelsen) sendes.
// ---------------------------------------------------------------------------
const STEAM_BUTIKK = 'https://store.steampowered.com';
const STEAM_API = 'https://api.steampowered.com';
const STEAM_BILDER = 'https://shared.akamai.steamstatic.com/store_item_assets/';
const SPILL_V = 1;
const steamKø = kø(300);

// Ord som bare forteller om utgaven, plattformen eller hvem som pakket den
// («Monkey» og «DLC» bare som del av slike uttrykk, så «Monkey Island» og «DLC Quest» står)
const SPILL_STØY = new RegExp('\\b(?:' + [
  'repack', 'repacks', 'fitgirl', 'fitgirlrepack', 'dodi', 'elamigos', 'kaos', 'xatab', '(?:hv\\s+)?monkey\\s+repack', 'hv\\s+repack', 'hypervisor\\s+bypass',
  'multi\\d*', 'pal', 'ntsc', 'nordic', 'norsk', 'norwegian', 'eng', 'english', 'pc', 'pc-rom', 'windows', 'win64', 'x64', 'linux', 'macos',
  'gog', 'iso', 'rom', 'nsw', 'ps[1-5]', 'psx2?', 'psp', 'wii', 'wiiu', 'wiirom', 'x360', 'xbox360', 'cusa\\d+', 'backport',
  '\\d+\\s+dlcs?', 'all\\s+dlcs?', 'incl\\.?\\s+(?:all\\s+)?dlcs?', 'incl', 'proper', 'readnfo', 'cracked', 'crack', 'unlocked', 'emulators?',
].join('|') + ')\\b', 'gi');
const SPILL_PLATTFORM = [
  [/\bps5\b/i, 'PS5'], [/\bps4\b|\bcusa\d+/i, 'PS4'], [/\bps3\b/i, 'PS3'], [/\bps2\b|\bpsx2\b/i, 'PS2'], [/\bpsx\b|\bps1\b/i, 'PS1'],
  [/\bpsp\b/i, 'PSP'], [/\bnsw\b/i, 'Switch'], [/\bwii\s?u\b/i, 'Wii U'], [/\bwii(?:rom)?\b/i, 'Wii'],
  [/\bx(?:box)?\s?360\b/i, 'Xbox 360'], [/\bmacos\b/i, 'Mac'], [/\blinux\b/i, 'Linux'],
];
// Utgavemerking som ikke gjør det til et annet spill
const UTGAVE = /^(?:(?:the |digital )?(?:deluxe|complete|anniversary|definitive|ultimate|gold|premium|standard|enhanced|special|collectors|supporter|legendary|royal|launch|game of the year|goty|digital)(?: edition)?|edition|goty|game of the year|directors cut|year \d+ bundle)$/;

// Tittel, år og plattform fra releasenavnet: «Euro Truck Simulator 2 v1.57.2.2s + 103 DLCs
// [FitGirl Repack]» → «Euro Truck Simulator 2», «Forza.Horizon.6-RUNE» → «Forza Horizon 6»
function spillFraNavn(navn) {
  const original = String(navn).replace(/_/g, ' ');
  const år = (original.match(/\((19[7-9]\d|20[0-4]\d)\)/) || [])[1] || '';
  const plattform = (SPILL_PLATTFORM.find(([rx]) => rx.test(original)) || [])[1] || '';
  let s = original
    .replace(/\[[^\]]*\]|\([^)]*\)|\{[^}]*\}/g, ' ') // [DODI Repack], (v1.0.77, MULTi21), (1997)
    .replace(/\s\+\s.*$/, '') // «+ 103 DLCs + Multiplayer»
    .replace(/[\s.]with[\s.](?:v\d|update|backport|all\b|dlc).*$/i, '') // «with v1.05 BackPort»
    .replace(/-\s*(?:fitgirl|dodi|elamigos|kaos|xatab)\b.*$/i, ' ') // «-FitGirl Repack»
    .replace(/-[^\s-]+$/, ' '); // scenegruppen: «Factorio-CODEX»
  // Versjon og bygg: «v1.57.2.2s», «Build 25724756», «Update.1», «91441»
  s = s.replace(/(^|[\s.])v\d+(?:\.\d+)*[a-z]?(?=$|[\s.])/gi, ' ')
    .replace(/(^|[\s.])(?:build|update)[\s.]?\d+(?=$|[\s.])/gi, ' ')
    .replace(/(^|[\s.])\d{5,}(?=$|[\s.])/g, ' ');
  // Scenenavn med punktum mellom ordene
  if (!/\s/.test(s.trim()) || (s.match(/\w\.\w/g) || []).length >= 2) s = s.replace(/(?<=\S)\.(?=\S)/g, ' ');
  s = s.replace(SPILL_STØY, ' ').replace(/\s+/g, ' ').replace(/^[\s\-–:,.]+|[\s\-–:,.]+$/g, '').trim();
  const utenUtgave = s.replace(/[\s:–-]+(?:(?:the |digital )?(?:deluxe|complete|anniversary|definitive|ultimate|gold|premium|enhanced|special|collectors|supporter|legendary|royal|goty|game of the year)(?: edition)?|year \d+ bundle)$/i, '').trim();
  return { tittel: s, utenUtgave: utenUtgave !== s ? utenUtgave : '', år, plattform };
}

const spillNorm = (s) => String(s || '').toLowerCase()
  .replace(/ø/g, 'o').replace(/æ/g, 'ae').replace(/å/g, 'a').replace(/ß/g, 'ss').replace(/&/g, ' and ')
  .normalize('NFD').replace(/\p{M}/gu, '')
  .replace(/[™®©]/g, '').replace(/['‘’`´]/g, '')
  .replace(/[^a-z0-9]+/g, ' ').trim()
  .split(' ').map((w) => ROMERSK[w] || w).join(' ');

// Hvor godt et navn hos Steam passer tittelen (0 = ikke samme spill)
function spillPoeng(tittel, navn) {
  const a = spillNorm(tittel);
  const b = spillNorm(navn);
  if (!a || !b) return 0;
  if (a === b) return 100;
  if (b.startsWith(a + ' ') && UTGAVE.test(b.slice(a.length + 1))) return 90; // «… Complete Edition» hos Steam
  if (a.startsWith(b + ' ') && UTGAVE.test(a.slice(b.length + 1))) return 85; // «… Deluxe Edition» i releasen
  const ordA = a.split(' ');
  const ordB = b.split(' ');
  if (ordA.length >= 2 && b.endsWith(' ' + a) && ordB.length - ordA.length <= 2) return 70; // «EA SPORTS FIFA 23»
  if (ordB.length >= 4 && (' ' + a + ' ').includes(' ' + b + ' ')) return 60; // norsk og engelsk tittel i samme navn
  return 0;
}
// Tall som romertall, for søket: Steam finner «Part I», men ikke «Part 1»
const tilRomertall = (s) => s.replace(/(?<=\s)(10|[1-9])(?=$|\s)/g, (n) => ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'][+n]);

function steam(url) {
  return steamKø(async () => {
    const res = await fetch(url);
    if (!res.ok) throw new Error('Steam ' + res.status); // 429 = for mange kall: prøv igjen senere
    return res.json();
  });
}
const steamSøk = (term) => steam(`${STEAM_BUTIKK}/api/storesearch/?${new URLSearchParams({ term, l: 'english', cc: 'NO' })}`)
  .then((r) => (r?.items || []).filter((it) => it.type === 'app' && it.id && it.name));

// Spillene med bilder, omtale, utgivelsesdato, anmeldelser og stikkord (på norsk der det finnes)
async function steamVarer(ids) {
  if (!ids.length) return [];
  const input = {
    ids: ids.map((appid) => ({ appid: Number(appid) })),
    context: { language: 'norwegian', country_code: 'NO', steam_realm: 1 },
    data_request: { include_assets: true, include_basic_info: true, include_release: true, include_reviews: true, include_tag_count: 8 },
  };
  const r = await steam(`${STEAM_API}/IStoreBrowseService/GetItems/v1/?${new URLSearchParams({ input_json: JSON.stringify(input) })}`);
  return (r?.response?.store_items || []).filter((it) => it.success === 1 && it.name);
}
const steamId = (it) => it.appid || it.id;

// Navnene på stikkordene, på norsk, husket en måned
async function steamTagger() {
  const lagret = (await api.storage.local.get('st:tagger'))['st:tagger'];
  if (lagret && Date.now() - lagret.t < KEEP_DAYS * 864e5) return lagret.navn;
  const r = await steam(`${STEAM_API}/IStoreService/GetTagList/v1/?language=norwegian`);
  const navn = Object.fromEntries((r?.response?.tags || []).map((t) => [t.tagid, t.name]));
  if (Object.keys(navn).length) await api.storage.local.set({ 'st:tagger': { t: Date.now(), navn } });
  return navn;
}

// Årene Steam oppgir (først utgitt, først på Steam, nå på Steam), til å sjekke året i releasen
const spillÅr = (it) => ['original_release_date', 'original_steam_release_date', 'steam_release_date']
  .map((k) => it.release?.[k]).filter(Boolean).map((t) => new Date(t * 1000).getUTCFullYear());

// Søk på tittelen (og uten utgavemerking), og velg navnet som passer: det engelske fra søket
// eller det norske fra Steam (som «Flåklypa Grand Prix» for «Pinchcliffe Grand Prix»).
// Året sjekkes når releasen har ett. Finnes bare tillegg med samme navnestart, som
// «Football Manager 26 In-Game Editor», brukes spillet de hører til.
async function velgSpill(p) {
  const titler = [p.tittel, p.utenUtgave].filter(Boolean);
  const poeng = (navn) => Math.max(...titler.map((t) => spillPoeng(t, navn)));
  const passer = (it) => !p.år || !spillÅr(it).length || spillÅr(it).some((å) => Math.abs(å - Number(p.år)) <= 1);
  for (const tittel of titler) {
    // Steam finner ikke «Endling - Extinction is Forever» med bindestreken, og ikke «Part 1» for «Part I»
    const term = tittel.replace(/\s+[-–]\s+|:/g, ' ').replace(/\s+/g, ' ').trim();
    let treff = await steamSøk(term);
    if (!treff.length && tilRomertall(term) !== term) treff = await steamSøk(tilRomertall(term));
    if (!treff.length) continue;
    const engelsk = Object.fromEntries(treff.map((it) => [it.id, it.name]));
    const varer = await steamVarer(treff.slice(0, 5).map((it) => it.id));
    const navn = (v) => [v.name, engelsk[steamId(v)] || ''];
    const best = varer.map((v) => ({ v, p: Math.max(...navn(v).map(poeng)) }))
      .filter((k) => k.p > 0 && passer(k.v)).sort((a, b) => b.p - a.p)[0];
    if (best) return best.v;
    const start = spillNorm(tittel) + ' ';
    const tillegg = varer.filter((v) => navn(v).some((n) => spillNorm(n).startsWith(start)));
    const foreldre = [...new Set(tillegg.map((v) => v.related_items?.parent_appid || 0))];
    if (tillegg.length && foreldre.length === 1 && foreldre[0]) {
      const [far] = await steamVarer(foreldre);
      if (far && passer(far)) return far;
    }
  }
  return null;
}

// «EA Canada &amp; EA Romania» → «EA Canada & EA Romania»
const ENTITET = { amp: '&', quot: '"', '#39': "'", apos: "'", lt: '<', gt: '>' };
const rensTekst = (s) => String(s || '').replace(/&(amp|quot|#39|apos|lt|gt);/g, (_, e) => ENTITET[e]).trim();

const steamBilde = (it, fil) => (fil && it?.assets?.asset_url_format ? STEAM_BILDER + it.assets.asset_url_format.replace('${FILENAME}', fil) : '');

async function spillData(it) {
  const a = it.assets || {};
  // Stående cover (som en filmplakat). Tillegg uten eget bruker spillets.
  let kilde = it;
  if (!a.library_capsule && it.related_items?.parent_appid) {
    const [far] = await steamVarer([it.related_items.parent_appid]).catch(() => []);
    if (far?.assets?.library_capsule) kilde = far;
  }
  const stående = !!kilde.assets?.library_capsule;
  const cover = stående ? steamBilde(kilde, kilde.assets.library_capsule_2x || kilde.assets.library_capsule) : steamBilde(it, a.header || a.main_capsule);
  const tagger = await steamTagger().catch(() => ({}));
  const bi = it.basic_info || {};
  const anm = it.reviews?.summary_filtered;
  const rel = it.release || {};
  const id = steamId(it);
  return {
    source: 'steam', v: SPILL_V, appid: id, name: rensTekst(it.name).replace(/\s*[™®]/g, ''), dlc: it.type === 4,
    cover, thumb: stående ? steamBilde(kilde, kilde.assets.library_capsule) : cover, wide: !stående && !!cover,
    hero: steamBilde(it, a.library_hero) || steamBilde(kilde, kilde.assets?.library_hero),
    description: rensTekst(bi.short_description),
    developers: (bi.developers || []).map((d) => rensTekst(d.name)).filter(Boolean),
    publishers: (bi.publishers || []).map((d) => rensTekst(d.name)).filter(Boolean),
    released: rel.original_release_date || rel.steam_release_date || 0, // første utgivelse, også før Steam
    reviews: anm?.review_count ? { percent: anm.percent_positive, count: anm.review_count, label: anm.review_score_label || '' } : null,
    tags: (it.tagids || []).map((t) => tagger[t]).filter(Boolean).slice(0, 4),
    link: `${STEAM_BUTIKK}/app/${id}/`,
  };
}

async function harSteam() {
  try { return await api.permissions.contains({ origins: [STEAM_BUTIKK + '/*', STEAM_API + '/*'] }); } catch { return true; }
}

async function finnSpill(msg) {
  const p = spillFraNavn(String(msg.navn || '').slice(0, 300));
  const tolket = { title: p.tittel, year: p.år, platform: p.plattform };
  let appid = /^\d{1,9}$/.test(String(msg.appid ?? '')) ? Number(msg.appid) : 0;
  if (!appid && spillNorm(p.tittel).length < 2) return { source: 'none', tolket };
  if (!(await harSteam())) return { source: 'none', tolket, manglerTilgang: true };
  const fersk = (l) => l && Date.now() - l.t < (l.miss ? MISS_DAYS : KEEP_DAYS) * 864e5;
  let it = null;
  if (!appid) {
    // Treffet for tittelen huskes, så søket ikke gjøres på nytt
    const nøkkel = 'sp:' + spillNorm(p.tittel) + (p.år ? '|' + p.år : '');
    const lagret = (await api.storage.local.get(nøkkel))[nøkkel];
    if (fersk(lagret) && lagret.miss) return { source: 'none', tolket };
    if (fersk(lagret)) appid = lagret.id;
    else {
      try { it = await velgSpill(p); } catch { return { source: 'none', tolket }; } // nettverk eller for mange kall: prøv igjen neste gang
      await api.storage.local.set({ [nøkkel]: it ? { t: Date.now(), id: steamId(it) } : { t: Date.now(), miss: true } });
      if (!it) return { source: 'none', tolket };
      appid = steamId(it);
    }
  }
  const dk = 'sa:' + appid;
  const lagret = (await api.storage.local.get(dk))[dk];
  if (fersk(lagret) && (lagret.miss || lagret.data?.v === SPILL_V)) return lagret.miss ? { source: 'none', tolket } : { ...lagret.data, tolket };
  let data = null;
  try {
    if (!it) [it] = await steamVarer([appid]);
    data = it ? await spillData(it) : null;
  } catch {
    return { source: 'none', tolket };
  }
  await api.storage.local.set({ [dk]: data ? { t: Date.now(), data } : { t: Date.now(), miss: true } });
  return data ? { ...data, tolket } : { source: 'none', tolket };
}

// ---------------------------------------------------------------------------
// Opprydding i lagringen
// ---------------------------------------------------------------------------
// Utgåtte oppslag (TMDB, musikk, lydbøker, spill) ble liggende til de ble slått opp igjen, så
// lagringen bare vokste. Chrome gir utvidelser 10 MB, og er den full, lagres ingenting: da hentes
// plakater og språk på nytt ved hver sidevisning. Én gang i døgnet ryddes utgåtte oppslag bort,
// og er lagringen fortsatt stor, tas de eldste oppslagene først. Språk (m:), IMDb-, TMDB- og
// Steam-id-er lært fra sidene (i:, k:, g:) og innstillingene røres ikke.
const OPPSLAG = /^(f|s|t|e|x|n|mu|lb|sp|sa|st|pc|pe|pm|pq|pd|pi|pj):/;
const BUFFER_MAKS = 6e6; // tegn, omtrent byte
const BUFFER_MÅL = 4e6;

async function ryddBuffer() {
  const all = await api.storage.local.get(null);
  const nå = Date.now();
  const borte = new Set();
  const oppslag = [];
  const str = (k, v) => k.length + (JSON.stringify(v)?.length || 0);
  let sum = 0;
  for (const [k, v] of Object.entries(all)) {
    let ut = false;
    if (k.startsWith('a0:')) ut = typeof v === 'number' && nå - v > 864e5; // Alternativer uten treff (liste.js, 12 t)
    else if (k.startsWith('m:')) ut = !!v?.ingen && nå - v.ingen > 14 * 864e5; // «Ingen Mediainfo» (liste.js, 14 d)
    else if (OPPSLAG.test(k) && typeof v?.t === 'number') {
      ut = nå - v.t > (v.miss ? MISS_DAYS : KEEP_DAYS) * 864e5;
      if (!ut) oppslag.push([v.t, k]);
    }
    if (ut) borte.add(k);
    else sum += str(k, v);
  }
  if (sum > BUFFER_MAKS) {
    oppslag.sort((a, b) => a[0] - b[0]);
    for (const [, k] of oppslag) {
      if (sum <= BUFFER_MÅL) break;
      borte.add(k);
      sum -= str(k, all[k]);
    }
  }
  if (borte.size) await api.storage.local.remove([...borte]);
  await api.storage.local.set({ ryddet: nå });
  return borte.size;
}

// Høyst én gang i døgnet: ved oppstart, etter installering og oppdatering, og ellers mens
// utvidelsen er i bruk (nettleseren kan stå åpen i ukevis uten å starte på nytt)
let ryddSjekket = 0;
function ryddVedBehov() {
  if (Date.now() - ryddSjekket < 36e5) return;
  ryddSjekket = Date.now();
  api.storage.local.get('ryddet')
    .then(({ ryddet }) => (Date.now() - (ryddet || 0) > 864e5 ? ryddBuffer() : 0))
    .catch(() => {});
}

// ---------------------------------------------------------------------------
// Ny versjon (Chrome): Chrome-utgaven installeres upakket og oppdaterer seg ikke selv. Én gang i
// døgnet leses oppdateringsfila Firefox bruker (updates.json på GitHub). Finnes det en nyere
// versjon, får ikonet merket «NY», og popupen viser en lenke til zip-fila. Firefox oppdaterer
// utvidelsen selv, så der gjøres ingenting.
// ---------------------------------------------------------------------------
const ER_FIREFOX = typeof globalThis.browser?.runtime?.getBrowserInfo === 'function';
const OPPDATERINGSFIL = 'https://raw.githubusercontent.com/ungerdas/designupgrade/oppdateringer/updates.json';
const zipLenke = (v) => `https://github.com/ungerdas/designupgrade/releases/download/v${v}/designupgrade-${v}-chrome.zip`;
function nyereVersjon(a, b) {
  const x = String(a).split('.').map(Number);
  const y = String(b).split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] || 0) - (y[i] || 0);
    if (d) return d > 0;
  }
  return false;
}
async function merkNyVersjon() {
  const { nyVersjon } = await api.storage.local.get({ nyVersjon: null });
  const ny = !!nyVersjon?.versjon && nyereVersjon(nyVersjon.versjon, api.runtime.getManifest().version);
  await api.action.setBadgeText({ text: ny ? 'NY' : '' }).catch(() => {});
  if (ny) await api.action.setBadgeBackgroundColor({ color: '#2e9e57' }).catch(() => {});
}
let versjonSjekket = 0;
async function sjekkVersjon(tving = false) {
  if (ER_FIREFOX || (!tving && Date.now() - versjonSjekket < 36e5)) return;
  versjonSjekket = Date.now();
  const { versjonTid } = await api.storage.local.get({ versjonTid: 0 });
  if (tving || Date.now() - versjonTid >= 864e5) {
    try {
      const r = await fetch(OPPDATERINGSFIL, { cache: 'no-store' });
      const u = r.ok ? Object.values(JSON.parse(await r.text()).addons || {})[0]?.updates?.[0] : null;
      if (/^\d+(\.\d+){0,3}$/.test(u?.version || '')) {
        await api.storage.local.set({ nyVersjon: { versjon: u.version, lenke: zipLenke(u.version) }, versjonTid: Date.now() });
      }
    } catch { /* prøver igjen neste gang */ }
  }
  await merkNyVersjon();
}

api.runtime.onMessage.addListener((msg, _sender, reply) => {
  ryddVedBehov();
  sjekkVersjon().catch(() => {});
  if (msg?.type === 'spill' && (msg.navn || msg.appid)) {
    finnSpill(msg).then(reply, (e) => reply({ error: String(e) }));
    return true;
  }
  if (msg?.type === 'lydbok' && msg.navn) {
    finnLydbok(msg).then(reply, (e) => reply({ error: String(e) }));
    return true;
  }
  if (msg?.type === 'podcast' && msg.navn) {
    finnPodcast(msg).then(reply, (e) => reply({ error: String(e) }));
    return true;
  }
  if (msg?.type === 'musikk' && msg.navn) {
    finnMusikk(msg).then(reply, (e) => reply({ error: String(e) }));
    return true;
  }
  if (msg?.type === 'film' && (msg.imdb || msg.title || msg.tmdb)) {
    finnFilm(msg).then((f) => reply(norskeSjangre(f)), (e) => reply({ error: String(e) }));
    return true;
  }
  if (msg?.type === 'episode') {
    tmdbEpisode(msg).then(reply, (e) => reply({ error: String(e) }));
    return true;
  }
  if (msg?.type === 'film-ekstra') {
    tmdbEkstra(msg).then(reply, (e) => reply({ error: String(e) }));
    return true;
  }
  if (msg?.type === 'tmdb-id' && /^\d{1,9}$/.test(String(msg.id ?? ''))) {
    finnTmdbId(msg).then(reply, (e) => reply({ error: String(e), treff: [] }));
    return true;
  }
  if (msg?.type === 'tmdb-test') { // popupen: svarer TMDB, og godtar den nøkkelen?
    (FELLES_NØKKEL ? tmdb('/configuration', FELLES_NØKKEL) : Promise.reject(new Error('Ingen nøkkel')))
      .then(() => reply({ ok: true }), (e) => reply({ ok: false, status: e.status || 0, mangler: !FELLES_NØKKEL }));
    return true;
  }
  if (msg?.type === 'tom-buffer') {
    api.storage.local.get(null).then(async (all) => {
      const keys = Object.keys(all).filter((k) => (/^(f|s|t|e|x|n|mu|lb|sp|sa|st|pc|pe|pm|pq|pd|pi|pj|a0):/.test(k) || k === 'karusell' || k === 'pmk' || k === 'pik'));
      if (keys.length) await api.storage.local.remove(keys);
      reply({ removed: keys.length });
    });
    return true;
  }
  return false;
});

// Rydd bort lagring som ikke brukes lenger
const eldreEnn = (v, mål) => {
  const a = String(v || '').split('.').map((x) => parseInt(x, 10) || 0);
  const b = mål.split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((a[i] || 0) !== b[i]) return (a[i] || 0) < b[i];
  return false;
};
async function ryddGammelt(forrige) {
  const all = await api.storage.local.get(null);
  // «i:<id> = '-'» kan være feil lært fra ønskesiden i 3.7.2 og eldre, så de læres på nytt. Bare
  // ved oppdatering fra en slik versjon: før ble de slettet ved hver oppdatering, og da søkte
  // torrentsiden etter IMDb-id-en på nytt for hver torrent uten.
  const fraGammel = !!forrige && eldreEnn(forrige, '3.7.3');
  // «visning» (kort eller tabell) er fjernet i 3.13.0: torrentlistene er alltid kort. Egen TMDB-nøkkel
  // («tmdbKey») er fjernet i 3.26.0: alle bruker den samme.
  const old = Object.keys(all).filter((k) => /^(meta|tmdb|imdb):/.test(k) || (fraGammel && k.startsWith('i:') && all[k] === '-') || k === 'spraakHeleSiden' || k === 'visning' || k === 'tmdbKey');
  if (old.length) await api.storage.local.remove(old);
  try { await api.storage.sync.clear(); } catch { /* ikke brukt lenger */ }
}

// --- UTVIKLING START (fjernes i publisert utgave) ---
// Automatisk omlasting fra mappen
const BUILD_URL = api.runtime.getURL('build.txt');
const FANER_PÅ_NYTT = 'nbxFanerPaNytt';

async function readBuild() {
  try {
    const res = await fetch(BUILD_URL, { cache: 'no-store' });
    return res.ok ? (await res.text()).trim() : null;
  } catch {
    return null;
  }
}

async function checkForUpdate() {
  const onDisk = await readBuild();
  if (!onDisk) return;
  const { loadedBuild } = await api.storage.session.get('loadedBuild');
  if (!loadedBuild) await api.storage.session.set({ loadedBuild: onDisk });
  else if (loadedBuild !== onDisk) {
    await api.storage.local.set({ [FANER_PÅ_NYTT]: Date.now() }).catch(() => {});
    api.runtime.reload();
  }
}

// Etter en slik omlasting lastes åpne faner på siden inn på nytt uten hurtigbuffer, så ny kode
// og ny stil kommer med sammen (ellers kunne fanen få nytt skript med gammel stil). Faner der
// du har skrevet noe i et tekstfelt, får være. Krever tillatelsen «scripting» (bare i PEAG).
async function lastFanerPåNytt() {
  const v = await api.storage.local.get(FANER_PÅ_NYTT).catch(() => ({}));
  const da = v[FANER_PÅ_NYTT];
  if (!da) return;
  await api.storage.local.remove(FANER_PÅ_NYTT).catch(() => {});
  if (Date.now() - da > 60e3 || !api.scripting?.executeScript) return;
  const faner = await api.tabs.query({ url: ['https://norbits.net/*', 'https://www.norbits.net/*'] }).catch(() => []);
  for (const fane of faner) {
    let skrevet = false;
    try {
      const [svar] = await api.scripting.executeScript({
        target: { tabId: fane.id },
        func: () => [...document.querySelectorAll('textarea, input[type="text"], input[type="search"], input:not([type])')]
          .some((e) => e.value.trim() !== '' && e.value !== e.defaultValue),
      });
      skrevet = !!svar?.result;
    } catch { /* fanen svarer ikke (f.eks. en feilside): last den på nytt */ }
    if (!skrevet) api.tabs.reload(fane.id, { bypassCache: true }).catch(() => {});
  }
}
lastFanerPåNytt();

api.alarms.create('nbx-update-check', { periodInMinutes: 0.5 });
api.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'nbx-update-check') checkForUpdate();
});
api.runtime.onStartup.addListener(checkForUpdate);
checkForUpdate();
// --- UTVIKLING SLUTT ---

api.runtime.onInstalled.addListener((d) => {
  ryddGammelt(d?.previousVersion).catch(() => {}).then(() => ryddBuffer()).catch(() => {});
});
api.runtime.onStartup.addListener(ryddVedBehov);
api.runtime.onStartup.addListener(() => { sjekkVersjon().catch(() => {}); });
// Etter en ny versjon (eller første gang): sjekk med en gang, så merket forsvinner
api.runtime.onInstalled.addListener(() => { sjekkVersjon(true).catch(() => {}); });
sjekkVersjon().catch(() => {});
