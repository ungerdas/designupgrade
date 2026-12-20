// Designupgrade — tidligere avstemninger (polls.php)
// ---------------------------------------------------------------
// Siden viser alle avstemningene med alle svarene under hverandre og blir svært lang. Her blir
// den en liste med søkefelt øverst: én rad per avstemning med spørsmålet, svaret som fikk flest
// stemmer, hvor mange som stemte og datoen. Et klikk på raden (eller Enter og mellomrom) åpner
// resultatene; den nyeste står åpen fra start. Resultatene har samme stil som avstemningen på
// forsiden: navnet over en tydelig stolpe, prosent og stemmer til høyre, og svaret med flest
// stemmer uthevet. Lenkene under hver avstemning er sidens egne og står som før.

(() => {
  'use strict';
  const NBX = (globalThis.NBX = globalThis.NBX || { liste: [] });

  const MND = ['jan.', 'feb.', 'mar.', 'apr.', 'mai', 'jun.', 'jul.', 'aug.', 'sep.', 'okt.', 'nov.', 'des.'];
  const lag = (tag, klasse, ...barn) => {
    const e = document.createElement(tag);
    if (klasse) e.className = klasse;
    e.append(...barn.filter((b) => b !== null && b !== undefined && b !== ''));
    return e;
  };
  const tekst = (e) => (e?.textContent || '').replace(/\s+/g, ' ').trim();
  // «1241», «3,373» (tusenskille), «37%» → tall
  const tall = (s) => parseFloat(String(s ?? '').replace(/[\s\u00a0]/g, '').replace(/,(?=\d{3}(?!\d))/g, '').replace(',', '.'));
  const små = (s) => String(s).toLocaleLowerCase('nb-NO');

  function åpne(boks, på) {
    boks.classList.toggle('nbx-av-apen', på);
    boks.querySelector(':scope > .nbx-av-rad')?.setAttribute('aria-expanded', String(på));
  }

  function lagRad(boks) {
    const smb = boks.querySelector(':scope > .smallmessagebox');
    const tabell = smb.querySelector('table.poll');
    const svar = [...tabell.rows].map((tr) => ({
      tr,
      navn: tekst(tr.cells[0]),
      prosent: tall(tr.cells[2]?.textContent),
      stemmer: tall((tr.cells[3]?.textContent.match(/\d[\d\s.,]*/) || [])[0]),
    }));
    const leder = svar.reduce((a, s) => (s.stemmer > (a ? a.stemmer : 0) ? s : a), null);
    leder?.tr.classList.add('nbx-poll-leder');
    const totalt = tall((tekst(smb.querySelector(':scope > p')).match(/([\d\s.,]+)$/) || [])[1]);
    const info = boks.querySelector(':scope > p');
    const m = tekst(info).match(/(\d{4})-(\d\d)-(\d\d)/);
    const dato = lag('span', 'nbx-av-dato', m ? `${+m[3]}. ${MND[m[2] - 1]} ${m[1]}` : '');
    if (m) dato.title = tekst(info).replace(/\s*-\s*\[.*$/, '');
    const rad = lag('div', 'nbx-av-rad',
      lag('span', 'nbx-av-spm', tekst(smb.querySelector(':scope > h1'))),
      lag('span', 'nbx-av-leder', leder ? `${leder.navn}${Number.isFinite(leder.prosent) ? ` · ${leder.prosent} %` : ''}` : ''),
      lag('span', 'nbx-av-stemmer', Number.isFinite(totalt) ? `${totalt.toLocaleString('nb-NO')} stemmer` : ''),
      dato);
    rad.tabIndex = 0;
    rad.setAttribute('role', 'button');
    rad.setAttribute('aria-expanded', 'false');
    boks.prepend(rad);
    boks.classList.add('nbx-av');
  }

  function avstemninger() {
    const bokser = [...document.querySelectorAll('#content > div.contentbox')]
      .filter((b) => b.querySelector(':scope > .smallmessagebox table.poll'));
    if (!bokser.length || document.querySelector('.nbx-av-liste')) return;
    const liste = lag('div', 'nbx-av-liste');
    const søk = lag('input', 'nbx-sv-sok nbx-av-sok');
    søk.type = 'search';
    søk.placeholder = `Søk i ${bokser.length} avstemninger …`;
    søk.autocomplete = 'off';
    søk.spellcheck = false;
    const treff = lag('span', 'nbx-av-treff');
    bokser[0].before(lag('div', 'nbx-av-verktoy', søk, treff), liste);
    for (const b of bokser) {
      try { lagRad(b); } catch (e) { console.warn('[Designupgrade] avstemning', e); }
      liste.append(b);
    }
    const alle = () => [...liste.querySelectorAll(':scope > .nbx-av')];
    if (alle()[0]) åpne(alle()[0], true);

    const tekster = new Map(alle().map((b) => [b, små(b.textContent)]));
    let venter = 0;
    søk.addEventListener('input', () => {
      clearTimeout(venter);
      venter = setTimeout(() => {
        const q = små(søk.value.trim());
        let n = 0;
        for (const b of alle()) {
          const vis = q.length < 2 || tekster.get(b).includes(q);
          b.classList.toggle('nbx-av-skjult', !vis);
          if (vis) n++;
        }
        treff.textContent = q.length < 2 ? '' : n ? `${n} treff` : 'Ingen treff';
      }, 120);
    });
    liste.addEventListener('click', (e) => {
      const rad = e.target.closest('.nbx-av-rad');
      if (!rad || e.target.closest('a') || getSelection()?.toString()) return;
      åpne(rad.parentElement, !rad.parentElement.classList.contains('nbx-av-apen'));
    });
    liste.addEventListener('keydown', (e) => {
      if ((e.key !== 'Enter' && e.key !== ' ') || !e.target.classList?.contains('nbx-av-rad')) return;
      e.preventDefault();
      åpne(e.target.parentElement, !e.target.parentElement.classList.contains('nbx-av-apen'));
    });
  }

  NBX.liste.push({ navn: 'Tidligere avstemninger som liste', sider: ['polls'], kjør: avstemninger });
})();
