// Designupgrade — opplastingssiden (upload.php)
// ---------------------------------------------------------------
// Under «Torrent navn» står en liten sjekk av releasenavnet mot den vanlige navneskikken for
// film og TV (Tittel.År.Kvalitet.Kilde.Kodek-GRUPPE): årstall, oppløsning, kilde og
// videokodek, sesong og episode for TV, og et par vanlige glipper (NORDIC i stedet for NORDiC,
// x264 på en WEB-DL). Den er bare et hjelpemiddel og stopper ingenting.
// Ved «Beskrivelse» kommer knappen «Lag beskrivelse», som fyller inn en mal med det som står i
// MediaInfo-feltet (størrelse, varighet, oppløsning, bitrate, bildefrekvens, lyd, språk og
// undertekster) og plakat, sjangre og handling fra TMDB (via IMDb-lenken eller tittelen).
// Står det noe i beskrivelsen fra før, legges malen til nederst.

(() => {
  'use strict';
  const NBX = (globalThis.NBX = globalThis.NBX || { liste: [] });
  const api = globalThis.browser ?? globalThis.chrome;

  const lag = (tag, klasse, ...barn) => {
    const e = document.createElement(tag);
    if (klasse) e.className = klasse;
    e.append(...barn);
    return e;
  };

  // ---------- Navnesjekken ----------
  const OPPLØSNING = /(?:^|[.\s_-])(2160p|1080[pi]|720p|576[pi]|480[pi]|SD)(?=[.\s_-]|$)/i;
  const KILDE = /(?:^|[.\s_-])(UHD\.?BluRay|BluRay|Blu-Ray|REMUX|WEB-?DL|WEB-?Rip|WEB|HDTV|PDTV|SDTV|DVDR(?:ip)?|DVD[59]?|BDRip|BRRip)(?=[.\s_-]|$)/i;
  const KODEK = /(?:^|[.\s_-])(H\.?26[45]|x26[45]|AVC|HEVC|XviD|DivX|VC-1|MPEG-?2|AV1|VP9)(?=[.\s_-]|$)/i;
  const SESONG = /(?:^|[.\s_-])(S\d{1,3}(?:E\d{1,4})*|COMPLETE)(?=[.\s_-]|$)/i;
  const ÅR = /(?:^|[.\s(_-])((?:19|20)\d{2})(?=[.\s)_-]|$)/;
  // Tagger som skrives med store bokstaver og liten «i» (NORDiC, NORWEGiAN …)
  const MED_LITEN_I = ['NORDIC', 'NORWEGIAN', 'SWEDISH', 'DANISH', 'FINNISH', 'ICELANDIC', 'MULTI', 'INTERNAL', 'LIMITED'];

  function sjekkNavn(navn, kategori) {
    const n = String(navn || '').trim().replace(/\.torrent$/i, '');
    if (!n) return [];
    const tv = kategori === '2' || (kategori !== '1' && SESONG.test(n));
    const video = ['1', '2'].includes(kategori) || [OPPLØSNING, KILDE, KODEK, SESONG].some((re) => re.test(n));
    if (!video) return [];
    const ut = [];
    const ok = (tekst, tips = '') => ut.push({ type: 'ok', tekst, tips });
    const mangler = (tekst, tips) => ut.push({ type: 'feil', tekst, tips });
    const råd = (tekst, tips) => ut.push({ type: 'tips', tekst, tips });

    const år = n.match(ÅR);
    if (år) ok(år[1], 'Årstall');
    else if (!tv) mangler('Mangler årstall', 'Filmer har årstallet rett etter tittelen: Tittel.År.Kvalitet …');
    if (tv) {
      const s = n.match(SESONG);
      if (s) ok(s[1].toUpperCase(), 'Sesong og episode');
      else mangler('Mangler sesong', 'TV har S01E01 (én episode) eller S01 (hele sesongen) etter tittelen');
    }
    const oppl = n.match(OPPLØSNING);
    if (oppl) ok(oppl[1], 'Oppløsning');
    else mangler('Mangler oppløsning', '720p, 1080p, 2160p, eller SD for 480p og 576p');
    const kilde = n.match(KILDE);
    if (kilde) ok(kilde[1], 'Kilde');
    else mangler('Mangler kilde', 'WEB-DL (nedlasting), WEBRip (opptak), BluRay, BluRay.REMUX, HDTV …');
    const kodek = n.match(KODEK);
    if (kodek) ok(kodek[1], 'Videokodek');
    else mangler('Mangler videokodek', 'H.264 eller H.265 (x264 og x265 når du har encodet selv)');
    if (kilde && /^WEB-?DL$/i.test(kilde[1]) && kodek && /^x26[45]$/i.test(kodek[1])) {
      råd(`${kodek[1]} på WEB-DL`, 'En WEB-DL tagges H.264 eller H.265, selv om MediaInfo sier x264 eller x265');
    }
    const ord = n.split(/[.\s_-]+/);
    for (const tag of MED_LITEN_I) {
      if (ord.includes(tag)) råd(`${tag} → ${tag.replace(/I/g, 'i')}`, 'Tagger med store bokstaver skrives med liten «i»');
    }
    const gruppe = n.match(/-([A-Za-z0-9]+)$/);
    if (gruppe) ok(`-${gruppe[1]}`, 'Gruppe');
    return ut;
  }

  function navnesjekk() {
    const felt = document.querySelector('#content form input[name="name"]');
    const kat = document.querySelector('#content form select[name="main"]');
    if (!felt || felt.dataset.nbxSjekk !== undefined) return;
    felt.dataset.nbxSjekk = '';
    const boks = lag('div', 'nbx-op-sjekk');
    felt.after(boks);
    const vis = () => {
      const funn = sjekkNavn(felt.value, kat?.value || '0');
      boks.replaceChildren(...funn.map((f) => {
        const merke = lag('span', `nbx-op-${f.type}`, f.type === 'ok' ? `✓ ${f.tekst}` : f.tekst);
        if (f.tips) merke.title = f.tips;
        return merke;
      }));
      boks.hidden = !funn.length;
    };
    felt.addEventListener('input', vis);
    kat?.addEventListener('change', vis);
    // Sidens skript fyller navnet og kategoriene når du velger torrentfila
    document.querySelector('#content form input[type="file"][name="file"]')?.addEventListener('change', () => setTimeout(vis, 0));
    vis();
  }

  // ---------- MediaInfo ----------
  // Teksten fra MediaInfo: «General», «Video», «Audio #1», «Text #2» … med «Nøkkel : verdi»
  function lesMediaInfo(tekst) {
    const mi = { general: {}, video: [], audio: [], text: [] };
    let del = null;
    for (const rå of String(tekst || '').split(/\r?\n/)) {
      const linje = rå.trim();
      if (!linje) continue;
      const hode = linje.match(/^(General|Video|Audio|Text|Menu|Image|Chapters?)(?:\s*#\s*\d+)?$/i);
      if (hode) {
        const navn = hode[1].toLowerCase();
        del = {};
        if (navn === 'general') mi.general = del;
        else if (mi[navn]) mi[navn].push(del);
        else del = null;
        continue;
      }
      const i = linje.indexOf(':');
      if (!del || i < 1) continue;
      const nøkkel = linje.slice(0, i).trim().toLowerCase();
      if (!(nøkkel in del)) del[nøkkel] = linje.slice(i + 1).trim();
    }
    return mi;
  }

  const SPRÅK = {
    norwegian: 'Norsk', 'norwegian bokmal': 'Norsk', 'norwegian bokmål': 'Norsk', 'norwegian nynorsk': 'Nynorsk',
    english: 'Engelsk', swedish: 'Svensk', danish: 'Dansk', finnish: 'Finsk', icelandic: 'Islandsk', german: 'Tysk',
    french: 'Fransk', spanish: 'Spansk', italian: 'Italiensk', dutch: 'Nederlandsk', portuguese: 'Portugisisk',
    polish: 'Polsk', russian: 'Russisk', ukrainian: 'Ukrainsk', czech: 'Tsjekkisk', hungarian: 'Ungarsk', greek: 'Gresk',
    turkish: 'Tyrkisk', arabic: 'Arabisk', hebrew: 'Hebraisk', hindi: 'Hindi', thai: 'Thai', japanese: 'Japansk',
    korean: 'Koreansk', chinese: 'Kinesisk', mandarin: 'Mandarin', cantonese: 'Kantonesisk', 'northern sami': 'Nordsamisk',
  };
  const språk = (s) => SPRÅK[String(s || '').trim().toLowerCase()] || String(s || '').trim();
  const utenMellomrom = (s) => String(s || '').replace(/(\d)[\s\u00a0](?=\d)/g, '$1');

  // «1 h 52 min» / «1h 52mn» → «1 t 52 min»
  const varighet = (s) => String(s || '').replace(/(\d+)\s*h\b/, '$1 t').replace(/(\d+)\s*mn\b/, '$1 min')
    .replace(/\s*\d+\s*s\b.*$/, '').replace(/\s*\d+\s*ms\b.*$/, '').trim();
  // «25.000 FPS» → «25 fps», «23.976 (24000/1001) FPS» → «23,976 fps»
  const bildefrekvens = (s) => {
    const m = String(s || '').match(/[\d.]+/);
    if (!m) return '';
    return `${String(parseFloat(m[0])).replace('.', ',')} fps`;
  };
  // «6 channels» → «5.1»
  const kanaler = (s) => ({ 1: '1.0', 2: '2.0', 3: '2.1', 6: '5.1', 7: '6.1', 8: '7.1' }[parseInt(s, 10)] || '');
  function lydformat(a) {
    const f = `${a.format || ''} ${a['commercial name'] || ''} ${a['format/info'] || ''} ${a['format_commercial_ifany'] || ''}`;
    if (/E-AC-3/i.test(f)) return /JOC|Atmos/i.test(f) ? 'DD+ Atmos' : 'DD+';
    if (/AC-3/i.test(f)) return 'DD';
    if (/MLP FBA|TrueHD/i.test(f)) return /Atmos|16-ch/i.test(f) ? 'TrueHD Atmos' : 'TrueHD';
    if (/DTS/i.test(f)) return /XLL X|DTS:X/i.test(f) ? 'DTS:X' : /XLL|Master Audio|MA\b/i.test(f) ? 'DTS-HD MA' : 'DTS';
    if (/PCM/i.test(f)) return 'LPCM';
    return (a.format || '').replace(/\s+LC$/i, '').trim();
  }

  function fraMediaInfo(tekst) {
    const mi = lesMediaInfo(tekst);
    const g = mi.general;
    const v = mi.video[0] || {};
    const ut = {};
    if (g['file size']) ut.størrelse = g['file size'];
    if (g.duration || v.duration) ut.varighet = varighet(g.duration || v.duration);
    const b = utenMellomrom(v.width).match(/\d+/);
    const h = utenMellomrom(v.height).match(/\d+/);
    if (b && h) ut.oppløsning = `${b[0]} × ${h[0]}`;
    if (v['bit rate'] || g['overall bit rate']) ut.bitrate = v['bit rate'] || g['overall bit rate'];
    if (v['frame rate']) ut.bildefrekvens = bildefrekvens(v['frame rate']);
    const lyd = mi.audio.map((a) => [språk(a.language), lydformat(a), kanaler(a['channel(s)'])].filter(Boolean).join(' '));
    if (lyd.length) ut.lyd = [...new Set(lyd)].join(', ');
    const lydspråk = [...new Set(mi.audio.map((a) => språk(a.language)).filter(Boolean))];
    if (lydspråk.length) ut.språk = lydspråk.join(', ');
    const tekster = [...new Set(mi.text.map((t) => språk(t.language) + (/^yes$/i.test(t.forced || '') ? ' (tvungen)' : '')).filter((s) => s.trim()))];
    if (tekster.length) ut.undertekster = tekster.join(', ');
    return ut;
  }

  // ---------- Beskrivelsen ----------
  // Tittel og år fra releasenavnet (som i torrentlista)
  function tittelOgÅr(navn) {
    const ut = [];
    let year = '';
    for (const p of String(navn).replace(/\.torrent$/i, '').split(/[.\s_]+/)) {
      if (/^(19|20)\d{2}$/.test(p) && ut.length) { year = p; break; }
      if (/^S\d{1,3}(E\d{1,4})*$/i.test(p)) break;
      if (/^(NORWEGIAN|NORDIC|SWEDISH|DANISH|FINNISH|\d{3,4}p|WEB-?DL|BluRay|HDTV|COMPLETE|REPACK|PROPER)$/i.test(p)) break;
      ut.push(p);
    }
    return { title: ut.join(' '), year };
  }

  // Strømmetjenesten i navnet (…1080p.AMZN.WEB-DL…) og kilden
  const TJENESTER = {
    AMZN: 'Amazon Prime Video', NF: 'Netflix', DSNP: 'Disney+', IT: 'iTunes', ATVP: 'Apple TV+', HMAX: 'Max', MAX: 'Max',
    VIAP: 'Viaplay', VIAPLAY: 'Viaplay', TV2: 'TV 2 Play', NRK: 'NRK TV', SKST: 'SkyShowtime', CMORE: 'C More',
    HULU: 'Hulu', PCOK: 'Peacock', PMTP: 'Paramount+', DRTV: 'DRTV', SVT: 'SVT Play', YLE: 'Yle Areena',
  };
  function kilde(navn) {
    const ord = String(navn).split(/[.\s_-]+/);
    // Bare etter oppløsningen, så en tittel som «It» ikke blir iTunes
    const fra = ord.findIndex((o) => /^(2160p|1080[pi]|720p|576[pi]|480[pi])$/i.test(o));
    const tjeneste = (fra >= 0 ? ord.slice(fra + 1) : []).map((o) => TJENESTER[o.toUpperCase()]).find(Boolean);
    const k = String(navn).match(KILDE)?.[1] || '';
    if (tjeneste) return `${k || 'WEB'} fra ${tjeneste}`;
    return k;
  }

  const STREK = '[color=red]────────────────────────────────────[/color]';
  const seksjon = (tittel) => `${STREK}\n[b][color=red]${tittel}[/color][/b]\n${STREK}`;

  function lagMal(navn, mi, film) {
    const felt = [
      ['Tittel', film ? `${film.title}${film.year ? ` (${film.year})` : ''}` : tittelOgÅr(navn).title],
      ['Sjanger', film?.genres?.join(', ')],
      ['Varighet', mi.varighet],
      ['Størrelse', mi.størrelse],
      ['Oppløsning', mi.oppløsning],
      ['Bitrate', mi.bitrate],
      ['Bildefrekvens', mi.bildefrekvens],
      ['Audio', mi.lyd],
      ['Språk', mi.språk],
      ['Undertekster', mi.undertekster],
      ['Kilde', kilde(navn)],
    ];
    const deler = [];
    if (film?.poster) deler.push(`[center][img]${film.poster}[/img][/center]\n`);
    deler.push(seksjon('Generelt'));
    deler.push(felt.map(([k, v]) => `[b]${k}:[/b] ${v || ''}`).join('\n') + '\n');
    deler.push(seksjon('Beskrivelse'));
    deler.push(`${film?.overview || ''}\n`);
    deler.push(seksjon('Skjermdumper'));
    deler.push('[spoiler]\n\n[/spoiler]\n');
    deler.push(seksjon('Trailer'));
    deler.push('');
    return deler.join('\n');
  }

  async function tmdb(navn, kategori, imdbUrl) {
    const imdb = (String(imdbUrl || '').match(/tt\d{7,9}/) || [])[0] || '';
    const { title, year } = tittelOgÅr(navn);
    if (!imdb && title.length < 2) return null;
    const kind = kategori === '2' || SESONG.test(navn) ? 'tv' : 'movie';
    const språk = NBX.verktøy?.språkFraNavn?.(navn) || '';
    try {
      const f = await api.runtime.sendMessage({ type: 'film', imdb, title, year, kind, språk });
      return f?.source === 'tmdb' ? f : null;
    } catch {
      return null;
    }
  }

  function beskrivelseKnapp() {
    const skjema = document.querySelector('#content form[action*="takeupload"]');
    const tekst = skjema?.querySelector('textarea[name="descr"]');
    if (!tekst || skjema.querySelector('.nbx-op-lag')) return;
    const knapp = lag('button', 'nbx-op-lag', 'Lag beskrivelse');
    knapp.type = 'button';
    knapp.title = 'Fyll inn en mal med MediaInfo (lim den inn i feltet under først) og plakat, sjangre og handling fra TMDB';
    const status = lag('span', 'nbx-op-status');
    knapp.addEventListener('click', async () => {
      const navn = skjema.querySelector('input[name="name"]')?.value || '';
      const kat = skjema.querySelector('select[name="main"]')?.value || '0';
      const mi = fraMediaInfo(skjema.querySelector('textarea[name="mediainfo"]')?.value || '');
      knapp.disabled = true;
      status.textContent = 'Henter fra TMDB …';
      const film = ['1', '2', '0'].includes(kat) ? await tmdb(navn, kat, skjema.querySelector('input[name="infourl"]')?.value) : null;
      const mal = lagMal(navn, mi, film);
      tekst.value = tekst.value.trim() ? `${tekst.value.replace(/\s+$/, '')}\n\n${mal}` : mal;
      tekst.dispatchEvent(new Event('input', { bubbles: true }));
      const mangler = [];
      if (!film) mangler.push('fant ikke tittelen på TMDB');
      if (!Object.keys(mi).length) mangler.push('MediaInfo-feltet er tomt');
      status.textContent = mangler.length ? `Ferdig, men ${mangler.join(' og ')}` : 'Ferdig';
      knapp.disabled = false;
    });
    // Bakerst på raden med BBCode-knappene (B, I, URL …), ellers over tekstfeltet
    const rad = skjema.querySelector('#div_descr .tagButtons');
    if (rad) rad.append(knapp, status);
    else tekst.before(lag('div', 'nbx-op-verktoy', knapp, status));
  }

  // Merknaden under «Torrent navn» har en skrivefeil («filavn»)
  function merknad() {
    const felt = document.querySelector('#content form input[name="name"]');
    for (const n of felt?.parentElement?.childNodes || []) {
      if (n.nodeType === Node.TEXT_NODE && n.nodeValue.includes('filavn')) n.nodeValue = n.nodeValue.replace('filavn', 'filnavn');
    }
  }

  NBX.liste.push(
    { navn: 'Opplasting: sjekk av releasenavnet', sider: ['upload'], kjør: navnesjekk },
    { navn: 'Opplasting: lag beskrivelse', sider: ['upload'], kjør: beskrivelseKnapp },
    { navn: 'Opplasting: rett skrivefeil i merknaden', sider: ['upload'], kjør: merknad },
  );
})();
