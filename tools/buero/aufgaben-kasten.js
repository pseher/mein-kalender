/* ================= Aufgaben-Block: Peters offene PlanFlink-Aufgaben (nur lesen) =================
   Steht im Raum „Kalender“ unter dem Termin-Kasten und braucht planflink-kasten.js (PF_PID, PF_UID, pfIso, pfDay, pfAdd, pfDiff).
   Quelle: public.docs, Sammlung 'tasks'. Feste SELECT-Abfrage nur auf PF_UID, kein Schlüssel im Browser, nichts wird geschrieben.
   Offen heißt wie in PlanFlink: done ist nicht true und state ist nicht 'no' ('no' = abgelehnter Aufgaben-Vorschlag). */
const PF_TK_OHNE=true; // Aufgaben ohne Datum eingeklappt unter „Irgendwann“ zeigen; false = weglassen
let PFT={st:'idle',at:0,rows:[],err:''};
async function pfTkLoad(force){
 if(PFT.st==='busy'||(!force&&PFT.at&&Date.now()-PFT.at<5*60e3))return;
 if(!MCP){PFT={st:'aus',at:0,rows:[],err:'Der Supabase-Connector ist in dieser Ansicht nicht verfügbar.'};pfTkPaint();return}
 PFT.st='busy';pfTkPaint();
 const E=pfIso(pfAdd(pfDay(pfIso(new Date())),7));
 const q=`select coalesce(json_agg(json_build_object('title',data->>'title','due',coalesce(data->>'due',''))),'[]'::json) as j
 from public.docs where user_id='${PF_UID}' and coll='tasks' and coalesce(data->>'done','false')<>'true' and coalesce(data->>'state','')<>'no'
 and (${PF_TK_OHNE?"coalesce(data->>'due','')='' or ":''}(data->>'due'<>'' and data->>'due'<='${E}'))`;
 try{
  if(!/^\d{4}-\d{2}-\d{2}$/.test(E)||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(PF_UID))throw new Error('Eingabe');
  const rows=(await srcSql(PF_PID,q)||[]).filter(Boolean).map(t=>({title:String(t.title||''),d:pfDay(t.due)}));
  rows.sort((x,y)=>(x.d?+x.d:Infinity)-(y.d?+y.d:Infinity)||x.title.localeCompare(y.title,'de'));
  PFT={st:'ok',at:Date.now(),rows,err:''};
 }catch(e){PFT={st:'fehler',at:Date.now(),rows:[],err:'Aufgaben konnten nicht geladen werden.'}}
 pfTkPaint()}
function pfTkHtml(){
 const busy=PFT.st==='busy',head=`<div class="pf-h"><b>PlanFlink · offene Aufgaben</b><button type="button" class="pf-r" data-pftkreload ${busy?'disabled':''}>${busy?'Lädt …':'Neu laden'}</button></div>`;
 if(busy&&!PFT.rows.length)return head+'<p class="pf-n">Aufgaben werden geladen …</p>';
 if(PFT.st==='aus'||PFT.st==='fehler')return head+`<p class="pf-n">${esc(PFT.err)}</p>`;
 if(PFT.st!=='ok'&&!busy)return head;
 const today=pfDay(pfIso(new Date())),WD=['So','Mo','Di','Mi','Do','Fr','Sa'],n=t=>pfDiff(today,t.d);
 const dat=d=>`${WD[d.getDay()]}, ${d.getDate()}.${d.getMonth()+1}.`;
 const row=t=>{const k=t.d?n(t):null,late=k!==null&&k<0;
  const wann=k===null?'ohne Datum':late?'überfällig':k===0?'heute':k===1?'morgen':dat(t.d);
  return `<div class="pf-e${late?' pf-late':''}"><i style="background:${late?'#e5484d':k===null?'#8a8f98':'#1f7a80'}"></i><time>${wann}</time><span><b>${esc(t.title||'(ohne Titel)')}</b>${late?`<small>seit ${dat(t.d)}${t.d.getFullYear()!==today.getFullYear()?t.d.getFullYear():''} fällig</small>`:''}</span></div>`};
 const late=PFT.rows.filter(t=>t.d&&n(t)<0),next=PFT.rows.filter(t=>t.d&&n(t)>=0&&n(t)<=7),ohne=PF_TK_OHNE?PFT.rows.filter(t=>!t.d):[];
 let h='';
 if(late.length)h+=`<h4 class="pf-d pf-dl">Überfällig (${late.length})</h4>`+late.map(row).join('');
 if(next.length)h+='<h4 class="pf-d">Heute und die nächsten 7 Tage</h4>'+next.map(row).join('');
 if(!h)h='<p class="pf-n">Nichts überfällig, nichts fällig in den nächsten 7 Tagen.</p>';
 if(ohne.length)h+=`<details class="pf-o"><summary>Irgendwann (${ohne.length})</summary>${ohne.map(row).join('')}</details>`;
 return head+h+`<p class="pf-f">Nur lesen · Stand ${new Date(PFT.at).toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'})}. Abhaken und Ändern in PlanFlink.</p>`}
function pfTkPaint(){const b=document.getElementById('pf-tk');if(b)b.innerHTML=pfTkHtml()}
document.addEventListener('click',e=>{if(e.target.closest('[data-pftkreload]'))pfTkLoad(true)});

/* Stil (zusätzlich zum Stil des Termin-Kastens):
.pf-dl,.pf-late time,.pf-late small{color:light-dark(#b4232a,#ff8a8a);opacity:1}.pf-o{margin-top:12px}.pf-o summary{cursor:pointer;font-weight:700;padding:10px 0}
*/
