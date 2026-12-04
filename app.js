const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const KEY='mare-v1';
const OAUTH_CLIENT_ID='664757578741-vrqsegi1f8mth8t9aone9ji4fgmg9l7b.apps.googleusercontent.com';
const SCOPES='https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/drive.appdata https://www.googleapis.com/auth/userinfo.profile https://www.googleapis.com/auth/userinfo.email';

let S={items:[],fin:[],pats:[],notes:{},skip:[],st:{},resch:[],remind:0,lbl:{},prof:{name:'',reg:'',doc:'',city:''},theme:'auto',tax:0,goal:0,work:{s:'08:00',e:'18:00',min:50,days:[1,2,3,4,5]},cats:'Aluguel da sala, Supervisão, Conselho (CRP), Materiais, Impostos, Outros',msg:'Olá, {nome}! Passando para confirmar nossa sessão em {data}, às {hora}. Até lá!',gtravel:{},updatedAt:0};
try{S=Object.assign(S,JSON.parse(localStorage.getItem(KEY)||'{}'))}catch(e){}
if(!S.prof)S.prof={name:'',reg:'',doc:'',city:''};
if(!S.notes)S.notes={};

let driveTimer=null;
const save=(skipCloud=false)=>{
  S.updatedAt=Date.now();
  try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){toast('Não foi possível salvar neste navegador.')}
  if(!skipCloud&&token){
    clearTimeout(driveTimer);
    $('#driveStatus').textContent='Backup na nuvem: salvando alterações...';
    driveTimer=setTimeout(()=>syncDrive(true),2500);
  }
};

const D0={pac:'Paciente',clt:'CLT',ses:'Sessão',ev:'Compromisso',oth:'outros momentos'},N=k=>(S.lbl&&S.lbl[k])||D0[k];
const cats=()=>S.cats.split(',').map(x=>x.trim()).filter(Boolean);
const uid=()=>Math.random().toString(36).slice(2,10);
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const brl=v=>(+v||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const today=()=>{const d=new Date();return new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,10)};
const mins=t=>{const[h,m]=t.split(':').map(Number);return h*60+m};
const hhmm=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
function toast(m){const t=$('#toast');t.textContent=m;t.classList.add('on');setTimeout(()=>t.classList.remove('on'),2600)}

/* abas */
$$('nav button').forEach(b=>b.onclick=()=>{
  $$('nav button').forEach(x=>x.classList.toggle('on',x===b));
  $$('section').forEach(s=>s.classList.toggle('on',s.id===b.dataset.tab));renderAll();
});

/* ---------- AGENDA ---------- */
let cur=today(),G={},token=null,tclient=null,userProfile=null;
const DIAS=['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'];
const RRULE_DAYS=['SU','MO','TU','WE','TH','FR','SA'];
$('#rDays').innerHTML=DIAS.map((d,i)=>`<label><input type="checkbox" value="${i}">${d}</label>`).join('');
$('#iDate').value=cur;
$('#iType').onchange=()=>{const f=$('#iType').value==='fixo';$('#rDays').hidden=!f;$('#rDate').hidden=f};
function setDay(d){cur=d;$('#date').value=d;fetchG();renderAgenda()}
$('#date').onchange=e=>e.target.value&&setDay(e.target.value);
const iso=d=>new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,10);
const addDays=(s,n)=>{const d=new Date(s+'T12:00');d.setDate(d.getDate()+n);return iso(d)};
const wstart=s=>addDays(s,-new Date(s+'T12:00').getDay());
let view='d';
function shift(n){if(view==='m'){const d=new Date(cur+'T12:00');d.setDate(1);d.setMonth(d.getMonth()+n);setDay(iso(d))}else setDay(addDays(cur,view==='w'?7*n:n))}
$('#prev').onclick=()=>shift(-1);$('#next').onclick=()=>shift(1);

/* ---------- GOOGLE CALENDAR API (LEITURA, ESCRITA E INSTÂNCIAS RECORRENTES) ---------- */
async function gcalCreateEvent({title,date,start,end,place,days,freq}){
  if(!token)return null;
  const tz=Intl.DateTimeFormat().resolvedOptions().timeZone||'America/Sao_Paulo';
  const body={
    summary:title,
    location:place||'',
    description:'Criado pelo Compasso',
    start:{dateTime:`${date}T${start}:00`,timeZone:tz},
    end:{dateTime:`${date}T${end}:00`,timeZone:tz}
  };
  if(days&&days.length){
    const byday=days.map(d=>RRULE_DAYS[d]).join(',');
    const intv=freq==='q'?';INTERVAL=2':'';
    body.recurrence=[`RRULE:FREQ=WEEKLY${intv};BYDAY=${byday}`];
  }
  try{
    const r=await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events',{
      method:'POST',
      headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
      body:JSON.stringify(body)
    });
    if(!r.ok)return null;
    const j=await r.json();
    return j.id||null;
  }catch(e){return null}
}

async function gcalDeleteEvent(gEventId){
  if(!token||!gEventId)return;
  try{
    await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(gEventId)}`,{
      method:'DELETE',
      headers:{Authorization:'Bearer '+token}
    });
  }catch(e){}
}

async function gcalModifyInstance(recurringEventId, targetDate, newSlot){
  if(!token||!recurringEventId)return null;
  try{
    const tMin=new Date(targetDate+'T00:00:00').toISOString();
    const tMax=new Date(targetDate+'T23:59:59').toISOString();
    const r=await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(recurringEventId)}/instances?timeMin=${tMin}&timeMax=${tMax}`,{
      headers:{Authorization:'Bearer '+token}
    });
    if(!r.ok)return null;
    const j=await r.json();
    const inst=(j.items||[])[0];
    if(!inst)return null;

    if(!newSlot){
      await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(inst.id)}`,{
        method:'DELETE',
        headers:{Authorization:'Bearer '+token}
      });
      return 'deleted';
    }else{
      const tz=Intl.DateTimeFormat().resolvedOptions().timeZone||'America/Sao_Paulo';
      const patchRes=await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(inst.id)}`,{
        method:'PATCH',
        headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
        body:JSON.stringify({
          summary:newSlot.title||inst.summary,
          start:{dateTime:`${newSlot.date}T${newSlot.start}:00`,timeZone:tz},
          end:{dateTime:`${newSlot.date}T${newSlot.end}:00`,timeZone:tz}
        })
      });
      if(patchRes.ok){
        const pj=await patchRes.json();
        return pj.id||inst.id;
      }
    }
  }catch(e){}
  return null;
}

$('#fItem').onsubmit=async e=>{
  e.preventDefault();
  const type=$('#iType').value;
  const it={id:uid(),type,title:$('#iTitle').value.trim(),start:$('#iStart').value,end:$('#iEnd').value,place:$('#iPlace').value.trim(),travel:+$('#iTravel').value||0};
  if(mins(it.end)<=mins(it.start))return toast('O fim precisa ser depois do início.');
  if(type==='fixo'){it.days=$$('#rDays input:checked').map(c=>+c.value);if(!it.days.length)return toast('Escolha ao menos um dia da semana.')}
  else{it.date=$('#iDate').value;if(!it.date)return toast('Escolha a data.')}

  if($('#iGcal').checked&&token){
    const baseDate=it.date||today();
    const gid=await gcalCreateEvent({title:it.title,date:baseDate,start:it.start,end:it.end,place:it.place,days:it.days});
    if(gid){it.gEventId=gid;toast('Adicionado e sincronizado com Google Calendar!')}
    else toast('Adicionado localmente (falha ao enviar ao Google).');
  }else{
    toast('Adicionado.');
  }

  S.items.push(it);save();e.target.reset();$('#iDate').value=cur;$('#iType').onchange();
  if(it.date)setDay(it.date);else renderAgenda();
  if(token)fetchG();
};

