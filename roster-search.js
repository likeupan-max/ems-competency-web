/* EMS Roster — searchable staff directory (additive UI).
   Uses the existing native select and its change event. No database or LINE calls. */
(() => {
  'use strict';
  if (window.__EMS_ROSTER_SEARCH_V1) return;
  window.__EMS_ROSTER_SEARCH_V1 = true;
  const $ = id => document.getElementById(id);
  const normalize = v => String(v ?? '').normalize('NFKC').toLocaleLowerCase('th-TH').replace(/\s+/g,'').trim();
  function matchStaff(options, query) {
    const q = normalize(query);
    if (!q) return [];
    return Array.from(options).filter(o => o.value.startsWith('person:') && !o.disabled &&
      normalize(o.textContent).includes(q)).map(o => ({value:o.value, label:o.textContent.trim()}));
  }
  function mount() {
    const select=$('opsStaffSelect'), form=$('opsRosterForm'), role=$('opsRoleSelect');
    if(!select || !form || !role || $('opsStaffSearchBox'))return;
    const field=select.closest('label.field') || select;
    const box=document.createElement('div');
    box.id='opsStaffSearchBox';
    box.className='ops-staff-search no-print';
    box.innerHTML=`
      <label class="field" for="opsStaffSearch">ค้นหารายชื่อเจ้าหน้าที่
        <input id="opsStaffSearch" type="search" placeholder="พิมพ์ชื่อหรือนามสกุล" autocomplete="off" spellcheck="false"
          role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="opsStaffResults" aria-describedby="opsStaffSearchHint">
      </label>
      <div id="opsStaffSearchPanel" hidden>
        <div id="opsStaffSearchHint" role="status" aria-live="polite"></div>
        <div id="opsStaffResults" role="listbox" aria-label="ผลการค้นหารายชื่อ"></div>
      </div>`;
    field.insertAdjacentElement('beforebegin',box);
    if(!$('opsStaffSearchCss')){
      const style=document.createElement('style');style.id='opsStaffSearchCss';
      style.textContent=`
        #operations #opsStaffSearchBox {min-width:0;position:relative;background:#f0f7fa;border:1px solid #cfdee6;border-radius:12px;padding:11px 13px}
        #operations #opsStaffSearchBox [hidden]{display:none!important}
        #operations #opsStaffSearchBox .field{margin:0}
        #operations #opsStaffSearch{font:inherit;font-size:16px;width:100%;box-sizing:border-box;min-height:43px;display:block;margin-top:7px}
        #operations #opsStaffSearchPanel{margin:7px 0 0}
        #operations #opsStaffSearchHint{font-size:12px;color:#60798a;padding:3px 2px 6px}
        #operations #opsStaffResults{display:grid;max-height:255px;overflow:auto;overscroll-behavior:contain;gap:3px}
        #operations #opsStaffResults .ops-search-option{font:inherit;font-size:14px;text-align:left;display:block;width:100%;border:1px solid #dbe7ed;border-radius:8px;background:white;color:#24536c;padding:10px 12px;min-height:42px;white-space:normal;overflow-wrap:anywhere;cursor:pointer}
        #operations #opsStaffResults .ops-search-option[aria-selected="true"],#operations #opsStaffResults .ops-search-option:hover{background:#dceff6;border-color:#75b8cd}
      `;
      document.head.append(style);
    }
    const input=$('opsStaffSearch'), list=$('opsStaffResults'), panel=$('opsStaffSearchPanel'), hint=$('opsStaffSearchHint');
    let results=[], active=-1, selectedAtSearch='', roleAtSearch=role.value;
    const hide=()=>{panel.hidden=true;input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');active=-1;};
    const clear=()=>{input.value='';list.replaceChildren();hint.textContent='';results=[];selectedAtSearch=select.value;roleAtSearch=role.value;hide();};
    function choose(index){
      const item=results[index];if(!item)return;
      // Revalidate against live role options, since the directory can change while searching.
      if(!Array.from(select.options).some(o=>o.value===item.value && !o.disabled)) {render();return;}
      select.value=item.value;
      select.dispatchEvent(new Event('change',{bubbles:true}));
      clear();select.focus({preventScroll:true});
    }
    function mark(index){
      active=index;
      Array.from(list.children).forEach((el,i)=>el.setAttribute('aria-selected', String(i===index)));
      const selected=list.children[index];
      if(selected){input.setAttribute('aria-activedescendant',selected.id);selected.scrollIntoView({block:'nearest'});}
      else input.removeAttribute('aria-activedescendant');
    }
    function render(){
      if(input.disabled || select.disabled || !normalize(input.value)){hide();return;}
      results=matchStaff(select.options,input.value);
      active=-1;list.replaceChildren();input.removeAttribute('aria-activedescendant');
      hint.textContent=results.length?'พบ '+results.length+' รายชื่อ · แตะชื่อเพื่อเลือก':'ไม่พบชื่อในตำแหน่งนี้ ลองเปลี่ยนคำค้น หรือเลือก “อื่น ๆ” ใน Dropdown';
      panel.hidden=false;input.setAttribute('aria-expanded',String(results.length>0));
      results.forEach((item,i)=>{
        const b=document.createElement('button');b.type='button';b.id='opsStaffMatch-'+i;b.className='ops-search-option';
        b.setAttribute('role','option');b.setAttribute('aria-selected','false');b.tabIndex=-1;
        b.textContent=item.label;b.addEventListener('click',()=>choose(i));list.append(b);
      });
    }
    input.addEventListener('input',()=>{
      if(!input.value){clear();return;}
      selectedAtSearch=select.value;roleAtSearch=role.value;render();
    });
    input.addEventListener('focus',()=>{if(input.value)render();});
    input.addEventListener('keydown',e=>{
      if(e.key==='Escape'){e.preventDefault();clear();return;}
      if(e.key==='ArrowDown' || e.key==='ArrowUp'){
        if(!normalize(input.value))return;
        e.preventDefault();if(panel.hidden)render();
        if(results.length)mark(e.key==='ArrowDown'?(active+1)%results.length:(active<0?results.length-1:(active-1+results.length)%results.length));return;
      }
      if(e.key==='Enter'){
        e.preventDefault();
        if(panel.hidden&&input.value)render();
        if(active>=0)choose(active);
        else if(results.length===1)choose(0);
        else if(results.length>1)mark(0);
      }
    });
    // On mobile a tap may blur with relatedTarget=null before the click.
    box.addEventListener('focusout',e=>{if(e.relatedTarget&&!box.contains(e.relatedTarget))hide();});
    form.addEventListener('pointerdown',e=>{if(!box.contains(e.target))hide();});
    role.addEventListener('change',clear);select.addEventListener('change',clear);
    form.addEventListener('reset',()=>queueMicrotask(clear));
    for(const id of ['opsUseMyName','opsRosterCancel','opsDirectorySave','opsDirectoryDelete','opsDirectoryAdd','opsDirectoryEdit','opsDirectoryCancel','opsToday','opsRefresh']){
      $(id)?.addEventListener('click',clear);
    }
    for(const id of ['opsDate','opsShift'])$(id)?.addEventListener('change',clear);
    // Protect against saving the previous selection when a search is still unconfirmed.
    form.addEventListener('submit',e=>{
      if(!normalize(input.value))return;
      if(select.value!==selectedAtSearch||role.value!==roleAtSearch){clear();return;}
      e.preventDefault();e.stopImmediatePropagation();input.focus();render();
      hint.textContent='กรุณาแตะรายชื่อที่ต้องการ หรือกดล้างคำค้นก่อนบันทึกเวร';
    },true);
    new MutationObserver(()=>{
      input.disabled=select.disabled;
      if(role.value!==roleAtSearch || select.value!==selectedAtSearch)clear();
      else if(input.value && document.activeElement===input)render();
    }).observe(select,{childList:true,subtree:true,attributes:true,attributeFilter:['disabled','selected','value']});
    const app=$('appPanel');
    if(app)new MutationObserver(()=>{if(app.hidden)clear()}).observe(app,{attributes:true,attributeFilter:['hidden']});
    clear();
  }
  function init(){
    mount();
    const app=$('appPanel');
    if(app)new MutationObserver(mount).observe(app,{childList:true,subtree:true});
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});
  else init();
})();
