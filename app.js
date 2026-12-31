const $=s=>document.querySelector(s);let mode="text",imageData=null;
const saved=JSON.parse(localStorage.getItem("pws_settings")||"{}");$("#endpoint").value=saved.endpoint||"";$("#apiKey").value=saved.apiKey||"";
function toast(s){const t=$("#toast");t.textContent=s;t.classList.remove("hidden");setTimeout(()=>t.classList.add("hidden"),3000)}
function connection(){const ok=!!($("#endpoint").value.trim());$("#connectionStatus").textContent=ok?"Generator endpoint configured":"Generator not connected";document.querySelector(".status i").style.background=ok?"#62c991":"#e0a54c";$("#generateBtn").textContent=ok?"Generate video ↗":"Connect a generator to create ↗"}
connection();
$("#settingsBtn").onclick=()=>$("#settingsModal").classList.remove("hidden");$("#closeSettings").onclick=()=>$("#settingsModal").classList.add("hidden");
$("#saveSettings").onclick=()=>{localStorage.setItem("pws_settings",JSON.stringify({endpoint:$("#endpoint").value.trim().replace(/\/$/,""),apiKey:$("#apiKey").value}));connection();$("#settingsMessage").textContent="Saved on this device.";toast("Connection settings saved")};
$("#testConnection").onclick=async()=>{const ep=$("#endpoint").value.trim().replace(/\/$/,"");if(!ep)return $("#settingsMessage").textContent="Enter an API URL first.";try{let r=await fetch(ep+"/health",{headers:$("#apiKey").value?{"Authorization":"Bearer "+$("#apiKey").value}:{}});$("#settingsMessage").textContent=r.ok?"Connection successful.":"Server replied "+r.status+". Check its API adapter."; }catch(e){$("#settingsMessage").textContent="Could not reach endpoint. Check URL, server and CORS settings."}};
document.querySelectorAll(".tab").forEach(b=>b.onclick=()=>{document.querySelectorAll(".tab").forEach(x=>x.classList.toggle("active",x===b));$("#createPanel").classList.toggle("hidden",b.dataset.tab!=="create");$("#libraryPanel").classList.toggle("hidden",b.dataset.tab!=="library");if(b.dataset.tab==="library")renderLibrary()});
document.querySelectorAll(".mode").forEach(b=>b.onclick=()=>{mode=b.dataset.mode;document.querySelectorAll(".mode").forEach(x=>x.classList.toggle("active",x===b));$("#uploadWrap").classList.toggle("hidden",mode!=="image")});
async function optimizeWanImage(file){
 const source=URL.createObjectURL(file);
 try{
  const img=new Image();
  await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(new Error("This image format could not be opened. Try a JPG or PNG."));img.src=source});
  let scale=Math.min(1,1280/Math.max(img.naturalWidth,img.naturalHeight));
  for(let attempt=0;attempt<5;attempt++){
   const canvas=document.createElement("canvas");
   canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));
   canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
   canvas.getContext("2d").drawImage(img,0,0,canvas.width,canvas.height);
   const quality=[0.82,0.76,0.68,0.6,0.52][attempt];
   const data=canvas.toDataURL("image/jpeg",quality);
   if(data.length*0.75<3*1024*1024)return data;
   scale*=0.82;
  }
  throw new Error("Could not reduce this image enough for the free server limit. Choose a smaller image.");
 }finally{URL.revokeObjectURL(source)}
}
$("#imageInput").onchange=async e=>{
 const f=e.target.files&&e.target.files[0];if(!f)return;
 if(!f.type.startsWith("image/")){toast("Choose an image file.");return}
 try{
  toast("Preparing image for Wan 2.2…");
  imageData=await optimizeWanImage(f);
  $("#imagePreview").src=imageData;$("#imagePreview").classList.remove("hidden");
  toast("Image ready for generation.");
 }catch(err){imageData=null;$("#imagePreview").classList.add("hidden");toast(err.message||String(err))}
};
$("#clearPrompt").onclick=()=>$("#prompt").value="";
$("#generateBtn").onclick=async()=>{const cfg=JSON.parse(localStorage.getItem("pws_settings")||"{}");if(!cfg.endpoint){$("#settingsModal").classList.remove("hidden");toast("Connect a generator endpoint first.");return}const prompt=$("#prompt").value.trim();if(!prompt)return toast("Add a prompt first.");if(mode==="image"&&!imageData)return toast("Choose a starting image first.");const btn=$("#generateBtn");btn.disabled=true;btn.textContent="Submitting…";try{const headers={"Content-Type":"application/json"};if(cfg.apiKey)headers.Authorization="Bearer "+cfg.apiKey;const res=await fetch(cfg.endpoint+"/api/generate",{method:"POST",headers,body:JSON.stringify({mode,prompt,aspect_ratio:$("#ratio").value,duration:Number($("#duration").value),quality:$("#quality").value,image_data_url:mode==="image"?imageData:null})});if(!res.ok)throw Error("Generator returned "+res.status);const data=await res.json();if(!data.job_id)throw Error("Missing job_id in response");await poll(cfg,data.job_id,btn)}catch(e){toast("Generation couldn't start: "+e.message);btn.disabled=false;btn.textContent="Try generation again ↗"}};
async function poll(cfg,id,btn){const headers=cfg.apiKey?{Authorization:"Bearer "+cfg.apiKey}:{};for(let i=0;i<240;i++){await new Promise(r=>setTimeout(r,3000));const r=await fetch(cfg.endpoint+"/api/jobs/"+encodeURIComponent(id),{headers});if(!r.ok)throw Error("Job check returned "+r.status);const j=await r.json();btn.textContent=j.status==="running"?"Generating · "+(Number.isFinite(j.progress)?j.progress+"%":"working…"):"Queued…";if(j.status==="completed"&&j.video_url){const item={id:Date.now(),url:j.video_url,prompt:$("#prompt").value,created:new Date().toISOString()};const lib=JSON.parse(localStorage.getItem("pws_library")||"[]");lib.unshift(item);localStorage.setItem("pws_library",JSON.stringify(lib));toast("Video generated. Open My library to view it.");btn.disabled=false;btn.textContent="Generate another video ↗";return}if(j.status==="failed")throw Error(j.error||"Generation failed")}throw Error("Timed out waiting for the generator. Check its job status.") }
const DB_NAME="personal-wan-studio",DB_VERSION=1,STORE="videos";
function openStudioDB(){if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{});return new Promise((resolve,reject)=>{const req=indexedDB.open(DB_NAME,DB_VERSION);req.onupgradeneeded=()=>{const db=req.result;if(!db.objectStoreNames.contains(STORE))db.createObjectStore(STORE,{keyPath:"id"})};req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)})}
async function saveVideoToDB(record,blob){const db=await openStudioDB();return new Promise((resolve,reject)=>{const tx=db.transaction(STORE,"readwrite");tx.objectStore(STORE).put({...record,blob});tx.oncomplete=()=>resolve(true);tx.onerror=()=>reject(tx.error)})}
async function getVideosFromDB(){const db=await openStudioDB();return new Promise((resolve,reject)=>{const req=db.transaction(STORE,"readonly").objectStore(STORE).getAll();req.onsuccess=()=>resolve(req.result.sort((a,b)=>b.id-a.id));req.onerror=()=>reject(req.error)})}
async function deleteVideoFromDB(id){const db=await openStudioDB();return new Promise((resolve,reject)=>{const tx=db.transaction(STORE,"readwrite");tx.objectStore(STORE).delete(Number(id));tx.oncomplete=()=>resolve(true);tx.onerror=()=>reject(tx.error)})}
async function renderLibrary(){
 const root=$("#libraryList");root.className="";root.innerHTML='<div class="empty"><div class="emptyicon">◌</div><b>Loading local library…</b></div>';
 try{
  const lib=await getVideosFromDB();$("#libraryCount").textContent=lib.length+" ITEMS";
  if(!lib.length){root.className="empty";root.innerHTML='<div class="emptyicon">▧</div><b>Your library is waiting</b><p>Videos saved here are stored in this browser on this device.</p>';return}
  root.innerHTML="";
  for(const item of lib){
    const url=URL.createObjectURL(item.blob);
    const card=document.createElement("div");card.className="library-item";
    const video=document.createElement("video");video.src=url;video.controls=true;video.playsInline=true;
    const info=document.createElement("div");info.className="library-info";
    const title=document.createElement("b");title.textContent=(item.prompt||"Untitled video").slice(0,85);
    const date=document.createElement("p");date.className="hint";date.textContent=new Date(item.created).toLocaleString();
    const save=document.createElement("button");save.className="textbtn";save.textContent="Export video";save.onclick=()=>{const a=document.createElement("a");a.href=url;a.download="wan-studio-"+item.id+".mp4";a.click()};
    const del=document.createElement("button");del.className="textbtn danger";del.textContent="Delete";del.onclick=async()=>{await deleteVideoFromDB(item.id);renderLibrary()};
    info.append(title,date,save,del);card.append(video,info);root.append(card);
  }
 }catch(e){root.className="empty";root.textContent="Local library could not be opened: "+e.message}
}
function escapeHtml(s){return s.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
if("serviceWorker" in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));

