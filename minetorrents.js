// Designupgrade — Mine torrents (torrents.php)
// ---------------------------------------------------------------
// Overskriften står med feil tegnsett i sidens kode («Seeder n�:») og rettes. Over tabellen
// står en kort oppsummering som små kort (samme stil som profilen, profil.css): hvor mange
// torrenter, hvor mye de er til sammen, hvor mye du har lastet opp og ned på dem, hvor mange
// bare du seeder (eller som er uten seedere), og hvor mange du ikke er tilkoblbar på. Er lista
// delt på flere sider, gjelder tallene siden du står på. Fanene øverst er knapper («Fanene
// som knapper» i justeringer.js).

(() => {
  'use strict';
  const NBX = (globalThis.NBX = globalThis.NBX || { liste: [] });

  const lag = (tag, klasse, ...barn) => {
    const e = document.createElement(tag);
    if (klasse) e.className = klasse;
    e.append(...barn.filter((b) => b !== null && b !== undefined && b !== ''));
    return e;
  };
  const tekst = (e) => (e?.textContent || '').replace(/\s+/g, ' ').trim();
  const nb = (n) => n.toLocaleString('nb-NO');

  // «16.32GB», «0.00 kB», «1,622.47 GB» → byte (siden regner med 1024)
  const ENHET = { '': 0, K: 1, M: 2, G: 3, T: 4, P: 5 };
  function byte(s) {
    const m = String(s).replace(/\s+/g, '').match(/^([\d.,]+)([KMGTP]?)i?B$/i);
    if (!m) return NaN;
    return parseFloat(m[1].replace(/,/g, '')) * 1024 ** ENHET[m[2].toUpperCase()];
  }
  function størrelse(b) {
    const enheter = ['B', 'kB', 'MB', 'GB', 'TB', 'PB'];
    let i = 0;
    while (b >= 1024 && i < enheter.length - 1) { b /= 1024; i++; }
    return `${b.toFixed(i ? 2 : 0)} ${enheter[i]}`;
  }

  function kort(navn, verdi, under, klasse) {
    const k = lag('div', 'nbx-pr-kort' + (klasse ? ` ${klasse}` : ''), lag('div', 'nbx-pr-navn', navn), lag('div', 'nbx-pr-verdi', verdi));
    if (under) k.append(lag('div', 'nbx-pr-under', under));
    return k;
  }

  // Lista starter med sorteringslinja og kortene, som liste.js legger rett foran tabellen (og
  // tabellen kan ligge i en rulleboks på mobil). Oppsummeringen skal stå over alt dette, ikke
  // mellom kortene og den skjulte tabellen, der den havnet nederst.
  function listeStart(t) {
    let start = t.parentElement?.classList.contains('nbx-rull') ? t.parentElement : t;
    for (let e = start.previousElementSibling; e; e = e.previousElementSibling) {
      if (!e.matches('.nbx-sorter, .nbx-kortliste, .nbx-skjult-info, div.pager')) break;
      start = e;
    }
    return start;
  }

  // «Seeder n�:» → «Seeder nå:» (også «Leecher nå»)
  function overskrift() {
    for (const h of document.querySelectorAll('#content h2')) {
      if (h.childElementCount || !h.textContent.includes('\uFFFD')) continue;
      h.textContent = h.textContent.replace(/n\uFFFD/g, 'nå');
    }
  }

  function oppsummering() {
    const t = document.querySelector('#content table.torrentTable');
    if (!t || t.dataset.nbxMine !== undefined) return;
    const hode = [...t.rows].find((r) => r.querySelector('th'));
    if (!hode) return;
    const k = {};
    [...hode.cells].forEach((th, i) => { k[tekst(th).toLowerCase()] = i; });
    const rader = [...t.rows].filter((r) => r !== hode && !r.querySelector('th') && r.cells.length > 3);
    if (!rader.length) return;
    t.dataset.nbxMine = '';
    const celle = (r, navn) => (navn in k ? r.cells[k[navn]] : null);
    const sum = (navn) => rader.reduce((s, r) => {
      const b = byte(tekst(celle(r, navn)));
      return Number.isFinite(b) ? s + b : s;
    }, 0);
    const antall = (navn, test) => rader.filter((r) => {
      const c = celle(r, navn);
      return c && test(tekst(c));
    }).length;

    // Hvilken fane: a=s (seeder), a=l (leecher), a=m (opplastet), a=b (bokmerker)
    const fane = new URL(document.querySelector('.horizontalmenu a.this')?.href || location.href).searchParams.get('a')
      || new URLSearchParams(location.search).get('a') || 's';
    const flereSider = !!document.querySelector('#content .pager a[href*="page="]');
    const ord = (n) => (n === 1 ? 'torrent' : 'torrenter');

    const kortene = [kort('Torrenter', nb(rader.length), flereSider ? 'på denne siden' : '')];
    if ('stør.' in k) kortene.push(kort('Størrelse', størrelse(sum('stør.')), 'til sammen'));
    if ('oppl.' in k) kortene.push(kort('Lastet opp', størrelse(sum('oppl.')), 'på disse'));
    if ('nedl.' in k) kortene.push(kort('Lastet ned', størrelse(sum('nedl.')), 'på disse'));
    if ('se.' in k) {
      if (fane === 's') {
        const n = antall('se.', (v) => parseInt(v, 10) <= 1);
        kortene.push(kort('Bare du seeder', nb(n), ord(n)));
      } else {
        const n = antall('se.', (v) => parseInt(v, 10) === 0);
        if (n || fane === 'm') kortene.push(kort('Uten seedere', nb(n), ord(n), n ? 'nbx-mt-advarsel' : ''));
      }
    }
    if ('conn.' in k) {
      const n = antall('conn.', (v) => /^nei$/i.test(v));
      if (n) kortene.push(kort('Ikke tilkoblbar', nb(n), ord(n), 'nbx-mt-advarsel'));
    }
    if (kortene.length < 2) return;
    listeStart(t).before(lag('div', 'nbx-pr-tall nbx-mt-tall', ...kortene));
  }

  NBX.liste.push({
    navn: 'Mine torrents: riktig overskrift og oppsummering',
    sider: ['torrents'],
    kjør() {
      overskrift();
      oppsummering();
    },
  });
})();
