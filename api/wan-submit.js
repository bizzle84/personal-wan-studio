export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({error:"POST required"});
  try {
    const { imageData, prompt, steps = 10 } = req.body || {};
    if (!imageData || !prompt) return res.status(400).json({error:"Image and prompt are required"});
    const match = /^data:(image\/(?:png|jpeg|webp));base64,(.+)$/s.exec(imageData);
    if (!match) return res.status(400).json({error:"Image must be PNG, JPEG or WebP"});
    const bytes = Buffer.from(match[2], "base64");
    if (!bytes.length || bytes.length > 12 * 1024 * 1024) return res.status(413).json({error:"Image is empty or exceeds 12 MB"});
    const mime = match[1], ext = mime === "image/jpeg" ? "jpg" : mime.split("/")[1];
    const form = new FormData();
    form.append("files", new Blob([bytes], {type:mime}), "wan-input."+ext);
    const base = "https://zerogpu-aoti-wan2-2-fp8da-aoti-faster.hf.space";
    const up = await fetch(base+"/gradio_api/upload", {method:"POST",body:form});
    if (!up.ok) throw new Error("Hugging Face image upload returned HTTP "+up.status);
    const uploaded = await up.json();
    const path = Array.isArray(uploaded) ? uploaded[0] : uploaded;
    if (!path) throw new Error("Hugging Face did not return an uploaded image path");
    const response = await fetch(base+"/gradio_api/call/generate_video", {
      method:"POST", headers:{"Content-Type":"application/json"},
      body:JSON.stringify({data:[{path,orig_name:"wan-input."+ext,mime_type:mime,size:bytes.length,is_stream:false,meta:{_type:"gradio.FileData"}},prompt,Number(steps),"blurry, low quality, distorted, flicker, deformed anatomy, watermark, text",3.5,1,1,42,true]})
    });
    if (!response.ok) throw new Error("Wan submission returned HTTP "+response.status+": "+(await response.text()).slice(0,400));
    const data = await response.json();
    if (!data.event_id) throw new Error("Wan did not return a queue event ID");
    res.setHeader("Cache-Control","no-store");
    return res.status(200).json({event_id:data.event_id});
  } catch (e) {
    res.setHeader("Cache-Control","no-store");
    return res.status(502).json({error:String(e.message||e)});
  }
}