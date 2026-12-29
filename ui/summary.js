'use strict'
function salesOutlook(daily){
  if(!daily.length)return null
  const last=Date.parse(daily.at(-1).day)
  const window=daily.filter(r=>last-Date.parse(r.day)<28*86400000)
  if(window.length!==28)return null
  return window.reduce((s,r)=>s+Math.round(r.amount*100),0)/400
}
// Deterministic farthest-first seeds. Log scaling reduces the effect of large baskets.
function clusterRFM(list){
  if(list.length<15)return []
  const points=list.map(c=>[c.lag,c.days,c.spend].map(x=>Math.log1p(x)))
  if(points.some(p=>p.some(x=>!Number.isFinite(x))))return []
  for(let j=0;j<3;j++){
    const mean=points.reduce((s,p)=>s+p[j],0)/points.length
    const sd=Math.sqrt(points.reduce((s,p)=>s+(p[j]-mean)**2,0)/points.length)||1
    for(const p of points)p[j]=(p[j]-mean)/sd
  }
  const dist=(a,b)=>(a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2
  const centers=[points.reduce((a,b)=>a[2]>=b[2]?a:b)]
  while(centers.length<3){
    let high=1e-10,best=null
    for(const p of points){
      const d=Math.min(...centers.map(c=>dist(c,p)))
      if(d>high){high=d;best=p}
    }
    if(!best)return []
    centers.push(best)
  }
  const labels=new Int8Array(list.length).fill(-1)
  for(let step=0;step<40;step++){
    let changed=false
    const sums=centers.map(()=>[0,0,0,0])
    points.forEach((p,i)=>{
      let k=0
      for(let j=1;j<3;j++)if(dist(p,centers[j])<dist(p,centers[k]))k=j
      if(labels[i]!==k)changed=true
      labels[i]=k
      for(let j=0;j<3;j++)sums[k][j]+=p[j]
      sums[k][3]++
    })
    if(sums.some(s=>!s[3]))return []
    sums.forEach((s,k)=>centers[k]=s.slice(0,3).map(x=>x/s[3]))
    if(!changed)break
  }
  const groups=centers.map(()=>({n:0,days:0,lag:0,cents:0}))
  list.forEach((c,i)=>{
    const g=groups[labels[i]]
    g.n++;g.days+=c.days;g.lag+=c.lag;g.cents+=Math.round(c.spend*100)
  })
  return groups.sort((a,b)=>b.cents/b.n-a.cents/a.n).map((g,i)=>[
    String.fromCharCode(65+i),g.n,Math.round(g.lag/g.n*10)/10,Math.round(g.days/g.n*10)/10,
    Math.round(g.cents/g.n)/100,g.cents/100,
    g.lag/g.n>=90?'ทดลองชวนกลับมาซื้อ':g.days/g.n<2?'ทดลองคูปองซื้อครั้งถัดไป':'ทดลองสิทธิ์สำหรับผู้ซื้อซ้ำ'
  ])
}
function reportOptions(groups){
  const {customers,ranking,daily,tiers,categories,summary}=data
  const n=customers.reduce((s,x)=>s+x.orders,0)
  const outlook=salesOutlook(daily)
  const clusters=clusterRFM(customers)
  const columns=['กลุ่ม','ลูกค้า','วันจากครั้งล่าสุดเฉลี่ย','วันซื้อเฉลี่ย','ยอดเฉลี่ยต่อคน (บาท)','รวม (บาท)','ข้อเสนอสำหรับทดลอง']
  put('cluster-note',clusters.length?'จัดกลุ่มใหม่ตามตัวกรองด้วย RFM ปรับสเกลแบบลอการิทึมและมาตรฐาน เรียงกลุ่มตามยอดเฉลี่ยต่อคนจากมากไปน้อย ข้อเสนอใช้ค่าเฉลี่ยของกลุ่ม':'ต้องมีลูกค้าอย่างน้อย 15 รายและพฤติกรรมต่างกันอย่างน้อย 3 รูปแบบ ลองขยายช่วงเวลาหรือเลือกทุกสาขา')
  table('clusters',columns,clusters)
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
    else if(/กลุ่ม|cluster|k-means/.test(q))answer=clusters.length?clusters.map(([group,count,,,,,plan])=>group+' · '+count+' ราย '+plan).join(' / '):el('cluster-note').textContent
    else if(/สาขา|branch/.test(q))answer=ranking.map(row=>Object.values(row)).slice(0,5).map(([name,,amount])=>name+' ฿'+fmt(amount)).join(' · ')
    else if(/โปร|promo|rfm/.test(q))answer=groups.map(g=>g.name+' ('+g.count+' ราย) '+g.action).join(' · ')
    else if(/ลูกค้า|ซื้อซ้ำ|customer/.test(q))answer='ซื้ออย่างน้อยสองวัน '+customers.filter(c=>c.days>1).length+' จาก '+customers.length+' ราย · ไม่ซื้ออย่างน้อย 90 วันนับถึงวันขายล่าสุด '+customers.filter(c=>c.lag>=90).length+' ราย'
    else if(/สินค้า|product/.test(q))answer='ยอดสูงสุด '+Object.values(categories[0])[0]+' ฿'+fmt(Object.values(categories[0])[2])
    else if(/พยากรณ์|forecast/.test(q))answer=el('outlook').textContent
    else if(/ยอด|ขาย|sale/.test(q))answer=info
    const output=el('local-answer')
    output.replaceChildren()
    for(const message of answer.split(' · ')){
      const item=document.createElement('span')
      item.textContent=message
      output.append(item)
    }
  }
  const reports=[
    ['ยอดขายตามสาขา',['สาขา','ลูกค้า','ยอดขาย (บาท)','จำนวนรายการ'],ranking.map(Object.values)],
    ['ระดับสมาชิก',['ระดับสมาชิก','จำนวนลูกค้า'],tiers.map(t=>[t.label,t.value])],
    ['กลุ่มลูกค้าและโปรโมชั่น',['กลุ่ม','ลูกค้า','ยอดซื้อ (บาท)','เกณฑ์','ข้อเสนอ'],groups.map(g=>[g.name,g.count,g.amount,g.rule,g.action])],
    ['พฤติกรรมการซื้อ (RFM)',['ไอดี','ประเภท','วันจากครั้งล่าสุด','วันซื้อ','ยอดรวม (บาท)','กลุ่ม'],customers.map(c=>[c.code,c.tier,c.lag,c.days,c.spend,c.group])],
    ['สินค้า',['สินค้า','ลูกค้า','ยอดขาย (บาท)','รายการ'],categories.map(Object.values)],
    ['ยอดขายรายวัน',['วันที่','ยอดขาย (บาท)'],daily.map(r=>[r.day,r.amount])],
    ['กลุ่มจาก K-means',columns,clusters]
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

function insightCards({text,metrics,title,stamp,labels,names=[],comparison},remember=true){
  const node=(tag,content,cls)=>{
    const item=document.createElement(tag)
    if(cls)item.className=cls
    item.textContent=content
    return item
  }
  const answer=el('gemini-answer'),source=el('gemini-source')
  const caption=title+' · '+(comparison?'A '+names[0]+' เทียบกับ B '+names[1]:names[0]||'ทุกสาขา')
  answer.replaceChildren(node('h3',caption),node('small',stamp+' · ตรวจสอบคำแนะนำก่อนใช้'))
  const grid=node('div','','explain-grid')
  const clean=text.replace(/\*\*/g,'').trim()
  const sections=clean.split(/(?=(?:ข้อเท็จจริง|ข้อค้นพบ|คำแนะนำ|ข้อเสนอแนะ)\s*[:：\n])/).filter(x=>x.trim())
  for(const part of sections){
    const match=part.trim().match(/^(ข้อเท็จจริง|ข้อค้นพบ|คำแนะนำ|ข้อเสนอแนะ)\s*[:：\n]\s*/)
    const heading=match?.[1]||'สรุปจาก Gemini'
    const body=part.trim().slice(match?.[0].length||0)
    if(!body)continue
    const card=node('button','','explain-card')
    const top=node('span',heading,'ai-kicker')
    const icon=node('i','')
    icon.dataset.lucide=/แนะนำ|เสนอ/.test(heading)?'target':'chart-no-axes-combined'
    top.prepend(icon)
    card.append(top,node('span',body,'ai-body'),node('small','อ่านแบบขยาย ↗'))
    card.setAttribute('aria-haspopup','dialog')
    card.onclick=()=>{
      const dialog=el('ai-detail')
      el('ai-title').textContent=heading
      dialog.querySelector('p').textContent=body
      card.setAttribute('aria-expanded','true')
      dialog.onclose=()=>card.setAttribute('aria-expanded','false')
      dialog.showModal()
    }
    let rect,frame
    card.onpointerenter=e=>{
      if(e.pointerType==='mouse'&&ThemeManager.animationsEnabled()&&matchMedia('(hover:hover)').matches)
        rect=card.getBoundingClientRect()
    }
    card.onpointermove=e=>{
      if(!rect)return
      cancelAnimationFrame(frame)
      frame=requestAnimationFrame(()=>{
        const x=Math.max(-1,Math.min(1,2*(e.clientX-rect.left)/rect.width-1))
        const y=Math.max(-1,Math.min(1,2*(e.clientY-rect.top)/rect.height-1))
        card.style.setProperty('--x',x)
        card.style.setProperty('--y',y)
      })
    }
    card.onpointercancel=card.onpointerleave=()=>{
      cancelAnimationFrame(frame)
      rect=null
      card.style.removeProperty('--x')
      card.style.removeProperty('--y')
    }
    grid.append(card)
  }
  answer.append(grid)
  const stats=node('dl','','ai-stats')
  for(const [key,value] of Object.entries(metrics)){
    if(!labels[key]||value==null||!Number.isFinite(Number(value)))continue
    const pair=node('div','')
    pair.append(node('dt',labels[key]),node('dd',Number(value).toLocaleString('th-TH')))
    stats.append(pair)
  }
  source.replaceChildren(node('h3','ตัวเลขที่ใช้วิเคราะห์'),stats,node('small','ทุกช่วงเวลา · ทุกสาขารวมถังขยะ · เฉพาะไฟล์ที่เปิดใช้'))
  if(names.length)source.lastChild.textContent='เฉพาะสาขาที่เลือก · ทุกช่วงเวลาจากไฟล์ที่เปิดใช้'+(comparison?' · ใช้วันขายล่าสุดร่วมกัน ลูกค้าอาจซื้อทั้งสองสาขา':'')
  if(comparison){
    const table=node('table','','ai-pair')
    const head=table.createTHead().insertRow()
    for(const name of ['ตัวชี้วัด','A · '+names[0],'B · '+names[1]])head.append(node('th',name))
    const body=table.createTBody()
    const pair=(label,a,b)=>{
      const row=body.insertRow()
      row.append(node('th',label),node('td',a),node('td',b))
    }
    for(const [key,label] of Object.entries(labels)){
      if(metrics[key]==null&&comparison[key]==null)continue
      const format=v=>v==null?'—':Number(v).toLocaleString('th-TH')
      pair(label,format(metrics[key]),format(comparison[key]))
    }
    const percent=m=>(100*m.repeatCustomers/m.customers).toFixed(1)+'%'
    pair('สัดส่วนซื้อซ้ำ',percent(metrics),percent(comparison))
    stats.replaceWith(table)
  }else if(metrics.customers>0&&metrics.repeatCustomers!=null){
    const rate=metrics.repeatCustomers/metrics.customers
    const line=node('div','ลูกค้าซื้อซ้ำ '+(100*rate).toFixed(1)+'%','ai-rate')
    const bar=node('div','')
    bar.style.width=(100*rate)+'%'
    line.append(bar)
    stats.after(line)
  }
  if(remember){
    const history=el('ai-history'),list=history.querySelector('div')
    history.hidden=false
    const entry=node('button',caption+' · '+stamp,'secondary-button')
    entry.onclick=()=>{
      insightCards({text,metrics,title,stamp,labels,names,comparison},false)
      el('gemini-save').hidden=false
    }
    list.prepend(entry)
    if(list.children.length>5)list.lastElementChild.remove()
  }
  const lines=comparison?Array.from(source.querySelectorAll('tr'),r=>Array.from(r.cells,c=>c.textContent).join(' | ')):Array.from(stats.children,n=>n.firstChild.textContent+' '+n.lastChild.textContent)
  answer.dataset.report=[caption,stamp,text,...lines,source.lastChild.textContent].join('\n')
  window.lucide?.createIcons({root:grid})
  if(answer.offsetWidth)answer.scrollIntoView({block:'start'})
}
