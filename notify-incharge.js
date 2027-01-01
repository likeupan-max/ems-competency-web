/* EMS Suandok Notify Incharge — UI v5: topic dropdown + custom topic + archive category/date filters; retains owner edit and group LINE. Load AFTER existing scripts. */
(() => {
  'use strict';
  const ID='emsNotifyIncharge', bucket='ems-incharge-photos';
  const E=id=>document.getElementById(id);
  const issueTopics=Object.freeze(['Triage','EMS','Referral Center','ห้องทำแผล','ห้องฉีดยา','RRT','Active Refer']);
  const customTopic='__other__';
  const topicOptions=()=>issueTopics.map(t=>'<option value="'+t+'">'+t+'</option>').join('')+
    '<option value="'+customTopic+'">อื่น ๆ</option>';
  // Only fixed, trusted category values are inserted into the PostgREST IN filter.
  const standardTopicList='('+issueTopics.map(t=>'"'+t+'"').join(',')+')';
  function filterArchive(query,day,category){
    if(day)query=query.eq('incident_date',day);
    if(issueTopics.includes(category))query=query.eq('title',category);
    else if(category===customTopic)query=query.not('title','in',standardTopicList);
    return query;
  }
  // Keep the existing title column. A pre-existing free-text title is restored under "อื่น ๆ".
  function titlePicker(id){
    return '<label for="'+id+'">หัวข้อปัญหา<select id="'+id+'" required>'+
      '<option value="">เลือกหัวข้อปัญหา</option>'+
      issueTopics.map(t=>'<option value="'+t+'">'+t+'</option>').join('')+
      '<option value="'+customTopic+'">อื่น ๆ (โปรดระบุ)</option></select></label>'+
      '<label id="'+id+'OtherWrap" for="'+id+'Other" hidden>ระบุหัวข้ออื่น ๆ'+
      '<input id="'+id+'Other" maxlength="150" placeholder="ระบุหัวข้อปัญหา" disabled></label>';
  }
  function syncTitlePicker(id){
    const select=E(id),other=E(id+'Other'),wrap=E(id+'OtherWrap');
    const visible=select.value===customTopic;
    wrap.hidden=!visible;other.disabled=select.disabled||!visible;other.required=visible&&!select.disabled;
  }
  function initTitlePicker(id,previous=''){
    const existing=String(previous??'');
    const select=E(id),other=E(id+'Other');
    select.value=issueTopics.includes(existing)?existing:existing?customTopic:'';
    other.value=select.value===customTopic?existing:'';
    select.onchange=()=>{syncTitlePicker(id);if(select.value===customTopic&&!other.disabled)other.focus();};
    syncTitlePicker(id);
  }
  function readTitle(id){
    const value=E(id).value;
    if(issueTopics.includes(value))return value;
    if(value===customTopic)return E(id+'Other').value.trim();
    return '';
  }
  const safe=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const urgency={emergency:'🔴 ปัญหาฉุกเฉิน',urgent:'🟠 ปัญหาเร่งด่วน',routine:'🟡 ปัญหาไม่เร่งด่วน'};
  const statuses={new:'เรื่องใหม่',pending:'⏳ ปัญหารอการแก้ไข',resolved:'✅ ปัญหาได้รับการแก้ไขแล้ว',draft:'แบบร่าง'};
  const shifts={morning:'เช้า',evening:'บ่าย',night:'ดึก'};
  const fileTypes={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'};
  const deliveryText={queued:'รอส่ง',sending:'กำลังส่ง',accepted:'LINE รับคำขอแล้ว',failed:'ส่งไม่สำเร็จ',skipped:'ข้าม (ไม่ได้เชื่อมกลุ่ม/ยกเลิก/หมดอายุ)'};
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
    if(E(ID)){E('icForm').reset();setDraftFields(false);E('icForm').hidden=true;E('icArchiveDate').value='';E('icArchiveTopic').value='';E('icArchiveFilter').hidden=true;E('icList').replaceChildren();E('icRoster').replaceChildren();E('icAdmin').hidden=true;E('icLine').hidden=true;E('icLineCode').textContent='';E('icCopy').hidden=true;E('icPendingBox').hidden=true;E('icPendingName').textContent='';E('icFileNote').textContent='';E('icSubmit').disabled=false;E('icNew').disabled=false;msg('');}
  }
  function mount(){
    if(E(ID))return true;
    const nav=E('mainNav'),parent=E('myProfile')?.parentElement;if(!nav||!parent)return false;
    const css=document.createElement('style');css.textContent=`
    #${ID}{--ic-ink:#173c56;--ic-blue:#176c90;--ic-border:#dbe5ee;--ic-soft:#f4f8fb;--ic-muted:#61798c;max-width:1180px;margin:0 auto;min-width:0;color:#26445b}
    #${ID} *,#${ID} *::before,#${ID} *::after{box-sizing:border-box;min-width:0}
    #${ID} [hidden]{display:none!important}
    #${ID} .ic-card{background:#fff;border:1px solid var(--ic-border);border-radius:16px;padding:22px;margin:16px 0;color:inherit;box-shadow:0 4px 16px rgba(16,51,80,.045);overflow-wrap:anywhere}
    #${ID} .ic-toolbar{display:flex;flex-wrap:wrap;gap:9px;align-items:center}
    #${ID} .ic-title{display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap}
    #${ID} .ic-heading{display:flex;align-items:center;gap:14px;flex:1}
    #${ID} .ic-heading-icon{flex:0 0 50px;width:50px;height:50px;border-radius:14px;display:grid;place-items:center;background:#e7f3f8;color:#176c90;font-size:23px}
    #${ID} .ic-hero{padding:22px 24px;margin:0 0 14px;border:1px solid #d8e7f0;border-left:4px solid #176c90;border-radius:16px;background:linear-gradient(115deg,#ffffff 65%,#eef7fb 100%);box-shadow:0 3px 12px #1238560b}
    #${ID} h2{font-size:25px;font-weight:750;line-height:1.3;margin:0;color:var(--ic-ink)}
    #${ID} h3{font-size:18px;font-weight:750;line-height:1.4;margin:0 0 8px;color:var(--ic-ink)}
    #${ID} p{margin:6px 0;line-height:1.65}
    #${ID} .ic-muted{color:var(--ic-muted);font-size:13px;font-weight:400}
    #${ID} .ic-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
    #${ID} label{display:block;margin:14px 0 8px;font-size:13px;color:#49667d;font-weight:700}
    #${ID} input:not([type=checkbox]),#${ID} select,#${ID} textarea{font:inherit;font-size:14px;font-weight:400;display:block;min-width:0;width:100%;max-width:100%;min-height:44px;border:1px solid #cbdce8;border-radius:10px;background:#fff;color:#253d52;padding:11px 13px;margin-top:6px;box-shadow:none}
    #${ID} textarea{resize:vertical;min-height:110px;line-height:1.65}
    #${ID} input:focus,#${ID} select:focus,#${ID} textarea:focus{outline:2px solid #78b3cc;outline-offset:1px}
    #${ID} input:disabled,#${ID} select:disabled,#${ID} textarea:disabled{background:#f2f5f8;color:#667d8e}
    #${ID} input[type=file]{border:1px dashed #b9cfdf;background:#f8fbfd;padding:12px}
    #${ID} input[type=file]::file-selector-button{background:#e4eff7;color:#205878;border:0;border-radius:7px;padding:8px 12px;font:inherit;font-weight:650;cursor:pointer;margin-right:12px}
    #${ID} button{font:inherit;font-size:13px;font-weight:700;line-height:1.45;min-height:40px;padding:10px 15px;border:1px solid #c9dbe8;border-radius:9px;background:#fff;color:#245675;box-shadow:none;cursor:pointer;white-space:normal;transition:background .15s,border-color .15s,box-shadow .15s}
    #${ID} button:hover:not(:disabled){background:#eff7fc;border-color:#98b9cc}
    #${ID} button:focus-visible{outline:2px solid #70b6d8;outline-offset:2px}
    #${ID} button.primary{background:#176c90;border-color:#176c90;color:#fff;box-shadow:0 2px 6px #176c9021}
    #${ID} button.primary:hover:not(:disabled){background:#115573;border-color:#115573}
    #${ID} button:disabled{opacity:.5;cursor:not-allowed}
    #${ID} button.ic-danger{color:#a94348;border-color:#eed3d5;background:#fff}
    #${ID} button.ic-danger:hover:not(:disabled){background:#fff2f3;border-color:#dcb5b9}
    #${ID} .ic-notice{display:flex;gap:11px;align-items:flex-start;padding:12px 15px;margin:0;background:#fffbef;border:1px solid #ebdfb8;color:#795c24;border-radius:11px;font-size:12px;line-height:1.7}
    #${ID} .ic-notice-mark{flex:0 0 19px;width:19px;height:19px;text-align:center;border-radius:50%;font-weight:800;background:#f2e3b6;color:#795c24;line-height:19px}
    #${ID} .ic-error{color:#a92e3b!important;font-weight:700;background:#fdf1f1!important;border-color:#f0ced2!important}
    #${ID} .ic-message{padding:10px 13px;border:1px solid #cce4d7;background:#edf8f2;color:#25664c;border-radius:9px;margin:12px 0;overflow-wrap:anywhere;font-size:13px}
    #${ID} .ic-message:empty{display:none}
    #${ID} #icTabs{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px;background:#f1f5f8;border:1px solid #e2eaf1;padding:5px;border-radius:12px;margin:0 0 18px}
    #${ID} #icTabs button{min-height:46px;padding:9px 8px;border:1px solid transparent;color:#5a7183;background:transparent;box-shadow:none;font-size:13px}
    #${ID} #icTabs button:hover:not(:disabled){background:#e4eef5}
    #${ID} #icTabs .ic-current{background:#fff!important;color:#176c90!important;border-color:#d8e5ef!important;box-shadow:0 2px 6px #12385613;font-weight:800}
    #${ID} #icList{min-height:96px}
    #${ID} .ic-empty{display:grid;justify-items:center;text-align:center;padding:28px 12px;color:#7890a1;font-size:13px;gap:10px;border:1px dashed #dce6ed;border-radius:11px;background:#fbfdfe}
    #${ID} .ic-empty-icon{display:grid;place-items:center;width:42px;height:42px;background:#eaf2f7;border-radius:12px;color:#648aa4;font-size:20px}
    #${ID} button.ic-report{position:relative;display:flex;flex-direction:column;align-items:flex-start;gap:5px;width:100%;text-align:left;margin:10px 0;padding:16px 40px 16px 16px;border:1px solid #dce6ee;border-left:4px solid #91adbf;border-radius:12px;background:#fff;color:var(--ic-ink)}
    #${ID} button.ic-report::after{content:'›';position:absolute;right:15px;top:50%;transform:translateY(-50%);font-size:24px;font-weight:400;color:#7692a6}
    #${ID} button.ic-report[data-urgency="emergency"]{border-left-color:#dc5262}
    #${ID} button.ic-report[data-urgency="urgent"]{border-left-color:#ed9b55}
    #${ID} button.ic-report[data-urgency="routine"]{border-left-color:#d7b34d}
    #${ID} button.ic-report strong{display:block;overflow-wrap:anywhere;font-size:15px;font-weight:750;line-height:1.5}
    #${ID} .ic-meta{display:flex;gap:7px 12px;flex-wrap:wrap;align-items:center;font-size:12px;font-weight:500;color:#5f788a}
    #${ID} .ic-pill,#${ID} .ic-tag{display:inline-flex;align-items:center;border-radius:99px;background:#edf3f7;color:#4b667b;padding:4px 9px;font-size:12px;font-weight:700;line-height:1.5}
    #${ID} .ic-pill[data-status="new"]{background:#e9f4fb;color:#216587}
    #${ID} .ic-pill[data-status="pending"],#${ID} .ic-tag.ic-wait{background:#fff3db;color:#93631a}
    #${ID} .ic-pill[data-status="resolved"],#${ID} .ic-tag.ic-good{background:#e5f3e9;color:#277049}
    #${ID} .ic-tag.ic-selected{background:#e7f1f9;color:#23688c}
    #${ID} #icPage{justify-content:center;margin-top:18px;color:#607c8f;font-size:13px}
    #${ID} #icForm>.ic-toolbar{margin-top:20px;padding-top:16px;border-top:1px solid #e5edf3}
    #${ID} #icNew{font-size:14px;min-height:44px;padding:11px 20px}
    #${ID} #icAdmin .ic-admin-head,#${ID} #icLine .ic-admin-head{padding-bottom:15px;border-bottom:1px solid #e5edf3;margin-bottom:13px}
    #${ID} #icSearch{max-width:460px}
    #${ID} #icRoster{margin-top:15px;max-height:440px;overflow:auto;overscroll-behavior:contain;padding-right:2px}
    #${ID} .ic-person{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:14px 12px;border-bottom:1px solid #e5edf3;background:#fff}
    #${ID} .ic-person:first-child{border-top:1px solid #e5edf3}
    #${ID} .ic-person:hover{background:#f9fcfe}
    #${ID} .ic-person-info{display:flex;align-items:center;gap:11px;flex:1}
    #${ID} .ic-avatar{width:40px;height:40px;flex:0 0 40px;display:grid;place-items:center;border-radius:50%;background:#eaf1f6;color:#557e99;font-size:15px;font-weight:800}
    #${ID} .ic-person-info strong{font-size:14px;color:#24455d;overflow-wrap:anywhere}
    #${ID} .ic-person-tags{display:flex;flex-wrap:wrap;gap:5px;margin-top:5px;align-items:center}
    #${ID} .ic-person button{flex-shrink:0}
    #${ID} .ic-photos{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:12px;margin-bottom:18px}
    #${ID} .ic-photos img{width:100%;max-height:270px;object-fit:contain;background:#f1f5f8;border:1px solid #e0e9f0;border-radius:11px}
    #${ID} .ic-photos button{margin-top:6px}
    #${ID} .ic-pre{white-space:pre-wrap;overflow-wrap:anywhere}
    #${ID} .ic-history{border-left:3px solid #cadae6;padding:10px 14px;margin:12px 0;background:#f6f9fb;border-radius:0 8px 8px 0}
    #${ID} #icHistory{margin-bottom:18px}
    #${ID} #icDetailActions{border-top:1px solid #e4edf3;padding-top:15px;display:block}
    #${ID} #icLineCode:not(:empty){background:#eef6f9;border:1px solid #d5e7ee;border-radius:9px;padding:12px;color:#205b74;font-family:ui-monospace,SFMono-Regular,monospace;font-size:13px;user-select:all}
    #${ID} #icLinkStatus{display:inline-block!important;border-radius:99px;background:#eef5f9;color:#386981;padding:4px 10px;font-size:12px;font-weight:700}
    #${ID} #icArchiveFilter{display:flex;align-items:end;gap:12px;flex-wrap:wrap;margin-bottom:16px;padding:12px 15px;border-radius:11px;background:#f1f7fb;border:1px solid #dce8f0}
    #${ID} #icArchiveFilter label{margin:0;flex:1 1 170px;max-width:320px}
    #${ID} .ic-edit-form{margin:14px 0;padding:16px;border:1px solid #d5e5ef;border-radius:12px;background:#f7fbfd}
    #${ID} .ic-edit-form .ic-remove-row{display:flex;align-items:center;gap:10px;padding:8px 11px;background:#fff;border:1px solid #e0eaf1;border-radius:8px;margin:6px 0;color:#385a70;cursor:pointer}
    #${ID} .ic-edit-form input[type=checkbox]{width:18px;height:18px;accent-color:#176c90;flex-shrink:0}
    #${ID} .ic-edit-history{border-left:3px solid #56a2bd;padding:11px 14px;margin:10px 0;background:#f4f9fc;border-radius:0 8px 8px 0}
    #${ID} .ic-edit-history summary{cursor:pointer;font-weight:700;color:#245675}
    #${ID} .ic-change-row{padding-top:9px;margin-top:9px;border-top:1px solid #dce6ee;font-size:13px}
    #${ID} .ic-before{color:#687d8d} #${ID} .ic-after{color:#206a4d}
    @media(max-width:700px){
      #${ID} .ic-card{padding:16px;margin:12px 0;border-radius:13px}
      #${ID} #icArchiveFilter label{flex:1 1 100%;max-width:none}
      #${ID} #icArchiveClear{width:100%}
      #${ID} .ic-hero{padding:16px;border-radius:13px}
      #${ID} .ic-hero .ic-title{gap:14px}
      #${ID} .ic-hero .ic-toolbar{width:100%;display:grid;grid-template-columns:minmax(0,1fr) auto}
      #${ID} .ic-heading-icon{height:42px;width:42px;flex-basis:42px;font-size:20px}
      #${ID} h2{font-size:21px}
      #${ID} #icTabs{grid-template-columns:repeat(2,minmax(0,1fr));margin-bottom:14px}
      #${ID} .ic-grid{grid-template-columns:1fr;gap:0}
      #${ID} .ic-person{gap:9px;padding:12px 0;align-items:flex-start}
      #${ID} .ic-person button{font-size:12px;padding:8px 10px;min-height:38px;max-width:44%}
      #${ID} .ic-avatar{display:none}
      #${ID} input:not([type=checkbox]),#${ID} select,#${ID} textarea{font-size:16px}
    }
    `;document.head.append(css);
    const button=document.createElement('button');button.type='button';button.dataset.tab=ID;button.textContent='🔔 Notify Incharge';nav.append(button);
    const root=document.createElement('section');root.id=ID;root.className='tab';root.innerHTML=`
      <div class="ic-hero"><div class="ic-title"><div class="ic-heading"><span class="ic-heading-icon" aria-hidden="true">🔔</span><div><h2>Notify Incharge</h2><p id="icRole" class="ic-muted"></p></div></div><div class="ic-toolbar"><button type="button" class="primary" id="icNew">＋ แจ้งปัญหา</button><button type="button" id="icRefresh">↻ รีเฟรช</button></div></div></div>
      <p class="ic-notice"><span class="ic-notice-mark" aria-hidden="true">!</span><span><strong>กรณีฉุกเฉิน:</strong> ติดต่อ Incharge โดยตรง ไม่ควรรอ LINE และหลีกเลี่ยงข้อมูลระบุตัวผู้ป่วย (ชื่อ HN หรือภาพใบหน้า)</span></p>
      <div id="icMessage" class="ic-message" role="status" aria-live="polite"></div>
      <form id="icForm" class="ic-card" hidden>
        <h3>แจ้งปัญหาใหม่</h3>
        <div class="ic-grid"><label>วันที่เกิดเหตุ<input id="icDate" type="date" required></label><label>เวร<select id="icShift" required><option value="">เลือกเวร</option><option value="morning">เช้า</option><option value="evening">บ่าย</option><option value="night">ดึก</option></select></label></div>
        ${titlePicker('icTitle')}
        <label>รายละเอียดเหตุการณ์<textarea id="icDetails" required maxlength="8000" rows="5"></textarea></label>
        <label>ความเร่งด่วนในการแก้ไข<select id="icUrgency" required><option value="">เลือกความเร่งด่วน</option><option value="emergency">🔴 ปัญหาฉุกเฉิน</option><option value="urgent">🟠 ปัญหาเร่งด่วน</option><option value="routine">🟡 ปัญหาไม่เร่งด่วน</option></select></label>
        <label>แนบรูปภาพ (ไม่บังคับ)<input id="icFiles" type="file" accept="image/jpeg,image/png,image/webp" multiple></label><p class="ic-muted" id="icFileNote">สูงสุด 10 รูป รูปละไม่เกิน 5 MB (JPG, PNG, WebP)</p>
        <div class="ic-toolbar"><button type="submit" class="primary" id="icSubmit">ส่งเรื่อง</button><button type="button" id="icCancel">ยกเลิก/พักแบบร่าง</button></div>
      </form>
      <div class="ic-card"><h3>รายการแจ้งปัญหา</h3><div id="icTabs" class="ic-toolbar" role="group" aria-label="สถานะปัญหา">
        <button type="button" data-ic-status="new">เรื่องใหม่</button><button type="button" data-ic-status="pending">⏳ ปัญหารอการแก้ไข</button><button type="button" data-ic-status="resolved">✅ คลังปัญหา</button><button type="button" data-ic-status="draft">แบบร่างของฉัน</button>
      </div><div id="icArchiveFilter" hidden><label>วันที่เกิดเหตุ<input type="date" id="icArchiveDate"></label><label>หมวดหมู่หัวข้อ<select id="icArchiveTopic"><option value="">ทุกหมวดหมู่</option>${topicOptions()}</select></label><button type="button" id="icArchiveClear">ล้างตัวกรอง / ดูทั้งหมด</button></div><div id="icList" aria-live="polite"></div><div class="ic-toolbar" id="icPage" hidden><button type="button" id="icPrev">ก่อนหน้า</button><span id="icPageNo"></span><button type="button" id="icNext">ถัดไป</button></div></div>
      <div id="icDetail" class="ic-card" hidden></div>
      <div id="icLine" class="ic-card" hidden><div class="ic-admin-head"><div class="ic-title"><h3>เชื่อมกลุ่ม LINE Incharge</h3><span class="ic-tag ic-selected">Admin</span></div><p id="icLinkStatus"></p></div><p class="ic-muted">เชิญ LINE Official Account เข้ากลุ่มเฉพาะ Incharge ก่อน สร้างรหัสแล้วส่งในกลุ่มนั้นภายใน 10 นาที จากนั้นรีเฟรชเว็บไซต์และยืนยันชื่อกลุ่มที่ถูกต้อง</p><div class="ic-toolbar"><button type="button" id="icCode" class="primary">สร้างรหัสเชื่อมกลุ่ม</button><button type="button" id="icGroupRefresh">↻ ตรวจสอบสถานะ</button><button type="button" id="icUnlink" class="ic-danger">ยกเลิกการเชื่อมกลุ่ม</button></div><p class="ic-pre" id="icLineCode"></p><button type="button" id="icCopy" hidden>คัดลอกรหัส</button><div id="icPendingBox" class="ic-history" hidden><strong>กลุ่มที่รอการยืนยัน</strong><p id="icPendingName"></p><button type="button" class="primary" id="icConfirm" hidden>ยืนยันกลุ่มนี้</button><p class="ic-muted">ตรวจสอบให้แน่ใจว่าเป็นกลุ่มเฉพาะ Incharge ของหน่วยงาน</p></div><p class="ic-muted">การเพิ่มหรือลบสมาชิกในกลุ่ม LINE ต้องจัดการใน LINE แยกจากสิทธิ์ Incharge ในเว็บ</p></div>
      <div id="icAdmin" class="ic-card" hidden><div class="ic-admin-head"><div class="ic-title"><h3>จัดการ Incharge</h3><span class="ic-tag ic-selected">Admin</span></div><p class="ic-muted">กำหนดสมาชิกที่มีสิทธิ์ดูและจัดการเรื่องทั้งหมดในเว็บไซต์</p></div><label>ค้นหาสมาชิก<input id="icSearch" type="search" placeholder="ชื่อหรือตำแหน่ง"></label><div id="icRoster"></div></div>
    `;parent.append(root);
    // Existing init() may already bind navigation. Only call the existing tab if not active.
    button.addEventListener('click',e=>{e.stopImmediatePropagation();if(!root.classList.contains('active'))tab(ID);else if(!active)void activate();});
    E('icNew').onclick=()=>{clearDetail();formDraft=null;E('icForm').reset();E('icDate').value=today();E('icDate').max=today();setDraftFields(false);E('icFileNote').textContent='สูงสุด 10 รูป รูปละไม่เกิน 5 MB (JPG, PNG, WebP)';E('icForm').hidden=false;E('icForm').scrollIntoView({block:'start',behavior:'smooth'});};
    E('icCancel').onclick=()=>{if(loading)return;E('icForm').hidden=true;formDraft=null;setDraftFields(false);void loadList();};
    initTitlePicker('icTitle');
    E('icForm').onsubmit=e=>{e.preventDefault();void submit();};
    E('icRefresh').onclick=()=>void activate();
    E('icTabs').addEventListener('click',e=>{const b=e.target.closest('[data-ic-status]');if(b){selected=b.dataset.icStatus;page=0;clearDetail();void loadList();}});
    E('icArchiveDate').max=today();
    E('icArchiveDate').onchange=()=>{page=0;clearDetail();void loadList();};
    E('icArchiveTopic').onchange=()=>{page=0;clearDetail();void loadList();};
    E('icArchiveClear').onclick=()=>{E('icArchiveDate').value='';E('icArchiveTopic').value='';page=0;clearDetail();void loadList();};
    E('icPrev').onclick=()=>{if(page>0){page--;clearDetail();void loadList();}};
    E('icNext').onclick=()=>{page++;clearDetail();void loadList();};
    E('icCode').onclick=async()=>{const g=generation;try{const code=await rpc('group_new_code');if(!live(g))return;E('icLineCode').textContent='LINKGROUP '+code;E('icCopy').hidden=false;await refreshGroup();}catch(e){if(live(g))error(e);}};
    E('icCopy').onclick=async()=>{try{await navigator.clipboard.writeText(E('icLineCode').textContent);msg('คัดลอกรหัสแล้ว');}catch{msg('กรุณาเลือกรหัสแล้วคัดลอกด้วยตนเอง');}};
    E('icUnlink').onclick=async()=>{if(!confirm('ยกเลิกการแจ้งเตือนเข้ากลุ่ม LINE นี้?'))return;const g=generation;try{await rpc('group_unlink');if(live(g)){E('icLineCode').textContent='';E('icCopy').hidden=true;await refreshGroup();msg('ยกเลิกการเชื่อมกลุ่มแล้ว');}}catch(e){if(live(g))error(e);}};
    E('icGroupRefresh').onclick=async()=>{try{await refreshGroup();}catch(e){error(e);}};
    E('icConfirm').onclick=async()=>{if(!confirm('ยืนยันกลุ่ม LINE ที่แสดงเป็นกลุ่ม Incharge ของหน่วยงาน?'))return;const g=generation;try{await rpc('group_confirm');if(live(g)){E('icLineCode').textContent='';E('icCopy').hidden=true;await refreshGroup();msg('เชื่อมกลุ่ม LINE แล้ว');}}catch(e){if(live(g))error(e);}};
    return true;
  }
  async function refreshRole(){
    const g=generation,data=await rpc('me');if(!live(g))return false;role=data||{};
    if(!role.approved)throw Error('บัญชียังไม่ได้รับอนุมัติ');
    E('icRole').textContent=role.manager?'คุณสามารถดูและจัดการเรื่องร้องเรียนทั้งหมดได้':'คุณจะเห็นเฉพาะเรื่องของตนเอง';
    E('icAdmin').hidden=!role.admin;E('icLine').hidden=!role.admin;
    if(role.admin){try{await refreshGroup();}catch(e){if(live(g)){E('icLinkStatus').textContent='ไม่สามารถโหลดสถานะกลุ่มได้';E('icCode').disabled=true;E('icUnlink').disabled=true;E('icPendingBox').hidden=true;console.warn('[Notify Incharge] Group status unavailable');}}}
    return true;
  }
  async function refreshGroup(){
    const g=generation;if(!role.admin)return;
    const state=await rpc('group_status');if(!live(g)||!role.admin)return;
    E('icLinkStatus').textContent=state.linked?'✓ เชื่อมกลุ่ม: '+(state.group_name||'LINE group'):'ยังไม่ได้เชื่อมกลุ่ม LINE';
    E('icCode').disabled=false;E('icUnlink').disabled=!(state.linked||state.pending);
    E('icPendingBox').hidden=!state.pending;E('icPendingName').textContent=state.pending?(state.pending_name||'LINE group'):'';
    E('icConfirm').hidden=!state.can_confirm;
    if(state.pending){E('icLineCode').textContent='';E('icCopy').hidden=true;}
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
      E('icArchiveFilter').hidden=view!=='resolved';E('icArchiveDate').max=today();
      let query=sb.from('ems_ic_reports').select('id,title,incident_date,shift,urgency,status,created_at').eq('status',view);
      if(view==='resolved')query=filterArchive(query,E('icArchiveDate').value,E('icArchiveTopic').value);
      const rows=await api(query.order('created_at',{ascending:false}).order('id',{ascending:false}).range(p*30,p*30+30));
      if(!live(g)||seq!==listSeq)return;
      E('icList').replaceChildren();
      if(!rows.length)E('icList').innerHTML='<div class="ic-empty"><span class="ic-empty-icon" aria-hidden="true">☷</span><span>'+(view==='resolved'&&(E('icArchiveDate').value||E('icArchiveTopic').value)?'ไม่พบเรื่องในคลังที่ตรงกับตัวกรอง':'ยังไม่มีรายการในสถานะนี้')+'</span></div>';
      for(const r of rows.slice(0,30)){const b=document.createElement('button');b.type='button';b.className='ic-report';b.dataset.urgency=r.urgency;b.innerHTML='<strong>'+safe(r.title)+'</strong><span class="ic-meta"><span>'+safe(urgency[r.urgency])+'</span><span>'+safe(dateText(r.incident_date))+' · เวร'+safe(shifts[r.shift])+'</span><span class="ic-pill" data-status="'+safe(r.status)+'">'+safe(statuses[r.status])+'</span></span>';b.onclick=()=>void openReport(r.id);E('icList').append(b);}
      E('icPage').hidden=p===0&&rows.length<=30;E('icPrev').disabled=p===0;E('icNext').disabled=rows.length<=30;E('icPageNo').textContent='หน้า '+(p+1);
    }catch(e){if(live(g)&&seq===listSeq){E('icList').replaceChildren();error(e);}}
  }
  async function loadRoster(){
    const g=generation,seq=++rosterSeq;
    try{
      const rows=await rpc('roster');if(!live(g)||seq!==rosterSeq||!role.admin)return;
      const draw=()=>{if(!live(g)||seq!==rosterSeq||!role.admin)return;const box=E('icRoster');box.replaceChildren();const q=E('icSearch').value.toLowerCase().trim();
        for(const r of rows.filter(x=>(x.display_name+' '+x.position).toLowerCase().includes(q))){
          const el=document.createElement('div');el.className='ic-person';const label=document.createElement('div');label.className='ic-person-info';label.innerHTML='<span class="ic-avatar" aria-hidden="true">'+safe((r.display_name||'–').trim().slice(0,1)||'–')+'</span><div><strong>'+safe(r.display_name)+'</strong><div class="ic-person-tags"><span class="ic-tag">'+safe(r.position)+'</span>'+(r.active?'<span class="ic-tag ic-selected">Incharge</span>':'<span class="ic-tag">ไม่ได้เป็น Incharge</span>')+'</div></div>';
          const b=document.createElement('button');b.type='button';b.textContent=r.active?'ยกเลิก Incharge':'เพิ่ม Incharge';b.className=r.active?'ic-danger':'primary';b.onclick=async()=>{if(r.active&&!confirm('ยกเลิกสิทธิ์ Incharge ของสมาชิกนี้? (หากต้องการหยุดรับ LINE ให้ลบออกจากกลุ่มด้วย)'))return;b.disabled=true;try{await rpc('assign',{p_person:r.person_id,p_active:!r.active});if(live(g)){await refreshRole();await loadRoster();msg('บันทึกสิทธิ์แล้ว');}}catch(e){if(live(g)){error(e);b.disabled=false;}}};el.append(label,b);box.append(el);
        }if(!box.children.length)box.innerHTML='<div class="ic-empty">ไม่พบสมาชิก</div>';
      };E('icSearch').oninput=draw;draw();
    }catch(e){if(live(g)&&seq===rosterSeq)error(e);}
  }
  async function photoNames(id){return await rpc('edit_photos',{p_report:id})||[];}
  function setDraftFields(lock){for(const k of ['icDate','icShift','icTitle','icDetails','icUrgency'])E(k).disabled=lock;syncTitlePicker('icTitle');}
  async function submit(){
    if(loading||!role.approved)return;const g=generation;
    try{
      const files=[...E('icFiles').files];
      if(files.length>10||files.some(f=>!fileTypes[f.type]||f.size>5242880||!f.size))throw Error('เลือกรูป JPG, PNG หรือ WebP ไม่เกิน 10 รูป รูปละ 5 MB');
      const title=readTitle('icTitle');
      if(!formDraft&&(!title||title.length>150||!E('icDetails').value.trim()))throw Error('กรุณาเลือกหัวข้อ ระบุหัวข้ออื่น ๆ หากเลือกอื่น ๆ และกรอกรายละเอียด');
      loading=true;E('icSubmit').disabled=E('icNew').disabled=true;msg('กำลังบันทึก…');
      if(!formDraft){const id=await rpc('create_draft',{p_date:E('icDate').value,p_shift:E('icShift').value,p_title:title,p_details:E('icDetails').value,p_urgency:E('icUrgency').value});if(!live(g))return;formDraft=id;setDraftFields(true);}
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
      formDraft=null;E('icForm').reset();setDraftFields(false);E('icForm').hidden=true;selected='new';page=0;msg('ส่งเรื่องแล้ว');await loadList();
    }catch(e){if(live(g)){error(e);if(formDraft){E('icFiles').value='';E('icFileNote').textContent='บันทึกเป็นแบบร่างแล้ว รูปที่อัปโหลดสำเร็จยังอยู่ ตรวจสอบได้ในแท็บแบบร่าง แล้วเลือกเฉพาะรูปที่ยังไม่สำเร็จก่อนส่งใหม่';}}}finally{if(live(g)){loading=false;E('icSubmit').disabled=E('icNew').disabled=false;}}
  }
  function renderEditHistory(edits,name,still){
    const box=E('icEditHistory');if(!box)return;
    if(!edits.length){box.textContent='ยังไม่มีประวัติการแก้ไขเนื้อหา';return;}
    const labels={incident_date:'วันที่เกิดเหตุ',shift:'เวร',title:'หัวข้อ',details:'รายละเอียด',urgency:'ความเร่งด่วน'};
    const pretty=(k,v)=>k==='incident_date'?dateText(v):k==='shift'?(shifts[v]||v):k==='urgency'?(urgency[v]||v):v;
    for(const edit of edits){
      const before=edit.before_data||{},after=edit.after_data||{};
      const d=document.createElement('details');d.className='ic-edit-history';
      const summary=document.createElement('summary');summary.textContent='แก้ไขโดย '+name(edit.actor_id)+' · '+timeText(edit.created_at);d.append(summary);
      for(const k of Object.keys(labels))if(before[k]!==after[k]){
        const row=document.createElement('div');row.className='ic-change-row';
        row.innerHTML='<strong>'+safe(labels[k])+'</strong><p class="ic-pre ic-before">เดิม: '+safe(pretty(k,before[k]))+'</p><p class="ic-pre ic-after">ใหม่: '+safe(pretty(k,after[k]))+'</p>';d.append(row);
      }
      const old=Array.isArray(before.photos)?before.photos:[],now=Array.isArray(after.photos)?after.photos:[];
      const removed=old.filter(p=>!now.includes(p)),added=now.filter(p=>!old.includes(p));
      if(removed.length||added.length){
        const row=document.createElement('div');row.className='ic-change-row';row.textContent='รูปภาพ: เพิ่ม '+added.length+' รูป · นำออก '+removed.length+' รูป';d.append(row);
        const b=document.createElement('button');b.type='button';b.textContent='ดูรูปภาพที่เปลี่ยน';d.append(b);
        const preview=document.createElement('div');preview.className='ic-photos';d.append(preview);
        b.onclick=async()=>{b.disabled=true;for(const [kind,paths] of [['นำออก',removed],['เพิ่ม',added]])for(const path of paths){if(!still())return;const cell=document.createElement('div');const cap=document.createElement('p');cap.className='ic-muted';cap.textContent=kind;cell.append(cap);preview.append(cell);try{const blob=await api(sb.storage.from(bucket).download(path));if(!still())return;const url=URL.createObjectURL(blob);urls.push(url);const img=document.createElement('img');img.src=url;img.alt='รูปภาพในประวัติการแก้ไข';cell.append(img);}catch{if(still())cell.append(document.createTextNode('โหลดรูปไม่สำเร็จ'));}}};
      }
      box.append(d);
    }
    if(edits.length===100){const cap=document.createElement('p');cap.className='ic-muted';cap.textContent='แสดงประวัติล่าสุด 100 รายการ';box.append(cap);}
  }
  function showOwnerEdit(r,names,still){
    if(!still())return;
    const area=E('icEditArea');area.hidden=false;E('icEditOwn').disabled=true;
    area.innerHTML='<form class="ic-edit-form" id="icOwnerEditForm"><h3>แก้ไขเรื่องของฉัน</h3><div class="ic-grid"><label>วันที่เกิดเหตุ<input id="icEditDate" type="date" required></label><label>เวร<select id="icEditShift" required><option value="morning">เช้า</option><option value="evening">บ่าย</option><option value="night">ดึก</option></select></label></div>'+titlePicker('icEditTitle')+'<label>รายละเอียดเหตุการณ์<textarea id="icEditDetails" required maxlength="8000" rows="5"></textarea></label><label>ความเร่งด่วน<select id="icEditUrgency" required><option value="emergency">🔴 ปัญหาฉุกเฉิน</option><option value="urgent">🟠 ปัญหาเร่งด่วน</option><option value="routine">🟡 ปัญหาไม่เร่งด่วน</option></select></label><div id="icRemovePhotos"></div><label>เพิ่มรูปภาพ<input id="icEditFiles" type="file" accept="image/jpeg,image/png,image/webp" multiple></label><p class="ic-muted">รวมรูปที่แสดงไม่เกิน 10 รูป รูปเดิมที่นำออกยังเก็บในประวัติ • การแก้ไขไม่ส่ง LINE ซ้ำ หากปัญหาเปลี่ยนเป็นฉุกเฉินโปรดแจ้ง Incharge โดยตรง</p><div class="ic-toolbar"><button id="icEditSave" type="submit" class="primary">บันทึกการแก้ไข</button><button id="icEditCancel" type="button">ยกเลิก</button></div><p id="icEditStatus" class="ic-muted" role="status" aria-live="polite"></p></form>';
    E('icEditDate').value=r.incident_date;E('icEditDate').max=today();E('icEditShift').value=r.shift;initTitlePicker('icEditTitle',r.title);E('icEditDetails').value=r.details;E('icEditUrgency').value=r.urgency;
    if(names.length){const h=document.createElement('p');h.className='ic-muted';h.textContent='เลือกรูปที่ต้องการนำออก (ตามลำดับรูปด้านบน)';E('icRemovePhotos').append(h);
      names.forEach((n,i)=>{const label=document.createElement('label');label.className='ic-remove-row';const input=document.createElement('input');input.type='checkbox';input.value=r.id+'/'+n.name;input.className='ic-remove-photo';label.append(input,document.createTextNode('นำรูปที่ '+(i+1)+' ออก'));E('icRemovePhotos').append(label);});}
    E('icEditCancel').onclick=()=>{area.replaceChildren();area.hidden=true;E('icEditOwn').disabled=false;};
    E('icOwnerEditForm').onsubmit=async ev=>{
      ev.preventDefault();const form=ev.target,save=E('icEditSave'),cancel=E('icEditCancel'),status=E('icEditStatus');if(save.disabled)return;
      const files=[...E('icEditFiles').files],removed=[...form.querySelectorAll('.ic-remove-photo:checked')].map(x=>x.value);
      const values={p_date:E('icEditDate').value,p_shift:E('icEditShift').value,p_title:readTitle('icEditTitle'),p_details:E('icEditDetails').value.trim(),p_urgency:E('icEditUrgency').value,p_remove:removed};
      if(!values.p_title||values.p_title.length>150||!values.p_details){status.textContent='กรุณาเลือกหัวข้อ ระบุหัวข้ออื่น ๆ หากเลือกอื่น ๆ และกรอกรายละเอียด';return;}
      if(files.length+names.length-removed.length>10||files.length>10||files.some(f=>!fileTypes[f.type]||!f.size||f.size>5242880)){status.textContent='รวมไม่เกิน 10 รูป ใช้ JPG, PNG, WebP รูปละไม่เกิน 5 MB';return;}
      if(removed.length&&!confirm('นำรูปที่เลือกออกจากรายการปัจจุบัน? รูปเดิมยังอยู่ในประวัติ'))return;
      save.disabled=cancel.disabled=true;const uploads=files.map(f=>crypto.randomUUID()+'.'+fileTypes[f.type]);let attempted=[],committed=false;
      try{
        status.textContent='กำลังบันทึก…';
        const session=await rpc('edit_begin',{p_report:r.id,p_expected:r.updated_at,p_upload_names:uploads});
        for(let i=0;i<files.length;i++){
          if(!still())throw Error('Edit interrupted');
          status.textContent='กำลังอัปโหลด '+(i+1)+' / '+files.length;
          const path=r.id+'/'+session+'/'+uploads[i];attempted.push(path);
          await api(sb.storage.from(bucket).upload(path,files[i],{contentType:files[i].type,upsert:false}));
        }
        if(!still())throw Error('Edit interrupted');
        await rpc('edit_commit',{p_edit:session,...values});committed=true;
        if(still()){msg('บันทึกการแก้ไขแล้ว');await loadList();await openReport(r.id);}
      }catch(e){
        // Only uncommitted staged files can be deleted; committed originals remain intact.
        if(!committed&&attempted.length){try{await api(sb.storage.from(bucket).remove(attempted));}catch{/* best effort; staged files remain private */}}
        if(still()){status.textContent='ไม่สำเร็จ: '+(e?.message||'กรุณาลองใหม่')+' • หากข้อมูลมีการเปลี่ยน ให้เปิดรายการใหม่';save.disabled=cancel.disabled=false;}
      }
    };
    area.scrollIntoView({block:'start',behavior:'smooth'});
  }
  async function openReport(id){
    const g=generation,seq=++detailSeq;opened=id;clearPhotos();const el=E('icDetail');el.hidden=false;el.textContent='กำลังโหลดรายละเอียด…';
    const still=()=>live(g)&&seq===detailSeq;
    try{
      const [r,h,people,names,edits]=await Promise.all([api(sb.from('ems_ic_reports').select('*').eq('id',id).single()),api(sb.from('ems_ic_history').select('*').eq('report_id',id).order('created_at',{ascending:true}).order('id',{ascending:true})),rpc('people',{p_report:id}),photoNames(id),api(sb.from('ems_ic_edit_history').select('id,actor_id,created_at,before_data,after_data').eq('report_id',id).order('created_at',{ascending:false}).order('id',{ascending:false}).limit(100))]);
      if(!still())return;const name=x=>people.find(p=>p.person_id===x)?.display_name||'ไม่พบข้อมูล';
      el.innerHTML='<div class="ic-title"><h3>'+safe(r.title)+'</h3><div class="ic-toolbar"><button type="button" id="icEditOwn" class="primary" hidden>แก้ไขเรื่องของฉัน</button><button type="button" id="icCloseDetail">ปิด</button></div></div><div class="ic-meta"><span>'+safe(urgency[r.urgency])+'</span><span class="ic-pill" data-status="'+safe(r.status)+'">'+safe(statuses[r.status])+'</span></div><p>วันที่ '+safe(dateText(r.incident_date))+' · เวร'+safe(shifts[r.shift])+'</p><p>ผู้แจ้ง: '+safe(name(r.reporter_id))+'</p><p class="ic-muted">ส่งเรื่อง: '+safe(timeText(r.submitted_at))+'</p><h3>รายละเอียดเหตุการณ์</h3><p class="ic-pre">'+safe(r.details)+'</p><h3>รูปภาพแนบ ('+names.length+')</h3><div id="icPhotoList" class="ic-photos"></div><div id="icEditArea" hidden></div><h3 style="margin-top:16px">ประวัติการแก้ไขเนื้อหา</h3><div id="icEditHistory"></div><h3 style="margin-top:16px">ประวัติการแก้ไขปัญหา</h3><div id="icHistory"></div><div id="icDetailActions"></div>';
      E('icCloseDetail').onclick=clearDetail;
      const canEdit=r.reporter_id===uid&&['new','pending'].includes(r.status);
      E('icEditOwn').hidden=!canEdit;
      if(canEdit)E('icEditOwn').onclick=()=>showOwnerEdit(r,names,still);
      renderEditHistory(edits||[],name,still);

      for(const row of h){const div=document.createElement('div');div.className='ic-history';div.innerHTML='<strong>'+safe(statuses[row.status])+'</strong><p class="ic-muted">'+safe(name(row.actor_id))+' · '+safe(timeText(row.created_at))+'</p>'+(row.solution?'<p class="ic-pre">'+safe(row.solution)+'</p>':'');E('icHistory').append(div);}
      if(!h.length)E('icHistory').textContent='ยังไม่มีประวัติ';
      const acts=E('icDetailActions');
      if(r.status==='draft'){
        const b=document.createElement('button');b.className='primary';b.type='button';b.textContent='ดำเนินการส่งแบบร่างต่อ';b.onclick=()=>{formDraft=id;E('icDate').value=r.incident_date;E('icShift').value=r.shift;initTitlePicker('icTitle',r.title);E('icDetails').value=r.details;E('icUrgency').value=r.urgency;setDraftFields(true);E('icFiles').value='';E('icFileNote').textContent='มีรูปเดิม '+names.length+' รูปแล้ว เพิ่มได้อีก '+Math.max(0,10-names.length)+' รูป (รวมสูงสุด 10 รูป)';E('icForm').hidden=false;E('icForm').scrollIntoView({block:'start',behavior:'smooth'});};acts.append(b);
      }else if(role.manager&&r.status!=='resolved'){
        acts.innerHTML='<form id="icResponse"><label>แนวทางการแก้ไข<textarea id="icSolution" required maxlength="8000" rows="4">'+safe(r.solution)+'</textarea></label><label>สถานะ<select id="icResolution" required><option value="pending">⏳ ปัญหารอการแก้ไข</option><option value="resolved">✅ ปัญหาได้รับการแก้ไขแล้ว</option></select></label><button type="submit" class="primary">บันทึกแนวทาง / สถานะ</button></form>';
        E('icResponse').onsubmit=async e=>{e.preventDefault();const b=e.target.querySelector('button');if(!E('icSolution').value.trim())return;if(E('icResolution').value==='resolved'&&!confirm('ย้ายเรื่องนี้เข้าคลังปัญหา?'))return;b.disabled=true;const next=E('icResolution').value;try{await rpc('respond',{p_report:id,p_status:next,p_solution:E('icSolution').value});if(still()){selected=next;page=0;msg('บันทึกแนวทางและสถานะแล้ว');await loadList();await openReport(id);}}catch(err){if(still()){error(err);b.disabled=false;}}};
      }
      if(role.manager&&r.status!=='draft'){const t=document.createElement('p');t.className='ic-muted';acts.append(t);try{const deliveries=await rpc('delivery',{p_report:id});if(still())t.textContent='LINE: '+(deliveries.length?deliveries.map(x=>deliveryText[x.state]+' '+x.total+' รายการ').join(' · '):'ไม่มีผู้รับที่ตั้งค่าไว้');}catch{if(still())t.textContent='ไม่สามารถอ่านสถานะ LINE ได้';}}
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
    const oldTab=tab;tab=function(id){const result=oldTab.apply(this,arguments);if(id===ID){void activate();}else if(active){active=false;++generation;++listSeq;++rosterSeq;loading=false;clearDetail();formDraft=null;E('icForm').reset();setDraftFields(false);E('icForm').hidden=true;E('icLineCode').textContent='';E('icCopy').hidden=true;E('icPendingBox').hidden=true;E('icPendingName').textContent='';E('icList').replaceChildren();E('icRoster').replaceChildren();E('icSubmit').disabled=false;E('icNew').disabled=false;}return result;};
    const oldProfile=renderMyProfile;renderMyProfile=function(){const result=oldProfile.apply(this,arguments);if(mount()&&uid!==current?.id){reset();uid=current?.id;}if(E(ID)?.classList.contains('active'))void activate();return result;};
    const oldAuth=showAuthPanel;showAuthPanel=function(){reset();return oldAuth.apply(this,arguments);};
    // Mount after app's DOMContentLoaded listeners bind existing nav buttons.
    if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
  }catch(e){console.error('[Notify Incharge] Compatibility:',e);}
})();
