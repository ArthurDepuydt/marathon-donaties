// Leest de publieke UGent-actiepagina zoals een gewone bezoeker (headless browser)
// en geeft bedrag, aantal donateurs en laatste bijdrager terug.

import { chromium as playwright } from "playwright-core";

export const PAGE_URL =
  "https://actieplatform.ugent.be/nl-NL/project/42-km-door-ijs-koude?tab=overzicht";

const toNumber = (s) => Number(s.replace(/[^\d,]/g, "").replace(",", "."));

// Lokaal: Chrome. In GitHub Actions: BROWSER_CHANNEL=chromium (meegeleverde Chromium).
async function launchBrowser() {
  const channel = process.env.BROWSER_CHANNEL ?? "chrome";
  return playwright.launch(channel === "chromium" ? {} : { channel });
}

export function parseDonations(text) {
  // "0 EUR\n\n0\ndonateurs"
  const stats = text.match(
    /([\d.\s,]+)\s*EUR\s*\n+\s*([\d.]+)\s*\n+\s*donateurs?/i,
  );
  if (!stats) throw new Error("Bedrag/donateurs niet gevonden op de pagina");

  // Laatste bijdrager: eerste regel onder "Reeds N donaties aan deze actie".
  // [AAN TE VERIFIËREN] na de eerste donatie de structuur van de lijst checken.
  let lastDonor = null;
  const list = text.split(/Reeds\s+[\d.]+\s+donaties?\s+aan deze actie/i)[1];
  if (list) {
    const first = list
      .split("\n")
      .map((l) => l.trim())
      .find((l) => l.length > 0);
    if (first && !/nog geen donaties/i.test(first) && !/REGISTREER/i.test(first)) {
      lastDonor = first;
    }
  }

  return { amount: toNumber(stats[1]), donors: toNumber(stats[2]), lastDonor };
}

export async function scrapeDonations() {
  const browser = await launchBrowser();
  try {
    const page = await browser.newPage();
    // Afbeeldingen, fonts en video niet laden: sneller en goedkoper.
    await page.route("**/*", (route) =>
      ["image", "font", "media"].includes(route.request().resourceType())
        ? route.abort()
        : route.continue(),
    );
    // Diagnose: JS-fouten en mislukte/geweigerde aanvragen bijhouden.
    const problems = [];
    page.on("pageerror", (e) => problems.push(`JS: ${e.message}`));
    page.on("console", (m) => {
      if (m.type() === "error") problems.push(`console: ${m.text()}`);
    });
    page.on("requestfailed", (r) => {
      // Afbeeldingen/fonts/media breken we zelf af: die niet meetellen.
      if (!["image", "font", "media"].includes(r.resourceType())) {
        problems.push(`failed: ${r.url()} (${r.failure()?.errorText})`);
      }
    });
    page.on("response", (r) => {
      if (r.status() >= 400) {
        const ref = r.request().headers()["referer"] ?? "geen referer";
        problems.push(`${r.status()}: ${r.url()} (referer: ${ref})`);
      }
    });

    const response = await page.goto(PAGE_URL, {
      waitUntil: "domcontentloaded",
      timeout: 30_000,
    });
    // Wachten tot de teller ("0 EUR / 0 donateurs") zichtbaar in de tekst staat.
    try {
      await page.waitForFunction(
        () => /EUR\s*\n+\s*[\d.]+\s*\n+\s*donateurs?/i.test(document.body.innerText),
        null,
        { timeout: 25_000 },
      );
    } catch (err) {
      // Diagnose: wat stond er wél op de pagina? (HTTP-status, titel, begin van de tekst)
      const seen = await page
        .evaluate(() => document.body?.innerText ?? "")
        .catch(() => "");
      throw new Error(
        `${err.message} | HTTP ${response?.status()} | titel: ${await page.title().catch(() => "?")} | tekst: ${seen.replace(/\s+/g, " ").slice(0, 150)} | problemen: ${problems.slice(0, 6).join(" ; ").slice(0, 900) || "geen"}`,
        { cause: err },
      );
    }
    // Even wachten zodat de donatielijst onderaan ook gerenderd is.
    await page.waitForTimeout(1_000);
    const text = await page.evaluate(() => document.body.innerText);
    return parseDonations(text);
  } finally {
    await browser.close();
  }
}
