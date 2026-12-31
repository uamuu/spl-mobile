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
  const show=input.type==='password'
  for(const field of [input,el('confirm-password')])if(field)field.type=show?'text':'password'
  el('toggle-password').setAttribute('aria-label',show?'ซ่อนรหัสผ่าน':'แสดงรหัสผ่าน')
  el('toggle-password').setAttribute('aria-pressed',String(show))
  el('toggle-password').innerHTML=show?'<i data-lucide="eye-off"></i>':'<i data-lucide="eye"></i>'
  lucide.createIcons()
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
    if(error.message==='400')return put('login-error','ใช้รหัสผ่านอย่างน้อย 6 ตัว')
    if(error.message==='412')return location.reload()
    if(error.message==='403') return put('login-error','เปลี่ยนรหัสผ่านบนคอมพิวเตอร์ให้ยาวอย่างน้อย 6 ตัวก่อนเข้าใช้จากมือถือ')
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
  if(name==='reports'&&typeof Workspace!=='undefined'&&Workspace.shared&&data.role==='admin')Workspace.lineReport()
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
const tierFilter=el('tier-filter')
tierFilter.onchange=refresh
const tierDialog=el('tier-dialog')
el('tier-cancel').onclick=()=>tierDialog.close()
function memberText(th,en){return el('language').value==='en'?en:th}
function editTier(customer){
  const select=el('tier-edit')
  select.value=customer.manual||''
  select.options[0].text=memberText('ใช้ประเภทล่าสุดจากไฟล์ในช่วงที่เลือก','Use latest imported type in selection')
  el('tier-cancel').textContent=memberText('ยกเลิก','Cancel')
  el('tier-form').querySelector('[type=submit]').textContent=memberText('ยืนยันการเปลี่ยนระดับ','Confirm membership change')
  el('tier-form').querySelector('label').firstChild.nodeValue=memberText('ระดับสมาชิก','Membership level')
  el('tier-form').querySelector('p').textContent=memberText('ใช้กับไอดีนี้ทุกสาขาและทุกช่วงเวลา โดยคงข้อมูลซื้อเดิม','Applies across all branches and dates. Purchase history stays unchanged.')
  put('tier-customer',memberText('ลูกค้า ','Customer ')+customer.code+' · '+customer.tier)
  put('tier-error','')
  tierDialog.showModal()
  el('tier-form').onsubmit=async e=>{
    e.preventDefault()
    const submit=e.currentTarget.querySelector('[type=submit]')
    const tier=select.value
    if(tier===(customer.manual||''))return tierDialog.close()
    submit.disabled=select.disabled=el('tier-cancel').disabled=true
    try{
      await api('membership',{code:customer.code,tier,previous:customer.manual||''})
      tierDialog.close()
      membership.value=tierFilter.value=''
      await refresh()
      put('membership-message','บันทึกระดับสมาชิก '+customer.code+' แล้ว')
    }catch(error){
      put('tier-error',error.message==='412'?'ข้อมูลเปลี่ยนแล้ว โปรดโหลดหน้าใหม่':'บันทึกไม่ได้ กรุณาตรวจสอบสิทธิ์และการเชื่อมต่อ')
    }finally{submit.disabled=select.disabled=el('tier-cancel').disabled=false}
  }
}
const membership=document.createElement('select')
membership.setAttribute('aria-label','ระดับสมาชิก')
membership.onchange=()=>search.oninput()
const groupFilter=document.createElement('select')
groupFilter.add(new Option('ทุกกลุ่ม RFM',''))
groupFilter.onchange=()=>search.oninput()
el('customers-content').before(search,membership,groupFilter,prev,next)
const customerOrder=document.createElement('select')
customerOrder.setAttribute('aria-label','เรียงข้อมูลลูกค้า')
for(const [i,label] of ['ลำดับเดิม','ยอดซื้อสูงสุด','ซื้อครั้งล่าสุด','จำนวนวันที่ซื้อมากที่สุด'].entries())customerOrder.add(new Option(label,i))
customerOrder.onchange=()=>search.oninput()
prev.before(customerOrder)
const visitFilter=document.createElement('select')
visitFilter.id='visit-filter'
visitFilter.setAttribute('aria-label','กรองตามการกลับมาซื้อ')
for(const [label,value] of [['ทุกพฤติกรรม',''],['ซื้ออย่างน้อย 2 วัน','repeat'],['ไม่ซื้ออย่างน้อย 90 วัน','risk'],['ซื้อเพียงวันเดียว','once']])visitFilter.add(new Option(label,value))
visitFilter.onchange=()=>search.oninput()
groupFilter.after(visitFilter)
function openCustomers(kind){
  search.value=membership.value=groupFilter.value=''
  visitFilter.value=kind
  customerOrder.selectedIndex=kind==='risk'?0:1
  search.oninput()
  document.querySelector('.nav-item[data-page="customers"]').click()
  visitFilter.focus()
}
el('print-report').onclick=()=>window.print()
function customers(){
  membership.options[0].text=memberText('ทุกระดับสมาชิก','All levels')
  search.placeholder=memberText('ค้นหาไอดีหรือประเภทลูกค้า','Find customer ID or level')
  groupFilter.options[0].text=memberText('ทุกกลุ่ม RFM','All RFM segments')
  prev.textContent=memberText('← ก่อนหน้า','← Previous')
  next.textContent=memberText('ถัดไป →','Next →')
  const term=search.value.toLowerCase()
  const items=data.customers.filter(c=>(!visitFilter.value||(visitFilter.value==="repeat"?c.days>1:visitFilter.value==="risk"?c.lag>=90:c.days===1))&&(!membership.value||membership.value===c.tier)&&(!groupFilter.value||c.group===groupFilter.value)&&(c.code+' '+c.tier).toLowerCase().includes(term))
  const order=[null,'spend','lag','days'][customerOrder.selectedIndex]
  if(order)items.sort((a,b)=>order==='lag'?a.lag-b.lag:b[order]-a[order])
  prev.disabled=!page
  next.disabled=(page+1)*50>=items.length
  table('customers',el('language').value==='en'?['Customer ID','Level','Segment','Days since last purchase','Purchase days','Sales (THB)','Last purchase']:['ไอดีลูกค้า','ประเภทลูกค้า','กลุ่ม','วันนับจากการซื้อล่าสุดในชุดข้อมูล','จำนวนวันที่ซื้อ','ยอดซื้อ (บาท)','ซื้อครั้งล่าสุด'],items.slice(page*50,page*50+50).map(c=>[c.code,c.tier,c.group,c.lag,c.days,c.spend,c.last]))
  const grid=el('customers-content').querySelector('table')
  if(data.role==='admin'&&items.length){
    const th=document.createElement('th')
    th.textContent=memberText('ระดับสมาชิก','Membership')
    grid.tHead.rows[0].append(th)
    for(const [i,c] of items.slice(page*50,page*50+50).entries()){
      const button=document.createElement('button')
      button.className='secondary-button'
      button.textContent=c.manual?memberText('แก้ระดับ','Edit level'):memberText('กำหนดระดับ','Set level')
      button.setAttribute('aria-label',memberText('แก้ระดับสมาชิก ','Edit membership ')+c.code)
      button.onclick=()=>editTier(c)
      grid.tBodies[0].rows[i].insertCell().append(button)
    }
  }
}
search.oninput=()=>{page=0;customers()}
prev.onclick=()=>{page--;customers()}
next.onclick=()=>{page++;customers()}
function render(){
  const {summary,trend,tiers,ranking,offers,categories}=data
  el('reset-scope').hidden=!summary.active||(branch.value==='all'&&period.value==='all'&&!tierFilter.value)
  el('reset-scope').onclick=()=>{
    branch.value=period.value='all'
    visitFilter.value=tierFilter.value=membership.value=groupFilter.value=search.value=''
    refresh()
  }
  put('profile-name',data.username)
  put('account-mode',Workspace.shared?'ฐานข้อมูลกลาง':'เฉพาะเครื่องนี้')
  put('profile-role',data.role==='admin'?'ผู้ดูแลระบบ':'ฝ่ายงาน (Department)')
  for(const node of document.querySelectorAll('[data-page="import"],#accounts')) node.classList.toggle('hidden',data.role!=='admin')
  const oldValues=['total-members','total-revenue'].map(id=>el(id).textContent)
  el('shared-backup').classList.toggle('hidden',!Workspace.shared||data.role!=='admin')
  if(!Workspace.shared) el('accounts').classList.add('hidden')
  put('total-members',fmt(data.total))
  put('total-revenue','฿'+fmt(summary.revenue))
  if(ThemeManager.animationsEnabled())['total-members','total-revenue'].forEach((id,i)=>{
    if(oldValues[i]!==el(id).textContent)el(id).animate?.([{opacity:.45},{opacity:1}],{duration:210})
  })
  put('active-members',fmt(summary.active))
  put('repeat-purchase',(summary.repeat*100).toFixed(1)+'%')
  while(charts.length) charts.pop().destroy()
  const primary=el('ai-a'),second=el('ai-b')
  const selected=primary.dataset.dashboard===branch.value?primary.value:branch.value
  primary.dataset.dashboard=branch.value
  const other=second.value
  for(const field of [primary,second]){
    field.length=1
    for(const b of data.branches)field.add(new Option(b.name,String(b.id)))
  }
  primary.value=selected
  second.value=other
  if(primary.selectedIndex<0)primary.selectedIndex=0
  if(second.selectedIndex<0)second.selectedIndex=0
  function scopeChanged(){
    second.disabled=!primary.value
    if(second.disabled||primary.value===second.value)second.value=''
    for(const opt of second.options)opt.disabled=!!opt.value&&opt.value===primary.value
    put('ai-scope-note',(primary.value?'เฉพาะสาขาที่เลือก · ลูกค้าอย่างน้อย 5 รายต่อสาขา':'ทุกสาขารวมถังขยะ · ลูกค้าอย่างน้อย 5 ราย')+' · ทุกช่วงเวลาของไฟล์ที่เปิดใช้ · ระบบดึงเฉพาะตัวเลขรวมจากไฟล์')
    const totals=el('ai-branch-totals')
    totals.replaceChildren()
    for(const [i,field] of [primary,second].entries()){
      const b=data.branches.find(row=>String(row.id)===field.value)
      if(!b||!Number.isFinite(b.sales))continue
      const line=document.createElement('p')
      line.textContent=(i?'B':'A')+' · '+b.name+' · ฿'+fmt(b.sales/100)+' · ลูกค้า '+fmt(b.members)+' ราย'+(b.members<5?' · ยังไม่ถึงเกณฑ์ Gemini':'')
      totals.append(line)
    }
    el('gemini-answer').replaceChildren()
    el('gemini-source').replaceChildren()
    el('gemini-save').hidden=true
  }
  primary.onchange=second.onchange=scopeChanged
  scopeChanged()
  function chart(id,type,items,backgroundColor){
    charts.push(new Chart(el(id+'-chart'),{
      type,data:{labels:items.map(i=>type==='bar'?i.label:i.label+' · '+fmt(i.value)+' ราย'),datasets:[{label:type==='bar'?'ยอดซื้อ (บาท)':'สมาชิก',data:items.map(i=>i.value),backgroundColor,borderColor:getComputedStyle(document.body).getPropertyValue('--surface').trim(),borderWidth:type==='bar'?0:3,borderRadius:4}]},
      options:{animation:ThemeManager.animationsEnabled()?{duration:460}:false,maintainAspectRatio:false,plugins:{legend:{display:type!=='bar',position:'bottom',labels:{boxWidth:13,boxHeight:13,padding:12}}}}
    }))
  }
  if(summary.active){
    el('page-dashboard').classList.remove('no-sales')
    Chart.defaults.color=getComputedStyle(document.body).getPropertyValue('--text-secondary').trim()
    const peak=Math.max(...trend.map(t=>t.value))
    put('peak-note','เขียว = ยอดสูงสุด ฿'+fmt(peak))
    chart('revenue','bar',trend,trend.map(t=>t.value===peak?'#008572':'#3065c9'))
    const palette={GOLD:'#e9a408',PLATINUM:'#1762c4',BRONZE:'#c3451c',SILVER:'#607589',DIAMOND:'#8224a7',VIP:'#cf286b',REGULAR:'#245bd5'}
    const used=new Set()
    const colors=tiers.map(({label},i)=>{
      let color=palette[String(label).trim().toUpperCase()]||'hsl('+Math.round(i*137.508%360)+',72%,44%)'
      while(used.has(color))color='hsl('+((++i*137.508)%360)+',68%,50%)'
      used.add(color)
      return color
    })
    chart('segment','doughnut',tiers,colors)
    el('segment-chart').setAttribute('aria-label',tiers.map(t=>t.label+' '+fmt(t.value)+' ราย').join(', '))
    el('revenue-chart').setAttribute('aria-label','ยอดซื้อ สีเขียวคือยอดสูงสุด '+fmt(peak)+' บาท')
  }
  rows(el('branch-table-body'),ranking.slice(0,5).map(Object.values))
  for(const [id,label,items] of [['branches','สาขา',ranking],['behavior',data.imported?'สินค้าที่ซื้อ':'หมวดสินค้า',categories],['promotions','โปรโมชั่น',offers]])
    table(id,[label,'สมาชิก','ยอดซื้อ (บาท)','รายการ'],items.map(Object.values))
  table('segmentation',['ประเภทลูกค้า','สมาชิกที่ซื้อ'],tiers.map(Object.values))
  table('report',['สาขา','สมาชิก','ยอดซื้อ (บาท)','รายการ'],ranking.map(Object.values))
  renderBranchEditor()
  const prior=membership.value
  membership.replaceChildren(new Option('ทุกระดับสมาชิก',''))
  for(const tier of new Set(data.customers.map(c=>c.tier)))membership.add(new Option(tier,tier))
  membership.value=Array.from(membership.options).some(o=>o.value===prior)?prior:''
  showInsights()
  if(typeof Studio!=='undefined')Studio.refresh(data.role)
  const notices=el('notices')
  notices.replaceChildren()
  function notice(text){
    const li=document.createElement('li')
    li.textContent=text
    notices.append(li)
  }
  if(!summary.active)notice('ยังไม่มีรายการตามตัวกรองที่เลือก')
  else notice('วันที่ซื้อล่าสุดในชุดที่เลือก '+data.daily.at(-1).day)
  const dormant=data.customers.filter(c=>c.lag>=90).length
  if(dormant)notice('ไม่พบการซื้ออย่างน้อย 90 วันถึงวันขายล่าสุด '+fmt(dormant)+' ราย')
  const panel=el('quick-review')
  panel.hidden=!summary.active
  panel.replaceChildren()
  const last=data.daily.at(-1)?.day
  if(last&&summary.active){
    const once=data.customers.filter(c=>c.days===1).length
    const month=last.slice(0,7)
    const prevMonth=new Date(Date.UTC(+month.slice(0,4),+month.slice(5)-2,1)).toISOString().slice(0,7)
    const now=trend.find(t=>t.label===month),priorMonth=trend.find(t=>t.label===prevMonth)
    const line=document.createElement('p')
    line.textContent='ยอดเดือน '+month+' ถึงวันที่ '+last.slice(8)+' · ฿'+fmt(now?.value||0)
    if(now&&priorMonth){
      const matched=data.daily.filter(d=>d.day.startsWith(prevMonth)&&d.day.slice(8)<=last.slice(8)).reduce((sum,d)=>sum+Math.round(d.amount*100),0)
      if(matched>0){
        const change=(Math.round(now.value*100)/matched-1)*100
        line.textContent+=' · '+(change>0?'+':'')+change.toFixed(1)+'% เทียบช่วงต้นเดือนก่อนถึงวันเดียวกัน'
      }
    }
    panel.append(line)
    for(const [kind,label] of [['risk','ไม่ซื้ออย่างน้อย 90 วัน · '+fmt(dormant)+' ราย'],['once','ซื้อวันเดียว · '+fmt(once)+' ราย'],['repeat','ซื้อซ้ำ · '+fmt(summary.active-once)+' ราย'],['','ยอดเฉลี่ยต่อผู้ซื้อ ฿'+fmt(Math.round(summary.revenue*100/summary.active)/100)]]){
      const button=document.createElement('button')
      button.className='secondary-button'
      button.dataset.visit=kind
      button.textContent=label+' →'
      button.onclick=()=>openCustomers(kind)
      panel.append(button)
    }
    const note=document.createElement('small')
    note.textContent='กดดูรายชื่อได้ · นับถึงวันขายล่าสุด '+last+' ตามตัวกรองที่เลือก กลุ่มไม่ซื้อ 90 วันอาจซ้อนกับกลุ่มอื่น'
    panel.append(note)
  }
  const closed=data.branches.filter(b=>b.status==='inactive').length
  if(closed)notice('ปิดใช้งาน '+closed+' สาขา')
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
    const result=await api('dashboard?'+new URLSearchParams({branch:branch.value,period:period.value,tier:tierFilter.value,demo:'off'}))
    if(current!==version) return
    visitFilter.value=''
    data=result
    const activeTier=tierFilter.value
    tierFilter.length=1
    for(const t of new Set([...(data.tierOptions||[]),activeTier]))if(t)tierFilter.add(new Option(t,t))
    tierFilter.value=activeTier
    const visible=data.branches.filter(b=>b.status!=='deleted')
    const selected=branch.value
    if(selected!=='all'&&!visible.some(b=>String(b.id)===selected)){branch.value='all';return refresh()}
    branch.length=1
    for(const b of visible) branch.add(new Option(b.name,b.id))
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
document.addEventListener('DOMContentLoaded',async()=>{try{await Workspace.init(); await refresh()}catch{screen(false);put('login-error','เชื่อมต่อไม่ได้ ตรวจอินเทอร์เน็ตหรือเลือกโหมดเฉพาะเครื่อง')}})
