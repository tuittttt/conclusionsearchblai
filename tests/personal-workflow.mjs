import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import vm from 'node:vm';import assert from 'node:assert/strict';import {spawnSync}from'node:child_process';
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'drama-watchlist-test-')),dbFile=path.join(tmp,'db.sqlite');
const python=`import json,sqlite3,sys
p=json.load(open(sys.argv[1]))
c=sqlite3.connect(p['file']);c.row_factory=sqlite3.Row
if 'schema' in p:
 c.executescript(p['schema']);c.commit();print('{}')
else:
 out=[]
 with c:
  for s in p['statements']:
   cur=c.execute(s['sql'],s.get('args',[]));rows=[dict(r) for r in cur.fetchall()] if cur.description else []
   out.append({'results':rows})
 print(json.dumps(out))`;
function sql(payload){const payloadFile=path.join(tmp,'query.json');fs.writeFileSync(payloadFile,JSON.stringify({file:dbFile,...payload}));const r=spawnSync('python',['-c',python,payloadFile],{stdio:['ignore','pipe','pipe'],encoding:'utf8',timeout:10000});if(r.status!==0)throw Error(r.stderr);return JSON.parse(r.stdout);}
sql({schema:fs.readdirSync('drizzle').filter(p=>p.endsWith('.sql')).sort().map(p=>fs.readFileSync('drizzle/'+p,'utf8').replaceAll('--> statement-breakpoint','')).join('\n')});
class Statement{constructor(sqlText,args=[]){this.sql=sqlText;this.args=args;}bind(...args){return new Statement(this.sql,args)}async all(){return sql({statements:[this]})[0]}async first(){return (await this.all()).results[0]||null}async run(){return this.all()}}
const env={DB:{prepare:s=>new Statement(s),batch:async statements=>sql({statements})}};
const src=fs.readFileSync('dist/server/index.js','utf8');const workerFile=path.join(tmp,'worker.mjs');fs.writeFileSync(workerFile,src);const {default:worker}=await import(workerFile);
const base='https://drama-cross-search.eagertangerine4.chatgpt.site';
const browser=()=>({cookie:''});
async function call(who,url,body){const headers={origin:base};if(who.cookie)headers.cookie=who.cookie;if(body)headers['content-type']='application/json';const r=await worker.fetch(new Request(base+url,{method:body?'POST':'GET',headers,body:body?JSON.stringify(body):undefined}),env);const set=r.headers.get('set-cookie');if(set)who.cookie=set.split(';')[0];return {status:r.status,body:await r.json()};}
try{
 const a=browser(),b=browser(),other=browser(),creds={username:'PersonalUser',password:'personal-password'};await call(a,'/api/account/register',creds);await call(b,'/api/account/login',creds);
 const change=(who,body)=>call(who,'/api/account/personal',body),read=async who=>(await call(who,'/api/account/personal')).body.personal;
 for(const [path,add,remove] of [
  ['personal',{operation:'like',ids:['quick'],value:true},{operation:'like',ids:['quick'],value:false}],
  ['watchlist',{ids:['quick'],status:'watched'},{ids:['quick'],status:null}],
  ['favorites',{add:['quick']},{remove:['quick']}]
 ]){
  const post=body=>call(a,'/api/account/'+path,{...body,delta:true});
  const result=await post(add);
  assert.equal(result.status,200,JSON.stringify(result.body));
  assert.equal(result.body.delta.rows[0].drama_id,'quick');
  assert.ok(result.body.delta.rows[0].stamp>0);
  assert.deepEqual((await post(remove)).body.delta.rows,[]);
 }
 assert.equal((await change(a,{operation:'like',ids:['a'],value:true})).status,200);assert.deepEqual((await read(b)).likes,['a']);
 await change(a,{operation:'vault',ids:['b'],value:true});assert.ok((await read(b)).likes.includes('b'));await change(a,{operation:'vault',ids:['c'],value:true});await change(a,{operation:'move',ids:['c'],beforeId:'b'});assert.deepEqual((await read(b)).vault,['c','b']);
 await change(a,{operation:'vault',ids:['c'],value:false});await change(a,{operation:'vault',ids:['d'],value:true});assert.deepEqual((await read(b)).vault,['b','d'],'append after removal preserves order');
 await call(a,'/api/account/dislikes',{add:['a'],remove:[]});assert.ok(!(await read(b)).likes.includes('a'));assert.equal((await change(a,{operation:'like',ids:['a'],value:true})).status,400);await change(a,{operation:'vault',ids:['a'],value:true});assert.ok(!(await read(b)).likes.includes('a'),'dislike blocks automatic vault like');
 await change(a,{operation:'following',ids:['follow-drama'],value:true});let follow=await read(b);assert.ok(follow.following.includes('follow-drama'));assert.equal((await call(b,'/api/account')).body.watchlist['follow-drama'],'want');
 await change(a,{operation:'folded',ids:['follow-drama'],value:true});assert.ok((await read(b)).folded.includes('follow-drama'));await change(a,{operation:'following',ids:['follow-drama'],value:false});assert.ok(!(await read(b)).following?.includes('follow-drama'));assert.equal((await call(b,'/api/account')).body.watchlist['follow-drama'],'want','unfollow keeps want');
 await change(a,{operation:'following',ids:['follow-drama'],value:true});await call(a,'/api/account/watchlist',{ids:['follow-drama'],status:'watched'});assert.ok(!(await read(b)).following?.includes('follow-drama'),'watched ends following');await change(a,{operation:'folded',ids:['follow-drama'],value:false});assert.ok(!(await read(b)).folded?.includes('follow-drama'));
 assert.equal((await change(a,{operation:'following',ids:['follow-drama'],value:'yes'})).status,400);console.log('PASS: following/folding sync, automatic want, cancellation preserves want, watched clears following');
 const text='字'.repeat(100);assert.equal((await change(a,{operation:'note',ids:['b'],text})).status,200);assert.equal((await read(b)).notes.b,text);assert.equal((await change(a,{operation:'note',ids:['b'],text:text+'字'})).status,400);
 await change(a,{operation:'merge',entries:[{id:'b',liked:true,vault:true,note:'guest overwrite'},{id:'new',liked:false,vault:true,note:'guest note'},{id:'a',liked:true,vault:true,note:''}]});const merged=await read(b);assert.equal(merged.notes.b,text);assert.equal(merged.notes.new,'guest note');assert.ok(merged.likes.includes('new'));assert.ok(!merged.likes.includes('a'));assert.deepEqual(merged.vault,['b','d','a','new']);await change(a,{operation:'move',ids:['new'],beforeId:'d'});assert.deepEqual((await read(b)).vault,['b','new','d','a']);await change(a,{operation:'move',ids:['b'],beforeId:null});assert.deepEqual((await read(b)).vault,['new','d','a','b']);
 await call(other,'/api/account/register',{username:'OtherPersonal',password:'another-password'});assert.deepEqual(await read(other),{likes:[],vault:[],notes:{}});assert.equal((await change(browser(),{operation:'note',ids:['b'],text:'bad'})).status,401);assert.equal((await change(a,{operation:'note',ids:['<script>'],text:'bad'})).status,400);
 const forged=await worker.fetch(new Request(base+'/api/account/personal',{method:'POST',headers:{origin:'https://evil.test','content-type':'application/json',cookie:a.cookie},body:JSON.stringify({operation:'like',ids:['b'],value:true})}),env);assert.equal(forged.status,403);

 let timedLike=await change(b,{operation:'like',ids:['timed-like'],value:true});assert.ok(timedLike.body.listTimes.likes['timed-like']>0);const likeTime=timedLike.body.listTimes.likes['timed-like'];await change(b,{operation:'like',ids:['timed-like'],value:true});assert.equal((await call(b,'/api/account/personal')).body.listTimes.likes['timed-like'],likeTime);await change(b,{operation:'like',ids:['timed-like'],value:false});assert.ok(!Object.hasOwn((await call(b,'/api/account/personal')).body.listTimes.likes,'timed-like'));await change(b,{operation:'merge',entries:[{id:'imported-like',liked:true,vault:false,note:'',likedAt:123456}]});assert.equal((await call(b,'/api/account/personal')).body.listTimes.likes['imported-like'],123456);
 const customId='custom-1234567890abcdef';let manual=await change(b,{operation:'manual',ids:[customId],title:'我自己看的剧',text:'私人观后感'});assert.equal(manual.status,200);assert.equal(manual.body.watchlist[customId],'watched');assert.equal((await read(b)).custom[0].title,'我自己看的剧');const originalAddedAt=(await read(b)).custom.find(r=>r.id===customId).addedAt;assert.ok(Number.isSafeInteger(originalAddedAt)&&originalAddedAt>0);assert.equal((await read(b)).notes[customId],'私人观后感');assert.ok(!(await read(other)).custom);await change(b,{operation:'manual',ids:[customId],title:'修改后的剧名',text:'改过的备注'});assert.equal((await read(b)).custom.length,1);assert.equal((await read(b)).custom[0].title,'修改后的剧名');assert.equal((await read(b)).custom.find(r=>r.id===customId).addedAt,originalAddedAt,'editing preserves addition time');await change(b,{operation:'merge',entries:[{id:'custom-guest123456789',liked:true,vault:false,note:'guest memo',customTitle:'访客手动剧',customDate:'2026-11-28',customAddedAt:Date.UTC(2026,10,28,7,30)}]});assert.equal((await read(b)).custom.find(r=>r.id==='custom-guest123456789').title,'访客手动剧');assert.equal((await read(b)).custom.find(r=>r.id==='custom-guest123456789').addedAt,Date.UTC(2026,10,28,7,30));assert.ok(!(await read(other)).custom);assert.equal((await change(b,{operation:'manual',ids:[customId],title:'',text:''})).status,400);await change(b,{operation:'vault',ids:[customId],value:true});assert.ok((await read(b)).vault.includes(customId));assert.ok((await read(b)).likes.includes(customId));

 await change(other,{operation:'manual',ids:[customId],title:'另一账号的独立剧集',text:'保留'});
 await call(b,'/api/account/favorites',{add:[customId],remove:[]});await call(b,'/api/account/dislikes',{add:[customId],remove:[]});
 assert.equal((await change(b,{operation:'manual-delete',ids:[customId]})).status,400,'confirmation required');
 assert.equal((await change(b,{operation:'manual-delete',ids:['b'],confirmed:true})).status,400,'source dramas cannot be deleted');
 assert.equal((await change(a,{operation:'manual-delete',ids:['custom-notowned12345'],confirmed:true})).status,400);
 const deleted=await change(b,{operation:'manual-delete',ids:[customId],confirmed:true});assert.equal(deleted.status,200);assert.ok(!deleted.body.personal.custom?.some(r=>r.id===customId));assert.ok(!deleted.body.personal.likes.includes(customId));assert.ok(!deleted.body.personal.vault.includes(customId));assert.ok(!deleted.body.personal.notes[customId]);assert.ok(!deleted.body.watchlist[customId]);
 const afterDelete=await call(b,'/api/account');assert.ok(!afterDelete.body.favorites.includes(customId));assert.ok(!afterDelete.body.dislikes.includes(customId));assert.ok((await read(other)).custom.some(r=>r.id===customId),'other account preserved');assert.equal((await change(b,{operation:'manual-delete',ids:[customId],confirmed:true})).status,400);
 console.log('PASS: manual deletion requires confirmation and ownership, removes private marks, preserves other accounts and source dramas');
 await change(a,{operation:'note',ids:['b'],text:''});assert.ok(!Object.hasOwn((await read(b)).notes,'b'));await call(a,'/api/account/logout',{});assert.deepEqual(await read(a),{likes:[],vault:[],notes:{}});assert.ok((await read(b)).vault.includes('b'));
 console.log('PASS: personal likes/vault/notes sync, default vault likes, dislike exclusion, stable reorder, Unicode note limit, cloud-first merge, validation, CSRF and account isolation');
}finally{fs.rmSync(tmp,{recursive:true,force:true});}
