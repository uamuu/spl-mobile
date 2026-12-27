'use strict'
const el=id=>document.getElementById(id)
const put=(id,value)=>el(id).textContent=value
const branch=el('branch-filter'), period=el('period-filter')
const app=el('app-screen')
const fmt=n=>typeof n==='number'?n.toLocaleString('th-TH'):n
const charts=[]
Chart.defaults.font.family='Mitr, sans-serif'
let data, version=0, page=0
lucide.createIcons()
const themes=el('themes')
for(const t of ThemeManager.getThemes()) themes.add(new Option(t.name,t.id))
themes.value=ThemeManager.getSettings().theme
themes.onchange=()=>ThemeManager.setTheme(themes.value)
el('login-theme-button').onclick=el('quick-theme-button').onclick=()=>{
  themes.selectedIndex=(themes.selectedIndex+1)%themes.length
  themes.onchange()
}
el('toggle-password').onclick=()=>{
  const input=el('password')
  input.type=input.type==='password'?'text':'password'
}
const api=Workspace.api
function screen(loggedIn){
  el('splash-screen')?.remove()
  el('login-screen').classList.toggle('hidden',loggedIn)
  app.classList.toggle('hidden',!loggedIn)
}
el('login-form').onsubmit=async event=>{
  event.preventDefault()
  put('login-error','')
  try{
    if(el('confirm-password').required&&el('password').value!==el('confirm-password').value)return put('login-error','รหัสผ่านสองช่องไม่ตรงกัน')
    el('login-submit').disabled=true
    await api('login',{username:el('username').value,password:el('password').value})
    el('password').value=el('confirm-password').value=''
    await refresh()
  }catch(error){
    if(error.message==='400')return put('login-error','ใช้รหัสผ่านอย่างน้อย 12 ตัว')
    if(error.message==='412')return location.reload()
    if(error.message==='403') return put('login-error','เปลี่ยนรหัสผ่านบนคอมพิวเตอร์ให้ยาวอย่างน้อย 12 ตัวก่อนเข้าใช้จากมือถือ')
    put('login-error',error.message==='401'?'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง':error.message==='429'?'ลองอีกครั้งในหนึ่งนาที':'เชื่อมต่อไม่ได้')
  }finally{el('login-submit').disabled=false}
}
el('logout-button').onclick=async()=>{
  try{await api('logout',{})}catch(error){
    if(error.message!=='401') return alert('ออกจากระบบไม่สำเร็จ')
  }
  location.reload()
}
function menu(open){
  app.classList.toggle('sidebar-open',open)
  el('sidebar-overlay').classList.toggle('hidden',!open)
}
el('sidebar-overlay').onclick=()=>menu(false)
el('sidebar-toggle').onclick=()=>{
  if(innerWidth<=1023) menu(!app.classList.contains('sidebar-open'))
  else app.classList.toggle('sidebar-collapsed')
}
for(const button of document.querySelectorAll('[data-page]')) button.onclick=()=>{
  const name=button.dataset.page
  if(name==='import'&&data.role!=='admin') return
  if(name==='settings'&&data.role==='admin'&&Workspace.shared) loadViewers()
  history.replaceState(null,'',location.pathname+location.search+(name==='dashboard'?'':'#'+name))
  if(name==='import') loadHistory()
  for(const tab of document.querySelectorAll('.mobile-nav-item')){
    tab.classList.toggle('active',tab.dataset.page===name)
    if(tab.dataset.page===name) tab.setAttribute('aria-current','page')
    else tab.removeAttribute('aria-current')
  }
  for(const section of document.querySelectorAll('.app-page')) section.classList.toggle('active',section.id==='page-'+name)
  for(const item of document.querySelectorAll('.nav-item')){
    item.classList.toggle('active',item.dataset.page===name)
    if(item.dataset.page===name) put('breadcrumb-current',item.textContent.trim())
  }
  menu(false)
  window.scrollTo(0,0)
}
function rows(body,items){
  body.replaceChildren()
  for(const values of items){
    const row=body.insertRow()
    for(const value of values) row.insertCell().textContent=fmt(value)
  }
  if(!items.length) body.insertRow().insertCell().textContent='ไม่มีข้อมูล'
}
function table(id,labels,items){
  const root=el(id+'-content')
  root.className='table-wrapper'
  const grid=document.createElement('table')
  grid.className='data-table'
  root.replaceChildren(grid)
  const header=grid.createTHead().insertRow()
  for(const label of labels){
    const th=document.createElement('th')
    th.textContent=label
    header.append(th)
  }
  rows(grid.createTBody(),items)
}
const search=document.createElement('input')
search.placeholder='ค้นหาไอดีหรือประเภทลูกค้า'
search.type='search'
const prev=document.createElement('button'),next=document.createElement('button')
prev.textContent='← ก่อนหน้า'
next.textContent='ถัดไป →'
const groupFilter=document.createElement('select')
groupFilter.add(new Option('ทุกกลุ่ม RFM',''))
groupFilter.onchange=()=>search.oninput()
el('customers-content').before(search,groupFilter,prev,next)
function customers(){
  const term=search.value.toLowerCase()
  const items=data.customers.filter(c=>(!groupFilter.value||c.group===groupFilter.value)&&(c.code+' '+c.tier).toLowerCase().includes(term))
  prev.disabled=!page
  next.disabled=(page+1)*50>=items.length
  table('customers',['ไอดีลูกค้า','ประเภทลูกค้า','กลุ่ม','วันนับจากการซื้อล่าสุดในชุดข้อมูล','จำนวนวันที่ซื้อ','ยอดซื้อ (บาท)','ซื้อครั้งล่าสุด'],items.slice(page*50,page*50+50).map(c=>[c.code,c.tier,c.group,c.lag,c.days,c.spend,c.last]))
}
search.oninput=()=>{page=0;customers()}
prev.onclick=()=>{page--;customers()}
next.onclick=()=>{page++;customers()}
function render(){
  const {summary,trend,tiers,ranking,offers,categories}=data
  put('profile-name',data.username)
  put('account-mode',Workspace.shared?'ฐานข้อมูลกลาง':'เฉพาะเครื่องนี้')
  put('profile-role',data.role==='admin'?'ผู้ดูแลระบบ':'ผู้ดูรายงาน')
  for(const node of document.querySelectorAll('[data-page="import"],#accounts')) node.classList.toggle('hidden',data.role!=='admin')
  if(!Workspace.shared) el('accounts').classList.add('hidden')
  put('total-members',fmt(data.total))
  put('total-revenue','฿'+fmt(summary.revenue))
  put('active-members',fmt(summary.active))
  put('repeat-purchase',(summary.repeat*100).toFixed(1)+'%')
  while(charts.length) charts.pop().destroy()
  function chart(id,type,items,backgroundColor){
    charts.push(new Chart(el(id+'-chart'),{
      type,data:{labels:items.map(i=>i.label),datasets:[{label:type==='bar'?'ยอดซื้อ (บาท)':'สมาชิก',data:items.map(i=>i.value),backgroundColor,borderRadius:5}]},
      options:{maintainAspectRatio:false,plugins:{legend:{display:type!=='bar',position:'bottom'}}}
    }))
  }
  if(summary.active){
    el('page-dashboard').classList.remove('no-sales')
    Chart.defaults.color=getComputedStyle(document.body).getPropertyValue('--text-secondary').trim()
    chart('revenue','bar',trend,'#3982c4')
    chart('segment','doughnut',tiers,['#3982c4','#dcb34e','#20a687'])
  }
  rows(el('branch-table-body'),ranking.slice(0,5).map(Object.values))
  for(const [id,label,items] of [['branches','สาขา',ranking],['behavior',data.imported?'สินค้าที่ซื้อ':'หมวดสินค้า',categories],['promotions','โปรโมชั่น',offers]])
    table(id,[label,'สมาชิก','ยอดซื้อ (บาท)','รายการ'],items.map(Object.values))
  table('segmentation',['ประเภทลูกค้า','สมาชิกที่ซื้อ'],tiers.map(Object.values))
  table('report',['สาขา','สมาชิก','ยอดซื้อ (บาท)','รายการ'],ranking.map(Object.values))
  renderBranchEditor()
  showInsights()
  search.oninput()
}
el('export').onclick=()=>{
  const csv=['Branch,Members,Revenue,Orders',...data.ranking.map(row=>Object.values(row).map(v=>'"'+(/^[=+@-]/.test(v)?"'":"")+String(v).replaceAll('"','""')+'"').join(','))]
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob(['\ufeff'+csv.join('\r\n')],{type:'text/csv'}))
  link.download='branches-'+branch.value+'-'+period.value+'.csv'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}
