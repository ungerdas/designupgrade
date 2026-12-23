// Designupgrade — kommentarer
// ---------------------------------------------------------------
// Kommentarene på torrentsiden og i «Siste kommentarer» (lastcomments.php). De har bare et
// bilde og ingen brukerinfo under det, så på PC (det lave oppsettet i justeringer.css) ble
// raden over teksten nesten tom. Her står bildet lite i hodet, foran navnet, og raden er
// borte. Hodet blir «bilde, navn, (klasse), tid, #nummer», med tiden som «i dag kl. 09:41»
// (hele tidspunktet når du holder over). Knappene (Rediger, Rapporter …) ryddes av «Ryddig
// innleggshode» i justeringer.js, som kjører før denne fila.
// I «Siste kommentarer» blir hver kommentar et kort med torrenten øverst, og kommentarer
// på samme torrent rett etter hverandre samles i ett kort, med plakat (liste.js). På torrentsiden
// står hurtigkommentaren nederst i kommentarboksen, med knapper for formatering og smilefjes, og på
// dine egne torrenter kan du velge å kommentere som «Uploader (anonymt)» rett ved «Send». «Legg til
// en kommentar» er borte; «Mer …» i knapperaden går til den store kommentarsiden med det du har skrevet.
// «Svar» på kommentarene legger «@navn, » i hurtigkommentaren. Kortene for dine egne torrenter i
// torrentlistene viser hvor mange nye kommentarer de har fått siden sist du så på dem.

