// Designupgrade — takk-knapp på torrentsiden
// ---------------------------------------------------------------
// «Si takk» står ved «Last ned» øverst på torrentsiden (plakat.js) og legger igjen en takk som en
// vanlig kommentar med hurtigkommentar-skjemaet, akkurat som om du skrev den og trykket «Send».
// Takken velges tilfeldig når du trykker (sidens smilefjes :takk:, «Takk!», «Settes pris på!» …),
// så takkene får litt variasjon. Takkene står blant kommentarene som alle andre.
// Har du takket for torrenten allerede (en kort takk-kommentar fra deg på siden), står det «Du har
// takket» i stedet. På dine egne torrenter vises ikke knappen. Uten toppen fra plakat.js står
// knappen ved lenken til .torrent-fila. Den står også ved «Send» i hurtigkommentaren.
// I torrentlistene står «Takk» ved «Last ned» på hvert kort (se nederst).
// PRØVE = true: knappene sender ingenting, de viser bare hva som ville blitt sendt.

(() => {
  'use strict';
  const NBX = (globalThis.NBX = globalThis.NBX || { liste: [] });
  const api = globalThis.browser ?? globalThis.chrome;
  const PRØVE = false;
  // :takk: er sidens smilefjes thankyou.gif («TUSEN TAKK»), så det står alene eller med noe annet
  // enn en takk. Nye takker må kjennes igjen av TAKK_RE under (ellers ser ikke «Du har takket» dem).
  const TAKKER = [':takk:', ':takk: Godt jobbet!', 'Takk!', 'Takk :)', 'Tusen takk!', 'Tusen takk <3',
    'Mange takk!', 'Stor takk!', 'Hjertelig takk!', 'Kjempetakk!', 'Takk skal du ha!', 'Takk for denne!',
    'Takk for opplastingen!', 'Takk, godt jobbet!', 'Settes pris på!', 'Supert, takk!', 'Flott, takk!',
    'Topp, takk!', 'Herlig, tusen takk!'];
  const tilfeldigTakk = () => TAKKER[Math.floor(Math.random() * TAKKER.length)];
  const MAKS = 40; // lengre kommentarer er mer enn en takk

  const lag = (tag, klasse, ...innhold) => {
    const e = document.createElement(tag);
    if (klasse) e.className = klasse;
    e.append(...innhold);
    return e;
  };
  const rens = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  const likt = (a, b) => !!a && !!b && a.toLowerCase() === b.toLowerCase();

  function hjerte() {
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('class', 'nbx-takk-hjerte');
    svg.setAttribute('aria-hidden', 'true');
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', 'M12 20.5s-7.3-4.4-9.3-8.9C1.3 8.3 3.2 4.6 6.8 4.6c2 0 3.5 1.1 4.3 2.5.8-1.4 2.3-2.5 4.3-2.5 3.6 0 5.5 3.7 4.1 7-2 4.5-7.5 8.9-7.5 8.9z');
    svg.append(p);
    return svg;
  }

  // Er kommentaren bare en takk? Uten sitat og kort, og enten med takk-smilefjeset (:takk:) eller
  // med en tekst som starter med (tusen/mange/stor/hjertelig/kjempe)takk, «Settes pris på» eller
  // «Supert, takk» (også flott, topp, herlig og nydelig). Smilefjes telles ikke med i lengden.
  const TAKK_RE = /^((tusen|mange|stor|hjertelig|kjempe)\s*)?(takk|takker|thanks|thank\s*you|thx|tnx)\b|^settes\s+((stor|veldig)\s+)?pris\s+på|^(supert|flott|topp|herlig|nydelig),?\s+((tusen|mange)\s+)?takk/i;
  function erTakk(boks) {
    if (!boks || boks.querySelector('blockquote, fieldset, table, .quote, .bbquote')) return false;
    const smilefjes = !!boks.querySelector('img[src*="smilies/thankyou."], img[alt=":takk:"]');
    const kopi = boks.cloneNode(true);
    kopi.querySelectorAll('img, script, style').forEach((e) => e.remove());
    const t = rens(kopi.textContent);
    if (t.length > MAKS) return false;
    return smilefjes || (t.length > 0 && TAKK_RE.test(t));
  }

  // Har du allerede en takk-kommentar på siden? Hver kommentar er div.flexi med hodet (h1.comment)
  // og teksten (div.comment i div.wrapcomment). rot: siden selv eller en hentet torrentside.
  function harTakket(meg, rot = document) {
    for (const f of rot.querySelectorAll('.contentbox.comments > div.flexi')) {
      const navn = rens(f.querySelector(':scope > h1.comment a[href*="userdetails.php"]')?.textContent);
      if (likt(navn, meg) && erTakk(f.querySelector('.wrapcomment > div.comment'))) return true;
    }
    return false;
  }

  function opplaster(rot = document) {
    for (const ul of rot.querySelectorAll('#details .ulTable ul')) {
      const li = ul.querySelectorAll(':scope > li');
      if (/^opplaster/i.test(rens(li[0]?.textContent))) return rens(li[1]?.querySelector('a[href*="userdetails"]')?.textContent || li[1]?.textContent);
    }
    return '';
  }

  function bygg() {
    if (document.querySelector('.nbx-takk-knapp, .nbx-takk-gjort')) return;
    const skjema = document.querySelector('form[action*="comment.php?action=add"]');
    const tekstfelt = skjema?.querySelector('textarea[name="text"]');
    if (!tekstfelt) return;
    const tid = skjema.querySelector('input[name="tid"]')?.value;
    const meg = rens(document.querySelector('#userinfo a[href*="userdetails.php"]')?.textContent);
    if (likt(opplaster(), meg)) return;

    // Ved «Last ned» i toppen (ellers ved lenken til .torrent-fila) og ved «Send» i hurtigkommentaren.
    // Meldingen står under knappen du trykket på.
    const steder = [];
    const dl = document.querySelector('.nbx-hero .nbx-hero-dl');
    const fil = dl ? null : document.querySelector('#details a[href*="download.php"]');
    const send = skjema.querySelector('input[type="submit"], button[type="submit"]');
    if (dl) steder.push({ inn: (e) => dl.before(e), melding: (m) => dl.closest('.nbx-hero-foot').after(m) });
    else if (fil) steder.push({ inn: (e) => fil.after(e), melding: (m) => fil.parentElement.after(m) });
    if (send) steder.push({ inn: (e) => send.after(e), melding: (m) => send.parentElement.append(m) });
    if (!steder.length) return;

    if (harTakket(meg)) {
      husk(tid); // så torrentlistene viser «Takket»
      for (const s of steder) s.inn(lag('span', 'nbx-takk-gjort', hjerte(), lag('span', '', 'Du har takket')));
      return;
    }
    const knapper = [];
    for (const sted of steder) {
      const melding = lag('span', 'nbx-takk-melding');
      melding.setAttribute('role', 'status');
      const knapp = lag('button', 'nbx-takk-knapp', hjerte(), lag('span', '', 'Si takk'));
      knapp.type = 'button';
      knapp.title = PRØVE ? 'Prøvemodus: sender ingenting' : 'Legger igjen en takk som kommentar';
      knapp.addEventListener('click', () => {
        const takk = tilfeldigTakk();
        if (PRØVE) {
          melding.textContent = `Prøvemodus: «${takk}» ville blitt sendt som kommentar. Ingenting er sendt.`;
          return;
        }
        if (tekstfelt.value.trim()) {
          melding.textContent = 'Du har skrevet noe i hurtigkommentaren. Send det eller tøm feltet først.';
          return;
        }
        for (const k of knapper) {
          k.disabled = true;
          k.lastChild.textContent = 'Sender …';
        }
        tekstfelt.value = takk;
        if (skjema.requestSubmit) skjema.requestSubmit();
        else skjema.submit();
      });
      knapper.push(knapp);
      sted.inn(knapp);
      sted.melding(melding);
    }
  }

  NBX.liste.push({ navn: 'Takk-knapp ved «Last ned» og «Send»', sider: ['details'], kjør: bygg });

  // ---------- Takk i torrentlistene ----------
  // «Takk» ved «Last ned» på kortene (liste.js), men ikke på dine egne torrenter. Et trykk henter
  // torrentsiden først (har du takket fra før, og er kommentarene åpne?) og sender så takken med
  // det samme skjemaet som hurtigkommentaren der (comment.php?action=add med tid og tekst), akkurat
  // som når du takker inne på torrentsiden. Torrentene du har takket for, huskes i «takket» (også
  // de du takker for på torrentsiden), så kortene viser «Takket» med en gang.
  const HUSK = 'takket';
  const MAKS_HUSK = 3000;
  let takket = null; // tid-ene du har takket for
  async function lesTakket() {
    if (takket) return takket;
    try {
      const v = await api.storage.local.get({ [HUSK]: [] });
      takket = new Set((Array.isArray(v[HUSK]) ? v[HUSK] : []).map(String));
    } catch {
      takket = new Set();
    }
    return takket;
  }
  async function husk(tid) {
    if (!/^\d+$/.test(String(tid || ''))) return;
    const sett = await lesTakket();
    if (sett.has(String(tid))) return;
    sett.add(String(tid));
    const liste = [...sett].slice(-MAKS_HUSK);
    if (liste.length < sett.size) takket = new Set(liste);
    api.storage.local.set({ [HUSK]: liste }).catch(() => {});
  }

  const TILSTAND = {
    klar: ['Takk', 'Si takk: legger igjen en takk som kommentar'],
    sender: ['Sender …', 'Sender takken …'],
    takket: ['Takket', 'Du har takket for denne'],
    feil: ['Prøv igjen', 'Fikk ikke sendt takken'],
  };
  function settTilstand(knapp, tilstand, tittel) {
    const [tekst, standard] = TILSTAND[tilstand];
    knapp.dataset.tilstand = tilstand;
    knapp.lastChild.textContent = tekst;
    knapp.disabled = tilstand === 'sender';
    knapp.setAttribute('aria-disabled', String(tilstand === 'takket'));
    knapp.title = tittel || standard;
  }

  async function hentSide(adresse) {
    const r = await fetch(adresse, { credentials: 'include' });
    if (!r.ok) throw new Error(`Fikk ikke åpnet torrentsiden (${r.status}).`);
    return new DOMParser().parseFromString(await r.text(), 'text/html');
  }
  // Meldingen på en feilside fra siden (f.eks. om du må vente litt før neste kommentar)
  function feilmelding(doc) {
    const t = rens(doc.querySelector('td.text, .error')?.textContent);
    return t.slice(0, 160);
  }
  // Kommentartallet på kortet øker med én
  function flereKommentarer(kort) {
    const b = kort?.querySelector('.nbx-tb-kom b');
    const n = parseInt(b?.textContent, 10);
    if (!b || !Number.isFinite(n)) return;
    b.textContent = String(n + 1);
    b.closest('.nbx-tb')?.classList.remove('nbx-null');
  }

  async function takkFraListe(knapp) {
    const tid = knapp.dataset.tid;
    if (knapp.dataset.tilstand === 'sender' || knapp.dataset.tilstand === 'takket') return;
    settTilstand(knapp, 'sender');
    try {
      const meg = rens(document.querySelector('#userinfo a[href*="userdetails.php"]')?.textContent);
      const side = await hentSide(`/details.php?id=${tid}`);
      const skjema = side.querySelector('form[action*="comment.php?action=add"]');
      if (!skjema?.querySelector('textarea[name="text"]')) throw new Error('Kommentarene er stengt for denne torrenten.');
      if (likt(opplaster(side), meg)) {
        knapp.remove();
        return;
      }
      if (harTakket(meg, side)) {
        await husk(tid);
        settTilstand(knapp, 'takket', 'Du har takket for denne fra før');
        return;
      }
      const takk = tilfeldigTakk();
      if (PRØVE) {
        settTilstand(knapp, 'klar', `Prøvemodus: «${takk}» ville blitt sendt som kommentar. Ingenting er sendt.`);
        return;
      }
      const data = new URLSearchParams();
      for (const inn of skjema.querySelectorAll('input[type="hidden"][name]')) data.set(inn.name, inn.value);
      if (!data.get('tid')) data.set('tid', tid);
      data.set('text', takk);
      const r = await fetch(skjema.getAttribute('action'), { method: 'POST', body: data, credentials: 'include' });
      if (!r.ok) throw new Error(`Siden svarte med en feil (${r.status}).`);
      // Når kommentaren er lagret, sender siden deg videre (som etter «Send»). Ellers er svaret en
      // side med en melding om hva som var galt.
      const videre = (r.redirected && !/login/i.test(r.url)) || /url=/i.test(r.headers.get('refresh') || '');
      if (!videre) {
        const svar = new DOMParser().parseFromString(await r.text(), 'text/html');
        if (!harTakket(meg, svar)) throw new Error(feilmelding(svar) || 'Siden tok ikke imot takken.');
      }
      await husk(tid);
      settTilstand(knapp, 'takket', `Takk sendt: «${takk}»`);
      flereKommentarer(knapp.closest('.nbx-kort'));
    } catch (e) {
      settTilstand(knapp, 'feil', `Fikk ikke sendt takken. ${e?.message || ''}`.trim());
    }
  }

  function listeknapp(tid) {
    const knapp = lag('button', 'nbx-takk-liste', hjerte(), lag('span', '', ''));
    knapp.type = 'button';
    knapp.dataset.tid = tid;
    settTilstand(knapp, takket?.has(tid) ? 'takket' : 'klar');
    knapp.addEventListener('click', (e) => {
      e.preventDefault();
      takkFraListe(knapp);
    });
    return knapp;
  }
  function leggTilListeknapper() {
    for (const kort of document.querySelectorAll('.nbx-kort[data-tid]:not(.nbx-onske, .nbx-owner)')) {
      const tid = kort.dataset.tid;
      const dl = kort.querySelector('.nbx-kort-knapper > a.nbx-lastned');
      if (!dl || !/^\d+$/.test(tid) || kort.querySelector('.nbx-takk-liste')) continue;
      dl.before(listeknapp(tid));
    }
  }

  NBX.liste.push({
    navn: 'Takk-knapp ved «Last ned» i torrentlistene',
    kjør() {
      // Ikke på torrentsiden (Alternativer) eller godkjenningslista
      if (NBX.side === 'details' || NBX.side === 'approve') return;
      lesTakket().then(() => {
        leggTilListeknapper();
        // Kort som kommer til senere (ny sortering, kortstørrelse …)
        let vent = 0;
        new MutationObserver(() => {
          clearTimeout(vent);
          vent = setTimeout(leggTilListeknapper, 60);
        }).observe(document.getElementById('content') || document.body, { childList: true, subtree: true });
      }).catch(() => {});
      // Takket i en annen fane
      api.storage.onChanged.addListener((ch, område) => {
        if (område !== 'local' || !ch[HUSK]) return;
        takket = new Set((Array.isArray(ch[HUSK].newValue) ? ch[HUSK].newValue : []).map(String));
        for (const k of document.querySelectorAll('.nbx-takk-liste')) {
          if (takket.has(k.dataset.tid) && k.dataset.tilstand !== 'takket') settTilstand(k, 'takket');
        }
      });
    },
  });
})();
