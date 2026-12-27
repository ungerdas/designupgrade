// Designupgrade — lenker til torrenter i innlegg og kommentarer
// ---------------------------------------------------------------
// 1) En lenke som bare er en adresse (…/details.php?id=123), vises med navnet på torrenten og en
//    liten plakat. Navnet leses fra torrentsiden første gang lenken kommer til syne, og huskes i
//    en måned: én side om gangen, med pause mellom, og er siden treg, ventes det til neste gang.
//    Er lenketeksten et releasenavn, trengs det ikke noe oppslag. Plakaten kommer fra TMDB, og
//    holder du musa over lenken, vises den stor med handlingen ved siden av (liste.js).
// 2) «Foreslå som ukas torrent» på torrentsiden (plakat.js) åpner tråden med #nbx-forslag=<id>.
//    Her åpnes svarboksen med lenken ferdig skrevet inn. Du sender innlegget selv.

(() => {
  'use strict';
  const NBX = (globalThis.NBX = globalThis.NBX || { liste: [] });
  const api = globalThis.browser ?? globalThis.chrome;

  const PAUSE = 900;     // mellom oppslagene
  const TREG = 4000;     // svarer siden så sent, stoppes oppslagene til neste sidevisning
  const MAKS = 30;       // oppslag per sidevisning
  const lag = (tag, klasse, ...barn) => {
    const e = document.createElement(tag);
    e.className = klasse;
    e.append(...barn);
    return e;
  };
  const rens = (s) => String(s || '').replace(/\s+/g, ' ').trim();

  // Torrent-id-en i en lenke, også når siden har lagt adressen i /redir.php?url=…
  function idFra(a) {
    let h = a.getAttribute('href') || '';
    try { h = decodeURIComponent(h); } catch { /* bruker den som den er */ }
    const m = h.match(/(?:^|[/=])details\.php\?(?:[^#\s]*?&)?id=(\d+)(?=$|&|#)/i);
    if (!m || (/^https?:/i.test(h) && !h.replace(/^https?:\/\/(www\.)?/i, '').startsWith(location.host.replace(/^www\./, '')))) return '';
    return m[1];
  }
  const erAdresse = (t) => /^(https?:\/\/)?[^\s]*details\.php\?[^\s]*$/i.test(t);
  // «The.Goonies.1985.NORDiC.1080p.BRRip.x264-MTS»: punktum mellom ordene, og år, sesong eller oppløsning
  const erRelease = (t) => t.length < 220 && (t.match(/\./g) || []).length >= 3
    && /[. ](?:(?:19|20)\d{2}|S\d{1,2}(?:E\d{1,3})*|\d{3,4}[pi])(?:[. ]|$)/i.test(t);

  // ---------- 1) Navn og plakat ----------
  function vis(a, tid, navn) {
    if (a.classList.contains('nbx-tlenke')) return;
    const bilde = lag('span', 'nbx-tl-plakat');
    const url = lag('span', 'nbx-tl-url', ...a.childNodes); // det som sto der, når utvidelsen er av
    a.classList.add('nbx-tlenke');
    a.append(bilde, lag('span', 'nbx-tl-navn', navn), url);
    if (!NBX.plakatFor?.(bilde, { tid, navn })) bilde.remove();
  }

  const kø = [];
  let jobber = false;
  let igjen = MAKS;
  // Navnet på torrenten. '' = finnes ikke lenger, null = fikk ikke svar
  async function hentNavn(tid) {
    const t0 = Date.now();
    try {
      const r = await fetch(`/details.php?id=${encodeURIComponent(tid)}`, { credentials: 'include' });
      const html = r.ok ? await r.text() : '';
      if (Date.now() - t0 > TREG) igjen = 0;
      const m = html.match(/<title>\s*Detaljer for torrent\s+([\s\S]*?)<\/title>/i);
      if (m) return rens(new DOMParser().parseFromString(m[1], 'text/html').body.textContent).replace(/^"|"$/g, '');
      if (/Ingen torrent med ID/i.test(html)) return '';
    } catch { /* ingen kontakt */ }
    igjen = 0; // utlogget, feil eller ingen kontakt: ikke prøv flere nå
    return null;
  }
  async function neste() {
    if (jobber) return;
    jobber = true;
    while (kø.length && igjen > 0) {
      const { tid, lenker } = kø.shift();
      igjen--;
      const navn = await hentNavn(tid);
      if (navn !== null) {
        api.storage.local.set({ [`n:${tid}`]: { t: Date.now(), n: navn } }).catch(() => {});
        if (navn) for (const a of lenker) vis(a, tid, navn);
      }
      if (kø.length) await new Promise((ok) => setTimeout(ok, PAUSE));
    }
    jobber = false;
  }

  NBX.liste.push({
    navn: 'Torrentlenker i innlegg med navn og plakat',
    sider: ['forums', 'details'],
    async kjør() {
      const { forumStil } = await api.storage.local.get({ forumStil: 'nytt' });
      if (NBX.side === 'forums' && forumStil === 'vanlig') return;
      const nakne = new Map(); // torrent-id → lenkene som bare er en adresse
      for (const a of document.querySelectorAll('.wrapcomment .comment a[href*="details.php"]')) {
        const tid = !a.closest('.sig') && !a.querySelector('img') && idFra(a);
        if (!tid) continue;
        const t = rens(a.textContent);
        if (erAdresse(t)) nakne.set(tid, [...(nakne.get(tid) || []), a]);
        else if (erRelease(t)) vis(a, tid, t);
      }
      if (!nakne.size) return;
      const kjent = await api.storage.local.get([...nakne.keys()].map((tid) => `n:${tid}`));
      const synlig = new IntersectionObserver((e) => {
        for (const x of e) {
          if (!x.isIntersecting) continue;
          const tid = idFra(x.target);
          const lenker = nakne.get(tid);
          if (!lenker) continue;
          nakne.delete(tid);
          for (const a of lenker) synlig.unobserve(a);
          kø.push({ tid, lenker });
        }
        neste();
      }, { rootMargin: '150px 0px' });
      for (const [tid, lenker] of nakne) {
        const k = kjent[`n:${tid}`];
        if (k?.n) for (const a of lenker) vis(a, tid, k.n);
        else if (!k) for (const a of lenker) synlig.observe(a);
      }
    },
  });

  // ---------- 2) Forslag til ukas torrent ----------
  NBX.liste.push({
    navn: 'Forslag til ukas torrent i svarboksen',
    sider: ['forums'],
    async kjør() {
      const tid = (location.hash.match(/^#nbx-forslag=(\d+)$/) || [])[1];
      if (!tid) return;
      history.replaceState(null, '', location.pathname + location.search); // ikke på nytt når siden lastes om
      const felt = document.querySelector('.quickreply textarea[name="body"]');
      const boks = felt?.closest('.quickreply');
      if (!felt || felt.value.trim()) return;
      const navn = (await api.storage.local.get(`n:${tid}`))[`n:${tid}`]?.n;
      // Svarboksen er lukket til du trykker på overskriften
      if (getComputedStyle(boks).display === 'none') document.querySelector('h1.showquickreply')?.click();
      await new Promise((ok) => setTimeout(ok, 450));
      if (getComputedStyle(boks).display === 'none') boks.style.display = 'block';
      const adresse = `${location.origin}/details.php?id=${tid}`;
      felt.value = `${navn ? `[URL=${adresse}]${navn}[/URL]` : adresse}\n\n`;
      const før = [...document.querySelectorAll('.forumposts h1.comment')]
        .find((h) => [...(h.nextElementSibling?.querySelectorAll('.comment a[href*="details.php"]') || [])].some((a) => idFra(a) === tid));
      const hint = lag('p', 'nbx-forslag-hint', før
        ? 'Den er foreslått før. Trykk heller Liker på det innlegget: '
        : 'Skriv gjerne hvorfor den er verdt å se, og trykk Send.');
      if (før) {
        const til = lag('a', '', 'vis innlegget');
        til.href = `#${før.id}`;
        hint.append(til);
      }
      felt.before(hint);
      felt.dispatchEvent(new Event('input', { bubbles: true }));
      felt.focus({ preventScroll: true });
      felt.setSelectionRange(felt.value.length, felt.value.length);
      boks.scrollIntoView({ block: 'center' });
    },
  });
})();
