# Designupgrade

Små designjusteringer i Firefox. Torrentsiden får plakat, handling og sjangre fra TMDB (står det en TMDB-lenke i beskrivelsen, brukes den, og enkeltepisoder får også episodens tittel, sendedato og handling), og torrentlistene får kortvisning med plakater og flagg for lyd og nordiske undertekster, et grønt merke på torrenter du allerede har i klienten, et tydelig merke og farge på torrenter med freeleech, og antall seedere i farge etter hvor mange det er (rødt, oransje eller grønt). Musikk får cover, sporliste og sjangre fra Deezer eller MusicBrainz, og lydbøker og e-bøker får omslag og omtale fra Nasjonalbiblioteket (lydbøker også oppleser). Podkaster får omslag, utgiver og sjanger fra Apple Podcasts (eller PodMe, for podkaster som bare finnes der), og enkeltepisoder også episodens tittel, dato, lengde og beskrivelse. Spill får cover, omtale, stikkord og utgiver fra Steam-butikken (står det en Steam-lenke i beskrivelsen, brukes den). Topp 10 og alternativene på torrentsiden får samme kortvisning, og hele siden kan få mørk modus (basert på tavi206 sitt tema). I forumet står Siter, Liker, Rediger og de andre handlingene som små knapper i innleggshodet, i stedet for i klammer. På telefon (f.eks. Orion på iPhone) får siden en egen mobilvisning med menyen bak en knapp. Svarer serveren med en feil (500, 502, 503 …), vises en ryddig feilside. På sider som bare viser noe, prøver den igjen av seg selv, og feiler en knapp, kan du gå rett tilbake. Utvidelsen er skånsom mot serveren: språkene hentes bare for torrenter som vises, én om gangen, og det som er slått opp, huskes i nettleseren (også at en torrent mangler MediaInfo), så ingenting hentes på nytt hver gang siden lastes. Øverst på torrentlista viser en karusell filmene og seriene som er mest nedlastet den siste uka, med bakgrunnsbilde, plakat og handling fra TMDB (ikke på mobil, der tar den for mye plass). Julekalenderen, karusellen og søkeboksen står i paneler med samme bredde som lista, og julekalenderen og karusellen kan skjules i popupen. Alt kan skrus av med ett klikk.

Søkeboksen er samlet i ett panel: kategoriene er knapper, og de avanserte valgene ligger bak «Flere filtre», som viser hvor mange filtre som er valgt. I søkefeltet kan du også søke med TMDB-id: skriv `tmdb:603`, `tmdb:tv:243518` eller lim inn en lenke fra themoviedb.org. Id-en gjøres om til IMDb-id, og siden søkes med den. Er id-en både en film og en serie, velger du. I det avanserte søket er «IMDb Rating» byttet ut med et TMDB-felt. En IMDb-id eller IMDb-lenke i søkefeltet går rett til IMDb-søket.

## Installere

1. Last ned `designupgrade-….xpi` fra [siste utgivelse](https://github.com/ungerdas/designupgrade/releases/latest) og dra fila inn i Firefox (142 eller nyere, PC).
2. Hent en gratis API-nøkkel på [themoviedb.org](https://www.themoviedb.org/settings/api), klikk på D+-ikonet og lim den inn.

Fra og med versjon 3.11.0 oppdaterer Firefox utvidelsen av seg selv når det kommer en ny versjon (Firefox sjekker én gang i døgnet).

## Personvern

Tittel, år, IMDb-id og TMDB-id sendes til The Movie Database for å finne riktig plakat og handling, og for å gjøre en TMDB-id om til IMDb-id når du søker. For musikk sendes artist og albumtittel til Deezer, og til MusicBrainz når Deezer ikke har albumet. For lydbøker og e-bøker sendes forfatter og tittel til Nasjonalbiblioteket, og for spill sendes tittelen fra releasenavnet (eller Steam-id-en fra en Steam-lenke i beskrivelsen) til Steam-butikken. For podkaster sendes podkastens navn fra releasenavnet til Apples podkastsøk (iTunes), og på torrentsiden også Apples id for podkasten, for å finne episoden og podkastens beskrivelse. Finnes ikke podkasten hos Apple, slås navnet opp hos PodMe, og på torrentsiden hentes podkastens side der for å finne episoden. Ingenting sendes til utvikleren, og det er ingen sporing.

---

This product uses the TMDB API but is not endorsed or certified by TMDB.