const LBL={fixo:'Fixo',lazer:'Lazer',google:'Google',get evento(){return N('ev')},get sessao(){return N('ses')}};
const paid=i=>S.fin.some(f=>f.pid===i.pid&&f.date===i.date);
function sessions(d){
  return [...S.pats.filter(p=>p.active!==false&&p.days.includes(new Date(d+'T12:00').getDay())&&d>=p.from&&!S.skip.includes(p.id+'|'+d)
    &&(p.freq!=='q'||Math.round((new Date(wstart(d)+'T12:00')-new Date(wstart(p.from)+'T12:00'))/6048e5)%2===0))
    .map(p=>({id:'s'+p.id,pid:p.id,type:'sessao',title:p.name,start:p.start,end:p.end,place:p.place,travel:p.travel||0,val:p.val,credits:p.credits||0})),
    ...S.resch.filter(r=>r.date===d).map(r=>{const p=S.pats.find(x=>x.id===r.pid);return p&&{id:'r'+r.id,pid:p.id,type:'sessao',title:p.name,start:r.start,end:r.end,place:p.place,travel:p.travel||0,val:p.val,credits:p.credits||0,re:true,gInstId:r.gInstId}}).filter(Boolean)];
}
function wa(i){
  const p=S.pats.find(x=>x.id===i.pid);let n=((p&&p.phone)||'').replace(/\D/g,'');if(!n)return'';if(n.length<=11)n='55'+n;
  const m=S.msg.replace('{nome}',p.name).replace('{data}',new Date(i.date+'T12:00').toLocaleDateString('pt-BR',{weekday:'long',day:'numeric',month:'long'})).replace('{hora}',i.start);
  return `<a class="tag" style="background:var(--mint);text-decoration:none" target="_blank" rel="noopener" href="https://wa.me/${n}?text=${encodeURIComponent(m)}">Lembrar</a>`;
}
function sesCtl(i,pd){
  const k=i.pid+'|'+i.date,st=S.st[k]||'',o=(v,t)=>`<option value="${v}"${st===v?' selected':''}>${t}</option>`;
  const credBtn=(!pd&&i.credits>0&&st!=='fj')?`<button class="tag" style="background:var(--lav)" data-usecred="${k}">Usar crédito (${i.credits})</button>`:'';
  const recBtn=pd?`<button class="tag" style="background:var(--bg)" data-rec="${k}">Recibo</button>`:'';
  const nCount=(S.notes[i.pid]||[]).length;
  return `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px"><select class="sel" data-st="${k}" aria-label="Situação da sessão">${o('','Agendada')}${o('ok','Realizada')}${o('f','Faltou (cobrar)')}${o('fj','Faltou (avisou)')}</select>
    ${st==='fj'?'':`<button class="tag ${pd?'ok':'pd'}" data-pay="${k}">${pd?'Pago ✓':'Registrar pagamento'}</button>`}${credBtn}${recBtn}
    <button class="tag" style="background:var(--bg)" data-notes="${i.pid}|${i.date}">📝 Notas${nCount?` (${nCount})`:''}</button>
    ${wa(i)}<button class="tag" style="background:var(--sky)" data-re="${k}">Remarcar</button></div>`;
}
function dayItems(d){
  const wd=new Date(d+'T12:00').getDay();
  const localGids=new Set([
    ...S.items.map(x=>x.gEventId),
    ...S.pats.map(x=>x.gEventId),
    ...S.resch.map(x=>x.gInstId)
  ].filter(Boolean));
  const localPatGids=new Set(S.pats.map(x=>x.gEventId).filter(Boolean));
  const gList=(G[d]||[]).filter(g=>!localGids.has(g.id)&&!localPatGids.has(g.recurringEventId));
  return [...S.items.filter(i=>i.type==='fixo'?i.days.includes(wd):i.date===d),...sessions(d),...gList]
    .map(i=>({...i,date:d,travel:i.g?(S.gtravel[i.id]||0):(i.travel||0)}))
    .map(i=>({...i,eff:mins(i.start)-i.travel})).sort((a,b)=>a.eff-b.eff);
}
function tlHTML(list){
  let html='',pe=null;
  list.forEach(i=>{
    const e=mins(i.end),c=pe!==null&&i.eff<pe,ses=i.type==='sessao',pd=ses&&paid(i);
    if(pe!==null&&!c&&i.eff-pe>=60)html+=`<div class="gap">Livre das ${hhmm(pe)} às ${hhmm(i.eff)}</div>`;
    if(i.travel>0)html+=`<div class="trv">Deslocamento de ${i.travel} min · saia às ${hhmm(i.eff)}${i.place?' para '+esc(i.place):''}</div>`;
    html+=`<div class="ev ${i.type}${c?' warn':''}"><div class="t">${i.start}–${i.end}</div>
      <div class="x"><b>${esc(i.title)}</b><small>${LBL[i.type]}${i.re?' (remarcada)':''}${i.place&&!i.travel?' · '+esc(i.place):''}${i.gEventId?' · ☁ Google':''}${c?' · conflito de horário':''}</small>
      ${i.g?`<input class="mini" type="number" min="0" step="5" value="${i.travel}" data-g="${esc(i.id)}" aria-label="Deslocamento em minutos"> <small style="display:inline">min de deslocamento</small>`:''}
      ${ses?sesCtl(i,pd):''}</div>
      ${ses?`<button class="del" data-skip="${i.pid}|${i.date}" aria-label="Cancelar sessão neste dia" title="Cancelar sessão neste dia">✕</button>`:i.g?'':`<button class="del" data-del="${i.id}" aria-label="Remover">✕</button>`}</div>`;
    pe=Math.max(pe??0,e);
  });
  return html;
}
const LEG='<p class="note">Rosa: sessões · lilás: fixos · menta: lazer · pêssego: compromissos · azul: Google. Toque em um dia para abri-lo.</p>';
function renderAgenda(){
  $$('#seg button').forEach(b=>b.classList.toggle('on',b.dataset.v===view));
  $('#agenda').classList.toggle('wide',view!=='d');
  const d=new Date(cur+'T12:00'),f=o=>d.toLocaleDateString('pt-BR',o),T=today();
  if(view==='d'){
    $('#dtitle').textContent=f({weekday:'long',day:'numeric',month:'long'});
    const l=dayItems(cur);$('#tl').innerHTML=l.length?tlHTML(l):'<div class="empty">Dia livre. Que tal planejar um momento de lazer?</div>';return;
  }
  if(view==='w'){
    const ws=wstart(cur),sh=x=>new Date(x+'T12:00').toLocaleDateString('pt-BR',{day:'numeric',month:'short'});
    $('#dtitle').textContent=sh(ws)+' a '+sh(addDays(ws,6));
    $('#tl').innerHTML='<div class="wk">'+[0,1,2,3,4,5,6].map(k=>{const x=addDays(ws,k),l=dayItems(x);
      return `<button class="wd${x===T?' hoje':''}" data-go="${x}"><b>${DIAS[k]} ${x.slice(8)}</b>${l.slice(0,6).map(i=>`<div class="mi c-${i.type}">${i.start} ${esc(i.title)}</div>`).join('')}${l.length>6?`<div class="note">+${l.length-6}</div>`:''}</button>`}).join('')+'</div>'+LEG;return;
  }
  const y=d.getFullYear(),m=d.getMonth(),nd=new Date(y,m+1,0).getDate();
  $('#dtitle').textContent=f({month:'long',year:'numeric'});
  let h=DIAS.map(x=>`<div class="h">${x}</div>`).join('')+'<div></div>'.repeat(new Date(y,m,1).getDay());
  for(let k=1;k<=nd;k++){const x=iso(new Date(y,m,k,12)),l=dayItems(x);
    h+=`<button class="mc${x===T?' hoje':''}" data-go="${x}"><b>${k}</b><div>${l.slice(0,8).map(i=>`<span class="dot c-${i.type}"></span>`).join('')}</div>${l.length?`<small class="note">${l.length}</small>`:''}</button>`}
  $('#tl').innerHTML='<div class="mo">'+h+'</div>'+LEG;
}

