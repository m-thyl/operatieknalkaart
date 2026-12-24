# Operatie Knalkaart 2027 — Bewijsstuk D

Update voor de bestaande Worker **operatieknalkaart** en het domein **operatieknalkaart.finchlabs.eu**. De bestaande dossiercode SMOKKEL27, A/B/C, YouTube-embed (bizmJ3C16qw), fallbacklink en huisstijl blijven behouden.

## Nieuw

- Bewijsstuk D verschijnt onder C na geldige dossiertoegang.
- Gedeeld medeplichtigenregister: codenaam, verklaring, optionele nieuwjaarswens, optioneel land en plaats, optionele stem.
- Teller van ingediende registraties (niet unieke mensen), stemuitslag, schematisch operatiegebied. Voor een vooraf gedefinieerde lijst Nederlandse en Belgische plaatsen worden kaartpunten getoond. Andere ingevoerde plaatsen blijven zichtbaar in de lijst. Geen GPS, externe kaarten of geocoding.
- Eén bewerkbare registratie per browser (willekeurige lokale UUID), drie reacties per verklaring om uit te kiezen; één reactie per geregistreerde browser per verklaring.
- Geen voorbeeldregistraties, accounts, externe lettertypes of nieuwe externe diensten. De database begint leeg.
- Moderatie in het Cloudflare-dashboard (zie hieronder).

## 1. Maak de database (eenmalig)

1. Log in bij Cloudflare.
2. Open **Storage & databases → D1 SQL database → Create database**.
3. Maak database `knalkaart-register` aan. Kies desgewenst een Europese locatiehint.
4. Kopieer de **Database ID** (UUID).
5. Open **Console** van de database. Voer de SQL in `schema.sql` uit. Als de console meerdere statements niet tegelijk verwerkt, voer de vier CREATE-statements één voor één uit. Dit maakt twee tabellen en twee indexen.
6. Controleer:
   ```sql
   SELECT name FROM sqlite_master WHERE type='table' AND name IN ('declarations','reactions');
   ```
   Er moeten twee tabelnamen verschijnen.

Alternatief via Terminal vanaf de projectmap (met Node.js en toegang tot je Cloudflare-account):

```sh
npx wrangler login
npx wrangler d1 create knalkaart-register
# Kopieer de geretourneerde database-ID in wrangler.jsonc
npx wrangler d1 execute knalkaart-register --remote --file=./schema.sql
```

Gebruik óf de dashboardmethode óf de CLI-methode voor de aanmaak; maak geen tweede database.

## 2. Vul je database-ID in

Open `wrangler.jsonc` in een teksteditor. Vervang uitsluitend:

```json
"database_id": "VUL_HIER_JE_D1_DATABASE_ID_IN"
```

door de UUID die Cloudflare geeft. Laat de binding `DB` en Workernaam `operatieknalkaart` staan. De database-ID is een identifier, geen wachtwoord. De API-token van je Cloudflare-account hoeft niet in GitHub of broncode.

## 3. Upload naar je bestaande GitHub-repository

Open https://github.com/m-thyl/operatieknalkaart. Maak eerst zo nodig een kopie van je oude index.html (GitHub bewaart ook de commitgeschiedenis).

Upload de **inhoud** van de uitgepakte ZIP in één commit, in de root van de bestaande main-branch. De mappenstructuur moet zo zijn:

```
operatieknalkaart/
├── public/
│   ├── index.html
│   ├── register.css
│   └── register.js
├── worker.mjs
├── wrangler.jsonc
├── schema.sql
├── test.mjs
└── README.md
```

Je oude index.html in de root mag tijdelijk blijven staan. Cloudflare serveert voortaan uitsluitend de map public/; het oude rootbestand is dan niet actief. Upload niet een extra omsluitende projectmap.

## 4. Deploy via Cloudflare Workers Builds

Je bestaande GitHub-verbinding hoeft niet te veranderen. In Workers & Pages → operatieknalkaart → Settings → Builds:

- Root/path: /
- Build command: leeg (geen frontend-build nodig)
- Deploy command: npx wrangler deploy
- Preview builds: voor dit kleine project desgewenst uit, zodat een preview niet dezelfde productiedatabase gebruikt.

