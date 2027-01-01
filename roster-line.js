/* EMS Roster LINE UI v2. Mounts an explicit Admin section near the top of the Operations tab.
   Does not modify existing roster data or Notify Incharge. */
(function () {
  'use strict';
  if(window.__EMS_ROSTER_LINE_UI_V2)return;
  window.__EMS_ROSTER_LINE_UI_V2=true;
  let generation=0, mountedUid=null;
  const $=id=>document.getElementById(id);
  function remove(){ generation++;mountedUid=null;$('emsRosterLineSettings')?.remove(); }
  async function mount(sb, user, profile){
    const target=$('operations');
    if(!sb || !user?.id || profile?.approval_status!=='approved' || profile?.access_role!=='admin' || $('appPanel')?.hidden){
      if($('emsRosterLineSettings'))remove();
      return;
    }
    if(!target)return;
    if(mountedUid===user.id && $('emsRosterLineSettings')?.isConnected)return;
    remove();
    const gen=generation;mountedUid=user.id;
    const panel=document.createElement('details');
    panel.id='emsRosterLineSettings';
    panel.className='card section no-print';
    panel.style.cssText='border:1px solid #b9d7ca;border-radius:12px;margin:12px 0 18px;padding:14px 16px;background:#f5fbf8;';
    panel.innerHTML='<summary style="cursor:pointer;color:#176348;font-weight:700;line-height:1.6">💬 เชื่อมกลุ่ม LINE EMS (Admin) <span id="emsRLSummary" style="font-weight:400;color:#476b5a">· ตรวจสอบสถานะ…</span></summary>'+
      '<div class="section"><h3>แสดงรายชื่อเวรตามคำสั่ง</h3>'+
      '<p class="muted">ไม่ส่งอัตโนมัติ · ไม่กระทบ Notify Incharge เดิม</p>'+
      '<p>คำสั่ง: <code>/เวร</code> · <code>/เวรเช้า</code> · <code>/เวรบ่าย</code> · <code>/เวรดึก</code> · <code>/fasttrack</code></p>'+
      '<p class="muted">รายชื่อและเบอร์โทรของเวรจะแสดงแก่ทุกคนในกลุ่ม LINE ที่เชื่อมไว้ กรุณาใช้เฉพาะกลุ่มเจ้าหน้าที่ที่ได้รับอนุญาต และตรวจสอบสมาชิกกลุ่มเมื่อมีการเปลี่ยนแปลง</p>'+
      '<p id="emsRLStatus" role="status">กำลังตรวจสอบสถานะ…</p>'+
      '<div class="row"><button class="btn primary" type="button" id="emsRLNew">สร้างรหัสเชื่อมกลุ่ม</button>'+
      '<button class="btn" type="button" id="emsRLRefresh">ตรวจสอบสถานะ</button>'+
      '<button class="btn primary" type="button" id="emsRLConfirm" hidden>ยืนยันกลุ่มนี้</button>'+
      '<button class="btn danger" type="button" id="emsRLUnlink" hidden>ยกเลิกการเชื่อม</button></div>'+
      '<div id="emsRLCodePane" hidden class="section"><label class="field">คัดลอกคำสั่งไปส่งในกลุ่ม EMS ภายใน 10 นาที<input id="emsRLCode" readonly></label>'+
      '<button class="btn" type="button" id="emsRLCopy">คัดลอกคำสั่ง</button></div></div>';
    // Operations mounts its heading as the first child. Place immediately under it.
    const header=target.firstElementChild;
    if(header)header.insertAdjacentElement('afterend',panel);else target.prepend(panel);
    const style=document.createElement('style');
    style.textContent='#emsRosterLineSettings [hidden]{display:none!important}';
    panel.append(style);
    let busy=false, lastStatus=null;
    const still=()=>gen===generation && panel.isConnected;
    const status=(text)=>{if(still())$('emsRLStatus').textContent=text;};
    const buttons=()=>Array.from(panel.querySelectorAll('button'));
    const rpc=async(name)=>{const {data,error}=await sb.rpc(name);if(error)throw error;return data;};
    async function refresh(){
      const s=await rpc('ems_roster_line_status');
      if(!still())return;
      lastStatus=s;
      $('emsRLSummary').textContent=s.linked?'· เชื่อมแล้ว'+(s.pending?' / รอยืนยัน':''):s.pending?'· รอยืนยัน':'· ยังไม่เชื่อม';
      status((s.linked?'✓ เชื่อมแล้ว: '+s.group_name:'ยังไม่เชื่อมกลุ่ม EMS')+
        (s.pending?' | รอยืนยัน: '+s.pending_name:''));
      $('emsRLConfirm').hidden=!s.can_confirm;
      $('emsRLUnlink').hidden=!(s.linked || s.pending);
      if(s.pending || s.linked) { $('emsRLCodePane').hidden=true; $('emsRLCode').value=''; }
    }
    async function run(action){
      if(busy||!still())return;
      busy=true;buttons().forEach(b=>b.disabled=true);
      try{await action();}
      catch(e){
        if(still())$('emsRLSummary').textContent='· ตรวจสอบสถานะไม่สำเร็จ';
        status('ดำเนินการไม่สำเร็จ กรุณาตรวจสอบว่ารัน 05_roster_line.sql แล้ว และเข้าสู่ระบบด้วย Admin');
        console.warn('[EMS Roster LINE] RPC error:',e?.code||'unknown');
      }
      finally{busy=false;if(still())buttons().forEach(b=>b.disabled=false);}
    }
    $('emsRLNew').onclick=()=>run(async()=>{
      if(!window.confirm('เชื่อมเฉพาะกลุ่ม EMS ที่มีเจ้าหน้าที่ผู้ได้รับอนุญาตให้เห็นรายชื่อและเบอร์โทรเวรเท่านั้น ยืนยันสร้างรหัสหรือไม่?'))return;
      const c=await rpc('ems_roster_line_new_code');
      if(!still())return;
      $('emsRLCode').value='LINKEMS '+c;$('emsRLCodePane').hidden=false;
      $('emsRLConfirm').hidden=true;$('emsRLUnlink').hidden=false;
      status('ส่งคำสั่งในกลุ่ม EMS แล้วกดตรวจสอบสถานะ');
    });
    $('emsRLRefresh').onclick=()=>run(refresh);
    $('emsRLConfirm').onclick=()=>run(async()=>{
      if(!lastStatus?.can_confirm || !window.confirm('ยืนยันกลุ่ม '+lastStatus.pending_name+' ให้เห็นข้อมูลเวร?'))return;
      await rpc('ems_roster_line_confirm');await refresh();
    });
    $('emsRLUnlink').onclick=()=>run(async()=>{
      if(!window.confirm('ยกเลิกการเชื่อมกลุ่ม EMS? ไม่กระทบกลุ่ม Incharge'))return;
      await rpc('ems_roster_line_unlink');
      if(still()){$('emsRLCodePane').hidden=true;$('emsRLCode').value='';}
      await refresh();
    });
    $('emsRLCopy').onclick=async()=>{
      const input=$('emsRLCode');if(!input?.value)return;
      try{await navigator.clipboard.writeText(input.value);status('คัดลอกแล้ว ส่งคำสั่งในกลุ่ม EMS');}
      catch{input.select();status('เลือกและคัดลอกข้อความจากช่องรหัส');}
    };
    await run(refresh);
  }
  // Read the existing classic-script application's auth state. No separate login, no secret.
  function sync(){
    try{
      if(typeof sb==='undefined' || typeof current==='undefined' || typeof mine==='undefined')return;
      void mount(sb,current,mine).catch(e=>console.warn('[EMS Roster LINE] Mount:',e?.name||'error'));
    }catch(e){console.warn('[EMS Roster LINE] Compatibility:',e?.name||'error');}
  }
  function install(){
    const ops=window.EMS_OPERATIONS;
    if(ops && typeof ops.onLogin==='function' && !ops.__rosterLineV2){
      ops.__rosterLineV2=true;
      const oldLogin=ops.onLogin,oldLogout=ops.onLogout;
      ops.onLogin=async function(client,user,profile){
        const answer=oldLogin.apply(this,arguments);
        // mount() in the previous Operations version is synchronous before the first await.
        void mount(client,user,profile).catch(()=>{});
        try{return await answer;}finally{sync();}
      };
      ops.onLogout=function(){remove();return oldLogout?.apply(this,arguments);};
    }
    try{
      if(typeof tab==='function'){
        const oldTab=tab;
        tab=function(id){const result=oldTab.apply(this,arguments);if(id==='operations')sync();return result;};
      }
      if(typeof renderMyProfile==='function'){
        const oldProfile=renderMyProfile;
        renderMyProfile=function(){const result=oldProfile.apply(this,arguments);sync();return result;};
      }
      if(typeof showAuthPanel==='function'){
        const oldAuth=showAuthPanel;
        showAuthPanel=function(){remove();return oldAuth.apply(this,arguments);};
      }
    }catch(e){console.warn('[EMS Roster LINE] Hooks:',e?.name||'error');}
    // Also catch a dynamically mounted/replaced Operations section.
    const app=$('appPanel');
    if(app && typeof MutationObserver!=='undefined'){
      new MutationObserver(sync).observe(app,{childList:true,attributes:true,attributeFilter:['hidden']});
    }
    sync();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install,{once:true});
  else install();
})();
