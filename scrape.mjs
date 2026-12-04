// Scrapet de UGent-actiepagina en schrijft donations.json.
// - Schrijft enkel als de cijfers veranderd zijn, of 1x per dag (checkedAt),
//   zodat er niet elke 5 minuten een commit komt, maar de repo wel "actief" blijft
//   (GitHub zet geplande workflows stil na 60 dagen zonder activiteit).
// - Bij een fout blijft het bestand ongewijzigd en faalt de run (GitHub mailt dan).

import { readFile, writeFile } from "node:fs/promises";
import { scrapeDonations } from "./scrape-donations.js";

const OUT = new URL("./donations.json", import.meta.url);

try {
  const data = await scrapeDonations();
  const prev = await readFile(OUT, "utf8").then(JSON.parse).catch(() => ({}));
  const now = new Date();
  const today = now.toISOString().slice(0, 10);

  const changed =
    prev.amount !== data.amount ||
    prev.donors !== data.donors ||
    prev.lastDonor !== data.lastDonor;

  if (changed || prev.checkedAt !== today) {
    await writeFile(
      OUT,
      JSON.stringify(
        {
          ...data,
          updatedAt: changed ? now.toISOString() : prev.updatedAt,
          checkedAt: today,
        },
        null,
        2,
      ) + "\n",
    );
  }
  console.log(changed ? "Bijgewerkt:" : "Geen wijziging:", data);
} catch (err) {
  console.error("Scrapen mislukt:", err.message);
  process.exit(1);
}
