/* ================= PlanFlink-Kasten: Peters Termine heute + 7 Tage (nur lesen) =================
   Quelle: PlanFlink-Datenbank (Supabase „mein-kalender“, Projekt vhwajjbrpibdurlovrrz), Tabelle public.docs, Sammlung 'events'.
   Zugriff: über den Supabase-Connector des Büros (claude.ai, Peters eigene Anmeldung). Kein Schlüssel im Browser.
   Gelesen wird mit einer festen SELECT-Abfrage nur Peters Konto (PF_UID). Nichts wird geschrieben.
   Nur Termine: Kontakt-halten, Fristen und Hinweise (Erinnerungs-Arten) bleiben draußen; Erinnerungen speichert PlanFlink ohnehin nicht als Termin.
   Google-Termine, die PlanFlink nur im Browser aus Google lädt, sind nicht in der Datenbank und erscheinen hier nicht. */
const PF_PID='vhwajjbrpibdurlovrrz',PF_UID='<PETERS-USER-ID>'; // im Büro eingetragen, nicht im Repo
const PF_SKIP=['contact','deadline','info'];
const PF_TYP={termin:'Termin',trip:'Reise',urlaub:'Urlaub',dienst:'Dienst',abholen:'Abholen',birthday:'Geburtstag',mina:'Umgang',anniversary:'Jahrestag'};
const PF_COL={termin:'#1f7a80',trip:'#3f6fd8',urlaub:'#2f9e6a',dienst:'#7a6cc4',abholen:'#d98e12',birthday:'#e5484d',mina:'#c2569a',anniversary:'#b5651d'};
let PF={st:'idle',at:0,rows:[],err:''};
const pfIso=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const pfDay=s=>{const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s||''));return m?new Date(+m[1],+m[2]-1,+m[3]):null};
const pfAdd=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x};
const pfDiff=(a,b)=>Math.round((pfDay(pfIso(b))-pfDay(pfIso(a)))/864e5);
// Wiederholung wie in PlanFlink: weekly/monthly/yearly/every2y, d1, wN, mN, yN, mwd (n-ter Wochentag)
function pfSpec(k){return({weekly:{u:'w',n:1},monthly:{u:'m',n:1},mwd:{u:'m',n:1,wd:1},yearly:{u:'y',n:1},every2y:{u:'y',n:2}})[k]||(/^([dwmy])(\d{1,3})$/.test(k||'')?{u:k[0],n:+k.slice(1)}:null)}
function pfOcc(e,from,to){
 const a=pfDay(e.from);if(!a)return[];const b=pfDay(e.to)||a,len=Math.max(0,pfDiff(a,b)),until=pfDay(e.until),sp=pfSpec(e.repeat),out=[];
 const hit=s=>{const en=pfAdd(s,len);if(en>=from&&s<=to&&(!until||s<=until))out.push({s,en})};
 if(!sp){hit(a);return out}
 if(sp.u==='d'||sp.u==='w'){const step=sp.n*(sp.u==='w'?7:1);let k=Math.max(0,Math.floor((pfDiff(a,from)-len)/step));for(let s=pfAdd(a,k*step);s<=to;s=pfAdd(a,++k*step))hit(s);return out}
 for(let i=0;i<600;i++){const mo=sp.u==='y'?i*12*sp.n:i*sp.n;let s;
  if(sp.wd){const nth=Math.ceil(a.getDate()/7),y=a.getFullYear(),m=a.getMonth()+mo,f=new Date(y,m,1),off=(a.getDay()-f.getDay()+7)%7;s=new Date(y,m,1+off+(nth-1)*7);if(s.getMonth()!==((m%12)+12)%12)continue}
  else{s=new Date(a.getFullYear(),a.getMonth()+mo,a.getDate());if(s.getDate()!==a.getDate())continue}
  if(s>to)break;hit(s)}
 return out}
