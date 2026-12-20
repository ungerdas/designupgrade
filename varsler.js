// Designupgrade — varslene (notifications.php)
// ---------------------------------------------------------------
// «Siste 50» blir en liste i samme stil som «Siste kommentarer»: et lite bilde, hvem og hva
// («NN har kommentert i emnet»), emnet uthevet under, og tiden til høyre («i går kl. 14:07»,
// hele tidspunktet når du holder over). Nye varsler har en tynn strek i aksentfargen i stedet
// for sidens røde bakgrunn. Hver rad er fortsatt sidens egen lenke. Under «Abonnement» står
// datoene kortere, og fanen i nettleseren heter «Varsler» i stedet for «NB».

(() => {
  'use strict';
  const NBX = (globalThis.NBX = globalThis.NBX || { liste: [] });

  const TID = /^(\d{4})-(\d\d)-(\d\d)\s+(\d\d):(\d\d)(?::(\d\d))?$/;
  const kortTid = (s) => {
    const m = String(s).trim().match(TID);
    return m && NBX.tidTekst ? NBX.tidTekst(new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0))) : null;
  };
  const lag = (tag, klasse, ...barn) => {
    const e = document.createElement(tag);
    if (klasse) e.className = klasse;
    e.append(...barn.filter((b) => b !== null && b !== undefined && b !== ''));
    return e;
  };

  function varsel(a) {
    a.dataset.nbxVarsel = '';
    a.parentElement.classList.add('nbx-vs');
    // Bildet er sidens bakgrunnsbilde på lenken: det blir et eget lite bilde (bakgrunnen skjules i CSS)
    const url = (a.style.backgroundImage.match(/url\((['"]?)(.*?)\1\)/) || [])[2];
    const bilde = lag('img', 'nbx-vs-bilde');
    bilde.alt = '';
    bilde.loading = 'lazy';
    if (url) bilde.src = url;
    // «NN har kommentert i emnet<br><b>Emnet</b><br><span class="timeago">2026-12-18 14:07:01</span>»
    const tid = a.querySelector('span.timeago');
    const hva = lag('span', 'nbx-vs-hva');
    for (const n of [...a.childNodes]) {
      if (n.nodeName === 'BR' || n.nodeName === 'B' || n === tid) break;
      hva.append(n);
    }
    a.prepend(bilde, hva);
    a.querySelector(':scope > b')?.classList.add('nbx-vs-emne');
    // Sidens eget tidsfelt kan bli skrevet om av skriptet dens, så tiden står i et eget felt
    const full = tid?.getAttribute('title') || tid?.textContent || '';
    const kort = kortTid(full);
    if (kort) {
      const t = lag('span', 'nbx-vs-tid', kort);
      t.title = full.trim();
      a.append(t);
      tid.classList.add('nbx-vs-original');
    }
  }

  function varsler() {
    if (document.title.trim() === 'NB') document.title = 'Varsler';
    const lenker = document.querySelectorAll('#content_n li > a.notification_link:not([data-nbx-varsel])');
    for (const a of lenker) {
      try { varsel(a); } catch (e) { console.warn('[Designupgrade] varsel', e); }
    }
    if (lenker.length) lenker[0].closest('ul')?.classList.add('nbx-vs-liste');
    // Abonnement: «2026-12-18 14:07:01» → «i går kl. 14:07»
    for (const td of document.querySelectorAll('#content_a td')) {
      if (td.children.length || td.dataset.nbxTid !== undefined) continue;
      const tekst = td.textContent.trim();
      const kort = kortTid(tekst);
      if (!kort) continue;
      td.dataset.nbxTid = '';
      td.title = tekst;
      td.textContent = kort;
    }
  }

  NBX.liste.push({ navn: 'Varslene som liste', sider: ['notifications'], kjør: varsler });
})();
