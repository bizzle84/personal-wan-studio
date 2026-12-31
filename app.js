$("#loadVipeakModels").onclick=async()=>{
 const button=$("#loadVipeakModels"),status=$("#vipeakStatus"),output=$("#vipeakCatalog");
 button.disabled=true;button.textContent="Checking public catalogue…";
 status.textContent="Reading model availability and published pricing only. No generation request is being made.";
 output.replaceChildren();
 try{
  const response=await fetch("/api/vipeak-models",{cache:"no-store"});
  const data=await response.json();
  if(!response.ok)throw Error(data.error||"Catalogue request failed.");
  const catalogue=data.catalogue;
  const keyName=k=>String(k).replace(/([A-Z])/g," $1").replace(/[_-]/g," ").replace(/\b\w/g,c=>c.toUpperCase());
  const modelArrays=[];
  const seen=new Set();
  function scan(value,path="catalogue",depth=0){
   if(!value||typeof value!=="object"||depth>7||seen.has(value))return;
   seen.add(value);
   if(Array.isArray(value)){
    const objects=value.filter(x=>x&&typeof x==="object"&&!Array.isArray(x));
    const modelish=objects.filter(x=>Object.keys(x).some(k=>/^(id|model|modelId|model_id|provider|name|displayName)$/i.test(k)));
    if(modelish.length)modelArrays.push({path,items:modelish});
    value.forEach((v,i)=>scan(v,path+" "+(i+1),depth+1));
   }else Object.entries(value).forEach(([k,v])=>scan(v,path+" / "+keyName(k),depth+1));
  }
  scan(catalogue);
  const unique=[];
  const ids=new Set();
  for(const group of modelArrays)for(const model of group.items){
   const id=String(model.id||model.model||model.modelId||model.model_id||model.name||JSON.stringify(model));
   if(!ids.has(id)){ids.add(id);unique.push(model)}
  }
  const heading=document.createElement("div");
  heading.className="vipeak-summary";
  heading.textContent=unique.length?unique.length+" model entries found":"Catalogue received";
  output.append(heading);
  if(unique.length){
   const list=document.createElement("div");list.className="vipeak-model-list";
   unique.forEach(model=>{
    const card=document.createElement("article");card.className="vipeak-model-card";
    const title=document.createElement("b");
    title.textContent=String(model.name||model.displayName||model.model||model.id||"Unnamed model");
    card.append(title);
    const subtitle=document.createElement("div");subtitle.className="vipeak-model-meta";
    subtitle.textContent=[model.provider,model.id||model.modelId||model.model_id].filter(Boolean).join(" · ");
    if(subtitle.textContent)card.append(subtitle);
    const fields=document.createElement("div");fields.className="vipeak-model-fields";
    const preferred=/price|cost|credit|rate|resolution|duration|status|enabled|available|capabil|type|mode|ratio|dimension/i;
    Object.entries(model).filter(([k,v])=>! /^(name|displayName|model|id|provider)$/i.test(k)&&v!==null&&typeof v!=="object"&&(preferred.test(k)||typeof v==="boolean")).slice(0,12).forEach(([k,v])=>{
     const line=document.createElement("div");line.className="vipeak-model-field";
     const label=document.createElement("span");label.textContent=keyName(k);
     const val=document.createElement("strong");val.textContent=String(v);
     line.append(label,val);fields.append(line);
    });
    if(fields.childNodes.length)card.append(fields);
    list.append(card);
   });
   output.append(list);
  }else{
   const note=document.createElement("p");note.className="vipeak-model-meta";
   note.textContent="The provider returned a catalogue, but its model list format was not recognised. Open the raw response below to inspect it.";
   output.append(note);
  }
  const details=document.createElement("details");details.className="vipeak-raw-details";
  const summary=document.createElement("summary");summary.textContent="Developer details · raw catalogue";
  const pre=document.createElement("pre");pre.textContent=JSON.stringify(catalogue,null,2);
  details.append(summary,pre);output.append(details);
  status.textContent="Catalogue retrieved. Read-only check complete; no credits were used. Generation remains disabled.";
 }catch(error){
  status.textContent="Could not retrieve Vipeak catalogue: "+(error.message||String(error));
 }finally{
  button.disabled=false;button.textContent="Refresh Vipeak models and prices ↗";
 }
};