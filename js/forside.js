// Designupgrade — forsiden
// ---------------------------------------------------------------
// Forsiden (index.php) i et ryddigere oppsett: siste foruminnlegg i samme stil som forumet
// (forum.js) og statistikken til venstre, kunngjøringen og avstemningen til høyre (to kolonner
// når det er plass, ellers under hverandre). Statistikken blir nøkkeltall i små kort med
// rekorden under, serverbelastningen en liten måler, avstemningen kompakt, og kunngjøringen et
// kort som kan skjules til det kommer en ny. Øverst står et søkefelt og karusellen (karusell.js).
// Boksene flyttes, ikke kopieres, så sidens egne skript (skjul siste foruminnlegg, stemmingen)
// virker som før, og bokser forsiden ikke kjenner, står under kolonnene i full bredde.
// «Forsiden: Vanlig» i popupen gir sidens eget oppsett.

(() => {
  'use strict';
  const NBX = (globalThis.NBX = globalThis.NBX || { liste: [] });
  const root = document.documentElement;
  const api = NBX.api;
  const påForsiden = NBX.side === 'index';
  const påMobil = () => root.classList.contains('nbx-mobil');

  // ---------- Nytt eller vanlig ----------
  // Innholdet holdes usynlig til det er bygd om (forside.css), så det gamle oppsettet ikke
  // blinker forbi. Et hint i sidens localStorage sier hva som gjelder før innstillingen er
  // lest. Innholdet vises uansett etter 2,5 sekunder. Bytter du i popupen, lastes forsiden på nytt.
  const HINT = 'nbx-forside';
  let vanlig = false;
  const settVanlig = (v) => {
    vanlig = !!v;
    root.classList.toggle('nbx-forside-ny', påForsiden && !vanlig);
    try {
      if (vanlig) localStorage.setItem(HINT, 'vanlig');
      else localStorage.removeItem(HINT);
    } catch {}
  };
  const vis = () => root.classList.add('nbx-forside-klar');
  let ferdig = () => {};
  // Karusellen venter på denne: true når forsiden har fått det nye oppsettet
  NBX.forsideKlar = new Promise((ok) => { ferdig = ok; });
  let valg = Promise.resolve(false);
  if (påForsiden) {
    let hint = false;
    try { hint = localStorage.getItem(HINT) === 'vanlig'; } catch {}
    settVanlig(hint);
    setTimeout(vis, 2500);
    valg = (api?.storage?.local.get({ forsideStil: 'nytt' }) ?? Promise.resolve({}))
      .then((v) => { settVanlig(v.forsideStil === 'vanlig'); return !vanlig; })
      .catch(() => !vanlig);
  } else {
    ferdig(false);
  }
  const lastPåNytt = () => {
    if (document.visibilityState === 'visible') location.reload();
    else document.addEventListener('visibilitychange', lastPåNytt, { once: true });
  };
  api?.storage?.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !changes.forsideStil) return;
    const før = vanlig;
    settVanlig(changes.forsideStil.newValue === 'vanlig');
    if (påForsiden && vanlig !== før && root.classList.contains('nbx-on')) lastPåNytt();
  });

  // ---------- Hjelpere ----------
  const lag = (tag, klasse, ...innhold) => {
    const e = document.createElement(tag);
    if (klasse) e.className = klasse;
    e.append(...innhold);
    return e;
  };
  const tekst = (e) => (e?.textContent || '').replace(/\s+/g, ' ').trim();
  const skjul = (...e) => e.forEach((x) => x?.classList.add('nbx-fs-skjult'));

  // ---------- Søkefeltet øverst ----------
  // Ett søkefelt over karusellen for de samme søkene som står i sidemenyen: torrenter, ønsker,
  // forumet og medlemmer. Skjemaet sendes som sidens egne (GET, samme adresse og feltnavn som
  // skjemaene i sidemenyen), og torrentsøket tar også tmdb:603 og IMDb-nummer (sok.js).
  // «/» hopper til feltet, og det du søkte i sist, huskes.
  const OMFANG = [
    { id: 'torrent', navn: 'Torrenter', skjema: 'Torrents', action: '/browse.php', felt: 'search', tekst: 'Søk etter torrenter …' },
    { id: 'onske', navn: 'Ønsker', skjema: 'Ønsker', action: '/requests.php', felt: 'search', tekst: 'Søk i ønskene …' },
    { id: 'forum', navn: 'Forum', skjema: 'Forum', action: '/forums.php', felt: 'search', tekst: 'Søk i forumet …' },
    { id: 'medlem', navn: 'Medlemmer', skjema: 'Medlemmer', action: '/usersearch.php', felt: 'n', tekst: 'Søk etter medlemmer …' },
  ];
  const OMFANG_NØKKEL = 'nbx-fs-omfang';

  function søkeikon() {
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('class', 'nbx-fs-sokikon');
    svg.setAttribute('aria-hidden', 'true');
    const sirkel = document.createElementNS(NS, 'circle');
    sirkel.setAttribute('cx', '11');
    sirkel.setAttribute('cy', '11');
    sirkel.setAttribute('r', '7');
    const skaft = document.createElementNS(NS, 'path');
    skaft.setAttribute('d', 'm20 20-3.6-3.6');
    svg.append(sirkel, skaft);
    return svg;
  }

  function søkefelt() {
    const form = lag('form', 'nbx-fs-sok');
    form.method = 'get';
    form.setAttribute('role', 'search');
    const felt = lag('input', 'nbx-fs-sokinput');
    felt.type = 'search';
    felt.autocomplete = 'off';
    felt.spellcheck = false;
    felt.title = 'Trykk / for å hoppe hit';
    felt.setAttribute('aria-label', 'Søk');
    const skjulte = lag('span', 'nbx-fs-skjulte');
    const knapp = lag('button', 'nbx-fs-sokknapp', 'Søk');
    knapp.type = 'submit';
    const valg = lag('div', 'nbx-fs-omfang');
    valg.setAttribute('role', 'group');
    valg.setAttribute('aria-label', 'Hva du søker i');
    const knapper = OMFANG.map((o) => {
      const b = lag('button', '', o.navn);
      b.type = 'button';
      b.dataset.omfang = o.id;
      b.addEventListener('click', () => {
        velg(o.id, true);
        felt.focus();
      });
      return b;
    });
    valg.append(...knapper);
    form.append(lag('div', 'nbx-fs-sokfelt', søkeikon(), felt, skjulte, valg, knapp));

    // Adressen og feltnavnet hentes fra sidens eget skjema i sidemenyen når det finnes
    function velg(id, lagre) {
      const o = OMFANG.find((x) => x.id === id) || OMFANG[0];
      const sidens = document.forms.namedItem(o.skjema);
      form.action = sidens?.getAttribute('action') || o.action;
      felt.name = sidens?.querySelector('input[type="text"]')?.name || o.felt;
      felt.placeholder = o.tekst;
      form.dataset.omfang = o.id;
      skjulte.replaceChildren(...[...(sidens?.querySelectorAll('input[type="hidden"]') || [])].map((i) => i.cloneNode()));
      for (const b of knapper) b.setAttribute('aria-pressed', String(b.dataset.omfang === o.id));
      if (lagre) {
        try { localStorage.setItem(OMFANG_NØKKEL, o.id); } catch { /* privat modus */ }
      }
    }
    let sist = 'torrent';
    try { sist = localStorage.getItem(OMFANG_NØKKEL) || sist; } catch { /* privat modus */ }
    velg(sist, false);
    // Tomt felt: ingenting sendes
    form.addEventListener('submit', (e) => {
      if (felt.value.trim()) return;
      e.preventDefault();
      felt.focus();
    });
    return form;
  }

  // Over karusellen (eller over kolonnene når karusellen ikke vises)
  function settInnSøk() {
    const forside = document.querySelector('#content > .nbx-forside');
    if (!forside || document.querySelector('#content > .nbx-fs-sok')) return;
    (document.querySelector('#content > .nbx-karusell') || forside).before(søkefelt());
    document.addEventListener('keydown', (e) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target;
      if (t instanceof HTMLElement && (t.isContentEditable || /^(input|textarea|select)$/i.test(t.tagName))) return;
      const felt = document.querySelector('.nbx-fs-sokinput');
      if (!felt) return;
      e.preventDefault();
      felt.focus();
      felt.select();
    });
  }

  // Et panel med overskrift; «hode» kan få lenker eller knapper til høyre
  function panel(klasse, tittel) {
    const el = lag('section', `nbx-fs-panel ${klasse}`);
    const hode = lag('div', 'nbx-fs-hode');
    if (tittel) {
      const t = lag('div', 'nbx-fs-tittel', tittel);
      t.setAttribute('role', 'heading');
      t.setAttribute('aria-level', '2');
      hode.append(t);
    }
    const innhold = lag('div', 'nbx-fs-innhold');
    el.append(hode, innhold);
    return { el, hode, innhold };
  }

  // «1003 uker siden» → «for 19 år siden», «11 uker siden» → «for 3 måneder siden»
  function siden(s) {
    const t = String(s || '').trim();
    const m = t.match(/^(\d+)\s+uker?\s+siden$/i);
    if (m) {
      const uker = Number(m[1]);
      if (uker >= 104) return `for ${Math.floor(uker / 52.18)} år siden`;
      if (uker >= 52) return 'for over et år siden';
      if (uker >= 9) {
        const mnd = Math.round(uker / 4.35);
        return `for ${mnd} måned${mnd === 1 ? '' : 'er'} siden`;
      }
    }
    return /^\d.*siden$/i.test(t) ? `for ${t}` : t;
  }

  // ---------- Statistikk ----------
  // Nøkkeltallene som kort; resten under «All statistikk», som husker om den er åpen
  const NØKKELTALL = ['pålogget siste 30 min', 'pålogget siste døgn', 'torrents', 'seedere', 'leechere', 'total hastighet'];
  const ÅPEN = 'nbx-forside-statistikk';

  function rekordtekst(r) {
    if (r.nå === r.rekord) return lag('span', 'nbx-fs-nyrekord', 'rekord nå');
    return lag('span', '', `rekord ${r.rekord}${r.når ? `, ${siden(r.når)}` : ''}`);
  }

  // «128.76 MB/s»: enheten litt mindre enn tallet
  function verdi(t) {
    const m = String(t).match(/^([\d\s.,\u00a0]+?)\s*([A-Za-z%]+(?:\/s)?)$/);
    return m ? [m[1], lag('span', 'nbx-fs-tenhet', m[2])] : [t];
  }

  function tallkort(r) {
    const k = lag('div', 'nbx-fs-tallkort', lag('div', 'nbx-fs-tnavn', r.navn), lag('div', 'nbx-fs-tverdi', ...verdi(r.nå)), lag('div', 'nbx-fs-trekord', rekordtekst(r)));
    k.title = `${r.navn}: ${r.nå} (rekord ${r.rekord}${r.når ? `, ${r.når}` : ''})`;
    return k;
  }

  function statrad(r) {
    return lag('div', 'nbx-fs-rad', lag('span', 'nbx-fs-rnavn', r.navn), lag('span', 'nbx-fs-rverdi', r.nå), lag('span', 'nbx-fs-rrekord', rekordtekst(r)));
  }

  // Serverbelastningen som en liten måler, i fargen siden selv bruker (grønn, gul eller rød)
  function måler(boks) {
    const m = tekst(boks).match(/([\d.,]+)\s*%/);
    const pst = m ? parseFloat(m[1].replace(',', '.')) : NaN;
    if (!Number.isFinite(pst)) return null;
    const stolpe = boks.querySelector('.progressbar > div')?.className || '';
    const nivå = /green/.test(stolpe) ? 'lav' : /yellow/.test(stolpe) ? 'middels' : /red/.test(stolpe) ? 'hoy'
      : pst < 50 ? 'lav' : pst < 75 ? 'middels' : 'hoy';
    const fyll = lag('div', 'nbx-fs-mfyll');
    fyll.style.width = `${Math.min(100, Math.max(0, pst))}%`;
    const el = lag('div', `nbx-fs-maler nbx-fs-maler-${nivå}`,
      lag('div', 'nbx-fs-mtopp', lag('span', '', 'Serverbelastning'), lag('b', '', `${Math.round(pst)} %`)),
      lag('div', 'nbx-fs-mspor', fyll));
    el.title = `Gjennomsnittlig serverbelastning: ${pst} %`;
    return el;
  }

  function statistikkpanel(b, belastning, velkommen) {
    const rader = [];
    for (const t of b.boks?.querySelectorAll('table') || []) {
      for (const r of t.rows) {
        if (r.cells.length < 4) continue;
        const navn = tekst(r.cells[0]);
        if (!navn) continue;
        rader.push({ navn, nå: tekst(r.cells[1]), rekord: tekst(r.cells[2]), når: tekst(r.cells[3]) });
      }
    }
    if (!rader.length) return null;
    const p = panel('nbx-fs-statistikk', 'Statistikk');
    const viktige = NØKKELTALL.map((n) => rader.find((r) => r.navn.toLowerCase() === n)).filter(Boolean);
    const kort = viktige.length ? viktige : rader.slice(0, 6);
    p.innhold.append(lag('div', 'nbx-fs-tall', ...kort.map(tallkort)));
    const m = belastning?.boks && måler(belastning.boks);
    if (m) {
      p.innhold.append(m);
      skjul(belastning.h, belastning.boks);
    }
    const resten = rader.filter((r) => !kort.includes(r));
    if (resten.length) {
      const mer = lag('details', 'nbx-fs-mer', lag('summary', '', 'All statistikk'), lag('div', 'nbx-fs-rader', ...resten.map(statrad)));
      try { mer.open = localStorage.getItem(ÅPEN) === 'ja'; } catch {}
      mer.addEventListener('toggle', () => {
        try {
          if (mer.open) localStorage.setItem(ÅPEN, 'ja');
          else localStorage.removeItem(ÅPEN);
        } catch {}
      });
      p.innhold.append(mer);
    }
    const fot = lag('div', 'nbx-fs-statfot');
    const medlem = velkommen?.querySelector('a[href*="userdetails"]');
    if (medlem) {
      fot.append(lag('span', '', 'Nyeste medlem: ', medlem));
      skjul(velkommen);
    }
    const oppdatert = [...(b.boks.querySelectorAll('p') || [])].find((x) => /Oppdatert/i.test(x.textContent));
    if (oppdatert) fot.append(lag('span', 'nbx-fs-oppdatert', tekst(oppdatert)));
    if (fot.childNodes.length) p.innhold.append(fot);
    skjul(b.h, b.boks);
    return p.el;
  }

  // ---------- Avstemning ----------
  // Svarene som klikkbare felt i kolonner, «Stem!» under, og lenkene på én linje. Etter at du
  // har stemt, er det ledende svaret i resultatene uthevet.
  function avstemningspanel(b) {
    const p = panel('nbx-fs-avstemning', 'Avstemning');
    // Lenkene i sidens overskrift blir stående til høyre i hodet
    const lenker = b.h.querySelector('span');
    if (lenker && lenker.querySelector('a')) {
      lenker.classList.add('nbx-fs-hodelenker');
      p.hode.append(lenker);
    }
    skjul(b.h);
    if (!b.boks) return p.el;
    p.innhold.append(b.boks);
    try { kompaktAvstemning(b.boks); } catch (e) { console.warn('[Designupgrade] avstemning', e); }
    return p.el;
  }

  function kompaktAvstemning(boks) {
    const form = boks.querySelector('form');
    const radioer = form ? [...form.querySelectorAll('input[type="radio"]')] : [];
    if (radioer.length) {
      const svar = lag('div', 'nbx-poll-valg');
      radioer[0].before(svar);
      for (const r of radioer) {
        const etikett = lag('span', 'nbx-poll-tekst');
        for (let n = r.nextSibling; n && n.nodeName !== 'BR' && n.nodeName !== 'INPUT' && n.nodeName !== 'DIV';) {
          const neste = n.nextSibling;
          etikett.append(n);
          n = neste;
        }
        const felt = lag('label', 'nbx-poll-svar', r, etikett);
        if (r.value === '255' || /blank stemme/i.test(etikett.textContent)) felt.classList.add('nbx-poll-blank');
        svar.append(felt);
      }
      form.querySelectorAll('br').forEach((br) => br.remove());
    }
    form?.querySelector('input[type="submit"]')?.classList.add('nbx-poll-stem');
    for (const t of boks.querySelectorAll('table.poll')) {
      let leder = null;
      let maks = -1;
      for (const r of t.rows) {
        const pst = parseFloat(tekst(r.cells[2]).replace(',', '.'));
        if (pst > maks) { maks = pst; leder = r; }
      }
      leder?.classList.add('nbx-poll-leder');
    }
    // «Tidligere avstemninger» og «Diskuter denne avstemningen»
    const lenkeavsnitt = [...boks.querySelectorAll(':scope > p')].filter((x) => x.querySelector('a') && tekst(x).length < 60);
    if (lenkeavsnitt.length) {
      const rad = lag('div', 'nbx-poll-lenker');
      lenkeavsnitt[0].before(rad);
      lenkeavsnitt.forEach((x, i) => {
        if (i) rad.append(lag('span', 'nbx-fskille', '·'));
        rad.append(...x.childNodes);
        x.remove();
      });
    }
  }

  // ---------- Kunngjøring ----------
  // Tittel, forfatter og «8 uker siden» øverst i kortet. Krysset skjuler den til det kommer en ny.
  const SKJULT = 'skjultKunngjoring';
  function kunngjøringskort(b) {
    const p = panel('nbx-fs-kunngjoring', 'Kunngjøring');
    const info = b.h.querySelector('span');
    const lenker = info ? [...info.querySelectorAll('a')] : [];
    const tittel = lenker.find((a) => !/userdetails/.test(a.getAttribute('href') || ''));
    const forfatter = lenker.find((a) => /userdetails/.test(a.getAttribute('href') || ''));
    const infotekst = tekst(info);
    const tid = (infotekst.match(/\d{4}-\d{2}-\d{2} \d{2}:\d{2}(?::\d{2})?/) || [''])[0];
    const når = (infotekst.match(/\(([^)]*siden)\)/) || [])[1] || '';
    const id = `${tittel?.getAttribute('href') || tekst(b.boks).slice(0, 80)}|${tid}`;
    if (tittel) {
      tittel.classList.add('nbx-fs-ktittel');
      p.innhold.append(tittel);
    }
    const meta = lag('div', 'nbx-fs-kmeta');
    if (forfatter) meta.append('av ', forfatter);
    if (når || tid) {
      const t = lag('span', '', når ? siden(når) : tid);
      if (tid) t.title = tid;
      if (meta.childNodes.length) meta.append(lag('span', 'nbx-fskille', '·'));
      meta.append(t);
    }
    if (meta.childNodes.length) p.innhold.append(meta);
    if (b.boks) {
      b.boks.classList.add('nbx-fs-ktekst');
      p.innhold.append(b.boks);
    }
    skjul(b.h);
    const lukk = lag('button', 'nbx-fs-lukk', '×');
    lukk.type = 'button';
    lukk.title = 'Skjul kunngjøringen til det kommer en ny';
    lukk.setAttribute('aria-label', lukk.title);
    p.hode.append(lukk);
    const visKnapp = lag('button', 'nbx-fs-lenkeknapp', 'Vis');
    visKnapp.type = 'button';
    const skjultLinje = lag('div', 'nbx-fs-kskjult', 'Kunngjøringen er skjult. ', visKnapp);
    const sett = (av) => {
      p.el.hidden = av;
      skjultLinje.hidden = !av;
    };
    sett(false);
    api?.storage?.local.get({ [SKJULT]: '' }).then((v) => sett(v[SKJULT] === id)).catch(() => {});
    lukk.addEventListener('click', () => {
      sett(true);
      api?.storage?.local.set({ [SKJULT]: id });
    });
    visKnapp.addEventListener('click', () => {
      sett(false);
      api?.storage?.local.remove(SKJULT);
    });
    return lag('div', 'nbx-fs-kplass', p.el, skjultLinje);
  }

  // Bokser forsiden ikke kjenner: sidens egen overskrift i hodet og innholdet under
  function annetPanel(b) {
    const p = panel('nbx-fs-annet', '');
    b.h.classList.remove('nbx-fs-skjult');
    b.boks?.classList.remove('nbx-fs-skjult');
    p.hode.append(b.h);
    if (b.boks) p.innhold.append(b.boks);
    return p.el;
  }

  // ---------- Oppsettet ----------
  function bygg() {
    const innhold = document.querySelector('#content');
    const liten = innhold?.querySelector(':scope > div.small');
    if (!liten || innhold.querySelector(':scope > .nbx-forside')) return false;
    const bokser = [...liten.querySelectorAll(':scope > h1')].map((h) => {
      const neste = h.nextElementSibling;
      return { h, boks: neste?.matches('div.contentbox') ? neste : null, navn: tekst(h) };
    });
    const finn = (re) => bokser.find((x) => re.test(x.navn));
    const kunngjøring = finn(/^Siste kunngj/i);
    const avstemning = finn(/^Avstemning/i);
    const statistikk = finn(/^Statistikk/i);
    const belastning = finn(/^Serverbelastning/i);
    const kjente = [kunngjøring, avstemning, statistikk, belastning];
    const fraskriver = [...liten.querySelectorAll(':scope > p')].find((x) => /Rettighetsfraskriver/i.test(x.textContent));
    const velkommen = [...innhold.querySelectorAll(':scope > p')].find((x) => /siste medlem/i.test(x.textContent));
    const siste = innhold.querySelector('#lastposts');
    const bryter = innhold.querySelector('a#shlp')?.closest('h3') || null;

    const venstre = lag('div', 'nbx-fs-kol nbx-fs-venstre');
    const høyre = lag('div', 'nbx-fs-kol nbx-fs-hoyre');
    const bunn = lag('div', 'nbx-fs-bunn'); // bokser forsiden ikke kjenner, i full bredde
    const forside = lag('div', 'nbx-forside', lag('div', 'nbx-fs-rutenett', venstre, høyre), bunn);
    (bryter || siste || liten).before(forside);

    if (siste) {
      const p = panel('nbx-fs-forum', 'Siste foruminnlegg');
      if (bryter) {
        // «Skjul»/«Vis» til høyre i hodet (sidens eget skript bytter teksten i span-en)
        const lenke = bryter.querySelector('a#shlp');
        for (const n of [...lenke.childNodes]) if (n.nodeType === Node.TEXT_NODE) n.remove();
        lenke.title = 'Skjul eller vis siste foruminnlegg';
        lenke.classList.add('nbx-fs-hodelenke');
        p.hode.append(lenke);
        skjul(bryter);
      }
      p.innhold.append(siste);
      venstre.append(p.el);
      const t = siste.querySelector('table.forumTable');
      if (t && !påMobil()) {
        try { NBX.forumListe?.(t); } catch (e) { console.warn('[Designupgrade] siste foruminnlegg', e); }
      }
    }
    let stat = null;
    if (statistikk) {
      try { stat = statistikkpanel(statistikk, belastning, velkommen); } catch (e) { console.warn('[Designupgrade] statistikk', e); }
    }
    if (stat) venstre.append(stat);
    else if (statistikk) venstre.append(annetPanel(statistikk));
    // Ble ikke serverbelastningen en måler i statistikken, står boksen for seg
    if (belastning && (!stat || !belastning.h.classList.contains('nbx-fs-skjult'))) venstre.append(annetPanel(belastning));
    for (const b of bokser) if (!kjente.includes(b)) bunn.append(annetPanel(b));
    if (kunngjøring) høyre.append(kunngjøringskort(kunngjøring));
    if (avstemning) høyre.append(avstemningspanel(avstemning));
    if (fraskriver) {
      fraskriver.classList.add('nbx-fs-fraskriver');
      forside.append(fraskriver);
    }
    // Det som er igjen i sidens boks (utenom det som er skjult) flyttes ned, i full bredde
    for (const e of [...liten.children]) {
      if (e.matches('script, br, .clear, .nbx-fs-skjult')) continue;
      bunn.append(e);
    }
    skjul(liten);
    return true;
  }

  NBX.liste.push({
    navn: 'Forsiden i nytt oppsett',
    sider: ['index'],
    kjør() {
      valg.then((ny) => {
        let bygd = false;
        if (ny) {
          try { bygd = bygg(); } catch (e) { console.warn('[Designupgrade] forsiden', e); }
          if (bygd) {
            try { settInnSøk(); } catch (e) { console.warn('[Designupgrade] søkefeltet', e); }
          }
        }
        if (!bygd) root.classList.remove('nbx-forside-ny');
        ferdig(bygd);
        vis();
      });
    },
  });
})();
