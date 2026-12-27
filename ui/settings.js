'use strict'
const scaleSelect=el('font-size')
scaleSelect.value=String(ThemeManager.getSettings().fontScale)
scaleSelect.onchange=()=>ThemeManager.setFontScale(Number(scaleSelect.value))

window.addEventListener('beforeinstallprompt',event=>{
  event.preventDefault()
  const install=el('install')
  install.classList.remove('hidden')
  install.onclick=async()=>{
    install.classList.add('hidden')
    await event.prompt()
  }
})
el('password-form').onsubmit=async event=>{
  event.preventDefault()
  const form=event.target
  try{
    await api('password',{current:form.elements[0].value,password:form.elements[1].value})
    form.reset()
    location.reload()
  }catch(e){
    put('password-status',e.message==='403'?'รหัสผ่านเดิมไม่ถูกต้อง':'กรุณาใช้รหัสผ่านใหม่อย่างน้อย 12 ตัว หรือลองอีกครั้งภายหลัง')
  }
}
el('viewer-form').onsubmit=async event=>{
  event.preventDefault()
  const form=event.target
  try{
    await api('viewers',{username:form.elements[0].value,password:form.elements[1].value})
    form.reset()
    put('viewer-status','เพิ่มบัญชีแล้ว')
    await loadViewers()
  }catch(e){
    put('viewer-status',e.message==='409'?'ชื่อบัญชีซ้ำ':'เพิ่มบัญชีไม่สำเร็จ')
  }
}
async function loadViewers(){
  try{
    const list=await api('viewers')
    const root=el('viewers')
    root.replaceChildren()
    for(const v of list){
      const row=document.createElement('article')
      row.textContent=v.username+' · '+(v.enabled?'ใช้งานอยู่':'ปิดอยู่')+' '
      const button=document.createElement('button')
      button.className='secondary-button'
      button.textContent=v.enabled?'ปิดบัญชี':'เปิดบัญชี'
      button.onclick=async()=>{
        if(!confirm(button.textContent+' '+v.username+'?')) return
        try{
          await api('viewers',{username:v.username,enabled:!v.enabled})
          await loadViewers()
        }catch{put('viewer-status','เปลี่ยนสถานะไม่สำเร็จ')}
      }
      row.append(button)
      root.append(row)
    }
  }catch{put('viewer-status','โหลดรายชื่อไม่ได้')}
}
