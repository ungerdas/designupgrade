// Designupgrade — søk med TMDB- og IMDb-id
// ---------------------------------------------------------------
// I søkefeltet for torrents (øverst på alle sider og på torrentlista) kan du skrive
//   tmdb:603            film eller serie (finnes begge, velger du)
//   tmdb:tv:243518      serie   (tmdb:film:603 er film)
//   en lenke fra themoviedb.org, f.eks. https://www.themoviedb.org/tv/243518-spillet
//   tt30858486 eller en lenke fra imdb.com
// TMDB-id-en gjøres om til IMDb-id hos TMDB (krever TMDB-nøkkel), og siden søkes med
// sitt eget «IMDb ID»-felt. Har tittelen ingen IMDb-id, søkes det på navnet i stedet.
// I det avanserte søket på torrentlista står et «TMDB ID»-felt der «IMDb Rating» var.
// Søkeboksen på torrentlista er ett panel i samme stil som karusellen og kortene
// (søkefeltet øverst, kategoriene som knapper, det avanserte søket bak «Flere filtre»),
// og julekalenderen over den får samme stil.

(() => {
  'use strict';
  const NBX = (globalThis.NBX = globalThis.NBX || { liste: [] });
  const api = globalThis.browser ?? globalThis.chrome;

  // 3.24.0 og 3.25.0 husket de siste søkene. Det er tatt bort, og søkene som ble lagret, slettes her.
  try { localStorage.removeItem('nbx-siste-sok'); } catch { /* lagring utilgjengelig */ }

  const TYPE = { movie: 'movie', film: 'movie', tv: 'tv', serie: 'tv', series: 'tv' };
  const TYPENAVN = { movie: 'film', tv: 'serie' };

  // «tmdb:603», «tmdb:tv:243518», «tmdb serie 243518» eller en TMDB-lenke
  // → { kind: 'movie' | 'tv' | '' (ukjent), id }. utenPrefiks: «603» og «tv/243518» holder.
  function tmdbFra(tekst, utenPrefiks = false) {
    const s = String(tekst || '').trim();
    let m = s.match(/themoviedb\.org\/(movie|tv)\/(\d{1,9})/i);
    if (m) return { kind: m[1].toLowerCase(), id: m[2] };
    const type = '(?:(movie|film|tv|serie|series)\\s*[:/\\s]\\s*)?(\\d{1,9})$';
    m = s.match(new RegExp((utenPrefiks ? '^(?:tmdb\\s*[:=\\s]\\s*)?' : '^tmdb\\s*[:=\\s]\\s*') + type, 'i'));
    return m ? { kind: m[1] ? TYPE[m[1].toLowerCase()] : '', id: m[2] } : null;
  }

  // «tt30858486», «imdb:tt30858486» eller en IMDb-lenke → 'tt30858486'
  function imdbFra(tekst) {
    const s = String(tekst || '').trim();
    const m = s.match(/^(?:imdb\s*[:=\s]\s*)?(tt\d{7,9})\/?$/i) || s.match(/imdb\.com\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?title\/(tt\d{7,9})/i);
    return m ? m[1].toLowerCase() : null;
  }

  // Torrentsøket: skjemaet i sidemenyen (id «Torrents»), søkefeltet øverst på forsiden når det
  // søker i torrenter (forside.js) og søket på torrentlista. Ønsker, forum og medlemmer røres ikke.
  const erTorrentsøk = (form) => form.id === 'Torrents'
    || (form.classList.contains('nbx-fs-sok') && form.dataset.omfang === 'torrent')
    || (NBX.side === 'browse' && !!form.querySelector('input[name="imdbsearch"]'));

  // Adressen til søket. Skjemaet på torrentlista tar med alt du har valgt der
  // (kategorier, døde osv.); søket øverst sender bare søket.
  function adresse(form, { imdb = '', search = '' }) {
    const p = form.querySelector('input[name="imdbsearch"]') ? new URLSearchParams(new FormData(form)) : new URLSearchParams();
    p.set('search', search);
    p.set('imdbsearch', imdb);
    return '/browse.php?' + p.toString();
  }

  // ---------- Liten boks under søkefeltet (melding eller valg) ----------
  let boks = null;
  let lukkTid = 0;
  function lukk() {
    clearTimeout(lukkTid);
    if (boks) { boks.remove(); boks = null; }
  }
  function vis(anker, ...innhold) {
    lukk();
    boks = document.createElement('div');
    boks.className = 'nbx-idsok';
    boks.setAttribute('role', 'status');
    boks.append(...innhold);
    document.body.append(boks);
    const r = anker.getBoundingClientRect();
    const venstre = Math.max(8, Math.min(r.left, document.documentElement.clientWidth - boks.offsetWidth - 8));
    boks.style.left = venstre + scrollX + 'px';
    boks.style.top = r.bottom + scrollY + 6 + 'px';
    return boks;
  }
  function melding(anker, tekst, feil = false) {
    const b = vis(anker, tekst);
    if (feil) {
      b.classList.add('nbx-idsok-feil');
      lukkTid = setTimeout(lukk, 9000);
      anker.addEventListener('input', lukk, { once: true });
    }
  }

  // ---------- Søket ----------
  function gå(form, t, beholdSøk) {
    lukk();
    const søk = beholdSøk ? form.querySelector('input[name="search"]')?.value.trim() || '' : '';
    location.href = t.imdb ? adresse(form, { imdb: t.imdb, search: søk }) : adresse(form, { search: t.title });
  }

  async function slåOpp(form, ref, anker, beholdSøk) {
    melding(anker, 'Slår opp hos TMDB …');
    let svar = null;
    try { svar = await api.runtime.sendMessage({ type: 'tmdb-id', kind: ref.kind, id: ref.id }); } catch { svar = null; }
    if (!svar) return melding(anker, 'Fikk ikke svar fra Designupgrade. Last siden på nytt og prøv igjen.', true);
    if (svar.source === 'nokey') return melding(anker, 'Søk med TMDB-id krever en TMDB-nøkkel. Legg den inn i Designupgrade-popupen.', true);
    if (svar.source === 'badkey') return melding(anker, 'TMDB godtok ikke nøkkelen. Sjekk den i Designupgrade-popupen.', true);
    const treff = svar.treff || [];
    if (!treff.length) {
      const hva = ref.kind ? TYPENAVN[ref.kind] : 'film eller serie';
      return melding(anker, svar.error ? 'Fikk ikke kontakt med TMDB. Prøv igjen.' : `TMDB har ingen ${hva} med id ${ref.id}.`, true);
    }
    if (treff.length === 1) return gå(form, treff[0], beholdSøk);
    // Film og serie har hver sin nummerserie, så samme id kan være begge deler
    const tekst = document.createElement('div');
    tekst.textContent = `TMDB-id ${ref.id} er både en film og en serie:`;
    const knapper = treff.map((t) => {
      const k = document.createElement('button');
      k.type = 'button';
      k.textContent = `${t.kind === 'tv' ? 'Serie' : 'Film'}: ${t.title}${t.year ? ` (${t.year})` : ''}`;
      k.addEventListener('click', () => gå(form, t, beholdSøk));
      return k;
    });
    vis(anker, tekst, ...knapper);
    knapper[0].focus();
  }

  function påSend(e) {
    const form = e.target;
    if (!(form instanceof HTMLFormElement) || !erTorrentsøk(form)) return;
    const felt = form.querySelector('input[name="search"]');
    const tekst = felt ? felt.value : '';
    const imdb = imdbFra(tekst);
    let ref = imdb ? null : tmdbFra(tekst);
    let anker = felt;
    let beholdSøk = false;
    if (!imdb && !ref) {
      // TMDB-feltet i det avanserte søket. Teksten i søkefeltet beholdes da, som med IMDb ID.
      const tmdbFelt = form.querySelector('input.nbx-tmdb-felt');
      if (!tmdbFelt || !tmdbFelt.value.trim()) return;
      e.preventDefault();
      ref = tmdbFra(tmdbFelt.value, true);
      if (!ref) return melding(tmdbFelt, 'Skriv en TMDB-id (f.eks. 603 eller tv/243518) eller lim inn en lenke fra themoviedb.org.', true);
      anker = tmdbFelt;
      beholdSøk = true;
    }
    e.preventDefault();
    if (imdb) {
      location.href = adresse(form, { imdb });
      return;
    }
    slåOpp(form, ref, anker, beholdSøk);
  }

  // «TMDB ID» ved siden av «IMDb ID» i det avanserte søket, der «IMDb Rating» (fra/til)
  // sto. Feltet har ikke navn, så det sendes aldri til siden; det gjøres om til IMDb-id
  // når du søker. Ratingboksen fjernes helt (ikke bare skjules), så et filter fra
  // adressen ikke sendes med usynlig neste gang.
  function tmdbBoks() {
    const imdbBoks = document.querySelector('#content form input[name="imdbsearch"]')?.closest('.adva_box');
    if (!imdbBoks || imdbBoks.parentElement.querySelector('.nbx-tmdb-boks')) return;
    imdbBoks.parentElement.querySelector('select[name="imdb_from"]')?.closest('.adva_box')?.remove();
    const ny = document.createElement('div');
    ny.className = 'adva_box nbx-tmdb-boks';
    const inp = document.createElement('input');
    inp.type = 'text';
    inp.className = 'nbx-tmdb-felt';
    inp.placeholder = 'Lenke eller id';
    inp.title = 'TMDB-id (f.eks. 603 eller tv/243518) eller lenke fra themoviedb.org. Gjøres om til IMDb-id når du søker.';
    inp.autocomplete = 'off';
    inp.spellcheck = false;
    ny.append('TMDB ID', document.createElement('br'), inp);
    imdbBoks.after(ny);
  }

  // ---------- Søkeboksen på torrentlista som ett panel ----------
  // Samme bredde, ramme og knapper som kortene og karusellen (sok.css): søkefeltet
  // øverst, kategoriene som knapper under og sidens «Avansert søk» bak «Flere filtre».
  // Sidens eget skjema og egen kode brukes som før (feltnavn, underkategoriene og valget
  // som huskes i en informasjonskapsel); her legges bare klasser og to knapper til.
  // Ikke på telefon: der har mobil.js sin egen «Filtre»-knapp (CSS-en gjelder ikke der).
  const NØYTRAL = { incldead: '1', fullsearch: '0', scenerelease: '0' }; // sidens standardvalg
  const påPC = () => document.documentElement.classList.contains('nbx-on') && !document.documentElement.classList.contains('nbx-mobil');

  // Hvor mange av filtrene bak «Flere filtre» som er i bruk (tallet på knappen)
  function antallFiltre(form) {
    let n = form.querySelectorAll(':scope > div.searchbox.advanced input[type="checkbox"]:checked, :is(#codec_boxes, #medium_boxes, #kvalitet_boxes) input[type="checkbox"]:checked').length;
    for (const s of form.querySelectorAll(':scope > div.searchbox.advanced select')) if (s.name in NØYTRAL && s.value !== NØYTRAL[s.name]) n++;
    for (const t of form.querySelectorAll(':scope > div.searchbox.advanced input[type="text"]')) if (t.value.trim()) n++;
    return n;
  }

  function svgIkon(...deler) {
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    for (const [tag, attr] of deler) {
      const el = document.createElementNS(NS, tag);
      for (const [k, v] of Object.entries(attr)) el.setAttribute(k, v);
      svg.append(el);
    }
    return svg;
  }

  // Firefox kjører skriptene på nytt i åpne faner når utvidelsen lastes inn på nytt eller
  // oppdateres. Panelet er da allerede laget, men knappene til den gamle kopien virker ikke
  // lenger, så den nye kopien lager dem på nytt. Merket sørger for at bare den nyeste kopien
  // svarer på klikk, om den gamle likevel skulle leve.
  const EIER = Math.random().toString(36).slice(2);

  function søkepanel() {
    const tittel = document.querySelector('#content > h1.searchbox');
    const form = tittel?.nextElementSibling;
    const rad = form?.querySelector(':scope > div.searchbox.searchstr');
    if (form?.tagName !== 'FORM' || !rad) return;
    form.dataset.nbxEier = EIER;
    form.classList.add('nbx-sokepanel');
    tittel.classList.add('nbx-sokepanel-tittel');
    // Delene får egne klasser, så CSS-en ikke må gjette ut fra innholdet
    for (const del of form.querySelectorAll(':scope > div.searchbox:not(.searchstr)')) {
      if (del.querySelector('#kategori_boxes')) del.classList.add('nbx-sp-kategorier');
      else if (del.querySelector('.adva_boxes.fl')) del.classList.add('nbx-sp-fl');
      else if (del.querySelector(':scope > span.cat_cbox')) del.classList.add('nbx-sp-sjangre');
      else if (del.querySelector('select, input[type="text"]')) del.classList.add('nbx-sp-felter');
    }

    // «Søk:» foran feltet trengs ikke i panelet (feltet har forklaring og forstørrelsesglass)
    for (const n of [...rad.childNodes]) {
      if (n.nodeType !== Node.TEXT_NODE || !n.textContent.trim()) continue;
      const etikett = document.createElement('span');
      etikett.className = 'nbx-sp-etikett';
      n.replaceWith(etikett);
      etikett.append(n);
    }
    const felt = rad.querySelector('input[name="search"]');
    const send = rad.querySelector('input[type="submit"]');
    if (felt && !felt.placeholder) felt.placeholder = 'Søk etter tittel eller release, eller lim inn en lenke fra IMDb eller TMDB';
    if (send && send.value === 'Søk!') send.value = 'Søk';

    // Kategoriene, underkategoriene, sjangrene og freeleech som knapper: et klikk slår
    // sidens egen avkrysningsboks av og på (så underkategoriene vises som før), og du
    // søker med «Søk». Ctrl-, Shift- og Cmd-klikk på navnet åpner sidens lenke som før.
    // Avkrysningsboksen er usynlig, men kan fortsatt nås med Tab og slås av og på med mellomrom.
    for (const a of form.querySelectorAll('span.cat_cbox > a, .adva_boxes.fl .adva_box > a')) a.tabIndex = -1;
    form.addEventListener('click', (e) => {
      if (form.dataset.nbxEier !== EIER || !påPC()) return;
      const knapp = e.target.closest('span.cat_cbox, .adva_boxes.fl .adva_box');
      const kryss = knapp?.querySelector('input[type="checkbox"]');
      if (!kryss || e.target === kryss) return;
      if (e.target.closest('a') && (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey)) return;
      e.preventDefault();
      kryss.click();
    });

    // «Flere filtre» viser og skjuler sidens avanserte søk (lenken i overskriften, som
    // også husker valget). Tallet viser hvor mange av filtrene der som er i bruk.
    const lenke = document.getElementById('advanced_link');
    const avansert = [...form.querySelectorAll(':scope > div.searchbox.advanced')];
    if (lenke && avansert.length) {
      for (const gammel of rad.querySelectorAll(':scope > .nbx-sp-filtre')) gammel.remove();
      const fk = document.createElement('button');
      fk.type = 'button';
      fk.className = 'nbx-sp-filtre';
      fk.setAttribute('aria-expanded', 'false');
      const tall = document.createElement('b');
      fk.append(
        svgIkon(['path', { d: 'M3 6h11M18 6h3M3 12h3M10 12h11M3 18h13M20 18h1' }], ['circle', { cx: '16', cy: '6', r: '2' }], ['circle', { cx: '8', cy: '12', r: '2' }], ['circle', { cx: '18', cy: '18', r: '2' }]),
        'Flere filtre',
        tall,
      );
      rad.insertBefore(fk, send || null);
      const åpen = () => avansert.some((el) => el.style.display !== 'none' && getComputedStyle(el).display !== 'none');
      const oppdater = () => {
        fk.setAttribute('aria-expanded', String(åpen()));
        const n = antallFiltre(form);
        tall.textContent = n ? String(n) : '';
        fk.title = n ? `${n} filter er i bruk` : '';
      };
      fk.addEventListener('click', () => { lenke.click(); oppdater(); });
      form.addEventListener('change', oppdater);
      form.addEventListener('input', oppdater);
      // Siden skjuler det avanserte søket selv når den er klar (om det ikke er valgt)
      new MutationObserver(oppdater).observe(avansert[0], { attributes: true, attributeFilter: ['style'] });
      oppdater();
    }

    // Lenkene fra overskriften står til høyre for kategoriene, siden overskriften er skjult i
    // panelet: «Fjern Ny-tag» (bare når det er nye torrenter siden sist) og «Vis alle torrents».
    // «Fjern Ny-tag» trykker på sidens egen lenke, så sidens kode gjør jobben som før.
    const kat = form.querySelector('#kategori_boxes');
    if (!kat) return;
    for (const gammel of kat.querySelectorAll(':scope > :is(.nbx-sp-alle, .nbx-sp-nytag)')) gammel.remove();
    const nyTag = tittel.querySelector('#lb_link');
    if (nyTag) {
      const fjern = document.createElement('a');
      fjern.className = 'nbx-sp-lenke nbx-sp-nytag';
      fjern.href = '#';
      fjern.textContent = nyTag.textContent.trim() || 'Fjern Ny-tag';
      fjern.addEventListener('click', (e) => {
        e.preventDefault();
        if (form.dataset.nbxEier === EIER) nyTag.click();
      });
      kat.append(fjern);
    }
    const alle = tittel.querySelector('a[href*="all=1"]');
    if (alle) {
      const ny = document.createElement('a');
      ny.className = 'nbx-sp-lenke nbx-sp-alle';
      ny.href = alle.getAttribute('href');
      ny.textContent = 'Vis alle torrents';
      kat.append(ny);
    }
  }

  // «Fjern Ny-tag» (sidens lenke, også på mobil der overskriften vises): sidens kode skjuler
  // bare sine egne merker, så «Ny» på kortene (liste.js) og lenken i panelet fjernes her.
  function fjernNyTag() {
    const lenke = document.getElementById('lb_link');
    if (!lenke || lenke.dataset.nbxFulgt === EIER) return;
    lenke.dataset.nbxFulgt = EIER;
    lenke.addEventListener('click', () => {
      for (const el of document.querySelectorAll('.nbx-ny, .nbx-sp-nytag')) el.remove();
    });
  }

  // ---------- Julekalenderen øverst i samme stil ----------
  // Boksen med dagens luke (#details) blir et panel som søkeboksen (sok.css): lik bredde og
  // ramme, og tittelen er en rad med dagens luke ved siden av og en pil til høyre. Sidens
  // egen kode åpner og lukker den som før (og husker det); liste.js skjuler den med
  // «Skjul julekalenderen». Har boksen flere deler, blir hver tittel en egen rad.
  function julepanel() {
    const boks = document.getElementById('details');
    if (!boks) return;
    // Også når panelet er laget av en tidligere kopi av skriptet: pilen følges på nytt
    boks.classList.add('nbx-julepanel');
    for (const tittel of boks.querySelectorAll(':scope > ul > li.title')) {
      const lenke = tittel.querySelector(':scope > a.show_hide_item');
      const innhold = tittel.nextElementSibling?.matches('li.item') ? tittel.nextElementSibling : null;
      if (!lenke || !innhold) continue;
      // Dagens luke ved siden av tittelen («9. Desember · To romantiske julekomedier»). Den står
      // i et data-felt og vises med CSS, for sidens kode skriver over det som står inni lenken.
      const midt = innhold.querySelector('div[style*="center"]');
      const dato = midt?.querySelector('span[style*="700"]')?.textContent.trim();
      const overskrift = midt?.querySelector('span[style*="font-size"]')?.textContent.trim();
      if (tittel.classList.contains('nbx-julekalender') && (dato || overskrift)) lenke.dataset.nbxLuke = [dato, overskrift].filter(Boolean).join(' · ');
      const oppdater = () => {
        const åpen = innhold.style.display !== 'none' && getComputedStyle(innhold).display !== 'none';
        tittel.classList.toggle('nbx-apen', åpen);
        lenke.setAttribute('aria-expanded', String(åpen));
      };
      new MutationObserver(oppdater).observe(innhold, { attributes: true, attributeFilter: ['style'] });
      oppdater();
    }
  }

  NBX.liste.push({
    navn: 'Søk med TMDB- og IMDb-id',
    kjør() {
      document.addEventListener('submit', påSend, true);
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape') lukk(); });
      document.addEventListener('pointerdown', (e) => { if (boks && !boks.contains(e.target)) lukk(); }, true);
      if (NBX.side === 'browse') {
        tmdbBoks();
        søkepanel();
        fjernNyTag();
        julepanel();
      }
    },
  });
})();
