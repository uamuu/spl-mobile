'use strict'
const el=id=>document.getElementById(id)
const put=(id,value)=>el(id).textContent=value
const headers=Array.from(document.querySelectorAll('dt'),d=>d.textContent)
const fmt=n=>n.toLocaleString('th-TH',{maximumFractionDigits:2})
const money=n=>'฿'+fmt(n/100)
let records=[],summary=false
function csv(text){
  const out=[]
  let row=[],field='',quoted=false
  for(let i=0;i<text.length;i++){
    const c=text[i]
    if(c==='"'){
      if(quoted&&text[i+1]==='"'){field+='"';i++}
      else quoted=!quoted
    }else if(!quoted&&c===','){row.push(field);field=''}
    else if(!quoted&&/[\r\n]/.test(c)){
      row.push(field);out.push(row);row=[];field=''
      if(c==='\r'&&text[i+1]==='\n')i++
    }else field+=c
  }
  if(quoted) throw Error('โปรดตรวจเครื่องหมายคำพูดในไฟล์ CSV')
  if(field||row.length)out.push([...row,field])
  return out
}
function day(value){
  if(value instanceof Date)return value.toISOString().slice(0,10)
  const m=String(value).trim().match(/^(\d{1,4})[-/](\d\d?)[-/](\d{1,4})(?:[ T](?:[01]?\d|2[0-3]):[0-5]\d(?::[0-5]\d)?)?$/)
  if(!m)return ''
  let [,y,mth,d]=m
  if(d.length===4)[y,d]=[d,y]
  if(+y>=2400)y=String(+y-543)
  const iso=[y,mth.padStart(2,'0'),d.padStart(2,'0')].join('-')
  const t=new Date(iso)
  return +y>=1900&&+y<=2200&&!isNaN(t)&&t.toISOString().startsWith(iso)?iso:''
}
function parse(grid){
  const first=(grid[0]||[]).map(v=>String(v).trim())
  const compact=first.join(',')==='Branch,Members,Revenue,Orders'
  const pos=headers.map(h=>first.indexOf(h))
  if(!compact&&pos.includes(-1))throw Error('หัวตารางไม่ครบ โปรดใช้แม่แบบ Excel หรือรายงาน CSV จาก SPL Members')
  if(grid.length>50001)throw Error('เปิดได้สูงสุด 50,000 รายการต่อไฟล์')
  const items=[]
  grid.slice(1).forEach((row,i)=>{
    if(!row.some(v=>String(v??'').trim()))return
    const fail=()=>{throw Error('ตรวจสอบข้อมูลแถวที่ '+(i+2))}
    const clean=v=>{
      if(v==null||typeof v==='object'||!String(v).trim())fail()
      return String(v).trim()
    }
    const price=v=>{
      const s=clean(v)
      if(!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(s))fail()
      const n=Math.round(Number(s.replaceAll(',',''))*100)
      if(!Number.isSafeInteger(n))fail()
      return n
    }
    if(compact){
      const members=Number(clean(row[1])),orders=Number(clean(row[3]))
      if(![members,orders].every(n=>Number.isSafeInteger(n)&&n>=0))fail()
      items.push({branch:clean(row[0]),members,orders,amount:price(row[2])})
    }else{
      const [id,tier,when,item,cost,branch]=pos.map(j=>row[j])
      const date=day(when)
      if(!date||typeof id==='number'&&!Number.isSafeInteger(id))fail()
      items.push({id:clean(id),tier:clean(tier),date,item:clean(item),amount:price(cost),branch:clean(branch),orders:1})
    }
  })
  if(!items.length)throw Error('ไฟล์นี้ไม่มีรายการขาย')
  summary=compact
  return items
}
function bars(id,map,format){
  const root=el(id)
  root.className='bars'
  root.replaceChildren()
  const entries=[...map].sort((a,b)=>b[1]-a[1])
  if(!entries.length)root.textContent='ไม่มีรายการในช่วงนี้'
  for(const [name,value] of entries.slice(0,10)){
    const row=document.createElement('div')
    row.className='row'
    for(const text of [name,format(value)]){
      const label=document.createElement('span')
      label.textContent=text
      row.append(label)
    }
    const bar=document.createElement('div')
    bar.className='bar'
    const fill=document.createElement('div')
    fill.style.width=(entries[0][1]?100*value/entries[0][1]:0)+'%'
    bar.append(fill)
    root.append(row,bar)
  }
  if(entries.length>10)root.append('แสดง 10 อันดับแรก')
}
function render(){
  const b=el('branch').value,m=el('period').value
  const branches=new Map(),products=new Map(),people=new Map(),tiers=new Map()
  const add=(map,k,v)=>map.set(k,(map.get(k)||0)+v)
  let total=0,count=0,members=0
  for(const r of records){
    if((b&&b!==r.branch)||(m&&!r.date.startsWith(m)))continue
    total+=r.amount;count+=r.orders
    add(branches,r.branch,r.amount)
    if(summary){members+=r.members;continue}
    add(products,r.item,r.amount)
    if(!people.has(r.id))people.set(r.id,{days:new Set(),last:''})
    const p=people.get(r.id)
    p.days.add(r.date)
    if(r.date>=p.last){p.tier=r.tier;p.last=r.date}
  }
  put('amount',money(total));put('orders',fmt(count))
  put('people-label',summary?'สมาชิกรวมรายสาขา':'ลูกค้าไม่ซ้ำ')
  put('people',fmt(summary?members:people.size))
  put('period-note',summary?'รายงานสรุปอาจนับลูกค้าซ้ำระหว่างสาขา':'')
  bars('ranking',branches,money)
  el('details').hidden=summary
  if(summary)return
  let repeat=0
  for(const p of people.values()){
    add(tiers,p.tier,1)
    if(p.days.size>1)repeat++
  }
  bars('products',products,money)
  bars('tiers',tiers,n=>fmt(n)+' คน')
  put('repeat',people.size?fmt(repeat)+' คนจาก '+fmt(people.size)+' คน ซื้ออย่างน้อย 2 วัน ('+fmt(100*repeat/people.size)+'%)':'ไม่มีรายการ')
}
function show(items,title){
  records=items
  put('source',title);put('notice','')
  const branch=el('branch'),period=el('period')
  branch.replaceChildren(new Option('ทุกสาขา',''))
  period.replaceChildren(new Option('ทุกเดือน',''))
  for(const b of [...new Set(items.map(r=>r.branch))].sort())branch.add(new Option(b,b))
  period.hidden=summary
  if(!summary)for(const month of [...new Set(items.map(r=>r.date.slice(0,7)))].sort().reverse()){
    period.add(new Option(new Date(month+'-01').toLocaleDateString('th-TH',{month:'short',year:'numeric',timeZone:'UTC'}),month))
  }
  el('start').hidden=true;el('report').hidden=false
  render();window.scrollTo(0,0)
}
async function excel(){
  if(!window.ExcelJS)await new Promise((ok,fail)=>{
    const script=document.createElement('script')
    script.src='vendor/exceljs.min.js';script.onload=ok;script.onerror=()=>fail(Error('โหลดเครื่องมือ Excel ไม่สำเร็จ'))
    document.head.append(script)
  })
  return new ExcelJS.Workbook()
}
el('template').onclick=async()=>{
  const book=await excel(),sheet=book.addWorksheet('Sales')
  sheet.addRow(headers)
  sheet.columns.forEach(c=>{c.width=25;c.numFmt='@'})
  sheet.getColumn(5).numFmt='0.00'
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([await book.xlsx.writeBuffer()],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}))
  link.download='SPL-sales.xlsx';link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),5000)
}
el('choose').onclick=el('replace').onclick=()=>el('file').click()
el('branch').onchange=el('period').onchange=render
el('file').onchange=async event=>{
  const file=event.target.files[0]
  if(!file)return
  event.target.value=''
  put('notice','กำลังอ่านไฟล์…')
  window.scrollTo(0,0)
  try{
    if(file.size>10485760)throw Error('ไฟล์ต้องไม่เกิน 10 MB')
    const bytes=await file.arrayBuffer()
    let grid
    if(/\.csv$/i.test(file.name))grid=csv(new TextDecoder('utf8',{fatal:true}).decode(bytes))
    else if(/\.xlsx$/i.test(file.name)){
      const book=await excel()
      await book.xlsx.load(bytes)
      const sheet=book.worksheets[0]
      if(!sheet||sheet.rowCount>50001)throw Error('ตรวจสอบจำนวนแถวในชีตแรก')
      grid=[]
      sheet.eachRow((row,n)=>{grid[n-1]=row.values.slice(1)})
    }else throw Error('เลือกไฟล์ .xlsx หรือ .csv')
    show(parse(grid),file.name)
  }catch(e){put('notice',/[ก-๙]/.test(e.message)?e.message:'อ่านไฟล์ไม่ได้ ตรวจสอบรูปแบบ Excel หรือ CSV UTF-8')}
}
el('close').onclick=()=>location.reload()
el('sample').onclick=()=>show(parse([headers,
  ['0001','VIP','2026-01-04','รองเท้าวิ่ง',2590,'สยาม'],
  ['0002','สมาชิก','2026-01-11','เสื้อกีฬา',750,'บางนา'],
  ['0001','VIP','2026-02-07','ถุงเท้า',180,'สยาม'],
  ['0003','สมาชิก','2026-02-10','เสื้อกีฬา',750,'บางนา']
]),'ข้อมูลตัวอย่าง · 2 สาขา')