// External free community GPU launchers. These are not API integrations.
$("#launchI2V").onclick=()=>window.open("https://huggingface.co/spaces/zerogpu-aoti/wan2-2-fp8da-aoti-faster","_blank","noopener");
$("#launchFastI2V").onclick=()=>window.open("https://huggingface.co/spaces/dream2589632147/Dream-wan2-2-fp8da-aoti-preview-2","_blank","noopener");
$("#launchSpaceDirectory").onclick=()=>window.open("https://huggingface.co/spaces?category=video-generation","_blank","noopener");

$("#copyPrompt").onclick=async()=>{const p=$("#prompt").value.trim();if(!p)return toast("Write a prompt first.");try{await navigator.clipboard.writeText(p);toast("Prompt copied. Paste it into the Wan demo.");}catch(e){$("#prompt").focus();$("#prompt").select();toast("Select and copy the prompt manually.");}};
$("#openCombinedWan").onclick=()=>window.open("https://huggingface.co/spaces/Hamzakhan1/wan2.2-text-image-to-video","_blank","noopener");

// Direct Gradio route is availability-gated. The previously documented combined Space is currently paused.
const WAN_SPACE="https://wan22-video-generation.hf.space";
let lastDirectBlob=null;
function directStatus(state,detail,percent=null){
  $("#directProgress").classList.remove("hidden");
  $("#directState").textContent=state;
  $("#directDetail").textContent=detail||"";
  $("#directPercent").textContent=percent===null?"":percent+"%";
  if(percent!==null)$("#directBar").style.width=Math.max(0,Math.min(100,percent))+"%";
}
function normalizeGradioFile(value){
  if(!value)return null;
  if(typeof value==="string"){
    if(/^https?:\/\//.test(value))return value;
    return WAN_SPACE+"/gradio_api/file="+encodeURIComponent(value);
  }
  if(value.url)return value.url;
  if(value.path)return WAN_SPACE+"/gradio_api/file="+encodeURIComponent(value.path);
  return null;
}
async function runDirectWan(){
 const btn=$("#directGenerate");
 if(mode!=="image"){toast("Direct generation currently supports image-to-video only.");return}
 if(!imageData){toast("Choose a starting image first.");return}
 const prompt=$("#prompt").value.trim();if(!prompt){toast("Add a prompt first.");return}
 btn.disabled=true;btn.textContent="Submitting…";
 $("#directVideo").classList.add("hidden");$("#saveDirectVideo").classList.add("hidden");
 try{
   directStatus("Uploading image","Sending the image securely through the app server.");
   const submit=await fetch("/api/wan-submit",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({imageData,prompt,steps:Number($("#wanSteps").value)})});
   const job=await submit.json();
   if(!submit.ok)throw Error(job.error||"Could not submit the Wan job.");
   if(!job.event_id)throw Error("Wan did not return a job ID.");
   directStatus("In GPU queue","The request was accepted. Waiting for a shared GPU.");
   let result=null, sawGenerating=false;
   const statusDeadline=Date.now()+30*60*1000;
   while(!result && Date.now()<statusDeadline){
     const response=await fetch("/api/wan-status?event_id="+encodeURIComponent(job.event_id),{cache:"no-store"});
     if(!response.ok) {
       const problem=await response.json().catch(()=>({}));
       throw Error(problem.error||"Wan status stream returned HTTP "+response.status);
     }
     if(!response.body)throw Error("This browser could not open the live Wan status stream.");
     const reader=response.body.getReader(),decoder=new TextDecoder();
     let buffer="",streamEnded=false;
     while(true){
       const {value,done}=await reader.read();
       if(done){streamEnded=true;break;}
       buffer+=decoder.decode(value,{stream:true}).replace(/\\r\\n/g,"\\n");
       const events=buffer.split("\\n\\n");buffer=events.pop()||"";
       for(const chunk of events){
         const event=(chunk.match(/^event:\\s*(.+)$/m)||[])[1]||"message";
         const raw=(chunk.match(/^data:\\s*(.+)$/m)||[])[1];
         if(event==="pending")directStatus("In GPU queue","Waiting for shared ZeroGPU capacity.");
         if(event==="generating"||event==="heartbeat"){sawGenerating=true;directStatus("Generating","Wan 2.2 is processing the clip. No reliable percentage is provided.");}
         if(event==="error"){let info={};try{info=JSON.parse(raw||"{}")}catch{}throw Error(info.error||raw||"Hugging Face generation failed.");}
         if(event==="complete"){try{result=JSON.parse(raw||"{}")}catch{throw Error("Wan returned an unreadable completion result.");}break;}
         if(event==="end")streamEnded=true;
       }
       if(result)break;
     }
     if(result)break;
     if(Date.now()<statusDeadline){
       directStatus(sawGenerating?"Generating":"In GPU queue",sawGenerating?"Wan is still processing. Reconnecting to the job status stream…":"GPU queue is still active. Reconnecting to check the same job…");
       await new Promise(resolve=>setTimeout(resolve,1500));
     }
   }
   if(!result)throw Error("Wan is still queued or generating after 30 minutes. The shared GPU has not completed this job; avoid submitting duplicate jobs.");
   let videoResponse;
   if(result.file_path)videoResponse=await fetch("/api/wan-file?path="+encodeURIComponent(result.file_path));
   else if(result.video_url)videoResponse=await fetch(result.video_url);
   else throw Error("Wan finished but did not return a video file.");
   if(!videoResponse.ok)throw Error("Could not download the generated video (HTTP "+videoResponse.status+").");
   lastDirectBlob=await videoResponse.blob();
   if(!lastDirectBlob.size)throw Error("The generated video file was empty.");
   const localUrl=URL.createObjectURL(lastDirectBlob);
   $("#directVideo").src=localUrl;$("#directVideo").classList.remove("hidden");$("#saveDirectVideo").classList.remove("hidden");
   $("#saveDirectVideo").onclick=()=>{const link=document.createElement("a");link.href=localUrl;link.download="wan-studio-"+Date.now()+".mp4";link.click()};
   await saveVideoToDB({id:Date.now(),prompt,created:new Date().toISOString(),local:true},lastDirectBlob);
   $("#libraryCount").textContent=(await getVideosFromDB()).length+" ITEMS";
   directStatus("Complete","Video generated and saved to your local library.",100);
   toast("Wan 2.2 video saved to your library.");
 }catch(e){
   directStatus("Generation failed",e&&e.message?e.message:(typeof e==="string"?e:"Unknown generation error. Check the server response."));
   toast("Wan 2.2: "+(e&&e.message?e.message:String(e)));
 }finally{btn.disabled=false;btn.textContent="Generate image video directly ↗"}
}
$("#directGenerate").onclick=runDirectWan;

