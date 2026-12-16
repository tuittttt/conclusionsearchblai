const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}});
export default {async fetch(request,env,ctx){
 const url=new URL(request.url);
 if(Object.hasOwn(PUBLIC_FILES,url.pathname)){if(!['GET','HEAD'].includes(request.method))return new Response('Method not allowed',{status:405});return new Response(request.method==='HEAD'?null:PUBLIC_FILES[url.pathname],{headers:{'content-type':'text/plain; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});}
 if(url.pathname==='/source-code.zip'){const asset=await env.ASSETS.fetch(request);return new Response(asset.body,{headers:{'content-type':'application/zip','content-disposition':'attachment; filename=conclusionsearch-source.zip','cache-control':'public, max-age=300'}});}
 if(url.pathname==='/api/catalog'){
  const cache=typeof caches!=='undefined'?caches.default:null,key=new Request(new URL('/api/catalog',url).href),backupKey=new Request(new URL('/api/catalog-last-good',url).href);
  if(cache&&!url.searchParams.has('fresh')){try{const hit=await cache.match(key);if(hit)return hit;}catch{}}
  try{const response=json(compactCatalog(await getCatalog(env)));response.headers.set('cache-control','public, max-age=60');if(cache){const backup=response.clone();backup.headers.set('cache-control','public, max-age=86400');const save=Promise.all([cache.put(key,response.clone()),cache.put(backupKey,backup)]).catch(()=>{});if(ctx?.waitUntil)ctx.waitUntil(save);else await save;}return response;}catch(error){console.error('catalog read failed');if(cache){try{const old=await cache.match(backupKey);if(old){const response=new Response(old.body,old);response.headers.set('x-catalog-stale','1');response.headers.set('cache-control','no-store');return response;}}catch{}}return json({error:'目录暂时不可用'},503);}
 }
 if(url.pathname==='/api/drama-intro'){try{const ids=(url.searchParams.get('ids')||url.searchParams.get('id')||'').split(',');const intro=await dramaIntro(env,ids);return intro?json(intro):json({error:'该剧没有匹配到来源记录'},404);}catch{return json({error:'介绍暂时无法读取，请稍后重试'},503);}}

 if(url.pathname==='/api/refresh-status'){try{return json(await refreshStatus(env));}catch{return json({error:'同步状态暂不可用'},503);}}
 if(url.pathname==='/api/refresh'){try{return await refreshCatalog(request,env,ctx);}catch(error){console.error('manual refresh failed');return json({error:'更新服务暂时不可用，已有数据保留，请稍后重试。'},503);}}
 const account=await accountEndpoint(request,env);if(account)return account;
 const aliases=await aliasEndpoint(request,env);if(aliases)return aliases;
 if(url.pathname==='/api/counts'){
  if(request.method!=='GET')return json({error:'method_not_allowed'},405);
  try{const result=await env.DB.prepare('SELECT link_id, clicks FROM link_clicks').all();return json({counts:Object.fromEntries(result.results.map(r=>[r.link_id,r.clicks]))});}catch{return json({error:'counts_unavailable'},503);}
 }
 if(url.pathname.startsWith('/go/')){
  const id=url.pathname.slice(4),routes=catalogRoutes((await getCatalog(env)).items),destination=Object.hasOwn(routes,id)?routes[id]:null;
  if(!destination)return new Response('链接不存在',{status:404});
  if(!['GET','HEAD'].includes(request.method))return new Response('Method not allowed',{status:405});
  const prefetch=(request.headers.get('purpose')||'')+' '+(request.headers.get('sec-purpose')||'');
  if(request.method==='GET'&&!prefetch.includes('prefetch')){
   try{await env.DB.prepare('INSERT INTO link_clicks (link_id, clicks) VALUES (?, 1) ON CONFLICT(link_id) DO UPDATE SET clicks = clicks + 1').bind(id).run();}catch(error){console.error('Click counter unavailable');}
  }
  return new Response(null,{status:302,headers:{location:destination,'cache-control':'no-store','referrer-policy':'no-referrer'}});
 }
 if(url.pathname==='/'||url.pathname==='/index.html'||url.pathname==='/auth/email')return new Response(request.method==='HEAD'?null:HTML,{headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store, max-age=0','pragma':'no-cache','expires':'0'}});
 return new Response('Not found',{status:404});
},async scheduled(event,env,ctx){ctx.waitUntil(event.cron==='7,37 * * * *'?syncShortMew(env):runCatalogRefresh(env));}};
