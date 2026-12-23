// Designupgrade — staff.php, support.php og tools.php
// ---------------------------------------------------------------
// Ryddigere oppsett på disse sidene: grupper og søkefelt i lange lister, kortere tid og
// tydeligere status. Personkortene på staff.php lages av staben.js, som kjører før denne fila.

(() => {
  'use strict';
  const NBX = (globalThis.NBX = globalThis.NBX || { liste: [] });

  const lag = (tag, klasse, ...barn) => {
    const e = document.createElement(tag);
    if (klasse) e.className = klasse;
    e.append(...barn);
    return e;
  };
  const små = (s) => String(s || '').toLocaleLowerCase('nb');

  // «2026-12-17 15:08:55» → «i går kl. 15:08» (NBX.tidTekst fra kommentarer.js)
  const TID_RE = /^(\d{4})-(\d\d)-(\d\d)\s+(\d\d):(\d\d)(?::(\d\d))?$/;
  function kortTid(tekst) {
    const m = String(tekst).trim().match(TID_RE);
    if (!m || !NBX.tidTekst) return null;
    return NBX.tidTekst(new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)));
  }

  function søkefelt(plassholder, påEndring) {
    const inp = lag('input', 'nbx-sv-sok');
    inp.type = 'search';
    inp.placeholder = plassholder;
    inp.autocomplete = 'off';
    inp.spellcheck = false;
    inp.addEventListener('input', () => påEndring(små(inp.value.trim())));
    return inp;
  }

  const antall = (n) => lag('span', 'nbx-sv-antall', String(n));

  // ---------- staff.php: verktøyene ----------
  const GRUPPER = [
    ['Innboks', /support\.php\?action=(my)?inbox/],
    ['Brukere', /tools\.php#[naus]$/],
    ['Søknader og meldinger', /uploadapp|invitereq|staffmess/],
    ['Opplastere', /tools\.php#[to]$/],
    ['IP og sikkerhet', /tools\.php#[ilbp]$|ipsearch|detailsanalyzer/],
    ['Statistikk', /sitestats|statistics/],
    ['Redigering', /tools\.php#[frqm]$/],
  ];

  function verktøy() {
    const tabell = [...document.querySelectorAll('#content > div.contentbox > table')]
      .find((t) => t.querySelector('a[href*="support.php?action=inbox"]'));
    if (!tabell) return;
    const grupper = new Map();
    for (const tr of tabell.rows) {
      const a = tr.querySelector('a[href]');
      if (!a) continue;
      const beskrivelse = tr.cells[tr.cells.length - 1]?.textContent.replace(/\s+/g, ' ').trim() || '';
      const gruppe = (GRUPPER.find(([, re]) => re.test(a.getAttribute('href'))) || ['Annet'])[0];
      if (!grupper.has(gruppe)) grupper.set(gruppe, []);
      // Bare navnet vises; beskrivelsen står når du holder over (og søket finner den)
      a.classList.add('nbx-sv-verktoy');
      a.textContent = a.textContent.trim();
      if (beskrivelse) a.title = beskrivelse;
      grupper.get(gruppe).push(a);
    }
    const rutenett = lag('div', 'nbx-sv-rutenett');
    for (const navn of [...GRUPPER.map(([n]) => n), 'Annet']) {
      const lenker = grupper.get(navn);
      if (lenker?.length) rutenett.append(lag('section', 'nbx-sv-gruppe', lag('h4', '', navn), lag('div', 'nbx-sv-lenker', ...lenker)));
    }
    const sok = søkefelt('Søk i verktøyene …', (q) => {
      for (const g of rutenett.children) {
        let synlige = 0;
        for (const a of g.querySelectorAll('a.nbx-sv-verktoy')) {
          a.hidden = !!q && !små(`${a.textContent} ${a.title}`).includes(q);
          if (!a.hidden) synlige++;
        }
        g.hidden = !synlige;
      }
    });
    // Enter åpner det første verktøyet som passer
    sok.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      const første = rutenett.querySelector('a.nbx-sv-verktoy:not([hidden])');
      if (!første) return;
      e.preventDefault();
      første.click();
    });
    tabell.replaceWith(lag('div', 'nbx-sv', sok, rutenett));
  }

  // ---------- staff.php: personlistene ----------
  const MAKS = 40; // lengre lister viser de første og en «Vis alle»-knapp

  function personlister() {
    for (const boks of document.querySelectorAll('#content > div.contentbox')) {
      const lister = [...boks.querySelectorAll('ul.userlist.nbx-personer')];
      if (!lister.length || boks.classList.contains('nbx-sv-personboks')) continue;
      boks.classList.add('nbx-sv-personboks');
      const overskrift = (ul) => (ul.previousElementSibling?.matches('h3') ? ul.previousElementSibling : null);
      let totalt = 0;
      for (const ul of lister) {
        const n = ul.querySelectorAll(':scope > li.nbx-person').length;
        totalt += n;
        const h3 = overskrift(ul);
        if (!n) { // tom gruppe
          ul.hidden = true;
          if (h3) h3.hidden = true;
          continue;
        }
        if (h3) h3.append(' ', antall(n));
        if (n > MAKS) {
          ul.classList.add('nbx-sv-lang');
          const knapp = lag('button', 'nbx-sv-visalle', `Vis alle ${n}`);
          knapp.type = 'button';
          knapp.addEventListener('click', () => {
            ul.classList.remove('nbx-sv-lang');
            knapp.remove();
          });
          ul.after(knapp);
        }
      }
      // Én liste uten egen overskrift (f.eks. opplasterne): antallet i boksens tittel
      const tittel = boks.previousElementSibling?.matches('h1') ? boks.previousElementSibling : null;
      if (tittel && lister.length === 1 && !overskrift(lister[0])) tittel.append(' ', antall(totalt));
      if (totalt <= 20) continue;
      const sok = søkefelt('Finn en person …', (q) => {
        boks.classList.toggle('nbx-sv-filtrert', !!q);
        for (const ul of lister) {
          const personer = [...ul.querySelectorAll(':scope > li.nbx-person')];
          let treff = 0;
          for (const li of personer) {
            li.hidden = !!q && !små(li.querySelector('a[href*="userdetails"]')?.textContent).includes(q);
            if (!li.hidden) treff++;
          }
          ul.hidden = !personer.length || (!!q && !treff);
          const h3 = overskrift(ul);
          if (h3) h3.hidden = ul.hidden;
          const knapp = ul.nextElementSibling?.matches('.nbx-sv-visalle') ? ul.nextElementSibling : null;
          if (knapp) knapp.hidden = !!q;
        }
      });
      boks.prepend(sok);
    }
  }

  // ---------- staff.php: brukersøket ----------
  const BRUKERSOK = 'nbx-stab-brukersok';

  function brukersøk() {
    const skjema = document.querySelector('#content form[action*="usersearch.php"]');
    const holder = skjema?.closest('#content > div');
    if (!holder || holder.closest('details')) return;
    const det = lag('details', 'nbx-sv-brukersok', lag('summary', '', 'Avansert brukersøk'));
    try { det.open = localStorage.getItem(BRUKERSOK) === '1'; } catch { /* lagring utilgjengelig */ }
    det.addEventListener('toggle', () => {
      try { localStorage.setItem(BRUKERSOK, det.open ? '1' : '0'); } catch { /* lagring utilgjengelig */ }
    });
    holder.classList.add('nbx-sv-brukersok-innhold');
    holder.before(det);
    det.append(holder);
    brukersøkFelter(skjema);
  }

  // Skjemaet er en tabell med seks kolonner (etikett og felt tre ganger), som ble for bred.
  // Her blir hvert felt en liten blokk med etiketten over, i et rutenett som tilpasser seg
  // bredden. Feltene flyttes (ikke kopieres), så skjemaet sender det samme som før.
  function brukersøkFelter(skjema) {
    const tabell = skjema.querySelector('table.vtable');
    if (!tabell) return;
    const felter = lag('div', 'nbx-sv-felter');
    let knapp = null;
    for (const tr of tabell.rows) {
      const celler = [...tr.cells];
      for (let i = 0; i < celler.length; i++) {
        const c = celler[i];
        if (c.tagName === 'TD') {
          knapp ||= c.querySelector('input[type="submit"]');
          continue;
        }
        const td = celler[i + 1];
        if (td?.tagName !== 'TD' || !td.querySelector('input, select, textarea')) continue;
        felter.append(lag('div', 'nbx-sv-felt',
          lag('span', 'nbx-sv-etikett', c.textContent.replace(/:\s*$/, '').trim()),
          lag('span', 'nbx-sv-kontroller', ...td.childNodes)));
        i++;
      }
    }
    if (!felter.children.length) return;
    const bunn = lag('div', 'nbx-sv-sokbunn');
    if (knapp) {
      // Uten value viser nettleseren «Submit Query»
      if (!knapp.hasAttribute('value')) knapp.value = 'Søk';
      knapp.classList.add('nbx-sv-sokknapp');
      bunn.append(knapp);
    }
    tabell.replaceWith(felter, bunn);
  }

  // ---------- support.php: innboksen ----------
  function innboks() {
    const tabell = [...document.querySelectorAll('#content table.forumTable')]
      .find((t) => /Status/.test(t.rows[0]?.textContent || '') && /Forfatter/.test(t.rows[0]?.textContent || ''));
    if (!tabell || tabell.classList.contains('nbx-si')) return;
    tabell.classList.add('nbx-si');
    const hode = [...tabell.rows[0].cells].map((c) => c.textContent.trim());
    const [kEmne, kStatus, kForf, kSiste] = ['Emne', 'Status', 'Forfatter', 'Siste innlegg'].map((n) => hode.indexOf(n));
    for (const tr of [...tabell.rows].slice(1)) {
      const emne = tr.cells[kEmne];
      if (!emne) continue;
      // Ikonet: locked/unlocked, med «new» for nye innlegg
      const ikon = (emne.querySelector('img')?.getAttribute('src') || '').replace(/^.*\//, '');
      const låst = /^locked/i.test(ikon);
      tr.classList.add(låst ? 'nbx-si-last' : 'nbx-si-apen');
      if (/new/i.test(ikon)) tr.classList.add('nbx-si-ny');

      // Status: «Staben, Behandlet av X» → køen over et merke
      const st = tr.cells[kStatus];
      if (st) {
        const tekst = st.textContent.replace(/\s+/g, ' ').trim();
        const kø = (tekst.match(/^([^,]+),/) || [])[1] || '';
        const type = /Behandles av/i.test(tekst) ? 'behandles' : /Behandlet av/i.test(tekst) ? 'behandlet' : 'ubehandlet';
        const merke = st.querySelector('span[style*="color"]') || lag('span', '', tekst.replace(/^[^,]+,\s*/, '') || 'Ikke behandlet');
        merke.removeAttribute('style');
        merke.classList.add('nbx-si-merke', `nbx-si-${type}`);
        st.replaceChildren(...(kø ? [lag('span', 'nbx-si-ko', kø)] : []), merke);
      }

      // Siste innlegg: kortere tid, hele tidspunktet når du holder over
      const siste = tr.cells[kSiste];
      const tn = siste && [...siste.childNodes].find((n) => n.nodeType === Node.TEXT_NODE && TID_RE.test(n.nodeValue.trim()));
      const kort = tn && kortTid(tn.nodeValue);
      if (kort) {
        const s = lag('span', 'nbx-si-tid', kort);
        s.title = tn.nodeValue.trim();
        tn.replaceWith(s);
      }

      // Åpen tråd der siste innlegg er fra den som startet den: venter på svar fra oss
      const forfatter = tr.cells[kForf]?.querySelector('a[href*="userdetails"]')?.getAttribute('href');
      const sisteAv = siste?.querySelector('a[href*="userdetails"]')?.getAttribute('href');
      if (!låst && forfatter && forfatter === sisteAv) {
        tr.classList.add('nbx-si-venter');
        const lenke = [...emne.querySelectorAll('a[href*="viewtopic"]')].find((a) => !a.querySelector('img'));
        (lenke || emne.lastElementChild || emne).after(' ', lag('span', 'nbx-si-venter-merke', 'Venter på svar'));
      }
    }
  }

  // ---------- tools.php ----------
  const FANEGRUPPER = [
    ['Brukere', 'NUSLAZ'],
    ['Opplastere', 'TO'],
    ['IP og sikkerhet', 'BIP'],
    ['Redigering', 'FRQM'],
  ];

  // Fanene som knapper i grupper. Lenkene flyttes (ikke kopieres), så sidens klikk virker.
  function faner() {
    const meny = document.querySelector('#content .horizontalmenu');
    if (!meny || meny.classList.contains('nbx-tf-meny')) return;
    const lenker = [...meny.querySelectorAll('a[id^="show"]')];
    if (!lenker.length) return;
    meny.classList.add('nbx-tf-meny');
    const brukt = new Set();
    const grupper = [];
    const gruppe = (navn, del) => {
      del.forEach((a) => brukt.add(a));
      if (del.length) grupper.push(lag('div', 'nbx-tf-gruppe', lag('span', 'nbx-tf-navn', navn), ...del));
    };
    for (const [navn, bokstaver] of FANEGRUPPER) gruppe(navn, lenker.filter((a) => bokstaver.includes(a.id.slice(4).toUpperCase())));
    gruppe('Annet', lenker.filter((a) => !brukt.has(a)));
    meny.replaceChildren(...grupper);
  }

  // Tittelen står med feil tegnsett i sidens kode («Stabens verkt�ykasse»)
  function tittel() {
    if (document.title.includes('\uFFFD')) document.title = document.title.replace(/verkt\uFFFDykasse/i, 'verktøykasse');
  }

  // Tabellene: søkefelt over, kortere tid i cellene (sorteringen bruker data-value)
  function tabeller(rot) {
    for (const t of rot.querySelectorAll('table')) {
      if (t.classList.contains('nbx-tf-tabell') || t.closest('.nbx-si')) continue;
      const rader = [...t.querySelectorAll(':scope > tbody > tr')].filter((tr) => !tr.querySelector(':scope > th'));
      if (rader.length < 5) continue;
      t.classList.add('nbx-tf-tabell');
      for (const td of t.querySelectorAll(':scope > tbody > tr > td')) {
        if (td.children.length) continue;
        const tekst = td.textContent.trim();
        const kort = TID_RE.test(tekst) && kortTid(tekst);
        if (!kort) continue;
        td.dataset.value = tekst;
        td.title = tekst;
        td.textContent = kort;
        td.classList.add('nbx-tf-tid');
      }
      const teller = lag('span', 'nbx-tf-teller');
      const sok = søkefelt('Filtrer radene …', (q) => {
        let n = 0;
        for (const tr of rader) {
          tr.hidden = !!q && !små(tr.textContent).includes(q);
          if (!tr.hidden) n++;
        }
        teller.textContent = q ? `${n} av ${rader.length}` : '';
      });
      t.before(lag('div', 'nbx-tf-verktoy', sok, teller));
    }
  }

  function toolsSide() {
    tittel();
    faner();
    const innhold = document.getElementById('content');
    if (!innhold) return;
    tabeller(innhold);
    // Fanene lastes med AJAX når de åpnes (og lastes på nytt etter søk i dem). Tabellene
    // gjøres i stand med en gang, før sidens skript setter opp sorteringen etter inntoningen.
    new MutationObserver(() => tabeller(innhold)).observe(innhold, { childList: true, subtree: true });
  }

  NBX.liste.push(
    { navn: 'Stab: verktøyene gruppert', sider: ['staff'], kjør: verktøy },
    { navn: 'Stab: personlistene', sider: ['staff'], kjør: personlister },
    { navn: 'Stab: avansert brukersøk', sider: ['staff'], kjør: brukersøk },
    { navn: 'Stab: innboksen', sider: ['support'], kjør: innboks },
    { navn: 'Stab: verktøykassen (tools.php)', sider: ['tools'], kjør: toolsSide },
  );
})();
