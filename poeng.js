// Designupgrade — poengbutikken (poeng.php)
// ---------------------------------------------------------------
// Over tabellen står det om ratioen din er under grensen for å kunne kjøpe upload (grønn) eller
// ikke (rød). Tabellen får to kolonner til: pris per GB (den billigste pakken er merket) og hva
// ratioen blir etter kjøpet. Ved pakkene du ikke har råd til (siden har gjort knappen grå),
// står det hvor mange poeng som mangler. Ratioen og hvor mye du har lastet ned leses fra
// toppen av siden, poengene og grensen fra teksten over tabellen. Kjøpet er sidens eget.

(() => {
  'use strict';
  const NBX = (globalThis.NBX = globalThis.NBX || { liste: [] });

  const lag = (tag, klasse, ...barn) => {
    const e = document.createElement(tag);
    if (klasse) e.className = klasse;
    e.append(...barn.filter((b) => b !== null && b !== undefined && b !== ''));
    return e;
  };
  // «12 201», «13 000», «1.373», «3,373» (tusenskille) → tall
  const tall = (s) => parseFloat(String(s ?? '').replace(/[\s\u00a0]/g, '').replace(/,(?=\d{3}(?!\d))/g, '').replace(',', '.'));
  const nb = (n) => Math.round(n).toLocaleString('nb-NO');
  // «1.15 TB» → GB (siden regner med 1024)
  const GB = { K: 1024 ** -2, M: 1024 ** -1, G: 1, T: 1024, P: 1024 ** 2 };
  const iGB = (s) => {
    const m = String(s ?? '').match(/([\d.,]+)\s*([KMGTP])i?B/i);
    return m ? tall(m[1]) * GB[m[2].toUpperCase()] : NaN;
  };

  function butikk() {
    const t = document.querySelector('#content table.vTable.listTable');
    if (!t?.tBodies[0] || t.classList.contains('nbx-po')) return;
    const rader = [...t.tBodies[0].rows].map((tr) => ({
      tr,
      gb: tall((tr.cells[0]?.textContent.match(/([\d.,]+)\s*GB/i) || [])[1]),
      pris: tall(tr.cells[1]?.textContent),
    })).filter((r) => r.gb > 0 && r.pris > 0);
    if (!rader.length) return;
    t.classList.add('nbx-po');

    const intro = t.previousElementSibling;
    const poeng = tall(intro?.querySelector('strong')?.textContent);
    const grense = tall((intro?.textContent.match(/under\s+([\d.,]+)\s+i\s+ratio/i) || [])[1]);
    const ratio = tall(document.querySelector('#userinfo #ratio')?.textContent);
    const ned = iGB(document.querySelector('#userinfo #downed')?.textContent);

    if (Number.isFinite(grense) && Number.isFinite(ratio)) {
      const ok = ratio < grense;
      t.before(lag('div', `nbx-po-status ${ok ? 'nbx-po-ok' : 'nbx-po-stopp'}`, ok
        ? `Ratioen din er ${ratio.toFixed(3)}, under ${grense}, så du kan kjøpe upload.`
        : `Ratioen din er ${ratio.toFixed(3)}. Du må ha under ${grense} for å kunne kjøpe upload.`));
    }

    const billigst = Math.min(...rader.map((r) => r.pris / r.gb));
    const hode = t.tHead?.rows[0];
    if (hode?.cells[1]) {
      hode.cells[1].classList.add('nbx-po-tall');
      hode.cells[1].after(lag('th', 'nbx-po-tall', 'Per GB'), lag('th', 'nbx-po-tall', 'Ratio etter'));
    }
    for (const r of rader) {
      const perGB = lag('td', 'nbx-po-tall', nb(r.pris / r.gb));
      if (rader.length > 1 && r.pris / r.gb === billigst) perGB.append(lag('span', 'nbx-po-merke', 'billigst'));
      const etter = lag('td', 'nbx-po-tall', Number.isFinite(ratio) && ned > 0 ? (ratio + r.gb / ned).toFixed(3) : '–');
      if (Number.isFinite(ratio) && ned > 0) etter.title = `Ratioen din nå er ${ratio.toFixed(3)}`;
      r.tr.cells[1].classList.add('nbx-po-tall');
      r.tr.cells[1].after(perGB, etter);
      if (Number.isFinite(poeng) && poeng < r.pris) {
        r.tr.classList.add('nbx-po-mangler');
        r.tr.lastElementChild?.append(lag('span', 'nbx-po-mangel', `mangler ${nb(r.pris - poeng)} poeng`));
      }
    }
  }

  NBX.liste.push({ navn: 'Poengbutikken: pris per GB, ratio etter kjøp og hva som mangler', sider: ['poeng'], kjør: butikk });
})();
