// Designupgrade — profilsiden (userdetails.php)
// ---------------------------------------------------------------
// Øverst i profilen står de viktigste tallene som små kort, i samme stil som statistikken på
// forsiden: ratio, lastet opp og ned, hva brukeren seeder nå, poeng, opplastede torrenter og
// hvor lenge brukeren har vært medlem. Tabellen med alle opplysningene står under som før.
// Tall som ikke står i tabellen (f.eks. på en skjult profil), får ikke noe kort.

(() => {
  'use strict';
  const NBX = (globalThis.NBX = globalThis.NBX || { liste: [] });

  const lag = (tag, klasse, ...barn) => {
    const e = document.createElement(tag);
    if (klasse) e.className = klasse;
    e.append(...barn);
    return e;
  };
  const tekst = (e) => (e?.textContent || '').replace(/\s+/g, ' ').trim();
  const MND = ['jan.', 'feb.', 'mar.', 'apr.', 'mai', 'jun.', 'jul.', 'aug.', 'sep.', 'okt.', 'nov.', 'des.'];
  const tall = (s) => parseFloat(String(s).replace(/[\s\u00a0]/g, '').replace(',', '.'));

  function kort(navn, verdi, under) {
    const k = lag('div', 'nbx-pr-kort', lag('div', 'nbx-pr-navn', navn), lag('div', 'nbx-pr-verdi', verdi));
    if (under) k.append(lag('div', 'nbx-pr-under', under));
    return k;
  }

  function profil() {
    const tabell = document.querySelector('#content table.userdetails');
    if (!tabell || tabell.previousElementSibling?.classList.contains('nbx-pr-tall')) return;
    const rad = new Map();
    for (const tr of tabell.rows) {
      const navn = tekst(tr.cells[0]).replace(/:$/, '');
      if (navn && tr.cells[1] && !rad.has(navn)) rad.set(navn, tr.cells[1]);
    }
    const kortene = [];

    // Ratio, med sidens farge
    const ratio = rad.get('Ratio');
    if (tekst(ratio)) {
      const span = ratio.querySelector('span.ratio');
      kortene.push(kort('Ratio', span ? span.cloneNode(true) : tekst(ratio)));
    }

    // «1.58 TB [1,622.472 GB] (Daglig: 214.32 MB)»
    for (const [navn, etikett] of [['Opplastet', 'Lastet opp'], ['Nedlastet', 'Lastet ned']]) {
      const t = tekst(rad.get(navn));
      const m = t.match(/^([\d.,]+\s*[KMGTP]?i?B)\b/i);
      if (!m) continue;
      const daglig = (t.match(/Daglig:\s*([\d.,]+\s*[KMGTP]?i?B)/i) || [])[1];
      kortene.push(kort(etikett, m[1], daglig ? `${daglig} per dag` : ''));
    }

    // «[vis] - 11» (antall torrenter) og «107.73 GB» (hvor mye)
    const antall = (navn) => {
      const m = tekst(rad.get(navn)).match(/(\d[\d\s\u00a0]*)$/);
      return m ? tall(m[1]) : NaN;
    };
    const seeder = antall('Seeder nå');
    if (Number.isFinite(seeder)) {
      const mengde = tekst(rad.get('Seeder akkurat nå'));
      const ord = seeder === 1 ? 'torrent' : 'torrenter';
      kortene.push(kort('Seeder nå', seeder.toLocaleString('nb-NO'), /^[\d.,]+\s*[KMGTP]?i?B$/i.test(mengde) ? `${ord}, ${mengde}` : ord));
    }

    // «12 200.8259 - (bruk poeng)» og «23.3090» per time
    const poeng = tall((tekst(rad.get('Poeng')).match(/^[\d\s\u00a0.,]+/) || [])[0]);
    if (Number.isFinite(poeng)) {
      const perTime = tall(tekst(rad.get('Poeng per time')));
      kortene.push(kort('Poeng', Math.floor(poeng).toLocaleString('nb-NO'),
        Number.isFinite(perTime) ? `${perTime.toLocaleString('nb-NO', { maximumFractionDigits: 1 })} per time` : ''));
    }

    const opplastet = antall('Opplastede torrents');
    if (opplastet > 0) kortene.push(kort('Opplastinger', opplastet.toLocaleString('nb-NO'), opplastet === 1 ? 'torrent' : 'torrenter'));

    // «2005-09-27 22:55:15 (21 år siden) (Bruker ID: 23)»
    const medlem = tekst(rad.get('Ble medlem'));
    const lenge = (medlem.match(/\(([^()]+?)\s+siden\)/) || [])[1];
    const dato = medlem.match(/^(\d{4})-(\d\d)-(\d\d)/);
    if (lenge) kortene.push(kort('Medlem i', lenge, dato ? `siden ${+dato[3]}. ${MND[dato[2] - 1]} ${dato[1]}` : ''));

    if (kortene.length < 2) return;
    tabell.before(lag('div', 'nbx-pr-tall', ...kortene));
  }

  NBX.liste.push({ navn: 'Profilen: de viktigste tallene som kort', sider: ['userdetails'], kjør: profil });
})();
