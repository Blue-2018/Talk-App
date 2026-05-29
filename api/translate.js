// Vercel serverless function — a small proxy to a FREE, key-free translation
// service. No API key required. It also returns romanization (the translated
// text written in English letters), which the app shows so you can read it.
//
// Why a proxy at all? The free endpoint doesn't allow direct browser calls
// (CORS), so we forward the request from the server here.
export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }
  try {
    let body = req.body;
    if (!body || typeof body === "string") {
      const raw = await new Promise((resolve) => {
        let d = "";
        req.on("data", (c) => (d += c));
        req.on("end", () => resolve(d));
      });
      body = raw ? JSON.parse(raw) : {};
    }
    const { q, sl, tl } = body || {};
    if (!q || !tl) {
      res.status(400).json({ error: "Missing q or tl" });
      return;
    }

    const url =
      "https://translate.googleapis.com/translate_a/single?client=gtx" +
      "&sl=" + encodeURIComponent(sl || "auto") +
      "&tl=" + encodeURIComponent(tl) +
      "&dt=t&dt=rm&q=" + encodeURIComponent(q);

    const r = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
    if (!r.ok) {
      res.status(502).json({ error: "Upstream translation error" });
      return;
    }
    const data = await r.json();

    let text = "";
    let translit = "";     // romanization of the TRANSLATION (target)
    let srcTranslit = "";  // romanization of the ORIGINAL (source)
    const rows = Array.isArray(data) && Array.isArray(data[0]) ? data[0] : [];
    for (const row of rows) {
      if (row[0]) text += row[0];
      else {
        if (row[2]) translit += row[2];
        if (row[3]) srcTranslit += row[3];
      }
    }

    res.status(200).json({ text: text || q, translit, srcTranslit });
  } catch (e) {
    res.status(500).json({ error: "Translation failed", detail: String(e) });
  }
}
