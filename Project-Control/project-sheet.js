(function(){
"use strict";
const SEED_GROUPS=["เกาะล้าน","PIC","CAS","MR.TOM"];
const SEED_TASKS=[
{id:"ps-seed-001",group_name:"เกาะล้าน",details:"ตาราง PM",contact:"อาร์ม",status:"กำลังดำเนินการ",summary:"รอพี่ทอม/ทีมงานเกาะล้านตรวจสอบ",updated_at:"2026-12-08T00:00:00.000Z"},
{id:"ps-seed-002",group_name:"เกาะล้าน",details:"รายงาน เรื่องการล้างถุงผ้า filter bag แล้ว ให้ บ.เฟงหยู จีนรับรองเพื่อส่งให้ อ.ที่ปรึกษาเทศบาลพัทยา",contact:"อาร์ม",status:"กำลังดำเนินการ",summary:"รอพี่ทอมแต่งคำให้",updated_at:"2026-12-08T00:00:00.000Z"},
{id:"ps-seed-003",group_name:"เกาะล้าน",details:"ข้อมูลการตั้งค่า PLC",contact:"พี่ทอม",status:"กำลังดำเนินการ",summary:"-",updated_at:"2026-12-08T00:00:00.000Z"},
{id:"ps-seed-004",group_name:"PIC",details:"ซ่อมมอเตอร์ 6 ตัว",contact:"พี่หนุ่ม",status:"กำลังดำเนินการ",summary:"ถอดปั๊มออกมาแล้ว / รอคำสั่งจากพี่ทอม",updated_at:"2026-12-08T00:00:00.000Z"},
{id:"ps-seed-005",group_name:"PIC",details:"ทำหลังคาคลุมมอเตอร์",contact:"พี่หนุ่ม",status:"กำลังดำเนินการ",summary:"รอเข้าหน้างาน PIC",updated_at:"2026-12-08T00:00:00.000Z"},
{id:"ps-seed-006",group_name:"PIC",details:"แก้ไขราคา O&M",contact:"พี่ทอม",status:"กำลังดำเนินการ",summary:"รอแก้ราคาจากพี่ทอม",updated_at:"2026-12-08T00:00:00.000Z"},
{id:"ps-seed-007",group_name:"CAS",details:"สั่งใบมีด",contact:"พี่ดรีม",status:"กำลังดำเนินการ",summary:"รอคำสั่งจากพี่ทอม",updated_at:"2026-12-08T00:00:00.000Z"},
{id:"ps-seed-008",group_name:"MR.TOM",details:"ทำเล่ม Company Profile",contact:"พี่ทอม",status:"กำลังดำเนินการ",summary:"รอคำสั่งจากพี่ทอม",updated_at:"2026-12-08T00:00:00.000Z"}
];
let groups=SEED_GROUPS.slice(),tasks=SEED_TASKS.slice(),activeGroup="ทั้งหมด",loaded=false,busy=false;
const psFilters={group:"",details:"",contact:"",status:"",summary:"",updated:""};
const statuses=["กำลังดำเนินการ","รอดำเนินการ","รอตรวจสอบ","เสร็จสิ้น","ยกเลิก"];
const $=id=>document.getElementById(id);
const escPS=v=>typeof esc==="function"?esc(String(v??"")):String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const datePS=v=>v?new Date(v).toLocaleDateString("th-TH",{day:"2-digit",month:"short",year:"numeric"}):"—";
const stampPS=()=>new Date().toISOString();
async function loadPS(){
 if(!supabaseSession?.access_token)return;
 try{
  const [g,t]=await Promise.all([
   supabaseRequest("project_sheet_groups?select=name&order=name.asc",{method:"GET"}),
   supabaseRequest("project_sheet_tasks?select=id,group_name,details,contact,status,summary,updated_at,updated_by,followup_history&order=updated_at.desc",{method:"GET"})
  ]);
  if(!g?.length){
   await supabaseRequest("project_sheet_groups?on_conflict=name",{method:"POST",headers:{"Prefer":"resolution=ignore-duplicates,return=minimal"},body:JSON.stringify(SEED_GROUPS.map(name=>({name})))});
  }
  if(!t?.length){
   await supabaseRequest("project_sheet_tasks?on_conflict=id",{method:"POST",headers:{"Prefer":"resolution=ignore-duplicates,return=minimal"},body:JSON.stringify(SEED_TASKS.map(x=>({...x,updated_by:currentUser,followup_history:[]})))});
  }
  const [g2,t2]=await Promise.all([
   supabaseRequest("project_sheet_groups?select=name&order=name.asc",{method:"GET"}),
   supabaseRequest("project_sheet_tasks?select=id,group_name,details,contact,status,summary,updated_at,updated_by,followup_history&order=updated_at.desc",{method:"GET"})
  ]);
  groups=(g2||[]).map(x=>x.name);tasks=t2||[];loaded=true;
  if(currentView==="projectSheet")renderProjectSheet();
 }catch(err){console.error("Project Sheet load failed",err);showToast("โหลด Project Sheet ไม่สำเร็จ: "+err.message);}
}
async function saveTaskPS(row,isNew){
 const path=isNew?"project_sheet_tasks":"project_sheet_tasks?id=eq."+encodeURIComponent(row.id);
 await supabaseRequest(path,{method:isNew?"POST":"PATCH",headers:{"Prefer":"return=representation"},body:JSON.stringify(row)});
 const idx=tasks.findIndex(x=>x.id===row.id);if(idx<0)tasks.unshift(row);else tasks[idx]=row;
}
function statusTonePS(s){return s==="เสร็จสิ้น"?"done":s==="ยกเลิก"?"cancel":s==="รอตรวจสอบ"?"review":s==="รอดำเนินการ"?"pending":"active";}
function renderProjectSheet(){
 const host=$("pageContent");if(!host)return;
 const visible=tasks.filter(t=>activeGroup==="ทั้งหมด"||t.group_name===activeGroup);
 const q=(globalQuery||"").trim().toLowerCase();
 const rows=visible.filter(t=>{
  const globalMatch=!q||[t.group_name,t.details,t.contact,t.status,t.summary].join(" ").toLowerCase().includes(q);
  const match=(field,value)=>!psFilters[field]||String(value||"").toLowerCase().includes(psFilters[field].toLowerCase());
  return globalMatch&&match("group",t.group_name)&&match("details",t.details)&&match("contact",t.contact)&&match("status",t.status)&&match("summary",t.summary)&&match("updated",datePS(t.updated_at));
 });
 const unique=key=>Array.from(new Set(tasks.map(t=>String(t[key]||"")).filter(Boolean))).sort((a,b)=>a.localeCompare(b,"th"));
 const selectFilter=(key,items,label)=>'<select class="ps-header-filter" data-ps-filter="'+key+'" aria-label="กรอง'+label+'"><option value="">ทั้งหมด</option>'+items.map(v=>'<option value="'+escPS(v)+'" '+(psFilters[key]===v?"selected":"")+'>'+escPS(v)+'</option>').join("")+'</select>';
 const textFilter=(key,placeholder)=>'<input class="ps-header-filter" data-ps-filter="'+key+'" value="'+escPS(psFilters[key])+'" placeholder="'+placeholder+'" aria-label="กรอง'+placeholder+'">';
 host.innerHTML='<div class="page-heading ps-heading"><div><span class="ps-eyebrow">MR.TOM ENGINEERING · PROJECT FOLLOW-UP</span><h1>Project Sheet</h1><p>ติดตามงานและความคืบหน้าแยกตามกลุ่มโครงการ</p></div><div class="ps-head-actions"><button class="outline-button" id="psExport">Export Excel</button><button class="solid-button" id="psAddTask">+ Add Task</button></div></div>'+
 '<section class="panel ps-panel"><div class="ps-toolbar"><div class="ps-tabs"><button class="ps-tab '+(activeGroup==="ทั้งหมด"?"active":"")+'" data-ps-group="ทั้งหมด">All Projects <b>'+tasks.length+'</b></button>'+groups.map(g=>'<button class="ps-tab '+(activeGroup===g?"active":"")+'" data-ps-group="'+escPS(g)+'">'+escPS(g)+' <b>'+tasks.filter(t=>t.group_name===g).length+'</b></button>').join("")+'</div><button class="ps-add-group" id="psAddGroup">+ เพิ่มกลุ่ม</button></div>'+
 '<div class="ps-table-wrap"><table class="ps-table"><colgroup><col style="width:11%"><col style="width:23%"><col style="width:10%"><col style="width:13%"><col style="width:22%"><col style="width:11%"><col style="width:10%"></colgroup><thead><tr><th>โครงการ</th><th>รายละเอียดการดำเนินการ</th><th>ผู้ติดต่อ</th><th>สถานะ</th><th>สรุปการติดตาม</th><th>อัปเดตล่าสุด</th><th>จัดการ</th></tr><tr class="ps-filter-row"><th>'+selectFilter("group",groups,"โครงการ")+'</th><th>'+textFilter("details","ค้นหารายละเอียด...")+'</th><th>'+selectFilter("contact",unique("contact"),"ผู้ติดต่อ")+'</th><th>'+selectFilter("status",statuses,"สถานะ")+'</th><th>'+textFilter("summary","ค้นหาการติดตาม...")+'</th><th>'+textFilter("updated","ค้นหาวันที่...")+'</th><th><button type="button" class="ps-clear-filters" id="psClearFilters">ล้าง</button></th></tr></thead><tbody>'+
 (rows.length?rows.map(t=>'<tr><td><span class="ps-group-tag">'+escPS(t.group_name)+'</span></td><td class="ps-detail" title="'+escPS(t.details)+'">'+escPS(t.details)+'</td><td>'+escPS(t.contact)+'</td><td><span class="ps-status '+statusTonePS(t.status)+'">'+escPS(t.status)+'</span></td><td class="ps-summary" title="'+escPS(t.summary||"—")+'">'+escPS(t.summary||"—")+'</td><td class="ps-date">'+datePS(t.updated_at)+'</td><td><div class="ps-row-actions"><button data-ps-edit="'+escPS(t.id)+'" title="แก้ไข">แก้ไข</button><button data-ps-delete="'+escPS(t.id)+'" title="ลบ">ลบ</button></div></td></tr>').join(""):'<tr><td colspan="7" class="ps-empty">ไม่พบรายการที่ตรงกับตัวกรอง</td></tr>')+
 '</tbody></table></div><div class="ps-footnote">แสดง '+rows.length+' จาก '+visible.length+' รายการในกลุ่มนี้ · ใช้ตัวกรองใต้หัวตารางเพื่อค้นหาเฉพาะคอลัมน์</div></section>';
 $("psAddTask").onclick=()=>openTaskPS();
 $("psAddGroup").onclick=()=>addGroupPS();
 $("psExport").onclick=exportPS;
 $("psClearFilters").onclick=()=>{
  Object.keys(psFilters).forEach(k=>{psFilters[k]="";});
  activeGroup="ทั้งหมด";
  if(typeof globalQuery!=="undefined")globalQuery="";
  const globalSearch=document.querySelector('#globalSearch, #globalSearchInput, input[placeholder*="ค้นหาโปรเจ็กต์"]');
  if(globalSearch)globalSearch.value="";
  renderProjectSheet();
 };
 host.querySelectorAll("[data-ps-group]").forEach(b=>b.onclick=()=>{activeGroup=b.dataset.psGroup;renderProjectSheet();});
 host.querySelectorAll("[data-ps-edit]").forEach(b=>b.onclick=()=>openTaskPS(tasks.find(t=>t.id===b.dataset.psEdit)));
 host.querySelectorAll("[data-ps-delete]").forEach(b=>b.onclick=()=>deleteTaskPS(b.dataset.psDelete));
 host.querySelectorAll("[data-ps-filter]").forEach(el=>{
  const eventName=el.tagName==="SELECT"?"change":"input";
  el.addEventListener(eventName,()=>{
   const key=el.getAttribute("data-ps-filter");
   const value=String(el.value||"");
   const pos=(el.tagName==="INPUT"&&typeof el.selectionStart==="number")?el.selectionStart:null;
   psFilters[key]=value;
   renderProjectSheet();
   const next=host.querySelector('[data-ps-filter="'+key+'"]');
   if(next){
    next.focus();
    if(pos!==null&&typeof next.setSelectionRange==="function")next.setSelectionRange(pos,pos);
   }
  });
 });
 if(!loaded&&!busy){busy=true;loadPS().finally(()=>busy=false);}
}
function setupProjectSheetColumnResize(){
 const table=document.querySelector(".ps-table");if(!table)return;
 const count=7, key="mrtom-project-sheet-column-widths-v1";
 let widths=[13,24,10,13,20,12,8];
 try{const saved=JSON.parse(localStorage.getItem(key)||"null");if(Array.isArray(saved)&&saved.length===count&&saved.every(v=>Number.isFinite(v)&&v>=6))widths=saved;}catch(e){}
 const group=table.querySelector("colgroup")||document.createElement("colgroup");
 group.innerHTML=widths.map((w,i)=>'<col data-ps-col="'+i+'" style="width:'+w+'%">').join("");
 if(!group.parentNode)table.insertBefore(group,table.firstChild);
 table.querySelectorAll("thead th").forEach((th,i)=>{
  if(i>=count-1)return;
  th.classList.add("ps-resizable-th");
  if(!th.querySelector(".ps-col-resizer")){
   const grip=document.createElement("span");grip.className="ps-col-resizer";grip.setAttribute("role","separator");grip.setAttribute("aria-orientation","vertical");grip.setAttribute("aria-label","ปรับความกว้างคอลัมน์");
   th.appendChild(grip);
  }
 });
 table.querySelectorAll(".ps-col-resizer").forEach(grip=>{
  grip.addEventListener("pointerdown",function(e){
   e.preventDefault();e.stopPropagation();
   const th=grip.closest("th"),index=Array.from(th.parentElement.children).indexOf(th);
   const cols=Array.from(table.querySelectorAll("colgroup col"));
   if(index<0||index>=cols.length-1)return;
   const left=cols[index],right=cols[index+1],startX=e.clientX;
   const startLeft=left.getBoundingClientRect().width,startRight=right.getBoundingClientRect().width;
   const total=startLeft+startRight,min=75;
   grip.classList.add("dragging");document.body.classList.add("ps-column-resizing");
   grip.setPointerCapture(e.pointerId);
   const move=ev=>{
    const delta=ev.clientX-startX;
    const nextLeft=Math.max(min,Math.min(total-min,startLeft+delta));
    const nextRight=total-nextLeft;
    left.style.width=nextLeft+"px";right.style.width=nextRight+"px";
   };
   const finish=()=>{
    grip.classList.remove("dragging");document.body.classList.remove("ps-column-resizing");
    const widthsNow=cols.map(col=>col.getBoundingClientRect().width);
    const sum=widthsNow.reduce((a,b)=>a+b,0);
    try{localStorage.setItem(key,JSON.stringify(widthsNow.map(w=>+(w/sum*100).toFixed(3))));}catch(err){}
    grip.removeEventListener("pointermove",move);grip.removeEventListener("pointerup",finish);grip.removeEventListener("pointercancel",finish);
   };
   grip.addEventListener("pointermove",move);grip.addEventListener("pointerup",finish);grip.addEventListener("pointercancel",finish);
  });
 });
}

function openTaskPS(task){
 const t=task||{id:"",group_name:activeGroup==="ทั้งหมด"?(groups[0]||""):activeGroup,details:"",contact:"",status:"กำลังดำเนินการ",summary:"",followup_history:[]};
 $("modalRoot").innerHTML='<div class="modal-backdrop" id="psBackdrop"><section class="modal ps-modal"><div class="modal-head"><div><h2>'+(task?"แก้ไขรายการติดตาม":"เพิ่มรายการติดตาม")+'</h2><p>บันทึกข้อมูลการดำเนินงานของโครงการ</p></div><button class="icon-button" id="psClose">×</button></div><form id="psForm" class="modal-body ps-form"><label>กลุ่มโครงการ<select name="group_name" required>'+groups.map(g=>'<option '+(g===t.group_name?"selected":"")+'>'+escPS(g)+'</option>').join("")+'</select></label><label>รายละเอียดการดำเนินการ<textarea name="details" required rows="3">'+escPS(t.details)+'</textarea></label><label>ผู้ติดต่อ<input name="contact" value="'+escPS(t.contact)+'" placeholder="ชื่อผู้ติดต่อ / ผู้รับผิดชอบ"></label><label>สถานะ<select name="status">'+statuses.map(s=>'<option '+(s===t.status?"selected":"")+'>'+s+'</option>').join("")+'</select></label><label>สรุปการติดตาม<textarea name="summary" rows="3">'+escPS(t.summary)+'</textarea></label><p class="ps-form-error" id="psFormError"></p><div class="modal-actions"><button type="button" class="outline-button" id="psCancel">Cancel</button><button type="submit" class="solid-button">Save</button></div></form></section></div>';
 const close=()=>{$("modalRoot").innerHTML="";};
 $("psClose").onclick=$("psCancel").onclick=close;
 $("psBackdrop").onclick=e=>{if(e.target.id==="psBackdrop")close();};
 $("psForm").onsubmit=async e=>{
  e.preventDefault();const d=new FormData(e.currentTarget);const now=stampPS();
  const row={id:t.id||crypto.randomUUID(),group_name:String(d.get("group_name")),details:String(d.get("details")).trim(),contact:String(d.get("contact")).trim(),status:String(d.get("status")),summary:String(d.get("summary")).trim(),updated_at:now,updated_by:currentUser,followup_history:Array.isArray(t.followup_history)?t.followup_history:[]};
  if(task&&row.summary!==String(t.summary||""))row.followup_history.push({at:now,by:currentUser,text:row.summary});
  const btn=e.currentTarget.querySelector('[type="submit"]');btn.disabled=true;
  try{await saveTaskPS(row,!task);close();renderProjectSheet();showToast(task?"อัปเดตรายการแล้ว":"เพิ่มรายการแล้ว");}
  catch(err){$("psFormError").textContent=err.message;btn.disabled=false;}
 };
}
async function deleteTaskPS(id){
 const t=tasks.find(x=>x.id===id);if(!t||!confirm("ยืนยันลบรายการ \""+t.details+"\" หรือไม่?"))return;
 try{await supabaseRequest("project_sheet_tasks?id=eq."+encodeURIComponent(id),{method:"DELETE",headers:{"Prefer":"return=minimal"}});tasks=tasks.filter(x=>x.id!==id);renderProjectSheet();showToast("ลบรายการแล้ว");}
 catch(err){showToast("ลบไม่สำเร็จ: "+err.message);}
}
async function addGroupPS(){
 const name=prompt("ชื่อกลุ่มโครงการใหม่");if(!name||!name.trim())return;const clean=name.trim();
 if(groups.some(g=>g.toLowerCase()===clean.toLowerCase())){showToast("มีกลุ่มนี้อยู่แล้ว");return;}
 try{await supabaseRequest("project_sheet_groups",{method:"POST",headers:{"Prefer":"return=minimal"},body:JSON.stringify({name:clean})});groups.push(clean);groups.sort((a,b)=>a.localeCompare(b,"th"));activeGroup=clean;renderProjectSheet();showToast("เพิ่มกลุ่มโครงการแล้ว");}
 catch(err){showToast("เพิ่มกลุ่มไม่สำเร็จ: "+err.message);}
}
function exportPS(){
 const rows=[["โครงการ","รายละเอียดการดำเนินการ","ผู้ติดต่อ","สถานะ","สรุปการติดตาม","วันที่อัปเดต"],...tasks.filter(t=>activeGroup==="ทั้งหมด"||t.group_name===activeGroup).map(t=>[t.group_name,t.details,t.contact,t.status,t.summary,datePS(t.updated_at)])];
 const csv="\uFEFF"+rows.map(r=>r.map(v=>'"'+String(v??"").replace(/"/g,'""')+'"').join(",")).join("\r\n");
 const blob=new Blob([csv],{type:"text/csv;charset=utf-8;"}),url=URL.createObjectURL(blob),a=document.createElement("a");
 a.href=url;a.download="Project-Sheet-"+(activeGroup==="ทั้งหมด"?"All":activeGroup)+".csv";a.click();URL.revokeObjectURL(url);
}

/* Delegated capture handlers: keep Project Sheet controls interactive after
   the host app replaces pageContent during navigation/realtime refresh. */
document.addEventListener("click",function(event){
 const target=event.target instanceof Element?event.target:null;
 if(!target)return;
 const control=target.closest("#psAddTask,#psAddGroup,#psExport,[data-ps-group],[data-ps-edit],[data-ps-delete]");
 if(!control)return;
 event.preventDefault();
 event.stopImmediatePropagation();
 if(control.id==="psAddTask"){openTaskPS();return;}
 if(control.id==="psAddGroup"){addGroupPS();return;}
 if(control.id==="psExport"){exportPS();return;}
 if(control.hasAttribute("data-ps-group")){activeGroup=control.dataset.psGroup;renderProjectSheet();return;}
 if(control.hasAttribute("data-ps-edit")){openTaskPS(tasks.find(t=>String(t.id)===String(control.dataset.psEdit)));return;}
 if(control.hasAttribute("data-ps-delete")){deleteTaskPS(control.dataset.psDelete);return;}
},true);

window.renderProjectSheet=renderProjectSheet;
})();
