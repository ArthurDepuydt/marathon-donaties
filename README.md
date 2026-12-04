# marathon-donaties

Leest elke 5 minuten de stand van de UGent-actie
[42 km door ijs & koude](https://actieplatform.ugent.be/nl-NL/project/42-km-door-ijs-koude)
en bewaart die in `donations.json`. De marathon-site toont die cijfers.

- Lokaal: `npm ci && npm run scrape` (gebruikt Chrome)
- Automatisch: `.github/workflows/scrape.yml` (GitHub Actions)