Controleer de nieuwe deployment in Builds/Deployments. Als de build mislukt door een ontoereikende buildtoken, controleer de Worker- en D1-rechten van de bestaande Cloudflare-buildtoken; zet geen geheime tokens in de repository. In Settings → Bindings moet D1 binding **DB** naar knalkaart-register verwijzen. Controleer ook Settings → Domains & Routes: je bestaande domein operatieknalkaart.finchlabs.eu moet behouden zijn. Als de bestaande custom domain-koppeling na deployment ontbreekt, voeg hem opnieuw toe aan deze Worker (niet een tweede Worker).

## 5. Controleer de live site

1. Open je vaste QR-domein. Foute code geeft nog steeds ongeautoriseerde toegang.
2. Voer SMOKKEL27 in. A/B/C moeten aanwezig zijn, D is nieuw.
3. Open C en test de opname. De bestaande YouTube-URL blijft ongewijzigd.
4. Open D: aanvankelijk nul registraties, geen vooringevulde voorbeeldberichten.
5. Registreer een testcodenaam, een fictieve verklaring en optionele plaats.
6. Open de pagina in een incognitovenster, voer de code in, open D. De eerste verklaring moet zichtbaar zijn.
7. Registreer een tweede testcodenaam en reageer op de eerste.
8. Test het sluiten van C, D en het dossier. Verwijder vervolgens beide testverklaringen via de dashboardconsole (zie hieronder).

Wanneer D niet kan worden geladen, controleer eerst de D1-binding en of schema.sql daadwerkelijk op de **remote** database is uitgevoerd. C blijft beschikbaar wanneer D niet bereikbaar is.

## Moderatie

In de console van de D1-database:

```sql
SELECT id,codename,message,wish,city,country FROM declarations ORDER BY updated_at DESC;
```

Verwijder uitsluitend het gewenste bericht aan de hand van de ID die je zojuist hebt gecontroleerd:

```sql
DELETE FROM declarations WHERE id = 123;
```

Vervang 123 door de werkelijke ID. De reacties bij de verklaring worden door de gekoppelde foreign key mee verwijderd. Verwijderen is definitief in de actieve database. Gebruik geen algemene DELETE zonder WHERE. Er is bewust geen publiek beheerpaneel en geen adminwachtwoord in de frontend.

## Privacy, beperkingen en kosten

- Het betreft een fictief register, niet echte politie-identificatie of echte authenticatie. De gedeelde kaartcode is zichtbaar in de broncode en iedereen die hem weet kan de verklaringen lezen. Ook de API controleert deze code, maar dit is geen beveiligde omgeving voor vertrouwelijke gegevens.
- Vraag geen echte namen, adressen, GPS of privégegevens. De optionele invoer is zichtbaar voor de anderen. Er worden geen IP-adressen in deze D1-tabellen opgeslagen. Cloudflare verwerkt verkeer als hostingdienst; platformlogs kunnen afzonderlijk bestaan.
- Een registratie wordt gekoppeld aan een willekeurige browser-ID. Andere browsers, verwijderde browserdata of incognito tellen afzonderlijk. Dit is geen fraudebestendige stemming. Een nieuwe browser kan de vorige registratie niet bewerken.
- Maximaal 500 registraties; per registratie 500 tekens verklaring, 240 tekens wens en één reactie per geregistreerde browser op elke verklaring. Vijf seconden tussen eigen registerupdates. Geen volledige anti-spamvoorziening voor openbaar verkeer.
- Er worden geen polls of continue achtergrondverzoeken gedaan; er is een knop Vernieuwen. Geen externe geocoding, kaarttegels, tracking of video-fetch door de Worker. De video blijft direct bij YouTube.
- De D1 Free-limieten zijn ruim voor deze omvang (5 miljoen gelezen rijen en 100.000 geschreven rijen per dag, 5 GB opslag totaal, volgens Cloudflare). Check je eigen accountgebruik, want dit is geen garantie bij misbruik of andere projecten.
- De oorspronkelijke root-index blijft als fallback beschikbaar in de Git-geschiedenis. Bij een deployprobleem kun je de vorige Worker-versie herstellen; verwijder de D1-database niet zomaar.

## Lokale controle (optioneel)

`node test.mjs` (Node.js 22+ met node:sqlite) draait een lokale SQLite-adapter en controleert de API, twee onafhankelijke browser-ID's, validatie, reacties en het bewerken. Geen productie- of Cloudflare-verbinding. De echte Cloudflare-deployment moet na bovenstaande stappen nog gecontroleerd worden.

Cloudflare-documentatie:
- https://developers.cloudflare.com/d1/get-started/
- https://developers.cloudflare.com/workers/static-assets/binding/
- https://developers.cloudflare.com/d1/platform/pricing/
