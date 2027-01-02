'use strict'
const Studio=(()=>{
  const $=id=>document.getElementById(id)
  const node=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text})
  const money=n=>'฿'+Number(n).toLocaleString('th-TH',{maximumFractionDigits:2})
  let turns=[],session=0,scope='',admin=false,version=0,artVersion=0
  const ids=()=>[$('ai-a'),$('ai-b')].filter(f=>f.value).map(f=>Number(f.value))
  function reset(){
    session++
    label()
    $('chat-past').hidden=true
    $('chat-past').replaceChildren()
    scope=key()
    turns=[]
    $('chat-log').replaceChildren()
    $('chat-state').textContent=''
    $('chat-allow').checked=false
    $('chat-text').value=''
    $('chat-send').disabled=false
  }
  let quotaRequest=0
  async function refreshQuota(){
    const request=++quotaRequest
    const remaining=await Workspace.remaining().catch(()=>null)
    if(request===quotaRequest)$('chat-quota').textContent=Number.isInteger(remaining)
      ?'โควตารวมวันนี้เหลือ '+remaining+' / 200 ครั้ง':'ตรวจโควตาไม่ได้ในขณะนี้'
  }
  if(Workspace.shared){
    $('app-screen').append($('chat-launch'),$('studio-chat'))
    $('chat-launch').hidden=false
    const branches=$('ai-a').closest('.scope-pair')
    $('studio-chat').onclose=()=>$('ai-scope-note').before(branches)
    $('chat-launch').onclick=()=>{
      $('chat-scope').append(branches)
      label()
      $('studio-chat').showModal()
      refreshQuota()
      $('chat-caption').focus()
    }
    $('chat-close').onclick=()=>$('studio-chat').close()
  }
  const dates=()=>[$('chat-from').value,$('chat-to').value]
  const key=()=>JSON.stringify([SalesChat.owner,ids(),dates()])
  const historyKey=()=>'spl-chat:'+SalesChat.owner
  const caption=()=>['ai-a','ai-b'].map($).filter(f=>f.value).map(f=>f.selectedOptions[0].textContent).join(' / ')||'ทุกสาขา'
  function label(){
    const [from,to]=dates()
    $('chat-caption').textContent=caption()+' · '+(from||to?(from||'เริ่มต้น')+' – '+(to||'ล่าสุด'):'ทุกช่วงเวลา')
  }
  function history(){
    try{return JSON.parse(sessionStorage.getItem(historyKey())||'[]')}catch{return []}
  }
  function remember(q,text){
    const entry=[new Date().toLocaleString('th-TH'),$('chat-caption').textContent,q,text].join('\n')
    try{sessionStorage.setItem(historyKey(),JSON.stringify([entry,...history()].slice(0,20)))}catch{}
    $('chat-past').hidden=true
    $('chat-past').replaceChildren()
  }
  $('chat-history').onclick=()=>{
    const past=$('chat-past')
    past.hidden=!past.hidden
    past.textContent=history().join('\n\n')||'ยังไม่มีประวัติในแท็บนี้'
  }
  $('chat-expand').onclick=e=>{
    const full=$('studio-chat').classList.toggle('full')
    e.currentTarget.setAttribute('aria-pressed',String(full))
    e.currentTarget.textContent=full?'ย่อหน้าต่าง':'เต็มจอ'
  }
  const report=()=>[$('chat-caption').textContent,$('chat-log').innerText].join('\n')
  $('chat-copy').onclick=async()=>{
    try{await navigator.clipboard.writeText(report());$('chat-state').textContent='คัดลอกบทสนทนาแล้ว'}
    catch{$('chat-state').textContent='คัดลอกไม่ได้ กรุณาเลือกดาวน์โหลด'}
  }
  $('chat-download').onclick=()=>{
    const link=document.createElement('a')
    link.href=URL.createObjectURL(new Blob(['\uFEFF',report()],{type:'text/plain;charset=utf-8'}))
    link.download='SPL-report.txt'
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),30000)
  }
  function display(q,result,local){
    const log=$('chat-log'),box=node('article','')
    box.append(node('strong',local?'SPL · คำนวณในเครื่อง':'Gemini'),node('div',result.text))
    if(result.table?.length){
      const table=node('table',''),head=table.createTHead().insertRow()
      head.append(node('th','สาขา'),node('th','ยอด'))
      if(result.compare)head.append(node('th','เปลี่ยนแปลง'))
      const body=table.createTBody()
      const max=Math.max(1,...result.table.map(row=>row[3]))
      for(const [name,value,change,size] of result.table){
        const row=body.insertRow(-1)
        const cell=row.insertCell()
        cell.append(node('span',name))
        const bar=node('span','')
        bar.className='chat-bar'
        bar.style.width=(size/max*100)+'%'
        cell.append(bar)
        row.insertCell().textContent=value
        if(change)row.insertCell().textContent=change
      }
      box.append(table)
    }
    log.append(node('p','คุณ · '+q),box)
    remember(q,box.innerText)
    $('chat-filters').open=false
    log.scrollTop=log.scrollHeight
    if($('chat-text').value.trim()===q)$('chat-text').value=''
    $('chat-state').textContent=local?'ตอบจากข้อมูลที่โหลดล่าสุด · ไม่ใช้โควตา':'ตรวจสอบตัวเลขก่อนใช้งาน'
  }
  $('chat-quick').onclick=e=>{
    if(e.target.tagName==='BUTTON'&&!$('chat-send').disabled){
      $('chat-text').value=e.target.textContent
      $('chat-form').requestSubmit()
    }
  }
  for(const field of ['chat-from','chat-to'])$(field).onchange=reset
  $('chat-clear').onclick=()=>{
    sessionStorage.removeItem(historyKey())
    reset()
    $('chat-state').textContent='ล้างแชตและประวัติในแท็บนี้แล้ว'
  }
  $('ai-a').closest('.scope-pair').addEventListener('change',reset)
  $('chat-form').onsubmit=async e=>{
    e.preventDefault()
    const q=$('chat-text').value.trim(),button=$('chat-send'),state=$('chat-state')
    if(!q||button.disabled)return
    if(/(@|https?:|(?:\d[ -]?){9}|Bearer |sb_secret_|AIza)/i.test(q)){
      state.textContent='กรุณาลบข้อมูลส่วนตัว ลิงก์ หรือรหัสลับก่อนถาม'
      return
    }
    if(scope!==key())return reset()
    const [from,to]=dates()
    if(from&&to&&from>to){
      $('chat-filters').open=true
      state.textContent='วันสิ้นสุดต้องไม่ก่อนวันเริ่มต้น'
      return
    }
    const result=SalesChat.answer(q,ids(),from,to)
    if(result)return display(q,result,true)
    if(!$('chat-allow').checked){
      state.textContent='คำถามนี้ต้องใช้ Gemini กรุณายืนยันก่อนส่ง หรือเลือกคำถามแนะนำฟรี'
      return
    }
    const token=session
    button.disabled=true
    state.textContent='กำลังวิเคราะห์…'
    try{
      const answer=await Workspace.chat([...turns,q],ids(),from||to?{from,to}:undefined)
      if(token!==session)return
      turns=[...turns,q,answer.slice(0,1200)].slice(-20)
      display(q,{text:answer},false)
    }catch(err){if(token===session)state.textContent=err.message}
    finally{if(token===session)button.disabled=false;refreshQuota()}
  }
  const statuses={planned:'วางแผน',active:'กำลังดำเนินการ',done:'เสร็จแล้ว',cancelled:'ยกเลิก'}
  function drawRecord(row){
    const plan=row.plan,card=node('article','')
    card.append(node('strong',plan.name+' · '+statuses[row.status]),node('p',plan.start+' – '+plan.finish),node('p',plan.summary))
    card.append(node('p','ใช้จริง '+row.redeemed+' สิทธิ์ · ยอดหลังลด '+money(row.sales)+' · ค่าใช้จ่าย '+money(row.cost)+(plan.budget!=null?' · งบคงเหลือ '+money(plan.budget-row.cost):'')))
    const art=node('button','สร้างโปสเตอร์')
    art.className='secondary-button'
    art.onclick=()=>{
      prepareArtwork(plan.name+' ลด '+plan.discount+'% ถึง '+plan.finish)
      $('poster-title').value=plan.name.slice(0,54)
      $('poster-sub').value='ลด '+plan.discount+'%  •  '+plan.start+' – '+plan.finish
      paint()
    }
    card.append(art)
    if(!admin)return card
    const details=node('details',''),form=node('form',''),fields=node('div','')
    fields.className='fields'
    details.append(node('summary','อัปเดตสถานะและผลจริง'),form)
    const controls={}
    for(const [key,title] of Object.entries({status:'สถานะ',redeemed:'จำนวนใช้สิทธิ์',sales:'ยอดขายหลังลด (บาท)',cost:'ค่าใช้จ่ายจริง (บาท)'})){
      const label=node('label',title)
      const field=controls[key]=document.createElement(key==='status'?'select':'input')
      if(key==='status')for(const [val,label] of Object.entries(statuses))field.add(new Option(label,val))
      else Object.assign(field,{type:'number',min:0,required:true,step:key==='redeemed'?1:0.01})
      field.value=row[key]
      label.append(field)
      fields.append(label)
    }
    const save=node('button','บันทึกผล'),notice=node('p','')
    save.className='primary-button'
    form.append(fields,save,notice)
    form.onsubmit=async e=>{
      e.preventDefault()
      if(save.disabled)return
      save.disabled=true
      try{
        const p={id:row.id,revision:row.revision}
        for(const [k,f] of Object.entries(controls))p[k]=k==='status'?f.value:Number(f.value)
        await Workspace.campaign('update',p)
        await load('บันทึกผลแล้ว')
      }catch{notice.textContent='บันทึกไม่ได้ โปรดโหลดรายการล่าสุดก่อนแก้อีกครั้ง'}
      finally{save.disabled=false}
    }
    card.append(details)
    return card
  }
  async function load(note=''){
    const token=++version
    const status=$('plan-status')
    status.textContent='กำลังโหลด…'
    try{
      const rows=await Workspace.campaign('list')
      if(token!==version)return
      $('plan-list').replaceChildren(...rows.map(drawRecord))
      status.textContent=note||('ทั้งหมด '+rows.length+' แคมเปญ')
    }catch{if(token===version)status.textContent='โหลดไม่ได้ กรุณาตรวจการเชื่อมต่อ'}
  }
  $('plan-refresh').onclick=()=>load()
  $('plan-create').onclick=async e=>{
    const button=e.currentTarget,notice=$('plan-note')
    const name=$('plan-name').value.trim(),start=$('plan-start').value,finish=$('plan-end').value
    if(!name||!start||!finish||finish<start||$('save-plan').disabled)return notice.textContent='ตรวจชื่อ ช่วงวันที่ และตัวเลขในแผน'
    const selected=id=>$(id).selectedOptions[0].textContent
    const budget=$('campaign-budget').value
    const discount=Number($('discount').value)
    const summary=['branch-filter','period-filter','tier-filter','audience'].map(selected).join(' · ')+'\nลด '+discount+'% · ใช้สิทธิ์ประมาณ '+$('rate').value+'% · ยอดต่อคน '+money($('basket').value)+'\n'+$('estimate').textContent
    button.disabled=true
    try{
      await Workspace.campaign('create',{name,start,finish,budget:budget===''?null:Number(budget),discount,summary})
      $('plan-name').value=''
      notice.textContent='บันทึกแล้ว ดูผลด้านล่างในส่วนติดตามแคมเปญ'
      await load()
    }catch{notice.textContent='ยังยืนยันการบันทึกไม่ได้ โหลดรายการล่าสุดก่อนลองซ้ำ'}
    finally{button.disabled=false}
  }
  function refresh(role){
    if(!Workspace.shared)return
    if(scope!==key())reset()
    admin=role==='admin'
    $('studio-save').hidden=!admin
    $('studio-list').hidden=false
    load()
  }
  const canvas=$('poster-image')
  function paint(){
    const [w,h]=[[1080,1080],[1080,1350],[1080,1920],[1920,1080]][$('art-format').selectedIndex]
    canvas.width=w
    canvas.height=h
    const c=canvas.getContext('2d')
    const [base,accent]=({navy:['#101e39','#ffc74d'],jade:['#063b39','#78efba'],plum:['#3a1747','#ff99bd']})[$('poster-theme').value]
    c.fillStyle=base
    c.fillRect(0,0,w,h)
    c.save()
    c.translate(w*.91,h*.16)
    c.rotate(-.38)
    for(let i=0;i<6;i++){
      c.strokeStyle=accent
      c.globalAlpha=.95-i*.15
      c.lineWidth=26
      c.beginPath()
      c.arc(0,0,136+i*53,0,Math.PI*2)
      c.stroke()
    }
    c.restore()
    c.fillStyle=accent
    c.font='bold 60px sans-serif'
    c.fillText('SPL.',76,117)
    c.fillRect(76,h*.39,110,12)
    function lines(value,y,size,color,n){
      c.fillStyle=color
      const words=[...new Intl.Segmenter('th',{granularity:'word'}).segment(value)].map(t=>t.segment)
      let rows
      do{
        c.font='bold '+size+'px Mitr, sans-serif'
        rows=['']
        for(const word of words){
          if(rows.at(-1)&&c.measureText(rows.at(-1)+word).width>w-160)rows.push('')
          rows[rows.length-1]+=word
        }
        if(rows.length<=n||size<=28)break
        size-=3
      }while(true)
      rows.forEach((line,i)=>c.fillText(line.trim(),76,y+i*size*1.33,w-160))
    }
    lines($('poster-title').value,h*.52,92,'white',2)
    lines($('poster-sub').value,h*.77,46,accent,3)
    c.fillStyle=accent
    c.fillRect(0,h-20,w,20)
  }
  for(const field of ['poster-title','poster-sub','poster-theme','art-format'])$(field).addEventListener('input',()=>{artVersion++;paint()})
  $('poster-download').onclick=()=>{
    paint()
    const a=document.createElement('a')
    a.download='SPL-promotion.png'
    a.href=canvas.toDataURL()
    a.click()
  }
  $('poster-ai').onclick=async e=>{
    const token=++artVersion,button=e.currentTarget,status=$('poster-status')
    button.disabled=true
    status.textContent='กำลังคิดพาดหัว…'
    try{
      const answer=await Workspace.chat(['คิดพาดหัวสั้นสำหรับโปสเตอร์ฟิตเนสชวนกลับมาช้อป ห้ามใส่ตัวเลข เงื่อนไข หรือยอดขาย ตอบบรรทัดเดียวรูปแบบ navy|พาดหัวไม่เกิน 45 ตัวอักษร เลือกสี navy jade หรือ plum'],[])
      if(token!==artVersion)return
      const match=answer.match(/(navy|jade|plum)\s*\|\s*([^\n|]+)/i)
      if(!match||/[0-9๐-๙%]/.test(match[2]))throw Error('รูปแบบไม่ตรง โปรดแก้พาดหัวเอง')
      $('poster-title').value=match[2].trim().slice(0,45)
      $('poster-theme').value=match[1].toLowerCase()
      paint()
      status.textContent='ตรวจข้อความและเงื่อนไขก่อนเผยแพร่'
    }catch(err){status.textContent=err.message}
    finally{button.disabled=false}
  }
  function poster(idea){
    artVersion++
    $('poster').hidden=false
    $('poster-ai').hidden=!Workspace.shared
    $('poster-title').value='พร้อมลุยรอบใหม่'
    $('poster-sub').value=idea.slice(0,94)
    $('poster-status').textContent=Workspace.shared?'ปุ่ม Gemini ใช้โควตาวิเคราะห์และส่งตัวเลขรวมทุกสาขา ไม่ส่งข้อความที่แก้บนภาพ':'ปรับข้อความแล้วดาวน์โหลดได้ทันที'
    paint()
    document.fonts.ready.then(paint)
  }
  return {refresh,poster}
})()
