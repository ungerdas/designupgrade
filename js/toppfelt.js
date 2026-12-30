// Designupgrade — toppfeltet
// ---------------------------------------------------------------
// Toppfeltet på PC med alt på én linje (toppfelt.css): logoen til venstre, og donér-knappen,
// tallene (ratio, opp, ned, aktive og poeng), ikonene og navnet til høyre. Tallene står på siden
// som løpende tekst; her pakkes hvert tall i sitt eget felt der det står, så sidens egne skript og
// de andre modulene finner dem som før. Pakkingen er usynlig uten klassen nbx-toppfelt.
// Gjelder sidens standardtema og mørk modus. Sidens andre temaer (Retro, BrokenStones …) har sitt
// eget toppfelt og er som før, og på telefon ordner mobil.js toppen.

(() => {
  'use strict';
  const root = document.documentElement;
  const telefon = Math.min(screen.width, screen.height) <= 600 && matchMedia('(pointer: coarse)').matches;
  if (telefon) return;

  const HJERTE = 'M12 20.5S3.5 15.4 3.5 9.3A4.6 4.6 0 0 1 12 6.8a4.6 4.6 0 0 1 8.5 2.5c0 6.1-8.5 11.2-8.5 11.2z';
  // Eget elementnavn: sidens stil for «#header_toolbar span» skal ikke gjelde det som er pakket
  const lag = (klasse, ...innhold) => {
    const e = document.createElement('nbx-topp');
    e.className = klasse;
    e.append(...innhold);
    return e;
  };

  // «Velkommen tilbake, navn [Logg ut]»: navnet (med stjernen for donering og andre merker ved siden
  // av) og lenken blir stående, resten skjules i toppfelt.css
  function pakkHilsen(info, br) {
    const hilsen = lag('nbx-topp-hilsen');
    br.before(hilsen);
    while (hilsen.previousSibling) hilsen.prepend(hilsen.previousSibling);
    for (const n of [...hilsen.childNodes]) {
      if (n.nodeType !== Node.TEXT_NODE || !n.nodeValue.trim()) continue;
      const fyll = lag('nbx-topp-fyll');
      n.replaceWith(fyll);
      fyll.append(n);
    }
    const ut = hilsen.querySelector(':scope > a[href*="logout"]');
    const navn = [...hilsen.childNodes].slice(1, ut ? [...hilsen.childNodes].indexOf(ut) : undefined)
      .filter((n) => !(n instanceof Element && n.classList.contains('nbx-topp-fyll')));
    if (!navn.length) return;
    const hvem = lag('nbx-topp-hvem');
    navn[0].before(hvem);
    hvem.append(...navn);
  }

  // «Ratio: 6.482 Opp: 24.12 TB …»: hver overskrift (span med klasse …_txt) og det som hører til
  function pakkTall(br) {
    const tall = lag('nbx-topp-tall');
    let verdi = null;
    while (br.nextSibling) {
      const n = br.nextSibling;
      if (n.nodeType === Node.ELEMENT_NODE && /_txt$/.test(n.classList[0] || '')) {
        n.classList.add('nbx-topp-navn');
        const t = n.lastChild;
        if (t?.nodeType === Node.TEXT_NODE && /:\s*$/.test(t.nodeValue)) {
          t.nodeValue = t.nodeValue.replace(/:\s*$/, '');
          n.append(lag('nbx-topp-fyll', ':'));
        }
        verdi = lag('nbx-topp-verdi');
        tall.append(lag('nbx-topp-felt', n, verdi));
      } else (verdi || tall).append(n);
    }
    br.after(tall);
  }

  // Bildet «Doner – støtt …» blir en liten knapp. «Du har donert: …» står når du holder over.
  function donérknapp(boks) {
    const a = boks?.querySelector(':scope > a[href*="donate"]');
    if (!a) return;
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', HJERTE);
    svg.append(p);
    const knapp = lag('nbx-topp-doner', svg, lag('nbx-topp-ord', 'Donér'));
    const donert = boks.querySelector(':scope > b')?.textContent.replace(/\s+/g, ' ').trim();
    knapp.title = donert ? `Støtt siden. ${donert}` : 'Støtt siden';
    a.append(knapp);
    boks.classList.add('nbx-topp-har');
  }

  // Mørk modus bruker alltid standardtemaet (justeringer.js). Ellers må det være temaet du har valgt.
  function standardtema() {
    for (const s of document.querySelectorAll('style')) {
      const m = (s.dataset.nbxOriginal || s.textContent).match(/themes\/([\w-]+)\/style\.css/i);
      if (m) return m[1].toLowerCase() === 'default';
    }
    return true;
  }

  let klart = false;
  function klargjør() {
    const verktøy = document.getElementById('header_toolbar');
    const info = verktøy?.querySelector('#userinfo');
    const br = info?.querySelector(':scope > br');
    klart = true;
    if (!br || !info.querySelector('.ratio_txt')) return; // et toppfelt vi ikke kjenner blir som det er
    const ikoner = verktøy.querySelector('#icons');
    const tilk = verktøy.querySelector('#connectable');
    pakkHilsen(info, br);
    pakkTall(br);
    donérknapp(verktøy.querySelector('#donate'));
    if (tilk && !tilk.textContent.trim() && !tilk.querySelector('img, a')) tilk.classList.add('nbx-tom');

    // Er det for trangt ved siden av logoen (smalt vindu, lange tall eller langt navn), blir det
    // først litt tettere, og så to linjer: tallene øverst, ikonene og navnet under
    const tilpass = () => {
      if (!root.classList.contains('nbx-toppfelt')) return;
      const deler = [...verktøy.querySelectorAll('#donate, #connectable, .nbx-topp-tall, #icons')];
      const forTrangt = () => {
        const kant = verktøy.getBoundingClientRect().left - 0.5;
        return deler.some((e) => e.getClientRects().length && e.getBoundingClientRect().left < kant);
      };
      delete verktøy.dataset.nbxTrang;
      for (let steg = 1; steg <= 2 && forTrangt(); steg++) verktøy.dataset.nbxTrang = String(steg);
    };
    const oppdater = () => {
      const på = root.classList.contains('nbx-tema-mork') || standardtema();
      if (root.classList.contains('nbx-toppfelt') === på) return;
      root.classList.toggle('nbx-toppfelt', på);
      tilpass();
    };
    oppdater();
    new MutationObserver(oppdater).observe(root, { attributes: true, attributeFilter: ['class'] }); // mørk modus av/på
    new ResizeObserver(tilpass).observe(verktøy);
    if (ikoner) new MutationObserver(tilpass).observe(ikoner, { childList: true });
  }

  // Toppfeltet pakkes med en gang det er lest inn (menyen kommer rett etter), før siden tegnes,
  // så det gamle ikke blinker forbi
  const sjekk = () => {
    if (klart || !document.getElementById('menu')) return;
    vakt.disconnect();
    try { klargjør(); } catch (e) { console.warn('[Designupgrade] toppfeltet', e); }
  };
  const vakt = new MutationObserver(sjekk);
  vakt.observe(document, { childList: true, subtree: true });
  document.addEventListener('DOMContentLoaded', () => { sjekk(); vakt.disconnect(); }, { once: true });
  sjekk();
})();
