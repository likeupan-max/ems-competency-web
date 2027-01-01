/* EMS Suandok Notify Incharge — additive module. Load AFTER existing scripts. */
(() => {
  'use strict';
  const ID='emsNotifyIncharge', bucket='ems-incharge-photos';
  const E=id=>document.getElementById(id);
  const safe=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const urgency={emergency:'🔴 ปัญหาฉุกเฉิน',urgent:'🟠 ปัญหาเร่งด่วน',routine:'🟡 ปัญหาไม่เร่งด่วน'};
  const statuses={new:'เรื่องใหม่',pending:'⏳ ปัญหารอการแก้ไข',resolved:'✅ ปัญหาได้รับการแก้ไขแล้ว',draft:'แบบร่าง'};
  const shifts={morning:'เช้า',evening:'บ่าย',night:'ดึก'};
  const fileTypes={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'};
  const deliveryText={queued:'รอส่ง',sending:'กำลังส่ง',accepted:'LINE รับคำขอแล้ว',failed:'ส่งไม่สำเร็จ',skipped:'ข้าม (ไม่ได้เชื่อม/ยกเลิกสิทธิ์/หมดอายุ)'};
  const iso=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).filter(x=>['year','month','day'].includes(x.type)).reduce((a,x)=>(a[x.type]=x.value,a),{});
  const today=()=>{const d=iso();return d.year+'-'+d.month+'-'+d.day;};
  const dateText=s=>s?new Date(s.slice(0,10)+'T12:00:00+07:00').toLocaleDateString('th-TH',{timeZone:'Asia/Bangkok',dateStyle:'medium'}):'—';
  const timeText=s=>s?new Date(s).toLocaleString('th-TH',{timeZone:'Asia/Bangkok',dateStyle:'medium',timeStyle:'short'}):'—';
  let uid=null, role={}, generation=0, detailSeq=0, listSeq=0, selected='new', page=0, rosterSeq=0, urls=[], opened=null, formDraft=null, loading=false, active=false;
  const live=g=>g===generation&&uid&&active;
  const rpc=async(name,args={})=>{const {data,error}=await sb.rpc('ems_ic_'+name,args);if(error)throw error;return data;};
  const api=async(p)=>{const {data,error}=await p;if(error)throw error;return data;};
  function msg(message,bad=false){const el=E('icMessage');if(el){el.textContent=message;el.classList.toggle('ic-error',bad);}}
  const error=e=>{console.warn('[Notify Incharge]',e?.code||'request failed');msg('ไม่สำเร็จ: '+(e?.message||'กรุณาลองใหม่'),true);};
  function clearPhotos(){urls.forEach(u=>URL.revokeObjectURL(u));urls=[];}
  function clearDetail(){++detailSeq;opened=null;clearPhotos();if(E('icDetail')){E('icDetail').hidden=true;E('icDetail').innerHTML='';}}
  function reset(){++generation;++listSeq;++rosterSeq;uid=null;role={};active=false;loading=false;selected='new';page=0;formDraft=null;clearDetail();
    if(E(ID)){E('icForm').reset();E('icForm').hidden=true;E('icList').replaceChildren();E('icRoster').replaceChildren();E('icAdmin').hidden=true;E('icLine').hidden=true;E('icLineCode').textContent='';E('icCopy').hidden=true;E('icFileNote').textContent='';E('icSubmit').disabled=false;E('icNew').disabled=false;msg('');}
  }
  function mount(){
    if(E(ID))return true;
    const nav=E('mainNav'),parent=E('myProfile')?.parentElement;if(!nav||!parent)return false;
    const css=document.createElement('style');css.textContent=`
    #${ID} .ic-card{background:var(--card,#fff);border:1px solid var(--line,#dce3eb);border-radius:14px;padding:16px;margin:12px 0;color:inherit}
    #${ID} [hidden]{display:none!important} #${ID} .ic-toolbar{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
    #${ID} .ic-title{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap}
    #${ID} h2,#${ID} h3{margin:0 0 10px} #${ID} p{margin:7px 0}
    #${ID} .ic-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px}
    #${ID} label{display:block;margin:8px 0} #${ID} input:not([type=checkbox]),#${ID} select,#${ID} textarea{width:100%;box-sizing:border-box;margin-top:5px}
    #${ID} textarea{resize:vertical;min-height:90px} #${ID} .ic-muted{color:#607184;font-size:.9em} #${ID} .ic-error{color:#b42318;font-weight:bold}
    #${ID} .ic-notice{padding:10px;background:#fff6db;border:1px solid #f0d48b;color:#744d14;border-radius:9px;font-size:.9em}
    #${ID} .ic-current{background:#254d67!important;color:#fff!important}
    #${ID} .ic-report{display:block;width:100%;text-align:left;margin:8px 0;padding:12px;border:1px solid #dce3eb;border-radius:10px;white-space:normal;color:inherit;background:transparent}
    #${ID} .ic-report strong{display:block;overflow-wrap:anywhere;font-size:1.02em}
    #${ID} .ic-meta{font-size:.88em;display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:7px}
    #${ID} .ic-pill{border-radius:999px;background:#eef2f7;color:#24394d;padding:4px 8px;font-size:.84em}
    #${ID} .ic-photos{display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:9px}
    #${ID} .ic-photos img{width:100%;max-height:280px;object-fit:contain;background:#eaeff3;border-radius:8px}
    #${ID} .ic-person{display:flex;align-items:center;justify-content:space-between;gap:10px;border-top:1px solid #dce3eb;padding:9px 0}
    #${ID} .ic-pre{white-space:pre-wrap;overflow-wrap:anywhere} #${ID} .ic-history{border-left:2px solid #dce3eb;padding-left:12px;margin:10px 0}
    #${ID} .ic-message{min-height:22px;margin-top:8px;overflow-wrap:anywhere}
    `;document.head.append(css);
    const button=document.createElement('button');button.type='button';button.dataset.tab=ID;button.textContent='🔔 Notify Incharge';nav.append(button);
    const root=document.createElement('section');root.id=ID;root.className='tab';root.innerHTML=`
      <div class="ic-title"><h2>🔔 Notify Incharge</h2><div class="ic-toolbar"><button type="button" class="primary" id="icNew">＋ แจ้งปัญหา</button><button type="button" id="icRefresh">รีเฟรช</button></div></div>
      <p id="icRole" class="ic-muted"></p><p class="ic-notice">กรณีฉุกเฉินที่ต้องแก้ไขทันที ให้ติดต่อ Incharge โดยตรงด้วย ไม่ควรรอการแจ้งเตือน LINE • หลีกเลี่ยงชื่อ HN ภาพใบหน้า หรือข้อมูลระบุตัวผู้ป่วย</p>
      <div id="icMessage" class="ic-message" role="status" aria-live="polite"></div>
      <form id="icForm" class="ic-card" hidden>
        <h3>แจ้งปัญหาใหม่</h3>
        <div class="ic-grid"><label>วันที่เกิดเหตุ<input id="icDate" type="date" required></label><label>เวร<select id="icShift" required><option value="">เลือกเวร</option><option value="morning">เช้า</option><option value="evening">บ่าย</option><option value="night">ดึก</option></select></label></div>
        <label>หัวข้อ<input id="icTitle" required maxlength="150" placeholder="ระบุหัวข้อปัญหา"></label>
        <label>รายละเอียดเหตุการณ์<textarea id="icDetails" required maxlength="8000" rows="5"></textarea></label>
        <label>ความเร่งด่วนในการแก้ไข<select id="icUrgency" required><option value="">เลือกความเร่งด่วน</option><option value="emergency">🔴 ปัญหาฉุกเฉิน</option><option value="urgent">🟠 ปัญหาเร่งด่วน</option><option value="routine">🟡 ปัญหาไม่เร่งด่วน</option></select></label>
        <label>แนบรูปภาพ (ไม่บังคับ)<input id="icFiles" type="file" accept="image/jpeg,image/png,image/webp" multiple></label><p class="ic-muted" id="icFileNote">สูงสุด 10 รูป รูปละไม่เกิน 5 MB (JPG, PNG, WebP)</p>
        <div class="ic-toolbar"><button type="submit" class="primary" id="icSubmit">ส่งเรื่อง</button><button type="button" id="icCancel">ยกเลิก/พักแบบร่าง</button></div>
      </form>
      <div class="ic-card"><div id="icTabs" class="ic-toolbar">
        <button type="button" data-ic-status="new">เรื่องใหม่</button><button type="button" data-ic-status="pending">⏳ ปัญหารอการแก้ไข</button><button type="button" data-ic-status="resolved">✅ คลังปัญหา</button><button type="button" data-ic-status="draft">แบบร่างของฉัน</button>
      </div><div id="icList" aria-live="polite"></div><div class="ic-toolbar" id="icPage" hidden><button type="button" id="icPrev">ก่อนหน้า</button><span id="icPageNo"></span><button type="button" id="icNext">ถัดไป</button></div></div>
      <div id="icDetail" class="ic-card" hidden></div>
      <div id="icLine" class="ic-card" hidden><h3>เชื่อม LINE ของฉัน</h3><p id="icLinkStatus"></p><p class="ic-muted">เพิ่มเพื่อน LINE Official Account ของหน่วยงานก่อน แล้วส่งรหัสที่ได้รับในแชตส่วนตัวของบัญชี Official Account ภายใน 10 นาที</p><div class="ic-toolbar"><button type="button" id="icCode">สร้างรหัสเชื่อม LINE</button><button type="button" id="icUnlink">ยกเลิกการเชื่อม</button></div><p class="ic-pre" id="icLineCode"></p><button type="button" id="icCopy" hidden>คัดลอกรหัส</button></div>
      <div id="icAdmin" class="ic-card" hidden><h3>ตั้งค่า Incharge (Admin)</h3><p class="ic-muted">เลือกสมาชิกที่อนุมัติแล้ว เพื่อให้เห็นและจัดการเรื่องทั้งหมด พร้อมสถานะการเชื่อม LINE • เปลี่ยนสิทธิ์ทันทีเมื่อบันทึกแต่ละคน</p><label>ค้นหาสมาชิก<input id="icSearch" type="search" placeholder="ชื่อหรือตำแหน่ง"></label><div id="icRoster"></div></div>
    `;parent.append(root);
    // Existing init() may already bind navigation. Only call the existing tab if not active.
    button.addEventListener('click',e=>{e.stopImmediatePropagation();if(!root.classList.contains('active'))tab(ID);else if(!active)void activate();});
    E('icNew').onclick=()=>{clearDetail();formDraft=null;E('icForm').reset();E('icDate').value=today();E('icDate').max=today();setDraftFields(false);E('icFileNote').textContent='สูงสุด 10 รูป รูปละไม่เกิน 5 MB (JPG, PNG, WebP)';E('icForm').hidden=false;E('icForm').scrollIntoView({block:'start',behavior:'smooth'});};
    E('icCancel').onclick=()=>{if(loading)return;E('icForm').hidden=true;formDraft=null;setDraftFields(false);void loadList();};
    E('icForm').onsubmit=e=>{e.preventDefault();void submit();};
    E('icRefresh').onclick=()=>void activate();
    E('icTabs').addEventListener('click',e=>{const b=e.target.closest('[data-ic-status]');if(b){selected=b.dataset.icStatus;page=0;clearDetail();void loadList();}});
    E('icPrev').onclick=()=>{if(page>0){page--;clearDetail();void loadList();}};
    E('icNext').onclick=()=>{page++;clearDetail();void loadList();};
    E('icCode').onclick=async()=>{const g=generation;try{const code=await rpc('new_line_code');if(!live(g))return;E('icLineCode').textContent='LINK '+code;E('icCopy').hidden=false;}catch(e){if(live(g))error(e);}};
    E('icCopy').onclick=async()=>{try{await navigator.clipboard.writeText(E('icLineCode').textContent);msg('คัดลอกรหัสแล้ว');}catch{msg('กรุณาเลือกรหัสแล้วคัดลอกด้วยตนเอง');}};
    E('icUnlink').onclick=async()=>{if(!confirm('ยกเลิกการรับ LINE ของบัญชีนี้?'))return;const g=generation;try{await rpc('unlink');if(live(g)){E('icLineCode').textContent='';E('icCopy').hidden=true;await refreshRole();msg('ยกเลิกการเชื่อมแล้ว');}}catch(e){if(live(g))error(e);}};
    return true;
  }
  async function refreshRole(){
    const g=generation,data=await rpc('me');if(!live(g))return false;role=data||{};
    if(!role.approved)throw Error('บัญชียังไม่ได้รับอนุมัติ');
    E('icRole').textContent=role.manager?'คุณสามารถดูและจัดการเรื่องร้องเรียนทั้งหมดได้':'คุณจะเห็นเฉพาะเรื่องของตนเอง';
    E('icAdmin').hidden=!role.admin;E('icLine').hidden=!role.incharge;E('icLinkStatus').textContent=role.linked?'✓ เชื่อม LINE แล้ว':'ยังไม่ได้เชื่อม LINE';E('icUnlink').disabled=!role.linked;return true;
  }
  async function activate(){
    if(!mount()||!mine||mine.approval_status!=='approved')return;
    if(uid!==current?.id)reset();uid=current?.id;active=true;const g=generation;
    E('icNew').disabled=true;msg('กำลังโหลด…');
    try{if(!await refreshRole()||!live(g))return;E('icNew').disabled=false;msg('');await Promise.all([loadList(),role.admin?loadRoster():Promise.resolve()]);}
    catch(e){if(live(g)){clearDetail();E('icList').replaceChildren();E('icAdmin').hidden=true;E('icLine').hidden=true;error(e);}}
  }
  async function loadList(){
    const g=generation,seq=++listSeq,view=selected,p=page;if(!live(g)||!role.approved)return;
    for(const b of E('icTabs').querySelectorAll('button')){b.classList.toggle('ic-current',b.dataset.icStatus===view);b.setAttribute('aria-pressed',String(b.dataset.icStatus===view));}
    E('icList').textContent='กำลังโหลด…';E('icPage').hidden=true;
    try{
      const rows=await api(sb.from('ems_ic_reports').select('id,title,incident_date,shift,urgency,status,created_at').eq('status',view).order('created_at',{ascending:false}).order('id',{ascending:false}).range(p*30,p*30+30));
      if(!live(g)||seq!==listSeq)return;
      E('icList').replaceChildren();
      if(!rows.length)E('icList').textContent='ยังไม่มีรายการ';
      for(const r of rows.slice(0,30)){const b=document.createElement('button');b.type='button';b.className='ic-report';b.innerHTML='<strong>'+safe(r.title)+'</strong><span class="ic-meta"><span>'+safe(urgency[r.urgency])+'</span><span>'+safe(dateText(r.incident_date))+' · เวร'+safe(shifts[r.shift])+'</span><span class="ic-pill">'+safe(statuses[r.status])+'</span></span>';b.onclick=()=>void openReport(r.id);E('icList').append(b);}
      E('icPage').hidden=p===0&&rows.length<=30;E('icPrev').disabled=p===0;E('icNext').disabled=rows.length<=30;E('icPageNo').textContent='หน้า '+(p+1);
    }catch(e){if(live(g)&&seq===listSeq){E('icList').replaceChildren();error(e);}}
  }
  async function loadRoster(){
    const g=generation,seq=++rosterSeq;
    try{
      const rows=await rpc('roster');if(!live(g)||seq!==rosterSeq||!role.admin)return;
      const draw=()=>{if(!live(g)||seq!==rosterSeq||!role.admin)return;const box=E('icRoster');box.replaceChildren();const q=E('icSearch').value.toLowerCase().trim();
        for(const r of rows.filter(x=>(x.display_name+' '+x.position).toLowerCase().includes(q))){
          const el=document.createElement('div');el.className='ic-person';const label=document.createElement('div');label.innerHTML='<strong>'+safe(r.display_name)+'</strong><p class="ic-muted">'+safe(r.position)+' · '+(r.active?(r.linked?'✓ เชื่อม LINE แล้ว':'ยังไม่ได้เชื่อม LINE'):'ไม่ได้เป็น Incharge')+'</p>';
          const b=document.createElement('button');b.type='button';b.textContent=r.active?'ยกเลิก Incharge':'เพิ่ม Incharge';b.className=r.active?'':'primary';b.onclick=async()=>{if(r.active&&!confirm('ยกเลิกสิทธิ์ Incharge และการเชื่อม LINE ของสมาชิกนี้?'))return;b.disabled=true;try{await rpc('assign',{p_person:r.person_id,p_active:!r.active});if(live(g)){await refreshRole();await loadRoster();msg('บันทึกสิทธิ์แล้ว');}}catch(e){if(live(g)){error(e);b.disabled=false;}}};el.append(label,b);box.append(el);
        }if(!box.children.length)box.textContent='ไม่พบสมาชิก';
      };E('icSearch').oninput=draw;draw();
    }catch(e){if(live(g)&&seq===rosterSeq)error(e);}
  }
  async function photoNames(id){const rows=await api(sb.storage.from(bucket).list(id,{limit:100}));return rows.filter(r=>r.name&&r.id&&/^[0-9a-f-]{36}\.(jpg|png|webp)$/.test(r.name));}
  function setDraftFields(lock){for(const k of ['icDate','icShift','icTitle','icDetails','icUrgency'])E(k).disabled=lock;}
  async function submit(){
    if(loading||!role.approved)return;const g=generation;
    try{
      const files=[...E('icFiles').files];
      if(files.length>10||files.some(f=>!fileTypes[f.type]||f.size>5242880||!f.size))throw Error('เลือกรูป JPG, PNG หรือ WebP ไม่เกิน 10 รูป รูปละ 5 MB');
      if(!formDraft&&(!E('icTitle').value.trim()||!E('icDetails').value.trim()))throw Error('กรุณาระบุหัวข้อและรายละเอียด');
      loading=true;E('icSubmit').disabled=E('icNew').disabled=true;msg('กำลังบันทึก…');
      if(!formDraft){const id=await rpc('create_draft',{p_date:E('icDate').value,p_shift:E('icShift').value,p_title:E('icTitle').value,p_details:E('icDetails').value,p_urgency:E('icUrgency').value});if(!live(g))return;formDraft=id;setDraftFields(true);}
      const id=formDraft,names=await photoNames(id);if(!live(g))return;
      if(names.length+files.length>10)throw Error('จำนวนรูปทั้งหมดเกิน 10 รูป กรุณาเลือกรูปให้น้อยลง');
      // One upload at a time; if some fail, keep uploaded images and preserve the draft.
      for(let i=0;i<files.length;i++){
        if(!live(g))return;
        msg('กำลังอัปโหลดรูป '+(i+1)+' / '+files.length+'…');
        const f=files[i],path=id+'/'+crypto.randomUUID()+'.'+fileTypes[f.type];
        await api(sb.storage.from(bucket).upload(path,f,{contentType:f.type,upsert:false}));
      }
      if(!live(g))return;
      E('icFiles').value='';await rpc('submit',{p_report:id});if(!live(g))return;
      formDraft=null;setDraftFields(false);E('icForm').reset();E('icForm').hidden=true;selected='new';page=0;msg('ส่งเรื่องแล้ว');await loadList();
    }catch(e){if(live(g)){error(e);if(formDraft){E('icFiles').value='';E('icFileNote').textContent='บันทึกเป็นแบบร่างแล้ว รูปที่อัปโหลดสำเร็จยังอยู่ ตรวจสอบได้ในแท็บแบบร่าง แล้วเลือกเฉพาะรูปที่ยังไม่สำเร็จก่อนส่งใหม่';}}}finally{if(live(g)){loading=false;E('icSubmit').disabled=E('icNew').disabled=false;}}
  }
  async function openReport(id){
    const g=generation,seq=++detailSeq;opened=id;clearPhotos();const el=E('icDetail');el.hidden=false;el.textContent='กำลังโหลดรายละเอียด…';
    const still=()=>live(g)&&seq===detailSeq;
    try{
      const [r,h,people,names]=await Promise.all([api(sb.from('ems_ic_reports').select('*').eq('id',id).single()),api(sb.from('ems_ic_history').select('*').eq('report_id',id).order('created_at',{ascending:true}).order('id',{ascending:true})),rpc('people',{p_report:id}),photoNames(id)]);
      if(!still())return;const name=x=>people.find(p=>p.person_id===x)?.display_name||'ไม่พบข้อมูล';
      el.innerHTML='<div class="ic-title"><h3>'+safe(r.title)+'</h3><button type="button" id="icCloseDetail">ปิด</button></div><div class="ic-meta"><span>'+safe(urgency[r.urgency])+'</span><span class="ic-pill">'+safe(statuses[r.status])+'</span></div><p>วันที่ '+safe(dateText(r.incident_date))+' · เวร'+safe(shifts[r.shift])+'</p><p>ผู้แจ้ง: '+safe(name(r.reporter_id))+'</p><p class="ic-muted">ส่งเรื่อง: '+safe(timeText(r.submitted_at))+'</p><h3>รายละเอียดเหตุการณ์</h3><p class="ic-pre">'+safe(r.details)+'</p><h3>รูปภาพแนบ ('+names.length+')</h3><div id="icPhotoList" class="ic-photos"></div><h3 style="margin-top:16px">ประวัติการแก้ไข</h3><div id="icHistory"></div><div id="icDetailActions"></div>';
      E('icCloseDetail').onclick=clearDetail;
      for(const row of h){const div=document.createElement('div');div.className='ic-history';div.innerHTML='<strong>'+safe(statuses[row.status])+'</strong><p class="ic-muted">'+safe(name(row.actor_id))+' · '+safe(timeText(row.created_at))+'</p>'+(row.solution?'<p class="ic-pre">'+safe(row.solution)+'</p>':'');E('icHistory').append(div);}
      if(!h.length)E('icHistory').textContent='ยังไม่มีประวัติ';
      const acts=E('icDetailActions');
      if(r.status==='draft'){
        const b=document.createElement('button');b.className='primary';b.type='button';b.textContent='ดำเนินการส่งแบบร่างต่อ';b.onclick=()=>{formDraft=id;E('icDate').value=r.incident_date;E('icShift').value=r.shift;E('icTitle').value=r.title;E('icDetails').value=r.details;E('icUrgency').value=r.urgency;setDraftFields(true);E('icFiles').value='';E('icFileNote').textContent='มีรูปเดิม '+names.length+' รูปแล้ว เพิ่มได้อีก '+Math.max(0,10-names.length)+' รูป (รวมสูงสุด 10 รูป)';E('icForm').hidden=false;E('icForm').scrollIntoView({block:'start',behavior:'smooth'});};acts.append(b);
      }else if(role.manager&&r.status!=='resolved'){
        acts.innerHTML='<form id="icResponse"><label>แนวทางการแก้ไข<textarea id="icSolution" required maxlength="8000" rows="4">'+safe(r.solution)+'</textarea></label><label>สถานะ<select id="icResolution" required><option value="pending">⏳ ปัญหารอการแก้ไข</option><option value="resolved">✅ ปัญหาได้รับการแก้ไขแล้ว</option></select></label><button type="submit" class="primary">บันทึกแนวทาง / สถานะ</button></form>';
        E('icResponse').onsubmit=async e=>{e.preventDefault();const b=e.target.querySelector('button');if(!E('icSolution').value.trim())return;if(E('icResolution').value==='resolved'&&!confirm('ย้ายเรื่องนี้เข้าคลังปัญหา?'))return;b.disabled=true;const next=E('icResolution').value;try{await rpc('respond',{p_report:id,p_status:next,p_solution:E('icSolution').value});if(still()){selected=next;page=0;msg('บันทึกแนวทางและสถานะแล้ว');await loadList();await openReport(id);}}catch(err){if(still()){error(err);b.disabled=false;}}};
      }
      if(role.manager&&r.status!=='draft'){const t=document.createElement('p');t.className='ic-muted';acts.append(t);try{const deliveries=await rpc('delivery',{p_report:id});if(still())t.textContent='LINE: '+(deliveries.length?deliveries.map(x=>deliveryText[x.state]+' '+x.total+' คน').join(' · '):'ไม่มีผู้รับที่ตั้งค่าไว้');}catch{if(still())t.textContent='ไม่สามารถอ่านสถานะ LINE ได้';}}
      if(!still())return;
      if(!names.length)E('icPhotoList').textContent='ไม่มีรูปแนบ';
      for(const n of names){
        if(!still())return;let cell=document.createElement('div');E('icPhotoList').append(cell);
        try{const blob=await api(sb.storage.from(bucket).download(id+'/'+n.name));if(!still())return;const u=URL.createObjectURL(blob);urls.push(u);let a=document.createElement('a');a.href=u;a.target='_blank';a.rel='noopener noreferrer';let img=document.createElement('img');img.src=u;img.alt='ภาพแนบเหตุการณ์';a.append(img);cell.append(a);}
        catch{if(still())cell.textContent='โหลดรูปไม่สำเร็จ';}
        if(r.status==='draft'&&still()){let b=document.createElement('button');b.type='button';b.textContent='ลบรูป';b.onclick=async()=>{if(!confirm('ลบรูปนี้จากแบบร่าง?'))return;b.disabled=true;try{await api(sb.storage.from(bucket).remove([id+'/'+n.name]));if(still())await openReport(id);}catch(err){if(still()){error(err);b.disabled=false;}}};cell.append(b);}
      }
      if(still())el.scrollIntoView({block:'start',behavior:'smooth'});
    }catch(e){if(still()){el.textContent='ไม่สามารถเปิดรายละเอียดได้';error(e);}}
  }
  try{
    const oldTab=tab;tab=function(id){const result=oldTab.apply(this,arguments);if(id===ID){void activate();}else if(active){active=false;++generation;++listSeq;++rosterSeq;loading=false;clearDetail();formDraft=null;E('icForm').reset();setDraftFields(false);E('icForm').hidden=true;E('icLineCode').textContent='';E('icCopy').hidden=true;E('icList').replaceChildren();E('icRoster').replaceChildren();E('icSubmit').disabled=false;E('icNew').disabled=false;}return result;};
    const oldProfile=renderMyProfile;renderMyProfile=function(){const result=oldProfile.apply(this,arguments);if(mount()&&uid!==current?.id){reset();uid=current?.id;}if(E(ID)?.classList.contains('active'))void activate();return result;};
    const oldAuth=showAuthPanel;showAuthPanel=function(){reset();return oldAuth.apply(this,arguments);};
    // Mount after app's DOMContentLoaded listeners bind existing nav buttons.
    if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
  }catch(e){console.error('[Notify Incharge] Compatibility:',e);}
})();
