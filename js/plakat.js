// Designupgrade — plakat og handling på torrentsiden (details.php)
// ---------------------------------------------------------------
// 1) På torrentlister husker vi hvilken IMDb-id hver torrent har
//    (detaljsiden viser den ikke).
// 2) På detaljsiden vises en toppdel med plakat, tittel, år, status,
//    rating, sjangre, ID-er og handling fra TMDB (krever TMDB-nøkkel).
//    For enkeltepisoder (S05E10) også episodens tittel, sendedato og handling.
//    En TMDB-lenke i beskrivelsen brukes først, så IMDb-id, så tittelen.
//    Trailer (YouTube) og når neste episode kommer, hentes også fra TMDB.
// 3) For musikk: cover, type, spor, spilletid, plateselskap, sjangre og
//    sporliste fra Deezer eller MusicBrainz (ingen nøkkel).
// 4) For lydbøker og e-bøker: omslag, forfatter, oppleser (lydbøker), forlag, sjangre og omtale
//    fra Nasjonalbiblioteket (ingen nøkkel).

(() => {
  'use strict';
  const NBX = (globalThis.NBX = globalThis.NBX || { liste: [] });
  const api = globalThis.browser ?? globalThis.chrome;

  const UKAS_TORRENT = 113905; // tråden i forumet
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  // Setter inn ferdig HTML (alle verdier er escapet med esc()) uten innerHTML
  const settHtml = (el, html) => el.replaceChildren(...new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html').body.childNodes);
  const txt = (el) => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');
  // Sider hentet fra serveren tolkes uten <style> og <link> (se lesSide i liste.js): ellers
  // brukte Firefox tomme stilark på de neste sidene.
  const lesSide = (html) => new DOMParser().parseFromString(
    String(html).replace(/<style\b[\s\S]*?<\/style\s*>/gi, '').replace(/<link\b[^>]*>/gi, ''), 'text/html');

  // ---------- 1) Husk IMDb-id fra torrentlister ----------
  function huskImdb(scope = document) {
    const store = {};
    scope.querySelectorAll('table.torrentTable tr, #torrentTable tr').forEach((tr) => {
      // Bare ekte torrentrader: ikke «reqdetails.php?id=» på ønskesiden (ønske-id ≠ torrent-id),
      // og ikke rader uten nedlastingslenke (der finnes heller ingen IMDb-info å lære av)
      if (!tr.querySelector('a[href*="download.php"]')) return;
      const a = [...tr.querySelectorAll('a[href*="details.php?id="]')].find((x) => !/reqdetails/i.test(x.getAttribute('href')));
      const imdb = (tr.innerHTML.match(/imdb\.com\/title\/(tt\d{7,9})/) || [])[1];
      const tid = a && (a.getAttribute('href').match(/[?&]id=(\d+)/) || [])[1];
      if (tid) store['i:' + tid] = imdb || '-'; // «-» = vet at den ikke har IMDb-id
    });
    if (Object.keys(store).length) api.storage.local.set(store).catch(() => {});
  }

  NBX.liste.push({
    navn: 'Husk IMDb-id fra torrentlister',
    kjør() {
      huskImdb();
      // «Alternativer» og andre lister på detaljsiden lastes med AJAX
      const details = document.getElementById('details');
      if (details) new MutationObserver(() => huskImdb(details)).observe(details, { childList: true, subtree: true });
    },
  });

  // ---------- 2) Toppdel på detaljsiden ----------
  async function finnImdb(tid, name) {
    const key = 'i:' + tid;
    const saved = (await api.storage.local.get(key))[key];
    if (saved) return saved === '-' ? null : saved;
    const onPage = (document.getElementById('content')?.innerHTML.match(/imdb\.com\/title\/(tt\d{7,9})/) || [])[1];
    if (onPage) return onPage;
    if (!name) return null;
    // Ikke sett i en liste ennå: søk etter releasenavnet på siden (ett kall). Svaret huskes også
    // når torrenten ikke står i søkeresultatet (f.eks. en som venter på godkjenning), ellers ble
    // det søkt på nytt hver gang torrentsiden ble åpnet. Står den i en liste senere, læres
    // IMDb-id-en der (huskImdb).
    try {
      const r = await fetch('/browse.php?search=' + encodeURIComponent(name), { credentials: 'include' });
      if (!r.ok) return null;
      const doc = lesSide(await r.text());
      const row = [...doc.querySelectorAll('#torrentTable tr')].find((tr) => tr.querySelector(`a[href*="details.php?id=${tid}"]`));
      const imdb = row && (row.innerHTML.match(/imdb\.com\/title\/(tt\d{7,9})/) || [])[1];
      // Uten raden: bare når svaret er en vanlig side for en innlogget bruker
      if (row || doc.querySelector('a[href*="logout"]')) api.storage.local.set({ [key]: imdb || '-' }).catch(() => {});
      return imdb || null;
    } catch {
      return null;
    }
  }

  // Lenker, bilder og tekst i selve beskrivelsen, så lenker i kommentarer ikke tas med.
  // Lenkene går via redir.php?url=… og er kodet der, så både adressen og teksten leses.
  function beskrivelsesKilder(details) {
    const tittel = [...details.querySelectorAll('li.title')].find((li) => /\bbeskrivelse\b/i.test(txt(li)));
    const item = tittel?.nextElementSibling;
    if (!item) return [];
    const kilder = [...item.querySelectorAll('a[href], img[src]')].map((el) => {
      const h = el.getAttribute('href') || el.getAttribute('src') || '';
      try { return decodeURIComponent(h); } catch { return h; }
    });
    kilder.push(item.textContent);
    return kilder;
  }

  // TMDB-lenke i beskrivelsen (f.eks. «TMDB.......: https://www.themoviedb.org/tv/243518»)
  function tmdbFraBeskrivelse(details) {
    for (const k of beskrivelsesKilder(details)) {
      const m = k.match(/themoviedb\.org\/(movie|tv)\/(\d{1,9})/i);
      if (m) return { kind: m[1].toLowerCase(), id: m[2] };
    }
    return null;
  }

  // Steam-id fra en lenke til Steam-butikken i beskrivelsen, ellers fra et bilde hentet fra Steam
  function steamFraBeskrivelse(details) {
    const kilder = beskrivelsesKilder(details);
    for (const rx of [/store\.steampowered\.com\/(?:agecheck\/)?app\/(\d{1,9})/i, /steamcommunity\.com\/app\/(\d{1,9})/i, /steamstatic\.com\/(?:store_item_assets\/)?steam\/apps\/(\d{1,9})\//i]) {
      for (const k of kilder) {
        const m = k.match(rx);
        if (m) return m[1];
      }
    }
    return '';
  }

  // Tittel og år fra releasenavnet, brukt til data er hentet (og uten treff)
  function fraNavn(name) {
    const parts = String(name).split(/[.\s_]+/);
    const out = [];
    let year = '';
    let ep = '';
    for (const p of parts) {
      if (/^(19|20)\d{2}$/.test(p) && out.length) { year = p; break; }
      if (/^S\d{1,2}(E\d{1,3})*$/i.test(p)) { ep = p.toUpperCase(); break; }
      if (/^(NORWEGIAN|NORDIC|SWEDISH|DANISH|FINNISH|\d{3,4}p|WEB-?DL|BluRay|HDTV|COMPLETE|REPACK|PROPER)$/i.test(p)) break;
      out.push(p);
    }
    return { title: out.join(' ') || name, year, ep };
  }

  // Etikett → verdi fra «Teknisk/Tracker informasjon»
  function info(details) {
    const out = {};
    details.querySelectorAll('.ulTable ul').forEach((ul) => {
      const [k, v] = ul.children;
      if (k && v) out[txt(k).replace(/:$/, '').toLowerCase()] = txt(v);
    });
    return out;
  }

  const STATUS_CLASS = { 'Pågående': 'nbx-st-on', 'I produksjon': 'nbx-st-on', 'Avsluttet': 'nbx-st-off', 'Avlyst': 'nbx-st-off' };

  function idBadge(kind, label, id, href) {
    return id ? `<a class="nbx-id nbx-id-${kind}" href="${esc(href)}" target="_blank" rel="noopener noreferrer"><i>${label}</i>${esc(id)}</a>` : '';
  }

  function runtime(min) {
    if (!min) return '';
    const h = Math.floor(min / 60);
    return h ? `${h} t ${min % 60} min` : `${min} min`;
  }

  function fyll(hero, f, rel) {
    hero.classList.remove('nbx-loading');
    const title = f.title || rel.title;
    const year = f.year || rel.year;
    settHtml(hero.querySelector('.nbx-hero-title'), `${esc(title)}${year ? ` <span class="nbx-hero-year">(${esc(year)})</span>` : ''}`);

    const poster = hero.querySelector('.nbx-hero-poster');
    if (f.poster) {
      const img = new Image();
      img.alt = '';
      img.decoding = 'async';
      img.onload = () => { poster.replaceChildren(img); poster.classList.add('nbx-has-img'); };
      img.src = f.poster;
    } else {
      poster.classList.add('nbx-noimg');
    }
    if (f.backdrop || f.poster) {
      const bg = hero.querySelector('.nbx-hero-bg');
      bg.style.backgroundImage = `url("${f.backdrop || f.poster}")`;
      if (!f.backdrop) bg.classList.add('nbx-blur');
    }

    const line = [];
    if (f.status) line.push(`<b class="${STATUS_CLASS[f.status] || ''}">${esc(f.status)}</b>`);
    if (f.kind === 'tv') {
      if (f.seasons) line.push(`${f.seasons} ${f.seasons === 1 ? 'sesong' : 'sesonger'}`);
      if (f.episodes) line.push(`${f.episodes} episoder`);
    } else if (f.runtime) {
      line.push(runtime(f.runtime));
    }
    settHtml(hero.querySelector('.nbx-hero-status'), line.map((x) => `<span>${x}</span>`).join(''));

    const badges = [];
    if (f.vote) badges.push(`<span class="nbx-b nbx-b-vote" title="TMDB-rating">★ ${esc(f.vote.toFixed(1))}</span>`);
    (f.genres || []).forEach((g) => badges.push(`<span class="nbx-b nbx-b-genre">${esc(g)}</span>`));
    if (f.imdb) badges.push(idBadge('imdb', 'IMDb', f.imdb, `https://www.imdb.com/title/${f.imdb}/`));
    if (f.tmdbId) badges.push(idBadge('tmdb', 'TMDB', f.tmdbId, `https://www.themoviedb.org/${f.kind === 'tv' ? 'tv' : 'movie'}/${f.tmdbId}`));
    if (f.tvdbId) badges.push(idBadge('tvdb', 'TVDB', f.tvdbId, `https://thetvdb.com/dereferrer/series/${f.tvdbId}`));
    settHtml(hero.querySelector('.nbx-hero-badges'), badges.join(''));

    const plot = hero.querySelector('.nbx-hero-plot');
    if (f.overview) plot.textContent = f.overview;
    else if (f.source === 'nokey') plot.innerHTML = '<span class="nbx-hint">Legg inn en TMDB-nøkkel i Designupgrade-popupen (verktøylinja) for å få plakat, handling, sjangre og status.</span>';
    else plot.remove();
  }

  // Enkeltepisode (S05E10): «S05E10 · «Episodetittel» · 45 min · sendt 12. mars 2026» under
  // tittelen, og handlingen for episoden i stedet for seriens (når TMDB har den).
  function fyllEpisode(hero, epi) {
    const nr = `S${String(epi.s).padStart(2, '0')}E${String(epi.e).padStart(2, '0')}`;
    const deler = [`<b>${nr}</b>`];
    if (epi.name) deler.push(`<span>«${esc(epi.name)}»</span>`);
    if (epi.runtime) deler.push(`<span>${esc(runtime(epi.runtime))}</span>`);
    const d = epi.airDate ? new Date(epi.airDate + 'T12:00:00') : null;
    if (d && !isNaN(d)) deler.push(`<i>${d > new Date() ? 'sendes' : 'sendt'} ${esc(d.toLocaleDateString('nb-NO', { day: 'numeric', month: 'long', year: 'numeric' }))}</i>`);
    const el = document.createElement('div');
    el.className = 'nbx-hero-episode';
    settHtml(el, deler.join(''));
    hero.querySelector('.nbx-hero-title').after(el);
    if (epi.overview) {
      let plot = hero.querySelector('.nbx-hero-plot');
      if (!plot) {
        plot = document.createElement('p');
        plot.className = 'nbx-hero-plot';
        hero.querySelector('.nbx-hero-badges').after(plot);
      }
      plot.textContent = epi.overview;
    }
  }

  // Når neste episode kommer: «Neste episode i morgen (S04E11)», «Sesong 3 starter 15. januar»
  function nesteTekst({ s, e, dato }) {
    const d = new Date(dato + 'T12:00:00');
    const idag = new Date();
    idag.setHours(12, 0, 0, 0);
    const dager = Math.round((d - idag) / 864e5);
    if (!(dager >= 0)) return '';
    const når = dager === 0 ? 'i dag' : dager === 1 ? 'i morgen' : dager < 7 ? d.toLocaleDateString('nb-NO', { weekday: 'long' })
      : d.toLocaleDateString('nb-NO', { day: 'numeric', month: 'long', ...(d.getFullYear() !== idag.getFullYear() && { year: 'numeric' }) });
    return e === 1 ? `Sesong ${s} starter ${når}` : `Neste episode ${når} (S${String(s).padStart(2, '0')}E${String(e).padStart(2, '0')})`;
  }
  async function trailerOgNeste(hero, film, sesong) {
    const x = await api.runtime.sendMessage({ type: 'film-ekstra', kind: film.kind, id: String(film.tmdbId), sesong }).catch(() => null);
    if (x?.trailer) {
      const a = document.createElement('a');
      a.className = 'nbx-trailer';
      a.href = `https://www.youtube.com/watch?v=${x.trailer}`;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.title = 'Se traileren på YouTube';
      settHtml(a, '<svg viewBox="0 0 24 24" width="11" height="11" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg>Trailer');
      const badges = hero.querySelector('.nbx-hero-badges');
      const vote = badges.querySelector('.nbx-b-vote');
      if (vote) vote.after(a); else badges.prepend(a);
    }
    const neste = x?.neste && nesteTekst(x.neste);
    if (neste) {
      const n = document.createElement('span');
      n.className = 'nbx-neste';
      n.textContent = neste;
      hero.querySelector('.nbx-hero-status').append(n);
    }
  }

  // ---------- 3) Musikk ----------
  const MUSIKK_TYPE = { album: 'Album', singel: 'Singel', ep: 'EP', samling: 'Samlealbum', diskografi: 'Diskografi' };
  const lengde = (sek) => {
    const min = Math.round((sek || 0) / 60);
    return !min ? '' : min >= 60 ? `${Math.floor(min / 60)} t ${min % 60} min` : `${min} min`;
  };
  const mmss = (sek) => (sek ? `${Math.floor(sek / 60)}:${String(sek % 60).padStart(2, '0')}` : '');

  // ferdig = false: søketreffet er klart (cover og tittel), detaljene hentes fortsatt.
  // Kalles to ganger da, så alt her må tåle å kjøres på nytt.
  function fyllMusikk(hero, m, navn, ferdig = true) {
    hero.classList.toggle('nbx-loading', !ferdig);
    const t = m.tolket || {};
    const funnet = m.source === 'deezer' || m.source === 'musicbrainz';
    const artistSide = funnet ? m.kind === 'artist' : t.type === 'diskografi'; // diskografi: artisten
    const artist = funnet ? m.artist : t.va ? 'Diverse artister' : t.artist;
    const tittel = (artistSide ? artist : funnet ? m.title : t.album) || navn;
    const år = artistSide ? '' : (funnet && m.year) || t.year;
    settHtml(hero.querySelector('.nbx-hero-title'),
      `${!artistSide && artist ? `<span class="nbx-hero-artist">${esc(artist)}</span>` : ''}${esc(tittel)}${år ? ` <span class="nbx-hero-year">(${esc(år)})</span>` : ''}`);

    // Coveret (og et uskarpt cover bak) når bildet faktisk finnes: MusicBrainz har ikke alltid cover
    const poster = hero.querySelector('.nbx-hero-poster');
    if (funnet && m.cover && poster.dataset.cover === m.cover) {
      // samme cover som i første runde
    } else if (funnet && m.cover) {
      poster.dataset.cover = m.cover;
      const img = new Image();
      img.alt = '';
      img.decoding = 'async';
      img.onload = () => {
        poster.replaceChildren(img);
        poster.classList.add('nbx-has-img');
        const bg = hero.querySelector('.nbx-hero-bg');
        bg.style.backgroundImage = `url("${img.src.replace(/["\\]/g, '')}")`;
        bg.classList.add('nbx-blur');
      };
      img.onerror = () => {
        if (m.coverFull && img.src !== m.coverFull) img.src = m.coverFull; // miniatyren mangler hos Cover Art Archive
        else poster.classList.add('nbx-noimg');
      };
      img.src = m.cover;
    } else {
      poster.classList.add('nbx-noimg');
    }

    const linje = [];
    const type = artistSide ? 'diskografi' : (funnet && m.type) || t.type;
    if (MUSIKK_TYPE[type]) linje.push(`<b>${MUSIKK_TYPE[type]}</b>`);
    if (funnet && artistSide) {
      if (m.albums) linje.push(`${esc(m.albums)} utgivelser på Deezer`);
      if (m.fans) linje.push(`${esc(Number(m.fans).toLocaleString('nb-NO'))} fans`);
    } else if (funnet) {
      if (m.tracks) linje.push(`${esc(m.tracks)} spor`);
      if (m.duration) linje.push(lengde(m.duration));
      if (m.label && !/^\[.*\]$/.test(m.label)) linje.push(`<span title="Plateselskap">${esc(m.label)}</span>`);
    }
    settHtml(hero.querySelector('.nbx-hero-status'), linje.map((x) => `<span>${x}</span>`).join(''));

    const badges = (funnet ? m.genres || [] : []).map((g) => `<span class="nbx-b nbx-b-genre">${esc(g)}</span>`);
    if (m.source === 'deezer') badges.push(idBadge('deezer', 'Deezer', artistSide ? 'Artisten' : 'Hør', m.link));
    if (m.source === 'musicbrainz') badges.push(idBadge('mb', 'MusicBrainz', 'Utgivelsen', m.link));
    settHtml(hero.querySelector('.nbx-hero-badges'), badges.join(''));

    // Sporliste (album) eller albumliste (diskografi). Lange lister viser de første 12.
    const plot = hero.querySelector('.nbx-hero-plot, .nbx-hero-spor');
    const liste = !funnet ? [] : artistSide ? m.album || [] : (m.spor || []).map(([n, sek]) => [n, mmss(sek)]);
    if (!liste.length && !funnet && m.manglerTilgang && plot) {
      settHtml(plot, '<span class="nbx-hint">Klikk på Designupgrade-ikonet og «Gi tilgang» for å få cover og albuminfo fra Deezer.</span>');
      return;
    }
    if (!liste.length) { if (ferdig) plot?.remove(); return; }
    const vis = liste.length > 16 ? 12 : liste.length;
    const boks = document.createElement('div');
    boks.className = 'nbx-hero-spor';
    settHtml(boks, `<ol class="nbx-spor${artistSide ? ' nbx-albumliste' : ''}">${liste.map(([n, x], i) =>
      `<li${i >= vis ? ' class="nbx-ekstra"' : ''}><span>${esc(n)}</span>${x ? `<i>${esc(x)}</i>` : ''}</li>`).join('')}</ol>`);
    if (vis < liste.length) {
      const knapp = document.createElement('button');
      knapp.type = 'button';
      knapp.className = 'nbx-vis-alle';
      knapp.textContent = `Vis alle ${liste.length} ${artistSide ? 'album' : 'spor'}`;
      knapp.addEventListener('click', () => { boks.classList.add('nbx-alle'); knapp.remove(); });
      boks.append(knapp);
    }
    plot ? plot.replaceWith(boks) : hero.querySelector('.nbx-hero-badges').after(boks);
  }

  // ---------- 4) Lydbøker ----------
  // Som fyllMusikk: kalles først med søketreffet (ferdig = false), så med detaljene.
  function fyllBok(hero, b, navn, ferdig = true, ebok = false) {
    hero.classList.toggle('nbx-loading', !ferdig);
    const t = b.tolket || {};
    const funnet = b.source === 'nb';
    const forfatter = funnet ? b.author : t.author;
    const tittel = (funnet ? b.title : t.title) || navn;
    const under = funnet ? b.subtitle : '';
    const år = (funnet && b.year) || t.year;
    settHtml(hero.querySelector('.nbx-hero-title'),
      `${forfatter ? `<span class="nbx-hero-artist">${esc(forfatter)}</span>` : ''}${esc(tittel)}${under ? `<span class="nbx-hero-undertittel">: ${esc(under)}</span>` : ''}${år ? ` <span class="nbx-hero-year">(${esc(år)})</span>` : ''}`);

    const poster = hero.querySelector('.nbx-hero-poster');
    if (funnet && b.cover && poster.dataset.cover !== b.cover) {
      poster.dataset.cover = b.cover;
      const img = new Image();
      img.alt = '';
      img.decoding = 'async';
      img.onload = () => {
        poster.replaceChildren(img);
        poster.classList.add('nbx-has-img');
        const bg = hero.querySelector('.nbx-hero-bg');
        bg.style.backgroundImage = `url("${img.src.replace(/["\\]/g, '')}")`;
        bg.classList.add('nbx-blur');
      };
      img.onerror = () => poster.classList.add('nbx-noimg');
      img.src = b.cover;
    } else if (!funnet || !b.cover) {
      poster.classList.add('nbx-noimg');
    }

    const linje = [ebok ? '<b>E-bok</b>' : '<b>Lydbok</b>'];
    if (funnet && b.narrator && !ebok) linje.push(`Lest av ${esc(b.narrator)}`);
    if (funnet && b.publisher) linje.push(`<span title="Forlag">${esc(b.publisher)}</span>`);
    settHtml(hero.querySelector('.nbx-hero-status'), linje.map((x) => `<span>${x}</span>`).join(''));

    const badges = (funnet ? b.genres || [] : []).map((g) => `<span class="nbx-b nbx-b-genre">${esc(g)}</span>`);
    if (funnet) badges.push(idBadge('nb', 'Nasjonalbiblioteket', 'Boka', b.link));
    settHtml(hero.querySelector('.nbx-hero-badges'), badges.join(''));

    const plot = hero.querySelector('.nbx-hero-plot');
    if (plot && funnet && b.summary) plot.textContent = b.summary;
    else if (plot && ferdig) plot.remove();
  }

  // ---------- Podkaster ----------
  // Omslag, utgiver og sjangre fra Apple Podcasts (eller PodMe og Podimo, for podkaster som bare finnes der),
  // og episoden (tittel, dato, lengde og beskrivelse) når releasen er én episode. Sesong, episode,
  // dato og kilde fra releasenavnet.
  const datoFmt = (d, valg) => new Date(d).toLocaleDateString('nb-NO', { timeZone: 'Europe/Oslo', ...valg });
  const HEL_DATO = { day: 'numeric', month: 'long', year: 'numeric' };
  function podDatoTekst(fra, til) {
    const a = fra + 'T12:00:00Z';
    if (!til) return datoFmt(a, HEL_DATO);
    const b = datoFmt(til + 'T12:00:00Z', HEL_DATO);
    if (fra.slice(0, 7) === til.slice(0, 7)) return `${+fra.slice(8, 10)}.–${b}`; // 7.–9. desember 2026
    return `${datoFmt(a, fra.slice(0, 4) === til.slice(0, 4) ? { day: 'numeric', month: 'long' } : HEL_DATO)} – ${b}`;
  }
  function podDelTekst(t) {
    const s = t.sesong ? `Sesong ${t.sesong}${t.sesongTil ? `–${t.sesongTil}` : ''}` : '';
    const e = t.ep ? `${s ? 'episode' : 'Episode'} ${t.ep}${t.epTil ? `–${t.epTil}` : ''}` : '';
    return [s, e].filter(Boolean).join(', ');
  }
  function fyllPodkast(hero, p, navn, ferdig = true) {
    hero.classList.toggle('nbx-loading', !ferdig);
    const t = p.tolket || {};
    const funnet = p.source === 'itunes' || p.source === 'podme' || p.source === 'podimo';
    const e = funnet ? p.episode : null;
    const tittel = (funnet ? p.name : t.navn) || navn;
    let under = (e && e.title) || t.undertittel || '';
    if (under) under = under[0].toUpperCase() + under.slice(1);
    settHtml(hero.querySelector('.nbx-hero-title'),
      `${funnet && p.artist ? `<span class="nbx-hero-artist">${esc(p.artist)}</span>` : ''}${esc(tittel)}${under ? `<span class="nbx-hero-undertittel">: ${esc(under)}</span>` : ''}`);

    const poster = hero.querySelector('.nbx-hero-poster');
    if (funnet && p.cover && poster.dataset.cover !== p.cover) {
      poster.dataset.cover = p.cover;
      const img = new Image();
      img.alt = '';
      img.decoding = 'async';
      img.onload = () => {
        poster.replaceChildren(img);
        poster.classList.add('nbx-has-img');
        const bg = hero.querySelector('.nbx-hero-bg');
        bg.style.backgroundImage = `url("${img.src.replace(/["\\]/g, '')}")`;
        bg.classList.add('nbx-blur');
      };
      img.onerror = () => poster.classList.add('nbx-noimg');
      img.src = p.cover;
    } else if (!funnet || !p.cover) {
      poster.classList.add('nbx-noimg');
    }

    const linje = ['<b>Podkast</b>'];
    const del = podDelTekst(t);
    if (del) linje.push(esc(del));
    const dato = e?.date ? datoFmt(e.date, HEL_DATO) : t.dato ? podDatoTekst(t.dato, t.til) : t.år;
    if (dato) linje.push(esc(dato));
    if (e?.minutes) linje.push(esc(runtime(e.minutes)));
    if (t.komplett) linje.push('Komplett');
    if (t.kilde) linje.push(`<span title="Kilde">${esc(t.kilde)}</span>`);
    settHtml(hero.querySelector('.nbx-hero-status'), linje.map((x) => `<span>${x}</span>`).join(''));

    const badges = (funnet ? p.genres || [] : []).map((g) => `<span class="nbx-b nbx-b-genre">${esc(g)}</span>`);
    if (funnet && p.podmeLink) badges.push(idBadge('podme', 'PodMe', 'Podkasten', p.podmeLink)); // release fra PodMe, data fra Apple
    const lenke = (e && e.link) || (funnet && p.link);
    const [kind, tjeneste] = { podme: ['podme', 'PodMe'], podimo: ['podimo', 'Podimo'] }[p.source] || ['apple', 'Apple Podcasts'];
    if (lenke) badges.push(idBadge(kind, tjeneste, e && e.link ? 'Episoden' : 'Podkasten', lenke));
    settHtml(hero.querySelector('.nbx-hero-badges'), badges.join(''));

    const plot = hero.querySelector('.nbx-hero-plot');
    if (plot && e?.description) plot.textContent = e.description;
    else if (plot && ferdig && funnet && p.description) plot.textContent = p.description; // podkastens beskrivelse
    else if (plot && ferdig && !funnet && p.manglerTilgang) settHtml(plot, '<span class="nbx-hint">Klikk på Designupgrade-ikonet og «Gi tilgang» for å få omslag og info fra Apple Podcasts, PodMe og Podimo.</span>');
    else if (plot && ferdig && !funnet && p.feil) settHtml(plot, '<span class="nbx-hint">Fikk ikke svar fra Apple Podcasts, PodMe eller Podimo akkurat nå. Last siden på nytt om litt.</span>');
    else if (plot && ferdig) plot.remove();
  }

  // ---------- 5) Spill ----------
  // Cover, omtale, stikkord, utvikler og utgivelsesdato fra Steam. Plattformen fra releasenavnet.
  const PLATTFORM = { PS1: 'PlayStation', PS2: 'PlayStation 2', PS3: 'PlayStation 3', PS4: 'PlayStation 4', PS5: 'PlayStation 5', Switch: 'Nintendo Switch' };
  function fyllSpill(hero, s, navn) {
    hero.classList.remove('nbx-loading');
    const t = s.tolket || {};
    const funnet = s.source === 'steam';
    const tittel = (funnet ? s.name : t.title) || navn;
    // Datoen slik Steam viser den (butikkens tid, ikke norsk tid)
    const dato = funnet && s.released ? new Date(s.released * 1000) : null;
    const STEAM_TID = { timeZone: 'America/Los_Angeles' };
    const år = dato ? dato.toLocaleDateString('nb-NO', { ...STEAM_TID, year: 'numeric' }) : t.year;
    settHtml(hero.querySelector('.nbx-hero-title'), `${esc(tittel)}${år ? ` <span class="nbx-hero-year">(${esc(år)})</span>` : ''}`);

    const poster = hero.querySelector('.nbx-hero-poster');
    if (funnet && s.cover) {
      const img = new Image();
      img.alt = '';
      img.decoding = 'async';
      img.onload = () => {
        poster.replaceChildren(img);
        poster.classList.add('nbx-has-img');
        if (s.wide) poster.classList.add('nbx-bred');
      };
      img.onerror = () => poster.classList.add('nbx-noimg');
      img.src = s.cover;
      // Bakgrunnsbildet fra Steam-biblioteket, ellers coveret uskarpt
      const bg = hero.querySelector('.nbx-hero-bg');
      bg.style.backgroundImage = `url("${String(s.hero || s.cover).replace(/["\\]/g, '')}")`;
      if (!s.hero) bg.classList.add('nbx-blur');
    } else {
      poster.classList.add('nbx-noimg');
    }

    const linje = [`<b>${funnet && s.dlc ? 'Tillegg' : 'Spill'}</b>`];
    if (t.platform) linje.push(esc(PLATTFORM[t.platform] || t.platform));
    if (funnet) {
      const utviklere = s.developers || [];
      if (utviklere.length) linje.push(`<span title="Utvikler">${esc(utviklere.slice(0, 2).join(', '))}</span>`);
      const utgiver = (s.publishers || []).find((u) => !utviklere.includes(u));
      if (utgiver) linje.push(`<span title="Utgiver">${esc(utgiver)}</span>`);
      if (dato) linje.push(`Utgitt ${esc(dato.toLocaleDateString('nb-NO', { ...STEAM_TID, day: 'numeric', month: 'long', year: 'numeric' }))}`);
    }
    settHtml(hero.querySelector('.nbx-hero-status'), linje.map((x) => `<span>${x}</span>`).join(''));

    const badges = [];
    if (funnet && s.reviews) {
      const om = `${s.reviews.label ? s.reviews.label + ' · ' : ''}${Number(s.reviews.count).toLocaleString('nb-NO')} anmeldelser på Steam`;
      badges.push(`<span class="nbx-b nbx-b-vote" title="${esc(om)}">${esc(s.reviews.percent)} % positive</span>`);
    }
    (funnet ? s.tags || [] : []).forEach((g) => badges.push(`<span class="nbx-b nbx-b-genre">${esc(g)}</span>`));
    if (funnet) badges.push(idBadge('steam', 'Steam', String(s.appid), s.link));
    settHtml(hero.querySelector('.nbx-hero-badges'), badges.join(''));

    const plot = hero.querySelector('.nbx-hero-plot');
    if (funnet && s.description) plot.textContent = s.description;
    else if (!funnet && s.manglerTilgang) settHtml(plot, '<span class="nbx-hint">Klikk på Designupgrade-ikonet og «Gi tilgang» for å få cover og info fra Steam.</span>');
    else plot.remove();
  }

  // ---------- 6) Sidens egne knapper for godkjenning ----------
  // Når siden viser «Godkjenn» og «Forkast» over toppen, står de i stedet ved «Last ned».
  // Knappene trykker på sidens egne, så det som skjer er det samme. «Forkast» må trykkes to ganger.
  const IKON = {
    ja: '<path d="m5 12 4.5 4.5L19 7"/>',
    nei: '<path d="M6 6l12 12M18 6 6 18"/>',
  };
  function godkjenning(wrap, hero) {
    const sidens = [...wrap.querySelectorAll(':scope > p input[type="button"][onclick*="approval.php"]')];
    const godkjenn = sidens.find((k) => !/delete=/.test(k.getAttribute('onclick')));
    const forkast = sidens.find((k) => /delete=/.test(k.getAttribute('onclick')));
    if (!godkjenn && !forkast) return;
    const boks = document.createElement('div');
    boks.className = 'nbx-hero-godkj';
    const knapp = (klasse, tekst, ikon) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = klasse;
      settHtml(b, `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IKON[ikon]}</svg><span>${esc(tekst)}</span>`);
      boks.append(b);
      return b;
    };
    const trykk = (sin) => {
      boks.querySelectorAll('button').forEach((b) => { b.disabled = true; });
      sin.click();
    };
    if (godkjenn) knapp('nbx-godkjenn', 'Godkjenn', 'ja').addEventListener('click', () => trykk(godkjenn));
    if (forkast) {
      const b = knapp('nbx-forkast', 'Forkast', 'nei');
      let tidsfrist = 0;
      b.addEventListener('click', () => {
        if (b.classList.contains('nbx-bekreft')) {
          clearTimeout(tidsfrist);
          trykk(forkast);
          return;
        }
        b.classList.add('nbx-bekreft');
        b.querySelector('span').textContent = 'Bekreft forkast';
        tidsfrist = setTimeout(() => {
          b.classList.remove('nbx-bekreft');
          b.querySelector('span').textContent = 'Forkast';
        }, 4000);
      });
    }
    const foot = hero.querySelector('.nbx-hero-foot');
    foot.insertBefore(boks, foot.querySelector('.nbx-hero-dl'));
    foot.classList.add('nbx-med-godkj');
    sidens[0].closest('p').style.display = 'none';
  }

  NBX.liste.push({
    navn: 'Plakat og handling på torrentsiden',
    sider: ['details'],
    async kjør() {
      const tid = new URLSearchParams(location.search).get('id');
      const details = document.getElementById('details');
      if (!tid || !details || document.querySelector('.nbx-hero')) return;
      const wrap = details.parentElement;
      const h2 = wrap.querySelector(':scope > h2');
      const name = txt(h2);
      const rel = fraNavn(name);
      const inf = info(details);
      const erMusikk = /^musikk$/i.test(inf['kategori'] || '');
      const erLydbok = /^lydb/i.test(inf['kategori'] || '');
      const erEbok = /^tidsskrift$/i.test(inf['kategori'] || '') && /^e-?b(ø|o)ker$/i.test(inf['medium'] || ''); // e-bøker ligger under Tidsskrift
      const erSpill = /^spill$/i.test(inf['kategori'] || '');
      const erPodkast = /^podcasts?$/i.test(inf['kategori'] || '');
      const dl = details.querySelector('a[href*="download.php"]');
      const peers = txt([...details.querySelectorAll('li.title')].find((li) => /seedere?/i.test(txt(li))));
      const seed = (peers.match(/(\d+)\s*seedere?/i) || [])[1];
      const leech = (peers.match(/(\d+)\s*leechere?/i) || [])[1];

      // «Foreslå som ukas torrent» åpner tråden med lenken ferdig skrevet inn (lenker.js). Ikke på
      // torrenter som er freeleech fra før, eller som venter på godkjenning.
      const kanForeslås = dl && !/^ja/i.test(inf['freeleech'] || '') && !wrap.querySelector('input[onclick*="approval.php"]');
      if (name) api.storage.local.set({ ['n:' + tid]: { t: Date.now(), n: name } }).catch(() => {});

      const meta = [
        inf['størrelse'] && `<span>${esc(inf['størrelse'])}</span>`,
        seed !== undefined && `<span class="nbx-seed">↑ ${esc(seed)}</span>`,
        leech !== undefined && `<span class="nbx-leech">↓ ${esc(leech)}</span>`,
        inf['lagt til'] && `<span>${esc(inf['lagt til'])}</span>`,
        kanForeslås && `<span><a class="nbx-foresla" href="/forums.php?action=viewtopic&amp;topicid=${UKAS_TORRENT}&amp;page=last#nbx-forslag=${esc(tid)}" title="Åpner tråden med lenken ferdig skrevet inn">Foreslå som ukas torrent</a></span>`,
      ].filter(Boolean).join('');

      const hero = document.createElement('section');
      hero.className = 'nbx-hero nbx-loading' + (erMusikk ? ' nbx-musikk' : erLydbok || erEbok ? ' nbx-bok' : erSpill ? ' nbx-spill' : erPodkast ? ' nbx-podkast' : '');
      settHtml(hero, `
        <div class="nbx-hero-bg"></div>
        <div class="nbx-hero-poster"><span>${esc(inf['kategori'] || '')}</span></div>
        <div class="nbx-hero-main">
          <div class="nbx-hero-title">${erMusikk || erLydbok || erEbok || erSpill || erPodkast ? '' : `${esc(rel.title)}${rel.year ? ` <span class="nbx-hero-year">(${esc(rel.year)})</span>` : ''}`}</div>
          <div class="nbx-hero-status"></div>
          <div class="nbx-hero-badges"></div>
          <p class="nbx-hero-plot"></p>
          <div class="nbx-hero-foot">
            <div class="nbx-hero-rel">
              <div class="nbx-hero-name">${esc(name)}</div>
              ${meta ? `<div class="nbx-hero-meta">${meta}</div>` : ''}
            </div>
            ${dl ? `<a class="nbx-hero-dl" href="${esc(dl.getAttribute('href'))}" title="Last ned .torrent">Last ned <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 20h14"/></svg></a>` : ''}
          </div>
        </div>`);
      wrap.insertBefore(hero, details);
      wrap.classList.add('nbx-hero-wrap');
      godkjenning(wrap, hero);
      // Samme bredde som tabellene under (#details er smalere enn rammen rundt)
      const w = details.getBoundingClientRect().width;
      if (w > 400) hero.style.width = Math.round(w) + 'px';

      if (erMusikk) {
        // Først søket (cover og tittel kommer raskt), så detaljene (spor, sjangre, plateselskap)
        const spør = (detaljer) => api.runtime.sendMessage({ type: 'musikk', navn: name, detaljer }).then((m) => (m && !m.error ? m : null), () => null);
        let m = await spør(false);
        if (m && (m.source === 'deezer' || m.source === 'musicbrainz') && !m.detaljer) {
          fyllMusikk(hero, m, name, false);
          m = (await spør(true)) || m;
        }
        fyllMusikk(hero, m || { source: 'none' }, name);
        return;
      }
      if (erSpill) {
        // Steam-lenke i beskrivelsen først, ellers søk på tittelen. Id-en huskes for
        // torrenten, så kortet i lista får samme cover.
        const appid = steamFraBeskrivelse(details);
        if (appid) api.storage.local.set({ ['g:' + tid]: appid }).catch(() => {});
        else api.storage.local.remove('g:' + tid).catch(() => {});
        let s = null;
        try { s = await api.runtime.sendMessage({ type: 'spill', navn: name, appid }); } catch { s = null; }
        fyllSpill(hero, s && !s.error ? s : { source: 'none' }, name);
        return;
      }
      if (erLydbok || erEbok) {
        // Først søket (omslag, tittel og forfatter), så omtale, sjangre og oppleser (ikke for e-bøker)
        const spør = (detaljer) => api.runtime.sendMessage({ type: 'lydbok', navn: name, detaljer, torrentside: true }).then((b) => (b && !b.error ? b : null), () => null);
        let b = await spør(false);
        if (b && b.source === 'nb' && !b.detaljer) {
          fyllBok(hero, b, name, false, erEbok);
          b = (await spør(true)) || b;
        }
        fyllBok(hero, b || { source: 'none' }, name, true, erEbok);
        return;
      }
      if (erPodkast) {
        // Først podkasten (omslag, navn og utgiver), så episoden (tittel, dato, lengde og beskrivelse).
        // Det andre spørsmålet søker også på nytt hvis podkasten ikke ble funnet sist.
        const spør = (detaljer) => api.runtime.sendMessage({ type: 'podcast', navn: name, detaljer, lagtTil: inf['lagt til'] || '' })
          .then((p) => (p && !p.error ? p : null), () => null);
        let p = await spør(false);
        if (p && p.source !== 'none') fyllPodkast(hero, p, name, false);
        p = (await spør(true)) || p;
        fyllPodkast(hero, p || { source: 'none' }, name);
        return;
      }

      const imdb = await finnImdb(tid, name);
      let film = null;
      // TMDB-lenken i beskrivelsen først, så IMDb-id. Tittel og år sendes med for film og
      // TV, så TMDB søkes på tittel når IMDb-id-en mangler (vanlig for norske programmer)
      // eller TMDB ikke kjenner den.
      const kind = /^tv$/i.test(inf['kategori'] || '') || rel.ep ? 'tv' : /^film/i.test(inf['kategori'] || '') ? 'movie' : '';
      const q = {};
      const tmdb = tmdbFraBeskrivelse(details);
      if (tmdb) q.tmdb = tmdb;
      // Husk lenken for torrenten, så kortet i lista henter samme plakat
      if (tmdb) api.storage.local.set({ ['k:' + tid]: `${tmdb.kind}/${tmdb.id}` }).catch(() => {});
      else api.storage.local.remove('k:' + tid).catch(() => {});
      if (imdb) q.imdb = imdb;
      if (kind && rel.title) Object.assign(q, { title: rel.title, year: rel.year, kind, språk: NBX.verktøy?.språkFraNavn?.(name) || '' });
      if (q.tmdb || q.imdb || q.title) {
        try { film = await api.runtime.sendMessage({ type: 'film', ...q }); } catch { film = null; }
      }
      if (!film || film.error) film = { imdb, source: 'none' };
      fyll(hero, film, rel);

      if (film.source === 'tmdb' && film.tmdbId) trailerOgNeste(hero, film, Number((/^S(\d{1,2})/i.exec(rel.ep || '') || [])[1]) || 0);
      const ep = /^S(\d{1,2})E(\d{1,3})/i.exec(rel.ep || '');
      if (ep && film.source === 'tmdb' && film.kind === 'tv' && film.tmdbId) {
        let epi = null;
        try { epi = await api.runtime.sendMessage({ type: 'episode', id: film.tmdbId, s: +ep[1], e: +ep[2] }); } catch { epi = null; }
        if (epi && epi.source === 'tmdb') fyllEpisode(hero, epi);
      }
    },
  });
})();
