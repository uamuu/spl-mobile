const version="spl-mobile-3c4f89ebfc3918cf"
const assets=["index.html","signin.css?rev=5cc60780560b","workspace.js?rev=2c0c7a8e8d61","vault.js?rev=faabcb5e0630","app.webmanifest","icon.png","ui/analytics.js?rev=0634adfd7a83","ui/animation.css?rev=f34aa63a6731","ui/app.js?rev=123029ff2f16","ui/branches.js?rev=ce331bee9044","ui/columns.js?rev=51f588789a9a","ui/fonts.css?rev=641240f944f6","ui/import.js?rev=8ec9da54c9cb","ui/insights.css?rev=d3d0e7fc2d81","ui/management.js?rev=558bf718ea3f","ui/mobile.css?rev=9e0630b7f176","ui/responsive.css?rev=3c28b82ad029","ui/sales-chat.js?rev=9bc80ead2413","ui/settings.js?rev=ffc03175903c","ui/sheet.js?rev=ef062005ed10","ui/studio.js?rev=cd1c817d6b82","ui/style.css?rev=58528f34b5e9","ui/summary.js?rev=61b59a3eefe0","ui/theme.js?rev=0738f54d4be3","ui/themes.css?rev=6fc9ac2fe84d","ui/workspace.css?rev=ed40227e1006","vendor/chart.js.min.js","vendor/exceljs.min.js","vendor/latin.woff2","vendor/latin500.woff2","vendor/latin600.woff2","vendor/lucide.min.js","vendor/supabase-js.min.js","vendor/thai.woff2","vendor/thai500.woff2","vendor/thai600.woff2"]
const base=self.registration.scope
const allowed=new Set(assets.map(file=>new URL(file,base).href))
self.addEventListener('install',e=>e.waitUntil(
  caches.open(version).then(cache=>cache.addAll([...allowed].map(url=>new Request(url,{cache:'reload'})))).then(()=>self.skipWaiting())
))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  for(const key of await caches.keys())if(key.startsWith('spl-mobile-')&&key!==version)await caches.delete(key)
  await self.clients.claim()
})()))
self.addEventListener('fetch',e=>{
  const r=e.request
  if(r.method!=='GET')return
  const url=new URL(r.url)
  if(url.pathname===new URL(base).pathname||url.pathname===new URL('index.html',base).pathname)url.search=''
  const target=url.href===base?base+'index.html':url.href
  if(!allowed.has(target))return
  e.respondWith(fetch(r,r.mode==='navigate'?{cache:'no-cache'}:{}).catch(async()=> (await caches.open(version)).match(target)))
})
