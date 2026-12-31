export default async function handler(req,res) {
  const path=String(req.query.path||"");
  if(!path.startsWith("/tmp/") || path.length>1000) return res.status(400).send("Invalid file path");
  try {
    const upstream=await fetch("https://zerogpu-aoti-wan2-2-fp8da-aoti-faster.hf.space/gradio_api/file="+encodeURIComponent(path));
    if(!upstream.ok) return res.status(upstream.status).send("Hugging Face file fetch failed");
    res.setHeader("Content-Type",upstream.headers.get("content-type")||"video/mp4");
    res.setHeader("Cache-Control","no-store");
    res.setHeader("Content-Disposition",'attachment; filename="wan-generated.mp4"');
    const buffer=Buffer.from(await upstream.arrayBuffer());
    return res.status(200).send(buffer);
  } catch(e) { return res.status(502).send(String(e.message||e)); }
}