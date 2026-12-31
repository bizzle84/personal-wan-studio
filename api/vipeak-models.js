export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).json({ error: "GET required" });
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const upstream = await fetch("https://123vips.com/api/models", {
      method: "GET",
      headers: { "Accept": "application/json" },
      signal: controller.signal
    });
    const body = await upstream.text();
    if (!upstream.ok) {
      res.setHeader("Cache-Control", "no-store");
      return res.status(502).json({
        error: "Vipeak model catalogue unavailable",
        upstream_status: upstream.status
      });
    }
    let catalogue;
    try { catalogue = JSON.parse(body); }
    catch { throw new Error("Vipeak returned an invalid model catalogue"); }
    res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=600");
    res.setHeader("X-Generation-Cost", "none");
    return res.status(200).json({
      provider: "Vipeak",
      source: "https://123vips.com/api/models",
      fetched_at: new Date().toISOString(),
      generation_enabled: false,
      cost_notice: "Catalogue lookup only. No generation request or credit charge was made.",
      catalogue
    });
  } catch (error) {
    res.setHeader("Cache-Control", "no-store");
    return res.status(502).json({
      error: error.name === "AbortError" ? "Vipeak catalogue request timed out" : String(error.message || error)
    });
  } finally {
    clearTimeout(timeout);
  }
}