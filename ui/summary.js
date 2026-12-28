'use strict'
function salesOutlook(daily){
  if(!daily.length)return null
  const last=Date.parse(daily.at(-1).day)
  const window=daily.filter(r=>last-Date.parse(r.day)<28*86400000)
  if(window.length!==28)return null
  return window.reduce((s,r)=>s+Math.round(r.amount*100),0)/400
}
function reportOptions(groups){
  const {customers,ranking,daily,tiers,categories,summary}=data
  const n=customers.reduce((s,x)=>s+x.orders,0)
  const outlook=salesOutlook(daily)
  const dateRange=daily.length?daily[0].day+' – '+daily.at(-1).day:'ไม่มีรายการ'
  const metadata=[dateRange,branch.selectedOptions[0].text,period.selectedOptions[0].text,tierFilter.selectedOptions[0].text,
    'จัดทำ '+new Date().toLocaleDateString('th-TH')].join(' · ')
  const info=n?dateRange+' · ยอดขาย ฿'+fmt(summary.revenue)+' จาก '+fmt(n)+' รายการ · ลูกค้า '+fmt(customers.length)+' ราย':'ไม่มีรายการตามตัวกรองนี้'
  put('local-summary',info)
  put('local-answer','')
  put('gemini-answer','')
  put('gemini-source','')
  el('gemini-save').hidden=true
  el('ask-local').onsubmit=event=>{
    event.preventDefault()
    const q=el('local-question').value.toLowerCase()
    let answer='ลองถามเรื่องยอดขาย สินค้า สาขา ลูกค้าซื้อซ้ำ หรือโปรโมชั่น'
    if(!n)answer=info
    else if(/สาขา|branch/.test(q))answer=ranking.map(row=>Object.values(row)).slice(0,5).map(([name,,amount])=>name+' ฿'+fmt(amount)).join(' · ')
    else if(/โปร|promo|rfm/.test(q))answer=groups.map(g=>g.name+' ('+g.count+' ราย) '+g.action).join(' · ')
    else if(/ลูกค้า|ซื้อซ้ำ|customer/.test(q))answer='ซื้ออย่างน้อยสองวัน '+customers.filter(c=>c.days>1).length+' จาก '+customers.length+' ราย · ไม่ซื้ออย่างน้อย 90 วันนับถึงวันขายล่าสุด '+customers.filter(c=>c.lag>=90).length+' ราย'
    else if(/สินค้า|product/.test(q))answer='ยอดสูงสุด '+Object.values(categories[0])[0]+' ฿'+fmt(Object.values(categories[0])[2])
    else if(/พยากรณ์|forecast/.test(q))answer=el('outlook').textContent
    else if(/ยอด|ขาย|sale/.test(q))answer=info
    put('local-answer',answer)
  }
  const reports=[
    ['ยอดขายตามสาขา',['สาขา','ลูกค้า','ยอดขาย (บาท)','จำนวนรายการ'],ranking.map(Object.values)],
    ['ระดับสมาชิก',['ระดับสมาชิก','จำนวนลูกค้า'],tiers.map(t=>[t.label,t.value])],
    ['กลุ่มลูกค้าและโปรโมชั่น',['กลุ่ม','ลูกค้า','ยอดซื้อ (บาท)','เกณฑ์','ข้อเสนอ'],groups.map(g=>[g.name,g.count,g.amount,g.rule,g.action])],
    ['พฤติกรรมการซื้อ (RFM)',['ไอดี','ประเภท','วันจากครั้งล่าสุด','วันซื้อ','ยอดรวม (บาท)','กลุ่ม'],customers.map(c=>[c.code,c.tier,c.lag,c.days,c.spend,c.group])],
    ['สินค้า',['สินค้า','ลูกค้า','ยอดขาย (บาท)','รายการ'],categories.map(Object.values)],
    ['ยอดขายรายวัน',['วันที่','ยอดขาย (บาท)'],daily.map(r=>[r.day,r.amount])]
  ]
  const pick=el('report-kind')
  if(!pick.options.length)reports.forEach(([title],i)=>pick.add(new Option(title,i)))
  put('report-range',metadata)
  put('sales-average',n?'เฉลี่ย ฿'+fmt(summary.revenue/n)+' ต่อรายการ · '+fmt(n)+' รายการ':'ยังไม่มีรายการขาย')
  put('outlook',outlook===null?'ยังพยากรณ์ไม่ได้ ต้องมีรายการครบ 28 วันติดต่อกัน':'ประมาณยอด 7 วันถัดจาก '+daily.at(-1).day+' ฿'+fmt(outlook)+' จากยอด 28 วันล่าสุดหาร 4 ยังไม่รวมฤดูกาลและผลโปรโมชั่น')
  pick.onchange=()=>{
    const [title,head,rows]=reports[+pick.value]
    table('report',head,rows.slice(0,200))
    put('report-limit',rows.length>200?'แสดง 200 แถวแรกจาก '+fmt(rows.length)+' แถว ส่งออกเพื่อดูทั้งหมด':'')
    const workbook=[[title],[metadata],head,...rows]
    el('report-csv').onclick=()=>{
      const encoded=workbook.map(row=>row.map(value=>{
        const s=String(value)
        return '"'+(/^[\s]*[=+@-]/.test(s)?"'":"")+s.replaceAll('"','""')+'"'
      }).join(',')).join('\r\n')
      download(new Blob(['\ufeff',encoded],{type:'text/csv'}),'csv')
    }
    el('report-print').onclick=()=>{
      table('report',head,rows)
      try{window.print()}finally{table('report',head,rows.slice(0,200))}
    }
    el('report-xlsx').hidden=typeof Sheet==='undefined'
    el('report-xlsx').onclick=async()=>{
      try{
        const book=await Sheet.excel(),page=book.addWorksheet('SPL')
        page.addRows(workbook)
        page.columns.forEach(c=>c.width=28)
        page.getRow(3).font={bold:true}
        download(new Blob([await book.xlsx.writeBuffer()]),'xlsx')
      }catch{put('report-limit','สร้าง Excel ไม่สำเร็จ กรุณาลอง CSV')}
    }
    function download(blob,ext){
      const a=document.createElement('a')
      a.href=URL.createObjectURL(blob)
      a.download='SPL-'+title+'-'+new Date().toISOString().slice(0,10)+'.'+ext
      a.click()
      setTimeout(()=>URL.revokeObjectURL(a.href),5000)
    }
  }
  pick.onchange()
}
