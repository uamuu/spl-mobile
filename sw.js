const version="spl-mobile-d456034975d97208"
const assets=["index.html","signin.css","workspace.js","vault.js","app.webmanifest","icon.png","ui/analytics.js","ui/animation.css","ui/app.js","ui/branches.js","ui/columns.js","ui/fonts.css","ui/import.js","ui/insights.css","ui/management.js","ui/mobile.css","ui/responsive.css","ui/settings.js","ui/sheet.js","ui/style.css","ui/summary.js","ui/theme.js","ui/themes.css","ui/workspace.css","vendor/chart.js.min.js","vendor/exceljs.min.js","vendor/latin.woff2","vendor/latin500.woff2","vendor/latin600.woff2","vendor/lucide.min.js","vendor/supabase-js.min.js","vendor/thai.woff2","vendor/thai500.woff2","vendor/thai600.woff2"]
const base=self.registration.scope
const allowed=new Set(assets.map(file=>new URL(file,base).href))
self.addEventListener('install',e=>e.waitUntil(
  caches.open(version).then(cache=>cache.addAll([...allowed]))
))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  for(const key of await caches.keys())if(key.startsWith('spl-mobile-')&&key!==version)await caches.delete(key)
  await self.clients.claim()
})()))
self.addEventListener('fetch',e=>{
  const r=e.request
  if(r.method!=='GET')return
  const url=new URL(r.url)
  url.search=''
  const target=url.href===base?base+'index.html':url.href
  if(!allowed.has(target))return
  e.respondWith(fetch(r).catch(async()=> (await caches.open(version)).match(target)))
})
