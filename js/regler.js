// Designupgrade — reglene, FAQ og opplastingsguiden (rules.php, faq.php, ulguide.php)
// ---------------------------------------------------------------
// Øverst står et søkefelt og en knapp for hver del (§1, §2 … eller delene i FAQ og guiden).
// Linja blir stående øverst når du blar, med delen du leser uthevet. Søket viser bare punktene
// med ordet i seg (merket med gult der nettleseren kan det), med antall treff. Hver regel og
// hvert spørsmål får en liten knapp som kopierer lenken til akkurat det punktet, f.eks. for å
// vise til §7.3 i forumet, og åpnes siden med en slik lenke, er punktet uthevet.
// Punktene legges i hver sin boks rundt sidens egen tekst, så lenker og ankere virker som før.

(() => {
  'use strict';
  const NBX = (globalThis.NBX = globalThis.NBX || { liste: [] });
  const root = document.documentElement;

  const NAVN = { rules: 'reglene', faq: 'FAQ', ulguide: 'guiden' };
  const IKON = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>';

  const lag = (tag, klasse, ...barn) => {
    const e = document.createElement(tag);
    if (klasse) e.className = klasse;
    e.append(...barn.filter((b) => b !== null && b !== undefined && b !== ''));
    return e;
  };
  const tekst = (e) => (e?.textContent || '').replace(/\s+/g, ' ').trim();
  const små = (s) => String(s).toLocaleLowerCase('nb-NO');

  // ---------- Punktene ----------
  // Hver regel (span.headline), hvert spørsmål (span med name) og hver del av guiden (h2) med
  // teksten som hører til, til neste punkt, legges i en egen boks
  const erStart = (n) => n.matches('span.headline, span[name], h2');
  function pakk(boks) {
    const punkter = [];
    let nå = null;
    for (const n of [...boks.childNodes]) {
      const start = n.nodeType === Node.ELEMENT_NODE && erStart(n);
      if (start || !nå) {
        if (!start && n.nodeType === Node.TEXT_NODE && !n.nodeValue.trim()) continue;
        nå = lag('div', 'nbx-rg-punkt');
        n.before(nå);
        punkter.push(nå);
      }
      nå.append(n);
    }
    // Linjeskift rett etter overskriften og sist i punktet ga bare luft; punktene har egen luft
    for (const p of punkter) {
      const barn = [...p.childNodes].filter((n) => n.nodeType !== Node.TEXT_NODE || n.nodeValue.trim());
      for (let i = 1; i < barn.length && barn[i].nodeName === 'BR'; i++) barn[i].classList.add('nbx-rg-luft');
      for (let i = barn.length - 1; i > 0 && barn[i].nodeName === 'BR'; i--) barn[i].classList.add('nbx-rg-luft');
      // Mange regler har en tom span.content etter overskriften; den ga en tom linje
      for (const c of p.querySelectorAll(':scope > span.content')) if (!c.textContent.trim() && !c.querySelector('img')) c.classList.add('nbx-rg-luft');
    }
    return punkter;
  }

  // ---------- Kopier lenke ----------
  function kopierGammel(verdi) {
    const ta = lag('textarea');
    ta.value = verdi;
    ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
    document.body.append(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch {}
    ta.remove();
    return ok;
  }
  function kopiknapp(url, hva) {
    const b = lag('button', 'nbx-rg-kopier');
    b.type = 'button';
    b.title = `Kopier lenke til ${hva}`;
    b.setAttribute('aria-label', b.title);
    b.innerHTML = IKON;
    let tidtaker = 0;
    b.addEventListener('click', async (e) => {
      e.preventDefault();
      e.stopPropagation();
      let ok = false;
      try {
        await navigator.clipboard.writeText(url);
        ok = true;
      } catch { ok = kopierGammel(url); }
      b.classList.toggle('nbx-rg-kopiert', ok);
      b.dataset.melding = ok ? 'Kopiert' : 'Kunne ikke kopiere';
      clearTimeout(tidtaker);
      tidtaker = setTimeout(() => {
        b.classList.remove('nbx-rg-kopiert');
        delete b.dataset.melding;
      }, 1600);
    });
    return b;
  }
  function lenkeknapper(punkter) {
    for (const p of punkter) {
      const start = p.firstElementChild;
      if (!start) continue;
      // Reglene (også §7 i guiden) har lenker til rules.php#nn, spørsmålene til faq.php#nn
      const regel = start.matches('span.headline') && start.querySelector('a.pg[name]');
      if (regel) {
        start.append(kopiknapp(`${location.origin}/rules.php#${regel.getAttribute('name')}`, tekst(regel)));
      } else if (start.matches('span[name]') && NBX.side === 'faq') {
        start.append(kopiknapp(`${location.origin}/faq.php#${start.getAttribute('name')}`, 'spørsmålet'));
      }
    }
  }

  // ---------- Delene ----------
  // Kortere navn på knappene, så de får plass på én linje (hele navnet står når du holder
  // over): «§3 Retningslinjer for forumet.» → «§3 Forumet», «§2 Nedlastningsregler» →
  // «§2 Nedlastning», «§6 IRC-regler» → «§6 IRC». Bare overskrifter med §.
  function kortNavn(navn) {
    const m = navn.match(/^(§\d+)\s+(.+)$/);
    if (!m) return navn;
    const rest = m[2].replace(/\.$/, '').replace(/^Retningslinjer for\s+/i, '').replace(/(?:s?-?|\s)regler$/i, '').trim();
    return rest ? `${m[1]} ${rest[0].toLocaleUpperCase('nb-NO')}${rest.slice(1)}` : navn;
  }
  // Overskriftene med anker (§1 … i reglene, delene i FAQ, §7 i guiden) og guidens egne deler (h2)
  function finnDeler() {
    const hs = [...document.querySelectorAll('#content > h1, #content > div.normal > h1, #content .nbx-rg-punkt > h2')]
      .filter((h) => h.nodeName === 'H2' || h.querySelector('a[name]'));
    return hs.map((h, i) => {
      const anker = h.querySelector('a[name]')?.getAttribute('name') || (h.id ||= `nbx-rg-del-${i + 1}`);
      const navn = tekst(h).replace(/\s*-\s*(Til toppen|Tilbake til alle reglene)\s*$/i, '');
      const neste = h.nextElementSibling;
      const boks = h.nodeName === 'H1' && neste?.querySelector(':scope > .nbx-rg-punkt') ? neste : null;
      const knapp = lag('a', 'nbx-rg-del', kortNavn(navn));
      knapp.href = `#${anker}`;
      knapp.title = navn;
      return { h, boks, punkt: h.closest('.nbx-rg-punkt'), knapp };
    });
  }

  function bygg() {
    if (document.querySelector('.nbx-rg-linje')) return;
    const bokser = [...document.querySelectorAll('#content > div.contentbox, #content > div.normal > div.contentbox')]
      .filter((b) => !b.querySelector(':scope > ul.toc') && b.querySelector(':scope > :is(span.headline, span[name], h2)'));
    if (!bokser.length) return;
    const punkter = bokser.flatMap(pakk);
    lenkeknapper(punkter);
    const deler = finnDeler();

    // Det som ikke er punkter (innholdslista, innledningen i FAQ) skjules mens du søker
    for (const h of document.querySelectorAll('#content > h1:not(:has(a[name])), #content > div.normal > h1:not(:has(a[name]))')) {
      h.classList.add('nbx-rg-toc');
      const neste = h.nextElementSibling;
      if (neste?.matches('div.contentbox') && !bokser.includes(neste)) neste.classList.add('nbx-rg-toc');
    }
    document.querySelectorAll('#content > div.contentbox.small').forEach((b) => { if (!bokser.includes(b)) b.classList.add('nbx-rg-toc'); });

    // Linja øverst
    const søk = lag('input', 'nbx-sv-sok nbx-rg-sok');
    søk.type = 'search';
    søk.placeholder = `Søk i ${NAVN[NBX.side] || 'siden'} …`;
    søk.autocomplete = 'off';
    søk.spellcheck = false;
    const treff = lag('span', 'nbx-rg-treff');
    const meny = lag('nav', 'nbx-rg-deler', ...deler.map((d) => d.knapp));
    const linje = lag('div', 'nbx-rg-linje', søk, treff, meny);
    const først = document.querySelector('#content > :is(h1, div.normal, div.contentbox)');
    (først || bokser[0]).before(linje);
    const høyde = () => root.style.setProperty('--nbx-rg-hoyde', `${linje.offsetHeight + 14}px`);
    høyde();
    if (typeof ResizeObserver === 'function') new ResizeObserver(høyde).observe(linje);

    // ---------- Søket ----------
    const tekster = new Map(punkter.map((p) => [p, små(p.textContent)]));
    const Merke = globalThis.Highlight;
    const kanMerke = typeof Merke === 'function' && !!globalThis.CSS?.highlights;
    function merk(q) {
      if (!kanMerke) return;
      CSS.highlights.delete('nbx-rg-treff');
      if (!q) return;
      const områder = [];
      for (const p of punkter) {
        if (p.classList.contains('nbx-rg-skjult')) continue;
        const gå = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
        for (let n = gå.nextNode(); n; n = gå.nextNode()) {
          const t = små(n.nodeValue);
          if (t.length !== n.nodeValue.length) continue;
          for (let i = t.indexOf(q); i !== -1; i = t.indexOf(q, i + q.length)) {
            const r = new Range();
            r.setStart(n, i);
            r.setEnd(n, i + q.length);
            områder.push(r);
          }
        }
      }
      if (områder.length) CSS.highlights.set('nbx-rg-treff', new Merke(...områder));
    }
    function utfør() {
      const q = små(søk.value.trim());
      const aktiv = q.length >= 2;
      root.classList.toggle('nbx-rg-soker', aktiv);
      let n = 0;
      for (const p of punkter) {
        const vis = !aktiv || tekster.get(p).includes(q);
        p.classList.toggle('nbx-rg-skjult', !vis);
        if (aktiv && vis) n++;
      }
      for (const d of deler) {
        const tom = aktiv && (d.boks ? !d.boks.querySelector(':scope > .nbx-rg-punkt:not(.nbx-rg-skjult)') : !!d.punkt?.classList.contains('nbx-rg-skjult'));
        if (d.boks) {
          d.h.classList.toggle('nbx-rg-skjult', tom);
          d.boks.classList.toggle('nbx-rg-skjult', tom);
        }
        d.knapp.classList.toggle('nbx-rg-tom', tom);
      }
      treff.textContent = aktiv ? (n ? `${n} treff` : 'Ingen treff') : '';
      merk(aktiv ? q : '');
      marker();
    }
    let venterSøk = 0;
    søk.addEventListener('input', () => {
      clearTimeout(venterSøk);
      venterSøk = setTimeout(utfør, 120);
    });
    søk.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !søk.value) return;
      søk.value = '';
      utfør();
    });
    // En knapp for en del som er skjult av søket: tøm søket først, så du kommer dit
    meny.addEventListener('click', (e) => {
      const d = deler.find((x) => x.knapp === e.target.closest('a.nbx-rg-del'));
      if (d && (d.h.classList.contains('nbx-rg-skjult') || d.punkt?.classList.contains('nbx-rg-skjult'))) {
        søk.value = '';
        utfør();
      }
    });

    // ---------- Delen du leser ----------
    let sist = null;
    let venter = false;
    function marker() {
      venter = false;
      const grense = linje.getBoundingClientRect().bottom + 16;
      let aktiv = null;
      for (const d of deler) {
        if (!d.h.offsetParent) continue;
        if (d.h.getBoundingClientRect().top <= grense) aktiv = d;
        else break;
      }
      for (const d of deler) d.knapp.classList.toggle('nbx-rg-aktiv', d === aktiv);
      if (aktiv && aktiv !== sist) {
        const k = aktiv.knapp;
        if (k.offsetLeft < meny.scrollLeft || k.offsetLeft + k.offsetWidth > meny.scrollLeft + meny.clientWidth) {
          meny.scrollTo({ left: Math.max(0, k.offsetLeft - 24), behavior: 'smooth' });
        }
      }
      sist = aktiv;
    }
    addEventListener('scroll', () => {
      if (venter) return;
      venter = true;
      setTimeout(marker, 80);
    }, { passive: true });
    marker();

    // ---------- Lenke til et punkt ----------
    function mål() {
      document.querySelectorAll('.nbx-rg-maal').forEach((e) => e.classList.remove('nbx-rg-maal'));
      let navn = '';
      try { navn = decodeURIComponent(location.hash.slice(1)); } catch {}
      if (!navn) return null;
      const el = document.getElementById(navn) || document.getElementsByName(navn)[0];
      const punkt = el?.closest('.nbx-rg-punkt');
      if (!punkt) return null;
      if (punkt.classList.contains('nbx-rg-skjult')) {
        søk.value = '';
        utfør();
      }
      punkt.classList.add('nbx-rg-maal');
      return punkt;
    }
    addEventListener('hashchange', mål);
    // Siden har allerede rullet til punktet, men linja over har flyttet det litt
    mål()?.scrollIntoView({ block: 'start' });
  }

  NBX.liste.push({ navn: 'Reglene, FAQ og guiden: søk, deler og lenker', sider: ['rules', 'faq', 'ulguide'], kjør: bygg });
})();