document.addEventListener('click',async e=>{
  const t=e.target.closest('[data-del],[data-skip],[data-pay],[data-usecred],[data-rec],[data-frec],[data-notes],[data-delnote],[data-go],[data-v],[data-re]');if(!t)return;const D=t.dataset;
  if(D.del&&confirm('Remover este item?')){
    const it=S.items.find(i=>i.id===D.del);
    if(it&&it.gEventId)await gcalDeleteEvent(it.gEventId);
    S.items=S.items.filter(i=>i.id!==D.del);save();renderAll();
  }
  if(D.skip&&confirm('Cancelar esta sessão só neste dia?')){
    const[pid,date]=D.skip.split('|');
    const p=S.pats.find(x=>x.id===pid);
    const reObj=S.resch.find(r=>r.pid===pid&&r.date===date);
    if(token){
      if(reObj&&reObj.gInstId)await gcalDeleteEvent(reObj.gInstId);
      else if(p&&p.gEventId)await gcalModifyInstance(p.gEventId,date,null);
    }
    S.skip.push(D.skip);
    S.resch=S.resch.filter(r=>!(r.pid===pid&&r.date===date));
    save();renderAll();if(token)fetchG();
  }
  if(D.pay){const[pid,date]=D.pay.split('|'),p=S.pats.find(x=>x.id===pid);
    if(p&&!paid({pid,date})){S.fin.push({id:uid(),kind:'pac',date,name:p.name,value:p.val,paid:true,pid});save();renderAll();toast('Pagamento registrado em Finanças.')}}
  if(D.usecred){const[pid,date]=D.usecred.split('|'),p=S.pats.find(x=>x.id===pid);
    if(p&&p.credits>0&&!paid({pid,date})){
      p.credits--;
      S.fin.push({id:uid(),kind:'pac',date,name:p.name+' (crédito pacote)',value:0,paid:true,pid});
      save();renderAll();toast(`Crédito utilizado! Restam ${p.credits} para ${p.name}.`);
    }}
  if(D.rec){const[pid,date]=D.rec.split('|'),p=S.pats.find(x=>x.id===pid),f=S.fin.find(x=>x.pid===pid&&x.date===date);
    if(p)openReceipt({patName:p.name,patCpf:p.cpf,date,val:f&&f.value?f.value:p.val})}
  if(D.frec){const f=S.fin.find(x=>x.id===D.frec);
    if(f){const p=S.pats.find(x=>x.id===f.pid||x.name===f.name);openReceipt({patName:f.name,patCpf:p?p.cpf:'',date:f.date,val:f.value})}}
  if(D.notes){const[pid,dt]=D.notes.split('|');openNotes(pid,dt||today())}
  if(D.delnote&&confirm('Apagar esta anotação clínica?')){
    const[pid,nid]=D.delnote.split('|');
    S.notes[pid]=(S.notes[pid]||[]).filter(x=>x.id!==nid);
    save();renderNotesList(pid);renderAll();
  }
  if(D.go){view='d';setDay(D.go);$('#dlgSearch').close()}
  if(D.v){view=D.v;setDay(cur)}
  if(D.re){const[pid,date]=D.re.split('|'),p=S.pats.find(x=>x.id===pid),it=dayItems(date).find(i=>i.pid===pid);
    if(p&&it){reKey=D.re;$('#reT').textContent='Remarcar sessão de '+p.name;$('#reD').value=date;$('#reS').value=it.start;$('#reE').value=it.end;$('#dlg').showModal()}}
});
document.addEventListener('change',e=>{const g=e.target.dataset.g,st=e.target.dataset.st;if(g){S.gtravel[g]=+e.target.value||0;save();renderAll()}
  if(st){e.target.value?S.st[st]=e.target.value:delete S.st[st];save();renderAll()}});
function renderAll(){renderAgenda();renderHome();renderPats();renderFin();renderSlots()}

/* ---------- EVOLUÇÃO CLÍNICA / PRONTUÁRIO ---------- */
let activeNotePid=null;
function openNotes(pid,defaultDate){
  const p=S.pats.find(x=>x.id===pid);if(!p)return;
  activeNotePid=pid;
  $('#notesTitle').textContent='Prontuário · '+p.name;
  $('#noteDate').value=defaultDate||today();
  $('#noteText').value='';
  renderNotesList(pid);
  $('#dlgNotes').showModal();
}
function renderNotesList(pid){
  const list=(S.notes[pid]||[]).slice().sort((a,b)=>b.date.localeCompare(a.date)||(b.ts||0)-(a.ts||0));
  $('#notesList').innerHTML=list.length?list.map(n=>`<div class="note-entry">
    <div style="display:flex;justify-content:space-between;align-items:center">
      <small>${new Date(n.date+'T12:00').toLocaleDateString('pt-BR')} · registrado às ${n.time||'--:--'}</small>
      <button class="del" data-delnote="${pid}|${n.id}" title="Apagar nota">✕</button>
    </div>
    <div style="white-space:pre-wrap;font-size:.94rem">${esc(n.text)}</div>
  </div>`).join(''):'<p class="note" style="text-align:center">Nenhuma evolução clínica registrada para este paciente ainda.</p>';
}
$('#fNote').onsubmit=e=>{
  e.preventDefault();
  if(!activeNotePid)return;
  const txt=$('#noteText').value.trim();if(!txt)return;
  const now=new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
  S.notes[activeNotePid]=S.notes[activeNotePid]||[];
  S.notes[activeNotePid].push({id:uid(),date:$('#noteDate').value,time:now,ts:Date.now(),text:txt});
  save();$('#noteText').value='';renderNotesList(activeNotePid);renderAll();toast('Evolução clínica salva.');
};
$('#btnCloseNotes').onclick=()=>$('#dlgNotes').close();

/* ---------- GOOGLE OAUTH, PERFIL, CALENDAR & DRIVE ---------- */
async function fetchUserProfile(){
  if(!token)return;
  try{
    const r=await fetch('https://www.googleapis.com/oauth2/v3/userinfo',{headers:{Authorization:'Bearer '+token}});
    if(r.ok){
      userProfile=await r.json();
      $('#uName').textContent=userProfile.given_name||userProfile.name||userProfile.email;
      if(userProfile.picture){
        $('#uPic').src=userProfile.picture;$('#uPic').hidden=false;
        $('#cfgPic').src=userProfile.picture;$('#cfgPic').hidden=false;
      }
      $('#gBadge').textContent='Conectado';
      $('#gBadge').classList.add('on');
      $('#gstatus').textContent=`Conectado como ${userProfile.name} (${userProfile.email}).`;
      $('#conn').textContent='Trocar conta Google';
    }
  }catch(e){}
}

let driveFileId=null;
async function syncDrive(silent=false){
  if(!token)return;
  try{
    if(!driveFileId){
      const q=encodeURIComponent("name='compasso-cloud.json' and 'appDataFolder' in parents and trashed=false");
      const listRes=await fetch(`https://www.googleapis.com/drive/v3/files?q=${q}&spaces=appDataFolder&fields=files(id,modifiedTime)`,{headers:{Authorization:'Bearer '+token}});
      if(!listRes.ok)throw new Error('list');
      const listJson=await listRes.json();
      if(listJson.files&&listJson.files.length){
        driveFileId=listJson.files[0].id;
        const getRes=await fetch(`https://www.googleapis.com/drive/v3/files/${driveFileId}?alt=media`,{headers:{Authorization:'Bearer '+token}});
        if(getRes.ok){
          const cloudData=await getRes.json();
          if((cloudData.updatedAt||0)>(S.updatedAt||0)){
            S=Object.assign(S,cloudData);
            save(true);applyUI();renderAll();
            $('#driveStatus').textContent='Backup na nuvem: dados restaurados do Google Drive.';
            if(!silent)toast('Dados sincronizados a partir do Google Drive!');
            return;
          }
        }
      }
    }
    const meta={name:'compasso-cloud.json',parents:['appDataFolder']};
    const boundary='compasso_sync_boundary';
    const body=`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(driveFileId?{name:'compasso-cloud.json'}:meta)}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${JSON.stringify(S)}\r\n--${boundary}--`;
    const url=driveFileId
      ?`https://www.googleapis.com/upload/drive/v3/files/${driveFileId}?uploadType=multipart`
      :`https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart`;
    const upRes=await fetch(url,{
      method:driveFileId?'PATCH':'POST',
      headers:{Authorization:'Bearer '+token,'Content-Type':`multipart/related; boundary=${boundary}`},
      body
    });
    if(upRes.ok){
      const upJson=await upRes.json();
      driveFileId=upJson.id;
      const hora=new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
      $('#driveStatus').textContent=`Backup na nuvem: sincronizado às ${hora}.`;
      if(!silent)toast('Backup salvo no Google Drive!');
    }
  }catch(e){
    $('#driveStatus').textContent='Backup na nuvem: erro ao sincronizar.';
  }
}

