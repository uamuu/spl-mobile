'use strict'
const Workspace=(()=>{
  const config=location.search.includes('personal=1')?null:window.SPL_CLOUD
  const cloud=config?.url?window.supabase.createClient(config.url,config.key,{auth:{storage:sessionStorage,storageKey:'spl-mobile-auth'}}):null
  const $=id=>document.getElementById(id)
  const error=n=>{throw new Error(String(n))}
  let local=null,setup=false,preview=null
  const demo=()=>[
    ['00001','VIP',9,'รองเท้าวิ่ง',249000,'สยาม'],['00002','สมาชิก',7,'เสื้อกีฬา',75000,'บางนา'],
    ['00001','VIP',1,'ถุงเท้า',18000,'สยาม'],['00003','สมาชิก',4,'เสื้อกีฬา',75000,'บางนา'],
    ['00001','VIP',3,'เสื้อกีฬา',75000,'บางนา'],['00004','สมาชิก',101,'หมวก',35000,'สยาม']
  ].map(([id,tier,ago,item,price,branch])=>[id,tier,new Date(Date.now()-ago*86400000).toISOString().slice(0,10)+'T12:00:00',item,price,branch])
  function group(map,key,id,cents){
    if(!map.has(key))map.set(key,{name:key,ids:new Set(),amount:0,orders:0})
    const value=map.get(key)
    value.ids.add(id);value.amount+=cents;value.orders++
  }
  function dashboard(state,query){
    const {branches,aliases,files,username,role}=state
    const selected=query.get('branch'),period=query.get('period')
    const example=!branches.length&&!files.length&&query.get('demo')!=='off'
    const list=example?[{id:1,name:'สยาม'},{id:2,name:'บางนา'}]:branches
    const names=new Map(list.map(b=>[b.id,b.name]))
    const start=period==='all'?'':new Date(Date.now()+25200000-(+period-1)*86400000).toISOString().slice(0,10)
    const stores=new Map(),items=new Map(),people=new Map(),daily=new Map(),months=new Map(),tiers=new Map(),ids=new Set()
    let revenue=0
    for(const file of example?[{entries:demo(),enabled:true}]:files){
      if(!file.enabled)continue
      for(const [code,tier,time,item,cents,source] of file.entries){
        ids.add(code)
        const key=example?list.find(b=>b.name===source).id:aliases[source.toLowerCase()]
        if(time<start||(selected!=='all'&&selected!==String(key)))continue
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
      tiers.set(p.tier,(tiers.get(p.tier)||0)+1)
      return {code:p.code,tier:p.tier,orders:p.orders,spend:p.cents/100,days:p.dates.size,last:p.last.slice(0,10)}
    }).sort((a,b)=>b.spend-a.spend)
    const ranked=map=>Array.from(map.values(),x=>({name:x.name,members:x.ids.size,amount:x.amount/100,orders:x.orders})).sort((a,b)=>b.amount-a.amount)
    return {username,role,imported:!example,branches:list,total:ids.size,customers,
      summary:{active:people.size,repeat:customers.filter(p=>p.days>1).length/(people.size||1),revenue:revenue/100},
      ranking:ranked(stores),categories:ranked(items),offers:[],
      daily:[...daily].sort().map(([day,n])=>({day,amount:n/100})),
      trend:[...months].sort().map(([label,n])=>({label,value:n/100})),
      tiers:Array.from(tiers,([label,value])=>({label,value}))}
  }
  async function rpc(op,payload={}){
    const result=await cloud.rpc('spl_api',{op,payload})
    if(result.error){
      const e=result.error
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
    if(path==='logout'){await cloud.auth.signOut({scope:'local'});return {}}
    const session=(await cloud.auth.getSession()).data.session
    if(!session)error(401)
    if(path==='password'){
      if(body.password.trim().length<12||body.password===body.current)error(400)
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
      return dashboard(state,new URLSearchParams(path.split('?')[1]))
    }
    if(path==='branches/rename'&&!body.imported)error(400)
    return rpc(!body&&path==='imports'?'history':!body&&path==='viewers'?'accounts':path,body)
  }
  function register(state,name){
    const key=name.toLowerCase()
    if(Object.hasOwn(state.aliases,key))return state.aliases[key]
    const id=state.branches.length+1
    state.branches.push({id,name})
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
      if(body.password.trim().length<12||body.password===body.current)error(400)
      await Vault.change(local,body.current,body.password)
      local=null;return {}
    }
    if(path==='viewers'){if(body)error(403);return []}
    if(path==='imports'&&!body)return local.state.files.map(({entries,...meta})=>meta).reverse()
    const state=structuredClone(local.state)
    let result={ok:true}
    if(path==='branches'){
      if(Object.hasOwn(state.aliases,body.name.toLowerCase()))error(409)
      result={id:register(state,body.name),name:body.name}
    }else if(path==='branches/rename'){
      const b=state.branches.find(b=>b.id===body.id)
      if(!b||b.name!==body.previous)error(412)
      const key=body.name.toLowerCase()
      if(Object.hasOwn(state.aliases,key)&&state.aliases[key]!==b.id)error(409)
      Object.defineProperty(state.aliases,key,{value:b.id,enumerable:true,writable:true,configurable:true})
      b.name=body.name
    }else if(path==='imports'){
      state.files.find(f=>f.batch===body.batch).enabled=body.enabled
    }else if(path==='import'){
      if(state.files.some(f=>f.batch===body.batch))error(409)
      const dates=body.rows.map(r=>r[2].slice(0,10)).sort()
      for(const r of body.rows)register(state,r[5])
      state.files.push({entries:body.rows,batch:body.batch,filename:body.name,actor:state.username,created:new Date().toISOString(),enabled:true,n:body.rows.length,first:dates[0],last:dates.at(-1),amount:body.rows.reduce((n,r)=>n+r[4],0)/100})
      result.saved=body.rows.length
    }else error(404)
    await Vault.save(local,state)
    return result
  }
  async function api(path,body){return cloud?cloudAPI(path,body):localAPI(path,body)}
  async function upload(file,confirm){
    if(confirm){
      if(!preview||preview.batch!==confirm)throw Error('เลือกไฟล์ใหม่อีกครั้ง')
      try{const result=await api('import',preview);preview=null;return result}
      catch(e){throw Error(e.message==='409'?'นำเข้ารายการชุดนี้แล้ว':'บันทึกไม่สำเร็จ ลองเข้าสู่ระบบใหม่และตรวจสอบขนาดไฟล์')}
    }
    preview=null
    const rows=await Sheet.read(file)
    const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(rows)))
    const batch=Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('')
    preview={rows,batch,name:file.name}
    return {headers:Sheet.headers,batch,count:rows.length,total:rows.reduce((s,r)=>s+r[4],0)/100,
      sample:rows.slice(0,10).map(([id,t,time,item,cents,b])=>[id,t,time.replace('T',' '),item,cents/100,b])}
  }
  async function init(){
    const first=!cloud&&!await Vault.exists()
    const note=cloud?'ใช้บัญชีที่ผู้ดูแลให้ไว้':first?'ยังไม่มีบัญชีในเบราว์เซอร์นี้ กรุณาสร้างบัญชีในเครื่องก่อนใช้งาน ข้อมูลยังไม่ซิงก์ข้ามอุปกรณ์':'บัญชีบนเครื่องนี้ · ยังไม่ซิงก์กับอุปกรณ์อื่น'
    $('cloud-note').textContent=note
    if(first){
      const action=$('setup-action')
      action.hidden=false
      action.onclick=()=>{
        setup=!setup
        $('login-error').textContent=''
        $('cloud-note').textContent=setup?'ตั้งรหัสผ่านอย่างน้อย 12 ตัว เก็บไฟล์ต้นฉบับไว้ด้วย เพราะหากล้างข้อมูลเว็บไซต์หรือลืมรหัสผ่าน จะกู้ข้อมูลในเครื่องไม่ได้':note
        $('login-action').textContent=setup?'สร้างบัญชีแล้วเข้าใช้งาน':'เข้าสู่ระบบ'
        $('password').autocomplete=setup?'new-password':'current-password'
        $('password').minLength=setup?12:1
        $('password').maxLength=128
        $('login-heading').textContent=setup?'สร้างบัญชีในเครื่อง':'เข้าสู่ระบบ'
        $('confirm-wrap').hidden=!setup
        $('confirm-password').required=setup
        action.textContent=setup?'กลับไปหน้าเข้าสู่ระบบ':'สร้างบัญชีในเครื่อง'
        $('username').focus()
      }
    }
    if(cloud){
      $('personal-mode').hidden=false
      $('username').placeholder='ชื่อผู้ใช้หรืออีเมล'
      $('connect-note').textContent='เชื่อมต่อฐานข้อมูลกลางแล้ว'
    }
    $('logout-extra').onclick=()=>$('logout-button').click()
    for(const link of document.querySelectorAll('[data-template]'))link.onclick=Sheet.template
  }
  return {api,upload,init,shared:!!cloud}
})()