async function pfLoad(force){
 if(PF.st==='busy'||(!force&&PF.at&&Date.now()-PF.at<5*60e3))return;
 if(!MCP){PF={st:'aus',at:0,rows:[],err:'Der Supabase-Connector ist in dieser Ansicht nicht verfügbar.'};pfPaint();return}
 PF.st='busy';pfPaint();
 const t0=new Date(),today=pfDay(pfIso(t0)),end=pfAdd(today,7),T=pfIso(today),E=pfIso(end);
 // feste, nur lesende Abfrage; Datumswerte sind geprüft (JJJJ-MM-TT), sonst nichts aus der Seite
 const q=`select coalesce(json_agg(json_build_object('id',id,'type',data->>'type','title',data->>'title','from',data->>'from','to',data->>'to','time',data->>'time','endTime',data->>'endTime','repeat',data->>'repeat','until',data->>'until','place',data->>'place','birthYear',data->>'birthYear')),'[]'::json) as j
 from public.docs where user_id='${PF_UID}' and coll='events' and coalesce(data->>'type','termin') not in (${PF_SKIP.map(x=>`'${x}'`).join(',')})
 and data->>'from'<='${E}' and ((coalesce(nullif(data->>'repeat',''),'none')='none' and coalesce(nullif(data->>'to',''),data->>'from')>='${T}') or (coalesce(nullif(data->>'repeat',''),'none')<>'none' and (coalesce(data->>'until','')='' or data->>'until'>='${T}')))`;
 try{
  if(!/^\d{4}-\d{2}-\d{2}$/.test(T)||!/^\d{4}-\d{2}-\d{2}$/.test(E)||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(PF_UID))throw new Error('Eingabe');
  const list=await srcSql(PF_PID,q)||[],rows=[];
  for(const e of list){if(!e||PF_SKIP.includes(e.type))continue;
   for(const o of pfOcc(e,today,end))rows.push({...e,s:o.s<today?today:o.s,en:o.en,lauf:o.s<today})}
  rows.sort((x,y)=>x.s-y.s||String(x.time||'99').localeCompare(String(y.time||'99'))||String(x.title).localeCompare(String(y.title)));
  PF={st:'ok',at:Date.now(),rows,err:''};
 }catch(e){PF={st:'fehler',at:Date.now(),rows:[],err:'Termine konnten nicht geladen werden.'}}
 pfPaint()}
function pfHtml(){
 const head=`<div class="pf-h"><b>PlanFlink · heute und die nächsten 7 Tage</b><button type="button" class="pf-r" data-pfreload ${PF.st==='busy'?'disabled':''}>${PF.st==='busy'?'Lädt …':'Neu laden'}</button></div>`;
 if(PF.st==='busy'&&!PF.rows.length)return head+'<p class="pf-n">Termine werden geladen …</p>';
 if(PF.st==='aus'||PF.st==='fehler')return head+`<p class="pf-n">${esc(PF.err)}</p>`;
 if(PF.st!=='ok')return head;
 const today=pfDay(pfIso(new Date())),WD=['So','Mo','Di','Mi','Do','Fr','Sa'],MO=['Jan.','Feb.','März','Apr.','Mai','Juni','Juli','Aug.','Sep.','Okt.','Nov.','Dez.'];
 const lbl=d=>{const n=pfDiff(today,d);return n===0?'Heute':n===1?'Morgen':`${WD[d.getDay()]}, ${d.getDate()}. ${MO[d.getMonth()]}`};
 let h='',last='';
 for(const r of PF.rows){const k=pfIso(r.s);if(k!==last){h+=`<h4 class="pf-d">${esc(lbl(r.s))}</h4>`;last=k}
  const zeit=r.lauf?'läuft':r.time?(r.endTime?`${r.time}–${r.endTime}`:r.time):(pfDiff(r.s,r.en)>0?'ab heute':'ganztägig');
  const bis=pfDiff(r.s,r.en)>0||r.lauf?` · bis ${r.en.getDate()}.${r.en.getMonth()+1}.`:'';
  const alt=r.type==='birthday'&&+r.birthYear>1900?` · wird ${r.s.getFullYear()-r.birthYear}`:'';
  h+=`<div class="pf-e"><i style="background:${PF_COL[r.type]||'#1f7a80'}"></i><time>${esc(zeit)}</time><span><b>${esc(r.title||'(ohne Titel)')}</b><small>${esc((PF_TYP[r.type]||'Termin')+alt+bis+(r.place?' · '+r.place:''))}</small></span></div>`}
 if(!PF.rows.length)h='<p class="pf-n">Keine Termine in den nächsten 7 Tagen.</p>';
 return head+h+`<p class="pf-f">Nur lesen · aus deinem PlanFlink-Konto · Stand ${new Date(PF.at).toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'})}. Neue Termine legst du in PlanFlink an.</p>`}
function pfPaint(){const b=document.getElementById('pf-box');if(b)b.innerHTML=pfHtml()}
document.addEventListener('click',e=>{if(e.target.closest('[data-pfreload]'))pfLoad(true)});

/* Stil (im Büro im <style>-Block):
.pf{background:var(--pan);border-radius:16px;padding:14px 16px;box-shadow:var(--sh);margin:0 0 14px}.pf-h{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:6px}.pf-r{flex:none;white-space:nowrap;font:inherit;font-size:14px;font-weight:700;border:1px solid currentColor;background:none;color:#1f7a80;border-radius:999px;padding:6px 12px;min-height:36px;cursor:pointer}.pf-d{margin:12px 0 4px;font-size:14px;text-transform:uppercase;letter-spacing:.04em;opacity:.75}.pf-e{display:grid;grid-template-columns:10px 112px 1fr;gap:10px;align-items:start;padding:7px 0;border-top:1px solid light-dark(#e6e2dc,#2f3540)}.pf-e i{width:10px;height:10px;border-radius:50%;margin-top:7px}.pf-e time{font-weight:700;font-variant-numeric:tabular-nums}.pf-e small{display:block;opacity:.75}.pf-n{margin:8px 0}.pf-f{margin:10px 0 0;font-size:13px;opacity:.7}
*/
