// Designupgrade — innboksen (inbox.php)
// ---------------------------------------------------------------
// Innboksen og utboksen viser alle meldingene på siden i full lengde under hverandre. Her blir
// de en liste som i en e-postklient: hvem meldingen er fra (eller til) og når den kom («i går
// kl. 14:03», hele tidspunktet når du holder over) på første linje, og starten av meldingen
// (opptil to linjer) under. Et klikk på meldingen (eller Enter og mellomrom) åpner og lukker
// den. «Åpne alle» over lista åpner alle, og det huskes til du trykker «Lukk alle». Nye
// meldinger står åpne fra start. «Svar» og «Slett» er knapper nederst i den åpne meldingen,
// med «Slett» for seg selv til høyre, så du ikke sletter ved et uhell. Meldingene og lenkene
// er sidens egne (flyttet, ikke kopiert), så de virker som før.

(() => {
  'use strict';
  const NBX = (globalThis.NBX = globalThis.NBX || { liste: [] });

  const TID = /(\d{4})-(\d\d)-(\d\d) (\d\d):(\d\d)(?::(\d\d))?/;
  const lag = (tag, klasse, ...barn) => {
    const e = document.createElement(tag);
    if (klasse) e.className = klasse;
    e.append(...barn.filter((b) => b !== null && b !== undefined && b !== ''));
    return e;
  };

  // Meldingen som linjer (linjeskift der det er <br> eller en blokk). Sitater hoppes over, så
  // første linje er det avsenderen selv skrev.
  const BLOKK = /^(P|DIV|BLOCKQUOTE|LI|UL|OL|TABLE|TR|H[1-6]|PRE|FIELDSET)$/;
  function linjer(el, utenSitat) {
    let ut = '';
    const gå = (n) => {
      for (const b of n.childNodes) {
        if (b.nodeType === Node.TEXT_NODE) ut += b.nodeValue;
        else if (b.nodeName === 'BR') ut += '\n';
        else if (b.nodeType === Node.ELEMENT_NODE) {
          if (utenSitat && b.matches('blockquote, fieldset, [class*="quote"]')) continue;
          const blokk = BLOKK.test(b.nodeName);
          if (blokk) ut += '\n';
          gå(b);
          if (blokk) ut += '\n';
        }
      }
    };
    gå(el);
    return ut.split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  }
  // Starten av meldingen: linjene med tekst, ikke skillelinjer («-------- Opprinnelig melding
  // --------»). CSS viser opptil to linjer.
  const HUSK = 'nbx-innboks-alle';
  const utdrag = (el) => {
    const ok = (l) => !/^[-=_*~.]{3,}/.test(l) && /[\p{L}\p{N}]/u.test(l);
    let deler = linjer(el, true).filter(ok);
    if (!deler.length) deler = linjer(el, false).filter(ok); // bare sitat: ta det med
    let ut = '';
    for (const l of deler) {
      if (ut.length > 300) break;
      ut += (ut ? ' ' : '') + l;
    }
    return ut;
  };

  function åpne(boks, på) {
    boks.classList.toggle('nbx-pm-apen', på);
    boks.querySelector(':scope > .nbx-pm-rad')?.setAttribute('aria-expanded', String(på));
  }

  function lagMelding(boks, tittel, kropp) {
    const t = tittel.textContent.replace(/\s+/g, ' ').trim();
    const til = /^Til\b/i.test(t);
    const ny = /\bNY\b/.test(t) || !!tittel.querySelector('img[src*="new" i], .new, [class*="unread"]');
    const person = tittel.querySelector('a[href*="userdetails"]');
    const navn = person ? person.cloneNode(true) : ((t.match(/^(?:Fra|Til)\s+(.+?)\s+den\s/i) || [])[1] || '');
    const m = t.match(TID);
    const tid = lag('span', 'nbx-pm-tid', m && NBX.tidTekst ? NBX.tidTekst(new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0))) : (m?.[0] || ''));
    tid.title = (t.match(/\bden\s+(.+)$/i) || [])[1] || '';
    const rad = lag('div', 'nbx-pm-rad',
      lag('span', 'nbx-pm-prikk'),
      lag('span', 'nbx-pm-hvem', til ? lag('span', 'nbx-pm-til', 'Til ') : null, navn),
      lag('span', 'nbx-pm-utdrag', utdrag(kropp)),
      tid);
    rad.tabIndex = 0;
    rad.setAttribute('role', 'button');
    rad.setAttribute('aria-expanded', 'false');

    // Alt etter meldingen (linjeskiftet, «Svar», «|», «Slett») samles nederst som knapper
    const knapper = lag('div', 'nbx-pm-knapper');
    for (let n = kropp.nextSibling; n;) {
      const neste = n.nextSibling;
      if (n.nodeType === Node.TEXT_NODE) {
        if (n.nodeValue.trim()) knapper.append(lag('span', 'nbx-pm-skille', n));
      } else if (n.nodeType === Node.ELEMENT_NODE) {
        if (n.matches('a[href]')) n.classList.add('nbx-pm-knapp', /deletemessage/i.test(n.getAttribute('href')) ? 'nbx-pm-slett' : 'nbx-pm-svar');
        knapper.append(n);
      }
      n = neste;
    }
    tittel.after(rad, lag('div', 'nbx-pm-innhold', kropp, knapper));
    boks.classList.add('nbx-pm');
    boks.classList.toggle('nbx-pm-ny', ny);
    if (ny) åpne(boks, true);
  }

  function innboks() {
    const bokser = [...document.querySelectorAll('#content > div.pmwrap')];
    if (!bokser.length || document.querySelector('.nbx-pm-liste')) return;
    const liste = lag('div', 'nbx-pm-liste');
    const alle = lag('button', 'nbx-pm-alle');
    alle.type = 'button';
    bokser[0].before(lag('div', 'nbx-pm-verktoy', lag('span', 'nbx-pm-antall', `${bokser.length} ${bokser.length === 1 ? 'melding' : 'meldinger'}`), alle), liste);
    for (const boks of bokser) {
      const tittel = boks.querySelector(':scope > p.pmtitle');
      const kropp = boks.querySelector(':scope > div.pm');
      if (tittel && kropp) {
        try { lagMelding(boks, tittel, kropp); } catch (e) { console.warn('[Designupgrade] innboks', e); }
      }
      liste.append(boks);
    }
    const meldinger = () => [...liste.querySelectorAll(':scope > .nbx-pm')];
    const oppdater = () => {
      const m = meldinger();
      alle.textContent = m.length && m.every((b) => b.classList.contains('nbx-pm-apen')) ? 'Lukk alle' : 'Åpne alle';
    };
    alle.addEventListener('click', () => {
      const lukk = alle.textContent === 'Lukk alle';
      meldinger().forEach((b) => åpne(b, !lukk));
      try {
        if (lukk) localStorage.removeItem(HUSK);
        else localStorage.setItem(HUSK, '1');
      } catch {}
      oppdater();
    });
    let alleÅpne = false;
    try { alleÅpne = localStorage.getItem(HUSK) === '1'; } catch {}
    if (alleÅpne) meldinger().forEach((b) => åpne(b, true));
    liste.addEventListener('click', (e) => {
      const rad = e.target.closest('.nbx-pm-rad');
      if (!rad || e.target.closest('a')) return;
      if (getSelection()?.toString()) return; // markerer tekst, åpner/lukker ikke
      åpne(rad.parentElement, !rad.parentElement.classList.contains('nbx-pm-apen'));
      oppdater();
    });
    liste.addEventListener('keydown', (e) => {
      if ((e.key !== 'Enter' && e.key !== ' ') || !e.target.classList?.contains('nbx-pm-rad')) return;
      e.preventDefault();
      åpne(e.target.parentElement, !e.target.parentElement.classList.contains('nbx-pm-apen'));
      oppdater();
    });
    oppdater();
  }

  NBX.liste.push({ navn: 'Innboksen som liste', sider: ['inbox'], kjør: innboks });
})();
