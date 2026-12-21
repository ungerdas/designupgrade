// Designupgrade — takk-knapp på torrentsiden
// ---------------------------------------------------------------
// «Si takk» står ved «Last ned» øverst på torrentsiden (plakat.js) og legger igjen en takk som en
// vanlig kommentar med hurtigkommentar-skjemaet, akkurat som om du skrev den og trykket «Send».
// Takken velges tilfeldig når du trykker (sidens smilefjes :takk:, «Takk!», «Settes pris på!» …),
// så takkene får litt variasjon. Takkene står blant kommentarene som alle andre.
// Har du takket for torrenten allerede (en kort takk-kommentar fra deg på siden), står det «Du har
// takket» i stedet. På dine egne torrenter vises ikke knappen. Uten toppen fra plakat.js står
// knappen ved lenken til .torrent-fila. Den står også ved «Send» i hurtigkommentaren.
// PRØVE = true: knappen sender ingenting, den viser bare hva som ville blitt sendt.

(() => {
  'use strict';
  const NBX = (globalThis.NBX = globalThis.NBX || { liste: [] });
  const PRØVE = false;
  // :takk: er sidens smilefjes thankyou.gif
  const TAKKER = [':takk:', ':takk: Takk!', 'Takk!', 'Takk :)', 'Tusen takk!', 'Tusen takk <3', 'Mange takk!',
    'Takk skal du ha!', 'Takk for opplastingen!', 'Takk for deling!', 'Settes pris på!', 'Supert, takk!'];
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
  // med en tekst som starter med takk, «Settes pris på» eller «Supert, takk» (smilefjes telles
  // ikke med i lengden).
  const TAKK_RE = /^((tusen|mange|stor)\s+)?(takk|takker|thanks|thank\s*you|thx|tnx)\b|^settes\s+((stor|veldig)\s+)?pris\s+på|^supert,?\s+takk/i;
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
  // og teksten (div.comment i div.wrapcomment).
  function harTakket(meg) {
    for (const f of document.querySelectorAll('.contentbox.comments > div.flexi')) {
      const navn = rens(f.querySelector(':scope > h1.comment a[href*="userdetails.php"]')?.textContent);
      if (likt(navn, meg) && erTakk(f.querySelector('.wrapcomment > div.comment'))) return true;
    }
    return false;
  }

  function opplaster() {
    for (const ul of document.querySelectorAll('#details .ulTable ul')) {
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
})();
