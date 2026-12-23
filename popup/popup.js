const api = globalThis.browser ?? globalThis.chrome;
const $ = (id) => document.getElementById(id);
const msg = (text, cls = '') => { $('msg').textContent = text; $('msg').className = cls; };

const box = $('enabled');
const VALG = { kortStr: 'normal', forumStil: 'nytt', forsideStil: 'nytt' };
const skjulBokser = [...document.querySelectorAll('input[name="skjulSprak"]')];
api.storage.local.get({ enabled: true, morktTema: false, morkModus: '', skjulSprak: [], skjulJulekalender: false, skjulKarusell: false, tmdbKey: '', ...VALG }).then((v) => {
  const { enabled, tmdbKey } = v;
  box.checked = enabled;
  skjulBokser.forEach((b) => { b.checked = (v.skjulSprak || []).includes(b.value); });
  $('skjulJulekalender').checked = !!v.skjulJulekalender;
  $('skjulKarusell').checked = !!v.skjulKarusell;
  // Mørk modus: Av, Mørk eller Enda mørkere (eldre innstillinger har bare morktTema)
  const modus = v.morktTema ? (v.morkModus === 'morkere' ? 'morkere' : 'mork') : 'av';
  document.querySelectorAll('input[name="morkModus"]').forEach((r) => { r.checked = r.value === modus; });
  for (const navn of Object.keys(VALG)) {
    document.querySelectorAll(`input[name="${navn}"]`).forEach((r) => { r.checked = r.value === v[navn]; });
  }
  $('key').value = tmdbKey;
  if (tmdbKey) msg('Nøkkel er lagret.', 'ok');
});
box.addEventListener('change', () => api.storage.local.set({ enabled: box.checked }));
// Firefox gir ikke nye vertstillatelser ved oppdatering: knappen vises bare når de mangler
const TILGANG = { origins: ['https://api.deezer.com/*', 'https://musicbrainz.org/*', 'https://api.nb.no/*', 'https://store.steampowered.com/*', 'https://api.steampowered.com/*', 'https://itunes.apple.com/*', 'https://podcasts.apple.com/*', 'https://api.podme.com/*', 'https://podme.com/*', 'https://podimo.com/*'] };
api.permissions.contains(TILGANG).then((ok) => { $('tilgang').hidden = ok; }).catch(() => {});
$('gi-tilgang').addEventListener('click', () => {
  api.permissions.request(TILGANG).then((ok) => { if (ok) $('tilgang').hidden = true; }).catch(() => {});
});
document.querySelectorAll('input[name="morkModus"]').forEach((r) => r.addEventListener('change', () => {
  api.storage.local.set({ morkModus: r.value, morktTema: r.value !== 'av' });
}));
for (const navn of Object.keys(VALG)) {
  document.querySelectorAll(`input[name="${navn}"]`).forEach((r) => r.addEventListener('change', () => api.storage.local.set({ [navn]: r.value })));
}
$('ver').textContent = 'v' + api.runtime.getManifest().version;

$('save').addEventListener('click', async () => {
  const key = $('key').value.trim();
  if (!key) {
    await api.storage.local.set({ tmdbKey: '' });
    msg('Nøkkel fjernet. Plakater og handling vises ikke.');
    return;
  }
  msg('Tester nøkkelen …');
  const r = await api.runtime.sendMessage({ type: 'tmdb-test', key }).catch(() => null);
  if (r && r.ok) {
    await api.storage.local.set({ tmdbKey: key });
    msg('Nøkkelen virker og er lagret.', 'ok');
  } else {
    msg(r && r.status === 401 ? 'TMDB godtok ikke nøkkelen.' : 'Fikk ikke kontakt med TMDB. Prøv igjen.', 'bad');
  }
});

$('clear').addEventListener('click', async () => {
  const r = await api.runtime.sendMessage({ type: 'tom-buffer' }).catch(() => null);
  msg(r ? `Tømte ${r.removed} lagrede oppslag.` : 'Klarte ikke å tømme.', r ? 'ok' : 'bad');
});
// Skjul torrenter: lagres som liste, f.eks. ['da']
skjulBokser.forEach((b) => b.addEventListener('change', () => {
  api.storage.local.set({ skjulSprak: skjulBokser.filter((x) => x.checked).map((x) => x.value) });
}));
// Julekalenderen øverst på torrentlista
$('skjulJulekalender').addEventListener('change', (e) => api.storage.local.set({ skjulJulekalender: e.target.checked }));
// Karusellen øverst på torrentlista
$('skjulKarusell').addEventListener('change', (e) => api.storage.local.set({ skjulKarusell: e.target.checked }));

// Ny versjon (bare Chrome, som ikke oppdaterer utvidelsen selv). Bakgrunnen sjekker én gang i
// døgnet og husker svaret i «nyVersjon».
function nyereVersjon(a, b) {
  const x = String(a).split('.').map(Number);
  const y = String(b).split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] || 0) - (y[i] || 0);
    if (d) return d > 0;
  }
  return false;
}
api.storage.local.get({ nyVersjon: null }).then(({ nyVersjon: n }) => {
  if (!n?.versjon || !nyereVersjon(n.versjon, api.runtime.getManifest().version)) return;
  $('ny-ver').textContent = 'v' + n.versjon;
  if (n.lenke) $('ny-last-ned').href = n.lenke;
  $('ny-versjon').hidden = false;
}).catch(() => {});
$('ny-utvidelser').addEventListener('click', () => { api.tabs.create({ url: 'chrome://extensions/' }).catch(() => {}); });
