'use strict'
const Workspace=(()=>{
  const personal=new URLSearchParams(location.search).get('personal')==='1'
  const config=personal?null:window.SPL_CLOUD
  if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{})
  const cloud=config?.url?window.supabase.createClient(config.url,config.key,{auth:{storage:sessionStorage,storageKey:'spl-mobile-auth'}}):null
  const $=id=>document.getElementById(id)
  const error=n=>{throw new Error(String(n))}
  let local=null,setup=false,preview=null
  function group(map,key,id,cents){
    if(!map.has(key))map.set(key,{name:key,ids:new Set(),amount:0,orders:0})
    const value=map.get(key)
    value.ids.add(id);value.amount+=cents;value.orders++
  }
  function dashboard(state,query){
    const {branches,aliases,files,username,role}=state
    const selected=query.get('branch'),period=query.get('period')
    const list=branches.map(b=>({...b,status:b.status||'active',links:0,customers:new Set(),sales:0}))
    const index=new Map(list.map(b=>[b.id,b]))
    const names=new Map(list.map(b=>[b.id,b.name]))
    const start=period==='all'?'':new Date(Date.now()+25200000-(+period-1)*86400000).toISOString().slice(0,10)
    const stores=new Map(),items=new Map(),people=new Map(),daily=new Map(),months=new Map(),tiers=new Map(),ids=new Set()
    const overrides=new Map(Object.entries(state.membership||{}))
    const current=new Map()
    const target=query.get('tier')
    for(const file of files)if(file.enabled){
      for(const [code,tier,time,,,source] of file.entries){
        const key=aliases[source.trim().toLowerCase()]
        if(index.get(key)?.status==='deleted')continue
        if(time<start||(selected!=='all'&&selected!==String(key)))continue
        if(!current.has(code)||time>=current.get(code).time)current.set(code,{time,tier:overrides.get(code)||tier})
      }
    }
    const tierOptions=[...new Set(Array.from(current.values(),v=>v.tier))].sort()
    let revenue=0
    for(const file of files){
      for(const [code,tier,time,item,cents,source] of file.entries){
        const key=aliases[source.trim().toLowerCase()]
        const store=index.get(key)
        if(store){store.links++;store.sales+=cents;store.customers.add(code)}
        if(!file.enabled||store?.status==='deleted')continue
        ids.add(code)
        if(time<start||(selected!=='all'&&selected!==String(key)))continue
        if(target&&current.get(code)?.tier!==target)continue
        const day=time.slice(0,10),bucket=start?day:day.slice(0,7)
        daily.set(day,(daily.get(day)||0)+cents)
        months.set(bucket,(months.get(bucket)||0)+cents)
        group(stores,names.get(key)||source,code,cents)
        group(items,item,code,cents)
        if(!people.has(code))people.set(code,{code,tier,dates:new Set(),last:'',orders:0,cents:0})
        const p=people.get(code)
        p.orders++;p.cents+=cents;p.dates.add(day)
        if(time>=p.last){p.last=time;p.tier=tier}
        revenue+=cents
      }
    }
    const customers=Array.from(people.values(),p=>{
      const manual=overrides.get(p.code)||''
      p.tier=manual||p.tier
      tiers.set(p.tier,(tiers.get(p.tier)||0)+1)
      return {code:p.code,manual,tier:p.tier,orders:p.orders,spend:p.cents/100,days:p.dates.size,last:p.last.slice(0,10)}
    }).sort((a,b)=>b.spend-a.spend)
    const ranked=map=>Array.from(map.values(),x=>({name:x.name,members:x.ids.size,amount:x.amount/100,orders:x.orders})).sort((a,b)=>b.amount-a.amount)
    const inventory=list.map(({customers,...b})=>({...b,members:customers.size}))
    const visible=inventory.filter(b=>b.status!=='deleted')
    const trashBranches=role==='admin'?inventory.filter(b=>b.status==='deleted'):[]
    return {username,role,tierOptions,imported:true,aliases,branches:visible,trashBranches,total:ids.size,customers,
      summary:{active:people.size,repeat:customers.filter(p=>p.days>1).length/(people.size||1),revenue:revenue/100},
      ranking:ranked(stores),categories:ranked(items),offers:[],
      daily:[...daily].sort().map(([day,n])=>({day,amount:n/100})),
      trend:[...months].sort().map(([label,n])=>({label,value:n/100})),
      tiers:Array.from(tiers,([label,value])=>({label,value}))}
  }
  let activeRows=new Set()
  const rowKey=r=>JSON.stringify([r[0],r[2],r[3],r[4],r[5].trim().toLowerCase()])
  function indexFiles(files){
    const keys=new Set()
    for(const file of files)if(file.enabled)for(const row of file.entries)keys.add(rowKey(row))
    activeRows=keys
  }
  async function rpc(op,payload={}){
    const result=await cloud.rpc('spl_api',{op,payload})
    if(result.error){
      const e=result.error
      if(['inactive','linked'].includes(e.message))error(e.message)
      error(e.code==='23505'?409:e.code==='42501'||result.status===401?401:e.message==='stale'?412:400)
    }
    return result.data
  }
  async function cloudAPI(path,body){
    if(path==='login'){
      const login=body.username.trim().toLowerCase()
      const email=login.includes('@')?login:login+'@staff.spl.invalid'
      const {error:e}=await cloud.auth.signInWithPassword({email,password:body.password})
      if(e)error(e.status===429?429:401)
      const profile=await cloud.rpc('spl_account')
      if(!profile.data){await cloud.auth.signOut({scope:'local'});error(401)}
      return profile.data
    }
    if(path==='logout'){
      sessionStorage.removeItem('spl-chat:'+SalesChat.owner)
      await cloud.auth.signOut({scope:'local'})
      return {}
    }
    const session=(await cloud.auth.getSession()).data.session
    if(!session)error(401)
    if(path==='password'){
      if(body.password.trim().length<6||body.password===body.current)error(400)
      const login=await cloud.auth.signInWithPassword({email:session.user.email,password:body.current})
      if(login.error)error(403)
      if((await cloud.auth.updateUser({password:body.password})).error)error(400)
      await cloud.auth.signOut()
      return {}
    }
    if(path==='viewers'&&body?.password){
      const r=await cloud.functions.invoke('spl-viewer',{body})
      if(r.error)error(r.error.context?.status||400)
      return r.data
    }
    if(path.startsWith('dashboard?')){
      const state=await rpc('dashboard')
      state.files=[]
      for(const batch of state.batches){
        const entries=await rpc('rows',{batch})
        if(entries)state.files.push({entries,enabled:true})
      }
      indexFiles(state.files)
      SalesChat.load(state)
      return dashboard(state,new URLSearchParams(path.split('?')[1]))
    }
    if(path==='branches/rename'&&!body.imported)error(400)
    return rpc(!body&&path==='imports'?'history':!body&&path==='viewers'?'accounts':path,body)
  }
  function register(state,name){
    const key=name.toLowerCase()
    if(Object.hasOwn(state.aliases,key))return state.aliases[key]
    const id=state.nextBranch||state.branches.reduce((n,b)=>Math.max(n,b.id+1),1)
    state.nextBranch=id+1
    state.branches.push({id,name,status:'active'})
    Object.defineProperty(state.aliases,key,{value:id,writable:true,enumerable:true,configurable:true})
    return id
  }
  async function localAPI(path,body){
    if(path==='login'){
      local=await Vault.open(body.username.trim(),body.password,setup)
      setup=false
      return {}
    }
    if(path==='logout'){local=null;return {}}
    if(!local)error(401)
    if(path.startsWith('dashboard?'))return dashboard(local.state,new URLSearchParams(path.split('?')[1]))
    if(path==='password'){
      if(body.password.trim().length<6||body.password===body.current)error(400)
      await Vault.change(local,body.current,body.password)
      local=null;return {}
    }
    if(path==='viewers'){if(body)error(403);return []}
    if(path==='imports'&&!body)return local.state.files.map(({entries,...meta})=>meta).reverse()
    const state=structuredClone(local.state)
    let result={ok:true}
    if(path==='events')return state.events||[]
    const code=body.code?.trim().toUpperCase()||''
    if(['branches','branches/rename'].includes(path)&&code){
      if(!/^[A-Z0-9_-]{1,24}$/.test(code))error(400)
      if(state.branches.some(b=>b.id!==body.id&&b.code===code))error(409)
    }
    if(path==='membership'){
      const values=new Map(Object.entries(state.membership||{}))
      if(!state.files.some(f=>f.enabled&&f.entries.some(r=>r[0]===body.code)))error(404)
      if((values.get(body.code)||'')!==body.previous)error(412)
      if(!['','Gold','Platinum','Diamond'].includes(body.tier))error(400)
      if(body.tier)values.set(body.code,body.tier)
      else values.delete(body.code)
      state.membership=Object.fromEntries(values)
    }else if(path==='branches/status'){
      const targets=state.branches.filter(b=>body.ids.includes(b.id))
      if(!targets.length||targets.length!==body.ids.length)error(412)
      if(body.status==='purge'){
        if(targets.some(b=>b.status!=='deleted')||state.files.some(f=>f.entries.some(r=>body.ids.includes(state.aliases[r[5].trim().toLowerCase()]))))error('linked')
        state.branches=state.branches.filter(b=>!body.ids.includes(b.id))
        for(const k of Object.keys(state.aliases))if(body.ids.includes(state.aliases[k]))delete state.aliases[k]
      }else{
        if(!['active','inactive','deleted'].includes(body.status))error(400)
        for(const b of targets){
          if(b.status==='deleted'&&body.status!=='active')error(412)
          b.status=body.status
        }
      }
    }else if(path==='branches'){
      if(Object.hasOwn(state.aliases,body.name.toLowerCase()))error(409)
      result={id:register(state,body.name),name:body.name}
      state.branches.at(-1).code=code
    }else if(path==='branches/rename'){
      const b=state.branches.find(b=>b.id===body.id)
      if(!b||b.name!==body.previous)error(412)
      const key=body.name.toLowerCase()
      if(Object.hasOwn(state.aliases,key)&&state.aliases[key]!==b.id)error(409)
      Object.defineProperty(state.aliases,key,{value:b.id,enumerable:true,writable:true,configurable:true})
      b.name=body.name
      b.code=code
    }else if(path==='imports'){
      const f=state.files.find(file=>file.batch===body.batch)
      if(!f)error(412)
      switch(body.action||'toggle'){
        case 'trash':
          if(f.deleted||f.enabled!==body.previous)error(412)
          f.deleted=new Date().toISOString()
          f.wasEnabled=f.enabled
          f.enabled=false
          break
        case 'restore':
        case 'purge':
          if(!f.deleted||f.deleted!==body.deleted)error(412)
          if(body.action==='purge')state.files.splice(state.files.indexOf(f),1)
          else{f.enabled=f.wasEnabled;delete f.deleted;delete f.wasEnabled}
          break
        case 'toggle':
          if(f.deleted||typeof body.enabled!=='boolean')error(412)
          f.enabled=body.enabled
          break
        default:error(400)
      }
    }else if(path==='import'){
      const prior=state.files.find(f=>f.batch===body.batch)
      if(body.confirmUpload){
        const linked=new Set(body.rows.map(r=>state.aliases[r[5].trim().toLowerCase()]))
        for(const b of state.branches)if(linked.has(b.id)&&body.restoreIds.includes(b.id))b.status='active'
      }
      if(prior&&!body.confirmUpload)error(409)
      const dates=body.rows.map(r=>r[2].slice(0,10)).sort()
      const blocked=new Set(state.branches.filter(b=>b.status&&b.status!=='active').map(b=>b.id))
      for(const r of body.rows)if(blocked.has(register(state,r[5])))error('inactive')
      if(prior){
        Object.assign(prior,{enabled:true,deleted:null,wasEnabled:null})
        result={ok:true,saved:0,reused:true}
      }else{
      state.files.push({entries:body.rows,batch:body.batch,filename:body.name,actor:state.username,created:new Date().toISOString(),enabled:true,n:body.rows.length,first:dates[0],last:dates.at(-1),amount:body.rows.reduce((n,r)=>n+r[4],0)/100})
      result.saved=body.rows.length
      }
    }else error(404)
    state.events=[{stamp:new Date().toISOString(),username:state.username,action:body.action?path+'/'+body.action:path,detail:path==='membership'?body.code+' '+body.previous+' → '+body.tier:body.name||body.batch||body.status+' '+body.ids},...(state.events||[])].slice(0,100)
    await Vault.save(local,state)
    return result
  }
  async function api(path,body){return cloud?cloudAPI(path,body):localAPI(path,body)}
  async function upload(file,confirm,replacements){
    if(confirm){
      if(!preview||preview.batch!==confirm)throw Error('เลือกไฟล์ใหม่อีกครั้ง')
      try{const result=await api('import',preview);preview=null;return result}
      catch(e){if(e.message==='inactive')throw Error('มีสาขาที่ปิดหรืออยู่ในถังขยะ โปรดตรวจสอบก่อนนำเข้า');throw Error(e.message==='409'?'มีข้อมูลชุดนี้แล้ว ตรวจดูประวัติหรือถังขยะ':'บันทึกไม่สำเร็จ ลองเข้าสู่ระบบใหม่และตรวจสอบขนาดไฟล์')}
    }
    preview=null
    const rows=await Sheet.read(file,replacements)
    if(!cloud)indexFiles(local.state.files)
    const overlap=rows.filter(r=>activeRows.has(rowKey(r))).length
    const duplicates=rows.length-new Set(rows.map(r=>JSON.stringify(r))).size
    const stores=[...new Set(rows.map(r=>r[5]))]
    const closed=new Set(data.branches.concat(data.trashBranches).filter(b=>b.status!=='active').map(b=>b.id))
    const invalid=stores.filter(n=>closed.has(data.aliases[n.toLowerCase()]))
    const added=stores.filter(n=>!Object.hasOwn(data.aliases,n.toLowerCase()))
    const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(rows)))
    const batch=Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('')
    preview={rows,batch,name:file.name,confirmUpload:true,restoreIds:invalid.map(n=>data.aliases[n.toLowerCase()])}
    return {overlap,duplicates,invalid,added,headers:Sheet.headers,batch,count:rows.length,total:rows.reduce((s,r)=>s+r[4],0)/100,
      sample:rows.slice(0,10).map(([id,t,time,item,cents,b])=>[id,t,time.replace('T',' '),item,cents/100,b])}
  }
  async function init(){
    if(!personal&&window.SPL_CLOUD===undefined){
      $('personal-mode').hidden=false
      throw Error('offline')
    }
    const first=!cloud&&!await Vault.exists()
    const note=cloud?'ใช้บัญชีที่ผู้ดูแลให้ไว้':first?'ยังไม่มีบัญชีในเบราว์เซอร์นี้ กรุณาสร้างบัญชีในเครื่องก่อนใช้งาน ข้อมูลยังไม่ซิงก์ข้ามอุปกรณ์':'บัญชีบนเครื่องนี้ · ยังไม่ซิงก์กับอุปกรณ์อื่น'
    $('cloud-note').textContent=note
    if(first){
      const action=$('setup-action')
      action.hidden=false
      action.onclick=()=>{
        setup=!setup
        $('login-error').textContent=''
        $('cloud-note').textContent=setup?'ตั้งรหัสผ่านอย่างน้อย 6 ตัว เก็บไฟล์ต้นฉบับไว้ด้วย เพราะหากล้างข้อมูลเว็บไซต์หรือลืมรหัสผ่าน จะกู้ข้อมูลในเครื่องไม่ได้':note
        $('login-action').textContent=setup?'สร้างบัญชีแล้วเข้าใช้งาน':'เข้าสู่ระบบ'
        $('password').autocomplete=setup?'new-password':'current-password'
        $('password').minLength=setup?6:1
        $('password').maxLength=128
        $('login-heading').textContent=setup?'สร้างบัญชีในเครื่อง':'เข้าสู่ระบบ'
        $('confirm-wrap').hidden=!setup
        $('confirm-password').required=setup
        action.textContent=setup?'กลับไปหน้าเข้าสู่ระบบ':'สร้างบัญชีในเครื่อง'
        $('username').focus()
      }
    }
    if(!cloud){
      $('personal-backups').hidden=false
      $('backup-file').onclick=async()=>{
        try{
          const link=document.createElement('a')
          link.href=URL.createObjectURL(await Vault.backup(local))
          link.download='SPL-'+new Date().toISOString().slice(0,10)+'.spl'
          link.click()
          setTimeout(()=>URL.revokeObjectURL(link.href),5000)
        }catch{ $('backup-message').textContent='สร้างไฟล์ไม่ได้ กรุณาเข้าสู่ระบบใหม่' }
      }
      $('restore-file').onsubmit=async e=>{
        e.preventDefault()
        if(!confirm('แทนที่ข้อมูลทั้งหมดในเครื่องด้วยไฟล์สำรอง? บัญชีและรหัสปัจจุบันจะคงเดิม'))return
        try{
          await Vault.restore(local,$('backup-source').files[0],$('backup-secret').value)
          location.reload()
        }catch{ $('backup-message').textContent='กู้คืนไม่ได้ ตรวจสอบไฟล์และรหัสสำรอง' }
        finally{ $('backup-secret').value='' }
      }
    }
    if(cloud){
      $('personal-mode').hidden=false
      $('username').placeholder='ชื่อผู้ใช้หรืออีเมล'
      $('shared-export').onsubmit=async e=>{
        e.preventDefault()
        const form=e.currentTarget,submit=form.querySelector('button'),notice=$('export-result')
        const password=$('export-password').value
        if(password.trim().length<12||password!==$('export-repeat').value){
          notice.textContent='กรอกรหัสอย่างน้อย 12 ตัวให้ตรงกัน'
          return
        }
        submit.disabled=true
        notice.textContent='กำลังเข้ารหัสไฟล์…'
        try{
          const result=await cloud.rpc('spl_export')
          if(result.error)throw result.error
          const link=document.createElement('a')
          const blob=await Vault.seal(result.data,password)
          const restored=await Vault.inspect(blob,password)
          if(JSON.stringify(restored.files)!==JSON.stringify(result.data.files))throw Error()
          let count=0,cents=0
          for(const f of restored.files){
            const sum=f.entries.reduce((n,r)=>n+r[4],0)
            if(f.entries.length!==f.n||sum!==Math.round(f.amount*100))throw Error()
            if(f.enabled){count+=f.n;cents+=sum}
          }
          link.href=URL.createObjectURL(blob)
          link.download='SPL-shared-'+new Date().toISOString().slice(0,10)+'.spl'
          link.click()
          setTimeout(()=>URL.revokeObjectURL(link.href),5000)
          notice.textContent='สร้างไฟล์แล้ว ตรวจอ่านผ่าน · ข้อมูลที่เปิดใช้ '+count+' รายการ · ฿'+(cents/100).toLocaleString('th-TH')+' · เก็บรหัสแยกจากไฟล์'
        }catch(error){notice.textContent=error.message==='413'?'ไฟล์เกิน 128 MB':'สำรองไม่สำเร็จ โปรดตรวจสอบสิทธิ์และการเชื่อมต่อ'}
        finally{submit.disabled=false;form.reset()}
      }
      $('ai-local-note').hidden=true
      $('gemini-panel').hidden=false
      const button=$('gemini-request'),check=$('gemini-check'),topic=$('gemini-topic')
      const status=$('gemini-state'),answer=$('gemini-answer'),source=$('gemini-source'),save=$('gemini-save')
      const states={missing_key:'ยังไม่ได้ตั้งค่าคีย์ Gemini',disabled:'ผู้ดูแลยังไม่ได้เปิดใช้ Gemini',invalid_model:'ตรวจสอบชื่อโมเดล',configured:'ตั้งค่าแล้ว ยังไม่ได้ส่งคำขอไปยัง Gemini'}
      const labels={customers:'ลูกค้า',repeatCustomers:'ซื้อซ้ำ',inactive90Days:'ไม่ซื้อ 90 วัน',items:'รายการสินค้า',revenueBaht:'ยอดรวม (บาท)',branchCount:'สาขา',regularHighSpend:'กลุ่มรักษาฐานลูกค้า',recent28Baht:'ยอด 28 วันล่าสุด',previous28Baht:'ยอด 28 วันก่อนหน้า'}
      function clear(){
        save.hidden=true
        answer.textContent=source.textContent=''
      }
      topic.onchange=clear
      save.onclick=()=>{
        const link=document.createElement('a')
        link.href=URL.createObjectURL(new Blob([answer.dataset.report],{type:'text/plain;charset=utf-8'}))
        link.download='SPL-insight.txt'
        link.click()
        setTimeout(()=>URL.revokeObjectURL(link.href),3000)
      }
      async function request(kind){
        clear()
        if(!navigator.onLine){status.textContent='ต้องเชื่อมต่ออินเทอร์เน็ต';return}
        status.dataset.state='busy'
        answer.setAttribute('aria-busy',String(kind!=='status'))
        $('ai-history').inert=true
        $('ai-a').parentElement.parentElement.inert=true
        button.textContent='ขอคำอธิบายจาก Gemini'
        button.disabled=check.disabled=topic.disabled=true
        status.textContent=kind==='status'?'กำลังตรวจการตั้งค่า…':'กำลังขอสรุป…'
        try{
          const fields=[$('ai-a'),$('ai-b')].filter(field=>field.value)
          const branchIds=fields.map(field=>Number(field.value))
          const names=fields.map(field=>field.selectedOptions[0].textContent)
          const result=await cloud.functions.invoke('spl-insight',{body:branchIds.length&&kind!=='status'?{topic:kind,branchIds}:{topic:kind}})
          if(result.error)throw result.error
          if(kind==='status'){
            status.textContent=states[result.data.state]||'ตรวจสถานะไม่ได้'
            return
          }
          const {metrics,text,cached,comparison}=result.data
          if(branchIds.length&&(JSON.stringify(result.data.branchIds)!==JSON.stringify(branchIds)||!!comparison!==(branchIds.length===2)))throw Error()
          if(!metrics||!text)throw Error()
          status.textContent=(cached?'ผล Gemini ที่เก็บไว้ไม่เกิน 10 นาที':'ได้รับคำตอบจาก Gemini')+' · '+new Date().toLocaleString('th-TH')
          insightCards({text,metrics,names,comparison,title:topic.selectedOptions[0].textContent,stamp:status.textContent,labels})
          status.dataset.state='ready'
          save.hidden=false
        }catch(e){
          status.dataset.state='error'
          if(kind!=='status')button.textContent='ลองวิเคราะห์อีกครั้ง'
          const code=e.context?.status
          const state=code===503?(await e.context.json().catch(()=>({}))).state:null
          status.textContent=states[state]||({401:'โปรดเข้าสู่ระบบใหม่',403:'ไม่มีสิทธิ์ใช้งาน',404:'ยังไม่ติดตั้งฟังก์ชัน Gemini',422:kind==='trend'?'ต้องมีลูกค้าอย่างน้อย 5 รายในแต่ละขอบเขตที่เลือกและข้อมูลครบ 56 วันต่อเนื่อง':'ต้องมีลูกค้าอย่างน้อย 5 รายในแต่ละขอบเขตที่เลือก',424:'ตรวจสอบสิทธิ์คีย์ Gemini',529:'Gemini จำกัดการเรียกใช้งาน กรุณาลองใหม่ภายหลัง',429:'ถึงขีดจำกัดการใช้งาน'})[code]||'Gemini ยังไม่พร้อม ใช้ส่วนคำนวณในเครื่องได้'
        }finally{
          if(status.dataset.state==='busy')status.dataset.state='idle'
          answer.removeAttribute('aria-busy')
          $('ai-history').inert=false
          $('ai-a').parentElement.parentElement.inert=false
          button.disabled=check.disabled=topic.disabled=false
        }
      }
      check.onclick=()=>request('status')
      $('topic-question').oninput=e=>{
        const q=e.target.value.trim()
        const match=[[/โปร|ส่วนลด|งบ|แคมเปญ/,'promotion'],[/ยอดตก|แนวโน้ม|เดือน|เปลี่ยน|ลดลง|เพิ่มขึ้น/,'trend'],[/สาขา|เทียบ/,'branches'],[/กลุ่ม|rfm/i,'rfm'],[/ลูกค้า|ซื้อซ้ำ|หาย/,'customers'],[/ภาพรวม|ยอดขาย|สรุป/,'summary']].find(([re])=>re.test(q))
        if(match)topic.value=match[1]
        $('topic-match').textContent=match?'เลือกหัวข้อ '+topic.selectedOptions[0].textContent+' · ตรวจสาขาด้านบนก่อนขอคำอธิบาย':'เลือกหัวข้อเองได้ ข้อความที่พิมพ์จะไม่ส่งให้ Gemini'
      }
      button.onclick=()=>request(topic.value)
      $('connect-note').textContent='เชื่อมต่อฐานข้อมูลกลางแล้ว'
    }
    $('logout-extra').onclick=()=>$('logout-button').click()
    for(const link of document.querySelectorAll('[data-template]'))link.onclick=Sheet.template
  }
  let generation=0
  async function openLine(button,fileKey){
    button.disabled=true
    try{
      const url=new URL(location.href)
      if(fileKey){
        const {data,error}=await cloud.rpc('spl_line_prepare',{file_key:fileKey})
        if(error||!data)throw Error()
        url.searchParams.set('report',data)
      }else url.searchParams.delete('report')
      history.replaceState(null,'',url)
      if(location.hash==='#reports')lineReport()
      else $('open-reports').click()
      $('line-panel').scrollIntoView({block:'center'})
    }catch{alert('เปิดรายงานไม่ได้ โปรดตรวจว่าไฟล์ยังใช้งานอยู่')}
    finally{button.disabled=false}
  }
  async function lineReport(attempt=0){
    const current=++generation,send=$('line-send')
    send.classList.add('hidden')
    send.onclick=null
    $('line-latest').onclick=e=>openLine(e.currentTarget)
    const status=$('line-state'),download=$('line-excel'),check=$('line-check')
    const wanted=new URLSearchParams(location.search).get('report')
    const picker=$('line-history')
    picker.onchange=()=>{
      const url=new URL(location.href)
      if(picker.value)url.searchParams.set('report',picker.value)
      else url.searchParams.delete('report')
      history.replaceState(null,'',url)
      lineReport()
    }
    if(!attempt){
      picker.replaceChildren(new Option('ล่าสุด',''))
      cloud.rpc('spl_line_history').then(({data:jobs})=>{
        if(current!==generation||!Array.isArray(jobs))return
        for(const job of jobs){
          const state=({accepted:'LINE รับแล้ว',ready:'รอยืนยัน',failed:'จัดทำไม่สำเร็จ',uncertain:'ไม่ทราบผล',sending:'กำลังส่ง',unconfigured:'รอตั้งค่า'})[job.state]||'กำลังจัดทำ'
          const date=new Date(job.last_try||job.created).toLocaleString('th-TH')
          picker.add(new Option(job.filename+' · '+state+' · '+date,job.id))
        }
        picker.value=wanted||''
      }).catch(()=>{})
    }
    $('line-panel').classList.remove('hidden')
    check.onclick=()=>lineReport()
    check.disabled=true
    download.classList.add('hidden')
    $('line-description').textContent=''
    status.textContent='กำลังตรวจรายงาน…'
    try{
      const {data:record,error}=await cloud.rpc('spl_line_report',{wanted})
      if(current!==generation)return
      if(error)throw error
      if(!record){status.textContent=wanted?'ไม่พบรายงานหรือไฟล์ถูกปิดใช้งาน':'ยังไม่มีรายงานจากการอัปโหลดใหม่';return}
      const states={queued:'รอประมวลผล',processing:'กำลังจัดทำรายงาน',ready:'ยังไม่ส่ง · ตรวจข้อความก่อนส่งให้ผู้รับที่ตั้งไว้ 1 คน',sending:'กำลังส่ง กรุณาตรวจสถานะอีกครั้ง',uncertain:'ยังยืนยันผลไม่ได้ ตรวจ LINE ก่อนลองอีกครั้งใน 2 นาที',accepted:'LINE รับคำขอแล้ว',failed:'จัดทำไม่สำเร็จ เปิดจากประวัติไฟล์เพื่อลองใหม่',unconfigured:'เปิดจากประวัติไฟล์เพื่อสร้างรายงานใหม่'}
      if(['queued','processing','sending'].includes(record.state)&&attempt<30)setTimeout(()=>{
        if(generation===current&&location.hash==='#reports')lineReport(attempt+1)
      },2000)
      status.textContent=(record.filename||'')+' · '+new Date(record.created).toLocaleString('th-TH')+' · '+(states[record.state]||'ไม่ทราบสถานะ')
      const report=record.report
      if(!report)return
      $('line-description').textContent=report.message||report.heading+'\n'+report.summary
      if(report.message&&(record.state==='ready'||(record.retry&&['sending','uncertain'].includes(record.state)))){
        send.classList.remove('hidden')
        send.disabled=false
        send.onclick=async()=>{
          if(current!==generation||send.disabled||!confirm('ส่งรายงาน '+record.filename+' ให้ผู้รับ LINE ที่ตั้งไว้ 1 คนทันทีหรือไม่?'))return
          send.disabled=true
          status.textContent='กำลังส่ง…'
          try{
            const {error}=await cloud.functions.invoke('spl-line-confirm',{body:{id:record.id,confirm:true}})
            if(error)throw error
          }catch(e){
            if(current===generation)alert(e.context?.status===503?'ยังไม่ได้ตั้งค่า LINE':'ตรวจสอบสถานะก่อนลองอีกครั้ง')
          }finally{if(current===generation)lineReport()}
        }
      }
      download.classList.remove('hidden')
      download.onclick=async()=>{
        download.disabled=true
        try{
          const book=await Sheet.excel()
          const sheet=book.addWorksheet('รายสาขา')
          sheet.addRow(['รหัสในรายงาน','สาขา','จำนวนลูกค้า','รายการ','ยอดขาย (บาท)','ควรตรวจสอบ'])
          for(const s of report.stores)sheet.addRow([s.ref,s.name,s.customers,s.items,s.cents/100,s.alerts.join(' • ')])
          sheet.columns.forEach((col,i)=>col.width=[18,32,18,14,22,65][i])
          sheet.getColumn(5).numFmt='#,##0.00'
          sheet.getRow(1).font={bold:true}
          sheet.views=[{state:'frozen',ySplit:1}]
          const summary=book.addWorksheet('สรุป')
          summary.getColumn(1).width=95
          for(const text of [report.heading,report.summary])for(const line of text.split('\n'))summary.addRow([line])
          const a=document.createElement('a')
          a.download='SPL-report-'+record.created.slice(0,10)+'.xlsx'
          a.href=URL.createObjectURL(new Blob([await book.xlsx.writeBuffer()],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}))
          a.click()
          setTimeout(()=>URL.revokeObjectURL(a.href),5000)
        }catch{status.textContent='สร้าง Excel ไม่สำเร็จ กรุณาลองอีกครั้ง'}
        finally{download.disabled=false}
      }
    }catch{status.textContent='เปิดรายงานไม่ได้ ตรวจสอบสิทธิ์ผู้ดูแลและการเชื่อมต่อ'}
    finally{check.disabled=false}
  }
  async function campaign(op,p={}){
    const {data,error}=await cloud.rpc('spl_campaign',{op,p})
    if(error)throw Error(error.message)
    return data
  }
  async function chat(turns,branchIds,range){
    const {data,error}=await cloud.functions.invoke('spl-insight',{body:{topic:'chat',consent:true,turns,branchIds,range}})
    if(error||!data?.text)throw Error(({400:'ตรวจข้อความและลบข้อมูลส่วนตัวหรือลิงก์',422:'ต้องมีลูกค้าอย่างน้อย 5 รายต่อสาขาที่เลือก',529:'Gemini จำกัดการเรียกใช้งาน กรุณาลองใหม่ภายหลัง',429:'โควตาวันนี้เต็มแล้ว'})[error?.context?.status]||'ติดต่อ Gemini ไม่สำเร็จ กรุณาลองใหม่')
    return data.text
  }
  async function remaining(){
    const {data,error}=await cloud.rpc('spl_ai_remaining',{})
    return error?null:data
  }
  return {remaining,campaign,chat,api,upload,init,lineReport,openLine,shared:!!cloud}
})()
