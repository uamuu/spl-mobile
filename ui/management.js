'use strict'
const BranchPanel=(()=>{
  const labels={active:'เปิดใช้งาน',inactive:'ปิดใช้งาน',deleted:'ถังขยะ',purge:'ลบถาวร'}
  let filter='',query=''
  function node(tag,text,parent){
    const n=document.createElement(tag)
    n.textContent=text
    parent.append(n)
    return n
  }
  function render(root,admin){
    const toolbar=node('section','',root)
    toolbar.className='branch-tools'
    const search=node('input','',toolbar)
    search.placeholder='ค้นหาชื่อหรือรหัสสาขา'
    search.value=query
    const select=node('select','',toolbar)
    select.setAttribute('aria-label','สถานะสาขา')
    select.add(new Option('ทุกสถานะ ยกเว้นถังขยะ',''))
    for(const key of (admin?['active','inactive','deleted']:['active','inactive']))select.add(new Option(labels[key],key))
    if(!admin&&filter==='deleted')filter=''
    select.value=filter
    const summary=node('p','',toolbar)
    const group=node('section','',root)
    const chosen=new Set()
    const info=b=>b.name+' · '+b.members+' ลูกค้า · '+b.links+' รายการ · '+fmt(b.sales/100)+' บาท'
    async function change(items,status){
      const title=status==='deleted'?'ย้ายไปถังขยะ':labels[status]
      if(!confirm(title+' '+items.length+' สาขา?\n'+items.map(info).join('\n')+'\nยอดในรายการนี้รวมทุกช่วงเวลา ประวัติซื้อจะยังอยู่'))return
      try{
        await api('branches/status',{ids:items.map(b=>b.id),status})
        if(items.some(b=>String(b.id)===branch.value))branch.value='all'
        if(status==='deleted')tierFilter.value=''
        await refresh()
        put('store-notice',title+'แล้ว')
      }catch(e){put('store-notice',e.message==='linked'?'มีรายการเชื่อมโยง ลบถาวรไม่ได้':'บันทึกไม่ได้ กรุณาโหลดข้อมูลใหม่')}
    }
    const bulk=node('button','ย้ายที่เลือกไปถังขยะ',toolbar)
    bulk.hidden=!admin
    bulk.onclick=()=>change(data.branches.filter(b=>chosen.has(b.id)),'deleted')
    function update(){
      bulk.disabled=!chosen.size
      bulk.textContent='ย้ายที่เลือกไปถังขยะ ('+chosen.size+')'
    }
    function draw(){
      chosen.clear()
      update()
      group.replaceChildren()
      bulk.hidden=!admin||filter==='deleted'
      const source=filter==='deleted'?data.trashBranches:data.branches
      const matches=source.filter(b=>(filter?b.status===filter:b.status!=='deleted')&&
        [b.name,b.code||''].some(v=>v.toLowerCase().includes(query.trim().toLowerCase())))
      summary.textContent=matches.length+' สาขา · ยอดรวมทุกช่วงเวลาจากไฟล์ที่เปิดใช้'
      for(const b of matches){
        const row=node('article','',group)
        row.className='branch-tools'
        const label=node('label','',row)
        if(admin&&b.status!=='deleted'){
          const box=node('input','',label)
          box.type='checkbox'
          box.onchange=()=>{if(box.checked)chosen.add(b.id);else chosen.delete(b.id);update()}
        }
        label.append((b.code?b.code+' · ':'')+info(b)+' · '+labels[b.status])
        if(!admin)continue
        if(b.status!=='deleted'){
          node('button','แก้ไข',row).onclick=()=>{
            el('edit-branch').value=String(b.id)
            el('edit-branch').onchange()
            el('branch-name').focus()
          }
        }
        const target=b.status==='active'?'inactive':'active'
        node('button',b.status==='deleted'?'กู้คืน':labels[target],row).onclick=()=>change([b],target)
        if(b.status==='deleted'&&!b.links)node('button','ลบถาวร',row).onclick=()=>change([b],'purge')
      }
    }
    search.oninput=()=>{query=search.value;draw()}
    select.onchange=()=>{filter=select.value;draw()}
    draw()
    if(admin){
      const events=node('details','',root)
      node('summary','ประวัติการทำรายการล่าสุด',events)
      const history=node('ol','',events)
      events.ontoggle=async()=>{
        if(!events.open)return
        try{
          const list=await api('events',{})
          history.replaceChildren()
          for(const e of list)node('li',[new Date(e.stamp).toLocaleString('th-TH'),e.username,e.action,e.detail].join(' · '),history)
        }catch{history.textContent='เปิดประวัติไม่ได้'}
      }
    }
  }
  return {render}
})()