$("#loadVipeakModels").onclick=async()=>{
 const button=$("#loadVipeakModels"),status=$("#vipeakStatus"),output=$("#vipeakCatalog");
 button.disabled=true;button.textContent="Checking public catalogue…";
 status.textContent="Reading model availability and published pricing only. No generation request is being made.";
 output.textContent="";
 try{
  const response=await fetch("/api/vipeak-models",{cache:"no-store"});
  const data=await response.json();
  if(!response.ok)throw Error(data.error||"Catalogue request failed.");
  output.textContent=JSON.stringify(data.catalogue,null,2);
  status.textContent="Catalogue retrieved. This was a read-only check; no credits were used. Generation is still disabled.";
 }catch(error){
  status.textContent="Could not retrieve Vipeak catalogue: "+(error.message||String(error));
 }finally{
  button.disabled=false;button.textContent="Refresh Vipeak models and prices ↗";
 }
};


const copyT2VPrompt=$("#copyT2VPrompt");if(copyT2VPrompt)copyT2VPrompt.onclick=async()=>{const p=$("#prompt").value.trim();if(!p)return toast("Write a prompt first.");try{await navigator.clipboard.writeText(p);toast("Prompt copied. Paste it into the text-to-video demo.")}catch(e){toast("Clipboard unavailable. Copy the prompt manually.")}};
const openT2VSpace=$("#openT2VSpace");if(openT2VSpace)openT2VSpace.onclick=()=>{const p=$("#prompt").value.trim();if(!p){toast("Write a prompt first.");return}window.open("https://huggingface.co/spaces/mastaP/wan22-remix-sfw-t2v","_blank","noopener")};
async function importVideoFile(file){
 const status=$("#importStatus");
 if(!file){status.textContent="No file selected.";return}
 const name=file.name||"video";
 const looksLikeVideo=(file.type||"").startsWith("video/")||/\.(mp4|m4v|mov|webm|mkv)$/i.test(name);
 if(!looksLikeVideo){status.textContent="That file doesn't look like a video. Choose the MP4 downloaded from Hugging Face.";return}
 status.textContent="Reading "+name+"…";
 try{
  const buffer=await file.arrayBuffer();
  if(!buffer.byteLength)throw Error("The selected file is empty.");
  const blob=new Blob([buffer],{type:(file.type||"video/mp4")});
  status.textContent="Saving "+(blob.size/1024/1024).toFixed(2)+" MB to this device…";
  await saveVideoToDB({id:Date.now(),prompt:"Imported: "+name,created:new Date().toISOString(),local:true,filename:name,mimeType:blob.type},blob);
  const saved=await getVideosFromDB();
  $("#libraryCount").textContent=saved.length+" ITEMS";
  status.textContent="Imported successfully. "+name+" is now in My library.";
  await renderLibrary();
 }catch(err){
  status.textContent="Import failed: "+(err&&err.message?err.message:String(err));
 }
}
$("#importVideoButton").addEventListener("click",()=>$("#importVideo").click());
$("#importVideo").addEventListener("change",e=>importVideoFile(e.target.files&&e.target.files[0]));

