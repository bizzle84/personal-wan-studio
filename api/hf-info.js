export default async function handler(req, res) {
  const base = "https://zerogpu-aoti-wan2-2-fp8da-aoti-faster.hf.space";
  try {
    const [status, info] = await Promise.all([
      fetch("https://huggingface.co/api/spaces/zerogpu-aoti/wan2-2-fp8da-aoti-faster"),
      fetch(base + "/gradio_api/info")
    ]);
    const statusText = status.ok ? await status.json() : null;
    const infoText = info.ok ? await info.json() : null;
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).json({
      ok: status.ok && info.ok,
      spaceHttpStatus: status.status,
      apiHttpStatus: info.status,
      runtime: statusText ? statusText.runtime : null,
      sdk: statusText ? statusText.sdk : null,
      api: infoText ? infoText.named_endpoints || infoText : null,
      checkedAt: new Date().toISOString()
    });
  } catch (error) {
    res.setHeader("Cache-Control", "no-store");
    return res.status(502).json({ ok: false, error: String(error.message || error) });
  }
}