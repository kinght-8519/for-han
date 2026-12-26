(() => {
  'use strict';
  const CACHE_NAME = 'for-han-v3-mobius-2';
  const scope=self.registration.scope;
  const index=new URL('index.html',scope).href;
  const media=/\.(?:webp|mp3|m4a|json)$/i;
  const shell=/\.(?:html|css|js)$/i;
  const inSite=url=>url.href.startsWith(scope);
  const read=async key=>{
    try { return await (await caches.open(CACHE_NAME)).match(key); }
    catch { return undefined; }
  };
  async function store(key,response) {
    if (response.status!==200 || response.redirected) return;
    try { await (await caches.open(CACHE_NAME)).put(key,response); }
    catch { /* 存储额度不足时，网络响应仍交给放映页 */ }
  }
  async function fill(urls,pattern) {
    const queue=[...new Set(urls)];
    async function next() {
      while (queue.length) {
        try {
          const url=new URL(queue.shift(),scope);
          if (!inSite(url) || !pattern.test(url.pathname)) continue;
          // 新版安装必须重新校验脚本（含 modules/mobius/ 五件），避免复用旧版 HTTP 缓存。
          const runtime=shell.test(url.pathname);
          if (!runtime && await read(url)) continue;
          await store(url,await fetch(url,{cache:runtime?'no-cache':'force-cache'}));
        } catch { /* 某一卷暂缺，不阻断其他卷 */ }
      }
    }
    await Promise.all([next(),next(),next()]);
  }
  // 首次访问的脚本早于线程接管，从同一版入口提取本地依赖，兼容子目录发布。
  async function install() {
    await self.skipWaiting();
    const res=await fetch(index,{cache:'no-cache'});
    if (!res.ok) throw new Error('入口不可用，保留当前缓存');
    const html=await res.clone().text();
    await store(index,res);
    const links=html.matchAll(/<(?:script|link)\b[^>]*?\b(?:src|href)=["']([^"']+)["']/gi);
    await fill([...links].map(m=>m[1]),shell);
  }
  self.addEventListener('install',event=>event.waitUntil(install()));
  self.addEventListener('activate',event=>event.waitUntil((async()=>{
    const names=await caches.keys();
    await Promise.all(names.filter(name=>name.startsWith('for-han-v3-mobius-') && name!==CACHE_NAME).map(name=>caches.delete(name)));
    await self.clients.claim();
  })()));
  self.addEventListener('message',event=>{
    const urls=event.data?.warm;
    if (Array.isArray(urls)) event.waitUntil(fill(urls,media));
  });
  async function networkFirst(event,key) {
    try {
      const res=await fetch(event.request,{cache:'no-cache'});
      if (res.status>=500) return await read(key) || res;
      if (res.status===200) event.waitUntil(store(key,res.clone()));
      return res;
    } catch { return await read(key) || Response.error(); }
  }
  // 音频元素会请求字节区间；只从完整缓存切片，绝不将局部响应存为母带。
  async function audioRange(res,range) {
    const parts=/^bytes=(\d*)-(\d*)$/i.exec(range);
    if (!parts || (!parts[1] && !parts[2])) return res;
    const blob=await res.blob(), size=blob.size;
    const from=parts[1]?Number(parts[1]):Math.max(0,size-Number(parts[2]));
    const to=parts[1] && parts[2]?Math.min(size-1,Number(parts[2])):size-1;
    if (from>to) return new Response(null,{status:416,headers:{'Content-Range':`bytes */${size}`}});
    return new Response(blob.slice(from,to+1,blob.type),{status:206,headers:{
      'Content-Type':blob.type,'Accept-Ranges':'bytes','Content-Range':`bytes ${from}-${to}/${size}`,'Content-Length':String(to-from+1)
    }});
  }
  async function cacheFirst(event) {
    const req=event.request, cached=await read(req.url);
    if (!cached) {
      const res=await fetch(req);
      if (res.status===200) event.waitUntil(store(req.url,res.clone()));
      return res;
    }
    // 新鲜文件交给本地缓存；过期才在后台校验，二刷不再重下整套底片。
    const age=Date.now()-(Date.parse(cached.headers.get('Date')) || 0);
    if (age>3600000) event.waitUntil(fetch(req.url,{cache:'no-cache'}).then(res=>store(req.url,res)).catch(()=>{}));
    const range=req.headers.get('Range');
    return range?audioRange(cached,range):cached;
  }
  self.addEventListener('fetch',event=>{
    const req=event.request, url=new URL(req.url);
    // 视频完全交给原生播放器，保留移动端探测首尾两段的请求语义。
    if (req.method!=='GET' || !inSite(url) || /\.mp4$/i.test(url.pathname)) return;
    const home=url.pathname===new URL(scope).pathname || url.pathname===new URL(index).pathname;
    // 以路径后缀匹配任意深度的脚本和带版本参数的链接，离线按完整网址回退。
    if (home || shell.test(url.pathname)) event.respondWith(networkFirst(event,home?index:req.url));
    else if (media.test(url.pathname)) event.respondWith(cacheFirst(event));
  });
})();