$('#syncDriveBtn').onclick=()=>syncDrive(false);

function connectGoogle(onSuccess){
  const go=()=>{
    tclient=google.accounts.oauth2.initTokenClient({client_id:OAUTH_CLIENT_ID,scope:SCOPES,
      callback:async r=>{
        if(r.error)return toast('Não foi possível conectar ao Google.');
        token=r.access_token;
        $('#gBadge').textContent='Conectado';
        $('#gBadge').classList.add('on');
        $('#gstatus').textContent='Conectado ao Google Calendar e Drive.';
        $('#syncDriveBtn').hidden=false;
        await fetchUserProfile();
        await syncDrive(true);
        fetchG();
        fetchG(today(),addDays(today(),7));
        if(onSuccess)onSuccess();
      }});
    tclient.requestAccessToken();
  };
  if(window.google&&google.accounts)return go();
  const s=document.createElement('script');s.src='https://accounts.google.com/gsi/client';s.onload=go;s.onerror=()=>toast('Não foi possível carregar o login do Google.');document.head.appendChild(s);
}
$('#conn').onclick=()=>connectGoogle(()=>toast('Conectado ao Google!'));

function rng(){
  const d=new Date(cur+'T12:00');
  if(view==='w'){const s=wstart(cur);return[s,addDays(s,6)]}
  if(view==='m')return[iso(new Date(d.getFullYear(),d.getMonth(),1,12)),iso(new Date(d.getFullYear(),d.getMonth()+1,0,12))];
  return[cur,cur];
}
async function fetchG(from,to){
  if(!token)return;
  [from,to]=from?[from,to]:rng();
  try{
    const r=await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events?singleEvents=true&orderBy=startTime&maxResults=250&timeMin=${new Date(from+'T00:00:00').toISOString()}&timeMax=${new Date(to+'T23:59:59').toISOString()}`,{headers:{Authorization:'Bearer '+token}});
    if(r.status===401){
      token=null;
      $('#gBadge').textContent='Sessão expirada';
      $('#gBadge').classList.remove('on');
      $('#gstatus').textContent='Sessão expirada. Conecte novamente para sincronizar.';
      return;
    }
    const j=await r.json();
    for(let d=from;d<=to;d=addDays(d,1))G[d]=[];
    (j.items||[]).filter(e=>e.start&&e.start.dateTime).forEach(e=>{const d=iso(new Date(e.start.dateTime));
      (G[d]=G[d]||[]).push({id:e.id,recurringEventId:e.recurringEventId,g:true,type:'google',title:e.summary||'(sem título)',start:new Date(e.start.dateTime).toTimeString().slice(0,5),end:new Date(e.end.dateTime).toTimeString().slice(0,5),place:e.location||''})});
    renderAll();
  }catch(e){toast('Falha ao ler o Google Calendar.')}
}

/* ---------- RECIBOS ---------- */
function openReceipt({patName,patCpf,date,val}){
  const dt=new Date(date+'T12:00').toLocaleDateString('pt-BR',{day:'2-digit',month:'long',year:'numeric'});
  const profName=S.prof.name||'(Seu Nome Profissional — preencha em Ajustes)';
  const profReg=S.prof.reg?` · ${esc(S.prof.reg)}`:'';
  const profDoc=S.prof.doc?` · CPF/CNPJ: ${esc(S.prof.doc)}`:'';
  const city=S.prof.city||'Local';
  const cpfTxt=patCpf?`, inscrito(a) no CPF nº <b>${esc(patCpf)}</b>`:'';
  const sesWord=N('ses').toLowerCase();

  $('#recContent').innerHTML=`
    <p style="text-align:center;font-family:Fraunces,serif;font-size:1.25rem;margin-top:0"><b>RECIBO DE PRESTAÇÃO DE SERVIÇOS</b></p>
    <p>Recebi de <b>${esc(patName)}</b>${cpfTxt}, a importância de <b>${brl(val)}</b>, referente a ${sesWord} / atendimento profissional realizado em <b>${dt}</b>.</p>
    <p>Para maior clareza, firmo o presente recibo.</p>
    <p style="margin-top:24px">${esc(city)}, ${dt}.</p>
    <div style="margin-top:34px;border-top:1px solid var(--ink);padding-top:6px;text-align:center">
      <b>${esc(profName)}</b><br><span class="note">${profReg}${profDoc}</span>
    </div>`;
  $('#dlgRec').showModal();
}
$('#btnCloseRec').onclick=()=>$('#dlgRec').close();
$('#btnPrintRec').onclick=()=>{
  document.body.classList.add('printing-receipt');
  window.print();
  document.body.classList.remove('printing-receipt');
};
$('#btnCopyRec').onclick=()=>{
  navigator.clipboard?.writeText($('#recContent').innerText).then(()=>toast('Texto do recibo copiado!'));
};

/* ---------- RESUMO ANUAL (IR / CARNÊ-LEÃO) ---------- */
$('#btnAnnual').onclick=()=>{
  const year=$('#mes').value.slice(0,4)||today().slice(0,4);
  $('#annualTitle').textContent=`Resumo Anual ${year} (IR / Carnê-Leão)`;
  const meses=['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
  let totPac=0,totClt=0,totOut=0,rows='';
  for(let i=0;i<12;i++){
    const ym=`${year}-${String(i+1).padStart(2,'0')}`;
    const L=S.fin.filter(f=>f.date.startsWith(ym)&&f.paid);
    const pac=L.filter(f=>f.kind==='pac').reduce((a,x)=>a+x.value,0);
    const clt=L.filter(f=>f.kind==='clt').reduce((a,x)=>a+x.value,0);
    const out=L.filter(f=>f.kind==='out').reduce((a,x)=>a+x.value,0);
    totPac+=pac;totClt+=clt;totOut+=out;
    rows+=`<tr><td><b>${meses[i]}</b></td><td class="v">${brl(pac)}</td><td class="v">${brl(clt)}</td><td class="v">${brl(out)}</td><td class="v"><b>${brl(pac+clt-out)}</b></td></tr>`;
  }
  const catMap={};
  S.fin.filter(f=>f.date.startsWith(year)&&f.kind==='out'&&f.paid).forEach(f=>{const c=f.cat||'Outros';catMap[c]=(catMap[c]||0)+f.value});
  const catRows=Object.entries(catMap).sort((a,b)=>b[1]-a[1]).map(([c,v])=>`<div class="row1"><span>${esc(c)}</span><b>${brl(v)}</b></div>`).join('');

  $('#annualContent').innerHTML=`
    <div class="cards" style="grid-template-columns:repeat(3,1fr);margin-bottom:12px">
      <div class="kpi k4"><span>Autônomo (${N('pac')}s)</span><b>${brl(totPac)}</b></div>
      <div class="kpi k2"><span>${N('clt')}</span><b>${brl(totClt)}</b></div>
      <div class="kpi k3"><span>Despesas pagas</span><b>${brl(totOut)}</b></div>
    </div>
    <table>
      <tr><th>Mês</th><th style="text-align:right">Autônomo</th><th style="text-align:right">${N('clt')}</th><th style="text-align:right">Despesas</th><th style="text-align:right">Líquido</th></tr>
      ${rows}
      <tr style="border-top:2px solid var(--ink)"><td><b>TOTAL</b></td><td class="v"><b>${brl(totPac)}</b></td><td class="v"><b>${brl(totClt)}</b></td><td class="v"><b>${brl(totOut)}</b></td><td class="v"><b>${brl(totPac+totClt-totOut)}</b></td></tr>
    </table>
    <h3 style="margin-top:16px;font-size:1.05rem">Despesas por categoria (Livro-Caixa)</h3>
    ${catRows||'<p class="note">Nenhuma despesa registrada neste ano.</p>'}`;
  $('#dlgAnnual').showModal();
};
$('#btnCloseAnnual').onclick=()=>$('#dlgAnnual').close();
$('#btnCloseAnnual2').onclick=()=>$('#dlgAnnual').close();
$('#btnCsvAnnual').onclick=()=>{
  const year=$('#mes').value.slice(0,4)||today().slice(0,4);
  const meses=['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
  const outRows=[['Mês','Receita Autônomo (PF)','Receita CLT','Despesas Dedutíveis/Saídas','Saldo Líquido']];
  for(let i=0;i<12;i++){
    const ym=`${year}-${String(i+1).padStart(2,'0')}`;
    const L=S.fin.filter(f=>f.date.startsWith(ym)&&f.paid);
    const pac=L.filter(f=>f.kind==='pac').reduce((a,x)=>a+x.value,0);
    const clt=L.filter(f=>f.kind==='clt').reduce((a,x)=>a+x.value,0);
    const out=L.filter(f=>f.kind==='out').reduce((a,x)=>a+x.value,0);
    outRows.push([meses[i],num(pac),num(clt),num(out),num(pac+clt-out)]);
  }
  csv(outRows,`resumo-anual-ir-${year}.csv`);
};

/* ---------- BUSCA GLOBAL (CTRL + K) ---------- */
function openSearch(){
  $('#qSearch').value='';
  renderSearch('');
  $('#dlgSearch').showModal();
  setTimeout(()=>$('#qSearch').focus(),50);
}
$('#btnSearch').onclick=openSearch;
$('#btnCloseSearch').onclick=()=>$('#dlgSearch').close();
document.addEventListener('keydown',e=>{
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();openSearch()}
});
$('#qSearch').oninput=e=>renderSearch(e.target.value.trim().toLowerCase());

function renderSearch(q){
  if(!q){$('#resSearch').innerHTML='<p class="note">Busque por pacientes, compromissos ou lançamentos financeiros.</p>';return}
  let html='';
  const pats=S.pats.filter(p=>p.name.toLowerCase().includes(q)||(p.place||'').toLowerCase().includes(q));
  if(pats.length){
    html+='<h3>Pacientes</h3>'+pats.map(p=>`<div class="row1"><div><b>${esc(p.name)}</b><br><span class="note">${p.days.map(d=>DIAS[d]).join(', ')} · ${p.start}–${p.end} · ${brl(p.val)}${p.credits?` · <b>${p.credits} créditos</b>`:''}</span></div><button class="tag" style="background:var(--bg)" data-notes="${p.id}|${today()}">Prontuário</button></div>`).join('');
  }
  const items=S.items.filter(i=>i.title.toLowerCase().includes(q)||(i.place||'').toLowerCase().includes(q));
  if(items.length){
    html+='<h3 style="margin-top:12px">Compromissos</h3>'+items.map(i=>`<div class="row1"><div><b>${esc(i.title)}</b><br><span class="note">${i.date||'Fixo'} · ${i.start}–${i.end}</span></div>${i.date?`<button class="tag ok" data-go="${i.date}">Abrir dia</button>`:''}</div>`).join('');
  }
  const fins=S.fin.filter(f=>f.name.toLowerCase().includes(q)||(f.cat||'').toLowerCase().includes(q));
  if(fins.length){
    html+='<h3 style="margin-top:12px">Finanças</h3>'+fins.slice(0,15).map(f=>`<div class="row1"><div><b>${esc(f.name)}</b><br><span class="note">${f.date} · ${f.paid?'Pago/Recebido':'Pendente'}</span></div><b>${brl(f.value)}</b></div>`).join('');
  }
  $('#resSearch').innerHTML=html||'<div class="empty">Nenhum resultado encontrado.</div>';
}

/* ---------- FINANÇAS ---------- */
$('#mes').value=today().slice(0,7);$('#fDate').value=today();
$('#mes').onchange=renderFin;
$('#fKind').onchange=()=>{const k=$('#fKind').value;$('#lName').textContent=k==='pac'?N('pac'):k==='clt'?'Empregador':'Descrição';$('#rCat').hidden=k!=='out';$('#rPkg').hidden=k!=='pac';
  $('#fName').setAttribute('list',k==='pac'?'pacs':'')};
$('#fFin').onsubmit=e=>{
  e.preventDefault();
  const kind=$('#fKind').value,name=$('#fName').value.trim(),val=+$('#fVal').value,paidFlag=$('#fPaid').value==='1';
  const pkg=kind==='pac'?Math.max(1,+$('#fPkg').value||1):1;
  const p=kind==='pac'?S.pats.find(x=>x.name.toLowerCase()===name.toLowerCase()):null;
  if(p&&pkg>1&&paidFlag){
    p.credits=(p.credits||0)+pkg;
    toast(`${pkg} créditos adicionados para ${p.name}!`);
  }else{
    toast('Lançamento adicionado.');
  }
  S.fin.push({id:uid(),kind,date:$('#fDate').value,cat:kind==='out'?$('#fCat').value:'',name,value:val,paid:paidFlag,pid:p?p.id:undefined});
  save();$('#fName').value='';$('#fVal').value='';$('#fPkg').value='1';$('#mes').value=$('#fDate').value.slice(0,7);renderAll();
};
function renderFin(){
  const m=$('#mes').value,L=S.fin.filter(f=>f.date.startsWith(m)).sort((a,b)=>b.date.localeCompare(a.date));
  const sum=f=>L.filter(f).reduce((a,x)=>a+x.value,0);
  const rec=sum(x=>x.kind!=='out'&&x.paid),pen=sum(x=>x.kind!=='out'&&!x.paid),out=sum(x=>x.kind==='out'&&x.paid);
  $('#kpis').innerHTML=`<div class="kpi k1"><span>Recebido</span><b>${brl(rec)}</b></div><div class="kpi k2"><span>A receber</span><b>${brl(pen)}</b></div>
    <div class="kpi k3"><span>Saídas</span><b>${brl(out)}</b></div><div class="kpi k4"><span>Saldo do mês</span><b>${brl(rec-out)}</b></div>`;
  $('#pacs').innerHTML=[...new Set([...S.pats.map(p=>p.name),...S.fin.filter(f=>f.kind==='pac').map(f=>f.name)])].map(n=>`<option value="${esc(n)}">`).join('');
  const nm={pac:N('pac')+'s',clt:N('clt')},col={pac:'var(--lav)',clt:'var(--sky)'};
  const tot=sum(x=>x.kind!=='out')||1;
  const split=['pac','clt'].map(k=>{const v=sum(x=>x.kind===k);return `<div class="split"><div class="track"><i style="width:${v/tot*100}%;background:${col[k]}"></i></div><div class="l"><span>${nm[k]}</span><b>${brl(v)}</b></div></div>`}).join('');
  const rows=L.length?`<table><tr><th>Data</th><th>Origem</th><th></th><th></th></tr>${L.map(f=>`<tr>
    <td>${f.date.slice(8)}/${f.date.slice(5,7)}</td>
    <td><span class="pill p-${f.kind}">${{pac:N('pac'),clt:N('clt'),out:'Saída'}[f.kind]}</span> ${esc(f.name)}${f.cat?` <span class="note">(${esc(f.cat)})</span>`:''}</td>
    <td class="v">${f.kind==='out'?'−':''}${brl(f.value)}<br>
      <button class="tag ${f.paid?'ok':'pd'}" data-paid="${f.id}">${f.paid?(f.kind==='out'?'Pago':'Recebido'):'Pendente'}</button>
      ${f.kind==='pac'&&f.paid&&f.value>0?`<button class="tag" style="background:var(--bg);margin-left:4px" data-frec="${f.id}">Recibo</button>`:''}
    </td>
    <td><button class="del" data-fdel="${f.id}" aria-label="Remover">✕</button></td></tr>`).join('')}</table>`
    :'<div class="empty">Nenhum lançamento neste mês.</div>';
  $('#finList').innerHTML=split+rows;renderChart();renderFc();renderCat();
  const pm={};L.filter(f=>f.kind==='pac').forEach(f=>{const clean=f.name.replace(' (crédito pacote)','');(pm[clean]=pm[clean]||{v:0,n:0,p:0});pm[clean].v+=f.value;pm[clean].n++;if(!f.paid)pm[clean].p+=f.value});
  const ps=Object.entries(pm).sort((a,b)=>b[1].v-a[1].v);
  $('#byPac').innerHTML=ps.length?`<table>${ps.map(([n,x])=>`<tr><td>${esc(n)}<br><span class="note">${x.n} ${x.n>1?'sessões':'sessão'}${x.p?' · '+brl(x.p)+' pendente':''}</span></td><td class="v">${brl(x.v)}</td></tr>`).join('')}</table>`:'<div class="empty">Os pacientes aparecem aqui.</div>';
}
$('#finList').onclick=e=>{
  const p=e.target.dataset.paid,d=e.target.dataset.fdel;
  if(p){const f=S.fin.find(x=>x.id===p);f.paid=!f.paid;save();renderFin()}
  if(d&&confirm('Remover este lançamento?')){S.fin=S.fin.filter(x=>x.id!==d);save();renderFin()}
};

/* ---------- PACIENTES ---------- */
$('#pDays').innerHTML=DIAS.map((d,i)=>`<label><input type="checkbox" value="${i}">${d}</label>`).join('');
$('#pFrom').value=today();
let editP=null;
$('#fPat').onsubmit=async e=>{
  e.preventDefault();
  const days=$$('#pDays input:checked').map(c=>+c.value);
  if(!days.length)return toast('Escolha ao menos um dia de atendimento.');
  if(mins($('#pEnd').value)<=mins($('#pStart').value))return toast('O fim precisa ser depois do início.');
  const prev=editP?S.pats.find(x=>x.id===editP):null;
  const p={id:editP||uid(),name:$('#pName').value.trim(),val:+$('#pVal').value,phone:$('#pPhone').value.trim(),cpf:$('#pCpf').value.trim(),place:$('#pPlace').value.trim(),credits:+$('#pCredits').value||0,days,
    start:$('#pStart').value,end:$('#pEnd').value,freq:$('#pFreq').value,from:$('#pFrom').value,travel:+$('#pTravel').value||0,active:prev?prev.active:true,gEventId:prev?prev.gEventId:undefined};

  if($('#pGcal').checked&&token&&!p.gEventId){
    const gid=await gcalCreateEvent({title:`${N('ses')}: ${p.name}`,date:p.from,start:p.start,end:p.end,place:p.place,days:p.days,freq:p.freq});
    if(gid)p.gEventId=gid;
  }

  if(editP){S.pats[S.pats.indexOf(prev)]=p}else S.pats.push(p);
  editP=null;save();e.target.reset();$('#pFrom').value=today();$('#pTitle').textContent='Novo paciente';renderAll();
  toast(p.gEventId?'Paciente salvo e sincronizado no Google Calendar!':'Paciente salvo.');
  if(token)fetchG();
};
function renderPats(){
  $('#patList').innerHTML=S.pats.length?S.pats.map(p=>`<div class="row1" style="${p.active===false?'opacity:.55':''}"><div><b>${esc(p.name)}</b>${p.active===false?' <span class="note">(pausado)</span>':''}${p.gEventId?' <span class="pill p-clt">☁ Google</span>':''}${p.credits>0?` <span class="pill" style="background:var(--mint)">${p.credits} créditos</span>`:''}<br>
    <span class="note">${p.days.map(d=>DIAS[d]).join(', ')} · ${p.start}–${p.end} · ${p.freq==='q'?'quinzenal':'semanal'}${p.place?' · '+esc(p.place):''}</span><br>
    <span class="note">${brl(p.val)} por sessão${p.phone?' · '+esc(p.phone):''}${p.cpf?' · CPF '+esc(p.cpf):''}</span>
    ${(()=>{const mo=today().slice(0,7),c=f=>Object.entries(S.st).filter(([k,v])=>k.startsWith(p.id+'|'+mo)&&f(v)).length;
      return `<br><span class="note">Neste mês: ${c(v=>v==='ok')} realizadas · ${c(v=>v[0]==='f')} faltas · ${S.resch.filter(r=>r.pid===p.id&&r.from.startsWith(mo)).length} remarcadas</span>`})()}</div>
    <div style="display:flex;gap:4px;flex-wrap:wrap;align-content:flex-start;justify-content:flex-end">
    <button class="tag" style="background:var(--bg)" data-notes="${p.id}|${today()}">📝 Notas (${(S.notes[p.id]||[]).length})</button>
    <button class="tag ok" data-pe="${p.id}">Editar</button><button class="tag pd" data-pa="${p.id}">${p.active===false?'Reativar':'Pausar'}</button><button class="tag" style="background:var(--rose)" data-pd="${p.id}">Excluir</button></div></div>`).join('')
    :'<div class="empty">Cadastre o primeiro paciente ao lado. As sessões aparecem sozinhas na agenda.</div>';
}
$('#patList').onclick=async e=>{
  const D=e.target.dataset,p=S.pats.find(x=>x.id===(D.pe||D.pa||D.pd));if(!p)return;
  if(D.pa){p.active=p.active===false;save();renderAll()}
  if(D.pd&&confirm('Excluir este paciente? Os lançamentos financeiros ficam mantidos.')){
    if(p.gEventId)await gcalDeleteEvent(p.gEventId);
    S.pats=S.pats.filter(x=>x!==p);save();renderAll();
  }
  if(D.pe){editP=p.id;$('#pTitle').textContent='Editar paciente';
    [['pName',p.name],['pVal',p.val],['pPhone',p.phone],['pCpf',p.cpf],['pPlace',p.place],['pCredits',p.credits||0],['pStart',p.start],['pEnd',p.end],['pFreq',p.freq||'s'],['pFrom',p.from],['pTravel',p.travel]].forEach(([k,v])=>$('#'+k).value=v??'');
    $$('#pDays input').forEach(c=>c.checked=p.days.includes(+c.value));window.scrollTo({top:0,behavior:'smooth'})}
};
$('#fName').oninput=e=>{const p=S.pats.find(x=>x.name===e.target.value);if(p&&$('#fKind').value==='pac'&&!$('#fVal').value)$('#fVal').value=p.val};

/* ---------- INÍCIO ---------- */
const dur=m=>m<60?m+' min':Math.floor(m/60)+'h'+(m%60?String(m%60).padStart(2,'0'):'');
const clash=l=>l.some((x,k)=>k&&x.eff<Math.max(...l.slice(0,k).map(y=>mins(y.end))));
function renderHome(){
  const t=today(),n=new Date(),nm=n.getHours()*60+n.getMinutes(),L=dayItems(t),ss=L.filter(i=>i.type==='sessao');
  const g=n.getHours()<12?'Bom dia':n.getHours()<18?'Boa tarde':'Boa noite';
  const now=L.find(i=>mins(i.start)<=nm&&nm<mins(i.end)),nx=L.find(i=>mins(i.start)>nm);
  let s=`<div class="big">${g}${userProfile?', '+esc(userProfile.given_name):''}!</div><p class="note" style="margin:2px 0 12px">${n.toLocaleDateString('pt-BR',{weekday:'long',day:'numeric',month:'long'})} · ${ss.length} ${ss.length==1?'sessão':'sessões'} e ${L.length-ss.length} ${N('oth')} hoje</p>`;
  if(now)s+=`<div class="rem ok"><span><b>Agora:</b> ${esc(now.title)}, até ${now.end}.</span></div>`;
  if(nx){const w=nx.eff-nm;s+=`<div class="rem ok"><span><b>Próximo:</b> ${esc(nx.title)} às ${nx.start}. ${nx.travel?(w>0?`Saia às ${hhmm(nx.eff)}, daqui a ${dur(w)}.`:`Já é hora de sair (${nx.travel} min de deslocamento).`):`Começa em ${dur(nx.eff-nm)}.`}</span></div>`}
  else if(!now)s+='<div class="rem ok"><span>Sem mais compromissos hoje. Aproveite o descanso.</span></div>';
  $('#hNow').innerHTML=s;
  $('#hTl').innerHTML=L.length?tlHTML(L):'<div class="empty">Nada marcado para hoje.</div>';

  const R=[],un=ss.filter(i=>mins(i.end)<=nm&&!paid(i)&&S.st[i.pid+'|'+i.date]!=='fj'),P=S.fin.filter(f=>f.kind!=='out'&&!f.paid),tm=dayItems(addDays(t,1)).filter(i=>i.type==='sessao');
  if(un.length)R.push(`<span>${un.length} ${un.length==1?'sessão de hoje sem':'sessões de hoje sem'} pagamento registrado: ${un.map(i=>esc(i.title)).join(', ')}.</span>`);
  if(P.length)R.push(`<span>${brl(P.reduce((a,f)=>a+f.value,0))} a receber em ${P.length} ${P.length==1?'lançamento':'lançamentos'}.</span>`);

  S.pats.filter(p=>p.active!==false&&p.credits===1).forEach(p=>{
    let waBtn='';
    let num=(p.phone||'').replace(/\D/g,'');
    if(num){if(num.length<=11)num='55'+num;
      const txt=`Olá, ${p.name}! Tudo bem? Passando para avisar que nosso pacote está chegando ao fim (resta 1 sessão). Quando quiser, podemos programar a renovação!`;
      waBtn=`<a class="tag" style="background:var(--mint);text-decoration:none" target="_blank" rel="noopener" href="https://wa.me/${num}?text=${encodeURIComponent(txt)}">Renovar (WhatsApp)</a>`;
    }
    R.push(`<span>Pacote de <b>${esc(p.name)}</b> tem apenas <b>1 crédito</b> restante.</span>${waBtn}`);
  });

  if(tm.length)R.push(`<span>Amanhã: ${tm.length} ${tm.length==1?'sessão':'sessões'}, a primeira às ${tm[0].start}.</span>`);
  if(clash(L))R.push('<span>Há conflito de horário na agenda de hoje.</span>');
  if(!S.pats.length)R.push('<span>Cadastre seus pacientes na aba Pacientes para ver as sessões aqui.</span>');
  $('#hRem').innerHTML=R.length?R.map(r=>`<div class="rem">${r}</div>`).join(''):'<div class="rem ok"><span>Tudo em dia por aqui.</span></div>';

  const U=[];
  for(let k=0;k<7;k++){const d=addDays(t,k);dayItems(d).filter(i=>['sessao','evento','google'].includes(i.type)&&(k||mins(i.start)>nm)).forEach(i=>U.push({d,i}))}
  $('#hNext').innerHTML=U.length?U.slice(0,10).map(({d,i})=>`<div class="row1"><span><b>${esc(i.title)}</b><br><span class="note">${i.type==='sessao'?N('ses'):N('ev')}</span></span><span class="note" style="text-align:right">${new Date(d+'T12:00').toLocaleDateString('pt-BR',{weekday:'short',day:'2-digit',month:'2-digit'})}<br>${i.start}</span></div>`).join(''):'<div class="empty">Nada nos próximos 7 dias.</div>';
}

/* avisos do navegador */
const notified=new Set();
function check(){
  if(!S.remind||!window.Notification||Notification.permission!=='granted')return;
  const t=today(),n=new Date(),nm=n.getHours()*60+n.getMinutes();
  dayItems(t).forEach(i=>{const left=i.eff-nm,k=t+i.id;
    if(left>=0&&left<=S.remind&&!notified.has(k)){notified.add(k);new Notification(i.title+' às '+i.start,{body:i.travel?`Saia às ${hhmm(i.eff)} (${i.travel} min de deslocamento)`:(i.place||'')})}});
}
$('#remind').onchange=()=>{S.remind=+$('#remind').value;save();
  if(S.remind&&window.Notification)Notification.requestPermission().then(p=>p!=='granted'&&toast('Ative as notificações do navegador para receber avisos.'))};

/* ---------- GRÁFICO E REMARCAÇÃO ---------- */
function renderChart(){
  const m=$('#mes').value,y=+m.slice(0,4),mo=+m.slice(5)-1,M=[];
  for(let k=5;k>=0;k--){
    const d=new Date(y,mo-k,1,12),key=iso(d).slice(0,7),L=S.fin.filter(f=>f.date.startsWith(key)&&f.paid),sum=fn=>L.filter(fn).reduce((a,x)=>a+x.value,0);
    M.push({key,lab:d.toLocaleDateString('pt-BR',{month:'short'}).replace('.',''),pac:sum(x=>x.kind==='pac'),clt:sum(x=>x.kind==='clt'),out:sum(x=>x.kind==='out')});
  }
  const mx=Math.max(1,...M.map(x=>Math.max(x.pac+x.clt,x.out)));
  $('#chart').innerHTML=`<div class="chart">${M.map(x=>`<div title="${x.key}: entradas ${brl(x.pac+x.clt)} · saídas ${brl(x.out)}"><div class="bars">
    <div class="stk" style="height:${(x.pac+x.clt)/mx*100}%"><i style="flex:${x.pac};background:var(--lav)"></i><i style="flex:${x.clt};background:var(--sky)"></i></div>
    <div class="o" style="height:${x.out/mx*100}%"></div></div><b>${x.lab}</b><small class="note">${brl(x.pac+x.clt-x.out)}</small></div>`).join('')}</div>
    <p class="note">Lilás: ${N('pac').toLowerCase()}s · azul: ${N('clt')} · rosa: saídas. Conta só o que foi recebido ou pago. Abaixo de cada mês, o saldo.</p>`;
}
let reKey=null;
$('#reX').onclick=()=>$('#dlg').close();
$('#fRe').onsubmit=async e=>{
  e.preventDefault();
  const[pid,date]=reKey.split('|');
  if(mins($('#reE').value)<=mins($('#reS').value))return toast('O fim precisa ser depois do início.');
  const prevRe=S.resch.find(r=>r.pid===pid&&r.date===date);
  S.resch=S.resch.filter(r=>!(r.pid===pid&&r.date===date));
  if(!prevRe)S.skip.push(reKey);
  delete S.st[reKey];
  const newDate=$('#reD').value,newS=$('#reS').value,newE=$('#reE').value;
  const p=S.pats.find(x=>x.id===pid);
  let gInstId=null;

  if(p&&token){
    if(prevRe&&prevRe.gInstId){
      await gcalDeleteEvent(prevRe.gInstId);
      gInstId=await gcalCreateEvent({title:`${N('ses')} (remarcada): ${p.name}`,date:newDate,start:newS,end:newE,place:p.place});
    }else if(p.gEventId){
      gInstId=await gcalModifyInstance(p.gEventId,date,{title:`${N('ses')} (remarcada): ${p.name}`,date:newDate,start:newS,end:newE});
      if(!gInstId){
        gInstId=await gcalCreateEvent({title:`${N('ses')} (remarcada): ${p.name}`,date:newDate,start:newS,end:newE,place:p.place});
      }
    }else{
      gInstId=await gcalCreateEvent({title:`${N('ses')} (remarcada): ${p.name}`,date:newDate,start:newS,end:newE,place:p.place});
    }
    fetchG();
  }
  S.resch.push({id:uid(),pid,from:date,date:newDate,start:newS,end:newE,gInstId});
  save();$('#dlg').close();renderAll();toast('Sessão remarcada.');
};

/* ---------- PREVISÃO, CATEGORIAS, VAGAS, EXPORTAÇÃO ---------- */
function renderFc(){
  const m=$('#mes').value,y=+m.slice(0,4),mo=+m.slice(5)-1,nd=new Date(y,mo+1,0).getDate();let prev=0,n=0;
  for(let k=1;k<=nd;k++)dayItems(iso(new Date(y,mo,k,12))).filter(i=>i.type==='sessao'&&S.st[i.pid+'|'+i.date]!=='fj').forEach(i=>{prev+=i.val||0;n++});
  const L=S.fin.filter(f=>f.date.startsWith(m)&&f.paid&&f.kind!=='out'),rp=L.filter(f=>f.kind==='pac').reduce((a,x)=>a+x.value,0),rt=L.reduce((a,x)=>a+x.value,0),goal=+S.goal||0,tax=+S.tax||0;
  $('#fc').innerHTML=`<p>${n} ${n==1?'sessão prevista':'sessões previstas'}: <b>${brl(prev)}</b>. Já recebido de ${N('pac').toLowerCase()}s: <b>${brl(rp)}</b>. Falta receber: <b>${brl(Math.max(0,prev-rp))}</b>.</p>`
   +(goal?`<div class="track"><i style="width:${Math.min(100,rt/goal*100)}%;background:var(--mint)"></i></div><p class="note">Meta de ${brl(goal)}: ${brl(rt)} recebidos (${Math.round(rt/goal*100)}%).</p>`:'<p class="note">Defina uma meta mensal em Ajustes.</p>')
   +(tax?`<p class="note">Reserva para impostos (${tax}% da renda de ${N('pac').toLowerCase()}s): <b>${brl(rp*tax/100)}</b>. É uma estimativa; confirme a alíquota com um contador.</p>`:'');
}
function renderCat(){
  const m=$('#mes').value,o={};
  S.fin.filter(f=>f.kind==='out'&&f.date.startsWith(m)).forEach(f=>{const c=f.cat||'Sem categoria';o[c]=(o[c]||0)+f.value});
  const e=Object.entries(o).sort((a,b)=>b[1]-a[1]),t=e.reduce((a,x)=>a+x[1],0)||1;
  $('#byCat').innerHTML=e.length?e.map(([c,v])=>`<div class="split"><div class="track"><i style="width:${v/t*100}%;background:var(--rose)"></i></div><div class="l"><span>${esc(c)}</span><b>${brl(v)}</b></div></div>`).join(''):'<div class="empty">As saídas por categoria aparecem aqui.</div>';
}
function renderSlots(){
  const w=S.work,a=mins(w.s),b=mins(w.e),min=+w.min||50,out=[];
  for(let k=0;k<7;k++){
    const d=addDays(today(),k);if(!w.days.includes(new Date(d+'T12:00').getDay()))continue;
    let c=a;const g=[];
    dayItems(d).forEach(i=>{const e=Math.min(i.eff,b);if(e-c>=min)g.push(hhmm(c)+'–'+hhmm(e));c=Math.max(c,mins(i.end))});
    if(b-c>=min)g.push(hhmm(c)+'–'+hhmm(b));
    out.push(`<div class="row1"><b>${new Date(d+'T12:00').toLocaleDateString('pt-BR',{weekday:'short',day:'2-digit',month:'2-digit'})}</b><span class="note" style="text-align:right">${g.join(' · ')||'sem vagas'}</span></div>`);
  }
  $('#slots').innerHTML=out.join('')||'<div class="empty">Escolha os dias de trabalho em Ajustes.</div>';
}
const csv=(rows,name)=>{const t=rows.map(r=>r.map(c=>`"${String(c).replace(/"/g,'""')}"`).join(';')).join('\n');
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+t],{type:'text/csv'}));a.download=name;a.click()};
const num=v=>v.toFixed(2).replace('.',',');
$('#csvL').onclick=()=>{const m=$('#mes').value;
  csv([['Data','Tipo','Nome','Categoria','Valor','Situação'],...S.fin.filter(f=>f.date.startsWith(m)).sort((a,b)=>a.date.localeCompare(b.date)).map(f=>[f.date,{pac:N('pac'),clt:N('clt'),out:'Saída'}[f.kind],f.name,f.cat||'',num(f.value),f.paid?'Pago':'Pendente'])],`lancamentos-${m}.csv`)};
