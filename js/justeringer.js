// Designupgrade — dine JavaScript-justeringer
// ---------------------------------------------------------------
// Kjøres bare på siden manifest.json peker på. Siden er urørt til du legger noe inn i
// JUSTERINGER nederst. Virker i både Firefox og Chrome.

(() => {
  'use strict';

  // ---------- iPhone/iPad: ødelagt adresse etter innlogging ----------
  // Siden sender omdirigeringen etter innlogging to ganger (to like Location-linjer).
  // Chrome og Firefox bruker én av dem, men WebKit (Safari, Orion og alle nettlesere på
  // iPhone/iPad) slår dem sammen til «https://siden/, https://siden/» og havner på en
  // side som ikke finnes. Gjenkjenn det og gå til adressen det gjaldt. Gjelder bare når
  // hver del etter kommaet selv er en hel adresse på samme side.
  const omdirigering = (() => {
    let adr;
    try { adr = decodeURI(location.href); } catch { return null; }
    const deler = adr.split(/,\s+/);
    if (deler.length < 2) return null;
    const vert = (h) => h.replace(/^www\./, '');
    const url = [];
    for (const d of deler) {
      if (!/^(https?:\/\/|\/)/.test(d)) return null; // vanlig tekst med komma: ikke rør
      try { url.push(new URL(d, location.origin)); } catch { return null; }
    }
    if (url.some((u) => vert(u.hostname) !== vert(location.hostname))) return null;
    return url[0].href;
  })();
  if (omdirigering && omdirigering !== location.href) {
    location.replace(omdirigering);
    return;
  }

  const api = globalThis.browser ?? globalThis.chrome;
  const root = document.documentElement;

  // Hvilken side du er på: «browse», «details», «index» osv.
  const side = location.pathname.replace(/^\/+/, '').replace(/\.php$/, '') || 'index';
  root.dataset.nbxSide = side;

  // Felles for alle filene i utvidelsen. Andre filer (f.eks. plakat.js)
  // legger sine justeringer i NBX.liste, så kjøres de sammen med dine.
  const NBX = (globalThis.NBX = globalThis.NBX || { liste: [] });
  NBX.api = api;
  NBX.side = side;

  // Av/på fra popupen. CSS-justeringer følger klassen nbx-on med en gang;
  // JS-justeringer kjøres bare når siden lastes med Designupgrade på.
  const setOn = (on) => root.classList.toggle('nbx-on', on !== false);
  setOn(true);

  // Mørk modus for hele siden (tema-mork.css følger klassen nbx-tema-mork, «Svart»
  // legger til nbx-tema-morkere, og «Grå» legger til nbx-tema-gra oppå den).
  // Innstillingen leses asynkront, så et lite hint i sidens localStorage gjør at
  // klassene er på plass før siden tegnes første gang (ellers blinker den lyst).
  const TEMA_HINT = 'nbx-tema';
  const temaklasser = (modus) => {
    root.classList.toggle('nbx-tema-mork', modus !== 'av');
    root.classList.toggle('nbx-tema-morkere', modus === 'morkere' || modus === 'gra');
    root.classList.toggle('nbx-tema-gra', modus === 'gra');
  };
  const setTema = (modus) => {
    temaklasser(modus);
    try {
      if (modus !== 'av') localStorage.setItem(TEMA_HINT, modus);
      else localStorage.removeItem(TEMA_HINT);
    } catch {}
    oppdaterStiler();
  };
  // morkModus: 'av', 'mork' (Blå), 'gra' (Grå) eller 'morkere' (Svart) (morktTema er med for eldre innstillinger)
  const temaModus = (v) => (!v.morktTema ? 'av' : ['gra', 'morkere'].includes(v.morkModus) ? v.morkModus : 'mork');
  const temaVerdi = { morktTema: false, morkModus: '' };

  // Mørk modus bygger på sidens standardtema. Har man valgt et annet tema
  // (BrokenStones, Matrix …), slår fargene og bildene i det gjennom, så så lenge
  // mørk modus er på, importeres standardtemaet i stedet. Originalen tas vare på
  // i data-nbx-original og settes tilbake når mørk modus slås av.
  const TEMA_RE = /(themes\/)([\w-]+)(\/style\.css)/i;
  const morkAktiv = () => root.classList.contains('nbx-tema-mork') && root.classList.contains('nbx-on');
  function standardtema(el, på) {
    if (!(el instanceof HTMLStyleElement)) return;
    const orig = el.dataset.nbxOriginal ?? el.textContent;
    const m = orig.match(TEMA_RE);
    if (!m || m[2].toLowerCase() === 'default') return;
    if (på) {
      el.dataset.nbxOriginal = orig;
      const ny = orig.replace(TEMA_RE, '$1default$3');
      if (el.textContent !== ny) el.textContent = ny;
    } else if (el.dataset.nbxOriginal !== undefined) {
      el.textContent = el.dataset.nbxOriginal;
      delete el.dataset.nbxOriginal;
    }
  }
  function oppdaterStiler() {
    const på = morkAktiv();
    document.querySelectorAll('style').forEach((s) => standardtema(s, på));
  }
  // <head> leses etter at denne fila kjører: fang <style> idet den kommer, før siden tegnes
  if (document.readyState === 'loading') {
    const vakt = new MutationObserver((endringer) => {
      if (!morkAktiv()) return;
      for (const e of endringer) {
        for (const n of e.addedNodes) standardtema(n.nodeType === 3 ? n.parentNode : n, true);
        if (e.target.nodeName === 'STYLE') standardtema(e.target, true);
      }
    });
    vakt.observe(root, { childList: true, subtree: true });
    document.addEventListener('DOMContentLoaded', () => { vakt.disconnect(); oppdaterStiler(); }, { once: true });
  }

  try {
    const hint = localStorage.getItem(TEMA_HINT);
    if (['mork', 'gra', 'morkere'].includes(hint)) temaklasser(hint);
  } catch {}

  // Julelogo bare i desember. De mørke temaene har sin egen (tema-mork.css følger klassen nbx-jul),
  // og i lyst tema er det sidens. Siden lar gjerne sin stå en stund etter nyttår, og da viser lyst
  // tema den vanlige logoen likevel (justeringer.css følger klassen nbx-jul-over). Regelen til siden
  // ligger i <style> i <head>, så den er funnet før siden tegnes.
  if (new Date().getMonth() === 11) root.classList.add('nbx-jul');
  else {
    const sidenHarJulelogo = () => [...document.querySelectorAll('head style')].some((s) => {
      const t = s.dataset.nbxOriginal ?? s.textContent;
      return /#header_logo[^{}]*\{[^{}]*\/logof1_jul\./.test(t) && t.match(TEMA_RE)?.[2].toLowerCase() === 'default';
    });
    const se = () => { if (sidenHarJulelogo()) root.classList.add('nbx-jul-over'); return !!document.body; };
    if (!se()) {
      const logovakt = new MutationObserver(() => { if (se()) logovakt.disconnect(); });
      logovakt.observe(root, { childList: true, subtree: true });
    }
  }

  // Tekst som er UTF-8, men er lest som noe annet. Malene (ajax.php?a=tpl) leses som
  // ISO-8859-1/windows-1252 («fÃ¥tt» → «fått»). Filer, Alternativer og peers på torrentsiden
  // (ajax_details.php) leses som ISO-8859-15 («HusdrÃžmmen» → «Husdrømmen»): navn fra
  // databasen er UTF-8 der, mens sidens egen tekst er riktig og blir stående.
  // Rører bare tekst som hele veien kan leses tilbake som gyldig UTF-8.
  const ISO15 = { 0x20AC: 0xA4, 0x0160: 0xA6, 0x0161: 0xA8, 0x017D: 0xB4, 0x017E: 0xB8, 0x0152: 0xBC, 0x0153: 0xBD, 0x0178: 0xBE };
  const CP1252 = { 0x20AC: 0x80, 0x201A: 0x82, 0x0192: 0x83, 0x201E: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87, 0x02C6: 0x88,
    0x2030: 0x89, 0x0160: 0x8A, 0x2039: 0x8B, 0x0152: 0x8C, 0x017D: 0x8E, 0x2018: 0x91, 0x2019: 0x92, 0x201C: 0x93, 0x201D: 0x94,
    0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97, 0x02DC: 0x98, 0x2122: 0x99, 0x0161: 0x9A, 0x203A: 0x9B, 0x0153: 0x9C, 0x017E: 0x9E, 0x0178: 0x9F };
  function fiksTegn(tekst) {
    if (!/[\u00C2-\u00F4][\u0080-\u00BF\u0152-\u2122]/.test(tekst)) return tekst;
    for (const tabell of [ISO15, CP1252]) {
      const bytes = [];
      let ok = true;
      for (const ch of tekst) {
        const c = ch.codePointAt(0);
        const b = c < 0x100 ? c : tabell[c];
        if (b === undefined) { ok = false; break; }
        bytes.push(b);
      }
      if (!ok) continue;
      try { return new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(bytes)); } catch {}
    }
    return tekst;
  }
  // Retter tekst og title/alt i det som er satt inn
  function fiksTegnI(rot) {
    if (rot.nodeType === Node.TEXT_NODE) {
      const ny = fiksTegn(rot.nodeValue);
      if (ny !== rot.nodeValue) rot.nodeValue = ny;
      return;
    }
    if (rot.nodeType !== Node.ELEMENT_NODE) return;
    const gå = document.createTreeWalker(rot, NodeFilter.SHOW_TEXT);
    for (let n = gå.nextNode(); n; n = gå.nextNode()) {
      const ny = fiksTegn(n.nodeValue);
      if (ny !== n.nodeValue) n.nodeValue = ny;
    }
    for (const el of [rot, ...rot.querySelectorAll('[title], [alt]')]) {
      for (const navn of ['title', 'alt']) {
        const v = el.getAttribute(navn);
        if (!v) continue;
        const ny = fiksTegn(v);
        if (ny !== v) el.setAttribute(navn, ny);
      }
    }
  }
  NBX.fiksTegnI = fiksTegnI; // liste.js retter Alternativer før de blir kort

  // ---------- Brukerinfo i innlegg og kommentarer ----------
  // Under avataren står «Medlem i … Lastet opp: … Lastet ned: … Ratio: …» som løpende
  // tekst, og tallene havner på en annen linje enn det de hører til. Her blir hver linje
  // et lite felt (Medlem, Opp, Ned, Ratio), og flaggene står til slutt. En tom
  // «Nasjonalitet:» tas ikke med. Originalen (div.stats) blir stående og vises igjen når
  // Designupgrade skrus av. Feltene står på én linje over innlegget, ved siden av et lite
  // bilde (justeringer.css på PC, mobil.css på mobil).
  const KORTNAVN = { 'lastet opp': 'Opp', 'lastet ned': 'Ned', ratio: 'Ratio', nasjonalitet: '' };
  function innleggsfelt(rad, noder) {
    const tekst = noder.map((n) => n.textContent).join('').replace(/\s+/g, ' ').trim();
    // Verdien er elementene i linja (fargede tall, flagg), ikke den skjulte tomme etiketten
    const elementer = noder.filter((n) => n.nodeType === Node.ELEMENT_NODE && !n.classList.contains('nbx-tom-nasjonalitet'));
    let navn = '';
    let verdi = elementer.map((n) => n.cloneNode(true));
    const medlem = tekst.match(/^Medlem i (.+)$/i);
    const kolon = tekst.match(/^([^:]{1,24}):\s*(.*)$/);
    if (medlem) {
      navn = 'Medlem';
      verdi = [medlem[1]];
    } else if (kolon) {
      const nøkkel = kolon[1].trim().toLowerCase();
      navn = nøkkel in KORTNAVN ? KORTNAVN[nøkkel] : kolon[1].trim();
      if (!verdi.length) verdi = kolon[2] ? [kolon[2]] : [];
    } else if (tekst) {
      verdi = noder.map((n) => n.cloneNode(true));
    }
    if (!verdi.length) return; // tom linje, eller «Nasjonalitet:» uten flagg
    const f = document.createElement('div');
    f.className = 'nbx-mstat-felt';
    if (navn) {
      const n = document.createElement('span');
      n.className = 'nbx-mstat-navn';
      n.textContent = navn;
      f.append(n);
    }
    const v = document.createElement('span');
    v.className = 'nbx-mstat-verdi';
    v.append(...verdi);
    f.append(v);
    rad.append(f);
  }
  function innleggsinfo() {
    for (const stats of document.querySelectorAll('.wrapcomment div.avatar div.stats:not([data-nbx-pstat])')) {
      stats.dataset.nbxPstat = '';
      const rad = document.createElement('div');
      rad.className = 'nbx-pstat';
      let linje = [];
      for (const n of stats.childNodes) {
        if (n.nodeName === 'BR') { innleggsfelt(rad, linje); linje = []; } else linje.push(n);
      }
      innleggsfelt(rad, linje);
      if (!rad.children.length) continue; // ingenting å vise: originalen står
      stats.classList.add('nbx-pstat-klar');
      stats.after(rad);
    }
  }

  // «2026-12-02 19:50:08» → «i dag kl. 19:50», «2. des. kl. 19:50» … (NBX.tidTekst fra
  // kommentarer.js, som er lastet når justeringene kjøres). null når det ikke er en tid.
  function kortTid(tekst) {
    const m = String(tekst).match(/(\d{4})-(\d\d)-(\d\d)\s+(\d\d):(\d\d)(?::(\d\d))?/);
    if (!m || !NBX.tidTekst) return null;
    return NBX.tidTekst(new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)));
  }

  // ---------- Toppmenyen: ikoner ----------
  // Enkle strekikoner (24 × 24, fargen følger teksten) for sidene som kan stå i toppmenyen.
  // Sider som ikke står her, får ikke noe ikon.
  const MENYIKON = {
    index: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/>',
    browse: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>',
    forums: '<path d="M4 4h12v9H9l-5 4z"/><path d="M16 8h4v12l-4-3h-6v-4"/>',
    log: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    tools: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
    support: '<path d="M5 4h14l2 9v7H3v-7z"/><path d="M3 13h5l1.5 3h5L16 13h5"/>',
    chat: '<path d="M4 5h16v11H10l-6 4z"/>',
    topten: '<path d="M5 20v-9M12 20V4M19 20v-6"/>',
    requests: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
    upload: '<path d="M12 15V4M7 9l5-5 5 5M4 20h16"/>',
    rules: '<path d="M5 19.5V5a2 2 0 0 1 2-2h13v15H7a2 2 0 0 0-2 2 2 2 0 0 0 2 2h13"/>',
    faq: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.3a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5v.4M12 17h.01"/>',
    my: '<path d="M4 6h4M12 6h8M4 12h10M18 12h2M4 18h2M10 18h10"/><circle cx="10" cy="6" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="8" cy="18" r="2"/>',
    userdetails: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.6-4 4.6-6 8-6s6.4 2 8 6"/>',
    staff: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c1.2-3.3 3.6-5 6.5-5s5.3 1.7 6.5 5M16 4.6a3.5 3.5 0 0 1 0 6.8M18 15.2c1.8.7 3 2.3 3.6 4.8"/>',
    inbox: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
    torrents: '<path d="M6 3h12v18l-6-4-6 4z"/>',
    polls: '<path d="M4 6h10M4 12h16M4 18h7"/>',
    donate: '<path d="M12 20s-7-4.4-9-8.7C1.7 8.4 3.6 5 7 5c2 0 3.3 1.1 5 3 1.7-1.9 3-3 5-3 3.4 0 5.3 3.4 4 6.3C19 15.6 12 20 12 20z"/>',
    notifications: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
    lastcomments: '<path d="M4 5h16v11H10l-6 4z"/><path d="M8 9h8M8 12h5"/>',
  };
  MENYIKON.viewrequests = MENYIKON.requests;

  const JUSTERINGER = [
    // Hver justering er et objekt. «sider» er valgfritt (utelates = alle sider).
    {
      navn: 'Rett æøå i meldingsmaler',
      // Malene i «Velg en mal» (f.eks. «Invite» når du svarer i Staffbox) kommer fra
      // ajax.php?a=tpl som UTF-8, men siden sier at de er ISO-8859-1. Rettes i tekstfeltet.
      kjør() {
        const fiks = (ta) => {
          const ny = fiksTegn(ta.value);
          if (ny !== ta.value) ta.value = ny;
        };
        document.addEventListener('focusin', (e) => { if (e.target instanceof HTMLTextAreaElement) fiks(e.target); });
        const mal = document.getElementById('mal');
        if (mal) {
          mal.addEventListener('change', () => {
            let n = 0;
            const t = setInterval(() => {
              document.querySelectorAll('textarea').forEach(fiks);
              if (++n > 25) clearInterval(t);
            }, 120);
          });
        }
      },
    },

    {
      navn: 'Rett æøå i Filer, Alternativer og peers på torrentsiden',
      // Siden henter dem fra ajax_details.php og leser svaret som ISO-8859-15, men navn på
      // torrenter, filer og brukere kommer som UTF-8 («HusdrÃžmmen»). Rettes når de settes inn.
      sider: ['details'],
      kjør() {
        const details = document.getElementById('details') || document.body;
        new MutationObserver((endringer) => {
          for (const e of endringer) for (const n of e.addedNodes) fiksTegnI(n);
        }).observe(details, { childList: true, subtree: true });
      },
    },

    {
      // Sidens egne stilark (themes/…/style.css og kategoriikonene) importeres fra en <style>,
      // og av og til blir de ikke lastet. Da står bare mørk modus igjen: logoen blir tekst,
      // menyen stables loddrett og datoen havner oppå ikonene. Mangler et stilark når siden er
      // ferdig lastet, hentes det på nytt (opptil to ganger). Står det i konsollen (F12).
      navn: 'Hent sidens stilark på nytt om det mangler',
      kjør() {
        // Et stilark som ikke ble lastet, er tomt eller sperret (Chrome gir SecurityError).
        // Fra et annet domene er det alltid sperret, så de kan ikke sjekkes og hoppes over.
        const lastet = (r) => {
          let egen = true;
          try { egen = new URL(r.href, document.baseURI).origin === location.origin; } catch { egen = true; }
          try { return !!r.styleSheet && r.styleSheet.cssRules.length > 0; } catch { return !egen; }
        };
        const importer = (st) => {
          try { return [...st.sheet.cssRules].filter((r) => r.href && 'styleSheet' in r); } catch { return []; }
        };
        // Adressen får «nbx=1» eller «nbx=2» (forsøket), ikke et tidsstempel: da kan nettleseren
        // ta stilarket fra sin egen buffer neste gang i stedet for å laste det ned fra serveren
        // på nytt ved hver sidevisning.
        const hent = (st, href, forsøk) => {
          const ny = document.createElement('style');
          ny.dataset.nbxStilark = String(forsøk);
          ny.textContent = `@import url("${href}${href.includes('?') ? '&' : '?'}nbx=${forsøk}");`;
          st.after(ny);
          console.info(`[Designupgrade] Sidens stilark ble ikke lastet, henter det på nytt (forsøk ${forsøk}):`, href);
          setTimeout(() => {
            if (importer(ny).every(lastet)) return console.info('[Designupgrade] Stilarket er hentet:', href);
            ny.remove();
            if (forsøk < 2) hent(st, href, forsøk + 1);
            else console.warn('[Designupgrade] Fikk ikke hentet sidens stilark:', href);
          }, 4000);
        };
        const sjekk = () => {
          for (const st of document.querySelectorAll('style:not([data-nbx-stilark])')) {
            for (const r of importer(st)) if (!lastet(r)) hent(st, r.href, 1);
          }
        };
        if (document.readyState === 'complete') sjekk();
        else window.addEventListener('load', sjekk, { once: true });
      },
    },

    {
      navn: 'Standardavatar når avataren ikke kan lastes',
      // For noen brukere sender avatar.php et tomt bilde (0 byte, også uten utvidelsen), og da
      // viser nettleseren et ødelagt bilde der avataren skulle vært. Da brukes sidens
      // standardavatar i stedet. Originaladressen står i data-nbx-standard.
      kjør() {
        const STANDARD = '/themes/default/gfx/forums/default_avatar.gif';
        const erAvatar = (el) => el instanceof HTMLImageElement
          && (el.classList.contains('avatar') || /avatar\.php/i.test(el.getAttribute('src') || ''));
        const bytt = (img) => {
          if (!erAvatar(img) || img.dataset.nbxStandard !== undefined) return;
          img.dataset.nbxStandard = img.getAttribute('src') || '';
          img.src = STANDARD;
        };
        // Avatarer som feiler fra nå av, også i innlegg og kommentarer som hentes etterpå
        document.addEventListener('error', (e) => bytt(e.target), true);
        // Avatarer som alt har feilet (decode() avvises bare for bilder som ikke kan vises)
        document.querySelectorAll('img.avatar, img[src*="avatar.php"]').forEach((img) => {
          if (img.complete && img.naturalWidth === 0 && img.getAttribute('src')) img.decode().catch(() => bytt(img));
        });
      },
    },

    {
      navn: 'Ryddig innleggshode i forumet og kommentarene',
      // Etter navn og dato står handlingene som «- [Siter] - [Liker] - [Rediger] …». Klammene og
      // strekene tas bort, og lenkene blir små knapper til høyre (justeringer.css). Lenkene blir
      // liggende rett under overskriften, for forumets eget skript finner innlegget via forelderen
      // (Liker: parent().attr('id'), Slett og Skjul: parent().children('input.delbox')).
      // Navn, gruppe og dato samles i én blokk til venstre, og «TS» (trådstarter) blir et merke.
      // Det samme gjelder kommentarene på torrentsiden og i «Siste kommentarer» (kommentarer.js).
      kjør() {
        const hoder = document.querySelectorAll('.forumposts > h1.comment:not(.nbx-innleggshode), .comments h1.comment:not(.nbx-innleggshode)');
        // «Liker»-tallet står som « - 4 liker dette» (på egne innlegg uten «Liker»-knappen
        // foran). Streken tas bort, også når forumet skriver tallet på nytt etter et klikk.
        const likere = (h) => {
          for (const s of h.querySelectorAll(':scope > a.likebtn + span, :scope > span.nbx-likere')) {
            s.classList.add('nbx-likere');
            const t = s.textContent.replace(/^\s*-\s*/, '');
            if (t !== s.textContent) s.textContent = t;
          }
        };
        const erTekst = (n) => n.nodeType === Node.TEXT_NODE;
        for (const h of hoder) {
          const meta = document.createElement('span');
          meta.className = 'nbx-innlegg-meta';
          let handlinger = false;
          let ts = null;
          for (const n of [...h.childNodes]) {
            if (n.nodeType === Node.ELEMENT_NODE && n.matches('a[href="#top"], input.delbox')) continue;
            if (!handlinger) {
              // Handlingene begynner med en tekst som slutter på «[» rett før en lenke. Klammer
              // tidligere i teksten hører til gruppen, f.eks. «([VVIP] [Uploader])».
              const i = erTekst(n) && n.nextSibling?.nodeType === Node.ELEMENT_NODE ? n.nodeValue.search(/\s*-?\s*\[\s*$/) : -1;
              if (i < 0) { meta.append(n); continue; }
              // Teksten før første klamme hører til navn og dato
              handlinger = true;
              if (i > 0) meta.append(n.nodeValue.slice(0, i));
              n.remove();
              continue;
            }
            if (erTekst(n)) {
              if (!n.nodeValue.replace(/[\s\-[\]]+/g, '')) n.remove();
            } else if (n.nodeName === 'A') {
              if (n.title === 'Trådstarter') {
                n.classList.add('nbx-ts');
                ts = n;
              } else {
                n.classList.add('nbx-handling');
              }
            } else if (n.nodeName === 'SPAN') {
              n.classList.add('nbx-likere');
            }
          }
          // «TS» rett etter brukernavnet
          if (ts) {
            const bruker = meta.querySelector('a[href*="userdetails.php"]');
            if (bruker) bruker.after(' ', ts);
            else meta.append(' ', ts);
          }
          // Datoen («den 2026-12-02 19:50:08 (< 1 min siden)») tones litt ned og blir kortere
          // («i dag kl. 19:50»), med hele teksten når du holder over
          for (const t of [...meta.childNodes].filter(erTekst)) {
            const i = t.nodeValue.search(/den\s+\d{4}-\d\d-\d\d/);
            if (i < 0) continue;
            const tid = document.createElement('span');
            tid.className = 'nbx-innlegg-tid';
            const hel = t.nodeValue.slice(i).trim();
            const kort = kortTid(hel);
            tid.textContent = kort || hel;
            if (kort) tid.title = hel.replace(/^den\s+/, '');
            t.nodeValue = t.nodeValue.slice(0, i);
            t.after(tid);
          }
          h.insertBefore(meta, h.querySelector(':scope > a.nbx-handling'));
          h.classList.add('nbx-innleggshode');
          likere(h);
          new MutationObserver(() => likere(h)).observe(h, { childList: true, subtree: true, characterData: true });
        }
      },
    },

    {
      navn: 'Kortere tid i «Sist redigert»',
      // «Sist redigert av X den 2026-12-13 18:31:14» under innlegg og kommentarer
      kjør() {
        for (const p of document.querySelectorAll(':is(.forumposts, .comments) div.comment p')) {
          if (!/^\s*Sist redigert av/.test(p.textContent)) continue;
          for (const t of [...p.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE)) {
            const m = t.nodeValue.match(/\d{4}-\d\d-\d\d\s+\d\d:\d\d(?::\d\d)?/);
            const kort = m && kortTid(m[0]);
            if (!kort) continue;
            // «den 16. nov.», men «i går kl. 18:31» uten «den»
            const før = /^i /.test(kort) ? t.nodeValue.slice(0, m.index).replace(/den\s+$/, '') : t.nodeValue.slice(0, m.index);
            const etter = t.nodeValue.slice(m.index + m[0].length);
            const tid = document.createElement('span');
            tid.className = 'nbx-redigert-tid';
            tid.title = m[0];
            tid.textContent = kort;
            t.replaceWith(før, tid, etter);
          }
        }
      },
    },

    {
      navn: 'Skjul tom «Nasjonalitet:» under avataren',
      // Brukere uten flagg får likevel en tom «Nasjonalitet:» nederst i innlegg og kommentarer
      kjør() {
        for (const stats of document.querySelectorAll('.avatar div.stats')) {
          for (const n of [...stats.childNodes]) {
            if (n.nodeType !== Node.TEXT_NODE || !/Nasjonalitet:\s*$/.test(n.nodeValue)) continue;
            let neste = n.nextSibling;
            while (neste && neste.nodeType === Node.TEXT_NODE && !neste.nodeValue.trim()) neste = neste.nextSibling;
            if (neste) continue; // flagg etter teksten
            const s = document.createElement('span');
            s.className = 'nbx-tom-nasjonalitet';
            n.replaceWith(s);
            s.append(n);
          }
        }
      },
    },

    {
      navn: 'Brukerinfo som små felt i innlegg og kommentarer',
      kjør() {
        NBX.innleggsinfo = innleggsinfo; // mobil.js kjører den igjen når innhold kommer til
        innleggsinfo();
      },
    },

    {
      // Fanene øverst på mange sider (Mine torrents, innstillingene, profilen, topplistene,
      // varslene …) er lenker med «|» imellom. De blir små knapper (justeringer.css). Skillene
      // legges i et eget element som skjules, så avstanden mellom knappene blir jevn.
      navn: 'Fanene som knapper',
      kjør() {
        for (const meny of document.querySelectorAll('div.horizontalmenu:not([data-nbx-faner])')) {
          meny.dataset.nbxFaner = '';
          for (const n of [...meny.childNodes]) {
            if (n.nodeType !== Node.TEXT_NODE || !n.nodeValue.trim() || !/^[\s|·]*$/.test(n.nodeValue)) continue;
            const skille = document.createElement('span');
            skille.className = 'nbx-fane-skille';
            n.replaceWith(skille);
            skille.append(n);
          }
        }
      },
    },

    {
      // Toppmenyen (Torrents, Logg, Chat …, valgt under «Custom topmeny» i innstillingene):
      // hver lenke får et lite ikon (for sidene i MENYIKON), siden du er på er uthevet, og
      // antallet i «Chat (123 på)» står som et lite merke. Utseendet står i justeringer.css
      // (bare på PC; mobilvisningen har sin egen meny). Originalteksten blir liggende skjult,
      // så den står som før når Designupgrade skrus av.
      navn: 'Toppmenyen med ikoner',
      kjør() {
        const meny = document.getElementById('menu');
        if (!meny || meny.dataset.nbxMeny !== undefined) return;
        meny.dataset.nbxMeny = '';
        const her = location.pathname.replace(/^\/+/, '') || 'index.php';
        const handling = new URLSearchParams(location.search).get('action');
        for (const a of meny.querySelectorAll('li > a[href]')) {
          let url;
          try { url = new URL(a.getAttribute('href'), location.href); } catch { continue; }
          if (url.origin !== location.origin) continue;
          const fil = url.pathname.replace(/^\/+/, '') || 'index.php';
          const ikon = MENYIKON[fil.replace(/\.php$/, '')];
          if (ikon) {
            const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
            svg.setAttribute('class', 'nbx-meny-ikon');
            svg.setAttribute('viewBox', '0 0 24 24');
            svg.setAttribute('aria-hidden', 'true');
            svg.innerHTML = ikon;
            a.prepend(svg);
          }
          // Siden du er på: samme fil (support.php: også samme «action»)
          a.parentElement.classList.toggle('nbx-meny-her', fil === her && (fil !== 'support.php' || url.searchParams.get('action') === handling));
          // «Chat (123 på)»: antallet som et merke, originalen skjult
          for (const n of [...a.childNodes]) {
            if (n.nodeType !== Node.TEXT_NODE) continue;
            const m = n.nodeValue.match(/^(.*?)(\s*\((\d[\d\s]*)\s*på\))\s*$/);
            if (!m) continue;
            n.nodeValue = m[1];
            const orig = document.createElement('span');
            orig.className = 'nbx-meny-orig';
            orig.textContent = m[2];
            const merke = document.createElement('span');
            merke.className = 'nbx-meny-antall';
            merke.textContent = m[3].trim();
            n.after(orig, merke);
            a.title = `${m[3].trim()} pålogget`;
          }
        }
        // Nye torrenter: sidens skript lar «Torrents» blinke blått (bakgrunnen i style-attributtet
        // skifter) til du har sett på lista. Det lignet på markeringen av siden du er på, så her
        // vises det i stedet som et lite merke som pulserer (justeringer.css), med antallet nye
        // torrenter. Klassen følger sidens eget blink: den kommer når blinket starter og går når det
        // stoppes. Antallet hentes fra det samme lille svaret siden selv bruker (ajax.php?a=new),
        // bare mens det er nye torrenter, og på nytt hvert 5. minutt mens fanen er synlig. Det huskes
        // i 2 minutter i fanen, så det ikke hentes for hver side du åpner.
        const torrents = meny.querySelector('li.browseLink > a');
        if (torrents) {
          const li = torrents.parentElement;
          const HUSKET = 'nbxNyeTorrenter';
          let tellTid = 0;
          const antallNye = async () => {
            try {
              const h = JSON.parse(sessionStorage.getItem(HUSKET) || 'null');
              if (h && Date.now() - h.t < 2 * 60 * 1000) return h.n;
            } catch { /* hentes på nytt */ }
            const r = await fetch('/ajax.php?a=new', { credentials: 'include', cache: 'no-store' });
            const n = r.ok ? parseInt((await r.text()).trim(), 10) : NaN;
            if (n > 0) {
              try { sessionStorage.setItem(HUSKET, JSON.stringify({ n, t: Date.now() })); } catch { /* hentes neste gang */ }
            }
            return n;
          };
          const tell = async () => {
            clearTimeout(tellTid);
            if (!li.classList.contains('nbx-meny-nytt')) return;
            if (document.visibilityState === 'visible') {
              try {
                const n = await antallNye();
                if (li.classList.contains('nbx-meny-nytt') && n > 0) {
                  torrents.dataset.nbxNye = n > 99 ? '99+' : String(n);
                  torrents.title = `${n} ${n === 1 ? 'ny torrent' : 'nye torrenter'} siden sist du så på lista`;
                }
              } catch { /* prikken står som før */ }
            }
            tellTid = setTimeout(tell, 5 * 60 * 1000);
          };
          // På torrentlista er de nye sett, så tallet fra før gjelder ikke lenger
          if (side === 'browse') {
            try { sessionStorage.removeItem(HUSKET); } catch { /* ingenting husket */ }
          }
          const sjekk = () => {
            const nytt = /background-color/i.test(torrents.getAttribute('style') || '');
            if (li.classList.contains('nbx-meny-nytt') === nytt) return;
            li.classList.toggle('nbx-meny-nytt', nytt);
            if (nytt) torrents.dataset.nbxTittel = torrents.title || '';
            torrents.title = nytt ? 'Nye torrenter siden sist du så på lista' : (torrents.dataset.nbxTittel || '');
            if (nytt) {
              tell();
            } else {
              clearTimeout(tellTid);
              delete torrents.dataset.nbxNye;
            }
          };
          new MutationObserver(sjekk).observe(torrents, { attributes: true, attributeFilter: ['style'] });
          sjekk();
        }
      },
    },

    // {
    //   navn: 'Eksempel: marker egne torrents',
    //   sider: ['browse'],
    //   kjør() {
    //     document.querySelectorAll('tr.owner').forEach((tr) => tr.classList.add('nbx-min'));
    //   },
    // },
  ];

  let endretSiden = false;
  function kjørAlle() {
    for (const j of [...JUSTERINGER, ...NBX.liste]) {
      if (j.sider && !j.sider.includes(side)) continue;
      endretSiden = true;
      try { j.kjør(); } catch (e) { console.warn('[Designupgrade]', j.navn, e); }
    }
  }

  // JS-justeringer kan ikke skrus av mens siden er åpen, så siden lastes på nytt
  // når du bruker bryteren (bakgrunnsfaner gjør det først når du går til dem).
  function lastPåNytt() {
    if (document.visibilityState === 'visible') location.reload();
    else document.addEventListener('visibilitychange', lastPåNytt, { once: true });
  }

  api.storage.local.get({ enabled: true, morktTema: false, morkModus: '' }).then((v) => {
    const { enabled } = v;
    setOn(enabled);
    Object.assign(temaVerdi, { morktTema: v.morktTema, morkModus: v.morkModus });
    setTema(temaModus(temaVerdi));
    if (!enabled) return;
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', kjørAlle, { once: true });
    else kjørAlle();
  }).catch(() => {});

  api.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (changes.morktTema || changes.morkModus) { // bare CSS, ingen omlasting
      // Synkront, så liste.js (som lytter etterpå) måler bakgrunnen med riktig tema
      if (changes.morktTema) temaVerdi.morktTema = !!changes.morktTema.newValue;
      if (changes.morkModus) temaVerdi.morkModus = changes.morkModus.newValue || '';
      setTema(temaModus(temaVerdi));
    }
    if (!changes.enabled) return;
    setOn(changes.enabled.newValue);
    oppdaterStiler();
    if (changes.enabled.newValue === false ? endretSiden : true) lastPåNytt();
  });
})();
