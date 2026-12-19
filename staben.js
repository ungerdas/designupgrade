// Designupgrade — Staben (staff.php)
// ---------------------------------------------------------------
// Navnelistene på siden står to og to i små felt: navnet i det ene, og et rødt eller grønt
// bilde for pålogget og en PM-knapp (bilde) i det neste. Her blir hver person ett lite kort
// med en grønn prikk når personen er pålogget (grå ellers), navnet og en PM-knapp i temaets
// farger. PM-lenkene beholder sidens spørsmål («Trenger du å kontakte … personlig?»).
// Knappene for å kontakte staben og førstelinjesupporten får samme stil.

(() => {
  'use strict';
  const NBX = (globalThis.NBX = globalThis.NBX || { liste: [] });

  // PM-lenken blir en liten knapp med teksten «PM» i stedet for bildet
  function pmKnapp(a) {
    if (!a || a.classList.contains('nbx-pm')) return;
    a.classList.add('nbx-pm');
    a.title = 'Send melding';
    a.replaceChildren('PM');
  }

  // To og to <li> (navnet, så status og PM) blir én <li> per person
  function personer(ul) {
    if (ul.classList.contains('nbx-personer')) return;
    ul.classList.add('nbx-personer');
    const li = [...ul.children];
    const harNavn = (e) => !!e?.querySelector(':scope > a[href*="userdetails.php"]');
    for (let i = 0; i < li.length; i++) {
      if (!harNavn(li[i])) continue;
      const neste = li[i + 1] && !harNavn(li[i + 1]) ? li[i + 1] : null;
      const status = neste?.querySelector('img[src*="online.gif"], img[src*="offline.gif"]');
      const pm = neste?.querySelector('a[href*="sendmessage.php"]');
      const kort = li[i];
      kort.classList.add('nbx-person');
      if (status) {
        const på = /(^|\/)online\.gif/i.test(status.getAttribute('src') || '');
        kort.classList.add(på ? 'nbx-palogget' : 'nbx-avlogget');
        const prikk = document.createElement('span');
        prikk.className = 'nbx-prikk';
        prikk.title = på ? 'Pålogget' : 'Ikke pålogget';
        kort.prepend(prikk);
      }
      if (pm) {
        pmKnapp(pm);
        kort.append(pm);
      }
      if (neste) {
        neste.remove();
        i++;
      }
    }
  }

  // «KONTAKT STABEN» og «HJELP OG SUPPORT» (verdien er bare teksten på knappen)
  function knapper() {
    const valgt = document.querySelectorAll('#content input[type="submit"][value="KONTAKT STABEN"], #content input#supportmessbtn');
    for (const b of valgt) {
      b.classList.add('nbx-stabknapp');
      if (b.value === b.value.toUpperCase()) b.value = b.value.charAt(0) + b.value.slice(1).toLowerCase();
    }
  }

  NBX.liste.push({
    navn: 'Staben: personene som små kort',
    sider: ['staff'],
    kjør() {
      document.querySelectorAll('#content ul.userlist').forEach(personer);
      document.querySelectorAll('#content a[href*="sendmessage.php"]:has(> img[src*="button_pm"])').forEach(pmKnapp);
      knapper();
    },
  });
})();