(() => {
  'use strict';
  const NBX = (globalThis.NBX = globalThis.NBX || { liste: [] });
  const api = globalThis.browser ?? globalThis.chrome;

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
      // Plakat til venstre (liste.js) for filmer og serier
      const lenke = f.querySelector(':scope > h3 a[href*="details.php?id="]');
      if (lenke && id && NBX.plakatFor) {
        const p = document.createElement('a');
        p.className = 'nbx-kk-plakat';
        p.href = lenke.getAttribute('href');
        p.tabIndex = -1;
        p.setAttribute('aria-hidden', 'true');
        if (NBX.plakatFor(p, { tid: id, navn: lenke.getAttribute('title') || lenke.textContent })) {
          f.prepend(p);
          f.classList.add('nbx-kk-med-plakat');
        }
      }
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
    const side = await skjemaside(tid);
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

  // Siden «Legg til en kommentar» (comment.php?action=add&tid=…) hentes høyst én gang per side:
  // valgene for anonym kommentar og smilefjesene står der.
  const skjemasider = new Map();
  function skjemaside(tid) {
    if (!skjemasider.has(tid)) {
      skjemasider.set(tid, fetch(`/comment.php?action=add&tid=${tid}`, { credentials: 'include' })
        .then((r) => (r.ok ? r.text() : ''))
        .then((t) => (t ? new DOMParser().parseFromString(t, 'text/html') : null))
        .catch(() => null));
    }
    return skjemasider.get(tid);
  }
  const hurtigskjema = () => document.querySelector('form[action*="comment.php?action=add"]');
  const megNavn = () => rens(document.querySelector('#userinfo a[href*="userdetails.php"]')?.textContent);

  // ---------- «Svar» ----------
  // På kommentarene fra andre: «Svar» legger «@navn, » først i hurtigkommentaren og hopper dit. I
  // «Siste kommentarer» åpner den torrentsiden med svaret klart i feltet (#nbx-svar=navn).
  function fyllSvar(navn) {
    const ta = hurtigskjema()?.querySelector('textarea[name="text"]');
    if (!ta) return false;
    ta.value = `@${navn}, ${ta.value.replace(/^@[^,\n]{1,40},\s*/, '')}`; // et svar først fra før byttes ut
    ta.focus();
    ta.setSelectionRange(ta.value.length, ta.value.length);
    ta.scrollIntoView({ block: 'center', behavior: 'smooth' });
    return true;
  }
  function svarknapper() {
    const meg = megNavn().toLowerCase();
    for (const h of document.querySelectorAll('.comments h1.comment')) {
      if (h.querySelector('.nbx-svar')) continue;
      const navn = rens(h.querySelector('a[href*="userdetails.php"]')?.textContent);
      if (!navn || navn.toLowerCase() === meg) continue;
      const a = document.createElement('a');
      a.className = 'nbx-handling nbx-svar';
      a.textContent = 'Svar';
      a.title = `Svar ${navn}`;
      if (NBX.side === 'details') {
        a.href = '#qrbody';
        a.addEventListener('click', (e) => { if (fyllSvar(navn)) e.preventDefault(); });
      } else {
        const t = (h.closest('.nbx-kkort') || h.closest('div.flexi'))?.querySelector(':scope > h3 a[href*="details.php?id="]')?.getAttribute('href');
        if (!t) continue;
        const u = new URL(t, location.href);
        u.hash = `nbx-svar=${encodeURIComponent(navn)}`;
        a.href = u.pathname + u.search + u.hash;
      }
      const første = h.querySelector(':scope > a.nbx-handling');
      if (første) første.before(a);
      else h.append(a);
    }
  }
  // Torrentsiden åpnet med «Svar» fra «Siste kommentarer»
  function svarFraAdresse() {
    const m = location.hash.match(/^#nbx-svar=(.+)$/);
    if (!m) return;
    let navn = '';
    try { navn = decodeURIComponent(m[1]); } catch { navn = ''; }
    if (navn && fyllSvar(navn.slice(0, 40))) history.replaceState(null, '', location.pathname + location.search);
  }

  // ---------- Formatering og smilefjes i hurtigkommentaren ----------
  // Knappene setter BBCode rundt det som er merket (eller der markøren står), med de samme kodene som
  // knappene på siden «Legg til en kommentar» ([URL] med store bokstaver der). Smilefjesene er de
  // samme som på siden «Legg til en kommentar», hentet derfra første gang du åpner dem og husket
  // en uke («smilefjes»).
  const TAGGER = [['B', 'b', 'Fet'], ['I', 'i', 'Kursiv'], ['U', 'u', 'Understreket'], ['S', 's', 'Gjennomstreket'],
    ['Sitat', 'quote', 'Sitat'], ['Lenke', 'URL', 'Lenke'], ['Spoiler', 'spoiler', 'Spoiler']];
  const UKE = 7 * 864e5;
  function settInn(ta, før, etter = '') {
    const a = ta.selectionStart;
    const b = ta.selectionEnd;
    const valgt = ta.value.slice(a, b);
    ta.setRangeText(før + valgt + etter, a, b, 'end');
    if (!valgt && etter) ta.setSelectionRange(a + før.length, a + før.length);
    ta.focus();
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  }
  function verktøyknapp(tekst, tittel) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = tekst;
    b.title = tittel;
    b.setAttribute('aria-label', tittel);
    b.addEventListener('mousedown', (e) => e.preventDefault()); // merkingen i feltet blir stående
    return b;
  }
  async function smilefjes(tid) {
    try {
      const v = await api.storage.local.get('smilefjes');
      if (v.smilefjes?.liste?.length && Date.now() - v.smilefjes.t < UKE) return v.smilefjes.liste;
    } catch { /* hent på nytt */ }
    const side = await skjemaside(tid);
    // :takk: (thankyou.gif) står bare under «Flere smilefjes» på siden, men brukes mye: først
    const liste = [{ kode: ':takk:', src: new URL('themes/default/gfx/smilies/thankyou.gif', `${location.origin}/`).href }];
    for (const img of side?.querySelectorAll('a img[src*="smilies"]') || []) {
      const kode = (img.getAttribute('alt') || '').trim();
      if (!kode || /\s/.test(kode) || liste.some((x) => x.kode === kode)) continue;
      liste.push({ kode, src: new URL(img.getAttribute('src'), `${location.origin}/`).href });
    }
    if (liste.length > 1) api.storage.local.set({ smilefjes: { t: Date.now(), liste } }).catch(() => {});
    return liste;
  }
  function verktøylinje() {
    const form = hurtigskjema();
    const ta = form?.querySelector('textarea[name="text"]');
    const tid = form?.querySelector('input[name="tid"]')?.value;
    if (!ta || form.querySelector('.nbx-kb-verktoy')) return;
    const rad = document.createElement('div');
    rad.className = 'nbx-kb-verktoy';
    rad.setAttribute('role', 'toolbar');
    rad.setAttribute('aria-label', 'Formatering');
    for (const [tekst, tag, tittel] of TAGGER) {
      const b = verktøyknapp(tekst, tittel);
      b.dataset.tag = tag;
      b.addEventListener('click', () => settInn(ta, `[${tag}]`, `[/${tag}]`));
      rad.append(b);
    }
    const smil = verktøyknapp('☺', 'Smilefjes');
    smil.classList.add('nbx-kb-smilknapp');
    smil.setAttribute('aria-expanded', 'false');
    const panel = document.createElement('div');
    panel.className = 'nbx-kb-smil';
    panel.hidden = true;
    smil.addEventListener('click', async () => {
      const åpne = panel.hidden;
      panel.hidden = !åpne;
      smil.setAttribute('aria-expanded', String(åpne));
      if (!åpne || panel.childElementCount) return;
      panel.textContent = 'Henter smilefjes …';
      const liste = /^\d+$/.test(tid || '') ? await smilefjes(tid) : [];
      panel.replaceChildren();
      if (!liste.length) {
        panel.textContent = 'Fant ingen smilefjes.';
        return;
      }
      for (const { kode, src } of liste) {
        const b = verktøyknapp('', kode);
        const img = new Image();
        img.src = src;
        img.alt = kode;
        img.loading = 'lazy';
        b.append(img);
        b.addEventListener('click', () => {
          const før = ta.value.slice(0, ta.selectionStart);
          settInn(ta, `${før && !/\s$/.test(før) ? ' ' : ''}${kode} `);
        });
        panel.append(b);
      }
    });
    panel.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      panel.hidden = true;
      smil.setAttribute('aria-expanded', 'false');
      ta.focus();
    });
    rad.append(smil);
    // «Legg til en kommentar» (lenken over kommentarene og knappen under) åpner den store
    // kommentarsiden. Står feltet alltid åpent i kommentarboksen, skjules de, og «Mer …» til høyre i
    // knapperaden går dit i stedet (bilde, farge, liste, midtstilling, forhåndsvisning og alle
    // smilefjes finnes bare der). Det du har skrevet og valget for anonym følger med (utkastInn).
    const leggTil = [...document.querySelectorAll('#content > p')].filter((p) =>
      p.querySelector(':scope > a[href*="comment.php?action=add"], :scope > input[onclick*="comment.php?action=add"]'));
    const href = leggTil.map((p) => p.querySelector(':scope > a')?.getAttribute('href')).find(Boolean)
      || (/^\d+$/.test(tid || '') ? `/comment.php?action=add&tid=${tid}` : '');
    if (href) {
      const mer = document.createElement('a');
      mer.className = 'nbx-kb-mer';
      mer.href = href;
      mer.textContent = 'Mer …';
      mer.title = 'Den store kommentarsiden: bilde, farge, liste, midtstilling, forhåndsvisning og alle smilefjes';
      mer.addEventListener('click', () => {
        const valgt = form.querySelector('input[type="radio"]:checked');
        try {
          sessionStorage.setItem(UTKAST, JSON.stringify({ tid, tekst: ta.value, valg: valgt ? [valgt.name, valgt.value] : null, t: Date.now() }));
        } catch { /* lagringen kan være sperret: da følger det bare ikke med */ }
      });
      rad.append(mer);
      if (form.closest('.nbx-kb-svar')) for (const p of leggTil) p.classList.add('nbx-kb-leggtil');
    }
    ta.before(rad, panel);
  }

  // Den store kommentarsiden (comment.php?action=add&tid=…) åpnet med «Mer …»: teksten fra
  // hurtigkommentaren står i feltet, og valget for anonym er det samme. Bare i samme fane, for samme
  // torrent og noen minutter etterpå.
  const UTKAST = 'nbxKommentarUtkast';
  function utkastInn() {
    let u = null;
    try {
      u = JSON.parse(sessionStorage.getItem(UTKAST) || 'null');
      sessionStorage.removeItem(UTKAST);
    } catch {
      return;
    }
    if (!u || u.tid !== new URLSearchParams(location.search).get('tid') || !(Date.now() - u.t < 10 * 6e4)) return;
    const form = document.querySelector('form[action*="comment.php?action=add"]');
    const ta = form?.querySelector('textarea[name="text"]');
    if (!ta) return;
    if (u.tekst && !ta.value) ta.value = u.tekst;
    if (Array.isArray(u.valg)) {
      const r = [...form.querySelectorAll('input[type="radio"]')].find((x) => x.name === u.valg[0] && x.value === u.valg[1]);
      if (r) r.checked = true;
    }
    ta.focus();
    ta.setSelectionRange(ta.value.length, ta.value.length);
  }

  // ---------- Nye kommentarer på dine torrenter ----------
  // Kortene for dine egne torrenter (torrentlistene og «Mine torrents») husker kommentartallet
  // («komSett»). Har det økt siden sist, står antallet nye ved kommentartallet til du åpner
  // torrenten. Første gang en torrent vises, huskes bare tallet.
  const KOMSETT = 'komSett';
  const MAKS_KOMSETT = 6000;
  let komSett = null;
  let ulagret = {};
  let lagreTid = 0;
  let lagring = Promise.resolve();
  async function hentKomSett() {
    const v = await api.storage.local.get(KOMSETT);
    return v[KOMSETT] && typeof v[KOMSETT] === 'object' ? v[KOMSETT] : {};
  }
  // Bare det som er endret her, lagres, oppå det andre faner har lagret i mellomtiden
  function lagreKomSett() {
    clearTimeout(lagreTid);
    lagring = lagring.then(async () => {
      const endret = ulagret;
      ulagret = {};
      if (!Object.keys(endret).length) return;
      const alle = Object.assign(await hentKomSett(), endret);
      const nøkler = Object.keys(alle);
      for (const k of nøkler.slice(0, Math.max(0, nøkler.length - MAKS_KOMSETT))) delete alle[k];
      await api.storage.local.set({ [KOMSETT]: alle });
    }).catch(() => {});
  }
  function settKom(tid, n, straks) {
    komSett[tid] = n;
    ulagret[tid] = n;
    clearTimeout(lagreTid);
    if (straks) lagreKomSett();
    else lagreTid = setTimeout(lagreKomSett, 400);
  }
  async function lesKomSett() {
    if (!komSett) {
      const v = await hentKomSett().catch(() => ({}));
      komSett = komSett || v;
    }
    return komSett;
  }
  function egneKort() {
    const mine = NBX.side === 'torrents' && new URLSearchParams(location.search).get('a') === 'm';
    return document.querySelectorAll(mine ? '.nbx-kort[data-tid]:not(.nbx-onske)' : '.nbx-kort.nbx-owner[data-tid]');
  }
  function merkNyeKommentarer() {
    if (!komSett) return;
    for (const kort of egneKort()) {
      const boks = kort.querySelector('.nbx-tb-kom');
      const n = parseInt(boks?.querySelector('b')?.textContent, 10);
      const tid = kort.dataset.tid;
      if (!boks || !Number.isFinite(n) || !/^\d+$/.test(tid)) continue;
      const første = !kort.dataset.nbxKomFulgt;
      const sett = komSett[tid];
      // Færre enn sist betyr at noen er slettet. Det sjekkes bare når kortet er nytt på siden: en
      // fane som har stått åpen lenge, kan ha et gammelt tall.
      if (typeof sett !== 'number' || sett < 0 || (første && n < sett)) settKom(tid, n);
      const nye = n - komSett[tid];
      let merke = boks.querySelector(':scope > .nbx-ny-kom');
      boks.classList.toggle('nbx-tb-nykom', nye > 0);
      if (nye > 0) {
        if (!merke) {
          merke = document.createElement('span');
          merke.className = 'nbx-ny-kom';
          boks.append(merke);
        }
        // Skrives bare når det er endret, ellers ville følgNyeKommentarer kjørt om og om igjen
        if (merke.textContent !== `+${nye}`) merke.textContent = `+${nye}`;
        boks.title = `${nye} ${nye === 1 ? 'ny kommentar' : 'nye kommentarer'} siden sist`;
      } else if (merke) {
        merke.remove();
        boks.title = 'Kommentarer';
      }
      if (første) {
        kort.dataset.nbxKomFulgt = '1';
        // Åpner du torrenten fra kortet, er kommentarene sett
        kort.addEventListener('click', (e) => {
          if (!(e.target instanceof Element) || !e.target.closest('a[href*="details.php"]')) return;
          const tall = parseInt(boks.querySelector('b')?.textContent, 10);
          if (Number.isFinite(tall) && !(komSett[tid] >= tall)) settKom(tid, tall, true);
        }, true);
      }
    }
  }
  function følgNyeKommentarer() {
    lesKomSett().then(() => {
      merkNyeKommentarer();
      let vent = 0;
      new MutationObserver(() => {
        clearTimeout(vent);
        vent = setTimeout(merkNyeKommentarer, 80);
      }).observe(document.getElementById('content') || document.body, { childList: true, subtree: true });
      // Åpnet i en annen fane: merket forsvinner her også
      api.storage.onChanged?.addListener((endret, område) => {
        if (område !== 'local' || !endret[KOMSETT]) return;
        komSett = { ...(endret[KOMSETT].newValue || {}), ...ulagret };
        merkNyeKommentarer();
      });
    }).catch(() => {});
  }
  // På torrentsiden til en av dine egne er kommentarene sett. Alle står i siden (de deles i sider av
  // et skript i nettleseren), så antallet er det samme som på kortet. De du har lagt ut anonymt,
  // kjennes igjen på at kortet deres er husket fra før.
  function kommentarerSett() {
    const tid = new URLSearchParams(location.search).get('id') || '';
    if (!/^\d+$/.test(tid)) return;
    const n = document.querySelectorAll('.comments h1.comment').length;
    const meg = megNavn().toLowerCase();
    const min = !!meg && opplaster().toLowerCase() === meg;
    lesKomSett().then((k) => {
      if ((min || tid in k) && !(k[tid] >= n)) settKom(tid, n, true);
    }).catch(() => {});
  }

  NBX.liste.push(
    { navn: 'Siste kommentarer som kort', sider: ['lastcomments'], kjør: kort },
    { navn: 'Kommentarer: bildet i hodet, kortere tid', sider: ['details', 'lastcomments'], kjør: kommentarer },
    { navn: 'Hurtigkommentaren i kommentarboksen', sider: ['details'], kjør: hurtigkommentar },
    { navn: 'Kommenter som «Uploader (anonymt)» på egne torrenter', sider: ['details'], kjør: () => kommenterSom().catch(() => {}) },
    { navn: 'Formatering og smilefjes i hurtigkommentaren', sider: ['details'], kjør: verktøylinje },
    { navn: 'Teksten fra hurtigkommentaren på den store kommentarsiden', sider: ['comment'], kjør: utkastInn },
    { navn: '«Svar» på kommentarene', sider: ['details', 'lastcomments'], kjør() { svarknapper(); svarFraAdresse(); } },
    { navn: 'Kommentarene på egne torrenter er sett', sider: ['details'], kjør: kommentarerSett },
    // Kortene lages av liste.js, som står etter denne fila: vent til alle har kjørt
    { navn: 'Nye kommentarer på egne torrenter', kjør() { if (NBX.side !== 'details') setTimeout(følgNyeKommentarer, 0); } },
  );
})();
