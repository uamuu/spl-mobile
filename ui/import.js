const picker=el('purchase-file')
const saveImport=el('save-import')
let pendingImport
const sendImport=confirm=>Workspace.upload(pendingImport.file,confirm,pendingImport.replacements)
const dropArea=picker.closest('.panel')
dropArea.ondragover=e=>e.preventDefault()
dropArea.ondrop=e=>{
  e.preventDefault()
  if(picker.disabled||e.dataTransfer.files.length!==1)return
  picker.value=""
  previewSalesFile(e.dataTransfer.files[0])
}
picker.addEventListener("click",()=>{picker.value=""})
picker.addEventListener("cancel",()=>picker.onchange())
const directFile=el('direct-file'), pasteSales=el('paste-sales'), checkPaste=el('check-paste')
directFile.hidden=typeof window.showOpenFilePicker!=='function'
directFile.onclick=async()=>{
  try{
    const [handle]=await window.showOpenFilePicker()
    const file=await handle.getFile()
    picker.value=''
    await previewSalesFile(file)
  }catch(e){
    if(e.name!=='AbortError')put('import-status','เปิดไฟล์โดยตรงไม่ได้ ลองลากไฟล์มาวางหรือคัดลอกตารางจาก Excel')
  }
}
pasteSales.oninput=()=>{
  saveImport.classList.add('hidden')
  el('branch-options')?.remove()
  el('preview-content').replaceChildren()
  put('import-status','')
}
checkPaste.onclick=()=>{
  const raw=pasteSales.value
  if(!raw.trim())return put('import-status','กรุณาวางข้อมูลพร้อมหัวคอลัมน์')
  if(raw.length>10485760)return put('import-status','ข้อมูลใหญ่กว่า 10 MB')
  let csv=raw
  if(raw.includes('\t')){
    let quoted=false, field=''
    csv=''
    for(let i=0;i<=raw.length;i++){
      const c=raw[i]
      if(c==='"'&&(quoted||!field)){
        if(quoted&&raw[i+1]==='"'){field+='"';i++}
        else quoted=!quoted
      }else if(i===raw.length||(!quoted&&(c==='\t'||c==='\n'))){
        csv+='"'+field.replaceAll('"','""')+'"'+(c==='\t'?',':c||'')
        field=''
      }else field+=c
    }
    if(quoted)return put('import-status','ตรวจเครื่องหมายคำพูดในตารางอีกครั้ง')
  }
  picker.value=''
  previewSalesFile(new File([csv],'Excel-'+Date.now()+'.csv',{type:'text/csv'}))
}
picker.onchange=()=>previewSalesFile(picker.files[0])
async function previewSalesFile(file,replacements=new Map()){
  el('branch-options')?.remove()
  pendingImport=null
  el('validation-errors')?.remove()
  saveImport.classList.add('hidden')
  el('preview-content').replaceChildren()

  put('picked-name',file?file.name:'ลากไฟล์มาวางได้ · ไม่เกิน 10 MB')
  if(!file) return put('import-status','')
  if(file.size>10*1024*1024) return put('import-status','ไฟล์ใหญ่กว่า 10 MB')
  const progress=document.createElement('progress')
  progress.setAttribute('aria-label','ตรวจไฟล์')
  dropArea.querySelector(".pick-sales").after(progress)
  picker.disabled=directFile.disabled=pasteSales.disabled=checkPaste.disabled=true
  put('import-status','กำลังตรวจข้อมูล…')
  try{
    pendingImport={file,replacements}
    const result=await sendImport()
    pasteSales.value=""
    pendingImport.confirm=result.batch
    table('preview',result.headers,result.sample)
    put('import-status','พบ '+fmt(result.count)+' รายการ รวม '+fmt(result.total)+' บาท · ตัวอย่าง '+result.sample.length+' รายการแรก')
    if(result.added?.length)el('import-status').append(' · เมื่อยืนยันจะเพิ่มสาขา '+result.added.join(', '))
    if(result.overlap){
      const warning=document.createElement('strong')
      warning.className='overlap-warning'
      warning.textContent='ตรวจสอบก่อนบันทึก · '+fmt(result.overlap)+' แถวตรงกับข้อมูลที่ใช้อยู่ ทั้งไอดี เวลา สินค้า ราคา และสาขา หากเป็นไฟล์คนละชุด ยอดอาจถูกนับซ้ำ'
      el('import-status').append(warning)
    }
    if(result.duplicates)el('import-status').append(' · มีแถวซ้ำ '+result.duplicates+' แถว ยอดรวมรวมทุกแถวแล้ว')
    if(result.invalid)el('import-status').append(' · หากข้อมูลตรงทั้งชุด จะเปิดใช้ไฟล์เดิมแทนการเพิ่มซ้ำ')
    saveImport.classList.remove('hidden')
    if(result.invalid?.length){
      el('import-status').append(' · เมื่อยืนยันจะเปิดสาขาเดิมพร้อมยอดจากไฟล์ที่ใช้งานอยู่ ได้แก่ '+result.invalid.join(', '))
      const form=document.createElement('form')
      form.id='resolve-branches'
      const note=document.createElement('p')
      note.textContent='สาขาต่อไปนี้ปิดหรืออยู่ในถังขยะ ระบุชื่อสาขาที่เปิดอยู่หรือชื่อใหม่สำหรับไฟล์นี้เท่านั้น'
      form.append(note)
      const fields=result.invalid.map(name=>{
        const label=document.createElement('label')
        label.textContent=name+' → '
        const input=document.createElement('input')
        input.required=true
        input.maxLength=200
        input.placeholder='ชื่อสาขาที่จะใช้'
        label.append(input)
        form.append(label)
        return input
      })
      const retry=document.createElement('button')
      retry.className='primary-button'
      retry.textContent='ตรวจตัวอย่างอีกครั้ง'
      form.append(retry)
      form.onsubmit=event=>{
        event.preventDefault()
        const next=new Map(replacements)
        result.invalid.forEach((name,i)=>{
          const value=fields[i].value.trim()
          for(const [key,old] of replacements)if(old===name)next.set(key,value)
          next.set(name,value)
        })
        previewSalesFile(file,next)
      }
      const details=document.createElement('details')
      const summary=document.createElement('summary')
      summary.textContent='เปลี่ยนชื่อสาขาแทนการเปิดสาขาเดิม'
      details.append(summary,form)
      details.id='branch-options'
      el('preview-content').after(details)
      details.ontoggle=()=>details.isConnected&&saveImport.classList.toggle('hidden',details.open)
    }
  }catch(e){
    picker.value=''
    if(e.preview)table('preview',e.preview.headers,e.preview.sample)
    put('import-status',e.message)
    if(e.issues){
      const button=document.createElement('button')
      button.id='validation-errors'
      button.className='secondary-button'
      button.textContent='ดาวน์โหลดข้อผิดพลาด CSV'
      button.onclick=()=>{
        const a=document.createElement('a')
        const lines=['แถว,สาเหตุ',...e.issues.map(row=>row.join(','))]
        a.href=URL.createObjectURL(new Blob(['\ufeff'+lines.join('\r\n')],{type:'text/csv'}))
        a.download='SPL-errors.csv'
        a.click()
        setTimeout(()=>URL.revokeObjectURL(a.href),1000)
      }
      el('import-status').after(button)
    }
  }
  finally{el("import-status").scrollIntoView({block:"center"});progress.remove();picker.disabled=directFile.disabled=pasteSales.disabled=checkPaste.disabled=false}
}
saveImport.onclick=async()=>{
  picker.disabled=directFile.disabled=pasteSales.disabled=checkPaste.disabled=saveImport.disabled=true
  try{
    const result=await sendImport(pendingImport.confirm)
    put('import-status','นำเข้าแล้ว '+fmt(result.saved)+' รายการ ดูยอดรวมที่ภาพรวมระบบ')
    put('picked-name','ลากไฟล์มาวางได้ · ไม่เกิน 10 MB')
    fileSearch.value=''
    pendingImport=null
    picker.value=''
    el('preview-content').replaceChildren()
    saveImport.classList.add('hidden')
    branch.length=1
    tierFilter.value=''
    period.value=branch.value='all'
    search.value=''
    el('branch-options')?.remove()
    await refresh()
    document.querySelector('.nav-item[data-page="dashboard"]').click()
    el('upload-receipt')?.remove()
    const receipt=document.createElement('p')
    receipt.id='upload-receipt'
    receipt.setAttribute('role','status')
    receipt.textContent=result.reused?'เปิดใช้ข้อมูลชุดเดิมแล้ว ไม่เพิ่มยอดซ้ำ':'อัปโหลดสำเร็จ '+fmt(result.saved)+' รายการ'
    if(typeof Workspace!=='undefined'&&Workspace.shared){
      const line=document.createElement('button')
      line.className='secondary-button'
      line.textContent='ดูรายงาน LINE ล่าสุด'
      line.onclick=()=>Workspace.openLine(line)
      receipt.append(' ',line)
    }
    el('page-dashboard').prepend(receipt)
    setTimeout(()=>receipt.remove(),10000)
  }catch(e){put('import-status',e.message)}
  finally{picker.disabled=directFile.disabled=pasteSales.disabled=checkPaste.disabled=saveImport.disabled=false}
}
const fileSearch=el('file-search')
function filterHistory(){
  const query=fileSearch.value.trim().toLowerCase()
  let found=0,trashed=0
  for(const item of document.querySelectorAll('#batches article,#trash-files article')){
    const match=item.textContent.toLowerCase().includes(query)
    item.hidden=!match
    if(match){
      found++
      if(item.parentElement.id==='trash-files')trashed++
    }
  }
  put('file-count',query?(found?'พบ '+found+' ไฟล์ รวมในถังขยะ '+trashed+' ไฟล์':'ไม่พบไฟล์ที่ค้นหา'):'')
  if(query&&trashed)el('import-trash').open=true
}
fileSearch.oninput=filterHistory
async function loadHistory(){
  const root=el('batches'),trash=el('trash-files')
  try{
    const list=await api('imports')
    root.replaceChildren()
    trash.replaceChildren()
    const count=list.filter(f=>f.deleted).length
    put('trash-title','ถังขยะ ('+count+')')
    if(!count)trash.textContent='ไม่มีไฟล์ในถังขยะ'
    if(count===list.length)root.textContent='ยังไม่มีไฟล์ในประวัติ'
    for(const file of list){
      const row=document.createElement('article')
      const title=document.createElement('strong')
      title.textContent=file.filename+' · '+(file.deleted?'ลบเมื่อ '+new Date(file.deleted).toLocaleString('th-TH'):file.enabled?'ใช้งาน':'พักไว้')
      const info=document.createElement('p')
      info.textContent=[file.created?new Date(file.created).toLocaleString('th-TH'):'ไม่ทราบวันนำเข้า',file.actor,file.first+' ถึง '+file.last,fmt(file.n)+' รายการ','฿'+fmt(file.amount)].filter(Boolean).join(' · ')
      const actions=document.createElement('div')
      actions.className='file-actions'
      if(file.enabled&&!file.deleted&&typeof Workspace!=='undefined'&&Workspace.shared){
        const line=document.createElement('button')
        line.className='secondary-button'
        line.textContent='ดูรายงาน LINE'
        line.onclick=()=>Workspace.openLine(line,file.batch)
        actions.append(line)
      }
      function addAction(action,label,impact){
        const button=document.createElement('button')
        button.className='secondary-button'
        button.dataset.action=action
        button.textContent=label
        actions.append(button)
        button.onclick=async()=>{
          const summary=file.filename+' · '+fmt(file.n)+' รายการ · ฿'+fmt(file.amount)
          if(!confirm(label+'?\n'+summary+'\n'+impact))return
          for(const b of actions.children)b.disabled=true
          try{
            await api('imports',{action,batch:file.batch,enabled:!file.enabled,previous:!!file.enabled,deleted:file.deleted})
            branch.value=period.value='all'
            tierFilter.value=''
            await refresh()
            await loadHistory()
            put('file-notice',label+'แล้ว · '+file.filename)
          }catch(e){
            put('file-notice',e.message==='412'?'สถานะไฟล์เปลี่ยนแล้ว โปรดตรวจสอบอีกครั้ง':'บันทึกไม่สำเร็จ โปรดตรวจสอบการเชื่อมต่อ')
            await loadHistory()
          }
        }
      }
      if(file.deleted){
        addAction('restore','กู้คืนไฟล์',file.wasEnabled?'ยอดจากไฟล์นี้จะกลับเข้าสู่รายงาน':'ไฟล์จะกลับไปอยู่ในสถานะพัก')
        addAction('purge','ลบถาวร','รายการซื้อในไฟล์นี้จะถูกลบออกจากระบบและกู้จากถังขยะไม่ได้ ไฟล์ต้นฉบับในเครื่องจะยังอยู่')
      }else{
        addAction('toggle',file.enabled?'พักไฟล์':'คืนข้อมูล',file.enabled?'หยุดนับยอดชั่วคราว':'นำยอดกลับเข้าสู่รายงาน')
        addAction('trash','ลบไฟล์',file.enabled?'ย้ายไปถังขยะและนำยอดนี้ออกจากรายงาน กู้คืนได้':'ย้ายไฟล์ที่พักไว้ไปถังขยะ ยอดรวมไม่เปลี่ยน')
      }
      row.append(title,info,actions)
      const container=file.deleted?trash:root
      container.append(row)
    }
    filterHistory()
  }catch{trash.replaceChildren();root.textContent='ไม่สามารถโหลดประวัติการนำเข้าได้'}
}
