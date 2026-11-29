import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import vm from 'node:vm';import assert from 'node:assert/strict';import {spawnSync}from'node:child_process';
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'drama-watchlist-test-')),dbFile=path.join(tmp,'db.sqlite');
const python=`import json,sqlite3,sys
p=json.load(open(sys.argv[1]))
c=sqlite3.connect(p['file']);c.row_factory=sqlite3.Row;c.execute('PRAGMA foreign_keys=ON')
if 'schema' in p:
 c.executescript(p['schema']);c.commit();print('{}')
else:
 out=[]
 with c:
  for s in p['statements']:
   if 'LIKE' in s['sql'].upper() and any(isinstance(v,str) and len(v.encode())>50 for v in s.get('args',[])):
    raise sqlite3.OperationalError('LIKE or GLOB pattern too complex: SQLITE_ERROR')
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
 const a=browser(),b=browser(),other=browser(),creds={username:'BeforeRename',password:'manage-password'};const registered=await call(a,'/api/account/register',creds),id=registered.body.user.id;await call(b,'/api/account/login',creds);await call(other,'/api/account/register',{username:'OccupiedName',password:'other-password'});
 await call(a,'/api/account/favorites',{add:['a'],remove:[]});await call(a,'/api/account/watchlist',{ids:['a'],status:'watched'});await call(a,'/api/account/dislikes',{add:['b'],remove:[]});await call(a,'/api/account/personal',{operation:'manual',ids:['custom-account1234567'],title:'私人手动剧',text:'私人备注'});await call(a,'/api/account/personal',{operation:'vault',ids:['a'],value:true});
 assert.equal((await call(a,'/api/account/rename',{username:'AfterRename',password:'wrong-password'})).status,401);assert.equal((await call(a,'/api/account/rename',{username:'occupiedname',password:creds.password})).status,409);assert.equal((await call(a,'/api/account/rename',{username:'x',password:creds.password})).status,400);
 let r=await call(a,'/api/account/rename',{username:'AfterRename',password:creds.password});assert.equal(r.status,200);assert.equal(r.body.user.id,id);assert.equal((await call(b,'/api/account')).body.user.username,'AfterRename');assert.deepEqual((await call(a,'/api/account')).body.favorites,['a']);assert.ok((await call(a,'/api/account/personal')).body.personal.custom.length);
 assert.equal((await call(browser(),'/api/account/login',creds)).status,401);assert.equal((await call(browser(),'/api/account/login',{username:'AfterRename',password:creds.password})).status,200);
 assert.equal((await call(a,'/api/account/delete',{password:creds.password,confirmation:'不确认'})).status,400);assert.equal((await call(a,'/api/account/delete',{password:'wrong-password',confirmation:'注销账号'})).status,401);assert.ok((await call(a,'/api/account')).body.user);
 const forged=await worker.fetch(new Request(base+'/api/account/delete',{method:'POST',headers:{origin:'https://evil.test','content-type':'application/json',cookie:a.cookie},body:JSON.stringify({password:creds.password,confirmation:'注销账号'})}),env);assert.equal(forged.status,403);
 r=await call(a,'/api/account/delete',{password:creds.password,confirmation:'注销账号'});assert.equal(r.status,200);assert.equal(r.body.deleted,true);assert.equal((await call(b,'/api/account')).body.user,null);assert.equal((await call(a,'/api/account')).body.user,null);
 for(const table of ['account_sessions','account_favorites','account_watchlist','account_dislikes','account_personal','account_firebase_links','account_email_codes'])assert.equal(sql({statements:[{sql:`SELECT COUNT(*) AS n FROM ${table} WHERE account_id=?`,args:[id]}]})[0].results[0].n,0,table);
 assert.equal(sql({statements:[{sql:'SELECT COUNT(*) AS n FROM accounts WHERE id=?',args:[id]}]})[0].results[0].n,0);assert.ok((await call(other,'/api/account')).body.user);assert.equal((await call(browser(),'/api/account/login',{username:'AfterRename',password:creds.password})).status,401);
 console.log('PASS: password-protected rename preserves all records and login identity; explicit deletion clears private data and every session without affecting other accounts; CSRF protected');
}finally{fs.rmSync(tmp,{recursive:true,force:true});}
