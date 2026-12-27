const picker=el('purchase-file')
const saveImport=el('save-import')
let pendingImport
const sendImport=confirm=>Workspace.upload(pendingImport.file,confirm)
picker.onchange=async()=>{
  saveImport.classList.add('hidden')
  el('preview-content').replaceChildren()
  const file=picker.files[0]
  if(!file) return put('import-status','')
  if(file.size>10*1024*1024) return put('import-status','ไฟล์ใหญ่กว่า 10 MB')
  picker.disabled=true
  put('import-status','กำลังตรวจข้อมูล…')
  try{
    pendingImport={file}
    const result=await sendImport()
    pendingImport.confirm=result.batch
    table('preview',result.headers,result.sample)
    put('import-status','พบ '+fmt(result.count)+' รายการ รวม '+fmt(result.total)+' บาท · ตัวอย่าง '+result.sample.length+' รายการแรก')
    saveImport.classList.remove('hidden')
  }catch(e){put('import-status',e.message)}
  finally{picker.disabled=false}
}
saveImport.onclick=async()=>{
  picker.disabled=saveImport.disabled=true
  try{
    const result=await sendImport(pendingImport.confirm)
    put('import-status','นำเข้าแล้ว '+fmt(result.saved)+' รายการ ดูยอดรวมที่ภาพรวมระบบ')
    pendingImport=null
    picker.value=''
    el('preview-content').replaceChildren()
    saveImport.classList.add('hidden')
    branch.length=1
    period.value=branch.value='all'
    search.value=''
    await refresh()
    await loadHistory()
  }catch(e){put('import-status',e.message)}
  finally{picker.disabled=saveImport.disabled=false}
}
async function loadHistory(){
  const root=el('batches')
  try{
    const list=await api('imports')
    root.replaceChildren()
    if(!list.length) root.textContent='ยังไม่เคยนำเข้าไฟล์'
    for(const file of list){
      const row=document.createElement('article')
      const title=document.createElement('strong')
      title.textContent=file.filename+' · '+(file.enabled?'ใช้งาน':'พักไว้')
      const info=document.createElement('p')
      info.textContent=[file.created?new Date(file.created).toLocaleString('th-TH'):'ไม่ทราบวันนำเข้า',file.actor,file.first+' ถึง '+file.last,fmt(file.n)+' รายการ','฿'+fmt(file.amount)].filter(Boolean).join(' · ')
      const button=document.createElement('button')
      button.className='secondary-button'
      button.textContent=file.enabled?'พักไฟล์':'คืนข้อมูล'
      button.onclick=async()=>{
        if(!confirm(button.textContent+' '+file.filename+' จำนวน '+file.n+' รายการ?')) return
        button.disabled=true
        try{
          await api('imports',{batch:file.batch,enabled:!file.enabled})
          branch.length=1
          branch.value='all'
          await refresh()
          await loadHistory()
        }catch{button.disabled=false;alert('เปลี่ยนสถานะไม่สำเร็จ กรุณาเข้าสู่ระบบอีกครั้ง')}
      }
      row.append(title,info,button)
      root.append(row)
    }
  }catch{root.textContent='ไม่สามารถโหลดประวัติการนำเข้าได้'}
}
