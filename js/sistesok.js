// Designupgrade — siste søk
// ---------------------------------------------------------------
// Klikker du i et søkefelt, vises det du har søkt på før, med det nyeste øverst. Skriver du
// noe, vises bare de som passer. Et klikk (eller pil ned og Enter) søker med en gang, krysset
// fjerner ett søk, og «Tøm» fjerner alle.
// Gjelder søkene i sidemenyen, søkefeltet på forsiden (forside.js) og søkefeltene på
// torrentlista, ønskesiden og i forumsøket. Torrenter, ønsker, forumet og medlemmer har hver
// sin liste.
// Søkene lagres bare i nettleseren (localStorage), og blir borte når du sletter dataene fra
// nettstedet. Lenker og id-er (tt…, tmdb:…) huskes ikke.

(() => {
  'use strict';
  const NBX = (globalThis.NBX = globalThis.NBX || { liste: [] });
  const root = document.documentElement;

  const NØKKEL = 'nbx-siste-sok';
  const HUSK = 30;   // i hver liste
  const VIS = 8;     // om gangen
  const MAKS_TEGN = 100;
  const SIDER = { '/browse.php': 'torrent', '/requests.php': 'onske', '/forums.php': 'forum', '/usersearch.php': 'medlem' };

  // ---------- Hva som er lagret ----------
  const rens = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  const lik = (s) => rens(s).toLocaleLowerCase('nb');
  function alle() {
    try {
      const o = JSON.parse(localStorage.getItem(NØKKEL) || '{}');
      return o && typeof o === 'object' && !Array.isArray(o) ? o : {};
    } catch { return {}; }
  }
  const hent = (omfang) => {
    const l = alle()[omfang];
    return Array.isArray(l) ? l.filter((s) => typeof s === 'string' && s) : [];
  };
  function lagre(omfang, søk) {
    const o = alle();
    if (søk.length) o[omfang] = søk.slice(0, HUSK);
    else delete o[omfang];
    try {
      if (Object.keys(o).length) localStorage.setItem(NØKKEL, JSON.stringify(o));
      else localStorage.removeItem(NØKKEL);
    } catch { /* fullt eller slått av: da huskes det ikke */ }
  }
  const fjern = (omfang, tekst) => lagre(omfang, hent(omfang).filter((s) => lik(s) !== lik(tekst)));

  // Lenker og id-er sier ingenting i en liste
  const erId = (s) => /^(?:https?:\/\/|www\.)/i.test(s) || /(?:themoviedb\.org|imdb\.com)\//i.test(s)
    || /^(?:imdb\s*[:=\s]\s*)?tt\d{7,9}\/?$/i.test(s) || /^tmdb\s*[:=\s]\s*\S*\d/i.test(s);

  // ---------- Hvilket søk det er ----------
  // Etter adressen skjemaet sendes til («?» og tom adresse er siden du er på). Stabens
  // avanserte brukersøk (med IP og e-post) er ikke med.
  function omfangFor(form) {
    if (!(form instanceof HTMLFormElement) || /^post$/i.test(form.getAttribute('method') || '')) return '';
    if (form.classList.contains('nbx-fs-sok')) return form.dataset.omfang || '';
    if (form.querySelector('input[name="ip"]')) return '';
    let sti = '';
    try { sti = new URL(form.getAttribute('action') || location.pathname, location.href).pathname; } catch { return ''; }
    return SIDER[sti] || '';
  }
  const feltI = (form) => form.querySelector(omfangFor(form) === 'medlem' ? 'input[name="n"]' : 'input[name="search"]');
  // Søkefeltet hendelsen gjelder, eller null
  function søkefelt(e) {
    const felt = e.target;
    if (!(felt instanceof HTMLInputElement) || !/^(?:text|search)$/.test(felt.type) || !/^(?:search|n)$/.test(felt.name)) return null;
    return felt.form && omfangFor(felt.form) && feltI(felt.form) === felt ? felt : null;
  }
  const på = () => root.classList.contains('nbx-on');

  // ---------- Lista under feltet ----------
  let vist = null; // { el, felt, omfang, rader, valgt }

  function lukk() {
    if (!vist) return;
    vist.el.remove();
    vist.felt.setAttribute('aria-expanded', 'false');
    vist.felt.removeAttribute('aria-activedescendant');
    vist = null;
  }

  function plasser() {
    if (!vist) return;
    const anker = vist.felt.closest('.nbx-fs-sokfelt') || vist.felt;
    const r = anker.getBoundingClientRect();
    if (!r.width) return lukk(); // feltet er skjult
    const plass = root.clientWidth - 16;
    const bredde = Math.min(Math.max(r.width, 240), 640, plass);
    vist.el.style.width = `${bredde}px`;
    vist.el.style.left = `${Math.max(8, Math.min(r.left, root.clientWidth - bredde - 8)) + scrollX}px`;
    vist.el.style.top = `${r.bottom + scrollY + 6}px`;
  }

  function merk(i) {
    if (!vist) return;
    vist.valgt = i;
    vist.rader.forEach((rad, n) => rad.setAttribute('aria-selected', String(n === i)));
    if (i < 0) vist.felt.removeAttribute('aria-activedescendant');
    else {
      vist.felt.setAttribute('aria-activedescendant', vist.rader[i].id);
      vist.rader[i].scrollIntoView({ block: 'nearest' });
    }
  }

  function søk(felt, tekst) {
    lukk();
    felt.value = tekst;
    felt.form.requestSubmit();
  }

  function ikon(d) {
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const sti = document.createElementNS(NS, 'path');
    sti.setAttribute('d', d);
    svg.append(sti);
    return svg;
  }
  const KLOKKE = 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 7.5V12l3 2';
  const KRYSS = 'M7 7l10 10M17 7 7 17';

  function åpne(felt) {
    lukk();
    document.getElementById('nbx-siste')?.remove(); // fra en tidligere kopi av skriptet
    const omfang = felt.form && omfangFor(felt.form);
    if (!omfang || !på()) return;
    // Står feltet urørt (tomt, eller med søket som vises nå), er alle like aktuelle
    const skrevet = felt.value === felt.defaultValue ? '' : lik(felt.value);
    const søkt = hent(omfang).filter((s) => lik(s) !== lik(felt.value) && lik(s).includes(skrevet));
    if (skrevet) søkt.sort((a, b) => Number(lik(b).startsWith(skrevet)) - Number(lik(a).startsWith(skrevet)));
    if (!søkt.length) return;

    const el = document.createElement('div');
    el.id = 'nbx-siste';
    const hode = document.createElement('div');
    hode.className = 'nbx-siste-hode';
    const tøm = document.createElement('button');
    tøm.type = 'button';
    tøm.tabIndex = -1;
    tøm.textContent = 'Tøm';
    tøm.title = 'Fjern alle søkene i denne lista';
    tøm.addEventListener('click', () => { lagre(omfang, []); lukk(); });
    hode.append('Siste søk', tøm);
    const ul = document.createElement('ul');
    ul.id = 'nbx-siste-liste';
    ul.setAttribute('role', 'listbox');
    ul.setAttribute('aria-label', 'Siste søk');
    const rader = søkt.slice(0, VIS).map((tekst, i) => {
      const li = document.createElement('li');
      li.id = `nbx-siste-${i}`;
      li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', 'false');
      const navn = document.createElement('span');
      navn.textContent = tekst;
      navn.title = tekst;
      const kryss = document.createElement('button');
      kryss.type = 'button';
      kryss.tabIndex = -1;
      kryss.title = 'Fjern dette søket';
      kryss.setAttribute('aria-label', `Fjern «${tekst}»`);
      kryss.append(ikon(KRYSS));
      kryss.addEventListener('click', (e) => {
        e.stopPropagation();
        fjern(omfang, tekst);
        åpne(felt);
      });
      li.append(ikon(KLOKKE), navn, kryss);
      li.addEventListener('click', () => søk(felt, tekst));
      return li;
    });
    ul.append(...rader);
    el.append(hode, ul);
    // Feltet beholder fokus når du trykker i lista
    el.addEventListener('mousedown', (e) => e.preventDefault());
    document.body.append(el);
    felt.setAttribute('aria-expanded', 'true');
    felt.setAttribute('aria-controls', ul.id);
    vist = { el, felt, omfang, rader, valgt: -1 };
    plasser();
  }

  // ---------- Hendelser ----------
  function påTast(e) {
    const felt = søkefelt(e);
    if (!felt || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
    const åpen = vist?.felt === felt;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!åpen) {
        if (e.key === 'ArrowDown') åpne(felt);
        if (vist) { e.preventDefault(); merk(0); }
        return;
      }
      e.preventDefault();
      // Etter den siste (og før den første) er du tilbake i feltet
      const n = vist.rader.length + 1;
      merk(((vist.valgt + 1 + (e.key === 'ArrowDown' ? 1 : -1) + n) % n) - 1);
    } else if (åpen && e.key === 'Enter' && vist.valgt >= 0) {
      e.preventDefault();
      søk(felt, vist.rader[vist.valgt].querySelector('span').textContent);
    } else if (åpen && e.key === 'Delete' && e.shiftKey && vist.valgt >= 0) {
      e.preventDefault();
      const i = vist.valgt;
      vist.rader[i].querySelector('button').click();
      if (vist) merk(Math.min(i, vist.rader.length - 1));
    } else if (åpen && e.key === 'Escape') {
      e.preventDefault(); // ellers tømmer nettleseren feltet på forsiden
      lukk();
    }
  }

  function påSend(e) {
    const omfang = omfangFor(e.target);
    if (!omfang || !på()) return;
    const tekst = rens(feltI(e.target)?.value);
    lukk();
    if (!tekst || tekst.length > MAKS_TEGN || erId(tekst)) return;
    lagre(omfang, [tekst, ...hent(omfang).filter((s) => lik(s) !== lik(tekst))]);
  }

  // Nettleserens egne forslag ville lagt seg oppå lista
  const utenForslag = (felt) => { if (på() && felt.autocomplete !== 'off') felt.autocomplete = 'off'; };

  // Åpner lista når noe annet setter deg i feltet («/» og knappene på forsiden)
  NBX.visSisteSøk = åpne;

  NBX.liste.push({
    navn: 'Siste søk under søkefeltene',
    kjør() {
      for (const felt of document.querySelectorAll('form input[name="search"], form input[name="n"]')) {
        if (søkefelt({ target: felt })) utenForslag(felt);
      }
      document.addEventListener('focusin', (e) => { const f = søkefelt(e); if (f) utenForslag(f); });
      document.addEventListener('focusout', (e) => { if (vist?.felt === e.target) lukk(); });
      document.addEventListener('click', (e) => { const f = søkefelt(e); if (f && vist?.felt !== f) åpne(f); });
      document.addEventListener('input', (e) => { const f = søkefelt(e); if (f) åpne(f); });
      document.addEventListener('keydown', påTast, true);
      document.addEventListener('submit', påSend, true);
      document.addEventListener('pointerdown', (e) => {
        if (vist && e.target !== vist.felt && !vist.el.contains(e.target)) lukk();
      }, true);
      addEventListener('resize', plasser);
      addEventListener('pagehide', lukk);
    },
  });
})();
