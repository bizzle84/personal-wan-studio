export const config = { maxDuration: 60 };

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).json({error:"GET required"});
  const id = String(req.query.event_id || "");
  if (!/^[A-Za-z0-9_-]{8,200}$/.test(id)) return res.status(400).json({error:"Invalid event ID"});
  const base = "https://zerogpu-aoti-wan2-2-fp8da-aoti-faster.hf.space";
  const controller = new AbortController();
  const timer = setTimeout(()=>controller.abort(), 55000);
  try {
    const upstream = await fetch(base+"/gradio_api/call/generate_video/"+encodeURIComponent(id), {
      signal:controller.signal,
      headers:{Accept:"text/event-stream"}
    });
    if (!upstream.ok) {
      const body = await upstream.text().catch(()=>"");
      return res.status(upstream.status).json({error:"Hugging Face event stream returned HTTP "+upstream.status+(body?": "+body.slice(0,250):"")});
    }
    res.setHeader("Content-Type","text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control","no-cache, no-transform");
    res.setHeader("Connection","keep-alive");
    res.setHeader("X-Accel-Buffering","no");
    const reader=upstream.body.getReader();
    const decoder=new TextDecoder();
    let buffer="";
    while(true){
      const {value,done}=await reader.read();
      if(done)break;
      buffer+=decoder.decode(value,{stream:true}).replace(/\r\n/g,"\n");
      const chunks=buffer.split("\n\n");
      buffer=chunks.pop()||"";
      for(const chunk of chunks){
        const event=(chunk.match(/^event:\s*(.+)$/m)||[])[1]||"message";
        const raw=(chunk.match(/^data:\s*(.+)$/m)||[])[1];
        if(!raw)continue;
        let data;try{data=JSON.parse(raw)}catch{data=raw}
        if(event==="complete"){
          const item=Array.isArray(data)?data[0]:data;
          const path=item&&typeof item==="object"?(item.path||item.video?.path||null):(typeof item==="string"?item:null);
          const url=item&&typeof item==="object"?(item.url||item.video?.url||null):null;
          res.write("event: complete\ndata: "+JSON.stringify({file_path:path,video_url:url})+"\n\n");
          return res.end();
        }
        if(event==="error"){
          res.write("event: error\ndata: "+JSON.stringify({error:typeof data==="string"?data:JSON.stringify(data)})+"\n\n");
          return res.end();
        }
        if(event==="generating"||event==="heartbeat"||event==="pending"){
          res.write("event: "+event+"\ndata: "+JSON.stringify(data)+"\n\n");
        }
      }
    }
    res.write("event: end\ndata: {}\n\n");
    return res.end();
  } catch(e) {
    if(!res.headersSent)return res.status(502).json({error:String(e.message||e)});
    res.write("event: error\ndata: "+JSON.stringify({error:String(e.message||e)})+"\n\n");
    return res.end();
  } finally { clearTimeout(timer); }
}