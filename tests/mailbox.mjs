import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import vm from 'node:vm';import assert from 'node:assert/strict';import {spawnSync}from'node:child_process';
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'drama-account-test-')),dbFile=path.join(tmp,'db.sqlite');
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
const admin=browser(),guest=browser(),other=browser();
const mail=(w,action,data={})=>call(w,'/api/account/mail',{action,...data});
for(const [who,username] of [[admin,'tuittttt'],[other,'visitor']])assert.equal((await call(who,'/api/account/register',{username,password:'test-password-123'})).status,200);
await env.DB.prepare('UPDATE accounts SET created_at=1').run();
assert.equal((await mail(guest,'send',{content:'test'})).status,200);
for(const w of [guest,other])assert.equal((await mail(w,'inbox')).status,403);
await env.DB.prepare("UPDATE accounts SET username_key='renamed' WHERE username_key='tuittttt'").run();
await env.DB.prepare("UPDATE accounts SET username_key='tuittttt' WHERE username_key='visitor'").run();
assert.equal((await mail(other,"inbox")).status,403);
const post={title:'公告',content:'第一版',revision:0};
for(const w of [guest,other])assert.equal((await mail(w,'publish',post)).status,403);
assert.equal((await mail(admin,'publish',post)).status,200);
assert.equal((await mail(admin,'publish',post)).status,409);
assert.equal((await mail(admin,'publish',{...post,revision:1,content:'第二版'})).status,200);
assert.equal((await mail(guest,'notice')).body.notice.content,'第二版');
const box=await mail(admin,'inbox');console.log(box.body.stats);assert.equal(box.body.stats.unread,1);
await mail(admin,'read',{id:box.body.rows[0].id});assert.equal((await mail(admin,'inbox')).body.stats.unread,0);
for(let i=0;i<3;i++)assert.equal((await mail(other,'send',{content:'a'})).status,i===2?429:200);
console.log('ok')
}finally{fs.rmSync(tmp,{recursive:true,force:true});}
