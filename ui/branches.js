'use strict'
const storeDialog=document.getElementById('new-store')
const storeName=document.getElementById('store-name')
function openStore(){
  storeName.value=''
  if(el('store-code'))el('store-code').value=''
  put('store-error','')
  put('store-help',data.imported?'ใช้ชื่อนี้ในช่องสาขาของไฟล์ยอดขายได้เลย':'เมื่อเพิ่มสาขาจริง ระบบจะซ่อนข้อมูลตัวอย่าง')
  storeDialog.showModal()
}
for(const button of document.querySelectorAll('.add-store')) button.onclick=openStore
document.getElementById('cancel-store').onclick=()=>storeDialog.close()
document.getElementById('store-form').onsubmit=async event=>{
  event.preventDefault()
  const name=storeName.value.trim()
  if(!name) return put('store-error','กรุณาใส่ชื่อสาขา')
  const submit=event.target.querySelector('[type=submit]')
  submit.disabled=true
  try{
    const saved=await api('branches',{name,code:el('store-code')?.value})
    branch.value=period.value='all'
    await refresh()
    storeDialog.close()
    el('edit-branch').value=String(saved.id)
    el('edit-branch').onchange()
    put('store-notice','เพิ่มสาขา '+saved.name+' แล้ว')
  }catch(error){
    put('store-error',error.message==='409'?'ชื่อหรือรหัสนี้ถูกใช้แล้ว':error.message==='401'?'กรุณาเข้าสู่ระบบใหม่':'เพิ่มสาขาไม่ได้ กรุณาลองอีกครั้ง')
  }finally{submit.disabled=false}
}
function renderStores(){
  const admin=data.role==='admin'
  const empty=!data.summary.active
  const count=data.branches.filter(b=>b.status!=='deleted').length
  const filtered=!!tierFilter.value||branch.value!=='all'||period.value!=='all'
  const label=count?fmt(count)+' สาขา':'ยังไม่มีสาขา'
  put('welcome-message',(data.imported?'':'ข้อมูลตัวอย่าง · ')+label)
  put('store-count',data.imported?label:'ข้อมูลตัวอย่าง · '+label)
  put('store-notice','')
  document.querySelectorAll('.add-store').forEach(b=>b.classList.toggle('hidden',!admin))
  el('sales-empty').classList.toggle('hidden',!empty)
  el('page-dashboard').classList.toggle('no-sales',empty)
  el('page-dashboard').classList.toggle('no-stores',!count)
  put('empty-title',!count?'เพิ่มสาขาแรก':filtered?'ไม่พบยอดขายตามที่เลือก':'ยังไม่มีรายการขาย')
  let hint='นำเข้าไฟล์ Excel หรือ CSV เพื่อดูยอดขายแยกตามสาขา'
  if(filtered) hint='ลองเลือกสาขาอื่นหรือเปลี่ยนช่วงเวลา'
  if(!count) hint='ถ้ามีรายชื่อสาขาใน Excel หรือ CSV แล้ว ให้กด “นำเข้าไฟล์” ได้เลย'
  if(!count&&data.trashBranches?.length)hint='เพิ่มสาขาใหม่ หรือเปิดจัดการสาขาแล้วเลือกถังขยะเพื่อกู้คืน'
  if(!admin&&!filtered) hint='เมื่อผู้ดูแลนำเข้าข้อมูล ยอดขายจะแสดงที่นี่'
  put('empty-copy',hint)
  if(!admin&&!count) put('empty-title','ยังไม่มีสาขา')
  el('clear-filters').classList.toggle('hidden',!filtered)
  el('first-store').classList.toggle('hidden',!admin||filtered)
  el('sample-file').classList.toggle('hidden',!admin||filtered)
  el('clear-filters').onclick=()=>{tierFilter.value='';branch.value=period.value='all';refresh()}
  const list=el('store-list')
  list.replaceChildren()
  if(typeof BranchPanel!=='undefined')BranchPanel.render(list,admin)
  else if(!count) list.textContent=admin?'เพิ่มชื่อสาขาได้ทันที หรือเลือกนำเข้าไฟล์ยอดขาย':'ยังไม่มีข้อมูลสาขา'
  else for(const b of data.branches){
    const row=document.createElement('div')
    const title=document.createElement('span')
    title.textContent=b.name
    row.append(title)
    if(admin){
      const edit=document.createElement('button')
      edit.textContent='แก้ชื่อ'
      edit.setAttribute('aria-label','แก้ชื่อ '+b.name)
      edit.onclick=()=>{
        el('edit-branch').value=String(b.id)
        el('edit-branch').onchange()
        el('branch-name').focus()
        el('branch-name').select()
      }
      row.append(edit)
    }
    list.append(row)
  }
  for(const id of ['store-sales-heading','branches-content']) el(id).classList.toggle('hidden',empty)
}
function renderBranchEditor(){
  renderStores()
  const editor=el('branch-editor')
  const select=el('edit-branch')
  const input=el('branch-name')
  const button=editor.querySelector('button')
  const editable=data.branches.filter(b=>b.status!=='deleted')
  const canEdit=data.role==='admin'&&editable.length>0
  editor.classList.toggle('hidden',!canEdit)
  if(!canEdit) return
  put('branch-hint',data.imported
    ?'ชื่อใหม่จะแสดงในรายงานย้อนหลังด้วย ไฟล์ที่นำเข้าครั้งต่อไปใช้ชื่อเดิมหรือชื่อใหม่ได้'
    :'กำลังแก้ไขชื่อสาขาในข้อมูลจำลองเท่านั้น')
  select.replaceChildren()
  for(const b of editable) select.add(new Option(b.name,b.id))
  if(editable.some(b=>String(b.id)===branch.value)) select.value=branch.value
  select.onchange=()=>{
    if(el('branch-code'))el('branch-code').value=editable.find(b=>String(b.id)===select.value)?.code||''
    input.value=select.selectedOptions[0].textContent
    put('branch-status','')
  }
  select.onchange()
  editor.onsubmit=async event=>{
    event.preventDefault()
    const id=Number(select.value)
    const previous=select.selectedOptions[0].textContent
    const name=input.value.trim()
    const code=el('branch-code')?.value.trim().toUpperCase()
    if(!name||name===previous&&code===editable.find(b=>b.id===id)?.code) return put('branch-status','กรุณาระบุชื่อใหม่')
    if(code!==undefined&&!confirm('บันทึกชื่อและรหัสสาขา '+name+' ?'))return
    button.disabled=select.disabled=input.disabled=true
    try{
      await api('branches/rename',{id,previous,name,code,imported:!!data.imported})
      await refresh()
      select.value=String(id)
      input.value=name
      put('branch-status','บันทึกสาขา '+name+' แล้ว')
    }catch(error){
      const messages={'409':'ชื่อหรือรหัสนี้ถูกใช้กับสาขาอื่นแล้ว','412':'ข้อมูลสาขาเปลี่ยนแล้ว กรุณาโหลดหน้าใหม่','401':'กรุณาเข้าสู่ระบบใหม่','403':'เฉพาะผู้ดูแลระบบเท่านั้น'}
      put('branch-status',messages[error.message]||'บันทึกไม่ได้ กรุณาตรวจสอบชื่อแล้วลองใหม่')
    }finally{button.disabled=select.disabled=input.disabled=false}
  }
}