async function refresh(){
  const current=++version
  try{
    const result=await api('dashboard?'+new URLSearchParams({branch:branch.value,period:period.value,demo:hideDemo.checked?'off':'on'}))
    if(current!==version) return
    data=result
    const selected=branch.value
    branch.length=1
    for(const b of data.branches) branch.add(new Option(b.name,b.id))
    if(data.role==='admin') branch.add(new Option('＋ เพิ่มสาขา…','new'))
    branch.value=selected
    branch.dataset.current=selected
    const entering=app.classList.contains('hidden')
    screen(true)
    render()
    if(entering) Array.from(document.querySelectorAll('.nav-item')).find(b=>'#'+b.dataset.page===location.hash)?.click()
  }catch(error){
    if(current!==version) return
    screen(false)
    if(error.message!=='401'){
      console.error(error)
      put('login-error','โหลดข้อมูลไม่สำเร็จ กรุณาลองใหม่')
    }
  }
}
period.onchange=refresh
branch.onchange=()=>{
  if(branch.value!=='new') return refresh()
  branch.value=branch.dataset.current||'all'
  openStore()
}
const hideDemo=el('hide-demo')
hideDemo.checked=localStorage.getItem('hideDemo')==='yes'
hideDemo.onchange=()=>{
  localStorage.setItem('hideDemo',hideDemo.checked?'yes':'no')
  branch.length=1
  branch.value='all'
  refresh()
}
document.addEventListener('DOMContentLoaded',async()=>{try{await Workspace.init(); await refresh()}catch{screen(false);put('login-error','เปิดพื้นที่เก็บข้อมูลไม่ได้ ลองใช้เบราว์เซอร์ปกติ')}})
