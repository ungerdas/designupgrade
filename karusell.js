// Designupgrade — karusell øverst på torrentlista
// ---------------------------------------------------------------
// Ruller gjennom filmene og seriene som er mest nedlastet den siste uka (Topp 50 på
// topten.php), med plakat, bakgrunnsbilde, sjangre og handling fra TMDB.
// Skånsomt: Topp 50 hentes høyst én gang i timen (og bare av én fane om gangen), og de
// ferdige lysbildene huskes, så torrentlista vises med én gang. TMDB-oppslagene går via
// bakgrunnen og huskes der som ellers. Vises på selve torrentlista (uten søk, filter eller
// side 2) og øverst på forsiden når den har det nye oppsettet (forside.js), ikke i
// mobilvisningen, og kan skjules i popupen («Skjul øverst på torrentlista»).

(() => {
  'use strict';
  const NBX = (globalThis.NBX = globalThis.NBX || { liste: [] });
  const api = globalThis.browser ?? globalThis.chrome;

  const KILDE = '/topten.php?t=2&sub=snw'; // Topp 50: mest nedlastede den siste uken
  const NØKKEL = 'karusell';
  const LÅS = 'karusellHenter';
  const V = 2; // 2: tittelsøket velger serien fra riktig land (språket i releasenavnet)
  const FERSK = 36e5; // én time
  const BRUKBAR = 864e5; // eldre lysbilder (opptil et døgn) vises mens nye hentes
  const MAKS = 10;
  const VARIGHET = 8000; // hvert lysbilde, i millisekunder
  const TMDB_BILDE = /^https:\/\/image\.tmdb\.org\/t\/p\/w\d+\/[\w-]+\.(?:jpe?g|png|webp)$/i;

  const tall = (s) => parseInt(String(s ?? '').replace(/[^\d]/g, ''), 10) || 0;
  const vent = (ms) => new Promise((ok) => setTimeout(ok, ms));
  // Bare bilder fra TMDB, i ønsket størrelse
  const tmdbBilde = (url, str) => (TMDB_BILDE.test(url || '') ? url.replace(/\/w\d+\//, `/${str}/`) : '');
  // Ikke i mobilvisningen: på telefonen tar karusellen for mye plass før søket og lista
  const påForsiden = () => NBX.side === 'index';
  const visesHer = () => !document.documentElement.classList.contains('nbx-mobil')
    && ((NBX.side === 'browse' && !location.search.replace(/^\?/, '')) || påForsiden());
  const pil = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;

  // «S05E18» eller «Sesong 1» fra releasenavnet
  function episode(navn) {
    const m = String(navn).match(/(?:^|[.\s_])S(\d{1,2})(?:E(\d{1,3}))?(?=[.\s_-]|$)/i);
    if (!m) return '';
    return m[2] ? `S${m[1].padStart(2, '0')}E${m[2].padStart(2, '0')}` : `Sesong ${Number(m[1])}`;
  }

  // ---------- Data ----------
  async function hentTopp() {
    const res = await fetch(KILDE, { credentials: 'include' });
    if (!res.ok) throw new Error('Topp 50: ' + res.status);
    const t = NBX.verktøy.lesSide(await res.text()).querySelector('table.toptentype2');
    if (!t) return [];
    const keys = [...(t.rows[0]?.cells || [])].map((th) => th.className.trim().split(/\s+/)[0] || null);
    const rader = [];
    for (const tr of [...t.rows].slice(1)) {
      const c = {};
      [...tr.cells].forEach((td, i) => { if (keys[i]) c[keys[i]] = td; });
      const a = c.name && [...c.name.querySelectorAll('a[href*="details.php?id="]')].find((x) => !/reqdetails/i.test(x.getAttribute('href')));
      const tid = a && (a.getAttribute('href').match(/[?&]id=(\d+)/) || [])[1];
      if (!tid) continue;
      rader.push({
        tid,
        name: (a.getAttribute('title') || a.textContent).replace(/\s+/g, ' ').trim(),
        rank: tall(c.rank?.textContent) || rader.length + 1,
        done: tall(c.times_completed?.textContent),
        seed: tall(c.seeders?.textContent),
        leech: tall(c.leechers?.textContent),
      });
    }
    return rader;
  }

  // Én film eller serie per lysbilde (episodene av en serie blir ett), med plakat,
  // bakgrunnsbilde og handling fra TMDB. Fire oppslag om gangen, i rekkefølge.
  async function lagLysbilder(rader) {
    const sett = new Set();
    const kandidater = [];
    for (const r of rader) {
      const g = NBX.verktøy.gjettType(r.name);
      if (!g.kind || g.title.length < 2) continue;
      const språk = NBX.verktøy.språkFraNavn?.(r.name) || '';
      const k = g.kind + ':' + g.title.toLowerCase() + ':' + språk;
      if (sett.has(k)) continue;
      sett.add(k);
      kandidater.push({ r, q: { title: g.title, year: g.year, kind: g.kind, språk } });
    }
    const ut = [];
    for (let i = 0; i < kandidater.length && ut.length < MAKS; i += 4) {
      const del = kandidater.slice(i, i + 4);
      const svar = await Promise.all(del.map(({ q }) => api.runtime.sendMessage({ type: 'film', ...q }).catch(() => null)));
      del.forEach(({ r }, j) => {
        const f = svar[j];
        if (ut.length >= MAKS || f?.source !== 'tmdb') return;
        const bak = tmdbBilde(f.backdrop, 'w1280');
        const plakat = tmdbBilde(f.poster, 'w342');
        const id = f.kind + ':' + f.tmdbId;
        if ((!bak && !plakat) || ut.some((u) => u.id === id)) return; // samme serie fra to releasenavn
        ut.push({
          id, tid: r.tid, name: r.name, rank: r.rank, done: r.done, seed: r.seed, leech: r.leech, ep: episode(r.name),
          title: f.title || '', year: f.year || '', vote: f.vote || 0, genres: (f.genres || []).slice(0, 3),
          overview: f.overview || '', plakat,
          // Uten bakgrunnsbilde brukes plakaten, uskarp
          bak: bak || tmdbBilde(f.poster, 'w780'), uskarp: !bak,
        });
      });
    }
    return ut;
  }

  // Ferske lysbilder fra lagringen, ellers nye. Er det bare noen timer siden, vises de gamle
  // mens nye hentes til neste gang. Med flere faner åpne henter bare én av dem. Gir en henting
  // ingen lysbilder (f.eks. når TMDB ikke svarer), beholdes de gamle, og neste forsøk er om ti
  // minutter. Før ble de gamle byttet ut med en tom liste, og karusellen ble borte.
  async function hentLysbilder() {
    const les = async () => (await api.storage.local.get(NØKKEL))[NØKKEL];
    const gyldig = (l) => l?.v === V && Array.isArray(l.lysbilder);
    const alder = (l) => (gyldig(l) && l.lysbilder.length ? Date.now() - l.t : Infinity);
    const lagret = await les();
    const gamle = gyldig(lagret) ? lagret.lysbilder : [];
    if (alder(lagret) < FERSK) return gamle;
    const ny = async () => {
      const { [LÅS]: lås } = await api.storage.local.get(LÅS);
      if (lås && Date.now() - lås < 6e4) {
        for (let i = 0; i < 20; i++) { // en annen fane henter: vent på den
          await vent(500);
          const l = await les();
          if (alder(l) < FERSK) return l.lysbilder;
        }
        return null;
      }
      await api.storage.local.set({ [LÅS]: Date.now() });
      try {
        const lysbilder = await lagLysbilder(await hentTopp());
        if (lysbilder.length) {
          await api.storage.local.set({ [NØKKEL]: { v: V, t: Date.now(), lysbilder } });
          return lysbilder;
        }
        await api.storage.local.set({ [NØKKEL]: { v: V, t: gyldig(lagret) ? lagret.t : 0, lysbilder: gamle, neste: Date.now() + 6e5 } });
        return alder(lagret) < BRUKBAR ? gamle : [];
      } finally {
        await api.storage.local.remove(LÅS).catch(() => {});
      }
    };
    // Forrige henting ga ingen lysbilder: vent med neste forsøk, vis de gamle så lenge de er brukbare
    if (gyldig(lagret) && lagret.neste > Date.now()) return alder(lagret) < BRUKBAR ? gamle : [];
    if (alder(lagret) < BRUKBAR) {
      ny().catch(() => {});
      return gamle;
    }
    return ny();
  }

  // ---------- Visning ----------
  function lagHtml(lysbilder) {
    const { esc, ikon, seedNivå } = NBX.verktøy;
    const n = lysbilder.length;
    const bilder = lysbilder.map((l, i) => {
      const href = `details.php?id=${encodeURIComponent(l.tid)}`;
      const meta = [];
      if (l.vote) meta.push(`<span class="nbx-kar-vote" title="Vurdering på TMDB">${ikon('star')}${esc(String(l.vote).replace('.', ','))}</span>`);
      if (l.ep) meta.push(`<span class="nbx-kar-chip nbx-kar-ep">${esc(l.ep)}</span>`);
      for (const g of l.genres || []) meta.push(`<span class="nbx-kar-chip">${esc(g)}</span>`);
      return `
      <article class="nbx-kar-lysbilde${l.uskarp ? ' nbx-kar-uskarp' : ''}" role="group" aria-roledescription="lysbilde" aria-label="${i + 1} av ${n}: ${esc(l.title)}" data-bak="${esc(l.bak)}">
        <div class="nbx-kar-bak" aria-hidden="true"></div>
        ${l.plakat ? `<a class="nbx-kar-plakat" href="${href}" tabindex="-1" aria-hidden="true"><img alt="" data-src="${esc(l.plakat)}"></a>` : ''}
        <div class="nbx-kar-tekst">
          <div class="nbx-kar-etikett"><b>#${esc(l.rank)}</b> mest nedlastet den siste uka</div>
          <h2 class="nbx-kar-tittel"><a href="${href}">${esc(l.title)}</a>${l.year ? ` <span>(${esc(l.year)})</span>` : ''}</h2>
          ${meta.length ? `<div class="nbx-kar-meta">${meta.join('')}</div>` : ''}
          ${l.overview ? `<p class="nbx-kar-handling">${esc(l.overview)}</p>` : ''}
          <div class="nbx-kar-bunn">
            <div class="nbx-kar-release">
              <a class="nbx-kar-navn" href="${href}" title="${esc(l.name)}">${esc(l.name)}</a>
              <div class="nbx-kar-tall">
                <span title="Nedlastet">${ikon('check')}${esc(l.done)}</span>
                <span class="nbx-kar-seed${seedNivå(l.seed)}" title="Seedere">${ikon('up')}${esc(l.seed)}</span>
                <span title="Leechere">${ikon('down')}${esc(l.leech)}</span>
              </div>
            </div>
            <a class="nbx-kar-knapp" href="${href}">Til torrenten</a>
          </div>
        </div>
      </article>`;
    }).join('');
    if (n < 2) return bilder;
    return bilder + `
      <div class="nbx-kar-piler">
        <button type="button" class="nbx-kar-pil" data-steg="-1" aria-label="Forrige">${pil('m15 5-7 7 7 7')}</button>
        <button type="button" class="nbx-kar-pil" data-steg="1" aria-label="Neste">${pil('m9 5 7 7-7 7')}</button>
      </div>
      <div class="nbx-kar-prikker">${lysbilder.map((l, i) => `<button type="button" data-i="${i}" aria-label="Vis ${i + 1} av ${n}"><i></i></button>`).join('')}</div>`;
  }

  // Ruller av seg selv, men står stille når musa er over, når den er ute av syne, når fanen
  // er i bakgrunnen og når du bruker tastaturet i den. Piler, prikker, ← → og sveip på telefon.
  function styr(sek) {
    const bilder = [...sek.querySelectorAll('.nbx-kar-lysbilde')];
    const prikker = [...sek.querySelectorAll('.nbx-kar-prikker button')];
    const n = bilder.length;
    const rolig = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const pause = new Set();
    let nå = 0;
    let tid = 0;
    const mod = (i) => ((i % n) + n) % n;

    const lastInn = (i) => {
      const b = bilder[mod(i)];
      if (b.dataset.lastet) return;
      b.dataset.lastet = '1';
      if (b.dataset.bak) b.querySelector('.nbx-kar-bak').style.backgroundImage = `url("${b.dataset.bak}")`;
      const img = b.querySelector('img[data-src]');
      if (img) { img.src = img.dataset.src; img.removeAttribute('data-src'); }
    };

    function vis(i) {
      nå = mod(i);
      bilder.forEach((b, j) => {
        const på = j === nå;
        b.classList.toggle('nbx-aktiv', på);
        b.inert = !på;
        if (på) b.removeAttribute('aria-hidden');
        else b.setAttribute('aria-hidden', 'true');
      });
      prikker.forEach((p) => p.removeAttribute('aria-current'));
      if (prikker[nå]) {
        void prikker[nå].offsetWidth; // fremdriftsstreken starter på nytt
        prikker[nå].setAttribute('aria-current', 'true');
      }
      lastInn(nå);
      if (n > 1) lastInn(nå + 1);
      clearTimeout(tid);
      sek.classList.toggle('nbx-kar-pause', pause.size > 0 || rolig);
      if (n > 1 && !rolig && !pause.size) tid = setTimeout(() => vis(nå + 1), VARIGHET);
    }

    const settPause = (grunn, på) => {
      const før = pause.size > 0;
      if (på) pause.add(grunn);
      else pause.delete(grunn);
      if (før !== pause.size > 0) vis(nå);
    };
    sek.addEventListener('click', (e) => {
      const steg = e.target.closest('[data-steg]');
      if (steg) { vis(nå + Number(steg.dataset.steg)); return; }
      const prikk = e.target.closest('[data-i]');
      if (prikk) vis(Number(prikk.dataset.i));
    });
    sek.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      vis(nå + (e.key === 'ArrowRight' ? 1 : -1));
    });
    sek.addEventListener('mouseenter', () => settPause('mus', true));
    sek.addEventListener('mouseleave', () => settPause('mus', false));
    // Bare tastaturfokus stopper den (et museklikk på en pil skal ikke stoppe den for godt)
    sek.addEventListener('focusin', (e) => settPause('fokus', !!e.target.matches?.(':focus-visible')));
    sek.addEventListener('focusout', (e) => { if (!sek.contains(e.relatedTarget)) settPause('fokus', false); });
    const synlig = () => settPause('skjult', document.hidden);
    document.addEventListener('visibilitychange', synlig);
    const io = new IntersectionObserver(([e]) => settPause('ute', !e.isIntersecting), { threshold: 0.3 });
    io.observe(sek);
    let x0 = null;
    sek.addEventListener('pointerdown', (e) => { x0 = e.pointerType === 'mouse' ? null : e.clientX; });
    sek.addEventListener('pointercancel', () => { x0 = null; });
    sek.addEventListener('pointerup', (e) => {
      if (x0 === null) return;
      const dx = e.clientX - x0;
      x0 = null;
      if (Math.abs(dx) > 40) vis(nå + (dx < 0 ? 1 : -1));
    });
    if (document.hidden) pause.add('skjult');
    vis(0);
    return () => {
      clearTimeout(tid);
      io.disconnect();
      document.removeEventListener('visibilitychange', synlig);
    };
  }

  // Starten på selve torrentlista: sidetallene øverst, sorteringslinja og kortene, som
  // liste.js legger rett foran tabellen. (mobil.js kan legge en bred tabell i en rulleboks;
  // da regnes boksen som tabellen.)
  const LISTEDEL = '.nbx-sorter, .nbx-kortliste, .nbx-skjult-info, div.pager';
  function listeStart(sek) {
    let tabell = document.querySelector('table#torrentTable');
    if (!tabell) return null;
    if (tabell.parentElement?.classList.contains('nbx-rull')) tabell = tabell.parentElement;
    let start = tabell;
    for (let e = tabell.previousElementSibling; e; e = e.previousElementSibling) {
      if (e === sek) continue;
      if (!e.matches(LISTEDEL)) break;
      start = e;
    }
    return start;
  }

  // ---------- Start og stopp ----------
  let aktiv = null; // { sek, stopp }

  // Karusellen står over søkeboksen, rett under julekalenderen (overskriften til søkeboksen
  // er skjult i panelet, men står fortsatt foran skjemaet). Uten søkeboks: rett over lista.
  // På forsiden: rett over det nye oppsettet (forside.js).
  const plassering = (sek) => (påForsiden()
    ? document.querySelector('#content > .nbx-forside')
    : document.querySelector('#content > h1.searchbox') || listeStart(sek));

  // Står i konsollen (F12) når karusellen ikke vises, så det er lett å se hvorfor
  const ikkeVist = (grunn) => console.info('[Designupgrade] Karusellen vises ikke:', grunn);

  async function start() {
    if (aktiv || !visesHer() || !NBX.verktøy || document.readyState === 'loading') return;
    if (!document.documentElement.classList.contains('nbx-on')) return;
    const { skjulKarusell, tmdbKey } = await api.storage.local.get({ skjulKarusell: false, tmdbKey: '' });
    if (aktiv) return;
    if (skjulKarusell) return ikkeVist('skjult i popupen («Karusellen» er krysset av under «Skjul»)');
    if (!String(tmdbKey || '').trim()) return ikkeVist('ingen TMDB-nøkkel i popupen'); // ingen bilder å vise
    // Forsiden: bare når den har fått det nye oppsettet («Forsiden: Nytt» i popupen)
    if (påForsiden() ? !(await NBX.forsideKlar) : !listeStart(null)) {
      if (påForsiden()) ikkeVist('forsiden har ikke det nye oppsettet');
      return;
    }
    if (aktiv) return;
    // Firefox kjører skriptene på nytt i åpne faner når utvidelsen lastes inn på nytt eller
    // oppdateres. Karusellen fra den gamle kopien står da stille, så den fjernes først.
    for (const gammel of document.querySelectorAll('.nbx-karusell')) gammel.remove();
    const sek = document.createElement('section');
    sek.className = 'nbx-karusell';
    sek.setAttribute('aria-roledescription', 'karusell');
    sek.setAttribute('aria-label', 'Mest nedlastet den siste uka');
    sek.style.setProperty('--kar-tid', VARIGHET + 'ms');
    const denne = { sek, stopp() {} };
    aktiv = denne;
    const settInn = () => {
      if (sek.isConnected) return;
      plassering(sek)?.before(sek);
    };
    const p = hentLysbilder();
    // Lagrede lysbilder vises med en gang; ellers en plassholder mens de hentes første gang
    const først = await Promise.race([p.then(() => 'klar', () => 'klar'), vent(150).then(() => 'venter')]);
    if (først === 'venter' && aktiv === denne) {
      sek.classList.add('nbx-kar-laster');
      sek.setAttribute('aria-busy', 'true');
      sek.textContent = 'Henter det som er mest nedlastet den siste uka …';
      settInn();
    }
    let lysbilder = null;
    try { lysbilder = await p; } catch (e) { console.warn('[Designupgrade] karusell', e); }
    if (aktiv !== denne || !lysbilder?.length) {
      sek.remove();
      if (aktiv === denne) {
        aktiv = null;
        ikkeVist('ingen filmer eller serier med bilder fra TMDB (prøver igjen om litt)');
      }
      return;
    }
    sek.classList.remove('nbx-kar-laster');
    sek.removeAttribute('aria-busy');
    NBX.verktøy.settHtml(sek, lagHtml(lysbilder));
    settInn();
    const sluttStyr = styr(sek);
    denne.stopp = sluttStyr;
  }

  function stopp() {
    if (!aktiv) return;
    aktiv.stopp();
    aktiv.sek.remove();
    aktiv = null;
  }

  // «Skjul karusellen» i popupen virker med en gang, uten at siden lastes på nytt
  api.storage.onChanged.addListener((ch, area) => {
    if (area !== 'local' || !ch.skjulKarusell || !visesHer()) return;
    if (ch.skjulKarusell.newValue) stopp();
    else start().catch(() => {});
  });

  NBX.liste.push({
    navn: 'Karusell øverst på torrentlista og forsiden',
    sider: ['browse', 'index'],
    kjør() { start().catch((e) => console.warn('[Designupgrade] karusell', e)); },
  });
})();
