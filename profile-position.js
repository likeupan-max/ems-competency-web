/* Load after app.js. Additive UI; the original profile save remains unchanged. */
(()=>{
 'use strict';
 const positions={RN:'Registered Nurse (RN)',PN:'Practical Nurse (PN)',Paramedic:'Paramedic',Physician:'Physician',Driver:'Driver (พนักงานขับรถ)'};
 const title=v=>positions[v]||v||'—';
 const el=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt)n.textContent=txt;return n;};
 const status={pending:'รอ Admin อนุมัติ',approved:'อนุมัติแล้ว',rejected:'ไม่อนุมัติ',cancelled:'ยกเลิกแล้ว'};
 const button=(name,cls,fn)=>{const b=el('button',cls,name);b.type='button';b.addEventListener('click',async()=>{b.disabled=true;try{await fn();}catch(e){toast(e.message||String(e),true);}finally{b.disabled=false;}});return b;};
 async function rpc(name,args={}){const r=await sb.rpc(name,args);if(r.error)throw r.error;}
 let memberSeq=0,adminSeq=0;
 async function member(){
   const seq=++memberSeq, id=mine?.id, form=document.getElementById('myProfileForm');
   if(!form||!id||mine.approval_status!=='approved')return;
   let panel=document.getElementById('emsPositionPanel');
   if(!panel){panel=el('div','card section no-print');panel.id='emsPositionPanel';form.after(panel);}
   panel.replaceChildren(el('h3',null,'เปลี่ยนตำแหน่งวิชาชีพ'),el('p','muted','ตำแหน่งปัจจุบัน: '+title(mine.position)),el('p','muted','กำลังโหลดคำขอ…'));
   const r=await sb.from('ems_position_change_requests').select('id,new_position,status,requested_at').eq('person_id',id).order('requested_at',{ascending:false}).limit(1);
   if(seq!==memberSeq||mine?.id!==id)return;
   panel.lastChild.remove();
   if(r.error){panel.append(el('p','error','โหลดคำขอไม่ได้: '+r.error.message));return;}
   const last=r.data?.[0];
   if(last)panel.append(el('p','muted','คำขอล่าสุด: '+title(last.new_position)+' · '+status[last.status]));
   const label=el('label','field','ตำแหน่งที่ต้องการเปลี่ยน');const select=el('select');
   for(const [v,n] of Object.entries(positions)){const o=el('option',null,n);o.value=v;select.append(o);}select.value=last?.status==='pending'?last.new_position:mine.position;
   label.append(select);panel.append(label,el('p','muted','เมื่อ Admin อนุมัติแล้ว สิทธิ์บันทึกหัตถการจะคำนวณตามตำแหน่งใหม่ ไม่ต้องสมัครบัญชีใหม่'));
   const row=el('div','row');row.append(button('ส่งคำขอเปลี่ยนตำแหน่ง','btn primary',async()=>{if(!select.value||select.value===mine.position)throw Error('กรุณาเลือกตำแหน่งใหม่');await rpc('ems_request_my_position',{p_position:select.value});toast('ส่งคำขอแล้ว');await member();if(isAdmin())await admin();}));
   if(last?.status==='pending')row.append(button('ยกเลิกคำขอ','btn',async()=>{await rpc('ems_cancel_my_position_request');toast('ยกเลิกคำขอแล้ว');await member();if(isAdmin())await admin();}));panel.append(row);
 }
 async function admin(){
   const seq=++adminSeq,id=mine?.id,section=document.getElementById('members');if(!section||!isAdmin())return;
   let panel=document.getElementById('emsPositionAdmin');if(!panel){panel=el('div','card section no-print');panel.id='emsPositionAdmin';section.append(panel);}
   panel.replaceChildren(el('h3',null,'คำขอเปลี่ยนตำแหน่งวิชาชีพ'),button('รีเฟรชคำขอ','btn small',admin),el('p','muted','กำลังโหลด…'));
   const r=await sb.from('ems_position_change_requests').select('id,person_id,old_position,new_position,requested_at').eq('status','pending').order('requested_at');
   if(seq!==adminSeq||mine?.id!==id||!isAdmin())return;panel.lastChild.remove();if(r.error){panel.append(el('p','error',r.error.message));return;}
   if(!r.data?.length){panel.append(el('p','muted','ไม่มีคำขอรออนุมัติ'));return;}
   for(const q of r.data){const box=el('div','section');box.append(el('strong',null,fullName(q.person_id)),el('p',null,title(q.old_position)+' → '+title(q.new_position)));const row=el('div','row');for(const approve of [true,false])row.append(button(approve?'อนุมัติ':'ไม่อนุมัติ',approve?'btn primary small':'btn danger small',async()=>{if(!confirm((approve?'อนุมัติ':'ไม่อนุมัติ')+'คำขอนี้?'))return;await rpc('ems_decide_position_request',{p_id:q.id,p_approve:approve});toast('บันทึกผลแล้ว');await load();}));box.append(row);panel.append(box);}
 }
 const origMember=renderMyProfile;renderMyProfile=function(...a){origMember.apply(this,a);void member().catch(e=>console.error('[Position profile]',e));};
 const origAdmin=renderAdmin;renderAdmin=function(...a){origAdmin.apply(this,a);void admin().catch(e=>console.error('[Position admin]',e));};
})();
