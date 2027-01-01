const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}});
export default {async fetch(request,env,ctx){
 const url=new URL(request.url);
 if(Object.hasOwn(PUBLIC_FILES,url.pathname)){if(!['GET','HEAD'].includes(request.method))return new Response('Method not allowed',{status:405});return new Response(request.method==='HEAD'?null:PUBLIC_FILES[url.pathname],{headers:{'content-type':'text/plain; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});}
 if(url.pathname==='/source-code.zip'){const asset=await env.ASSETS.fetch(request);return new Response(asset.body,{headers:{'content-type':'application/zip','content-disposition':'attachment; filename=conclusionsearch-source.zip','cache-control':'public, max-age=300'}});}
 if(url.pathname==='/api/plot-search')return searchPlots(request,env);
 if(url.pathname==='/api/flower-wall')return flowerWall(url,env,ctx);
 if(url.pathname==='/api/widget'){
  const {items}=await getCatalog(env);
  const grid=url.searchParams.get('layout')==='grid';
  const days=[0,1].map(n=>{
   const date=new Date(Date.now()+28800000-n*86400000).toISOString().slice(0,10);
   const top=source=>{
    const seen=new Set();
    return items.filter(r=>r.source===source&&!r.versionOnly&&r.date===date&&r.score?.[1]>=4&&r.score[0]>0)
    .sort((a,b)=>b.score[0]-a.score[0]||b.score[1]-a.score[1])
    .filter(r=>{const id=r.autoGroup||r.id;if(seen.has(id))return false;seen.add(id);return true})
    .slice(0,grid?3:5).map(r=>{
     const row=[r.id,r.title,'★ '+r.score[0].toFixed(1)+' · '+(source==='a'?'种花':'短喵')];
     if(grid)row.push(r.cover||items.find(x=>r.autoGroup&&x.autoGroup===r.autoGroup&&x.cover&&['a','e'].includes(x.source))?.cover||'');
     return row;
    });
   };
   return grid?[top('e'),top('a')]:top('a');
  });
  return json(days);
 }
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
 if(url.pathname.startsWith('/go/')){
  const id=url.pathname.slice(4),routes=catalogRoutes((await getCatalog(env)).items),destination=Object.hasOwn(routes,id)?routes[id]:null;
  if(!destination)return new Response('链接不存在',{status:404});
  if(!['GET','HEAD'].includes(request.method))return new Response('Method not allowed',{status:405});
  return new Response(null,{status:302,headers:{location:destination,'cache-control':'no-store','referrer-policy':'no-referrer'}});
 }
 if(url.pathname==='/'||url.pathname==='/index.html'||url.pathname==='/auth/email')return new Response(request.method==='HEAD'?null:HTML,{headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store, max-age=0','pragma':'no-cache','expires':'0'}});
 return new Response('Not found',{status:404});
},async scheduled(event,env,ctx){ctx.waitUntil(event.cron==='7,37 * * * *'?syncShortMew(env):runCatalogRefresh(env));}};

async function searchPlots(request,env){
 const terms=[...new Set((new URL(request.url).searchParams.get('q')||'').trim().toLowerCase().split(/\s+/).filter(Boolean))];
 if(!terms.length||terms.length>6||terms.join(' ').length>100)return json({error:'请输入 1 至 6 个关键词，共不超过 100 字'},400);
 try{
  const conditions=terms.map(()=> 'instr(lower(description),?)>0').join(' AND ');
  const {results}=await env.DB.prepare('SELECT drama_id AS id,description FROM drama_intros WHERE '+conditions+' ORDER BY updated_at DESC,drama_id').bind(...terms).all();
  const hits=results.map(({id,description})=>{
   const pos=description.toLowerCase().indexOf(terms[0]),start=Math.max(0,pos-30),end=pos+terms[0].length+70;
   return [id,(start?'…':'')+description.slice(start,end)+(end<description.length?'…':'')];
  });
  return json({hits});
 }catch{return json({error:'剧情搜索暂时不可用，请稍后重试'},503)}
}
