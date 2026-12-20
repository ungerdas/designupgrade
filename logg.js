// Designupgrade — hendelsesloggen (log.php)
// ---------------------------------------------------------------
// Sidens sterke bakgrunnsfarger for hver type hendelse (blå for lastet opp, rød for slettet …)
// blir et lite merke foran hendelsen og en tynn farget strek, i samme farger i lys og mørk
// modus. Knappene over tabellen viser bare én type hendelser på siden du står på (valget
// huskes mens fanen er åpen). Dato og klokkeslett står samlet («i dag kl. 14:19», hele
// tidspunktet når du holder over), og søkeskjemaet står på én linje.

(() => {
  'use strict';
  const NBX = (globalThis.NBX = globalThis.NBX || { liste: [] });

  const HUSK = 'nbx-logg-type';
  // [type, merket, knappen, gjelder raden]
  const TYPER = [
    ['opplastet', 'Lastet opp', 'Lastet opp', (tr) => tr.classList.contains('log_uploaded')],
    ['slettet', 'Slettet', 'Slettet', (tr) => tr.classList.contains('log_deleted')],
    ['redigert', 'Redigert', 'Redigert', (tr) => tr.classList.contains('log_edited')],
    ['onske', 'Ønske', 'Ønsker', (tr, t) => tr.classList.contains('log_wish') || /^Ønsket\b/i.test(t)],
    ['poeng', 'Poeng', 'Poeng', (tr, t) => /\bkjøpte\b.*\bpoeng\b/i.test(t)],
    ['konto', 'Konto', 'Konto', (tr, t) => /passord|passkey|recover|e-?post/i.test(t)],
    ['annet', 'Annet', 'Annet', () => true],
  ];
  const TID = /^(\d{4})-(\d\d)-(\d\d)\s+(\d\d):(\d\d)(?::(\d\d))?$/;
  const lag = (tag, klasse, ...barn) => {
    const e = document.createElement(tag);
    if (klasse) e.className = klasse;
    e.append(...barn.filter((b) => b !== null && b !== undefined && b !== ''));
    return e;
  };

  function søkeskjema() {
    const felt = document.querySelector('#content form input[name="query"]');
    const form = felt?.form;
    if (!form || form.classList.contains('nbx-lg-sok')) return;
    form.classList.add('nbx-lg-sok');
    // Boksen rundt (250 px bred i sidens kode) blir så bred som skjemaet på én linje
    form.closest('#content > div')?.classList.add('nbx-lg-sokboks');
    felt.placeholder = 'Søk i loggen …';
    form.querySelector('input[name="userid"]')?.setAttribute('placeholder', 'Bruker-ID');
    // «Tekst:» og «Bruker ID:» og linjeskiftene: plassholderne sier det samme
    for (const n of [...form.childNodes]) {
      if (n.nodeName === 'BR') n.classList.add('nbx-lg-skjul');
      else if (n.nodeType === Node.TEXT_NODE && n.nodeValue.trim()) n.replaceWith(lag('span', 'nbx-lg-skjul', n.nodeValue));
    }
  }

  function logg() {
    const t = [...document.querySelectorAll('#content table.listTable')].find((x) => /hendelse/i.test(x.rows[0]?.textContent || ''));
    if (!t || t.classList.contains('nbx-logg')) return;
    const k = {};
    [...t.rows[0].cells].forEach((th, i) => { k[th.textContent.replace(/[\s\u00a0]+/g, ' ').trim().toLowerCase()] = i; });
    if (!('hendelse' in k)) return;
    t.classList.add('nbx-logg');
    const antall = new Map();
    const rader = [];
    for (const tr of [...t.rows].slice(1)) {
      const hendelse = tr.cells[k.hendelse];
      if (!hendelse) continue;
      const tekst = hendelse.textContent.replace(/\s+/g, ' ').trim();
      const [id, merke] = TYPER.find(([, , , gjelder]) => gjelder(tr, tekst));
      tr.dataset.nbxType = id;
      tr.classList.add('nbx-lg-rad', `nbx-lg-${id}`);
      hendelse.prepend(lag('span', 'nbx-lg-merke', merke));
      antall.set(id, (antall.get(id) || 0) + 1);
      rader.push(tr);
      // «2026-12-19» og «14:19:06» → «i dag kl. 14:19» i datokolonnen
      const dato = tr.cells[k.dato];
      const kl = tr.cells[k.tidspunkt];
      if (dato && kl && NBX.tidTekst) {
        const full = `${dato.textContent.trim()} ${kl.textContent.trim()}`;
        const m = full.match(TID);
        if (m) {
          dato.title = full;
          dato.textContent = NBX.tidTekst(new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)));
          dato.classList.add('nbx-lg-tid');
          kl.classList.add('nbx-lg-skjul');
        }
      }
    }
    if (!rader.length) return;
    if ('tidspunkt' in k && t.querySelector('td.nbx-lg-tid')) t.rows[0].cells[k.tidspunkt].classList.add('nbx-lg-skjul');

    // Knappene
    const filter = lag('div', 'nbx-lg-filter');
    const knapp = (id, navn, n) => {
      const b = lag('button', `nbx-lg-knapp${id ? ` nbx-lg-${id}` : ''}`, navn, lag('span', 'nbx-lg-antall', String(n)));
      b.type = 'button';
      b.dataset.type = id;
      return b;
    };
    filter.append(knapp('', 'Alle', rader.length));
    for (const [id, , navn] of TYPER) if (antall.get(id)) filter.append(knapp(id, navn, antall.get(id)));
    const velg = (type) => {
      if (type && !antall.get(type)) type = '';
      for (const b of filter.children) b.classList.toggle('nbx-lg-valgt', b.dataset.type === type);
      for (const tr of rader) tr.classList.toggle('nbx-lg-skjult', !!type && tr.dataset.nbxType !== type);
      try {
        if (type) sessionStorage.setItem(HUSK, type);
        else sessionStorage.removeItem(HUSK);
      } catch {}
    };
    filter.addEventListener('click', (e) => {
      const b = e.target.closest('button.nbx-lg-knapp');
      if (b) velg(b.dataset.type);
    });
    (t.closest('#content > div') || t).before(filter);
    let husket = '';
    try { husket = sessionStorage.getItem(HUSK) || ''; } catch {}
    velg(husket);
  }

  NBX.liste.push({
    navn: 'Loggen: merker, filter og kortere tid',
    sider: ['log'],
    kjør() {
      søkeskjema();
      logg();
    },
  });
})();
