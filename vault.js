'use strict'
// Personal offline storage, scoped to this browser. No server credentials.
const Vault=(()=>{
  const text=new TextEncoder()
  const db=new Promise((resolve,reject)=>{
    const request=indexedDB.open('spl-members-personal-v1',1)
    request.onupgradeneeded=()=>request.result.createObjectStore('workspace')
    request.onsuccess=()=>resolve(request.result)
    request.onerror=()=>reject(request.error)
  })
  async function read(){
    const store=(await db).transaction('workspace').objectStore('workspace')
    return new Promise((resolve,reject)=>{
      const request=store.get('data')
      request.onsuccess=()=>resolve(request.result)
      request.onerror=()=>reject(request.error)
    })
  }
  async function keyFor(password,salt){
    const material=await crypto.subtle.importKey('raw',text.encode(password),'PBKDF2',false,['deriveKey'])
    return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
  }
  async function save(session,state){
    const iv=crypto.getRandomValues(new Uint8Array(12))
    const value=await crypto.subtle.encrypt({name:'AES-GCM',iv},session.key,text.encode(JSON.stringify(state)))
    const rev=session.rev+1
    const tx=(await db).transaction('workspace','readwrite')
    await new Promise((resolve,reject)=>{
      const store=tx.objectStore('workspace')
      const request=store.get('data')
      request.onsuccess=()=>{
        if((request.result?.rev||0)!==session.rev){tx.abort();return}
        store.put({iv,value,salt:session.salt,rev},'data')
      }
      tx.oncomplete=resolve
      tx.onabort=()=>reject(Error('412'))
    })
    session.rev=rev
    session.state=state
  }
  async function open(username,password,create=false){
    if(!username||username.length>80)throw Error('401')
    const entry=await read()
    if(create){
      if(entry)throw Error('412')
      if(password.trim().length<6||password.length>128)throw Error('400')
      const salt=crypto.getRandomValues(new Uint8Array(16))
      const session={salt,key:await keyFor(password,salt),rev:0}
      await save(session,{username,role:'admin',branches:[],aliases:{},files:[]})
      return session
    }
    if(!entry)throw Error('401')
    const key=await keyFor(password,entry.salt)
    try{
      const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:entry.iv},key,entry.value)
      const state=JSON.parse(new TextDecoder().decode(bytes))
      if(state.username!==username)throw Error()
      return {key,salt:entry.salt,state,rev:entry.rev}
    }catch{throw Error('401')}
  }
  async function change(session,current,password){
    const verified=await open(session.state.username,current).catch(()=>{throw Error('403')})
    if(verified.rev!==session.rev)throw Error('412')
    const salt=crypto.getRandomValues(new Uint8Array(16))
    await save({salt,key:await keyFor(password,salt),rev:session.rev},session.state)
  }
  async function backup(session){
    if(!session)throw Error('401')
    const entry=await read()
    if(session.rev!==entry.rev)throw Error('412')
    return new Blob(['SPL1',entry.salt,entry.iv,entry.value],{type:'application/octet-stream'})
  }
  async function inspect(file,password){
    if(file.size>128*1024*1024||file.size<48)throw Error('400')
    const bytes=await file.arrayBuffer()
    if(new TextDecoder().decode(bytes.slice(0,4))!=='SPL1')throw Error('400')
    const key=await keyFor(password,bytes.slice(4,20))
    const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(20,32)},key,bytes.slice(32))
    const state=JSON.parse(new TextDecoder().decode(plain))
    if(!Array.isArray(state.files)||!Array.isArray(state.branches)||state.role!=='admin'||!state.aliases)throw Error('400')
    return state
  }
  async function restore(session,file,password){
    if(!session)throw Error('400')
    const state=await inspect(file,password)
    state.username=session.state.username
    state.events=[{stamp:new Date().toISOString(),username:state.username,action:'restore',detail:file.name},...(state.events||[])].slice(0,100)
    await save(session,state)
  }
  async function seal(state,password){
    if(password.trim().length<12||state?.role!=='admin'||!Array.isArray(state.files))throw Error('400')
    const salt=crypto.getRandomValues(new Uint8Array(16))
    const iv=crypto.getRandomValues(new Uint8Array(12))
    const value=await crypto.subtle.encrypt({name:'AES-GCM',iv},await keyFor(password,salt),text.encode(JSON.stringify(state)))
    const file=new Blob(['SPL1',salt,iv,value],{type:'application/octet-stream'})
    if(file.size>128*1024*1024)throw Error('413')
    return file
  }
  return {inspect,seal,backup,restore,open,save,change,exists:async()=>!!await read()}
})()
