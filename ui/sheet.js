'use strict'
const Sheet=(()=>{
const headers=['ไอดีลูกค้า','ประเภทลูกค้า','ช่วงที่ซื้อ','สินค้าที่ซื้อ','ราคา','สาขา']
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
  if(value instanceof Date)return value.toISOString().slice(0,19)
  const m=String(value).trim().match(/^(\d{1,4})[-/](\d\d?)[-/](\d{1,4})(?:[ T](?:[01]?\d|2[0-3]):[0-5]\d(?::[0-5]\d)?)?$/)
  if(!m)return ''
  let [,y,mth,d]=m
  if(d.length===4)[y,d]=[d,y]
  if(+y>=2400)y=String(+y-543)
  const iso=[y,mth.padStart(2,'0'),d.padStart(2,'0')].join('-')
  const t=new Date(iso)
  const match=String(value).trim().match(/[ T](\d\d?):(\d\d)(?::(\d\d))?$/)
  const clock=match?match[1].padStart(2,'0')+':'+match[2]+':'+(match[3]||'00'):'00:00:00'
  return +y>=1900&&+y<=2200&&!isNaN(t)&&t.toISOString().startsWith(iso)?iso+'T'+clock:''
}
function parse(grid){
  const first=(grid[0]||[]).map(v=>String(v).trim())
  const compact=first.join(',')==='Branch,Members,Revenue,Orders'
  if(compact)throw Error('ไฟล์สรุปสาขาไม่มีไอดีลูกค้า กรุณาเปิดด้วยหน้าอ่านรายงาน')
  const pos=headers.map(h=>first.indexOf(h))
  if(!compact&&pos.includes(-1))throw Error('หัวตารางไม่ครบ โปรดใช้แม่แบบ Excel หรือรายงาน CSV จาก SPL Members')
  if(grid.length>50001)throw Error('เปิดได้สูงสุด 50,000 รายการต่อไฟล์')
  const items=[]
  grid.slice(1).forEach((row,i)=>{
    if(!row.some(v=>String(v??'').trim()))return
    const fail=()=>{throw Error('ตรวจสอบข้อมูลแถวที่ '+(i+2))}
    const clean=v=>{
      if(String(v).length>200||v==null||typeof v==='object'||!String(v).trim())fail()
      return String(v).trim()
    }
    const price=v=>{
      const s=clean(v)
      if(!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(s))fail()
      const n=Math.round(Number(s.replaceAll(',',''))*100)
      if(!Number.isSafeInteger(n)||n>99999999999||Number(s.replaceAll(',','').split('.')[1]?.length||0)>2)fail()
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

  return items
}
function validate(grid){
  if(grid.length>50001)throw Error('เปิดได้สูงสุด 50,000 รายการต่อไฟล์')
  const valid=[],issues=[],sample=[]
  for(let i=1;i<grid.length;i++){
    const row=grid[i]
    const missing=headers.filter((_,j)=>!String(row[j]??'').trim())
    let reason=missing.length?'ขาด '+missing.join(' / '):!day(row[2])?'วันที่หรือเวลาไม่ถูกต้อง':''
    if(!reason)try{
      const [r]=parse([headers,row])
      valid.push([r.id,r.tier,r.date,r.item,r.amount,r.branch])
    }catch{reason='ตรวจสอบราคา ไอดี ความยาวข้อความ หรือสูตร Excel'}
    if(reason){
      issues.push([grid.lineNumbers[i-1],reason])
      if(sample.length<10)sample.push([grid.lineNumbers[i-1],reason,...row.map(v=>String(v??'').slice(0,200))])
    }
  }
  if(issues.length){
    const error=Error('ไม่บันทึกทั้งไฟล์ · พบ '+issues.length+' แถวที่ต้องแก้ เริ่มที่แถว '+issues[0][0]+' '+issues[0][1])
    error.issues=issues
    error.preview={headers:['แถว','สาเหตุ',...headers],sample}
    throw error
  }
  if(!valid.length)throw Error('ไม่มีรายการซื้อในไฟล์')
  return valid
}
async function excel(){
  if(!window.ExcelJS)await new Promise((ok,fail)=>{
    const script=document.createElement('script')
    script.src='vendor/exceljs.min.js';script.onload=ok;script.onerror=()=>fail(Error('โหลดเครื่องมือ Excel ไม่สำเร็จ'))
    document.head.append(script)
  })
  return new ExcelJS.Workbook()
}
async function template(event){
  event.preventDefault()
  const book=await excel(),sheet=book.addWorksheet('Sales')
  sheet.addRow(headers)
  sheet.columns.forEach(c=>{c.width=25;c.numFmt='@'})
  sheet.getColumn(5).numFmt='0.00'
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([await book.xlsx.writeBuffer()],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}))
  link.download='SPL-sales.xlsx';link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),5000)
}
async function read(file,replacements){
    if(file.size>10485760)throw Error('ไฟล์ต้องไม่เกิน 10 MB')
    const bytes=await file.arrayBuffer()
    let grid
    if(/\.csv$/i.test(file.name))grid=csv(new TextDecoder('utf8',{fatal:true}).decode(bytes))
    else if(/\.xlsx$/i.test(file.name)){
      const book=await excel()
      await book.xlsx.load(bytes)
      const names=book.worksheets.map(w=>w.name)
      const [index]=names.length>1?await Columns.choose('เลือกชีต',[{name:'ชีต',values:names,index:0}]):[0]
      const sheet=book.worksheets[index]
      if(!sheet||sheet.rowCount>50001)throw Error('ตรวจสอบจำนวนแถวในชีตนี้')
      grid=[]
      sheet.eachRow((row,n)=>{grid[n-1]=row.values.slice(1)})
    }else throw Error('เลือกไฟล์ .xlsx หรือ .csv')
    grid=await Columns.map(grid,headers,document.getElementById('manual-map').checked)
    if(replacements)for(const row of grid.slice(1))row[5]=replacements.get(String(row[5]).trim())??row[5]
    return validate(grid)
}
return {headers,read,template,excel}
})()
