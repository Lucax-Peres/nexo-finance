/* Cache only the public offline explanation. Never cache app pages, APIs or financial records. */
const CACHE='nexo-public-offline-v2';
self.addEventListener('install',event=>{event.waitUntil(caches.open(CACHE).then(cache=>cache.add('/offline.html')));self.skipWaiting();});
self.addEventListener('activate',event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('nexo-public-offline-')&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));});
/* Android share target: keep the shared statement briefly, then open the import, which reads and deletes it. */
const SHARE='nexo-shared-file';
self.addEventListener('fetch',event=>{const url=new URL(event.request.url);if(event.request.method!=='POST'||url.origin!==self.location.origin||url.pathname!=='/share-target')return;
event.respondWith((async()=>{try{const data=await event.request.formData();const file=data.get('file');if(file&&typeof file!=='string'&&file.size<=10*1024*1024){const cache=await caches.open(SHARE);await cache.put('/shared-file',new Response(file,{headers:{'Content-Type':file.type||'application/octet-stream','X-File-Name':encodeURIComponent(file.name||'extrato')}}));}}catch{}return Response.redirect('/?private=1&importar=1&compartilhado=1',303);})());});
self.addEventListener('fetch',event=>{const url=new URL(event.request.url);if(event.request.method!=='GET'||url.origin!==self.location.origin||event.request.mode!=='navigate'||url.pathname.startsWith('/api/'))return;event.respondWith(fetch(event.request).catch(()=>caches.match('/offline.html').then(response=>response||Response.error())));});
/* Due-date reminders sent by the daily job. The payload arrives encrypted and only lists names, amounts and dates. */
self.addEventListener('push',event=>{let data={};try{data=event.data?event.data.json():{};}catch{data={body:event.data?event.data.text():''};}
event.waitUntil(self.registration.showNotification(data.title||'NEXO Finance',{body:data.body||'Você tem vencimentos para acompanhar.',icon:'/icons/icon-192.png',badge:'/icons/icon-192.png',tag:data.tag||'nexo-due',renotify:true,data:{url:data.url||'/?avisos=1'}}));});
self.addEventListener('notificationclick',event=>{event.notification.close();const target=new URL((event.notification.data&&event.notification.data.url)||'/',self.location.origin);if(target.origin!==self.location.origin)return;
event.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(list=>{for(const client of list){if(new URL(client.url).origin===self.location.origin&&'focus' in client){return client.focus().then(c=>c&&'navigate' in c?c.navigate(target.href):c);}}return self.clients.openWindow(target.href);}));});
