// Designupgrade — kommentarer
// ---------------------------------------------------------------
// Kommentarene på torrentsiden og i «Siste kommentarer» (lastcomments.php). De har bare et
// bilde og ingen brukerinfo under det, så på PC (det lave oppsettet i justeringer.css) ble
// raden over teksten nesten tom. Her står bildet lite i hodet, foran navnet, og raden er
// borte. Hodet blir «bilde, navn, (klasse), tid, #nummer», med tiden som «i dag kl. 09:41»
// (hele tidspunktet når du holder over). Knappene (Rediger, Rapporter …) ryddes av «Ryddig
// innleggshode» i justeringer.js, som kjører før denne fila.
// I «Siste kommentarer» blir hver kommentar et kort med torrenten øverst, og kommentarer
// på samme torrent rett etter hverandre samles i ett kort. På torrentsiden står hurtigkommentaren
// nederst i kommentarboksen, og på dine egne torrenter kan du velge å kommentere som «Uploader
// (anonymt)» rett ved «Send».

(() => {
  'use strict';
  const NBX = (globalThis.NBX = globalThis.NBX || { liste: [] });

  const MND = ['jan.', 'feb.', 'mar.', 'apr.', 'mai', 'jun.', 'jul.', 'aug.', 'sep.', 'okt.', 'nov.', 'des.'];
  const to = (n) => String(n).padStart(2, '0');

  // «2026-12-18 09:41:36» → «i dag kl. 09:41», «i går kl. 22:10», «30. apr. kl. 17:22» (i år)
  // eller «30. apr. 2025». Siden viser norsk tid, som nettleseren.
  function tidTekst(d, nå = new Date()) {
    const døgn = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const dager = Math.round((døgn(nå) - døgn(d)) / 864e5);
    const kl = `kl. ${to(d.getHours())}:${to(d.getMinutes())}`;
    const dato = `${d.getDate()}. ${MND[d.getMonth()]}`;
    if (dager <= 0) return `i dag ${kl}`;
    if (dager === 1) return `i går ${kl}`;
    if (d.getFullYear() === nå.getFullYear()) return `${dato} ${kl}`;
    return `${dato} ${d.getFullYear()}`;
  }
  NBX.tidTekst = tidTekst; // brukes også av andre filer

  // Hodet: bildet foran navnet, «#479709 av» blir et dempet nummer bakerst, og tiden kortere
  function ryddHode(h, bilde) {
    const meta = h.querySelector(':scope > .nbx-innlegg-meta');
    if (!meta) return;
    if (bilde) meta.prepend(bilde);
    const nr = meta.querySelector(':scope > a[href*="comm="]');
    if (nr) {
      const av = nr.nextSibling;
      if (av?.nodeType === Node.TEXT_NODE && /^\s*av\s*$/.test(av.nodeValue)) av.remove();
      nr.classList.add('nbx-knr');
      nr.title = 'Lenke til kommentaren';
      meta.append(' ', nr);
    }
    const tid = meta.querySelector(':scope > .nbx-innlegg-tid');
    const m = tid?.textContent.match(/(\d{4})-(\d\d)-(\d\d)\s+(\d\d):(\d\d)(?::(\d\d))?/);
    if (m) {
      tid.title = m[0];
      tid.textContent = tidTekst(new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)));
    }
  }

  function kommentarer() {
    for (const w of document.querySelectorAll('.comments .wrapcomment:not(.nbx-kommentar)')) {
      w.classList.add('nbx-kommentar');
      const h = w.previousElementSibling;
      if (!h?.matches('h1.comment.nbx-innleggshode')) continue;
      const avatar = w.querySelector(':scope > div.avatar');
      const bilde = avatar?.querySelector('img.avatar') || null;
      const lenke = bilde?.parentElement?.matches('a') && bilde.parentElement.parentElement === avatar ? bilde.parentElement : null;
      // Bare bildet (eventuelt i en lenke) og ingen brukerinfo: bildet flyttes til hodet
      const bareBilde = avatar && [...avatar.children].every((e) => e === bilde || e === lenke || e.nodeName === 'BR');
      if (!bareBilde) {
        ryddHode(h, null);
        continue;
      }
      w.classList.add('nbx-uten-info');
      bilde?.classList.add('nbx-hodebilde');
      ryddHode(h, lenke || bilde);
    }
  }

  // «Siste kommentarer»: hver kommentar (div.flexi med torrenten, hodet og teksten) blir et kort
  function kort() {
    const boks = document.querySelector('#content > .contentbox.comments');
    if (!boks || boks.classList.contains('nbx-kliste')) return;
    boks.classList.add('nbx-kliste');
    let forrige = null;
    let forrigeId = '';
    for (const f of boks.querySelectorAll(':scope > div.flexi')) {
      const href = f.querySelector(':scope > h3 a[href*="details.php?id="]')?.getAttribute('href') || '';
      const id = (href.match(/[?&]id=(\d+)/) || [])[1] || '';
      if (forrige && id && id === forrigeId) { // samme torrent som kortet over: kommentaren flyttes dit
        forrige.append(...[...f.children].filter((e) => e.nodeName !== 'H3'));
        f.remove();
        continue;
      }
      f.classList.add('nbx-kkort');
      forrige = f;
      forrigeId = id;
    }
  }

  // Torrentsiden: hurtigkommentaren nederst i kommentarboksen, så kommentarene og feltet for å skrive
  // en ny står i samme boks. Feltet er alltid åpent (overskriften «Hurtigkommentar», som åpner og
  // lukker det, skjules). Er det ingen kommentarer ennå, lages en boks i samme stil med «Ingen
  // kommentarer ennå» over feltet. Skjemaet flyttes, så sidens eget «Send» virker som før.
  function hurtigkommentar() {
    const felt = document.querySelector('#content > .contentbox.quickreply.qickbox');
    if (!felt || !felt.querySelector('form[action*="comment.php"]')) return;
    const hode = document.querySelector('#content > h1.quickreply');
    let boks = document.querySelector('#content > .contentbox.comments');
    if (!boks) {
      boks = document.createElement('div');
      boks.className = 'contentbox comments nbx-kb-tom';
      const ingen = [...document.querySelectorAll('#content > h3')].find((h) => /ingen kommentarer/i.test(h.textContent));
      (ingen || hode || felt).before(boks);
      if (ingen) {
        ingen.classList.add('nbx-kb-ingen');
        boks.append(ingen);
      }
    }
    const svar = document.createElement('div');
    svar.className = 'nbx-kb-svar';
    boks.append(svar);
    svar.append(felt);
    hode?.classList.add('nbx-kb-skjult');
    const ta = felt.querySelector('textarea[name="text"]');
    if (ta && !ta.placeholder) ta.placeholder = 'Skriv en kommentar …';
  }

  // Dine egne torrenter: velg om kommentaren skal stå med navnet ditt eller som «Uploader (anonymt)»
  // rett ved «Send». Anonymt er valgt fra start. Ellers finnes valget bare på siden «Legg til en kommentar»
  // (comment.php?action=add&tid=…). Den siden hentes i bakgrunnen, og valgene der (samme navn og
  // verdier) settes inn i hurtigkommentaren, så skjemaet sendes akkurat som fra den siden.
  const rens = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  function opplaster() {
    for (const ul of document.querySelectorAll('#details .ulTable ul')) {
      const li = ul.querySelectorAll(':scope > li');
      if (/^opplaster/i.test(rens(li[0]?.textContent))) return rens(li[1]?.querySelector('a[href*="userdetails"]')?.textContent || li[1]?.textContent);
    }
    return '';
  }
  // Teksten ved et valg på siden: foran det (navnet ditt, «Uploader (anonymt)») eller etter det
  function teksten(r, retning) {
    let t = '';
    for (let n = r[retning]; n && !(n.nodeType === Node.ELEMENT_NODE && n.matches('input, select, textarea')); n = n[retning]) {
      t = retning === 'previousSibling' ? `${n.textContent || ''} ${t}` : `${t} ${n.textContent || ''}`;
    }
    return rens(t.replace(/kommentar\s+gitt\s+av\s*:?/i, ''));
  }
  async function kommenterSom() {
    const form = document.querySelector('form[action*="comment.php?action=add"]');
    const tid = form?.querySelector('input[name="tid"]')?.value;
    const send = form?.querySelector('input[type="submit"], button[type="submit"]');
    if (!form || !send || !/^\d+$/.test(tid || '') || form.querySelector('.nbx-kb-som, input[type="radio"]')) return;
    const meg = rens(document.querySelector('#userinfo a[href*="userdetails.php"]')?.textContent);
    const opp = opplaster();
    if (!meg || !(opp.toLowerCase() === meg.toLowerCase() || /anonym/i.test(opp))) return;
    let side = null;
    try {
      const r = await fetch(`/comment.php?action=add&tid=${tid}`, { credentials: 'include' });
      if (r.ok) side = new DOMParser().parseFromString(await r.text(), 'text/html');
    } catch {
      side = null;
    }
    const full = side?.querySelector('form[action*="comment.php"]');
    const radioer = [...(full?.querySelectorAll('input[type="radio"][name]') || [])];
    if (radioer.length < 2 || form.querySelector('.nbx-kb-som')) return;
    // Står tekstene foran valgene (som på siden: «Kommentar gitt av: <navn> ◉ Uploader (anonymt) ○»)
    // eller etter dem?
    const retning = teksten(radioer[0], 'previousSibling') ? 'previousSibling' : 'nextSibling';
    const ta = form.querySelector('textarea[name="text"]');
    const vanlig = ta?.placeholder || 'Skriv en kommentar …';
    const valg = document.createElement('span');
    valg.className = 'nbx-kb-som';
    valg.append(document.createTextNode('Kommenter som'));
    const knapper = radioer.map((r, i) => {
      const navn = teksten(r, retning) || (i === 0 ? meg : 'Uploader (anonymt)');
      const kopi = document.createElement('input');
      kopi.type = 'radio';
      kopi.name = r.name;
      kopi.value = r.value;
      kopi.checked = r.checked;
      kopi.dataset.anonym = String(/anonym|uploader/i.test(navn));
      const etikett = document.createElement('label');
      etikett.className = 'nbx-kb-valg';
      etikett.append(kopi, document.createTextNode(navn));
      valg.append(etikett);
      return kopi;
    });
    // «Uploader (anonymt)» er valgt fra start; navnet ditt velger du selv
    const anonym = knapper.find((k) => k.dataset.anonym === 'true');
    if (anonym) anonym.checked = true;
    else if (!knapper.some((k) => k.checked)) knapper[0].checked = true;
    // Skjulte felt fra siden som hurtigkommentaren ikke har fra før
    for (const h of full.querySelectorAll('input[type="hidden"][name]')) {
      if (!form.querySelector(`[name="${CSS.escape(h.name)}"]`)) form.append(h.cloneNode());
    }
    const oppdater = () => {
      const anonym = knapper.find((k) => k.checked)?.dataset.anonym === 'true';
      if (ta) ta.placeholder = anonym ? 'Skriv en kommentar som Uploader (anonymt) …' : vanlig;
    };
    valg.addEventListener('change', oppdater);
    send.after(valg);
    oppdater();
  }

  NBX.liste.push(
    { navn: 'Siste kommentarer som kort', sider: ['lastcomments'], kjør: kort },
    { navn: 'Kommentarer: bildet i hodet, kortere tid', sider: ['details', 'lastcomments'], kjør: kommentarer },
    { navn: 'Hurtigkommentaren i kommentarboksen', sider: ['details'], kjør: hurtigkommentar },
    { navn: 'Kommenter som «Uploader (anonymt)» på egne torrenter', sider: ['details'], kjør: () => kommenterSom().catch(() => {}) },
  );
})();
