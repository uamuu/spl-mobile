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
function forecast(){
  const inputs=['rate','basket','discount'].map(el)
  if(inputs.some(i=>!i.value||!i.validity.valid)) return put('estimate','ตรวจสอบยอดซื้อและเปอร์เซ็นต์ 0 ถึง 100')
  const [rate,basket,discount]=inputs.map(i=>Number(i.value))
  const count=Math.round(Number(el('audience').value)*rate/100)
  const gross=count*basket
  const cost=gross*discount/100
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
    title.textContent=g.name+' · '+fmt(g.count)+' คน'
    const reason=document.createElement('p')
    reason.textContent=g.rule+' · เฉลี่ย ฿'+fmt(g.amount/g.days)+' ต่อวันซื้อ'
    card.append(title,reason,g.action)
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
  el('view-group').onclick=()=>{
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
