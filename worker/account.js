const ACCOUNT_COOKIE='__Host-drama_session',ACCOUNT_SESSION_MS=30*86400000;
const randomAccountToken=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
const equalAccountHash=(a,b)=>{if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let n=0;for(let i=0;i<a.length;i++)n|=a.charCodeAt(i)^b.charCodeAt(i);return n===0;};
async function accountPasswordHash(password,salt){const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);const result=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:new TextEncoder().encode(salt),iterations:100000},key,256);return Array.from(new Uint8Array(result),b=>b.toString(16).padStart(2,'0')).join('');}
async function accountEndpoint(request,env){
 const path=new URL(request.url).pathname;if(!['/api/account/reads','/api/account/mail','/api/account','/api/account/register','/api/account/login','/api/account/logout','/api/account/recover','/api/account/favorites','/api/account/dislikes','/api/account/watchlist','/api/account/personal','/api/account/rename','/api/account/delete','/api/account/email/send','/api/account/email/bind','/api/account/email/reset','/api/account/firebase/register','/api/account/firebase/bind','/api/account/firebase/reset-email','/api/account/firebase/action'].includes(path))return null;
 const pendingCookies=[];let managementStage='';
 const reply=async(body,status=200,cookie,maxAge=2592000)=>{if(body.user?.id){const id=body.user.id;body.listTimes={};if(body.watchlist)body.listTimes.watch=Object.fromEntries((await env.DB.prepare('SELECT drama_id,updated_at FROM account_watchlist WHERE account_id=?').bind(id).all()).results.map(r=>[r.drama_id,r.updated_at]));if(body.favorites)body.listTimes.favorites=Object.fromEntries((await env.DB.prepare('SELECT drama_id,created_at FROM account_favorites WHERE account_id=?').bind(id).all()).results.map(r=>[r.drama_id,r.created_at]));if(body.personal)body.listTimes.likes=Object.fromEntries((await env.DB.prepare('SELECT drama_id,liked_at FROM account_personal WHERE account_id=? AND liked=1').bind(id).all()).results.map(r=>[r.drama_id,r.liked_at]));}const r=json(body,status);if(cookie!==undefined)r.headers.set('set-cookie',`${ACCOUNT_COOKIE}=${cookie}; Path=/; Max-Age=${cookie?maxAge:0}; HttpOnly; Secure; SameSite=Lax`);for(const value of pendingCookies)r.headers.append('set-cookie',value);return r;};
 const importedTime=(times,id)=>Number.isSafeInteger(times?.[id])&&times[id]>0&&times[id]<=Date.now()+300000?times[id]:0;
 const now=Date.now(),token=(request.headers.get('cookie')||'').match(/(?:^|;\s*)__Host-drama_session=([a-f0-9]{64})(?:;|$)/)?.[1];
 let sessionPromise;const session=()=>sessionPromise||=(async()=>{const active=token?await env.DB.prepare('SELECT a.id,a.username,a.email FROM account_sessions s JOIN accounts a ON a.id=s.account_id WHERE s.token_hash=? AND s.expires_at>?').bind(await digest(token),now).first():null;if(active)return active;const raw=(request.headers.get('cookie')||'').match(/(?:^|;\s*)__Host-drama_firebase_refresh=([^;]+)/)?.[1];if(!raw||raw.length>6000||!accountFirebaseConfigured(env))return null;try{const refresh=decodeURIComponent(raw),identity=await firebaseIdentity(env,await firebaseRequest(env,'',{grant_type:'refresh_token',refresh_token:refresh},true));if(!identity.verified)throw Error('unverified');const link=await env.DB.prepare('SELECT account_id FROM account_firebase_links WHERE firebase_uid=? AND verified=1').bind(identity.uid).first();if(!link?.account_id){pendingCookies.push(firebaseCookie(''));return null;}const user=await firebaseLocalUser(env,identity),next=randomAccountToken(),expires=Math.min(Date.now()+3600000,identity.expiresAt);await env.DB.batch([env.DB.prepare('DELETE FROM account_sessions WHERE expires_at<=?').bind(now),env.DB.prepare('INSERT INTO account_sessions(token_hash,account_id,expires_at) VALUES (?,?,?)').bind(await digest(next),user.id,expires)]);pendingCookies.push(`${ACCOUNT_COOKIE}=${next}; Path=/; Max-Age=${Math.max(1,Math.floor((expires-Date.now())/1000))}; HttpOnly; Secure; SameSite=Lax`,firebaseCookie(identity.refreshToken||refresh));return user;}catch(error){if(error.publicStatus===503)throw error;pendingCookies.push(firebaseCookie(''));return null;}})();
 const favorites=async id=>(await env.DB.prepare('SELECT drama_id FROM account_favorites WHERE account_id=? ORDER BY created_at,drama_id').bind(id).all()).results.map(r=>r.drama_id);
 const dislikes=async id=>(await env.DB.prepare('SELECT drama_id FROM account_dislikes WHERE account_id=? ORDER BY created_at,drama_id').bind(id).all()).results.map(r=>r.drama_id);
 const watchlist=async id=>Object.fromEntries((await env.DB.prepare('SELECT drama_id,status FROM account_watchlist WHERE account_id=?').bind(id).all()).results.map(r=>[r.drama_id,r.status]));
 const signedIn=async(user,recoveryCode,identity)=>{const next=randomAccountToken(),lifetime=identity?Math.max(1000,Math.min(3600000,identity.expiresAt-Date.now())):ACCOUNT_SESSION_MS;if(identity?.refreshToken)pendingCookies.push(firebaseCookie(identity.refreshToken));await env.DB.batch([env.DB.prepare('DELETE FROM account_sessions WHERE expires_at<=?').bind(now),env.DB.prepare('INSERT INTO account_sessions(token_hash,account_id,expires_at) VALUES (?,?,?)').bind(await digest(next),user.id,now+lifetime)]);return reply({user:{id:user.id,username:user.username,email:user.email||null},emailEnabled:accountEmailConfigured(env),emailProvider:accountEmailProvider(env),favorites:await favorites(user.id),dislikes:await dislikes(user.id),watchlist:await watchlist(user.id),...(recoveryCode?{recoveryCode}:{})},200,next,Math.floor(lifetime/1000));};
 try{
  if(request.method==='GET'&&path==='/api/account'){const user=await session();return reply({user:user||null,emailEnabled:accountEmailConfigured(env),emailProvider:accountEmailProvider(env),favorites:user?await favorites(user.id):[],dislikes:user?await dislikes(user.id):[],watchlist:user?await watchlist(user.id):{}});}
  if(request.method==='GET'&&path==='/api/account/personal'){const user=await session();return reply({user:user||null,personal:user?await readPersonal(env,user.id):{likes:[],vault:[],notes:{}}});}
  if(request.method!=='POST')return reply({error:'不支持的请求方式'},405);
  if(request.headers.get('origin')!==new URL(request.url).origin)return reply({error:'请从本站操作'},403);
  if(!(request.headers.get('content-type')||'').startsWith('application/json'))return reply({error:'需要 JSON 请求'},415);
  if(Number(request.headers.get('content-length')||0)>32768)return reply({error:'请求内容过长'},413);const text=await request.text();if(text.length>32768)return reply({error:'请求内容过长'},413);let body;try{body=JSON.parse(text);}catch{return reply({error:'请求格式不正确'},400);}if(!body||typeof body!=='object'||Array.isArray(body))return reply({error:'请求格式不正确'},400);
  if(path==='/api/account/reads'){
   const user=await session();
   if(!user||body.uid!==user.id)return reply({error:'请重新登录'},401);
   const keys=body.keys;
   if(!Array.isArray(keys)||keys.length>12||keys.some(k=>typeof k!=='string'||k.length>1024||!/^([pf]):./.test(k)))return reply({error:'无效的已读记录'},400);
   await env.DB.prepare('CREATE TABLE IF NOT EXISTS account_reads (account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, version TEXT NOT NULL, stamp INTEGER NOT NULL, PRIMARY KEY(account_id,version))').run();
   if(keys.length){
    await env.DB.batch([
     env.DB.prepare('INSERT OR IGNORE INTO account_reads(account_id,version,stamp) SELECT ?,value,? FROM json_each(?)').bind(user.id,now,JSON.stringify(keys)),
     env.DB.prepare('DELETE FROM account_reads WHERE account_id=? AND rowid IN (SELECT rowid FROM account_reads WHERE account_id=? ORDER BY stamp DESC,rowid DESC LIMIT -1 OFFSET 5000)').bind(user.id,user.id)
    ]);
    return reply({uid:user.id,keys});
   }
   const rows=await env.DB.prepare('SELECT version FROM account_reads WHERE account_id=?').bind(user.id).all();
   return reply({uid:user.id,keys:rows.results.map(r=>r.version)});
  }
  if(path==='/api/account/mail')return await siteMailbox(env,request,body,session,reply);
  if(path==='/api/account/firebase/register')return reply(await firebaseStartRegistration(request,env,body));
  if(path==='/api/account/firebase/bind'){const result=await firebaseBindEmail(request,env,body,await session());if(result.verificationPending)return reply(result);if(result.alreadyBound)return reply({user:result.user,favorites:await favorites(result.user.id),dislikes:await dislikes(result.user.id),watchlist:await watchlist(result.user.id),emailEnabled:true,emailProvider:'firebase'});return signedIn(result.user,undefined,result.identity);}
  if(path==='/api/account/firebase/reset-email'){const email=normalizeAccountEmail(body.email);if(!validAccountEmail(email))return reply({error:'请填写有效邮箱'},400);await accountEmailLimit(env,'firebase-reset:'+await digest(request.headers.get('cf-connecting-ip')||'unknown'),5,now);await accountEmailLimit(env,'firebase-reset-email:'+await digest(email),5,now);await accountEmailLimit(env,'firebase-mail-total',90,now,86400000);await accountEmailLimit(env,'firebase-reset-minute:'+await digest(email),1,now,60000);try{await firebaseRequest(env,'sendOobCode',{requestType:'PASSWORD_RESET',email,continueUrl:new URL(request.url).origin});}catch(error){if(!['EMAIL_NOT_FOUND','INVALID_LOGIN_CREDENTIALS'].includes(error.firebaseCode))throw error;}return reply({message:'如果该邮箱已注册，找回密码的邮件将发送到该邮箱。请点击邮件中的链接设置新密码，然后返回登录。'});}
  if(path==='/api/account/firebase/action'){if(typeof body.oobCode!=='string'||body.oobCode.length<10||body.oobCode.length>2048)return reply({error:'邮件链接无效'},400);await accountEmailLimit(env,'firebase-action:'+await digest(request.headers.get('cf-connecting-ip')||'unknown'),15,now);if(body.mode==='verifyEmail'){await firebaseRequest(env,'update',{oobCode:body.oobCode});return reply({message:'邮箱验证成功！可以返回登录或完成邮箱绑定。'});}if(body.mode==='resetPassword'){const info=await firebaseRequest(env,'resetPassword',{oobCode:body.oobCode});if(body.password===undefined)return reply({email:info.email});if(typeof body.password!=='string'||body.password.length<8||body.password.length>128)return reply({error:'新密码需 8～128 个字符'},400);await firebaseRequest(env,'resetPassword',{oobCode:body.oobCode,newPassword:body.password});const user=await env.DB.prepare('SELECT id FROM accounts WHERE email=?').bind(normalizeAccountEmail(info.email)).first();if(user)await env.DB.prepare('DELETE FROM account_sessions WHERE account_id=?').bind(user.id).run();pendingCookies.push(firebaseCookie(''));return reply({message:'密码已重设，请使用邮箱和新密码登录'},200,'');}return reply({error:'暂不支持这种邮件操作'},400);}
  if(path==='/api/account/email/send')return reply(await requestAccountEmail(request,env,body,await session()));
  if(path==='/api/account/email/bind'){const user=await session();if(!user)return reply({error:'请先登录'},401);const email=normalizeAccountEmail(body.email);const owner=await env.DB.prepare('SELECT id FROM accounts WHERE email=?').bind(email).first();if(owner&&owner.id!==user.id)return reply({error:'此邮箱已绑定其他账号'},409);await consumeAccountEmail(env,{...body,purpose:'bind',accountId:user.id});await env.DB.prepare('UPDATE accounts SET email=? WHERE id=?').bind(email,user.id).run();return reply({user:{...user,email},favorites:await favorites(user.id),dislikes:await dislikes(user.id),watchlist:await watchlist(user.id),emailEnabled:true});}
  if(path==='/api/account/email/reset'){if(typeof body.password!=='string'||body.password.length<8||body.password.length>128)return reply({error:'新密码需 8～128 个字符'},400);const code=await consumeAccountEmail(env,{...body,purpose:'reset'});const user=code.account_id?await env.DB.prepare('SELECT id,username,email FROM accounts WHERE id=? AND email=?').bind(code.account_id,code.email).first():null;if(!user)return reply({error:'邮箱或验证码不正确'},401);const salt=randomAccountToken(),recoveryCode=randomAccountToken();await env.DB.batch([env.DB.prepare('UPDATE accounts SET password_salt=?,password_hash=?,recovery_hash=? WHERE id=?').bind(salt,await accountPasswordHash(body.password,salt),await digest(recoveryCode),user.id),env.DB.prepare('DELETE FROM account_sessions WHERE account_id=?').bind(user.id)]);return signedIn(user,recoveryCode);}
  if(path==='/api/account/logout'){pendingCookies.push(firebaseCookie(''));if(token)await env.DB.prepare('DELETE FROM account_sessions WHERE token_hash=?').bind(await digest(token)).run();return reply({user:null,favorites:[],dislikes:[],watchlist:{}},200,'');}
  if(path==='/api/account/rename'||path==='/api/account/delete'){
   managementStage='session';const user=await session();if(!user)return reply({error:'请先登录'},401);const deleting=path.endsWith('/delete'),name=typeof body.username==='string'?body.username.normalize('NFKC').trim():'';
   if(deleting&&body.confirmation!=='注销账号')return reply({error:'请输入“注销账号”以确认永久删除'},400);
   if(!deleting&&!/^[\p{L}\p{N}_-]{3,30}$/u.test(name))return reply({error:'用户名需 3～30 个字母、汉字、数字或下划线'},400);
   if(typeof body.password!=='string'||body.password.length<8||body.password.length>128)return reply({error:'请输入当前密码'},400);
   managementStage='verify';const rateKey=`manage:${user.id}:${Math.floor(now/900000)}`;await env.DB.prepare('INSERT INTO account_rate_limits(key,attempts,expires_at) VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET attempts=attempts+1').bind(rateKey,now+900000).run();const rate=await env.DB.prepare('SELECT attempts FROM account_rate_limits WHERE key=?').bind(rateKey).first();if(rate.attempts>10)return reply({error:'尝试次数较多，请 15 分钟后再试'},429);
   const stored=await env.DB.prepare('SELECT * FROM accounts WHERE id=?').bind(user.id).first(),link=await env.DB.prepare('SELECT firebase_uid FROM account_firebase_links WHERE account_id=? AND verified=1').bind(user.id).first(),proofKey='delete-confirmed:'+user.id+':'+await digest(request.headers.get('cookie')||''),proof=deleting?await env.DB.prepare('SELECT expires_at FROM account_rate_limits WHERE key=?').bind(proofKey).first():null;
   let identity;if(!(deleting&&proof?.expires_at>now)){
    if(link){if(!accountFirebaseConfigured(env))return reply({error:'邮箱身份服务暂不可用，请稍后重试'},503);identity=await firebaseSignIn(env,user.email,body.password);if(!identity.verified||identity.uid!==link.firebase_uid)return reply({error:'密码或邮箱身份不正确'},401);}
    else if(!stored||!equalAccountHash(await accountPasswordHash(body.password,stored.password_salt),stored.password_hash))return reply({error:'当前密码不正确'},401);
   }
   if(!deleting){const changed=await env.DB.prepare('UPDATE accounts SET username=?,username_key=? WHERE id=? AND NOT EXISTS(SELECT 1 FROM accounts WHERE username_key=? AND id<>?) RETURNING id').bind(name,name.toLowerCase(),user.id,name.toLowerCase(),user.id).first();if(!changed)return reply({error:'这个用户名已被使用'},409);await env.DB.prepare('UPDATE account_firebase_links SET desired_username=? WHERE account_id=?').bind(name,user.id).run();return reply({user:{...user,username:name}});}
   if(link&&identity){await firebaseRequest(env,'delete',{idToken:identity.idToken});await env.DB.prepare('INSERT INTO account_rate_limits(key,attempts,expires_at) VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET expires_at=excluded.expires_at').bind(proofKey,now+600000).run();}
   // Literal prefixes avoid D1's shorter LIKE/GLOB pattern limit for UUID-scoped keys.
   managementStage='cleanup';const tables=['account_sessions','account_favorites','account_watchlist','account_dislikes','account_personal','account_firebase_links'];const deletes=tables.map(table=>env.DB.prepare(`DELETE FROM ${table} WHERE account_id=?`).bind(user.id));deletes.push(env.DB.prepare('DELETE FROM account_email_codes WHERE account_id=? OR (? IS NOT NULL AND email=?)').bind(user.id,user.email||null,user.email||null),env.DB.prepare('DELETE FROM account_rate_limits WHERE instr(key,?)=1 OR instr(key,?)=1').bind('delete-confirmed:'+user.id+':','manage:'+user.id+':'),env.DB.prepare('DELETE FROM accounts WHERE id=?').bind(user.id));await env.DB.batch(deletes);pendingCookies.length=0;pendingCookies.push(firebaseCookie(''));return reply({user:null,deleted:true},200,'');
  }
  // Return only the rows touched by a single list action, in the same D1 transaction.
  async function changedRows(user,kind,ids,statements,query){
   statements.push(env.DB.prepare(query+' AND drama_id IN (SELECT value FROM json_each(?))').bind(user.id,JSON.stringify(ids)));
   const results=await env.DB.batch(statements);
   return reply({user,delta:{kind,ids,rows:results.at(-1).results}});
  }
  if(path==='/api/account/personal'&&body.delta===true&&body.operation==='like'){
   const user=await session();if(!user)return reply({error:'请先登录'},401);
   const {ids,value}=body;
   if(!Array.isArray(ids)||!ids.length||ids.length>200||ids.some(id=>typeof id!=='string'||!/^[A-Za-z0-9_-]{1,200}$/.test(id))||typeof value!=='boolean')return reply({error:'标记格式不正确'},400);
   const keys=JSON.stringify([...new Set(ids)]);
   const check=await env.DB.prepare(`WITH requested AS (SELECT value AS id FROM json_each(?))
    SELECT (SELECT COUNT(*) FROM account_personal WHERE account_id=?)+(SELECT COUNT(*) FROM requested WHERE id NOT IN (SELECT drama_id FROM account_personal WHERE account_id=?)) AS total,
    EXISTS(SELECT 1 FROM account_dislikes WHERE account_id=? AND drama_id IN (SELECT id FROM requested)) AS blocked`).bind(keys,user.id,user.id,user.id).first();
   if(value&&check.blocked)return reply({error:'已狠踩的剧集不能点赞，请先取消狠踩'},400);
   if(check.total>5000)return reply({error:'最多保存 5000 条个人剧集记录'},400);
   const write=env.DB.prepare(`INSERT INTO account_personal(account_id,drama_id,liked,liked_at)
    SELECT ?,value,?,? FROM json_each(?) WHERE true
    ON CONFLICT(account_id,drama_id) DO UPDATE SET liked=excluded.liked,
    liked_at=CASE WHEN liked=1 AND excluded.liked=1 THEN liked_at ELSE excluded.liked_at END`).bind(user.id,+value,value?now:0,keys);
   return await changedRows(user,'likes',ids,[write],'SELECT drama_id,liked_at AS stamp FROM account_personal WHERE liked=1 AND account_id=?');
  }
  if(path==='/api/account/personal'){const user=await session();if(!user)return reply({error:'请先登录'},401);try{return reply({user,personal:await mutatePersonal(env,user.id,body),watchlist:await watchlist(user.id)});}catch(error){if(error.publicStatus)return reply({error:error.message},error.publicStatus);throw error;}}
  if(path==='/api/account/watchlist'){
   const user=await session();if(!user)return reply({error:'登录已过期，请重新登录'},401);const ids=body.ids,status=body.status;
   if(!Array.isArray(ids)||!ids.length||ids.length>200||ids.some(id=>typeof id!=='string'||!/^[A-Za-z0-9_-]{1,200}$/.test(id))||![null,'watched','want'].includes(status)||(body.merge!==undefined&&typeof body.merge!=='boolean'))return reply({error:'清单数据格式不正确'},400);
   const current=await watchlist(user.id);if(status&&Object.keys(current).length+[...new Set(ids)].filter(id=>!Object.hasOwn(current,id)).length>5000)return reply({error:'最多标记 5000 条剧集记录'},400);
   const statements=[...new Set(ids)].map(id=>status?env.DB.prepare(body.merge?'INSERT OR IGNORE INTO account_watchlist(account_id,drama_id,status,updated_at) VALUES (?,?,?,?)':'INSERT INTO account_watchlist(account_id,drama_id,status,updated_at) VALUES (?,?,?,?) ON CONFLICT(account_id,drama_id) DO UPDATE SET status=excluded.status,updated_at=CASE WHEN account_watchlist.status=excluded.status THEN account_watchlist.updated_at ELSE excluded.updated_at END').bind(user.id,id,status,body.merge?importedTime(body.addedAt,id):now):env.DB.prepare('DELETE FROM account_watchlist WHERE account_id=? AND drama_id=?').bind(user.id,id));if(!body.merge&&status!=='want')for(const id of new Set(ids))statements.push(env.DB.prepare('UPDATE account_personal SET following=0 WHERE account_id=? AND drama_id=?').bind(user.id,id));if(body.delta===true&&!body.merge)return await changedRows(user,'watch',ids,statements,'SELECT drama_id,status,updated_at AS stamp FROM account_watchlist WHERE account_id=?');await env.DB.batch(statements);return reply({user,watchlist:await watchlist(user.id)});
  }
  if(path==='/api/account/dislikes'){
   const user=await session();if(!user)return reply({error:'登录已过期，请重新登录',code:'login_required'},401);
   const add=body.add??[],remove=body.remove??[];if(!Array.isArray(add)||!Array.isArray(remove)||add.length+remove.length>200||[...add,...remove].some(id=>typeof id!=='string'||!/^[A-Za-z0-9_-]{1,200}$/.test(id)))return reply({error:'狠踩记录数据格式不正确'},400);
   const count=await env.DB.prepare('SELECT COUNT(*) AS n FROM account_dislikes WHERE account_id=?').bind(user.id).first();if(count.n+new Set(add).size>5000)return reply({error:'最多保存 5000 条狠踩记录'},400);
   const statements=[...new Set(remove)].map(id=>env.DB.prepare('DELETE FROM account_dislikes WHERE account_id=? AND drama_id=?').bind(user.id,id));for(const id of new Set(add))statements.push(env.DB.prepare('INSERT OR IGNORE INTO account_dislikes(account_id,drama_id,created_at) VALUES (?,?,?)').bind(user.id,id,now));if(statements.length)await env.DB.batch(statements);return reply({user,dislikes:await dislikes(user.id)});
  }
  if(path==='/api/account/favorites'){
   const user=await session();if(!user)return reply({error:'登录已过期，请重新登录',code:'login_required'},401);
   const add=body.add??[],remove=body.remove??[];if(!Array.isArray(add)||!Array.isArray(remove)||add.length+remove.length>200||[...add,...remove].some(id=>typeof id!=='string'||!/^[A-Za-z0-9_-]{1,200}$/.test(id)))return reply({error:'收藏数据格式不正确'},400);
   const count=await env.DB.prepare('SELECT COUNT(*) AS n FROM account_favorites WHERE account_id=?').bind(user.id).first();if(count.n+new Set(add).size>5000)return reply({error:'最多保存 5000 条收藏'},400);
   const statements=[...new Set(remove)].map(id=>env.DB.prepare('DELETE FROM account_favorites WHERE account_id=? AND drama_id=?').bind(user.id,id));for(const id of new Set(add))statements.push(env.DB.prepare('INSERT OR IGNORE INTO account_favorites(account_id,drama_id,created_at) VALUES (?,?,?)').bind(user.id,id,body.merge?importedTime(body.addedAt,id):now));if(body.delta===true&&!body.merge)return await changedRows(user,'favorites',[...add,...remove],statements,'SELECT drama_id,created_at AS stamp FROM account_favorites WHERE account_id=?');if(statements.length)await env.DB.batch(statements);return reply({user,favorites:await favorites(user.id),dislikes:await dislikes(user.id),watchlist:await watchlist(user.id)});
  }
  const scope=path.split('/').at(-1),ip=await digest(request.headers.get('cf-connecting-ip')||'unknown'),rateKey=`${scope}:${ip}:${Math.floor(now/900000)}`;
  await env.DB.batch([env.DB.prepare('DELETE FROM account_rate_limits WHERE expires_at<?').bind(now-86400000),env.DB.prepare('INSERT INTO account_rate_limits(key,attempts,expires_at) VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET attempts=attempts+1').bind(rateKey,now+900000)]);const rate=await env.DB.prepare('SELECT attempts FROM account_rate_limits WHERE key=?').bind(rateKey).first();if(rate.attempts>(scope==='register'?5:15))return reply({error:'尝试次数较多，请 15 分钟后再试'},429);
  const username=typeof body.username==='string'?body.username.normalize('NFKC').trim():'',usernameKey=username.toLowerCase(),password=body.password;
  if(!(scope==='login'&&validAccountEmail(normalizeAccountEmail(username)))&&!/^[\p{L}\p{N}_-]{3,30}$/u.test(username)||typeof password!=='string'||password.length<8||password.length>128)return reply({error:'用户名需 3～30 个字母、汉字、数字或下划线；密码需 8～128 个字符'},400);
  const existing=scope==='login'&&validAccountEmail(normalizeAccountEmail(username))?await env.DB.prepare('SELECT * FROM accounts WHERE email=?').bind(normalizeAccountEmail(username)).first():await env.DB.prepare('SELECT * FROM accounts WHERE username_key=?').bind(usernameKey).first();
  if(scope==='login'&&accountFirebaseConfigured(env)){
   const link=existing?await env.DB.prepare('SELECT firebase_uid FROM account_firebase_links WHERE account_id=? AND verified=1').bind(existing.id).first():null;
   if(link||(!existing&&validAccountEmail(normalizeAccountEmail(username)))){const identity=await firebaseSignIn(env,existing?.email||username,password);if(link&&link.firebase_uid!==identity.uid)return reply({error:'邮箱关联验证失败'},401);const user=await firebaseLocalUser(env,identity);return signedIn(user,undefined,identity);}
  }
  if(scope==='register'){
   if(existing)return reply({error:'这个用户名已被使用'},409);
   const email=normalizeAccountEmail(body.email);if(email){if(await env.DB.prepare('SELECT id FROM accounts WHERE email=?').bind(email).first())return reply({error:'此邮箱已注册'},409);await consumeAccountEmail(env,{...body,email,purpose:'register',accountId:null});}
   const id=crypto.randomUUID(),salt=randomAccountToken(),recoveryCode=randomAccountToken(),hash=await accountPasswordHash(password,salt);
   await env.DB.prepare('INSERT INTO accounts(id,username,username_key,password_salt,password_hash,recovery_hash,created_at,email) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(username_key) DO NOTHING').bind(id,username,usernameKey,salt,hash,await digest(recoveryCode),now,email||null).run();const created=await env.DB.prepare('SELECT id,username,email FROM accounts WHERE username_key=?').bind(usernameKey).first();if(created?.id!==id)return reply({error:'这个用户名已被使用'},409);return signedIn(created,recoveryCode);
  }
  if(scope==='recover'){
   const recovery=typeof body.recoveryCode==='string'?body.recoveryCode.trim():'';if(!existing||!equalAccountHash(await digest(recovery),existing.recovery_hash))return reply({error:'用户名或恢复码不正确'},401);
   const salt=randomAccountToken(),nextRecovery=randomAccountToken();const changed=await env.DB.prepare('UPDATE accounts SET password_salt=?,password_hash=?,recovery_hash=? WHERE id=? AND recovery_hash=? RETURNING id').bind(salt,await accountPasswordHash(password,salt),await digest(nextRecovery),existing.id,existing.recovery_hash).first();if(!changed)return reply({error:'恢复码已失效，请使用最新恢复码'},401);await env.DB.prepare('DELETE FROM account_sessions WHERE account_id=?').bind(existing.id).run();const linked=await env.DB.prepare('SELECT firebase_uid FROM account_firebase_links WHERE account_id=? AND verified=1').bind(existing.id).first();if(linked){await env.DB.batch([env.DB.prepare('UPDATE account_firebase_links SET verified=0 WHERE account_id=?').bind(existing.id),env.DB.prepare('UPDATE accounts SET email=NULL WHERE id=?').bind(existing.id)]);existing.email=null;pendingCookies.push(firebaseCookie(''));}return signedIn(existing,nextRecovery);
  }
  const candidate=await accountPasswordHash(password,existing?.password_salt||'0000000000000000000000000000000000000000000000000000000000000000');if(!existing||!equalAccountHash(candidate,existing.password_hash))return reply({error:'用户名或密码不正确'},401);return signedIn(existing);
 }catch(error){if(error?.publicStatus)return reply({error:error.message},error.publicStatus);console.error('Account service failure',String(error?.message||'').slice(0,100));const message=String(error?.message||''),reason=/foreign key/i.test(message)?'foreign_key':/no such table/i.test(message)?'missing_table':/no such column/i.test(message)?'missing_column':/D1_TYPE|unsupported type/i.test(message)?'binding_type':/not authorized|SQLITE_AUTH/i.test(message)?'query_rejected':/NOT NULL/i.test(message)?'required_value':/bind|parameter/i.test(message)?'binding':/SQLITE|D1_ERROR/i.test(message)?'database':'runtime';return reply({error:'账户服务暂时不可用，请稍后重试',...(managementStage?{code:managementStage+'_'+reason}:{})},503);}
}
let mailSchemaReady=false;
async function siteMailbox(env,request,body,session,reply){
 const db=env.DB,now=Date.now();
 if(!mailSchemaReady){
  await db.batch([
   db.prepare("CREATE TABLE IF NOT EXISTS site_notice(slot INTEGER PRIMARY KEY CHECK(slot=1),title TEXT NOT NULL,content TEXT NOT NULL,updated INTEGER NOT NULL,revision INTEGER NOT NULL)"),
   db.prepare("CREATE TABLE IF NOT EXISTS site_owner (slot INTEGER PRIMARY KEY CHECK(slot=1),uid TEXT NOT NULL)"),
   db.prepare("CREATE TABLE IF NOT EXISTS site_mail (id INTEGER PRIMARY KEY AUTOINCREMENT,sender TEXT,content TEXT NOT NULL,sent INTEGER NOT NULL,seen INTEGER NOT NULL DEFAULT 0,limiter TEXT NOT NULL)"),
   db.prepare("CREATE INDEX IF NOT EXISTS mail_limit ON site_mail(limiter,sent)"),
   db.prepare("CREATE INDEX IF NOT EXISTS mail_read ON site_mail(seen,id)")
  ]);
  // Bootstrap only from the pre-deployment account. Never transfer on rename or deletion.
  await db.prepare("INSERT OR IGNORE INTO site_owner(slot,uid) SELECT 1,id FROM accounts WHERE username_key=? AND created_at<?").bind('tuittttt',1798334834000).run();
  mailSchemaReady=true;
 }
 const user=await session();
 if(body.action==='send'){
  const content=typeof body.content==='string'?body.content.trim():'';
  if(!content||content.length>500)return reply({error:'请填写 1 至 500 字的留言'},400);
  const limiter=await digest('mail:'+Math.floor(now/86400000)+':'+(request.headers.get('CF-Connecting-IP')||'local'));
  const result=await db.prepare('INSERT INTO site_mail(sender,content,sent,limiter) SELECT ?,?,?,? WHERE (SELECT COUNT(*) FROM site_mail WHERE limiter=? AND sent>?)<3 RETURNING id').bind(user?.username||null,content,now,limiter,limiter,now-600000).first();
  if(!result)return reply({error:'留言较频繁，请稍后再试'},429);
  return reply({ok:true});
 }
 const owner=!!user&&(await db.prepare('SELECT uid FROM site_owner WHERE slot=1').first())?.uid===user.id;
 if(body.action==='notice'){
  const notice=await db.prepare('SELECT title,content,updated,revision FROM site_notice WHERE slot=1').first();
  return reply({owner,notice:notice||{revision:0,title:'剧集汇安卓版下载',content:'点击下方链接下载安装包。安装后，可以在手机桌面添加剧集汇小部件，查看榜单和待看剧集。'}});
 }
 if(body.action==='publish'){
  if(!owner)return reply({error:'仅站长可发布公告'},403);
  const title=typeof body.title==='string'?body.title.trim():'',content=typeof body.content==='string'?body.content.trim():'';
  if(!title||title.length>60||!content||content.length>2000||!Number.isSafeInteger(body.revision))return reply({error:'请填写标题和正文，标题最多 60 字，正文最多 2000 字'},400);
  const notice=await (body.revision===0
   ?db.prepare('INSERT OR IGNORE INTO site_notice VALUES(1,?,?,?,1) RETURNING *').bind(title,content,now)
   :db.prepare('UPDATE site_notice SET title=?,content=?,updated=?,revision=revision+1 WHERE slot=1 AND revision=? RETURNING *').bind(title,content,now,body.revision)).first();
  return notice?reply({notice}):reply({error:'公告已在其他设备修改，请复制草稿后重新打开公告'},409);
 }
 if(body.action==='access')return reply({owner});
 if(!owner)return reply({error:'仅站长可查看'},403);
 if(body.action==='read'&&Number.isSafeInteger(body.id)){
  await db.prepare('UPDATE site_mail SET seen=1 WHERE id=?').bind(body.id).run();
  return reply({ok:true});
 }
 if(body.action!=='inbox')return reply({error:'操作无效'},400);
 const before=Number.isSafeInteger(body.before)?body.before:Number.MAX_SAFE_INTEGER;
 const stats=await db.prepare("SELECT (SELECT COUNT(*) FROM accounts) AS users,(SELECT COUNT(*) FROM account_favorites) AS favorites,(SELECT COUNT(*) FROM account_watchlist WHERE status='want') AS wants,(SELECT COUNT(*) FROM site_mail WHERE seen=0) AS unread").first();
 const rows=(await db.prepare('SELECT id,sender,content,sent,seen FROM site_mail WHERE id<? '+(body.unread?'AND seen=0 ':'')+'ORDER BY id DESC LIMIT 16').bind(before).all()).results;
 return reply({stats,rows:rows.slice(0,15),more:rows.length>15});
}
