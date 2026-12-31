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
$("#imageInput").onchange=e=>{const f=e.target.files[0];if(!f)return;if(f.size>12*1024*1024){toast("Please choose an image under 12 MB.");return}const rd=new FileReader();rd.onload=()=>{imageData=rd.result;$("#imagePreview").src=imageData;$("#imagePreview").classList.remove("hidden")};rd.readAsDataURL(f)};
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
 btn.disabled=true;btn.textContent="Connecting…";
 $("#directVideo").classList.add("hidden");$("#saveDirectVideo").classList.add("hidden");
 directStatus("Connecting","Opening the public Wan 2.2 Fast Space.");
 try{
   const {Client,handle_file}=await import("https://cdn.jsdelivr.net/npm/@gradio/client@1.15.0/dist/index.min.js");
   const blob=await (await fetch(imageData)).blob();
   const file=new File([blob],"wan-studio-input.png",{type:blob.type||"image/png"});
   const app=await Client.connect("zerogpu-aoti/wan2-2-fp8da-aoti-faster",{events:["data","status"]});
   directStatus("Submitting","Uploading the image and submitting the Wan 2.2 job.");
   const job=app.submit("/generate_video",[
     handle_file(file),
     prompt,
     6,
     "blurry, low quality, distorted, flicker, deformed anatomy, watermark, text",
     3.5,
     1,
     1,
     -1,
     true
   ]);
   let resultData=null, seenGenerating=false;
   for await (const msg of job){
     if(msg.type==="status"){
       const stage=msg.stage||msg.status||"pending";
       if(stage==="pending"){
         const pos=Number.isFinite(msg.position)?"Queue position "+(msg.position+1):"Waiting for a shared GPU";
         directStatus("In GPU queue",pos);
       }else if(stage==="generating"){
         seenGenerating=true;
         directStatus("Generating","Wan 2.2 is processing the clip. The service does not provide a reliable percentage.");
       }else if(stage==="error"){
         throw Error(msg.message||"The remote Space reported an error.");
       }
     }
     if(msg.type==="data")resultData=msg.data;
   }
   if(!resultData)throw Error("The Space ended without returning a video result.");
   let fileResult=Array.isArray(resultData)?resultData[0]:resultData;
   if(fileResult&&fileResult.video)fileResult=fileResult.video;
   let videoUrl=typeof fileResult==="string"?fileResult:(fileResult&&fileResult.url);
   if(!videoUrl&&fileResult&&fileResult.path)videoUrl="https://zerogpu-aoti-wan2-2-fp8da-aoti-faster.hf.space/file="+encodeURIComponent(fileResult.path);
   if(!videoUrl)throw Error("The returned video file could not be identified.");
   directStatus("Downloading video","Generation finished. Retrieving the MP4 into this browser.");
   const vr=await fetch(videoUrl);if(!vr.ok)throw Error("The generated file could not be downloaded (HTTP "+vr.status+").");
   lastDirectBlob=await vr.blob();
   const localUrl=URL.createObjectURL(lastDirectBlob);
   $("#directVideo").src=localUrl;$("#directVideo").classList.remove("hidden");$("#saveDirectVideo").classList.remove("hidden");
   $("#saveDirectVideo").onclick=()=>{const a=document.createElement("a");a.href=localUrl;a.download="wan-studio-"+Date.now()+".mp4";a.click()};
   await saveVideoToDB({id:Date.now(),prompt,created:new Date().toISOString(),local:true},lastDirectBlob);
   $("#libraryCount").textContent=(await getVideosFromDB()).length+" ITEMS";
   directStatus("Complete","Video saved to this browser's local library. Export important clips to Files or Photos as backup.",100);
   toast("Wan 2.2 video saved to your library.");
 }catch(e){
   directStatus("Generation failed",e.message+" Public Space queues, quota and replica routing can affect reliability.");
   toast("Wan 2.2: "+e.message);
 }finally{btn.disabled=false;btn.textContent="Generate image video directly ↗"}
}
$("#directGenerate").onclick=runDirectWan;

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
$("#importVideo").addEventListener("input",e=>{if(e.target.files&&e.target.files[0])importVideoFile(e.target.files[0])});
