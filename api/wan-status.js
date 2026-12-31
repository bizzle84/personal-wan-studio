export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).json({error:"GET required"});
  const id = String(req.query.event_id || "");
  if (!/^[A-Za-z0-9_-]{8,200}$/.test(id)) return res.status(400).json({error:"Invalid event ID"});
  const base = "https://zerogpu-aoti-wan2-2-fp8da-aoti-faster.hf.space";
  const controller = new AbortController();
  const timer = setTimeout(()=>controller.abort(),7000);
  try {
    const upstream = await fetch(base+"/gradio_api/call/generate_video/"+encodeURIComponent(id),{signal:controller.signal,headers:{Accept:"text/event-stream"}});
    if (!upstream.ok) throw new Error("Wan status returned HTTP "+upstream.status);
    const reader = upstream.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    while (true) {
      const {value,done}=await reader.read();
      if(done) break;
      buffer += decoder.decode(value,{stream:true});
      buffer = buffer.replace(/\r\n/g,"\n");
      const chunks=buffer.split("\n\n");
      buffer=chunks.pop()||"";
      for (const chunk of chunks) {
        const event=(chunk.match(/^event:\s*(.+)$/m)||[])[1]||"message";
        const raw=(chunk.match(/^data:\s*(.+)$/m)||[])[1];
        if (!raw) continue;
        let data; try { data=JSON.parse(raw); } catch { data=raw; }
        if (event==="complete") {
          const item=Array.isArray(data)?data[0]:data;
          const path=item && (item.url || item.path);
          return res.status(200).json({status:"completed",file_path:item && item.path || (typeof item==="string"?item:null),video_url:item && item.url || null});
        }
        if (event==="error") return res.status(200).json({status:"failed",error:data==null?"Hugging Face returned an empty error event. The public Space may have rejected the job or lost its GPU replica.":typeof data==="string"?data:JSON.stringify(data)});
        if (event==="generating" || event==="heartbeat") return res.status(200).json({status:"running"});
        if (event==="pending") return res.status(200).json({status:"queued"});
      }
    }
    return res.status(200).json({status:"queued"});
  } catch(e) {
    if (e.name==="AbortError") return res.status(200).json({status:"queued"});
    return res.status(502).json({status:"failed",error:String(e.message||e)});
  } finally { clearTimeout(timer); }
}