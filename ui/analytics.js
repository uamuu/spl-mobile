'use strict'
const dayMs=86400000
const strategies=[
  ['กลับมาซื้ออีกครั้ง','ขาดการซื้ออย่างน้อย 90 วัน','ลองคูปองกลับมาซื้อภายใน 14 วัน'],
  ['ซื้อครั้งถัดไป','ซื้อเพียงวันเดียวในช่วงที่เลือก','เสนอสิทธิ์สำหรับวันซื้อถัดไป'],
  ['รักษาฐานลูกค้า','ซื้ออย่างน้อย 3 วันและยอดรวมไม่ต่ำกว่าค่ากลาง','ให้สิทธิ์จองสินค้าก่อนหรือสะสมแต้มพิเศษ'],
  ['เพิ่มยอดต่อวัน','ซื้อหลายวันและยังไม่เข้ากลุ่มอื่น','ลองจัดชุดสินค้าหรือให้ของแถมเมื่อถึงยอด']
]
function classify(list,asOf){
  const mid=Math.floor(list.length/2)
  const median=list.length?(list[mid].spend+list[list.length-1-mid].spend)/2:0
  const groups=strategies.map(([name,rule,action])=>({name,rule,action,count:0,days:0,amount:0}))
  for(const c of list){
    c.lag=Math.round((Date.parse(asOf)-Date.parse(c.last))/dayMs)
    const group=groups[c.lag>=90?0:c.days===1?1:c.days>=3&&c.spend>=median?2:3]
    c.group=group.name
    group.count++
    group.days+=c.days
    group.amount+=c.spend
  }
  return groups.filter(g=>g.count)
}
function prepareArtwork(idea){
  const prompt=el('art-prompt'),dialog=el('promo-art')
  prompt.value='สร้างภาพโฆษณาโปรโมชั่นอุปกรณ์ฟิตเนสของ SPL Members สำหรับโซเชียลมีเดีย ใช้สีกรมท่า ขาว และทอง ภาพสินค้าสมจริง จัดวางให้มีพื้นที่ว่าง อ่านง่ายบนมือถือ\nแนวคิด: '+idea+'\nใช้ข้อความภาษาไทยสั้นและสะกดถูกต้อง ห้ามเติมราคาหรือเงื่อนไขที่ไม่ได้ระบุ'
  const reset=()=>put('art-status','')
  reset()
  prompt.oninput=el('art-format').onchange=reset
  el('copy-art').onclick=async()=>{
    if(!prompt.value.trim())return put('art-status','กรุณาใส่คำสั่งก่อน')
    const text='ขนาดภาพ '+el('art-format').value+'\n'+prompt.value.trim()
    try{
      await navigator.clipboard.writeText(text)
      put('art-status','คัดลอกแล้ว เปิด Gemini แล้ววางคำสั่งได้เลย')
    }catch{
      prompt.focus()
      prompt.select()
      put('art-status','เลือกข้อความให้แล้ว กดคัดลอกเอง และระบุขนาดภาพ '+el('art-format').value+' ใน Gemini')
    }
  }
  if(typeof Studio!=='undefined')Studio.poster(idea)
  dialog.showModal()
}
function forecast(){
  const audience=el('audience')
  el('plans').querySelectorAll('article').forEach((card,i)=>{
    const active=i===audience.selectedIndex
    card.classList.toggle('chosen',active)
    card.querySelector('button').setAttribute('aria-pressed',String(active))
  })
  const budget=el('campaign-budget')
  const savePlan=el('save-plan')
  savePlan.disabled=true
  put('budget-note','')
  const inputs=['rate','basket','discount'].map(el)
  el('sim-art').disabled=inputs.some(i=>!i.value||!i.validity.valid)||!audience.value||Number(el('discount').value)<=0
  if(inputs.some(i=>!i.value||!i.validity.valid)) return put('estimate','ตรวจสอบยอดซื้อและเปอร์เซ็นต์ 0 ถึง 100')
  const [rate,basket,discount]=inputs.map(i=>Number(i.value))
  const count=Math.round(Number(el('audience').value)*rate/100)
  const gross=count*basket
  const per=Math.round(basket*discount)
  const cost=count*per/100
  if(!budget.validity.valid)return put('estimate','ตรวจสอบงบส่วนลดอีกครั้ง')
  if(budget.value!==''&&per>0){
    const cap=Math.floor(Math.round(Number(budget.value)*100)/per)
    put('budget-note',(cap<count?'งบอาจไม่พอ · ':'')+'ให้ส่วนลดได้สูงสุด '+fmt(cap)+' สิทธิ์ ที่ยอดซื้อต่อคนตามสมมติฐาน')
    el('budget-note').classList.toggle('overlap-warning',cap<count)
  }else el('budget-note').classList.remove('overlap-warning')
  savePlan.disabled=!audience.value
  savePlan.onclick=()=>{
    const card=document.createElement('article')
    card.className='insight'
    const title=document.createElement('strong')
    title.textContent=audience.selectedOptions[0].textContent+' · ลด '+discount+'% · '+new Date().toLocaleDateString('th-TH')
    const body=document.createElement('p')
    body.textContent=branch.selectedOptions[0].textContent+' · '+period.selectedOptions[0].textContent+' · '+tierFilter.selectedOptions[0].textContent+' · คาดใช้สิทธิ์ '+rate+'% · ฿'+fmt(basket)+'/คน · '+el('estimate').textContent+' · '+el('budget-note').textContent
    const remove=document.createElement('button')
    remove.className='secondary-button'
    remove.textContent='ลบแผน'
    remove.onclick=()=>card.remove()
    card.append(title,body,remove)
    el('saved-plans').prepend(card)
  }
  put('estimate','ผู้ใช้สิทธิ์ประมาณ '+fmt(count)+' คน · งบส่วนลด ฿'+fmt(cost)+' · ยอดหลังลด ฿'+fmt(gross-cost))
}
function compareSales(){
  const date=Date.parse(el('campaign-date').value)
  const span=Number(el('window').value)*dayMs
  const list=data.daily
  if(!list.length||!Number.isFinite(date)||date-span<Date.parse(list[0].day)||date+span-dayMs>Date.parse(list.at(-1).day))
    return put('comparison','เลือกวันและช่วงที่มีข้อมูลครอบคลุมทั้งก่อนและหลัง')
  let before=0,after=0
  for(const entry of list){
    const delta=Date.parse(entry.day)-date
    if(delta>=-span&&delta<0) before+=entry.amount
    if(delta>=0&&delta<span) after+=entry.amount
  }
  const change=before?' · เปลี่ยนแปลง '+((after-before)*100/before).toFixed(1)+'%':''
  put('comparison','ก่อนเริ่ม ฿'+fmt(before)+' · ตั้งแต่วันเริ่ม ฿'+fmt(after)+change)
}
function showInsights(){
  const asOf=data.daily.at(-1)?.day
  const groups=classify(data.customers,asOf)
  reportOptions(groups)
  const scope=[data.imported?'ข้อมูลนำเข้า':'ข้อมูลจำลอง',branch.selectedOptions[0].text.trim(),period.selectedOptions[0].text.trim(),tierFilter.selectedOptions[0].text,asOf?'ถึง '+asOf:'ไม่มีรายการ'].join(' · ')
  put('scope',scope)
  put('rfm-note',scope+' · นับระยะห่างจากวันซื้อสุดท้ายในชุดข้อมูล ความถี่นับวันซื้อที่ต่างกัน และยอดรวมเป็นบาท')
  table('rfm',['กลุ่ม','ลูกค้า','ยอดรวม (บาท)','เฉลี่ยต่อวันซื้อ (บาท)'],groups.map(g=>[g.name,g.count,g.amount,g.amount/g.days]))
  const plans=el('plans'), audience=el('audience')
  plans.replaceChildren()
  audience.replaceChildren()
  groupFilter.length=1
  for(const g of groups){
    const card=document.createElement('article')
    const title=document.createElement('strong')
    title.textContent=g.name
    card.dataset.kind=String(strategies.findIndex(row=>row[0]===g.name))
    const count=document.createElement('b')
    count.textContent=fmt(g.count)+' คน'
    title.append(count)
    const reason=document.createElement('p')
    reason.textContent=g.rule+' · เฉลี่ย ฿'+(g.amount/g.days).toLocaleString('th-TH',{maximumFractionDigits:2})+' ต่อวันซื้อ'
    const action=document.createElement('div')
    action.className='plan-action'
    action.textContent=g.action
    const budget=document.createElement('button')
    budget.className='primary-button'
    budget.textContent='จำลองงบกลุ่มนี้ ↓'
    budget.onclick=()=>{
      audience.selectedIndex=groups.indexOf(g)
      forecast()
      audience.focus({preventScroll:true})
      el('sim').scrollIntoView({block:'start'})
    }
    const art=document.createElement('button')
    art.className='secondary-button'
    art.textContent='ทำภาพกับ Gemini ↗'
    art.onclick=()=>prepareArtwork(g.action)
    card.append(title,reason,action,budget,art)
    plans.append(card)
    audience.add(new Option(g.name+' ('+g.count+')',g.count))
    groupFilter.add(new Option(g.name,g.name))
  }
  if(!groups.length) put('plans','ยังไม่มีข้อมูล กรุณานำเข้าไฟล์หรือเปลี่ยนตัวกรอง')
  else{
    const info=document.createElement('p')
    info.textContent=(data.imported?'สินค้าที่มียอดสูงสุด':'หมวดที่มียอดสูงสุด')+'ในภาพรวมคือ '+Object.values(data.categories[0])[0]+' · สาขายอดสูงสุด '+Object.values(data.ranking[0])[0]
    plans.append(info)
  }
  el('sim').classList.toggle('hidden',!groups.length)
  el('sim').oninput=forecast
  el('sim-art').onclick=()=>prepareArtwork('แคมเปญ'+groups[audience.selectedIndex].name+' ส่วนลด '+el('discount').value+'%')

  el('view-group').onclick=()=>{
    visitFilter.value=''
    groupFilter.value=groups[audience.selectedIndex].name
    search.value=''
    search.oninput()
    document.querySelector('.nav-item[data-page="customers"]').click()
  }
  el('campaign-date').onchange=el('window').onchange=compareSales
  if(asOf&&!el('campaign-date').value) el('campaign-date').value=new Date(Date.parse(asOf)-6*dayMs).toISOString().slice(0,10)
  compareSales()
  forecast()
  if(data.imported) put('promotions-content','ไฟล์ 6 ช่องไม่มีชื่อโปรโมชั่น จึงยังแยกยอดตามแคมเปญไม่ได้')
}
