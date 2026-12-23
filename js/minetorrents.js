// Designupgrade — Mine torrents (torrents.php)
// ---------------------------------------------------------------
// Overskriften står med feil tegnsett i sidens kode («Seeder n�:») og rettes. Over tabellen
// står en kort oppsummering som små kort (samme stil som profilen, profil.css): hvor mange
// torrenter, hvor mye de er til sammen, hvor mye du har lastet opp og ned på dem, hvor mange
// bare du seeder (eller som er uten seedere), og hvor mange du ikke er tilkoblbar på.
// Er lista delt på flere sider, gjelder tallene alle sidene: antallet står i sidevelgeren, og
// resten regnes ut ved å lese de andre sidene i bakgrunnen, én om gangen. Svaret huskes, og det
// regnes ut på nytt høyst én gang i døgnet per fane (eller når du trykker «Oppdater»). Fanene
// øverst er knapper («Fanene som knapper» i justeringer.js).

(() => {
  'use strict';
  const NBX = (globalThis.NBX = globalThis.NBX || { liste: [] });
  const api = globalThis.browser ?? globalThis.chrome;
  const DØGN = 864e5;
  const PAUSE = 400; // mellom sidene som leses
  const pause = (ms) => new Promise((r) => setTimeout(r, ms));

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

  // Tallene for radene i én tabell. k: kolonnenavn → plass, fra tabellhodet på siden du står
  // på (kolonnene er de samme på alle sidene i fanen).
  function tell(t, k) {
    const rader = [...t.rows].filter((r) => !r.querySelector('th') && r.cells.length > 3);
    const celle = (r, navn) => (navn in k ? r.cells[k[navn]] : null);
    const sum = (navn) => rader.reduce((s, r) => {
      const b = byte(tekst(celle(r, navn)));
      return Number.isFinite(b) ? s + b : s;
    }, 0);
    const antall = (navn, test) => rader.filter((r) => {
      const c = celle(r, navn);
      return c && test(tekst(c));
    }).length;
    return {
      antall: rader.length,
      str: sum('stør.'),
      oppl: sum('oppl.'),
      nedl: sum('nedl.'),
      bareDu: antall('se.', (v) => parseInt(v, 10) <= 1),
      utenSeedere: antall('se.', (v) => parseInt(v, 10) === 0),
      ikkeTilkoblbar: antall('conn.', (v) => /^nei$/i.test(v)),
    };
  }
  const legg = (a, b) => Object.fromEntries(Object.keys(a).map((x) => [x, a[x] + (b[x] || 0)]));

  // Sidevelgeren: hvor mange torrenter det er i alt («801 - 853» → 853) og siste side (page=8)
  function sidevelger() {
    let total = 0;
    let siste = 0;
    for (const p of document.querySelectorAll('#content .pager')) {
      for (const m of p.textContent.matchAll(/(\d+)\s*-\s*(\d+)/g)) total = Math.max(total, +m[2]);
      for (const a of p.querySelectorAll('a[href*="page="]')) {
        const n = Number(new URL(a.getAttribute('href'), location.href).searchParams.get('page'));
        if (Number.isInteger(n) && n > siste) siste = n;
      }
    }
    return { total, siste };
  }

  function når(t) {
    const d = new Date(t);
    const kl = d.toLocaleTimeString('nb-NO', { hour: '2-digit', minute: '2-digit' });
    const idag = new Date();
    idag.setHours(0, 0, 0, 0);
    if (d >= idag) return `i dag kl. ${kl}`;
    if (d >= idag.getTime() - DØGN) return `i går kl. ${kl}`;
    return `${d.toLocaleDateString('nb-NO', { day: 'numeric', month: 'short' })} kl. ${kl}`;
  }

  function oppsummering() {
    const t = document.querySelector('#content table.torrentTable');
    if (!t || t.dataset.nbxMine !== undefined) return;
    const hode = [...t.rows].find((r) => r.querySelector('th'));
    if (!hode) return;
    const k = {};
    [...hode.cells].forEach((th, i) => { k[tekst(th).toLowerCase()] = i; });
    const side = tell(t, k);
    if (!side.antall) return;
    t.dataset.nbxMine = '';

    // Hvilken fane: a=s (seeder), a=l (leecher), a=m (opplastet), a=b (bokmerker)
    const fane = new URL(document.querySelector('.horizontalmenu a.this')?.href || location.href).searchParams.get('a')
      || new URLSearchParams(location.search).get('a') || 's';
    const { total, siste } = sidevelger();
    const flereSider = siste > 0;
    const nå = Number(new URLSearchParams(location.search).get('page')) || 0;
    const ord = (n) => (n === 1 ? 'torrent' : 'torrenter');

    const boks = lag('div', 'nbx-pr-tall nbx-mt-tall');
    const status = lag('div', 'nbx-mt-status');
    status.hidden = !flereSider;
    listeStart(t).before(boks, status);

    // alle: tallene for alle sidene (eller null; da gjelder de siden du står på)
    function tegn(alle) {
      const tall = alle || side;
      const under = (tekst) => (flereSider && !alle ? 'på denne siden' : tekst);
      const kortene = [kort('Torrenter', nb(flereSider ? Math.max(total, tall.antall) : tall.antall), flereSider ? 'totalt' : '')];
      if ('stør.' in k) kortene.push(kort('Størrelse', størrelse(tall.str), under('til sammen')));
      if ('oppl.' in k) kortene.push(kort('Lastet opp', størrelse(tall.oppl), under('på disse')));
      if ('nedl.' in k) kortene.push(kort('Lastet ned', størrelse(tall.nedl), under('på disse')));
      if ('se.' in k) {
        if (fane === 's') {
          kortene.push(kort('Bare du seeder', nb(tall.bareDu), under(ord(tall.bareDu))));
        } else if (tall.utenSeedere || fane === 'm') {
          kortene.push(kort('Uten seedere', nb(tall.utenSeedere), under(ord(tall.utenSeedere)), tall.utenSeedere ? 'nbx-mt-advarsel' : ''));
        }
      }
      if ('conn.' in k && tall.ikkeTilkoblbar) {
        kortene.push(kort('Ikke tilkoblbar', nb(tall.ikkeTilkoblbar), under(ord(tall.ikkeTilkoblbar)), 'nbx-mt-advarsel'));
      }
      boks.replaceChildren(...kortene);
      boks.hidden = kortene.length < 2;
    }
    tegn(null);
    if (!flereSider) return;

    // ---------- Alle sidene ----------
    // Huskes per bruker (lenken til din egen profil har ingen id, så brukernavnet brukes) og fane.
    // En lås hindrer at to faner i nettleseren leser sidene samtidig.
    const meg = tekst(document.querySelector('#userinfo a[href*="userdetails.php"]')).toLowerCase();
    const hvem = new URLSearchParams(location.search).get('id') || 'meg';
    const nøkkel = `mt:${meg}:${hvem}:${fane}`;
    const lås = 'mt-pågår:' + nøkkel.slice(3);
    let kjører = false;

    const knapp = (tekst, fn) => {
      const b = lag('button', 'nbx-mt-oppdater', tekst);
      b.type = 'button';
      b.addEventListener('click', fn);
      return b;
    };
    const visFerdig = (l) => status.replaceChildren(`Gjelder alle ${nb(l.tall.antall)} torrentene · regnet ut ${når(l.tid)} · `, knapp('Oppdater', start));

    async function regnUt() {
      let tall = side;
      let ferdig = 1;
      const sider = siste + 1;
      for (let n = 0; n <= siste; n++) {
        if (n === nå) continue;
        status.replaceChildren(`Regner ut tallene for alle ${sider} sidene … ${ferdig + 1} av ${sider}`);
        const u = new URL(location.href);
        u.hash = '';
        u.searchParams.set('page', String(n));
        const r = await fetch(u.pathname + u.search, { credentials: 'include' });
        const tt = r.ok ? new DOMParser().parseFromString(await r.text(), 'text/html').querySelector('#content table.torrentTable') : null;
        if (!tt) throw new Error('fikk ikke lest side ' + (n + 1));
        tall = legg(tall, tell(tt, k));
        ferdig++;
        if (ferdig < sider) await pause(PAUSE);
      }
      return { tid: Date.now(), sider, tall };
    }

    async function start() {
      if (kjører) return;
      kjører = true;
      await api.storage.local.set({ [lås]: Date.now() }).catch(() => {});
      try {
        const ny = await regnUt();
        await api.storage.local.set({ [nøkkel]: ny }).catch(() => {});
        tegn(ny.tall);
        visFerdig(ny);
      } catch {
        status.replaceChildren('Fikk ikke regnet ut tallene for alle sidene · ', knapp('Prøv igjen', start));
      } finally {
        kjører = false;
        api.storage.local.remove(lås).catch(() => {});
      }
    }

    api.storage.local.get([nøkkel, lås]).catch(() => ({})).then((lagret) => {
      const forrige = lagret[nøkkel];
      if (forrige?.tall) {
        tegn(forrige.tall);
        visFerdig(forrige);
      }
      const opptatt = typeof lagret[lås] === 'number' && Date.now() - lagret[lås] < 5 * 60e3;
      if (opptatt) {
        if (!forrige) status.replaceChildren('Tallene for alle sidene regnes ut i en annen fane …');
        return;
      }
      if (!forrige?.tall || Date.now() - forrige.tid >= DØGN) start();
    });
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
