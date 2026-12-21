// Companion(동행) 서비스 워커 — 앱 셸을 캐시해 오프라인에서도 열린다.
// 파일을 바꾸면 VERSION을 올려 예전 캐시를 비운다.
const VERSION='companion-v18';
const SHELL=['./','./index.html','./style.css','./data.js','./gram.js','./books.js','./topiclib.js','./topics.js','./addtopic.js','./howto.js','./app.js','./manifest.json',
 './icons/icon-192.png','./icons/icon-512.png','./icons/icon-maskable-512.png','./icons/apple-touch-icon.png'];

self.addEventListener('install',e=>{
 e.waitUntil(caches.open(VERSION).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',e=>{
 e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==VERSION).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',e=>{
 const req=e.request;
 if(req.method!=='GET'||new URL(req.url).origin!==location.origin)return;
 // 캐시 우선, 없으면 네트워크 후 저장. 페이지 이동은 오프라인이면 index.html로 대체.
 e.respondWith(caches.match(req,{ignoreSearch:true}).then(hit=>hit||fetch(req).then(res=>{
  if(res.ok){const copy=res.clone();caches.open(VERSION).then(c=>c.put(req,copy))}
  return res;
 }).catch(()=>req.mode==='navigate'?caches.match('./index.html'):Response.error())));
});
