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
for(const box of document.querySelectorAll('.show-secret input')){
  const sync=()=>box.form.querySelectorAll('input[autocomplete$="-password"]').forEach(field=>field.type=box.checked?'text':'password')
  box.onchange=sync
  box.form.addEventListener('reset',()=>setTimeout(sync,0))
}
el('password-form').onsubmit=async event=>{
  event.preventDefault()
  const form=event.target
  try{
    if(form.elements[0].value===form.elements[1].value)return put('password-status','รหัสใหม่ต้องต่างจากรหัสเดิม')
    await api('password',{current:form.elements[0].value,password:form.elements[1].value})
    form.reset()
    sessionStorage.setItem('spl-password-changed','yes')
    location.reload()
  }catch(e){
    put('password-status',e.message==='403'?'รหัสผ่านเดิมไม่ถูกต้อง':'กรุณาใช้รหัสผ่านใหม่อย่างน้อย 6 ตัว หรือลองอีกครั้งภายหลัง')
  }
}
if(sessionStorage.getItem('spl-password-changed')){
  sessionStorage.removeItem('spl-password-changed')
  put('login-error','เปลี่ยนรหัสแล้ว กรุณาเข้าสู่ระบบด้วยรหัสใหม่')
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

const language=el('language')
const vocabulary={
  'ภาพรวมระบบ':'Dashboard','ข้อมูลลูกค้า':'Customer records','AI และการวิเคราะห์':'AI insights',
  'พฤติกรรมลูกค้า':'Customer behavior','การแบ่งกลุ่มลูกค้า':'Customer segments',
  'วิเคราะห์พฤติกรรมลูกค้า':'Customer behavior','วิเคราะห์โปรโมชั่น':'Promotion analysis',
  'จัดการสาขา':'Manage branches','นำเข้าข้อมูลซื้อ':'Import purchases','รายงาน':'Reports',
  'ตั้งค่าระบบ':'Settings','ยอดขาย':'Sales','สาขา':'Branches','รายงานยอดซื้อรายสาขา':'Sales reports',
  'ภาพรวม':'Home','ลูกค้า':'Customers','โปรโมชั่น':'Offers','นำเข้า':'Import','ตั้งค่า':'Settings',
  'สมาชิกทั้งหมด':'Members','ยอดซื้อรวม':'Total sales','สมาชิกที่มีการซื้อ':'Buying members',
  'ซื้ออย่างน้อย 2 วัน':'Bought on 2+ days','ธีม':'Theme','การแจ้งเตือน':'Notifications',
  'ทุกระดับสมาชิก':'All membership levels','เลือกรายงาน':'Report options','ทุกสาขา':'All branches','ทุกช่วงเวลา':'All dates',
  '7 วันล่าสุด':'Last 7 days','30 วันล่าสุด':'Last 30 days','90 วันล่าสุด':'Last 90 days'
}
const menuText=Array.from(document.querySelectorAll('.nav-item span,.mobile-nav-item span,.kpi-header span,.app-page h1,.app-page h2,#page-settings summary,#branch-filter option:first-child,#period-filter option,#tier-filter option:first-child')).map(n=>[n,n.textContent.trim()]).filter(([,t])=>Object.hasOwn(vocabulary,t))
language.onchange=()=>{
  const en=language.value==='en'
  localStorage.setItem('spl-nav-language',language.value)
  for(const [node,th] of menuText){
    node.textContent=en?vocabulary[th]:th
    node.lang=language.value
  }
  if(data)customers()
  const active=document.querySelector('.nav-item.active span')
  if(active)put('breadcrumb-current',active.textContent)
}
language.value=localStorage.getItem('spl-nav-language')==='en'?'en':'th'
language.onchange()
