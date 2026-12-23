// Designupgrade — forumet
// ---------------------------------------------------------------
// Emnelistene (hvert forum og «Siste innlegg» på forsiden), forumoversikten, svarboksene
// og sidevelgeren i en mer moderne stil (forum.css). Lister og oversikt bare på PC: på
// mobil gjør mobil.js forumtabellene om til kort. Originalinnholdet (lenker, navn med
// farge, bokmerke) flyttes, ikke kopieres, så sidens egne skript virker som før.
// Valget «Forumet: Nytt / Vanlig» i popupen: med «Vanlig» ser forumet ut som på siden selv
// (på PC; mobilvisningen er den samme uansett).

(() => {
  'use strict';
  const NBX = (globalThis.NBX = globalThis.NBX || { liste: [] });
  const root = document.documentElement;
  const påMobil = () => root.classList.contains('nbx-mobil');

  // ---------- Nytt eller vanlig forum ----------
  // «Vanlig» gjelder forumsidene på PC: emnelistene, forumoversikten, sidevelgerne, innleggene
  // (lite bilde og brukerinfo på én linje, justeringer.css) og svarboksene står som på siden.
  // Klassen nbx-forum-vanlig skrur av CSS-en, og skriptene her lar være å bygge om. Et hint i
  // sidens localStorage gjør at klassen er på plass før siden tegnes (og før sidens eget skript
  // måler innleggene). Bytter du i popupen, lastes forumsidene på nytt.
  const api = NBX.api;
  const HINT = 'nbx-forum';
  // Telefon: samme test som mobil.js (der er mobilvisningen den samme uansett valg)
  const telefon = Math.min(screen.width, screen.height) <= 600 && matchMedia('(pointer: coarse)').matches;
  const gjelder = NBX.side === 'forums' && !telefon;
  let vanlig = false;
  const settVanlig = (v) => {
    vanlig = !!v;
    root.classList.toggle('nbx-forum-vanlig', vanlig && gjelder);
    try {
      if (vanlig) localStorage.setItem(HINT, 'vanlig');
      else localStorage.removeItem(HINT);
    } catch {}
  };
  try { settVanlig(localStorage.getItem(HINT) === 'vanlig'); } catch {}
  const valg = (api?.storage?.local.get({ forumStil: 'nytt' }) ?? Promise.resolve({}))
    .then((v) => { settVanlig(v.forumStil === 'vanlig'); return vanlig && gjelder; })
    .catch(() => vanlig && gjelder);
  const lastPåNytt = () => {
    if (document.visibilityState === 'visible') location.reload();
    else document.addEventListener('visibilitychange', lastPåNytt, { once: true });
  };
  api?.storage?.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !changes.forumStil) return;
    const før = vanlig;
    settVanlig(changes.forumStil.newValue === 'vanlig');
    if (gjelder && vanlig !== før && root.classList.contains('nbx-on')) lastPåNytt();
  });

  // ---------- Tid og tall ----------
  // «2026-12-17 19:40:12» (norsk tid, slik siden skriver den) som «for 9 min siden»,
  // «i går 21:14», «for 3 dager siden» eller «3. aug.» (med år når det ikke er i år)
  const MND = ['jan.', 'feb.', 'mars', 'apr.', 'mai', 'juni', 'juli', 'aug.', 'sep.', 'okt.', 'nov.', 'des.'];
  const TID = /(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})(?::(\d{2}))?/;
  function relativTid(tekst) {
    const m = String(tekst).match(TID);
    if (!m) return '';
    const d = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0));
    const min = (Date.now() - d) / 60000;
    if (min < 1) return 'nå nettopp';
    if (min < 60) return `for ${Math.round(min)} min siden`;
    const idag = new Date();
    idag.setHours(0, 0, 0, 0);
    if (d >= idag) return `for ${Math.max(1, Math.round(min / 60))} t siden`;
    const igår = new Date(idag);
    igår.setDate(igår.getDate() - 1);
    if (d >= igår) return `i går ${m[4]}:${m[5]}`;
    const dager = Math.round((idag - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5);
    if (dager < 7) return `for ${dager} dager siden`;
    return `${d.getDate()}. ${MND[d.getMonth()]}${d.getFullYear() !== idag.getFullYear() ? ` ${d.getFullYear()}` : ''}`;
  }
  // «1,183» som «1 183»
  const tall = (s) => String(s || '').trim().replace(/,(?=\d{3}\b)/g, '\u00a0');

  const LÅS = '<svg viewBox="0 0 16 16" width="11" height="11" aria-hidden="true"><path fill="currentColor" d="M4 7V5a4 4 0 1 1 8 0v2h1v8H3V7h1zm2 0h4V5a2 2 0 1 0-4 0v2z"/></svg>';
  const lag = (tag, klasse, ...innhold) => {
    const e = document.createElement(tag);
    if (klasse) e.className = klasse;
    e.append(...innhold.filter((x) => x !== null && x !== undefined && x !== ''));
    return e;
  };

  // Ikonet sier om emnet har nye innlegg (…new.png), er låst (locked…) eller har innlegg fra deg (…posted…)
  function status(img) {
    const fil = String(img?.getAttribute('src') || '').split('/').pop();
    const alt = String(img?.getAttribute('alt') || '');
    return { ulest: fil.includes('new') || alt === 'ulest', låst: fil.startsWith('locked'), mine: fil.includes('posted') };
  }
  function statusMerke(st) {
    const s = lag('span', 'nbx-fstatus' + (st.ulest ? ' nbx-fstatus-ulest' : st.mine ? ' nbx-fstatus-mine' : ''));
    s.title = [st.ulest ? 'Nye innlegg' : 'Ingen nye innlegg', st.mine && 'du har skrevet her', st.låst && 'låst'].filter(Boolean).join(' · ');
    return s;
  }
  const låsMerke = () => {
    const s = lag('span', 'nbx-flaas');
    s.title = 'Låst';
    s.innerHTML = LÅS;
    return s;
  };

  // Kolonnene i en tabell, etter overskriftene («Emne» dekker to kolonner: tittel og bokmerke)
  function kolonner(rad) {
    const k = {};
    let i = 0;
    for (const th of rad.cells) {
      k[th.textContent.replace(/\s+/g, ' ').trim().toLowerCase()] = i;
      i += th.colSpan || 1;
    }
    return k;
  }

  // ---------- Emnelister ----------
  // Uleste emner får en prikk og fet tittel (i stedet for konvolutt- og hengelåsikonene), låste
  // en liten lås. Forfatter, svar og visninger (og forumet, på forsiden) står på en linje under
  // tittelen, sidetallene blir små knapper, og siste innlegg står som «for 9 min siden» med
  // nøyaktig tid når du holder over.
  function emneliste(t) {
    const hode = [...t.rows].find((r) => r.querySelector('th'));
    if (!hode) return;
    const k = kolonner(hode);
    if (!('emne' in k) || !('siste innlegg' in k) || !('svar' in k)) return;
    t.classList.add('nbx-emneliste');
    for (const th of hode.cells) {
      const navn = th.textContent.trim().toLowerCase();
      if (navn === 'emne') th.colSpan = 1;
      else if (navn !== 'siste innlegg') th.classList.add('nbx-fskjul');
    }
    for (const r of t.rows) {
      if (r === hode || r.querySelector('th') || r.dataset.nbxEmne !== undefined) continue;
      const c = r.cells;
      const emne = c[k.emne];
      const siste = c[k['siste innlegg']];
      if (!emne || !siste) continue;
      r.dataset.nbxEmne = '';
      const ikon = emne.querySelector('img[src*="gfx/forums/"]:not([src*="multipage"])');
      const st = status(ikon);
      const ikonlenke = ikon?.closest('a');
      const nyesteViaIkon = ikonlenke?.getAttribute('href') || '';
      if (ikonlenke && emne.contains(ikonlenke)) ikonlenke.remove();
      else ikon?.remove();
      emne.querySelectorAll('img[src*="multipage"]').forEach((i) => i.remove());
      const tittel = [...emne.querySelectorAll('a[href*="viewtopic"]')].find((a) => !/[?&]page=/.test(a.getAttribute('href') || ''));
      tittel?.classList.add('nbx-emnetittel');
      for (const a of emne.querySelectorAll('a[href*="viewtopic"][href*="page="]')) a.classList.add('nbx-emneside');
      for (const n of [...emne.childNodes]) {
        if (n.nodeType !== Node.TEXT_NODE) continue;
        if (/Klistret:/.test(n.nodeValue)) {
          const [før, etter] = n.nodeValue.split(/Klistret:\s*/);
          n.replaceWith(før || '', lag('span', 'nbx-fklistret', 'Klistret'), ' ', (etter || '').replace(/[()]/g, ' '));
          continue;
        }
        n.nodeValue = n.nodeValue.replace(/[()]/g, ' ');
      }
      emne.prepend(statusMerke(st));
      if (st.låst && tittel) tittel.after(låsMerke());
      // Linja under tittelen
      const meta = lag('div', 'nbx-emnemeta');
      const del = [];
      const forf = c[k.forfatter];
      const forfLenke = forf?.querySelector('a');
      if (forfLenke) del.push(['av ', forfLenke]);
      else if (forf?.textContent.trim()) del.push([`av ${forf.textContent.trim()}`]);
      if (c[k.svar]) del.push([`${tall(c[k.svar].textContent)} svar`]);
      if (c[k.vist]) del.push([`${tall(c[k.vist].textContent)} visninger`]);
      const forumLenke = 'forum' in k ? c[k.forum]?.querySelector('a') : null;
      if (forumLenke) del.push(['i ', forumLenke]);
      del.forEach((d, i) => meta.append(...(i ? [lag('span', 'nbx-fskille', '·')] : []), ...d));
      const bokmerke = r.querySelector('a[href*="addbookmark"]');
      if (bokmerke) {
        bokmerke.classList.add('nbx-fbokmerke');
        meta.append(bokmerke);
      }
      emne.append(meta);
      for (const [navn, i] of Object.entries(k)) if (navn !== 'emne' && navn !== 'siste innlegg' && c[i]) c[i].classList.add('nbx-fskjul');
      // Bokmerkekolonnen (uten overskrift) rett etter tittelen
      if (c[k.emne + 1] && c[k.emne + 1] !== siste) c[k.emne + 1].classList.add('nbx-fskjul');
      sisteInnlegg(siste, nyesteViaIkon);
      r.classList.add('nbx-emnerad');
      r.classList.toggle('nbx-ulest', st.ulest);
    }
  }

  // «2026-12-17 19:40:12 av navn [ikon]» → «for 9 min siden» (lenke til innlegget) og «av navn» under
  function sisteInnlegg(celle, reserve) {
    const tekst = celle.textContent;
    const tid = (tekst.match(TID) || [''])[0];
    if (!tid) return;
    const bruker = celle.querySelector('a[href*="userdetails"]');
    const nyeste = celle.querySelector('a[href*="page=p"]')?.getAttribute('href') || reserve;
    const tidLenke = lag(nyeste ? 'a' : 'span', 'nbx-sistetid', relativTid(tid) || tid);
    if (nyeste) tidLenke.href = nyeste;
    tidLenke.title = tid;
    celle.replaceChildren(tidLenke);
    if (bruker) celle.append(lag('div', 'nbx-emnemeta', 'av ', bruker));
    celle.classList.add('nbx-siste');
  }

  // ---------- Forumoversikten ----------
  // Hvert forum med navn og beskrivelse, antall emner og innlegg under, og siste innlegg
  // («i Emnet», «av navn · for 2 t siden») til høyre. Kategoriene blir små overskrifter.
  function forumoversikt(t) {
    const harKolonner = [...t.rows].some((r) => {
      const tekst = [...r.querySelectorAll('th')].map((th) => th.textContent.trim().toLowerCase());
      return tekst.includes('emner') && tekst.includes('innlegg');
    });
    if (!harKolonner) return;
    t.classList.add('nbx-forumliste');
    for (const r of t.rows) {
      if (r.dataset.nbxForum !== undefined) continue;
      r.dataset.nbxForum = '';
      if (r.querySelector('th')) {
        r.classList.add('nbx-fseksjon');
        const [første, ...resten] = r.cells;
        resten.forEach((th) => th.classList.add('nbx-fskjul'));
        if (første) første.colSpan = 2;
        continue;
      }
      const [navnCelle, emner, innlegg, siste] = r.cells;
      if (!navnCelle || !siste) continue;
      navnCelle.removeAttribute('style');
      const ikon = navnCelle.querySelector('img[src*="gfx/forums/"]');
      const st = status(ikon);
      ikon?.remove();
      navnCelle.querySelector('a[href*="viewforum"]')?.classList.add('nbx-forumnavn');
      navnCelle.querySelector('br')?.remove();
      navnCelle.querySelector('span')?.classList.add('nbx-forumbeskr');
      navnCelle.prepend(statusMerke(st));
      navnCelle.append(lag('div', 'nbx-emnemeta', `${tall(emner?.textContent)} emner`, lag('span', 'nbx-fskille', '·'), `${tall(innlegg?.textContent)} innlegg`));
      emner?.classList.add('nbx-fskjul');
      innlegg?.classList.add('nbx-fskjul');
      // «2026-12-08 04:03:36 av navn<br> i Emnet»
      const tid = (siste.textContent.match(TID) || [''])[0];
      const bruker = siste.querySelector('a[href*="userdetails"]');
      const emneLenke = siste.querySelector('a[href*="viewtopic"]');
      if (tid && emneLenke) {
        emneLenke.classList.add('nbx-forumsiste');
        emneLenke.title = emneLenke.textContent.trim();
        const tidEl = lag('span', 'nbx-sistetid-liten', relativTid(tid) || tid);
        tidEl.title = tid;
        const meta = lag('div', 'nbx-emnemeta', ...(bruker ? ['av ', bruker, lag('span', 'nbx-fskille', '·')] : []), tidEl);
        siste.replaceChildren(emneLenke, meta);
      }
      siste.classList.add('nbx-siste');
      r.classList.add('nbx-forumrad');
      r.classList.toggle('nbx-ulest', st.ulest);
    }
  }

  // ---------- Sidevelgeren ----------
  // Sidetallene står som knapper (forum.css). «...» mellom dem var en tekstbit som ble borte
  // sammen med skilletegnene: den får sitt eget element.
  function sidevelgere() {
    for (const p of document.querySelectorAll('div.pager:not([data-nbx-pager])')) {
      p.dataset.nbxPager = '';
      for (const n of [...p.childNodes]) {
        if (n.nodeType === Node.TEXT_NODE && /\.\.\./.test(n.nodeValue)) n.replaceWith(lag('span', 'nbx-pager-gap', '…'));
      }
    }
  }

  // ---------- Svarboksene ----------
  // Tekstfeltet vokser med teksten (opp til 70 % av skjermhøyden), også når BBCode-knappene,
  // smilefjesene eller «Siter» setter inn tekst.
  function vokser(ta) {
    if (ta.dataset.nbxVokser !== undefined) return;
    ta.dataset.nbxVokser = '';
    const tilpass = () => {
      if (!ta.offsetParent) return; // skjult (hurtigsvaret før det åpnes)
      const maks = Math.max(240, Math.round(innerHeight * 0.7));
      ta.style.height = 'auto';
      const h = ta.scrollHeight + 2;
      ta.style.height = `${Math.min(h, maks)}px`;
      ta.style.overflowY = h > maks ? 'auto' : 'hidden';
    };
    const snart = () => requestAnimationFrame(tilpass);
    ta.addEventListener('input', tilpass);
    ta.addEventListener('focus', snart);
    const boks = ta.closest('div.textbbcode, .quickreply, form');
    boks?.addEventListener('click', (e) => { if (e.target !== ta) setTimeout(tilpass, 0); });
    tilpass();
  }
  function svarbokser() {
    document.querySelectorAll('div.textbbcode textarea, .quickreply textarea, textarea#qrbody').forEach(vokser);
    // Hurtigsvaret åpnes med et klikk på «Hurtigkommentar»
    document.querySelectorAll('h1.quickreply:not([data-nbx-vokser])').forEach((h) => {
      h.dataset.nbxVokser = '';
      h.addEventListener('click', () => setTimeout(() => document.querySelectorAll('.quickreply textarea').forEach((ta) => ta.dispatchEvent(new Event('focus'))), 50));
    });
  }

  // Forsiden (forside.js) bruker samme emneliste for «Siste foruminnlegg»
  NBX.forumListe = emneliste;

  NBX.liste.push(
    {
      navn: 'Forumet: emnelister og forumoversikt',
      sider: ['forums'],
      kjør() {
        if (påMobil()) return;
        valg.then((v) => {
          if (v) return;
          for (const t of document.querySelectorAll('#content table.forumTable')) {
            emneliste(t);
            forumoversikt(t);
          }
        });
      },
    },
    {
      navn: 'Forumet: sidevelgeren',
      sider: ['forums'],
      kjør() { valg.then((v) => { if (!v) sidevelgere(); }); },
    },
    {
      // Bokmerkene er en emneliste som de andre, med avkrysningsboksene for «Slett» til høyre
      navn: 'Forumbokmerkene som resten av forumet',
      sider: ['forumbookmarks'],
      kjør() {
        if (påMobil()) return;
        valg.then(() => {
          if (vanlig) return;
          for (const t of document.querySelectorAll('#content table.forumTable')) {
            const hode = [...t.rows].find((r) => r.querySelector('th'));
            if (!hode) continue;
            const slett = kolonner(hode).slett;
            emneliste(t);
            if (slett === undefined || !t.classList.contains('nbx-emneliste')) continue;
            for (const r of t.rows) {
              const c = r.cells[slett];
              if (!c) continue;
              c.classList.remove('nbx-fskjul');
              c.classList.add('nbx-fvalg');
            }
          }
        });
      },
    },
    {
      navn: 'Svarboksene vokser med teksten',
      kjør() { valg.then((v) => { if (!v) svarbokser(); }); },
    },
  );
})();