$('#csvP').onclick=()=>{const m=$('#mes').value,c=(p,fn)=>Object.entries(S.st).filter(([k,v])=>k.startsWith(p.id+'|'+m)&&fn(v)).length,sum=(p,pd)=>S.fin.filter(f=>f.kind==='pac'&&f.name===p.name&&f.date.startsWith(m)&&f.paid===pd).reduce((a,x)=>a+x.value,0);
  csv([[N('pac'),'Realizadas','Faltas','Remarcadas','Recebido','Pendente'],...S.pats.map(p=>[p.name,c(p,v=>v==='ok'),c(p,v=>v[0]==='f'),S.resch.filter(r=>r.pid===p.id&&r.from.startsWith(m)).length,num(sum(p,true)),num(sum(p,false))])],`por-paciente-${m}.csv`)};
$('#prt').onclick=()=>window.print();

/* ---------- AJUSTES, TEMA, LOGIN E SENHA ---------- */
const gp=p=>p.split('.').reduce((o,k)=>o&&o[k],S);
function applyUI(){
  document.documentElement.dataset.theme=S.theme==='dark'||(S.theme==='auto'&&matchMedia('(prefers-color-scheme:dark)').matches)?'dark':'light';
  $('#fKind').options[0].text='Entrada · '+N('pac').toLowerCase();$('#fKind').options[1].text='Entrada · '+N('clt');
  $('#iType').options[0].text=N('ev');$('#fCat').innerHTML=cats().map(c=>`<option>${esc(c)}</option>`).join('');$('#fKind').onchange();
}
$$('[data-s]').forEach(el=>{el.value=gp(el.dataset.s)??'';el.onchange=()=>{
  const k=el.dataset.s.split('.');let o=S;k.slice(0,-1).forEach(x=>o=o[x]=o[x]||{});o[k[k.length-1]]=el.value.trim();save();applyUI();renderAll()}});
