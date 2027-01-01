function sweetCompletion(tags,episodes){
 const states=cleanTags(tags);
 if(states.some(t=>completionOf(t)==='未完结'))return '未完结';
 if(states.some(t=>completionOf(t)==='已完结'))return '已完结';
 if(states.includes('分季完结'))return '分季完结';
 return episodes||'';
}
function completionOf(raw){
 const value=String(raw||'').trim();
 if(/^(?:已完结|完结|全集|全\s*\d+\s*集)$/.test(value))return '已完结';
 if(/^(?:未完结|更新中|连载中|更新至\s*\d+\s*集)$/.test(value))return '未完结';
 return '';
}
const SOURCE_NAMES={a:'在云的背面种花',b:'甜度满分小剧院',c:'喵仔的剧集库',d:'风停在第七页 · PageVII',e:'短喵'};
const SOURCE_URLS={a:'https://aishort.cloudofflowers.com/',b:'https://www.tdmf.top/',c:'https://mztj666.com/',d:'https://www.pagevii.com/',e:'https://www.shortmew.cn/'};
const keyName=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/[’‘]/g,"'").replace(/[\p{P}\p{Z}\s]/gu,'');
function safeURL(raw,base){if(typeof raw!=='string'||!raw.trim())return null;try{const u=new URL(raw,base);return u.protocol==='https:'?u.href:null;}catch{return null;}}
const flowerPunctuation=/[：，！？。“”‘’…（）]/;
function flowerNames(raw){
 const title=String(raw||'').trim();
 // A full-width punctuation mark can belong to the English subtitle.
 const suffix=title.match(/\s+([A-Za-z0-9][A-Za-z0-9\s’'.,!?&:+()–—/：，！？。“”‘’…（）-]*)$/u);
 if(suffix&&flowerPunctuation.test(suffix[1])&&/[A-Za-z]{2}/.test(suffix[1])&&/\p{Script=Han}/u.test(title.slice(0,suffix.index))){
  return displayNames(title,suffix[1]);
 }
 return displayNames(title);
}
function displayNames(title,en=''){
 title=String(title||'').trim();en=String(en||'').trim();
 if(!en){const m=title.match(/([A-Za-z0-9][A-Za-z0-9\s’'.,!?&:+()\-–—/]*[A-Za-z0-9!?])$/);if(m){en=m[1].trim();if(en.length<4)en='';}}
 let zh=en&&title.endsWith(en)?title.slice(0,-en.length).trim():title;
 zh=zh||title;const aliases=zh.split(/\s*[/／|｜]\s*/).map(s=>s.trim()).filter(s=>s.length>=3);
 return {title:zh,en,aliases:aliases.length>1?aliases:[]};
}
const cleanTags=value=>[...new Set((Array.isArray(value)?value:typeof value==='string'?[value]:[]).filter(t=>typeof t==='string'||typeof t==='number').map(t=>String(t).trim()).filter(Boolean))];
const scoreValue=(score,count)=>Number(count)>0&&Number(score)>=.5&&Number(score)<=5?[Math.round(Number(score)*10)/10,Number(count)]:null;
const flowerBackupScores=new Map(Object.entries(typeof FLOWER_RATING_BACKUP==='undefined'?{}:FLOWER_RATING_BACKUP.scores).map(([title,score])=>[keyName(title),score]));
function preciseTime(value){if(typeof value==='number')return Number.isFinite(value)&&value>0?value:null;if(typeof value==='string'&&value.includes('T')){const n=Date.parse(value);return Number.isFinite(n)?n:null;}return null;}
function flowerSummaryScore(value){const m=String(value||'').match(/评分[：:]\s*(\d+(?:\.\d+)?)\s*\/\s*5\s*[（(]\s*(\d+)\s*条评分/);return m?scoreValue(m[1],m[2]):null;}
function flowerIntroText(value){return typeof value==='string'?value.replace(/\\r\\n|\\n/g,'\n').replace(/\r\n/g,'\n').trim().slice(0,8000):'';}
function compactCatalog(value){return {...value,items:value.items.map(({description,...record})=>record)};}
let savedIntroBackup=null;
async function readSavedIntroBackup(env){if(!savedIntroBackup)savedIntroBackup=(async()=>{if(!env.ASSETS)return {};const response=await env.ASSETS.fetch(new Request('https://conclusionsearchblai.dpdns.org/saved-drama-intros-v1.json'));if(!response.ok)throw Error('介绍备份暂不可用');const value=await response.json();return value.records||{};})();try{return await savedIntroBackup;}catch(error){savedIntroBackup=null;throw error;}}
async function dramaIntro(env,ids){if(!Array.isArray(ids)||!ids.length||ids.length>20||ids.some(id=>typeof id!=='string'||!/^[A-Za-z0-9_-]{1,200}$/.test(id)))return null;let rows=[],dbFailed=false;try{rows=(await env.DB.prepare('SELECT drama_id AS id,source,title,description FROM drama_intros WHERE drama_id IN ('+ids.map(()=>'?').join(',')+')').bind(...ids).all()).results;}catch{dbFailed=true;}const records=new Map(rows.map(r=>[r.id,r]));let backup={};if(ids.some(id=>!records.get(id)?.description)){try{backup=await readSavedIntroBackup(env);}catch{if(dbFailed)throw Error('保存的介绍暂时无法读取');}}for(const id of ids){const saved=records.get(id),old=backup[id];if(!saved&&old)records.set(id,old);else if(saved&&!saved.description&&old?.description)records.set(id,{...saved,description:old.description});}const ordered=ids.map(id=>records.get(id)).filter(Boolean).sort((a,b)=>a.source.localeCompare(b.source));if(!ordered.length){if(dbFailed)throw Error('保存的介绍暂时无法读取');return null;}const found=ordered.find(r=>flowerIntroText(r.description))||ordered[0];return {id:found.id,source:found.source,title:found.title,description:flowerIntroText(found.description)};}
async function flowerIntro(env,id){return dramaIntro(env,[id]);}
function uniqueFlowerRows(rows){
 const groups=new Map();
 for(const row of rows){
  const prior=groups.get(row.id);
  if(!prior){groups.set(row.id,row);continue;}
  const newer=(row.date||'')>(prior.date||'')||(row.date===prior.date&&row.flowerUpdate&&!prior.flowerUpdate);
  const [current,older]=newer?[row,prior]:[prior,row];
  groups.set(row.id,{...current,score:current.score||older.score,description:current.description||older.description,
   resources:current.resources?.length?current.resources:older.resources});
 }
 return [...groups.values()];
}
// Match the title badge on Flower: a moderator decision overrides the vote totals.
const flowerStatusVotes=new Map([['已完结',0],['完结',0],['未完结',1],['没完结',1],['本季完结',2],['蹲第二季',2],['蹲第三季',2]]);
function flowerCompletion(override,votes,previous){
 if(override==='本季完结')return '分季完结';
 if(completionOf(override))return completionOf(override);
 if(!votes)return previous||'';
 const [done,ongoing,season]=votes;
 if(ongoing>done+season)return '未完结';
 if(season>=done||(season>=3&&season*2>=done))return '分季完结';
 return '已完结';
}
async function normalizeFlower(raw,reviews,fetchedAt,previous=[],tagData=null,badgeData=null){
 if(!Array.isArray(raw.items))throw Error('目录格式不正确');
 const ratingsReady=(Array.isArray(reviews?.reviews)||Array.isArray(reviews?.dramas))&&reviews.ready;
 const tagsReady=Array.isArray(tagData?.tags)&&Array.isArray(tagData?.options),tagMap=new Map();
 const votes=new Map(),oldStatus=new Map(previous.map(r=>[r.flowerId,r.completion]));
 const allowedTags=new Set(tagsReady?tagData.options:[]);
 if(tagsReady)for(const t of tagData.tags){
  if(typeof t.tag!=='string'||!(Number(t.count)>0))continue;
  if(flowerStatusVotes.has(t.tag)){
   const id=Number(t.id),totals=votes.get(id)||[0,0,0];
   totals[flowerStatusVotes.get(t.tag)]+=Number(t.count);
   votes.set(id,totals);
   continue;
  }
  if(allowedTags.size&&!allowedTags.has(t.tag))continue;
  const key=t.id?'id:'+t.id:typeof t.drama==='string'?keyName(t.drama):'';
  if(key)tagMap.set(key,[...(tagMap.get(key)||[]),t.tag]);
 }
 const previousTags=new Map(previous.map(r=>[keyName(r.sourceTitle),r.tags||[]]));
 const previousScores=new Map(previous.map(r=>[keyName(r.sourceTitle),r.score]));
 const scores=new Map();for(const r of ratingsReady?(reviews.reviews||[]):[]){if(Number(r.rating)<.5||Number(r.rating)>5)continue;const k=keyName(r.drama),s=scores.get(k)||[0,0];s[0]+=Number(r.rating);s[1]++;scores.set(k,s);}
 // Reviews may use a Chinese-only option while the catalog appends an English name.
 // Match the source's punctuation-insensitive, mutually unique prefix rule; never guess between sequels.
 const ratingKey=value=>String(value||'').normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]/gu,''),catalogKeys=raw.items.filter(x=>x.title).map(x=>ratingKey(x.title)),ratingEntries=[...scores].map(([key,value])=>({key:ratingKey(key),value}));
 const summaryScores=new Map((ratingsReady&&Array.isArray(reviews.dramas)?reviews.dramas:[]).map(r=>[String(r.id),scoreValue(Number(r.sum)/Number(r.count),r.count)]));
 const matchedScores=new Map();for(const title of catalogKeys){const exact=ratingEntries.filter(r=>r.key===title);if(exact.length===1){matchedScores.set(title,exact[0].value);continue;}if(exact.length)continue;const candidates=ratingEntries.filter(r=>r.key.length>=4&&title.startsWith(r.key)&&catalogKeys.filter(t=>t.startsWith(r.key)).length===1&&ratingEntries.filter(other=>other.key.startsWith(r.key)).length===1);if(candidates.length===1)matchedScores.set(title,candidates[0].value);}
 return uniqueFlowerRows(await Promise.all(raw.items.filter(x=>x.title).map(async (x,sourceOrder)=>{
  const names=flowerNames(x.title),legacy=keyName(names.en)===keyName("The CEO's Manservant")?'ceo':keyName(names.en)===keyName('Signed By My Dangerous Agent')?'agent':null;
  const stable=String(x.image||'').match(/[a-f0-9]{8}-[a-f0-9-]{27,}/i)?.[0]||(await digest(x.title)).slice(0,24);
  const id=legacy||'a-'+stable,s=matchedScores.get(ratingKey(x.title));
  return {id,...names,source:'a',flowerId:Number(x.id)||undefined,completion:flowerCompletion(badgeData?.items?.[x.id],votes.get(Number(x.id)),tagsReady?null:oldStatus.get(Number(x.id))),...(x.update?{flowerUpdate:String(x.update_note||'').trim()||'有更新'}:{}),sourceId:String(x.title),sourceTitle:x.title,description:flowerIntroText(x.description),date:x.date||null,sortAt:preciseTime(x.updated_at)||preciseTime(x.added_at),sourceOrder,type:'AI剧',tags:cleanTags(tagsReady?(tagMap.get("id:"+x.id)||tagMap.get(keyName(x.title))||[]):(previousTags.get(keyName(x.title))||[])),cover:safeURL(x.thumbnail||x.image,SOURCE_URLS.a),score:(summaryScores.has(String(x.id))?summaryScores.get(String(x.id)):(s?scoreValue(s[0]/s[1],s[1]):null))||flowerSummaryScore(x.rating)||((!ratingsReady||reviews.stale)?previousScores.get(keyName(x.title)):null)||(!ratingsReady?flowerBackupScores.get(keyName(x.title)):null)||null,url:SOURCE_URLS.a+'drama.html?title='+encodeURIComponent(x.title)+'&drama='+encodeURIComponent(x.title),linkKey:(legacy||id)+'-a',resources:Object.entries(x.links||{}).map(([label,url])=>({label,url:safeURL(url)})).filter(r=>r.url),fetchedAt};
 })));
}
function isSweetLGBT(record){const labels=cleanTags(record.tags).map(t=>t.normalize('NFKC').toUpperCase().replace(/\s/g,''));return !labels.some(t=>['BG','OBG'].includes(t))&&labels.some(t=>['OBL','OGL','BL','GL','LGBT','LGBT+','LGBTQ','LGBTQ+','LGBTQIA+'].includes(t));}
function normalizeSweet(raw,fetchedAt,ratings=null,previous=[]){
 if(!Array.isArray(raw))throw Error('目录格式不正确');
 return raw.filter(x=>!x._deleted&&x.id&&x.title&&isSweetLGBT(x)).map((x,sourceOrder)=>{
  const names=displayNames(x.title,x.enTitle),id='b-'+x.id;const social=ratings&&Object.hasOwn(ratings,String(x.id))?ratings[String(x.id)]:null;const prior=previous.find(r=>r.sourceId===String(x.id))?.score;const score=social?scoreValue(social.rating,social.votes):(!ratings&&prior&&prior[1]>=Number(x.votes||0)?prior:scoreValue(x.rating,x.votes));
  return {id,...names,source:'b',completion:completionOf(x.episodes),sourceId:String(x.id),sourceTitle:String(x.title),description:flowerIntroText(x.description||x.desc||x.intro||x.synopsis||x.notes),date:x.addedAt||null,sortAt:preciseTime(x.updatedAt)||preciseTime(x.createdAt)||preciseTime(x.addedAt),sourceOrder,type:'',tags:cleanTags([...cleanTags(x.tags),...cleanTags(x.styles),...cleanTags(x.country)]),cover:SOURCE_URLS.b.split('?')[0]+'posters/'+String(x.id).replace(/[^A-Za-z0-9_-]/g,'_')+'.webp',score,url:SOURCE_URLS.b,linkKey:id+'-b',resources:(x.links||[]).map(l=>({label:l.platform||'资源',url:safeURL(l.url)})).filter(r=>r.url),fetchedAt};
 });
}
function normalizeCat(raw,stats,fetchedAt){
 if(!raw.ok||!Array.isArray(raw.items)||!stats.ok||!stats.stats)throw Error('目录或评分格式不正确');
 return raw.items.filter(x=>x.id&&x.name&&x.genre==="bl"&&x.type==="ai").map((x,sourceOrder)=>{
  const names=displayNames(x.name,x.sub),id='c-'+x.id,legacy=Number(x.id)===2400?'ceo':Number(x.id)===2382?'agent':null,s=stats.stats[String(x.id)];
  const cover=x.posterBlob?SOURCE_URLS.c+'api/poster/'+x.id+'?v='+encodeURIComponent(x.posterVer||'20261119a'):x.posterFile?SOURCE_URLS.c+'posters_tn/'+encodeURIComponent(x.posterFile)+'?v=20261119a':null;
  return {id,...names,source:'c',sourceId:String(x.id),sourceTitle:x.name,description:flowerIntroText(x.desc||x.description),date:x.created_at?new Date(x.created_at).toISOString().slice(0,10):null,sortAt:preciseTime(x.updated_at)||preciseTime(x.created_at),sourceOrder,type:{ai:'AI剧',short:'真人短剧',long:'长剧'}[x.type]||x.type||'',tags:cleanTags([x.genre,x.country,x.year,...cleanTags(x.tags)]),cover,score:s?scoreValue(s.avg,s.count):null,url:SOURCE_URLS.c+'?drama='+x.id,linkKey:(legacy||id)+'-c',resources:Object.entries(x.links||{}).filter(([k])=>k!=='pwd').map(([key,url])=>({label:({baidu:'百度网盘',uc:'UC网盘',quark:'夸克网盘',xunlei:'迅雷网盘'})[key]||key,url:safeURL(url)})).filter(r=>r.url),fetchedAt};
 });
}
function mergePageUpdates(rows){
 const byId=new Map(),byTitle=new Map(),parents=new Map(),groups=new Map();
 for(const r of rows){
  const raw=r.sourceTitle||r.title;
  const stripped=raw.replace(/^BL\s+/i,'');
  const title=stripped.replace(/^(?:已?更新\s+|【已?更新】\s*)/,'').trim()||raw;
  if(title!==stripped)r.pageUpdate=r.sourceId;
  if(title!==raw){
   const names=displayNames(title,r.en);
   r.title=names.title;r.sourceTitle=title;
   r.aliases=[...new Set([...names.aliases,...r.aliases.filter(n=>!/^BL\s+/i.test(n))])];
  }
  byId.set(r.sourceId,r);
  const key=keyName(r.title);
  if(!byTitle.has(key))byTitle.set(key,[]);
  byTitle.get(key).push(r);
 }
 for(const r of rows.filter(x=>x.pageUpdate)){
  const linked=(r.relatedIds||[]).map(id=>byId.get(String(id))).filter(x=>x&&x!==r);
  const candidates=linked.length?linked:(byTitle.get(keyName(r.title))||[]).filter(x=>!x.pageUpdate&&(!r.en||!x.en||keyName(r.en)===keyName(x.en)));
  if(candidates.length===1)parents.set(r,candidates[0]);
 }
 for(const r of rows){
  let root=r;const seen=new Set();
  while(parents.has(root)&&!seen.has(root)){seen.add(root);root=parents.get(root);}
  if(!groups.has(root))groups.set(root,[]);
  groups.get(root).push(r);
 }
 return [...groups].map(([root,versions])=>{
  if(versions.length===1)return root;
  const latest=versions.filter(r=>r.pageUpdate).sort((a,b)=>(b.date||'').localeCompare(a.date||'')||b.sortAt-a.sortAt)[0];
  return {...root,...latest,id:root.id,linkKey:root.linkKey,
   versionIds:versions.filter(r=>r!==root).map(r=>r.id),
   aliases:[...new Set(versions.flatMap(r=>[r.title,...r.aliases]))].filter(t=>t!==latest.title),
   resources:latest.resources.length?latest.resources:root.resources,cover:latest.cover||root.cover};
 });
}
function normalizePageVII(raw,fetchedAt){
 if(!Array.isArray(raw.dramas))throw Error('目录格式不正确');
 return raw.dramas.filter(x=>x.id&&x.title&&x.published!==false&&x.audience==="bl").map((x,sourceOrder)=>{
  const names=displayNames(x.title,x.titleEn),id='d-'+x.id,image=[...(x.portraitImages||[]),...(x.landscapeImages||[]),...(x.images||[])].find(k=>typeof k==='string'&&k);
  return {id,...names,aliases:[...new Set([...names.aliases,...String(x.aliases||'').split(/[,，]/).map(t=>t.trim()).filter(Boolean)])],source:'d',completion:completionOf(x.episodeStatus),relatedIds:Array.isArray(x.relatedIds)?x.relatedIds:[],audience:x.audience,sourceId:String(x.id),sourceTitle:x.title,description:flowerIntroText(x.description),date:x.publishDate||(preciseTime(x.createdAt)?new Date(x.createdAt).toISOString().slice(0,10):null),sortAt:preciseTime(x.listedAt)||preciseTime(x.createdAt),sourceOrder,type:'',tags:cleanTags([x.category,...cleanTags(x.tags)]),cover:image?SOURCE_URLS.d+'api/media?key='+encodeURIComponent(image):null,score:scoreValue(x.averageRating,x.ratingCount),url:SOURCE_URLS.d,linkKey:id+'-d',resources:Object.entries(x.links||{}).filter(([,l])=>l&&l.status!=='unavailable').map(([key,l])=>({label:({baidu:'百度网盘',quark:'夸克网盘',xunlei:'迅雷网盘',uc:'UC网盘'})[key]||key,url:safeURL(l.url)})).filter(l=>l.url),fetchedAt};
 });
}
function matchCatalog(snapshots){
 const records=['a','b','c','d'].flatMap(s=>snapshots[s]?.records||[]),parents=new Map(records.map(r=>[r.id,r.id])),members=new Map(records.map(r=>[r.id,[r]]));
 function find(id){let p=id;while(parents.get(p)!==p)p=parents.get(p);while(parents.get(id)!==id){const old=parents.get(id);parents.set(id,p);id=old;}return p;}
 function union(a,b,english){const x=find(a),y=find(b);if(x===y)return;const first=members.get(x),second=members.get(y);if(first.some(p=>second.some(q=>p.source===q.source)))return;
  if(!english){const e1=new Set(first.map(r=>keyName(r.en)).filter(Boolean)),e2=new Set(second.map(r=>keyName(r.en)).filter(Boolean));if(e1.size&&e2.size&&![...e1].some(e=>e2.has(e)))return;}
  parents.set(y,x);members.set(x,first.concat(second));members.delete(y);
 }
 for(const english of [true,false]){
  const index=new Map();for(const r of records){const values=english?[r.en]:[r.title,...r.aliases];for(const name of new Set(values.map(keyName).filter(s=>s.length>=(english?6:3)))){if(!index.has(name))index.set(name,[]);index.get(name).push(r);}}
  for(const items of index.values()){if(items.length<2)continue;const counts={};for(const r of items)counts[r.source]=(counts[r.source]||0)+1;if(Object.values(counts).some(n=>n>1))continue;for(let n=1;n<items.length;n++)union(items[0].id,items[n].id,english);}
 }
 return records.map(r=>({...r,autoGroup:find(r.id)}));
}
// Keep the existing library and its group IDs independent of rating-only sources.
function attachShortMew(items,pages){
 const index=new Map(),byId=new Map(),matches=new Map(),records=[];
 function keys(r){return [r.en,r.title,...r.aliases].map(keyName).filter(k=>k.length>=3);}
 for(const r of items)for(const k of keys(r)){
  if(!index.has(k))index.set(k,new Map());
  index.get(k).set(r.autoGroup,r);
 }
 for(const page of pages)for(const row of page.rows)if(/^[1-9]\d*$/.test(row[0]))byId.set(String(row[0]),row);
 for(const [id,title,en,platform,score,count,created,posterKey,completion] of byId.values()){
  const names=displayNames(title,en),english=keyName(en);
  const candidates=new Map();
  for(const k of keys(names))for(const [group,r] of index.get(k)||[]){
   if(english&&r.en&&keyName(r.en)!==english)continue;
   candidates.set(group,r);
  }
  const r=candidates.size===1?[...candidates.values()][0]:null;
  const autoGroup='e-'+id;
  // ShortMew's unzoned createdAt is UTC. Legacy snapshots omitted this field.
  const raw=String(created||'').trim().replace(' ','T');
  const stamp=raw?Date.parse(/^\d{4}-\d{2}-\d{2}T[\d:.]+$/.test(raw)?raw+'Z':raw):NaN;
  const sortAt=Number.isFinite(stamp)?stamp:(typeof MEW_TIMES==='undefined'?null:MEW_TIMES[id]||null);
  const date=sortAt?new Date(sortAt+8*3600000).toISOString().slice(0,10):'';
  const poster=posterKey??(typeof MEW_POSTERS==='undefined'?'':MEW_POSTERS[id]);
  const cover=/^posters\/[a-zA-Z0-9_-]+\.[a-zA-Z0-9]+$/.test(poster)
   ?SOURCE_URLS.e+'poster-previews/'+poster.slice(8)+'.640.webp?pv=20261120':null;
  const record={id:'e-'+id,source:'e',completion,sourceId:String(id),sourceTitle:title,...names,autoGroup,
   score:scoreValue(score/2,count),originalScore:score,platform,tags:cleanTags(platform),type:'',
   date,sortAt,resources:[],cover,
   linkKey:'e-'+id+'-e',url:SOURCE_URLS.e+'dramas/'+id};
  // Keep ambiguous titles independent, including multiple ShortMew IDs for one match.
  if(r)matches.set(r.autoGroup,matches.has(r.autoGroup)?null:{record,r});
  records.push(record);
 }
 for(const match of matches.values())if(match){
  const {record,r}=match;
  Object.assign(record,{autoGroup:r.autoGroup,date:r.date,sortAt:r.sortAt,sourceOrder:r.sourceOrder});
 }
 items.push(...records);
 return {records,successAt:pages.map(p=>p.at).sort()[0],warning:'评分与平台分批同步，时间为最早一批'};
}
async function mewRemoved(env){
 const row=await env.DB.prepare("SELECT payload FROM source_snapshots WHERE source='e' AND revision='removed' AND chunk_index=1").first();
 return new Set(row?JSON.parse(row.payload):[3436]); // Confirmed missing on ShortMew
}
async function checkMewRemoved(env,batch){
 const removed=await mewRemoved(env);
 const ids=[...new Set([...(await shortMewPages(env,true)),...batch.map(x=>x[1])].flatMap(p=>p.rows.map(r=>Number(r[0]))).filter(Number.isSafeInteger))].sort((a,b)=>b-a);
 const offset=(Math.floor(Date.now()/1800000)*4)%Math.max(1,ids.length);
 const checks=[...new Set([...ids.slice(0,10),...ids.slice(offset,offset+4),...[...removed].slice(-2)])];
 for(let i=0;i<checks.length;i+=4)await Promise.allSettled(checks.slice(i,i+4).map(async id=>{
  const html=await fetchSource(SOURCE_URLS.e+'dramas/'+id,true,{},5000);
  if(html.includes('<h1>没有找到这部短剧</h1>')&&html.includes('短剧未找到｜短喵'))removed.add(id);
  else if(html.includes('短剧详情</p><h1>')&&html.includes('detail-english'))removed.delete(id);
 }));
 await env.DB.prepare("INSERT OR REPLACE INTO source_snapshots(source,revision,chunk_index,payload) VALUES ('e','removed',1,?)").bind(JSON.stringify([...removed])).run();
}
async function shortMewPages(env,unfiltered=false){
 const pages=typeof MEW_SEED==='undefined'?[]:MEW_SEED.slice();
 if(!pages.length)return pages;
 try{
  const saved=await env.DB.prepare("SELECT chunk_index,payload FROM source_snapshots WHERE source='e' AND revision='rolling' ORDER BY chunk_index").all();
  for(const {chunk_index,payload} of saved.results)pages[chunk_index-1]=JSON.parse(payload);
 }catch{console.warn('ShortMew snapshot unavailable');}
 if(!unfiltered){
  const removed=await mewRemoved(env).catch(()=>new Set([3436]));
  return pages.filter(Boolean).map(p=>({...p,rows:p.rows.filter(r=>!removed.has(Number(r[0])))})).sort((a,b)=>a.at.localeCompare(b.at));
 }
 return pages.filter(Boolean).sort((a,b)=>a.at.localeCompare(b.at));
}
async function syncShortMew(env){
 const load=async n=>{
  const raw=await fetchSource(SOURCE_URLS.e+'api/data?view=browse&page='+n,false,{},9000);
  if(!raw.browse?.total||!raw.dramas?.length||raw.dramas.some(x=>!x.id||!x.title||!('score' in x)))throw Error('ShortMew 目录异常');
  const rows=raw.dramas.filter(x=>!x.hiddenFromPublic).map(x=>[x.id,x.title,x.englishTitle,x.platform,x.score,x.reviewCount,x.createdAt,x.posterKey,completionOf(x.completionStatus)]);
  return {rows,at:new Date().toISOString(),total:raw.browse.total};
 };
 const first=await load(1),last=Math.ceil(first.total/20);
 const start=2+Math.floor(Date.now()/1800000)%12*Math.ceil((last-1)/12);
 const batch=[[1,first]];
 for(let n=start;n<=last&&n<start+Math.ceil((last-1)/12);n+=4){
  const result=await Promise.allSettled(Array.from({length:Math.min(4,last-n+1,start+Math.ceil((last-1)/12)-n)},async(_,i)=>[n+i,await load(n+i)]));
  for(const r of result)if(r.status==='fulfilled')batch.push(r.value);
 }
 await checkMewRemoved(env,batch).catch(()=>console.warn("ShortMew deletion check unavailable"));
 await env.DB.batch(batch.map(([n,data])=>env.DB.prepare("INSERT OR REPLACE INTO source_snapshots(source,revision,chunk_index,payload) VALUES ('e','rolling',?,?)").bind(n,JSON.stringify(data))));
 liveCatalogCache=null;
}
let liveCatalogCache=null;
async function getCatalog(env,force=false){
 if(!force&&liveCatalogCache&&Date.now()-liveCatalogCache.time<60000)return liveCatalogCache.value;
 const snapshots=structuredClone(SEED);snapshots.d||={records:[],successAt:null};const statuses=await env.DB.prepare('SELECT * FROM source_status').all();
 for(const status of statuses.results){const chunks=await env.DB.prepare('SELECT payload FROM source_snapshots WHERE source=? AND revision=? ORDER BY chunk_index').bind(status.source,status.active_revision).all();snapshots[status.source]={records:chunks.results.length?chunks.results.flatMap(c=>JSON.parse(c.payload)):(snapshots[status.source]?.records||[]),successAt:status.success_at,sourceUpdatedAt:status.source_updated_at,error:status.error,attemptAt:status.attempt_at};}
 // Apply the category policy to existing snapshots as well as new imports.
 snapshots.b.records=snapshots.b.records.filter(isSweetLGBT);
 snapshots.c.records=snapshots.c.records.filter(r=>r.type==='AI剧'&&r.tags?.[0]==='bl');
 // Legacy PageVII snapshots did not store audience. Resolve them against the published BL list.
 const legacyPageBL=new Set(["c99b3f828ac142dea111028736508943","62678f8e6cfb4c3a8ab6d6fc7a234270","f42d43d27dac4f4ca8d89230cdb4a272","26b181340965435c8cc3dd169b96bcf4","07c5acaa9af64466a2411859c53b4932","4c1e6cc0a6c74bebba539ae6b30e639b","4b9fbf2231784c4ea36b8805c62b85af","066b1ac09f634ec58fe52567420c6932","011c99a12bd74a86b9f3eb2f73acbe46","41669d9a49df446c897102fa4706cb39","ead16edd1f4f441cbd34db0f93a8a1f1","97df3f40705345138b07dd8ae9561ddb","d7151d77765a4d4587b16972a63a3945","bffa3bf957a04ce898ab37641eebc3e6","7e895f01109f422e936b0dba33ea8674","18dd6724a90d4468ab94f992d9d8bfa1","ea291c8efcaf4325be9401dda8adc372","9aacbefd843449f285266621df94ddde","f81a15e2253b477c978f5097226a56f2","2e10c943c47941cda3e2a4231dc2580c","c23d50ecb02e4af2b1b8e216c8520eee","24e8e77ce0ac4b23b5b7bd90895168fb","accb3af2ce174ae99f97ffdd16b0752d","7810cd7810404fe48855ea68c10c4027","50683a7ab61244fd8da9b37eac8a6408","b73e5cf711b54d5d826565e2438c43f5","b465ec37837349c597be33aeab9e3e97","ae88c59d20cd49379d959aa9445d308c","3d257f3fe6d74089abea9a5dc0eb91dc","e0b09cef94824880a92a0c76685d02b5","06751e66524049f9b2964ffe2462e6b9","32e709d8c7b140ac92d66f71541f8b78","148eb6d2b2e94cbc9d45991cd580bf93","5ae3806850c34b04a15598b17d396dfb","1c4f8d856b974b32a42207eaf856bbd6","d90d0b3563cd4249905a185baf29c4de","edda051e752342ca8c41b11714db9689","3f0b2318d2c94092801628b6bcce2c5f","270a690da7c541b3aa90f3a9e883afbf","581f1451697342539dfaec5a56eda457","51abbbb6351d4b60a55f704587cf2622","6834bdf65e3d4a6580ce0f4a0a6d4b81","92be48786fc442d88da3d3905114ac86","7ea6dbb4b31d4133b24f58b4aecb9fed","f9791a1f34964a779662530b1becdc09","b5a3ca98a58f45a0acfe148c74f5f317","17e36a6a25f14a90969e70621571cd2c","417677c3556c4ddd98a5c43854aba540","8ead8367d8774831b63a89c5407e53c5","d3728b6cf5284fd9a820601db1efaf63","be44c67d96e04c5aa8916d5c1a8e7f51","c977a72b410244758691a4169c9e9c7a","2de1b16c1b8c420e955f6aa7d644c8dc","46847497c84e4d75a9ee4cdd2470813a","eec81d87ae0547f0a949f812f11e558b","9d44f4f5ac3046008f29338986f9e731","376a86924526432cbdef170362ece065","bbf8722ec940436e9bd34abeeb2fe58e","b9a11089d8b44fceac8a3f1cfdb4d513","65d9dc91abba45589e35a8514e47186c","54ffef6ccf5f48bdbd14918b4f9e751a","59e9e68ec9cc4a0d86ca15b196f3810c","e3e8967c45244934b636888b6d8da7ce","fee983fc738741a58adff46ee21f751e","db1b4f4e9e10441fa654ddfccc6f0777","a87d8a7619a5477594c3da4f886dab24","3167963a71f143788a967cd79997a9ec","8e8afed6739544128334b04bd363c555","202f5331d3294a9285feaa1f5e5407fc","e3f3da25beab447ca8de9c79d0a83866","fbb4768e379d4a6ead24630c55972d83","d6c0a37884ce403ca0cd3a0294b54f25","00d36275c21c45b69d0227cc60b11efa","980217b771654e78824d616a56161085","6b6825286c2e4e5996f63fffcd9b1122","1536124d9efa4bd9a54f27297f7f5aef","0275c053c0294534b9e53b43089e88af","bb033df76bb24e079a7759d69b38ae58","0dee135571ea4e7cb33a31f837c16cf7","c34098e57a6941999943309ac49664b7","14202838550f44b0bd135ed60e42f54a","9fccac76c2d242fa8c43d6c6ba7a9a1b","d1e7eeea5d814126aeb3b18efd2655d2","ab5f0de779ff47ac8d5be215520a07da","0cc4d5799af0472690b9877740c321f1","221bd6763aca4236a91b983275c26232","a85deb29a060432fa805d540de29fcd4","485794f477354079a5b9e924e5f66c35","62704ec696714da49aa1e17912c82d33","7ac4b032ebaa44c9bf1ee07b8aebc4d0","37d1cc79e3de44bb86c3599916cea228","c58beacae99149199e121fe5c1ff52a7","b627b326ce5b470ebe222c02ee042991","cfe3c6fd0f2e4874b4b353ae57b0b0c5","f407c7342dc740be8ea8736f51241183","233149040b61484bb289562ed8d4af21","cbcda3e780aa41a9be93016d4e8d75b7","6eac06d0db2a453a8e23976e79613ca7","be41956e135b4b66b85aa90bd48b5f67","89e659f0b90d4241bce0bcbf94ab8851","6eb40c295ace4707a9f30eaf8f566738","f8c621d924a843bc89059009d4712295","88469485e6d04c8eb593d3c7d47564d3","cccf7cfdff8a4ad3b99e26f458a2948d","abb63ac00cbb4c1689a80c2d99263445","275b725aad3c4940bd217f36e3de72c1","58c51ede5cfe4f528ae7a92d81c6f18d","6972f6ca17594de1a940dc340f55051a","af24a8ff3a3b4adbaad5b905aefcda6e","d45fddedacd944059e930510b328f47d","5a9553e1b2df4516baea4edffbe1293e","b33484c99dec424e82e3929cc4063ad4","b5e522f698d54e58b4775aaae7c77a6b","0606083b67864030b6a0c5bfe6b12f26","509f1732ec704a178b3aef3aee40db71","877f6150e4a04834ba1d77ddcda799fc","cb571caec3a445e4a94f1cae9e36985e","9186dace0dc74614844170ea3f06cd0a","9a03c543724143968b250d63c93ebc2b","25ff3038e93f424f90ac380444e7788f","e1b3985c451c4dd2a9730a84c410d3bf","1a9b996e05834ea28f697460f01b12c2","96d4aeb2326848c396c9aa1095089256","9cf5ab7f87e64828938b210fed008210","87bd66fe37674d4f8a4a23f0a1fb9226","42483d0990a349169cc5387fb6755672","a7ddee4b80084c78be1324067fee3cee","1966eebb537b469ea1e4f65d40ccb299","537f82ce6a854664b227df1112c6af90","5e11d2f89bb34960a74148dca1ab888f","bf334374a66148e4bab1de3cb97bafa4","b7a079fe73bb4999b6737afec586bd2b","13ad362f3d824cf08f503b1d30811a56","47440091b36a4c89b9e5c5fd244d60ea","ebc319da3c8745e8a83a916a3483ad7d","c26669dbc221479ca45d6307de2db44d","f0b8d23ab10548efa893c19d15497f4b","6cc0eaec4617462382ff0a3877607c43","98a8b391b0984eba9934a307de1ddb63","b73a961529414419a482a60f510dda9b","f341e31b122646e4b6b52746df645f5d","3296e54e63a448dd9253492578578d58","c108a3c4f675457a8227ac768c7a91f6","606f26120dea4d52b368683b98f014e3","0de638ed373e4d37893985cb0b362f20","514bd44f2035468f829b5069bf33c7e1","ac69febd324043c0bd0b2c079c4c7a70","589c48bb90614fdc87c8e262a2d1a9c4","d2d8f13d04c84677af4461d3d5912b8a","922dfc6e03f2489f8ad3a9631874fd42","89e39505d6fb45dcb1427d1011cc86c6","a5004d8b17f548949a79fdcf69910117","a2722281aa884ed5b44c9747ce8a1b6c","cbae9d584eab4f248c740645be9f6d05","d01057f6f58b4c0580f462aae85ad156","f191f930bfe2431e896fa986c019f232","0237ddee4f4f425e9f91817ffa37c219","9a1bac4597cc4fd1b06eed9d26a52a1b","6217f7131b0c4ddbaa06c1b19ef02d1f","79f480b275394718b9190372e63ea740","1696f16c2c8b4b7f8d885d1e6289f854","df3ab780001148a1b17ccee1a5bb91c2","b2a2d0f8ee574b52aa37acf8fe4d7dbd","fe82ef176b2548f1aff5ab59b9633edb","38145582b37a4493bf289ff7bcdcac48","d213bfd2e5e243d191b086eb33a5da9f","3a89e3ee487f40319840eb69c06c57a8","2fe8fa6f2fd741e2a91273e8a6f4e3a3","dc912ce4cf9c4328be33af244510d470","31a7383094b049f6b7f02d173a726cb1","0cfa184bbadf4693ac0b667d2883544d","c311888467c64499b1b0f43c8b33c4b4","7e389ec45f5449f8bc76dd09d0cd9997","eb99e580f88f49f29a83f64542598fae","e61bccbf660641f6b65f40c621c6d68f","7326417c59f54fe999ce1ddcaf36449b","0e752cd5810949a3b18209b28d7a2140","6e02f8791c9e48b78c021ea8595e3b3b","717207d9eba54991965341318ec94bc9","9fc7bb65229a43e398901aa41cbd39f8","7779ac93d5904fb3a4c5119fcb654396","0fe2d3f25ba54c28aef651fa5717e8eb","73cd0d67943144aca01b750e2c01f713","d757163b176147b78bed8ced80e9eb92","b4e574016f21453ea505f47631496de7","d65791d1ceed4287a21536fe42ca291c","177c0e7c4ea04bdbb4e24b848d0201bc","e7b10fbbe0b44e78ade70f7fe3865cf6","bb96e72abe104abc9b06122e95fc63c4","5392b7a738ba4171aeabe6fb58a5a70d","eb3e3c56eda44a4c85903592e2e03b6b","2f9ca351f70c4255a128a19a2e59eb15","f8c1988c114b44dd9d9532ce1259fa33","ae5d3482d206457f94a9b2d0982f66e2","dda51bc672a644a1bb9fbefa5d52f878","25a1500a2a2d4bccaf739a09a11020cb","a03cafc9e95246ebb04bfcab9e3cc25d","40fb00c7d3564dbb8500a74d3b392ecb","931c96daf0e34159bb13d397d661f65d","c0a0c83b80914168810f874318a2e385","ae2c06088367461fb6996675edfe2420","b97fbd6f9dd14ca8939eba34315fa5ba","c489bee8b5164ba0a02bc530dc27c893","b5f17eeff5604093a55eb78f55862ba4","3b8375ba8f3844849ea2ea9f35524d79","2c4bfc4e253641f497533653b984446c","3c0a20955c634c8dab8edd8b757458ed","3b23f52a4cd4457a9f49df29b52a849e","2561f3fb25544ce0a9b19b73e3d8ed47","52ee4fe4b6e14f66b083aabf10a282fa","9558a52e83104d9e9ee2e9d6c87a6bd1","a2f9cc02748e4f868667bd6a449273f2","a9475146ff2f490e98130ed758f534e1","803718463e244894a777d67702a66ebd","accbd5b7bbd843e582336fbff2c8621b","c3abd3876a954a669f2bc89d010ec697","ba45104d7abb4a6fbf49e1ac9e805c0f","0810d65c5600411f93c844fa659b74ae","c2ebbc7ba053416ca40b4c73723a32a9","d99077394be64634a9e4a1c1ad1047d3","555b81f06e7a487991211fd52c236dd6","7b234d37b3f142e784e32833b7478cbe","f09efe6de757413b80664ad720fa7590","31a6ee1b43864a8cba918e504f7fc0e5","650b22162496489a8a2e7d0cf5a52f66","00ea27aed7b340458cf23650606dbccd","a43266a52a8b4c489328a0a13dfa4d2d","753fefa08a0f4702b9813b106840818a","b241f75b8415438f9b7c6d4c1837270e","176d1359e5e04abe98e22d9627af26e2","927a9779cc2b4655b06ef6088132f5b1","42f9dc4578954b3fadc3aac325294bba","80a02059be4b4cf299fc8bdc0c08b6e7","b267783bb3a5479eb734bf698d2ec9b3","879b559911d14430a2ac03a035aa4e3a","7831922b32cb4c5db04a0ad77934a0ae","8b0e469dc19341018ecba1643ab6b1cd","c52bfe6a1dbb45d08466f500b6e4225c","368857a95b1d4e4fb4b2520a043db99a","beb053d2ecc149b5ad850e9bc3edf17f","90e8b2a9350b4f039c93db0f8e31e57b","424b653360484e78a19f66ecc7e8cff0","03fee703646341bdab8c69a06d5a7c92","0655c1a1e9654ac7b718a55b62dea78c","a9ec4235d7c141c7b30704e6a6763864","21001b3175c04eed849e21d7d508b51d","8ea4995eb1d2446e8286cb1c5f6b654a","834b1427bdbd46758a2f6f046b48d566","e340e0db9fd446c882fe042804ede465","87a9dd014f3f4a8aae215c9bfa92da5e","c747f9a1908f48f587414679efb42cd3","06088c09367c433584ae617128c20a92","f92106692a0e41d2a5d96803fb43cc26","5a02b790acd24eef978b24be48fb4d61","1b164a4b39ad4b7c92870675f1710f32","8fdba70fdd4541a2a8467f46a0798cfe","2697f3fed7064927a290a917b08cfdc9","e547871501074183acc52ead3f62c051","c197a71427474cfe987c037e5a95908f","3f3b5220173045ccb63489c0eb6b984c","e3f7894a7e5841468410d0cfdbcaf4a8","f2656141cfcc4276afca9fa6818419f5","86b1881f4f5941fb943944a5413cfc3a","946646669d31480099cd0ed210c48f90","33954411a1a24dadbcca7da341381adf","d5a3c017863045e7912398e94ca580f3","4d35d5b6db034dc18ab08dcd95fbfa37","deb3df4b30d643b8b4913d7f51c26089","7adf2d51f1c9498ab4c1fbe35bc18122","2feeec4cd0404523a3c27fc8aac3df82","fe46e287793f4cfd9f44ec03863f3bc6","f4db3f07974f439e8083e10248fa2acb","bde9edc083ba455bb76474a54b9a3f50","3f6a2f24f8364e9a8342c4815d17d1a8","24714e74ffa842c0bd7894e19b21730c","99efdbb6a7e7455ea0848ddcd42f8332","d1c47ae58eda4544814cfe1ece8bca93","82270231e7b44b29a768c6f9ce611649","3700c8bc4ac7409ba242c2219220c2b5","d57d84fbfe9e43b1bc0ce7959c99aa8c","4e936fc2a35947a4aa0258e3fa7758f2","89fa2225a5764a529541bf43f5432ae7","f04007b9f9c24583bc2871fa2b8d16ee","7a54dfc0c5cd4e3c9da88146ea39b342","d20af2afb65f420aac1de2216cfc7f4e","6b75c3bd820c4660817818d3a8c157fe","6d70a41b213049eda867beb7220f395f","be3a60edb839414cbc21a954cbf379b9","3c2df00dc152472988b4c6e2da4528f9","c7cb47f9f66a4ef6a695f30b53359456","6c679104916641369e9c8550dccbf710","fe037746549b4839a1f11243d6df7b9a","f152c4998eb640358a48fe5d5f09d9ea","5e29a6d0c1bb4cbba07b645d3f0fc7c8","a4bd3d01a3b34db0b600e561b7210404","972db7f7faf54e7784513ba6d51c4631","80a1fca8f7e24bcca1e16fa971c6fec0","da2074c7e8d84ad6939d07155241dcfa","752f691e737641849c34cf01610eb1c4","37fcacebc14c4051bac45ff9f44ca621","44ca7f566e2b473bb41362cdb28574fd","6dfc7aa326da420c8b3083b37406e95d","3be7de930afa4f339fcb71cb75a7e43c","edde72b23c124eca98b7681615c26743","68836cd36d89460fa487e68819629843","39ae404c67814c4b8b234e1d1a51eb3f","b8424cc3b10541baaa95b812e10da96c","9e0bc79bef984748a54170693c142599","e7a584f9ec4f4a4ca35e2a7ce292126b","d2b385fdbe0e4cdba83712bed91fabc0","4f6bd710b25a402880b9b663f0b46226","cb2f0ea798524b88854c7765128937d8","9453e9143a2344049c188e1ce4af6fd9","1360638bb0884cecab22d7cfff8465fc","b8fdb475abde424e886ea690a5457443","d856ec17f01949e0aedd65b473e2af68","b839e547b0bb4affbb2006c4aafd0814","7d633ad9653b46a1bd552063b34109ba","25a8ed19779c449a93a57504663f41b3","b3f7590c31a843018d9a50e7b67807c5","5db0341d33d646ff85a434d4459c40f6","3c39f32d98c8495e9b270b34a422d062","1311f3787200458f9a41c20a31dfefdc","98b3dd699c564e98b2ae4718db57baf0","dcdae94b6e694f6c926a3b8e42a6e102","b8996e82cbb54c35aa4e97fc90d43a1e","758a107da0b04b4cbcfddd0c00351e8a","42cb9e803dcc44f99a7a0216200555c9","75586460f52847bab8dda841dfda241d","d88fcc0d90a34f64a5f67b6deac29458","fa85574463a240958c70a8be4284b43a","06f9e06963154933b309d0f86fe3080b","bfda9ac796324d5ba2ee117969e1491a","89b91017305647a58a6a269770173707","0334b7362e33444bbd297c7f8a985629","784effc3854540528004301fc4e5d63d","050d6ff850264206a069ca0bc166b143","563986a280734db19f906e55fc1abb47","811b08ea957b489a8545abcdbf055b8c","181854b5a5fb4468a56a8f071a002ea3","0c0b01beab3940b298c82034f6fb1ee6","9c5b73808e1f4a53ab6f4ad1266ff5b4","54ed708d51e04bd88125d2e97ddfccee","0112dbc45d534ec29a4c9826c989c9fb","b64ce01e88604128ae9884730dcebed6","cf95bea7ad074a9f9347f20cb0b8660a","55c09659485946b3823beefc3df62dde","33a8a3f5d0d0462bb96073e00274b423","415defc18f7b449b8520e33a2ea6da0e","3919b53edc2b433192d02f8639235595","9b78b0c5e37346cebf9999df9c525ab4","908402b696094e50be79cc04f9006030","01815aa9c0c74b8ea0f97f7b2e5591d9","d6ded37ac974486cb30b13d9e8d91bfd","4281faa484cb4e00bf1ca4204d67dedf","88060736577240b895b656301ef1da94","5d18da2665064e30a86951793bff9ee6","68f4aa2673684cc0bf8809ffa6a06e62","b0fc614ea75e46d7ad0c35e16ae997ca","0a588ffdc397430aac783fe451ef77ee","182d4d76f7664150b7cb2796fdbfd2ba","4a6c1740124b4d1996217fa7fe98dfd2","5fe7afbce7644f25a1fc17d4eb2cb3d8","8fb3ccb4bb254a12a6e6f983df8ecbed","602913a03a304906bd0a97a6faa5b121","9b6f59377cc9404bb291b87f93e8b7e0","9c3b8a83bf4f475a938ad3ab24966fea","7c82f5ec27d342d39a07b9e15f256fcb","a55bd60828864e918346fa2863f8b1de","00d0c1652285499e8f4d3fc1a1fab93d","1b493911d2724deb9601c6455589885b","34d1d335e23c4aebaa7e9d8f6c01bd81","db35f45715764ed393ef1233e46ede1c","cbe379be1f1c45e3a9df477a3ce44242","86621445d7ed4fe7872e92ddf1772123","b36bc3380cd24a60b57a1e31854d1706","e270416575fd4721bf10937e540320fa","a995dbd6cb684ef4b2b6b463bd71579c","71e09fedba2841c48d0ada023e873172","043dbbf62c3b4a0882fbce3dfc6f05ef","491bce6d596a45029452fe5d073107c7","e92cc7e8d0db4ec9986683dd8bc2fedb","3d52554d157b42e9926e86f75e5c5c03","43ce431fc5f14d308e4995c0af7b1e4a","a25cc2c88d424e23a2bc831cd53cf518","97b885471da64432a768b2005d61865d","c7c2b93f85fa44aa880166670e0586cc","2de26f5548a9459285ed8bb22683df86","391ded74c6b74ae396a52c93e718205b","71430ec051344e9c9a625de95bb6251c","9ad5d227ac494f6eb263d280af6dd3e0","572a8a37d3a64afd83ed710babd75540","74cc035f2055425e8c20e8c73801821d","aed739a6598b4370bd5609415b433cf2","e4325195922d4ecb90ea7eb7ce1336df","ef55549167504fe4bab5912438bc5e6b","a6affdb12eaa4371b94eed8667858918","4dbbcd44e91d420ab21947e585169aa6","ae59ad6df1544c708d4f888cbf69fb25","a4d9b72965764c49827d01cfc93065db"]);
 snapshots.d.records=snapshots.d.records.filter(r=>r.audience==='bl'||(!r.audience&&legacyPageBL.has(String(r.sourceId))));
 snapshots.d.records=mergePageUpdates(snapshots.d.records);
 // Stored snapshots may still contain the retired WorkBuddy address.
 for(const r of snapshots.b?.records||[]){r.url=SOURCE_URLS.b;r.cover=SOURCE_URLS.b+'posters/'+String(r.sourceId).replace(/[^A-Za-z0-9_-]/g,'_')+'.webp';}
 snapshots.a.records=uniqueFlowerRows(snapshots.a.records);
 for(const row of snapshots.a.records)if(row.sourceTitle&&flowerPunctuation.test(row.title))Object.assign(row,flowerNames(row.sourceTitle));
 const items=matchCatalog(snapshots);
 const pages=await shortMewPages(env);if(pages.length)snapshots.e=attachShortMew(items,pages);
 if(typeof COMPLETION_SEED!=='undefined')for(const r of items){
  if(r.completion===undefined)r.completion=completionOf(COMPLETION_SEED[r.source==='a'?'a:'+r.sourceTitle:r.id]);
 }
 for(const r of items)if(r.source==='b')r.completion=sweetCompletion(r.tags,r.completion);
 const groups=new Set(items.map(r=>r.autoGroup));
 const value={items,meta:{sourceRecordCount:items.length,dramaCount:groups.size,sources:['a','b','c','d',...(snapshots.e?['e']:[])].map(source=>({source,name:SOURCE_NAMES[source],count:snapshots[source]?.records.length||0,successAt:snapshots[source]?.successAt||null,sourceUpdatedAt:snapshots[source]?.sourceUpdatedAt||null,warning:snapshots[source]?.error?.match(/^(评分暂不可用|标签暂不可用)/)?snapshots[source].error:null,error:snapshots[source]?.error?.match(/^(评分暂不可用|标签暂不可用)/)?null:(snapshots[source]?.error||null)})),schedule:null}};
 liveCatalogCache={time:Date.now(),value};return value;
}
function catalogRoutes(items){const routes={'source-a':SOURCE_URLS.a,'source-b':SOURCE_URLS.b,'source-c':SOURCE_URLS.c,'source-d':SOURCE_URLS.d,'source-e':SOURCE_URLS.e};for(const r of items){routes[r.linkKey]=r.url;r.resources.forEach((link,i)=>routes[r.linkKey+'-resource-'+i]=link.url);}return routes;}
async function fetchSource(url,asText=false,headers={},timeout=20000){const response=await fetch(url,{headers:{accept:asText?'text/html':'application/json',...headers},signal:AbortSignal.timeout(timeout)});if(!response.ok){const error=Error('来源返回 HTTP '+response.status);error.status=response.status;throw error;}return asText?response.text():response.json();}
async function decodeSweetRatings(raw){if(!raw||typeof raw!=='object')throw Error('评分数据未准备好');if(raw._gz===1){if(typeof raw.d!=='string'||raw.d.length>8*1024*1024)throw Error('评分压缩数据异常');const bytes=Uint8Array.from(atob(raw.d),c=>c.charCodeAt(0));raw=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json();}if(!raw.r||typeof raw.r!=='object'||Array.isArray(raw.r))throw Error('评分格式不正确');return raw.r;}
async function fetchFlowerRatings(pause=ms=>new Promise(resolve=>setTimeout(resolve,ms))){
 let error='评分数据未准备好',fallback=null;const delays=[0,1000,14000,15000],timeouts=[8000,8000,12000,12000];
 for(let attempt=0;attempt<delays.length;attempt++){
  if(delays[attempt])await pause(delays[attempt]);
  try{
   const reviews=await fetchSource('https://api2.cloudofflower.ccwu.cc/summary?by=id',false,{'cache-control':'no-cache'},timeouts[attempt]);
   if((Array.isArray(reviews?.dramas)||Array.isArray(reviews?.reviews))&&(reviews.ready||(reviews.dramas||reviews.reviews).length)){
    if(reviews.ready&&!reviews.stale)return reviews;
    const cached={...reviews,ready:true,stale:true};
    if(!fallback||!Number.isFinite(Number(fallback.revision))||Number(cached.revision)>=Number(fallback.revision))fallback=cached;
    error='原站仍返回缓存评分，尚未取得最新评分';
   }else error=String(reviews?.error||error);
  }catch(reason){error=String(reason?.message||'请求失败');if(reason.status>=400&&reason.status<500&&reason.status!==429)break;}
 }
 return fallback||{error:error.slice(0,100)};
}
async function fetchSourceSnapshot(source,previous=[]){const fetchedAt=new Date().toISOString();
 if(source==='a'){const [raw,reviews,tagData,badgeData]=await Promise.all([fetchSource(SOURCE_URLS.a+'data.json'),fetchFlowerRatings(),fetchSource('https://api2.cloudofflower.ccwu.cc/tags?by=id',false,{'cache-control':'no-cache'}).catch(()=>null),fetchSource('https://api2.cloudofflower.ccwu.cc/drama-status',false,{},5000).catch(()=>null)]);const ratingsReady=(Array.isArray(reviews?.reviews)||Array.isArray(reviews?.dramas))&&reviews.ready;return {records:await normalizeFlower(raw,reviews,fetchedAt,previous,tagData,badgeData),warning:[ratingsReady?(reviews.stale?'评分暂不可用（实时）：重试后原站仍返回缓存，本次未取得实时评分':null):'评分暂不可用（接口）：已保留历史评分'+(typeof FLOWER_RATING_BACKUP!=='undefined'?'，缺失评分由 '+FLOWER_RATING_BACKUP.capturedAt.slice(0,10)+' 公开快照补充':'')+(reviews?.error?'（'+reviews.error+'）':''),Array.isArray(tagData?.tags)&&Array.isArray(tagData?.options)?null:'标签暂不可用：保留已有标签，接口恢复后自动补充'].filter(Boolean).join('；')||null,successAt:fetchedAt,sourceUpdatedAt:raw.generated};}
 if(source==='b'){const [raw,social]=await Promise.all([fetchSource(SOURCE_URLS.b+'api/select?table=drama_library&id=main'),fetchSource(SOURCE_URLS.b+'api/select?table=drama_library&id=guest_social').then(r=>{if(r.error)throw Error();return decodeSweetRatings(r.data?.data);}).catch(()=>null)]);if(raw.error||!Array.isArray(raw.data?.data))throw Error('来源数据未准备好');return {records:normalizeSweet(raw.data.data,fetchedAt,social,previous),warning:social?null:'评分暂不可用（新评分接口）：已保留可用的历史评分',successAt:fetchedAt,sourceUpdatedAt:raw.data.updated_at};}
 if(source==='d'){const raw=await fetchSource(SOURCE_URLS.d+'api/data');return {records:normalizePageVII(raw,fetchedAt),successAt:fetchedAt,sourceUpdatedAt:null};}
 const [raw,stats]=await Promise.all([fetchSource(SOURCE_URLS.c+'api/dramas'),fetchSource(SOURCE_URLS.c+'api/stats?all=1')]);return {records:normalizeCat(raw,stats,fetchedAt),successAt:fetchedAt,sourceUpdatedAt:null};
}
async function refreshStatus(env){await env.DB.prepare("UPDATE refresh_runs SET status='failed',finished_at=? WHERE status='running' AND started_at<=?").bind(new Date().toISOString(),new Date(Date.now()-300000).toISOString()).run();const run=await env.DB.prepare('SELECT * FROM refresh_runs ORDER BY started_at DESC LIMIT 1').first();return {lastRun:run?{startedAt:run.started_at,finishedAt:run.finished_at,status:run.status,summary:run.summary?JSON.parse(run.summary):null}:null,nextAllowedAt:null};}
async function storeSnapshot(env,source,snapshot){const revision=crypto.randomUUID(),statements=[];for(let i=0;i<snapshot.records.length;i+=20){const rows=snapshot.records.slice(i,i+20);statements.push(env.DB.prepare('INSERT INTO drama_intros(drama_id,source,title,description,updated_at) VALUES '+rows.map(()=>'(?,?,?,?,?)').join(',')+' ON CONFLICT(drama_id) DO UPDATE SET source=excluded.source,title=excluded.title,description=CASE WHEN excluded.description<>\'\' THEN excluded.description ELSE drama_intros.description END,updated_at=excluded.updated_at').bind(...rows.flatMap(r=>[r.id,source,r.sourceTitle,flowerIntroText(r.description),snapshot.successAt])));}for(let i=0;i<snapshot.records.length;i+=50)statements.push(env.DB.prepare('INSERT INTO source_snapshots (source,revision,chunk_index,payload) VALUES (?,?,?,?)').bind(source,revision,i/50,JSON.stringify(snapshot.records.slice(i,i+50))));statements.push(env.DB.prepare('INSERT INTO source_status (source,active_revision,success_at,attempt_at,source_updated_at,error) VALUES (?,?,?,?,?,NULL) ON CONFLICT(source) DO UPDATE SET active_revision=excluded.active_revision,success_at=excluded.success_at,attempt_at=excluded.attempt_at,source_updated_at=excluded.source_updated_at,error=NULL').bind(source,revision,snapshot.successAt,snapshot.successAt,snapshot.sourceUpdatedAt));if(snapshot.warning)statements.push(env.DB.prepare('UPDATE source_status SET error=? WHERE source=?').bind(snapshot.warning,source));await env.DB.batch(statements);await env.DB.prepare('DELETE FROM source_snapshots WHERE source=? AND revision<>?').bind(source,revision).run();}
async function refreshCatalog(request,env,ctx){
 if(request.method!=='POST')return json({error:'需要 POST'},405);
 // Policy: anonymous same-site visitors may refresh only these fixed public sources, only one refresh may run at a time sitewide.
 const origin=request.headers.get('origin');if(origin!=='https://drama-cross-search.eagertangerine4.chatgpt.site'&&origin!==new URL(request.url).origin)return json({error:'请从本站的更新按钮发起'},403);
 if(!/(?:^|;\s*)drama_visitor=[a-f0-9-]{36}(?:;|$)/.test(request.headers.get('cookie')||''))return json({error:'请先刷新网页再试，以取得访客更新权限'},401);
 const task=runCatalogRefresh(env);if(ctx?.waitUntil)ctx.waitUntil(task.catch(()=>{}));return task;
}
async function runCatalogRefresh(env){
 const now=Date.now(),slot=crypto.randomUUID();
 // Atomic claim across Worker instances; abandoned runs expire after five minutes.
 const lock=await env.DB.prepare("INSERT INTO refresh_runs (slot,started_at,status) SELECT ?,?,'running' WHERE NOT EXISTS (SELECT 1 FROM refresh_runs WHERE status='running' AND started_at>?)").bind(slot,new Date(now).toISOString(),new Date(now-300000).toISOString()).run();
 if(!lock.meta?.changes)return json({status:'already_started',message:'已有更新正在进行，请稍候再试'});
 try{
 const existing=await env.DB.prepare('SELECT source FROM source_status').all();for(const source of ['a','b','c','d'])if(!existing.results.some(r=>r.source===source))await storeSnapshot(env,source,SEED[source]||{records:[],successAt:null,sourceUpdatedAt:null});
 const previousCatalog=await getCatalog(env,true);
 const results=await Promise.allSettled(['a','b','c','d'].map(async source=>{
  const snapshot=await fetchSourceSnapshot(source,previousCatalog.items.filter(r=>r.source===source));const prev=previousCatalog.meta.sources.find(s=>s.source===source);if(!snapshot.records.length||prev.count&&snapshot.records.length<prev.count*.5)throw Error('记录数异常减少，保留旧数据');
  await storeSnapshot(env,source,snapshot);return {source,count:snapshot.records.length,warning:snapshot.warning||null};
 }));
 const summary=[];for(let i=0;i<results.length;i++){const source=['a','b','c','d'][i],r=results[i];if(r.status==='fulfilled')summary.push({...r.value,ok:true});else{const error=String(r.reason?.message||'同步失败').slice(0,180);await env.DB.prepare('UPDATE source_status SET attempt_at=?,error=? WHERE source=?').bind(new Date().toISOString(),error,source).run();summary.push({source,ok:false,error});}}
 const status=summary.every(r=>r.ok)?'succeeded':summary.some(r=>r.ok)?'partial':'failed';await env.DB.prepare('UPDATE refresh_runs SET status=?,finished_at=?,summary=? WHERE slot=?').bind(status,new Date().toISOString(),JSON.stringify(summary),slot).run();liveCatalogCache=null;return json({status,sources:summary,meta:(await getCatalog(env,true)).meta},status==='failed'?502:200);
 }catch(error){await env.DB.prepare("UPDATE refresh_runs SET status='failed',finished_at=? WHERE slot=?").bind(new Date().toISOString(),slot).run();liveCatalogCache=null;throw error;}
}

function topFlowerMessages(payload,id){
 if(Number(payload?.id)!==id||!Array.isArray(payload.items))throw Error('弹幕格式异常');
 return payload.items.filter(m=>typeof m?.text==='string'&&m.text.trim()&&Number.isSafeInteger(Number(m.n))&&Number(m.n)>=0)
  .sort((a,b)=>b.n-a.n).slice(0,15).map(m=>({text:m.text.trim(),likes:Number(m.n)}));
}
let oldFlowerIds;
async function flowerWall(url,env,ctx){
 const key=url.searchParams.get('record');
 if(!/^[a-zA-Z0-9_-]{1,100}$/.test(key||''))return json({error:'剧集编号无效'},400);
 const cache=globalThis.caches?.default,request=new Request(url.origin+'/api/flower-wall?record='+key);
 try{
  const hit=await cache?.match(request);
  if(hit)return hit;
  const record=(await getCatalog(env)).items.find(m=>m.source==='a'&&m.id===key);
  if(!record)return json({error:'找不到种花记录'},404);
  let id=Number(record.flowerId);
  // Snapshots stored before the numeric ID was retained.
  if(!id){
   if(!oldFlowerIds||Date.now()-oldFlowerIds.at>600000){
    const raw=await fetchSource(SOURCE_URLS.a+'data.json',false,{},7000);
    oldFlowerIds={at:Date.now(),map:new Map(raw.items.map(m=>[m.title,Number(m.id)]))};
   }
   id=oldFlowerIds.map.get(record.sourceTitle);
  }
  if(!Number.isSafeInteger(id)||id<1)return json({error:'无法匹配种花编号'},404);
  const payload=await fetchSource('https://api2.cloudofflower.ccwu.cc/dm?id='+id,false,{},8000);
  const response=json({items:topFlowerMessages(payload,id)});
  response.headers.set('cache-control','public, max-age=60, s-maxage=300');
  if(cache)ctx.waitUntil(cache.put(request,response.clone()).catch(()=>{}));
  return response;
 }catch{return json({error:'弹幕暂时无法读取'},502)}
}
