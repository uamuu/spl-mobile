'use strict'
const SalesChat=(()=>{
  let rows=[],names=new Map(),latest='',owner=''
  const fmt=n=>n.toLocaleString('th-TH',{maximumFractionDigits:2})
  const baht=c=>fmt(c/100)+' บาท'
  const iso=t=>new Date(t).toISOString().slice(0,10)
  const day=86400000
  function load({username,branches,files,aliases}){
    owner=username
    rows=[]
    latest=''
    names=new Map(branches.filter(b=>b.status!=='deleted').map(b=>[b.id,b.name]))
    for(const file of files)if(file.enabled){
      for(const [code,,time,,cents,source] of file.entries){
        const id=aliases[source.trim().toLowerCase()]
        if(id!=null&&!names.has(id))continue
        const date=time.slice(0,10)
        rows.push({id,code,date,cents})
        if(date>latest)latest=date
      }
    }
  }
  function answer(question,ids,from,to,today=iso(Date.now()+7*3600000)){
    const q=question.replace(/\s/g,'').toLowerCase()
    if(/แนะนำ|ทำไม|อย่างไร|ยังไง|ควร|วิเคราะห์|แผน|โปรโม|คาดการณ์|สินค้า|เฉลี่ย|กำไร|vip|สมาชิกใหม่|รายวัน|รายเดือน|ปีนี้|ปีที่แล้ว|สัปดาห์/.test(q))return
    const month=/เดือนนี้|เดือนก่อน|เดือนที่แล้ว/.test(q)
    const decline=/ลดลง|ตกมาก|ยอดตก/.test(q)
    const compare=decline||/เทียบเดือน|เทียบกับเดือน|เดือนนี้.*เดือน(ก่อน|ที่แล้ว)/.test(q)
    const inactive=/ไม่กลับ|หายไป|ไม่ซื้อ|ไม่เคลื่อนไหว/.test(q)
    const customers=inactive||/ลูกค้า|จำนวนสมาชิก/.test(q)
    const ranking=/สาขา|อันดับ|top|สูงสุด|มากที่สุด|ต่ำสุด/.test(q)||decline
    if(!customers&&!decline&&!/ยอดขาย|ยอดรวม|รายได้|ขายดี|อันดับ|ยอดเดือน|เดือนนี้เทียบ|top|ยอดสูงสุด|เทียบยอด/.test(q))return
    if(/ซื้อซ้ำ|ลูกค้าใหม่|กลุ่ม|ต่อคน|ต่อราย|เปอร์เซ็นต์|เติบโต|เพิ่มขึ้น|กี่ครั้ง|กี่รายการ|กี่สาขา/.test(q))return
    const mentioned=[...names].filter(([,name])=>{
      const term=name.replace(/\s/g,'').toLowerCase()
      return term.length>=2&&q.includes(term)
    })
    if(mentioned.length){
      if(ids.length&&mentioned.some(([id])=>!ids.includes(id)))
        return {text:'ชื่อสาขาในคำถามอยู่นอกตัวกรอง กรุณาเปลี่ยนสาขาก่อนถาม'}
      ids=mentioned.map(([id])=>id)
    }else if(/สาขา(?!ไหน|ใด|ที่|ยอด|ขาย|มาก|สูง|ต่ำ|ลูกค้า|ทั้งหมด|มี|$)/.test(q)&&!/อันดับ|top|ทุกสาขา/.test(q)){
      return {text:'กรุณาเลือกชื่อสาขาจากตัวกรอง แล้วกดคำถามแนะนำ'}
    }
    if(/\d{4}|ไตรมาส|มกราคม|กุมภาพันธ์|มีนาคม|เมษายน|พฤษภาคม|มิถุนายน|กรกฎาคม|สิงหาคม|กันยายน|ตุลาคม|พฤศจิกายน|ธันวาคม|\d+วัน/.test(q)&&!inactive)
      return {text:'กรุณาเลือกวันเริ่มและวันสิ้นสุดที่ตัวกรอง แล้วกดคำถามแนะนำ'}
    if(/วันนี้|เมื่อวาน/.test(q))from=to=q.includes('เมื่อวาน')?iso(Date.parse(today)-day):today
    if(compare&&!month&&!!from!==!!to)return {text:'กรุณาเลือกทั้งวันเริ่มต้นและวันสิ้นสุดเพื่อเทียบกับช่วงก่อนหน้า'}
    const start=today.slice(0,7)+'-01'
    const last=iso(Date.parse(start)-day)
    let before='',end=''
    if(month||compare&&!(from&&to)){
      from=start;to=today
      before=last.slice(0,7)+'-01';end=last
      if(!compare&&!q.includes('เดือนนี้')){from=before;to=end}
    }else if(compare){
      end=iso(Date.parse(from)-day)
      before=iso(Date.parse(from)-(Date.parse(to)-Date.parse(from)+day))
    }
    const period=(mentioned.length?mentioned.map(([,name])=>name).join(' / ')+' · ':'')+(from||'เริ่มต้น')+' – '+(to||'ล่าสุด')
    const empty=()=>({sales:0,people:new Map(),count:0})
    function add(g,r){
      g.sales+=r.cents
      g.count++
      if((g.people.get(r.code)||'')<r.date)g.people.set(r.code,r.date)
    }
    const total=[empty(),empty()],stores=new Map()
    for(const r of rows){
      if(ids.length&&!ids.includes(r.id))continue
      const i=(!from||r.date>=from)&&(!to||r.date<=to)?0:compare&&r.date>=before&&r.date<=end?1:-1
      if(i<0)continue
      if(!stores.has(r.id))stores.set(r.id,[empty(),empty()])
      add(stores.get(r.id)[i],r)
      add(total[i],r)
    }
    if(!total[0].count||compare&&!total[1].count)
      return {text:'ข้อมูลไม่เพียงพอสำหรับ '+period+(compare?' เทียบกับ '+before+' – '+end:'')+' · วันขายล่าสุดในระบบ '+(latest||'ไม่มี')}
    const measure=g=>inactive?[...g.people.values()].filter(d=>Date.parse(to||latest)-Date.parse(d)>=90*day).length:customers?g.people.size:g.sales
    const display=n=>customers?fmt(n)+' คน':baht(n)
    const delta=n=>(n>0?'+':'')+display(n)
    let text=period+'\n'+(inactive?'ลูกค้าที่ไม่ได้ซื้ออย่างน้อย 90 วัน ณ '+(to||latest):customers?'ลูกค้าไม่ซ้ำ':'ยอดขายรวม')+' '+display(measure(total[0]))
    if(compare)text+='\n'+before+' – '+end+' รวม '+display(measure(total[1]))+' · เปลี่ยนแปลง '+delta(measure(total[0])-measure(total[1]))
    let list=Array.from(stores,([id,[a,b]])=>({
      name:names.get(id)||'ไม่ระบุสาขา',value:measure(a),change:measure(a)-measure(b)
    }))
    if(decline)list=list.filter(x=>x.change<0)
    const key=decline?'change':'value'
    list.sort((a,b)=>(decline||/ต่ำสุด|น้อยสุด/.test(q)?1:-1)*(a[key]-b[key]))
    if(decline&&!list.length)text+='\nไม่พบสาขาที่ยอดลดลง'
    const limit=Number(q.match(/(?:top|อันดับ)(\d+)|(\d+)อันดับ/)?.slice(1).find(Boolean))||5
    const table=ranking||ids.length===2?list.slice(0,limit).map(x=>[x.name,display(x.value),compare?delta(x.change):'',Math.abs(x[key])]):[]
    if(table.length)text+='\n'+(decline?'เรียงตามยอดที่ลดลง':'แยกตามสาขา')+' · '+table.length+' สาขา'
    return {text,table,compare}
  }
  return {load,answer,get owner(){return owner}}
})()
if(typeof module!=='undefined')module.exports=SalesChat