$('#wDays').innerHTML=DIAS.map((d,i)=>`<label><input type="checkbox" value="${i}"${S.work.days.includes(i)?' checked':''}>${d}</label>`).join('');
$('#wDays').onchange=()=>{S.work.days=$$('#wDays input:checked').map(c=>+c.value);save();renderAll()};
const sha=async t=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(t)))].map(b=>b.toString(16).padStart(2,'0')).join('');

function updateLockScreen(){
  if(!S.pw){$('#pwBox').hidden=true;$('#skipLogin').hidden=false}
  else{$('#pwBox').hidden=false;$('#skipLogin').hidden=true}
}
updateLockScreen();

$('#btnLockNow').onclick=()=>{updateLockScreen();$('#lock').hidden=false};
$('#btnGoogleLogin').onclick=()=>connectGoogle(()=>{$('#lock').hidden=true;toast('Conectado com sucesso!')});
$('#skipLogin').onclick=()=>{$('#lock').hidden=true};
$('#fLock').onsubmit=async e=>{e.preventDefault();if(await sha($('#lpw').value)===S.pw){$('#lock').hidden=true;$('#lpw').value=''}else toast('Senha incorreta.')};
$('#setPw').onclick=async()=>{const v=$('#npw').value;if(!v)return toast('Digite a nova senha.');if(!window.crypto||!crypto.subtle)return toast('Este navegador não permite definir senha aqui.');S.pw=await sha(v);save();$('#npw').value='';toast('Senha definida.')};
$('#rmPw').onclick=()=>{delete S.pw;save();toast('Senha removida.')};

/* ---------- BACKUP ---------- */
$('#exp').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(S)],{type:'application/json'}));a.download='compasso-backup.json';a.click();save()};
$('#impBtn').onclick=()=>$('#imp').click();
$('#imp').onchange=async e=>{try{S=Object.assign(S,JSON.parse(await e.target.files[0].text()));save();applyUI();renderAll();toast('Backup importado.')}catch(x){toast('Arquivo inválido.')}};

setDay(cur);applyUI();renderAll();if('serviceWorker' in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('sw.js').catch(()=>{});$('#remind').value=S.remind;setInterval(()=>{renderHome();check()},30000);
