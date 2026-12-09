"""Henter den signerte .xpi-fila for en versjon som allerede er sendt inn til AMO.

Publiser (.github/workflows/publiser.yml) bruker den før en selvdistribuert versjon sendes
inn. Har en tidligere kjøring sendt inn versjonen, men gitt opp mens den ventet på
signeringen, kan den ikke sendes inn på nytt (AMO godtar ikke samme versjon to ganger).
Da hentes den signerte fila i stedet, og utgivelsen og updates.json lages som vanlig.

Bruk:  python3 tools/hent-signert.py <versjon> <mappe>

Nøklene leses fra WEB_EXT_API_KEY og WEB_EXT_API_SECRET (de samme som web-ext bruker).
Verken de eller noe som er laget av dem skrives ut, for loggen er offentlig.

Utgangskode:
  0  fila er hentet til <mappe>
  2  versjonen er ikke sendt inn ennå: send den inn som vanlig
  3  versjonen er sendt inn, men ikke godkjent (ennå)
  1  noe annet gikk galt
"""
import base64
import hashlib
import hmac
import json
import os
import pathlib
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid

API = 'https://addons.mozilla.org/api/v5'
ROT = pathlib.Path(__file__).resolve().parent.parent


def b64(data):
    return base64.urlsafe_b64encode(data).rstrip(b'=')


def jwt():
    """AMO vil ha en ny JWT for hvert kall: unik jti og kort levetid."""
    nå = int(time.time())
    hode = b64(json.dumps({'alg': 'HS256', 'typ': 'JWT'}).encode())
    innhold = b64(json.dumps({'iss': os.environ['WEB_EXT_API_KEY'], 'jti': uuid.uuid4().hex, 'iat': nå, 'exp': nå + 60}).encode())
    signatur = b64(hmac.new(os.environ['WEB_EXT_API_SECRET'].encode(), hode + b'.' + innhold, hashlib.sha256).digest())
    return (hode + b'.' + innhold + b'.' + signatur).decode()


def hent(url, api=True):
    hoder = {'Authorization': 'JWT ' + jwt(), 'User-Agent': 'designupgrade-publiser'}
    if api:
        hoder['Accept'] = 'application/json'
    with urllib.request.urlopen(urllib.request.Request(url, headers=hoder), timeout=120) as svar:
        return svar.read()


def main():
    if len(sys.argv) != 3:
        print(__doc__)
        return 1
    versjon, mappe = sys.argv[1], pathlib.Path(sys.argv[2])
    guid = json.loads((ROT / 'manifest.json').read_text(encoding='utf-8'))['browser_specific_settings']['gecko']['id']
    # Et versjonsnummer med punktum slås opp som versjonsnummer (uten punktum som id)
    adresse = f"{API}/addons/addon/{urllib.parse.quote(guid, safe='')}/versions/{urllib.parse.quote(versjon)}/"
    try:
        v = json.loads(hent(adresse))
    except urllib.error.HTTPError as e:
        if e.code == 404:
            print(f'Versjon {versjon} er ikke sendt inn til AMO ennå.')
            return 2
        print(f'::warning::AMO svarte {e.code} da versjon {versjon} ble slått opp.')
        return 1
    except (urllib.error.URLError, TimeoutError, ValueError) as e:
        print(f'::warning::Fikk ikke slått opp versjon {versjon} hos AMO ({type(e).__name__}).')
        return 1

    fil = v.get('file') or {}
    status = fil.get('status')
    if status != 'public' or not fil.get('url'):
        if status == 'disabled':
            print(f'::error::Versjon {versjon} er avvist eller slått av hos AMO. Øk versjonen i manifest.json og send inn på nytt.')
        else:
            hvorfor = 'venter fortsatt på godkjenning' if status == 'unreviewed' else f'har status «{status}»'
            print(f'::error::Versjon {versjon} er sendt inn til AMO, men {hvorfor}. '
                  'Kjør Publiser på nytt når den er godkjent (Actions → Publiser → Run workflow).')
        return 3

    try:
        data = hent(fil['url'], api=False)
    except (urllib.error.URLError, TimeoutError) as e:
        print(f'::error::Versjon {versjon} er signert, men fila kunne ikke lastes ned fra AMO ({type(e).__name__}).')
        return 1
    forventet = str(fil.get('hash') or '')
    if forventet.startswith('sha256:') and hashlib.sha256(data).hexdigest() != forventet.split(':', 1)[1]:
        print(f'::error::Den signerte fila for versjon {versjon} ble ikke lastet ned riktig (feil sjekksum).')
        return 1
    mappe.mkdir(parents=True, exist_ok=True)
    (mappe / f'designupgrade-{versjon}.xpi').write_bytes(data)
    print(f'::notice::Versjon {versjon} var allerede signert hos AMO, så den signerte fila er hentet derfra ({len(data)} byte).')
    return 0


if __name__ == '__main__':
    sys.exit(main())
