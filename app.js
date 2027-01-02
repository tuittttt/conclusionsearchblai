let pendingWatchImport=null,watchImportOffered=false,watchImportBusy=false;
try{const hash=new URLSearchParams(location.hash.slice(1));const value=hash.get('watched-import');if(value){const payload=value.startsWith('{')?JSON.parse(value):{username:hash.get('watch-user'),ids:value.split(',')};if(payload&&typeof payload.username==='string'&&payload.username.length<=30&&Array.isArray(payload.ids)&&payload.ids.length>0&&payload.ids.length<=2000&&payload.ids.every(id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,200}$/.test(id)))pendingWatchImport={username:payload.username,ids:[...new Set(payload.ids)]};}}catch{}
let localListTimes={watch:{},likes:{},favorites:{}},cloudListTimes={userId:null,watch:{},likes:{},favorites:{}};
try{const times=JSON.parse(localStorage.getItem('drama-list-times')||'null');if(times)localListTimes={watch:times.watch||{},likes:times.likes||{},favorites:times.favorites||{}};}catch{}
function rememberListTime(kind,ids){for(const id of ids)localListTimes[kind][id]=Date.now();try{localStorage.setItem('drama-list-times',JSON.stringify(localListTimes));}catch{}}
function listAddedAt(group){const kind=watchFilter?'watch':extraLibrary==='likes'?'likes':'favorites',times=account?(cloudListTimes.userId===account.id?cloudListTimes[kind]:{}):localListTimes[kind];return Math.max(0,...group.members.filter(m=>kind!=='watch'||watchState[m.id]===watchFilter).map(m=>Number(times?.[m.id])|| (kind==='favorites'?saved.indexOf(m.id)+1:kind==='likes'?personal.likes.indexOf(m.id)+1:0)));}
function paintLibraryBase(){const panel=$('#library-base'),nav=document.querySelector('.library-tabs');if(!panel?.dataset||!nav?.style)return;const category=extraLibrary|| (onlyFav?'fav':watchFilter||'all');panel.dataset.category=category;const color=getComputedStyle(panel).getPropertyValue('--base');nav.style.setProperty('--category-base',color);for(const tab of nav.querySelectorAll('.category-tab'))tab.classList.toggle('is-active',tab.querySelector('button').id===category);}
const emptyPersonal=()=>({likes:[],vault:[],notes:{},following:[],folded:[]}),copyPersonal=value=>({following:[...(value?.following||[])],folded:[...(value?.folded||[])],likes:[...(value?.likes||[])],vault:[...(value?.vault||[])],notes:{...(value?.notes||{})},...(value?.custom?.length?{custom:value.custom.map(r=>({...r}))}:{})});
let localPersonal=emptyPersonal();try{const value=JSON.parse(localStorage.getItem('drama-personal')||'null'),valid=id=>/^[A-Za-z0-9_-]{1,200}$/.test(id);if(value){localPersonal={following:Array.isArray(value.following)?value.following.filter(id=>typeof id==='string'&&valid(id)):[],folded:Array.isArray(value.folded)?value.folded.filter(id=>typeof id==='string'&&valid(id)):[],likes:Array.isArray(value.likes)?value.likes.filter(id=>typeof id==='string'&&valid(id)):[],vault:Array.isArray(value.vault)?[...new Set(value.vault.filter(id=>typeof id==='string'&&valid(id)))]:[],notes:Object.fromEntries(Object.entries(value.notes||{}).filter(([id,text])=>valid(id)&&typeof text==='string'&&Array.from(text).length<=100))};if(Array.isArray(value.custom)&&value.custom.length)localPersonal.custom=value.custom.filter(r=>r&&typeof r.id==='string'&&/^custom-[a-zA-Z0-9_-]{10,100}$/.test(r.id)&&typeof r.title==='string'&&r.title.trim()&&Array.from(r.title).length<=100&&/^\d{4}-\d{2}-\d{2}$/.test(r.date)).map(r=>({...r}));}}catch{}
let personal=copyPersonal(localPersonal),extraLibrary='',personalQueue=Promise.resolve();const noteDrafts=new Map();
const hasPersonal=state=>state.following.length||state.folded.length||state.likes.length||state.vault.length||Object.keys(state.notes).length||(state.custom||[]).length;
function groupFlag(group,flag){return group.members.some(m=>(personal[flag]||[]).includes(m.id));}
function groupFollowing(group){return groupFlag(group,'following')&&groupWatchStatus(group)==='want';}
function groupLiked(group){return !group.members.some(m=>disliked.includes(m.id))&&group.members.some(m=>personal.likes.includes(m.id));}
function vaultRank(group){const positions=group.members.map(m=>personal.vault.indexOf(m.id)).filter(i=>i>=0);return positions.length?Math.min(...positions):Infinity;}
function vaultGroups(){return groupedCatalog().filter(g=>Number.isFinite(vaultRank(g))).sort((a,b)=>vaultRank(a)-vaultRank(b));}
function groupNote(group){return group.members.map(m=>personal.notes[m.id]).find(Boolean)||'';}
function heartButton(group){if(Number.isFinite(vaultRank(group))||group.members.some(m=>disliked.includes(m.id)))return '';const blocked=group.members.some(m=>disliked.includes(m.id)),liked=groupLiked(group);return `<button type="button" class="like-heart" data-like="${group.id}" aria-label="${blocked?'已狠踩，不能点赞':liked?'取消点赞':'点赞'}" title="${blocked?'请先取消狠踩':'点赞'}" aria-pressed="${liked}" ${blocked?'disabled':''}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.2 3.8 12.4C-1.7 7.1 6.1.1 12 6.1 17.9.1 25.7 7.1 20.2 12.4Z"/></svg></button>`;}
function notesCard(group){const note=groupNote(group),draft=noteDrafts.get(group.id)??note;return `<details class="drama-notes"><summary>${note?'备注 · 已添加':'添加备注'}</summary><textarea data-note-input="${group.id}" rows="3" maxlength="200" aria-label="私人备注（最多100字）" placeholder="写下你的私人备注，最多 100 字">${esc(draft)}</textarea><div class="note-actions"><span data-note-count="${group.id}">${Array.from(draft).length}/100</span><button type="button" data-save-note="${group.id}">保存备注</button></div></details>`;}
function vaultOrdering(group){if(extraLibrary!=='vault')return '';const list=vaultGroups(),index=list.findIndex(g=>g.id===group.id);return `<div class="vault-order"><details class="vault-adjust"><summary>调整排序</summary><div class="vault-adjust-controls"><form data-vault-rank-form="${group.id}" class="vault-rank-form"><label>排名 <input type="number" min="1" max="${list.length}" step="1" value="${index+1}" inputmode="numeric" data-vault-rank="${group.id}" aria-label="典藏排名" required></label><button type="submit">移至</button></form><button type="button" data-vault-move="${group.id}" data-direction="up" aria-label="典藏上移" title="上移" ${index===0?'disabled':''}>▴</button><button type="button" data-vault-move="${group.id}" data-direction="down" aria-label="典藏下移" title="下移" ${index===list.length-1?'disabled':''}>▾</button></div></details></div>`;}
function persistPersonal(){localPersonal=copyPersonal(personal);try{localStorage.setItem('drama-personal',JSON.stringify(localPersonal));}catch{}}
async function adoptPersonal(mergeGuest,epoch){try{const result=await accountRequest('/api/account/personal');if(epoch!==accountEpoch||result.user?.id!==account?.id||!result.personal)return false;personal=copyPersonal(result.personal);if(mergeGuest&&hasPersonal(localPersonal)){const ids=[...new Set([...localPersonal.following,...localPersonal.folded,...localPersonal.vault,...localPersonal.likes,...Object.keys(localPersonal.notes),...(localPersonal.custom||[]).map(r=>r.id)])];for(let i=0;i<ids.length;i+=50){const entries=ids.slice(i,i+50).map(id=>({id,following:localPersonal.following.includes(id),folded:localPersonal.folded.includes(id),liked:localPersonal.likes.includes(id),likedAt:localListTimes.likes[id]||0,vault:localPersonal.vault.includes(id),note:localPersonal.notes[id]||'',...((localPersonal.custom||[]).some(r=>r.id===id)?{customTitle:localPersonal.custom.find(r=>r.id===id).title,customDate:localPersonal.custom.find(r=>r.id===id).date,customAddedAt:localPersonal.custom.find(r=>r.id===id).addedAt||null}:{})}));const update=await accountRequest('/api/account/personal',{operation:'merge',entries});if(epoch!==accountEpoch||update.user?.id!==account?.id)return;personal=copyPersonal(update.personal);if(update.watchlist)watchState=update.watchlist;}localPersonal=emptyPersonal();try{localStorage.setItem('drama-personal',JSON.stringify(localPersonal));}catch{}}render();return true;}catch(error){$('#account-sync-status').textContent='个人标记暂未同步：'+error.message;return false;}}
function updatePersonal(body,button){const epoch=accountEpoch;if(button)button.disabled=true;const run=async()=>{if(epoch!==accountEpoch)return;try{if(body.operation==='note'&&(typeof body.text!=='string'||Array.from(body.text).length>100))throw Error('备注不能超过 100 字');if(account){const result=await accountRequest('/api/account/personal',body);if(epoch!==accountEpoch||result.user?.id!==account?.id)return;personal=copyPersonal(result.personal);if(result.watchlist)watchState=result.watchlist;}else{const ids=body.ids;if(['following','folded'].includes(body.operation)){personal[body.operation]=body.value?[...new Set([...personal[body.operation],...ids])]:personal[body.operation].filter(id=>!ids.includes(id));if(body.operation==='following'&&body.value){for(const id of ids)watchState[id]='want';rememberListTime('watch',ids);localWatchState={...watchState};try{localStorage.setItem('drama-watchlist',JSON.stringify(localWatchState));}catch{}}}if(body.operation==='manual-delete'){personal.following=(personal.following||[]).filter(id=>!ids.includes(id));personal.folded=(personal.folded||[]).filter(id=>!ids.includes(id));personal.custom=(personal.custom||[]).filter(r=>!ids.includes(r.id));personal.likes=personal.likes.filter(id=>!ids.includes(id));personal.vault=personal.vault.filter(id=>!ids.includes(id));for(const id of ids)delete personal.notes[id];}if(body.operation==='manual'){const id=ids[0],current=(personal.custom||[]).find(r=>r.id===id);personal.custom=[...(personal.custom||[]).filter(r=>r.id!==id),{id,title:body.title.trim(),date:current?.date||calendarToday(),addedAt:current?current.addedAt||null:Date.now()}];if(body.text.trim())personal.notes[id]=body.text.trim();else delete personal.notes[id];if(!current&&!watchState[id])watchState[id]='watched';if(body.operation==='manual'&&!current)rememberListTime('watch',ids);localWatchState={...watchState};try{localStorage.setItem('drama-watchlist',JSON.stringify(localWatchState));}catch{}}if(body.operation==='like'){if(body.value)rememberListTime('likes',ids);if(body.value&&ids.some(id=>disliked.includes(id)))throw Error('已狠踩的剧集不能点赞');personal.likes=body.value?[...new Set([...personal.likes,...ids])]:personal.likes.filter(id=>!ids.includes(id));}if(body.operation==='vault'){if(body.value)rememberListTime('likes',ids.filter(id=>!personal.likes.includes(id)));personal.vault=body.value?[...new Set([...personal.vault,...ids])]:personal.vault.filter(id=>!ids.includes(id));if(body.value)personal.likes=[...new Set([...personal.likes,...ids.filter(id=>!disliked.includes(id))])];}if(body.operation==='note')for(const id of ids){if(body.text.trim())personal.notes[id]=body.text.trim();else delete personal.notes[id];}if(body.operation==='move'){const moving=personal.vault.filter(id=>ids.includes(id)),rest=personal.vault.filter(id=>!ids.includes(id));const at=body.beforeId===null?rest.length:rest.indexOf(body.beforeId);rest.splice(at,0,...moving);personal.vault=rest;}persistPersonal();}if(body.operation==='manual-delete'){const ids=body.ids;saved=saved.filter(id=>!ids.includes(id));disliked=disliked.filter(id=>!ids.includes(id));for(const id of ids){delete watchState[id];noteDrafts.delete(id);}favoriteUndoStack=favoriteUndoStack.filter(item=>!item.ids.some(id=>ids.includes(id)));paintFavoriteUndo();if(!account){localSaved=saved.slice();localDisliked=disliked.slice();localWatchState={...watchState};try{localStorage.setItem('drama-favs',JSON.stringify(localSaved));localStorage.setItem('drama-dislikes',JSON.stringify(localDisliked));localStorage.setItem('drama-watchlist',JSON.stringify(localWatchState));}catch{}}}if(body.operation==='folded'&&body.value)for(const id of body.ids){expandedCards.delete(id);collapsedCards.delete(id)}if(body.operation==='following'&&body.value)rememberCurrentUpdates(body.ids);if(body.operation==='note'||body.operation==='manual')for(const id of body.ids)noteDrafts.delete(id);render();return true;}catch(error){$('#account-sync-status').textContent=error.message;if(button)button.disabled=false;return false;}};const task=personalQueue.then(run,run);personalQueue=task.catch(()=>{});return task;}
// Keep pending feedback separate from confirmed list membership and undo history.
const pendingList=new Map();
function paintPendingList(){
 for(const item of pendingList.values()){
  if(item.epoch!==accountEpoch)continue;
  const {id,kind,value}=item;
  for(const b of document.querySelectorAll('[data-like],[data-id].goldstar,[data-watch-group],[data-list-action]')){
   const key=b.dataset.listAction|| (b.dataset.like?'likes':b.dataset.watchGroup?'watch':'favorites');
   if(kind!==key||id!==(b.dataset.listGroup||b.dataset.like||b.dataset.watchGroup||b.dataset.id))continue;
   const on=kind==='watch'?value===(b.dataset.watch||b.dataset.listWatch):value;
   b.setAttribute('aria-pressed',String(on));
   b.setAttribute('aria-busy','true');
   b.disabled=true;
   if(kind==='favorites')b.textContent=(b.dataset.listAction?'收藏 ':'')+(on?'★':'☆');
   if(kind==='likes'&&b.dataset.listAction)b.textContent=on?'点赞 ♥':'点赞 ♡';
  }
 }
}
function listFeedback(group,kind,value,run){
 if(!account||!group||typeof document.querySelectorAll!=='function')return run();
 const epoch=accountEpoch,key=epoch+':'+kind+':'+group.id;
 if(pendingList.has(key))return pendingList.get(key).task;
 const item={id:group.id,kind,value,epoch};
 pendingList.set(key,item);
 paintPendingList();
 item.task=Promise.resolve().then(run).finally(()=>{
  pendingList.delete(key);
  if(epoch!==accountEpoch)return;
  const actual=kind==='watch'?groupWatchStatus(group):kind==='likes'?groupLiked(group):group.members.some(m=>saved.includes(m.id));
  if(actual!==value){
   render();
   const status=$('#account-sync-status');
   const message='未能确认保存，已恢复原标记，请刷新后核对。';
   if(status)status.textContent=message;
   if(document.createElement&&document.body?.append){
    const tip=document.createElement('div');
    tip.className='list-save-error';tip.setAttribute('role','alert');tip.textContent=message;
    (document.querySelector('#drama-page[open]')||document.body).append(tip);
    setTimeout(()=>tip.remove(),4500);
   }
  }else{
   for(const b of document.querySelectorAll('[aria-busy="true"][data-list-action],.card button[aria-busy="true"]')){
    if(group.id===(b.dataset.listGroup||b.dataset.like||b.dataset.watchGroup||b.dataset.id)&&(b.dataset.listAction||(b.dataset.like?'likes':b.dataset.watchGroup?'watch':'favorites'))===kind){
     b.removeAttribute('aria-busy');b.disabled=!!b.closest('#drama-page')&&!!document.querySelector('#drama-page .bio-actions')?.busy;
    }
   }
  }
 });
 return item.task;
}
function toggleLike(group,button){return listFeedback(group,'likes',!groupLiked(group),()=>saveLike(group,button))}
function toggleFavorite(group,button){return listFeedback(group,'favorites',!group?.members.some(m=>saved.includes(m.id)),()=>saveFavorite(group,button))}
function toggleWatchStatus(group,requested,button,onlyUnmarked=false){
 if(!group||onlyUnmarked)return saveWatchStatus(group,requested,button,onlyUnmarked);
 return listFeedback(group,'watch',groupWatchStatus(group)===requested?null:requested,()=>saveWatchStatus(group,requested,button));
}
function applyListDelta(result){
 const {kind,ids,rows}=result.delta;
 const touched=new Set(ids),times={...cloudListTimes[kind]};
 for(const id of ids)delete times[id];
 for(const row of rows)times[row.drama_id]=row.stamp;
 result.listTimes={[kind]:times};
 if(kind==='watch'){
  result.watchlist={...watchState};
  for(const id of ids)delete result.watchlist[id];
  for(const row of rows)result.watchlist[row.drama_id]=row.status;
 }else{
  const next=(kind==='likes'?personal.likes:saved).filter(id=>!touched.has(id)).concat(rows.map(row=>row.drama_id));
  if(kind==='likes')result.personal={...personal,likes:next};
  else result.favorites=next;
 }
}
function saveLike(group,button){return updatePersonal({delta:true,operation:'like',ids:group.members.map(m=>m.id),value:!groupLiked(group)},button);}
function toggleVault(group,button){return updatePersonal({operation:'vault',ids:group.members.map(m=>m.id),value:!Number.isFinite(vaultRank(group))},button);}
function moveVault(group,direction,button){const list=vaultGroups(),index=list.findIndex(g=>g.id===group.id),next=index+(direction==='up'?-1:1);if(next<0||next>=list.length)return;const before=direction==='up'?list[next]:list[next+1];return updatePersonal({operation:'move',ids:group.members.map(m=>m.id).filter(id=>personal.vault.includes(id)),beforeId:before?personal.vault.find(id=>before.members.some(m=>m.id===id)):null},button);}
function moveVaultTo(group,rank,button){const list=vaultGroups(),index=list.findIndex(g=>g.id===group.id);if(!Number.isInteger(rank)||rank<1||rank>list.length){$('#account-sync-status').textContent='请输入 1～'+list.length+' 之间的整数排名';return Promise.resolve();}if(rank===index+1)return Promise.resolve();const rest=list.filter(g=>g.id!==group.id),before=rest[rank-1];return updatePersonal({operation:'move',ids:group.members.map(m=>m.id).filter(id=>personal.vault.includes(id)),beforeId:before?personal.vault.find(id=>before.members.some(m=>m.id===id)):null},button);}
function bindPersonalButtons(groups){document.querySelectorAll('[data-delete-manual]').forEach(b=>b.onclick=()=>openDeleteManual(b.dataset.deleteManual));document.querySelectorAll('[data-edit-manual]').forEach(b=>b.onclick=()=>openManualDrama(b.dataset.editManual));document.querySelectorAll('[data-vault-rank-form]').forEach(form=>form.onsubmit=event=>{event.preventDefault();moveVaultTo(groups.find(g=>g.id===form.dataset.vaultRankForm),Number(form.querySelector('[data-vault-rank]').value),form.querySelector('button'));});document.querySelectorAll('[data-like]').forEach(b=>b.onclick=()=>toggleLike(groups.find(g=>g.id===b.dataset.like),b));document.querySelectorAll('[data-vault]').forEach(b=>b.onclick=()=>toggleVault(groups.find(g=>g.id===b.dataset.vault),b));document.querySelectorAll('[data-vault-move]').forEach(b=>b.onclick=()=>moveVault(groups.find(g=>g.id===b.dataset.vaultMove),b.dataset.direction,b));bindNoteEditors($('#result'),groups);}
function bindNoteEditors(root,groups){
 root.querySelectorAll?.('.drama-notes').forEach(editor=>{
  const input=editor.querySelector('[data-note-input]'),button=editor.querySelector('[data-save-note]'),count=editor.querySelector('[data-note-count]');
  const group=groups.find(g=>g.id===input.dataset.noteInput);
  if(!group)return;
  input.oninput=()=>{
   input.value=Array.from(input.value).slice(0,100).join('');
   noteDrafts.set(group.id,input.value);
   for(const field of document.querySelectorAll('[data-note-input]')){
    if(field.dataset.noteInput!==group.id)continue;
    if(field!==input)field.value=input.value;
    field.closest('.drama-notes').querySelector('[data-note-count]').textContent=Array.from(input.value).length+'/100';
   }
  };
  button.onclick=async()=>{
   input.readOnly=true;
   const ok=await updatePersonal({operation:'note',ids:group.members.map(m=>m.id),text:input.value},button);
   input.readOnly=false;button.disabled=false;
   if(!ok){count.textContent=$('#account-sync-status').textContent||'保存失败';return}
   const text=groupNote(group);
   input.value=text;
   editor.querySelector('summary').textContent=text?'备注 · 已添加':'添加备注';
   count.textContent=(text?'已保存 · ':'已清除 · ')+Array.from(text).length+'/100';
  };
 });
}

const expandedCards=new Set(),collapsedCards=new Set();
let data=[],catalogMeta=null,catalogLoaded=false,catalogLoading=true,page=1;
const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=s=>s.normalize('NFKC').toLowerCase().replace(/[’‘]/g,"'").replace(/\s+/g,' ').trim();
function nameMatches(names,query){const q=norm(query).replace(/[\p{P}\p{Z}\s]/gu,'');if(!q)return true;return names.some(name=>{const text=norm(String(name||'')).replace(/[\p{P}\p{Z}\s]/gu,'');let cursor=0;for(const char of q){const at=text.indexOf(char,cursor);if(at<0)return false;cursor=at+char.length;}return true;});}
let saved=[];try{const v=JSON.parse(localStorage.getItem('drama-favs')||'[]');if(Array.isArray(v))saved=v.filter(id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,200}$/.test(id));}catch{}
let disliked=[],localDisliked=[];try{const v=JSON.parse(localStorage.getItem('drama-dislikes')||'[]');if(Array.isArray(v))localDisliked=v.filter(id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,200}$/.test(id));disliked=localDisliked.slice();}catch{}
let watchState={},localWatchState={},watchFilter='',watchSaveQueue=Promise.resolve();try{const value=JSON.parse(localStorage.getItem('drama-watchlist')||'{}');if(value&&typeof value==='object'&&!Array.isArray(value))localWatchState=Object.fromEntries(Object.entries(value).filter(([id,status])=>/^[A-Za-z0-9_-]{1,200}$/.test(id)&&['watched','want'].includes(status)));watchState={...localWatchState};personal=copyPersonal(localPersonal);noteDrafts.clear();}catch{}
function groupWatchStatus(d){return d.members.some(m=>watchState[m.id]==='watched')?'watched':d.members.some(m=>watchState[m.id]==='want')?'want':null;}
function watchButtons(d){const status=groupWatchStatus(d);return `<div class="watch-actions"><button type="button" data-watch="watched" data-watch-group="${d.id}" aria-pressed="${status==='watched'}">${status==='watched'?'✓ 已看':'已看'}</button><button type="button" data-watch="want" data-watch-group="${d.id}" aria-pressed="${status==='want'}">${status==='want'?'✓ 想看':'想看'}</button><button type="button" data-id="${d.id}" aria-pressed="${d.members.some(m=>saved.includes(m.id))}">${d.members.some(m=>saved.includes(m.id))?'已收藏':'收藏'}</button></div>`;}
let onlyFav=false,proposals=[],threshold=2,aliasLoaded=false;
function groupedCatalog(){
 const parent=new Map(data.map(d=>[d.id,d.id]));
 function find(id){while(parent.get(id)!==id)id=parent.get(id);return id;}
 const blocks=proposals.filter(p=>p.approved&&p.kind==='split');
 const members=new Map(data.map(d=>[d.id,new Set([d.id])]));
 function unite(left,right){if(!parent.has(left)||!parent.has(right))return;const a=find(left),b=find(right);if(a===b)return;const x=members.get(a),y=members.get(b);if(blocks.some(p=>(x.has(p.left_id)&&y.has(p.right_id))||(x.has(p.right_id)&&y.has(p.left_id))))return;parent.set(b,a);for(const id of y)x.add(id);members.delete(b);}
 const autoRoots=new Map();for(const d of data){const group=d.autoGroup||d.id;if(autoRoots.has(group))unite(autoRoots.get(group),d.id);else autoRoots.set(group,d.id);}
 for(const p of proposals.filter(p=>p.approved&&p.kind==='merge'))unite(p.left_id,p.right_id);
 const groups=new Map();for(const d of data){const root=find(d.id);if(!groups.has(root))groups.set(root,[]);groups.get(root).push(d);}
 return [...groups.values()].map(members=>{const ids=new Set(members.map(d=>d.id));const first=members[0];const names=members.flatMap(d=>[d.title,d.en,...d.aliases]);for(const p of proposals)if(p.approved&&p.kind==='alias'&&ids.has(p.left_id))names.push(p.alias_name);const aliases=[...new Set(names)].filter(n=>norm(n)!==norm(first.title)&&norm(n)!==norm(first.en));const prior=members.flatMap(m=>(m.versionIds||[]).map(id=>({...m,id,versionOnly:true,score:null,pageUpdate:null,resources:[],url:null,cover:null})));
 return {...first,members:members.concat(prior),aliases};}).concat((personal.custom||[]).map(r=>{const record={...r,manual:true,source:'personal',en:'',aliases:[],tags:[],resources:[],sortAt:Number.isSafeInteger(r.addedAt)&&r.addedAt>0?r.addedAt:0};return {...record,members:[record]};}));
}
function coverCandidates(d){
 const urls=[];
 for(const source of ['a','b','c','d','e'])for(const m of d.members||[d]){
  if(m.source!==source||!m.cover)continue;
  if(source==='a'&&m.cover.startsWith('https://aishort.cloudofflowers.com/covers/')){
   const path=m.cover.slice('https://aishort.cloudofflowers.com'.length);
   for(const host of [flowerHost,...flowerHosts])urls.push('https://'+host+path);
  }else urls.push(m.cover);
 }
 return [...new Set(urls)];
}
const coverObserver=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
 for(const {target,isIntersecting} of entries)if(isIntersecting){
  coverObserver.unobserve(target);
  target.startCover?.();
 }
},{rootMargin:'300px'}):null;
const loadedCovers=new Map();
function showPoster(img){
 if(!img.naturalWidth)return;
 const viewer=$('#poster-viewer'),large=$('#poster-large');
 const src=img.currentSrc||img.src;
 large.alt=img.alt;
 large.crossOrigin=img.crossOrigin;
 large.src=src;
 viewer.showModal();
 setPageScrollLock('poster',true);
 const full=src.replace(/\.thumb\.webp(?=\?|$)/,'');
 if(full!==src){
  const preload=new Image();
  preload.referrerPolicy='no-referrer';
  preload.onload=()=>{if(viewer.open&&large.src===src)large.src=full};
  preload.src=full;
 }
}
$('#poster-viewer').onclick=event=>event.currentTarget.close();
$('#poster-viewer').addEventListener('close',()=>{
 $('#poster-large').removeAttribute('src');
 setPageScrollLock('poster',false);
});
function setupCover(img,d,preview=false,observer=coverObserver){
 if(!preview){
 img.onclick=e=>{e.stopPropagation();showPoster(img)};
 img.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();showPoster(img)}};
 }
 const urls=preview&&d.primary?[...new Set([...coverCandidates(d.primary),...coverCandidates(d)])]:coverCandidates(d),key=urls.join('|');
 const placeholder=img.parentElement?.querySelector('.cover-placeholder');
 const retry=img.parentElement?.querySelector('.cover-retry');
 let cursor=0,timer,attempt=0,reload=false;
 function next(){
  if(img.isConnected===false)return;
  if(timer)clearTimeout(timer);
  const token=++attempt;
  img.style.opacity='0';
  if(placeholder){placeholder.hidden=false;placeholder.textContent=cursor>=urls.length?'暂无封面':'加载中…';}
  if(cursor>=urls.length){
   img.hidden=true;img.removeAttribute('src');
   if(!urls.length||!retry)return;
   if(!reload&&coverObserver){reload=true;cursor=0;timer=setTimeout(next,1800);return;}
   placeholder.hidden=true;
   retry.hidden=false;
   retry.onclick=()=>{retry.hidden=true;cursor=0;reload=true;next();};
   return;
  }
  const original=urls[cursor++];
  const url=reload?original+(original.includes('?')?'&':'?')+'coverRetry='+Date.now():loadedCovers.get(original)||original;
  img.hidden=false;
  img.crossOrigin=url.startsWith('https://mztj666.com/')?'anonymous':null;
  img.onerror=()=>{if(token===attempt){loadedCovers.delete(original);next();}};
  img.onload=()=>{
   if(token!==attempt)return;
   if(timer)clearTimeout(timer);
   if(reload)loadedCovers.set(original,url);
   img.style.opacity='1';if(placeholder)placeholder.hidden=true;
  };
  if(coverObserver)timer=setTimeout(img.onerror,10000);
  img.src=url;
 }
 if(coverObserver&&urls.length){
  img.hidden=false;img.style.opacity='0';img.loading='eager';
  if(placeholder)placeholder.textContent='加载中…';
  img.startCover=next;observer.observe(img);
 }else next();
}
const selectedTags=[];
function populateDates(){const source=$('#source-filter').value;const dates=[...new Set(data.filter(r=>!source||r.source===source).map(r=>r.date).filter(d=>/^\d{4}-\d{2}-\d{2}$/.test(d||'')))].sort().reverse();$('#date-options').innerHTML=dates.map(d=>`<option value="${d}"></option>`).join('');const end=$('#date-end'),selected=end.value;end.innerHTML='<option value="same">同一天</option><option value="">至今</option>'+[...new Set([...dates,...(/^\d{4}-\d{2}-\d{2}$/.test(selected)?[selected]:[])])].sort().reverse().map(d=>`<option value="${d}">${d}</option>`).join('');end.value=selected;}
let calendarYear,calendarMonth,calendarTarget='start';
function calendarToday(){const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());const value=Object.fromEntries(parts.map(p=>[p.type,p.value]));return `${value.year}-${value.month}-${value.day}`;}
function closeDateCalendar(){const dialog=$('#date-calendar');if(typeof dialog.close==='function')dialog.close();else dialog.removeAttribute('open');setPageScrollLock('calendar',false);}
function chooseCalendarDay(day){if(calendarTarget==='end'){chooseEndDate(day);return;}$('#date-filter').value=day;$('#date-end').value='same';page=1;render();calendarTarget='end';$('#calendar-title').textContent='选择结束日期';$('#calendar-end-shortcuts').hidden=false;$('#calendar-today').hidden=true;$('#calendar-clear').hidden=true;drawDateCalendar();}
function drawDateCalendar(){const current=calendarTarget==='end'?($('#date-end').value==='same'?$('#date-filter').value:$('#date-end').value):$('#date-filter').value,today=calendarToday(),source=$('#source-filter').value;const dates=new Set(data.filter(d=>!source||d.source===source).map(d=>d.date));const first=(new Date(calendarYear,calendarMonth,1).getDay()+6)%7,count=new Date(calendarYear,calendarMonth+1,0).getDate();const thisYear=Number(today.slice(0,4));const from=Math.min(2000,calendarYear),to=Math.max(thisYear+5,calendarYear);$('#calendar-year').innerHTML=Array.from({length:to-from+1},(_,i)=>`<option value="${from+i}">${from+i} 年</option>`).join('');$('#calendar-year').value=String(calendarYear);$('#calendar-month').innerHTML=Array.from({length:12},(_,i)=>`<option value="${i}">${i+1} 月</option>`).join('');$('#calendar-month').value=String(calendarMonth);$('#calendar-days').innerHTML=Array.from({length:first},()=>'<span aria-hidden="true"></span>').join('')+Array.from({length:count},(_,i)=>{const day=`${calendarYear}-${String(calendarMonth+1).padStart(2,'0')}-${String(i+1).padStart(2,'0')}`;return `<button type="button" data-calendar-day="${day}" class="${dates.has(day)?'has-records ':''}${day===today?'calendar-is-today':''}" aria-label="${day}${dates.has(day)?'，有收录':''}" aria-pressed="${current===day}" ${day===today?'aria-current="date"':''}>${i+1}</button>`;}).join('');document.querySelectorAll('[data-calendar-day]').forEach(b=>b.onclick=()=>chooseCalendarDay(b.dataset.calendarDay));}
function openDateCalendar(target='start'){calendarTarget=target==='end'?'end':'start';$('#calendar-title').textContent=calendarTarget==='end'?'结束日期':'收录日期';$('#calendar-end-shortcuts').hidden=calendarTarget!=='end';$('#calendar-clear').hidden=calendarTarget==='end';$('#calendar-today').hidden=calendarTarget==='end';const selected=(calendarTarget==='end'&&/^\d{4}-\d{2}-\d{2}$/.test($('#date-end').value)?$('#date-end').value:$('#date-filter').value)||calendarToday();calendarYear=Number(selected.slice(0,4));calendarMonth=Number(selected.slice(5,7))-1;drawDateCalendar();const dialog=$('#date-calendar');if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');setPageScrollLock('calendar',true);}
function chooseEndDate(value){if(/^\d{4}-\d{2}-\d{2}$/.test(value)&&!Array.from($('#date-end').options||[]).some(o=>o.value===value))$('#date-end').innerHTML+='<option value="'+value+'">'+value+'</option>';$('#date-end').value=value;page=1;render();closeDateCalendar();}
function openEndDate(){openDateCalendar('end');}
function moveCalendarMonth(delta){const date=new Date(calendarYear,calendarMonth+delta,1);calendarYear=date.getFullYear();calendarMonth=date.getMonth();drawDateCalendar();}
function dateMatches(record){const start=$('#date-filter').value,end=$('#date-end').value==='same'?start:$('#date-end').value;return (!start&&!end)||!!record.date&&(!start||record.date>=start)&&(!end||record.date<=end);}
function recordTags(m){return [...new Set([m.source==='a'?null:m.type,...(Array.isArray(m.tags)?m.tags:[])].filter(t=>typeof t==='string'||typeof t==='number').map(t=>String(t).trim()).filter(Boolean))];}
function addSearchTag(tag,source=''){tag=String(tag||'').trim().slice(0,80);if(!tag)return;if(!selectedTags.some(t=>t.source===source&&norm(t.tag)===norm(tag)))selectedTags.push({source,tag});$('#tag-filter').value='';populateTags();page=1;render();}
function populateTags(){
 const completion=$('#completion-filter').value;
 document.querySelectorAll('[data-quick-state]').forEach(b=>{
  b.setAttribute('aria-pressed',String(b.dataset.quickState===completion));
  b.onclick=()=>{
   $('#completion-filter').value=b.dataset.quickState===completion?'':b.dataset.quickState;
   populateTags();page=1;render();
  };
 });
 const openSites=new Set([...document.querySelectorAll('[data-tag-site][open]')].map(d=>d.dataset.tagSite));$('#tag-groups').innerHTML=['a','b','c','d','e'].map(source=>{const tags=[...new Set(data.filter(m=>m.source===source).flatMap(recordTags))].sort((a,b)=>a.localeCompare(b,'zh-CN'));return `<details class="tag-site" data-tag-site="${source}" ${openSites.has(source)?'open':''}><summary>${esc(SOURCE_NAMES[source])} · ${tags.length} 个标签</summary><div class="tag-options">${tags.length?tags.map(tag=>`<button type="button" data-source-tag="${source}" data-tag="${esc(tag)}" aria-pressed="${selectedTags.some(t=>t.source===source&&t.tag===tag)}">${esc(tag)}</button>`).join(''):'<span class="count">暂无可用标签</span>'}</div></details>`;}).join('');$('#selected-tags').innerHTML=selectedTags.map((t,i)=>`<button type="button" data-remove-tag="${i}" aria-label="移除标签 ${esc(t.tag)}">${t.source?esc(SOURCE_NAMES[t.source])+'：':''}${esc(t.tag)} ×</button>`).join('');$('#tag-selection-count').textContent=selectedTags.length?'已选 '+(selectedTags.length+Number(!!completion))+' 个标签':completion||'选择标签';document.querySelectorAll('[data-source-tag]').forEach(b=>b.onclick=()=>{const at=selectedTags.findIndex(t=>t.source===b.dataset.sourceTag&&t.tag===b.dataset.tag);if(at>=0){selectedTags.splice(at,1);populateTags();page=1;render();}else addSearchTag(b.dataset.tag,b.dataset.sourceTag);});document.querySelectorAll('[data-remove-tag]').forEach(b=>b.onclick=()=>{selectedTags.splice(Number(b.dataset.removeTag),1);populateTags();page=1;render();});}
function splitPlatforms(raw){
 return [...new Set(String(raw||'').split(/[、,，;；|｜／\/]+/).map(v=>v.trim()).filter(Boolean).map(v=>v.toLowerCase()==='reel.ai'?'Reel.AI':v))];
}
function dramaPlatforms(d){return [...new Set(d.members.flatMap(m=>m.platforms||splitPlatforms(m.platform)))];}
function platformBadges(d){
 const names=dramaPlatforms(d);
 return names.length?`<div class="platforms" aria-label="播放平台">${names.map(name=>`<span>${esc(name)}</span>`).join('')}</div>`:'';
}
function populatePlatforms(){
 
 const platforms=new Set();
 for(const m of data)if(m.source==='e'){
  m.platforms=splitPlatforms(m.platform);
  m.tags=m.platforms;
  for(const name of m.platforms)platforms.add(name);
 }
 platformNames=[...platforms];
 syncPlatformLabel();
}
const platformOrder=new Intl.Collator('en',{sensitivity:'base',numeric:true});
let platformNames=[],draftPlatforms=new Set();
function chosenPlatforms(){return splitPlatforms($('#platform-filter')?.value)}
function syncPlatformLabel(){
 const names=chosenPlatforms();
 $('#platform-open').textContent=names.length>1?'平台 · '+names.length:names[0]||'平台';
}
function drawPlatforms(){
 const q=norm($('#platform-search').value);
 const names=[...new Set([...platformNames,...draftPlatforms])].filter(n=>norm(n).includes(q)).sort(platformOrder.compare);
 $('#platform-grid').innerHTML=names.map(n=>`<button type="button" data-platform="${esc(n)}" aria-pressed="${draftPlatforms.has(n)}"><i style="--p:${n.charCodeAt(0)*37%360}">${esc(n[0].toUpperCase())}</i>${esc(n)}</button>`).join('')||'<p>未找到平台</p>';
 $('#platform-apply').textContent=draftPlatforms.size?'确定（'+draftPlatforms.size+'）':'确定';
}
function openPlatforms(){
 draftPlatforms=new Set(chosenPlatforms());
 $('#platform-search').value='';drawPlatforms();
 $('#platform-dialog').showModal();setPageScrollLock('platform',true);
}
function matchesCatalogFilters(d){
 if($('#platform-filter')?.value&&!dramaPlatforms(d).some(n=>chosenPlatforms().includes(n)))return false;
 const source=$('#source-filter').value,query=norm($('#tag-filter').value),min=Number($('#min-rating').value)||0;
 if($('#date-filter').value&&$('#date-end').value&&$('#date-end').value!=='same'&&$('#date-filter').value>$('#date-end').value)return false;
 const completion=$('#completion-filter').value;
 if(completion&&!d.members.some(m=>!m.versionOnly&&(!source||source===m.source)&&m.completion===completion))return false;
 const hideUnrated=$('#hide-unrated').checked;
 if(!source&&(min||hideUnrated)){
  const rated=d.members.filter(m=>!m.versionOnly&&m.score?.[0]>0);
  if(rated.length ? !rated.some(m=>m.score[0]>min) : hideUnrated)return false;
 }
 return d.members.some(m=>!m.versionOnly&&(!source||(m.source===source&&(m.score?.[0]>0?m.score[0]>min:!hideUnrated)))&&dateMatches(m)&&(!query||recordTags(m).some(t=>norm(t).includes(query)))&&(!selectedTags.length||selectedTags.some(t=>(!t.source||t.source===m.source)&&recordTags(m).some(label=>norm(label).includes(norm(t.tag))))));
}
function matchesSourceDate(d,source,date){return d.members.some(m=>!m.versionOnly&&(!source||m.source===source)&&(!date||m.date===date));}
const cloudReads=new Set();
function readToken(r){
 return r.pageUpdate?'p:'+r.pageUpdate:r.flowerUpdate?'f:'+r.id+':'+updateVersion(r):'';
}
function cloudRead(r){return !!account&&cloudReads.has(account.id+'|'+readToken(r))}
let readTimer,readQueue=Promise.resolve();
function syncReads(){
 if(!account||!catalogLoaded)return;
 const uid=account.id;
 clearTimeout(readTimer);
 readTimer=setTimeout(()=>{
  readQueue=readQueue.then(async()=>{
   if(account?.id!==uid)return;
   const call=async keys=>{
    const result=await accountRequest('/api/account/reads',{uid,keys});
    if(account?.id!==uid||result.uid!==uid)return false;
    for(const key of result.keys)cloudReads.add(uid+'|'+key);
    return true;
   };
   const rows=data.filter(r=>r.pageUpdate||r.flowerUpdate);
   const before=rows.filter(r=>r.pageUpdate?pageUnread(r):flowerUnread(r));
   if(!await call([]))return;
   if(before.some(cloudRead))render();
   const local=[...new Set(rows.filter(r=>!cloudRead(r)&&!(r.pageUpdate?pageUnread(r):flowerUnread(r))).map(readToken))];
   for(let i=0;i<local.length;i+=12)if(!await call(local.slice(i,i+12)))return;
   const status=$('#account-sync-status');
   if(status.textContent==='更新红点同步失败，联网后请刷新')status.textContent='';
  }).catch(()=>{if(account?.id===uid)$('#account-sync-status').textContent='更新红点同步失败，联网后请刷新'});
 },100);
}
globalThis.addEventListener?.('online',syncReads);
globalThis.addEventListener?.('focus',syncReads);
document.addEventListener?.('visibilitychange',()=>{if(!document.hidden)syncReads()});
$('#clear-updates').onclick=()=>{
 const ids=groupedCatalog().flatMap(g=>g.members.map(m=>m.id));
 rememberCurrentUpdates(ids);
 render();
};
const pageReadMemory=new Set();
function pageReadKey(m){return 'page-read:'+(account?.id||'guest')+':'+m.pageUpdate;}
function pageUnread(m){
 if(!m.pageUpdate||cloudRead(m)||pageReadMemory.has(pageReadKey(m)))return false;
 try{
  const key=pageReadKey(m);
  if(localStorage.getItem(key)==='1')return false;
  if(localStorage.getItem(key+':'+m.date)==='1'){
   pageReadMemory.add(key);localStorage.setItem(key,'1');return false;
  }
  return true;
 }catch{return true;}
}
function scorePreview(d){
 const short={a:'种花',b:'甜度',c:'喵仔',d:'第七页',e:'短喵'};
 const pills=d.members.filter(m=>m.score||m.pageUpdate).sort((a,b)=>Number(b.source==='e')-Number(a.source==='e')).map(m=>{
  const label=short[m.source]+(m.score?' ★ '+m.score[0].toFixed(1):' 暂无评分')+(m.pageUpdate?' · 已更新':'');
  return `<span class="score-pill" data-score-source="${m.source}"${pageUnread(m)&&newerThanWatch(d,m)?' data-page-unread="true"':''}>${label}</span>`;
 });
 return `<div class="score-preview">${pills.join('')||'<span class="count">暂无评分</span>'}</div>`;
}
function sourceEntries(d){
 return ['a','b','c','d','e'].flatMap(source=>d.members.filter(m=>!m.versionOnly&&m.source===source));
}
const flowerHosts=['cn.cloudsflowers.com','www.cloudsflowers.com','cloudsflowers.com','aishort.cloudofflowers.com'];
let flowerHost=flowerHosts[0];
function setupFlowerHost(){
 const picker=$('#flower-host'),home=$('.source-entrances a[data-source="a"]');
 picker.innerHTML=flowerHosts.map(h=>`<option value="${h}">${h}</option>`).join('');
 function apply(host){
  flowerHost=flowerHosts.includes(host)?host:flowerHosts[0];
  picker.value=flowerHost;
  home.href='https://'+flowerHost+'/';
 }
 let saved;
 try{saved=localStorage.getItem('flower-host')}catch{}
 apply(saved);
 picker.onchange=()=>{
  apply(picker.value);
  try{localStorage.setItem('flower-host',flowerHost)}catch{}
  render();
 };
}
function sourceNameLink(m,brief){
 const label=typeof brief==='string'?brief:SOURCE_NAMES[m.source];
 const mew=m.source==='e',copy=m.source==='b';
 if(mew&&!/^[1-9][0-9]*$/.test(m.sourceId))return `<span class="source-name">短喵</span>`;
 let url=mew?'https://www.shortmew.cn/dramas/'+m.sourceId:'/go/'+m.linkKey;
 if(m.sourceId && (m.source==='c'||m.source==='d'))url=(m.source==='c'?'https://mztj666.com/':'https://www.pagevii.com/')+'?drama='+encodeURIComponent(m.sourceId);
 if(m.source==='a'&&m.sourceTitle){
  const title=encodeURIComponent(m.sourceTitle);
  url='https://'+flowerHost+'/drama.html?title='+title+'&amp;drama='+title;
 }
 return `<a class="${typeof brief==='string'?'origin-name':'source-name'}" ${copy?`data-copy="${esc(m.id)}" title="复制剧名并打开原站"`:''} href="${url}" target="_blank" rel="noopener noreferrer">${esc(label)}${copy&&typeof brief==='string'?' · 复制剧名去搜索':''}</a>`;
}
function sourceRows(d){
 return sourceEntries(d).map(m=>{
 const n=m.resources?.length||0;
 const link=sourceNameLink(m).replace('在云的背面种花','种花').replace('甜度满分小剧院','甜度满分').replace('喵仔的剧集库','喵仔').replace('风停在第七页 · PageVII','第七页');
 return `<div class="slrow"><div>${link}</div><div>${m.score?`<b>★ ${m.score[0].toFixed(1)}</b> <small>${m.score[1]} 人评分</small>`:'暂无评分'}</div><button type="button" class="${n?'drivebtn':''}" data-sheet-id="${esc(m.id)}" data-key="${esc(d.id)}">${n?'资源 '+n:'详情'} ›</button></div>`;
 }).join('');
}
const SOURCE_NAMES={a:'在云的背面种花',b:'甜度满分小剧院',c:'喵仔的剧集库',d:'风停在第七页 · PageVII',e:'短喵'};
function catalogDate(iso){if(!iso)return '未知';return new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(iso));}
let catalogInFlight=null;
const validCatalogPayload=payload=>Array.isArray(payload?.items)&&payload.items.length>0&&Array.isArray(payload?.meta?.sources)&&payload.items.every(r=>r&&typeof r.id==='string'&&typeof r.title==='string');
async function readCachedCatalog(){try{if(typeof caches==='undefined')return null;const cache=await caches.open('drama-public-catalog-v1'),response=await cache.match('/__public-catalog');if(!response)return null;const value=await response.json();if(value.version!==1||!validCatalogPayload(value.payload))return null;for(const m of value.payload.items)if(m.source==='a'&&!m.flowerId)m.tags=[];return value.payload;}catch{return null;}}
async function writeCachedCatalog(payload){try{if(typeof caches==='undefined')return;const cache=await caches.open('drama-public-catalog-v1');await cache.put('/__public-catalog',new Response(JSON.stringify({version:1,savedAt:Date.now(),payload}),{headers:{'content-type':'application/json'}}));}catch{}}
function catalogPause(ms){return typeof setTimeout==='function'?new Promise(resolve=>setTimeout(resolve,ms)):Promise.resolve();}
async function fetchCatalogPayload(path){const controller=typeof AbortController==='function'?new AbortController():null,timer=controller&&typeof setTimeout==='function'?setTimeout(()=>controller.abort(),18000):null;try{const response=await fetch(path,{cache:'no-store',...(controller?{signal:controller.signal}:{})});if(!response.ok)throw Error('目录暂时不可用');const payload=await response.json();if(!validCatalogPayload(payload))throw Error('目录数据不完整');return {payload,stale:response.headers?.get('x-catalog-stale')==='1'};}finally{if(timer!==null)clearTimeout(timer);}}
function applyPublicCatalog(payload){data=payload.items;syncReads();populatePlatforms();catalogMeta=payload.meta;catalogLoaded=true;$('#source-status').innerHTML=catalogMeta.sources.map(s=>`<div><strong>${esc(s.source==="e"?"短喵":s.name)}</strong> · ${s.count} 条<div class="count">最后成功采集：${catalogDate(s.successAt)}${s.error?' · 本次更新失败，保留旧数据':s.warning?' · '+esc(s.warning):''}</div></div>`).join('');populateDates();populateTags();render();renderProposals();}
async function loadCatalog(force=false){if(catalogInFlight)return catalogInFlight;catalogLoading=true;$('#retry-catalog').hidden=true;if(!catalogLoaded)$('#catalog-notice').textContent='正在加载剧集目录…';catalogInFlight=(async()=>{if(!catalogLoaded){const cached=await readCachedCatalog();if(cached){applyPublicCatalog(cached);$('#catalog-notice').textContent='已显示上次目录，正在检查更新…';}}for(let attempt=0;attempt<3;attempt++){try{if(attempt)await catalogPause(attempt===1?900:2500);const {payload,stale}=await fetchCatalogPayload('/api/catalog'+(force||attempt?'?fresh='+Date.now():''));applyPublicCatalog(payload);$('#catalog-notice').textContent=stale?'正在显示最近保存的目录，最新目录暂时不可用。':'';$('#retry-catalog').hidden=!stale;await writeCachedCatalog(payload);return;}catch{}}$('#catalog-notice').textContent=catalogLoaded?'当前显示上次目录，最新目录暂时连接失败。':'目录加载暂时失败，已自动重试；请点“重试加载目录”。';$('#retry-catalog').hidden=false;})();try{await catalogInFlight;}finally{catalogInFlight=null;catalogLoading=false;render();}}
function latestSortKey(group){const source=$('#source-filter').value;const rows=group.members.filter(m=>(!source||m.source===source)&&dateMatches(m));const day=rows.map(r=>r.date||'').sort().at(-1)||'';const current=rows.filter(r=>(r.date||'')===day);const timed=current.filter(r=>Number.isFinite(r.sortAt)&&r.sortAt>0);const preferred=(timed.length?timed:current).slice().sort((a,b)=>timed.length?(b.sortAt-a.sortAt):((a.source||'').localeCompare(b.source||'')||(a.sourceOrder??Number.MAX_SAFE_INTEGER)-(b.sourceOrder??Number.MAX_SAFE_INTEGER)))[0];return {day,time:preferred?.sortAt||0,hasTime:timed.length?1:0,source:preferred?.source||'',order:preferred?.sourceOrder??data.indexOf(preferred)};}
function compareLatest(a,b){const x=latestSortKey(a),y=latestSortKey(b);return y.day.localeCompare(x.day)||y.hasTime-x.hasTime||y.time-x.time||x.source.localeCompare(y.source)||x.order-y.order;}
function aliasPreview(d){return d.aliases.length?`<div class="alias-block"><span class="alias-text" id="aliases-${d.id}">其他名字：${esc(d.aliases.join(' / '))}</span><button class="alias-toggle" data-alias-toggle="${d.id}" aria-expanded="false" aria-controls="aliases-${d.id}">展开</button></div>`:'';}
function dislikeStamp(id){const ink='dislike-ink-'+id;return `<svg class="dislike-stamp" viewBox="0 0 120 120" role="img" aria-label="已标记狠踩"><defs><mask id="${ink}" maskUnits="userSpaceOnUse" x="0" y="0" width="120" height="120"><rect width="120" height="120" fill="white"/><g fill="black"><circle cx="30" cy="18" r="1.6"/><circle cx="87" cy="22" r="2"/><circle cx="14" cy="60" r="1.8"/><circle cx="103" cy="77" r="2.1"/><circle cx="39" cy="104" r="1.8"/><circle cx="80" cy="99" r="1.4"/><circle cx="25" cy="88" r="1.3"/><circle cx="92" cy="43" r="1.6"/><circle cx="54" cy="16" r="1.2"/><circle cx="42" cy="36" r="1.1"/><circle cx="79" cy="83" r="1.4"/></g><path d="M17 29l8 3m70 63l10 3M32 78l7-2M45 97l9-2M93 16l-3 7M12 75l7-2M60 106l3-6" stroke="black" stroke-width="2"/></mask></defs><g mask="url(#${ink})"><circle cx="60" cy="60" r="53" fill="none" stroke="currentColor" stroke-width="8"/><circle cx="60" cy="60" r="40" fill="none" stroke="currentColor" stroke-width="2"/><g fill="currentColor" stroke="currentColor" stroke-width="0.65" stroke-linejoin="round" aria-hidden="true"><path d="M38.24 48.344 38.464 48.536Q39.903999999999996 49.592 40.672 50.007999999999996Q40.864000000000004 50.104 40.976 50.184Q41.088 50.263999999999996 41.120000000000005 50.328Q41.024 50.552 40.672 51.08Q40.32 51.608000000000004 39.808 52.376000000000005Q38.528 54.296 38.528 54.519999999999996Q38.528 54.68 38.623999999999995 55.016000000000005Q38.72 55.352000000000004 38.848 55.736Q39.2 56.824 39.312 57.768Q39.424 58.712 39.424 60.472Q39.424 66.04 38.368 69.624Q37.92 71.128 37.504000000000005 71.73599999999999Q37.088 72.344 36.384 72.344Q36.0 72.344 35.36 72.152L34.752 71.896Q33.312 71.256 33.088 71.128L33.056 71.096Q33.056 71.032 33.376 70.872Q34.112 70.552 35.024 69.28800000000001Q35.936 68.024 36.672 66.328Q37.376 64.664 37.6 63.576Q37.696 62.872 37.696 62.2Q37.696 61.784 37.632 61.784Q37.6 61.784 37.088 62.296Q36.8 62.584 35.903999999999996 63.288Q35.072 63.832 33.952 64.728Q32.672 65.656 32.448 65.752L32.224000000000004 65.912L32.064 65.72Q31.776 65.368 31.055999999999997 63.815999999999995Q30.336 62.263999999999996 30.336 62.007999999999996Q30.336 61.944 30.496 61.976Q30.56 62.04 32.0 62.04L33.376 62.104L34.208 61.72Q35.136 61.336 35.456 61.144Q35.775999999999996 60.952 36.480000000000004 60.408Q36.8 60.088 37.056 59.912000000000006Q37.312 59.736000000000004 37.408 59.64Q37.536 59.608000000000004 37.536 59.352000000000004Q37.536 58.68 37.424 57.944Q37.312 57.208 37.184 56.792L37.056 56.504L36.288 57.432L35.712 58.072Q35.296 58.584 34.944 58.968L34.4 59.576L33.76 59.288Q33.12 59.128 32.480000000000004 58.775999999999996L31.456 58.263999999999996Q31.296 58.2 31.183999999999997 58.120000000000005Q31.072 58.04 31.04 57.976Q31.04 57.879999999999995 31.232 57.751999999999995Q31.424 57.624 31.552 57.624Q31.712 57.624 31.744 57.464Q31.808 57.432 31.856 57.400000000000006Q31.904 57.368 32.0 57.368Q32.16 57.368 32.576 57.112Q32.96 56.92 34.016000000000005 56.136Q35.072 55.352000000000004 35.488 54.968L35.872 54.647999999999996L35.584 54.296Q35.328 53.976 34.304 53.304Q33.856 53.016 33.552 52.80799999999999Q33.248 52.599999999999994 33.184 52.504000000000005Q33.12 52.408 33.68 51.592Q34.24 50.775999999999996 34.368 50.775999999999996Q34.432 50.808 34.496 50.872Q34.56 50.936 34.624 51.032Q34.752 51.288 35.80800000000001 52.263999999999996Q36.864000000000004 53.239999999999995 36.928 53.176Q37.056 53.016 37.328 52.408Q37.6 51.8 37.792 51.16Q38.144 50.135999999999996 38.144 49.592L38.176 48.664ZM54.336 49.848Q54.336 49.944 54.304 50.392Q54.272000000000006 50.84 54.24 51.704Q54.08 53.528 54.08 57.272Q54.08 59.032 54.144000000000005 59.672L54.208 60.024H53.664Q51.968 60.056 49.072 60.104Q46.176 60.152 44.928 60.216L44.64 62.808Q44.480000000000004 64.568 44.272000000000006 66.29599999999999Q44.064 68.024 43.968 68.44Q43.968 68.632 44.032 68.632Q44.224000000000004 68.632 46.384 67.592Q48.544 66.55199999999999 48.608000000000004 66.424Q48.576 66.36 48.480000000000004 66.168Q48.384 65.976 48.192 65.688Q47.584 64.856 47.488 64.536Q47.36 64.312 47.216 64.072Q47.072 63.832 46.944 63.608Q46.72 63.288 46.592 62.936Q46.464 62.584 46.528 62.488L47.424 62.232L48.896 61.72Q48.928 61.72 49.28 62.584Q49.536 63.064 49.68 63.367999999999995Q49.824 63.672 49.92 63.688Q50.016000000000005 63.704 50.208 63.608Q50.656 63.512 52.512 62.104Q53.344 61.496 53.44 61.592Q53.664 62.007999999999996 54.624 63.128Q54.656 63.16 54.864000000000004 63.416Q55.072 63.672 55.072 63.8Q55.072 63.928 54.608000000000004 64.104Q54.144000000000005 64.28 53.6 64.44Q53.056 64.6 52.8 64.664Q52.512 64.728 52.08 64.856Q51.647999999999996 64.984 51.647999999999996 65.016Q51.552 65.048 52.512 65.88Q53.760000000000005 67.0 55.519999999999996 67.544Q56.192 67.736 56.928 67.736Q57.344 67.736 58.24 67.608Q58.816 67.544 58.816 67.576Q58.816 67.64 58.192 68.584Q57.568 69.528 57.184 69.944Q56.832 70.36 56.672 70.50399999999999Q56.512 70.648 56.128 70.776Q55.616 71.0 55.2 71.0Q54.72 71.0 54.048 70.68Q53.28 70.296 52.448 69.72Q51.616 69.144 51.04 68.568Q50.336 67.896 50.304 67.896Q50.24 67.896 49.28 68.52000000000001Q48.32 69.144 47.263999999999996 69.88Q46.528 70.392 45.488 70.952Q44.448 71.512 43.84 71.768Q43.552 71.864 43.328 71.96000000000001Q43.104 72.056 43.008 72.088Q42.816 72.152 42.72 72.152Q42.432 72.152 41.728 71.544Q41.28 71.128 41.088 70.904Q40.896 70.68 40.384 69.88Q40.096000000000004 69.464 40.016000000000005 69.256Q39.936 69.048 40.0 69.016Q40.352000000000004 68.824 41.408 68.44Q41.568 68.376 41.76 67.976Q41.952 67.576 42.048 66.968Q42.368 65.464 42.4 58.775999999999996Q42.4 54.808 42.336 52.983999999999995Q42.272 51.16 42.048 50.68L41.984 50.391999999999996L42.528 50.328Q42.848 50.263999999999996 46.688 50.2Q49.088 50.135999999999996 51.44 50.024Q53.792 49.912 54.112 49.816Q54.336 49.784 54.336 49.848ZM52.192 52.344H49.216L45.504000000000005 52.376000000000005Q44.928 52.408 44.8 52.456Q44.672 52.504000000000005 44.704 52.664V53.528V54.232L46.272000000000006 54.2Q48.192 54.104 49.760000000000005 54.04Q51.328 53.976 52.0 53.944Q52.16 53.879999999999995 52.192 53.736Q52.224000000000004 53.592 52.192 52.983999999999995ZM52.0 56.12H44.768L44.704 56.536Q44.64 56.952 44.64 57.528V58.135999999999996H46.368Q48.256 58.135999999999996 48.928 58.04L50.72 57.879999999999995Q51.616 57.784 51.775999999999996 57.688Q51.84 57.592 51.968 56.856Z"/><path d="M71.488 49.944Q71.872 49.944 71.872 50.007999999999996Q71.904 50.04 71.904 50.68Q71.904 51.928 71.824 54.232Q71.744 56.536 71.68 56.568Q71.616 56.632 70.88 56.632Q70.016 56.632 69.152 56.728Q68.19200000000001 56.76 66.816 56.792Q65.44 56.824 64.416 56.792H64.224L64.19200000000001 55.96L64.128 55.0Q64.128 54.903999999999996 64.08 54.504Q64.032 54.104 64.0 53.656Q63.936 52.216 63.84 51.416L63.776 50.328Q63.776 50.263999999999996 64.352 50.232Q64.928 50.2 66.208 50.2Q67.392 50.2 69.696 50.072Q71.29599999999999 49.944 71.488 49.944ZM69.792 52.376000000000005H68.0L66.24 52.408V53.4Q66.24 54.424 66.304 54.488Q66.368 54.519999999999996 67.75999999999999 54.455999999999996Q69.152 54.391999999999996 69.696 54.328Q69.728 54.328 69.744 53.976Q69.76 53.623999999999995 69.76 53.336ZM85.248 48.727999999999994Q85.312 48.727999999999994 85.26400000000001 49.016Q85.21600000000001 49.304 85.056 49.944L84.64 51.416Q84.544 51.768 84.49600000000001 51.848Q84.44800000000001 51.928 84.256 51.96Q83.80799999999999 52.120000000000005 78.336 52.536Q77.664 52.632 76.96000000000001 52.67999999999999Q76.256 52.727999999999994 76.096 52.76Q75.872 52.855999999999995 75.296 52.855999999999995L74.912 52.824L74.496 51.512Q74.08 50.135999999999996 74.08 50.072Q74.08 50.007999999999996 74.576 50.04Q75.072 50.072 76.032 50.168Q76.384 50.2 77.376 50.2Q79.392 50.2 80.44800000000001 50.04Q81.088 49.944 81.824 49.688L83.232 49.304Q83.872 49.208 84.576 48.983999999999995ZM84.32 52.344Q84.32 52.344 84.864 52.952Q86.016 54.391999999999996 86.352 54.952Q86.688 55.512 86.464 55.704Q86.4 55.8 84.80000000000001 56.488Q83.2 57.176 82.656 57.336Q82.432 57.432 82.256 57.480000000000004Q82.08 57.528 82.016 57.496L82.336 56.92Q82.976 55.928 83.36 54.936Q83.392 54.808 83.488 54.584Q83.584 54.36 83.616 54.232Q83.776 53.944 84.064 53.111999999999995Q84.128 52.824 84.19200000000001 52.616Q84.256 52.408 84.32 52.344ZM80.992 52.536 81.056 52.824Q81.12 53.016 81.12 54.072Q81.12 54.968 81.05600000000001 55.912000000000006Q80.992 56.856 80.928 56.952Q80.864 57.016 80.464 56.727999999999994Q80.064 56.44 79.52 55.96Q78.56 55.064 78.336 54.936Q77.952 54.616 77.952 54.584L78.688 54.072Q78.944 53.944 79.168 53.784Q79.392 53.623999999999995 79.584 53.528L80.224 53.111999999999995ZM75.232 53.816Q75.456 53.56 75.648 53.4Q75.84 53.239999999999995 75.936 53.208Q75.968 53.239999999999995 76.096 53.559999999999995Q76.224 53.879999999999995 76.288 54.072Q76.8 55.32 77.024 57.048Q77.056 57.336 77.03999999999999 57.384Q77.024 57.432 76.864 57.432Q76.672 57.432 76.208 57.272000000000006Q75.744 57.112 75.264 56.888Q74.624 56.568 74.144 56.376Q73.536 56.184 73.312 56.024L73.024 55.928L73.792 55.192ZM68.384 57.368H69.376V58.488Q69.376 59.608000000000004 69.472 59.864L69.504 60.088H70.112Q70.208 60.088 71.456 59.992Q71.872 59.928 72.112 59.896Q72.352 59.864 72.384 59.896Q72.416 59.928 72.384 60.056L72.16 61.176L72.0 62.104L71.52 62.168Q70.528 62.296 70.272 62.328Q69.536 62.424 69.408 62.552Q69.376 62.584 69.392 62.968Q69.408 63.352 69.408 63.672L69.504 64.664L69.728 64.632L70.272 64.44Q70.528 64.312 71.21600000000001 64.104Q71.904 63.896 72.256 63.832Q72.416 63.832 72.544 63.896Q72.608 64.056 72.75200000000001 65.048Q72.896 66.04 72.864 66.072Q72.8 66.168 70.304 66.80799999999999Q69.504 67.096 69.184 67.16L68.128 67.576L64.864 68.824Q62.912 69.56 62.624 69.464Q62.56 69.464 62.496 69.4Q62.432 69.336 62.4 69.272Q62.24 69.048 61.712 66.936Q61.184 64.824 61.248 64.728Q61.344 64.728 61.664 64.888Q63.2 65.688 63.328 65.688Q63.424 65.688 63.424 65.304Q63.424 64.856 63.232 62.552Q63.168 61.528 63.104 61.112L63.04 60.024Q62.976 59.352000000000004 63.008 59.32Q63.008 59.256 63.36 59.32Q63.84 59.416 64.576 59.416H65.504V59.672L65.376 62.712L65.28 65.432H65.376L66.08 65.368Q66.72 65.304 67.072 65.24000000000001Q67.424 65.176 67.488 65.128Q67.552 65.08 67.616 64.888Q67.68 64.728 67.68 63.448Q67.68 61.976 67.552 59.416Q67.392 58.104 67.392 57.432Q67.392 57.368 68.384 57.368ZM81.184 57.304 81.21600000000001 58.072Q81.21600000000001 58.808 81.28 58.808Q81.28 58.808 81.98400000000001 58.903999999999996Q82.368 59.0 83.328 58.968Q85.024 58.775999999999996 86.592 58.455999999999996Q88.16 58.135999999999996 88.736 57.848Q89.856 57.336 90.048 57.336Q90.208 57.336 89.76 59.416L89.44 61.016Q89.44 61.08 87.072 61.144Q83.68 61.208 83.68 61.304Q83.68 61.304 84.096 61.912Q84.672 62.712 86.144 63.72Q87.616 64.728 88.768 65.144Q89.28 65.304 90.08 65.304Q90.816 65.304 91.29599999999999 65.24Q92.128 65.176 92.128 65.208Q92.16 65.272 91.984 65.864Q91.80799999999999 66.456 91.584 66.904Q90.816 68.344 90.304 68.632Q90.112 68.76 89.792 68.84Q89.47200000000001 68.92 89.184 68.92Q88.96000000000001 68.92 88.864 68.888Q88.512 68.856 88.0 68.472Q87.488 68.088 86.592 67.224Q83.648 64.44 82.208 62.328Q81.824 61.784 81.504 61.592L81.376 61.56Q81.248 61.56 81.232 61.688Q81.21600000000001 61.816 81.248 62.168L81.536 67.384L81.696 70.52L81.856 72.408L81.888 72.856Q81.856 72.888 80.512 72.536Q79.264 72.216 78.52799999999999 72.088L77.664 71.928L77.6 71.896Q77.6 71.8 77.92 71.448Q78.88 70.232 79.008 69.208Q79.29599999999999 67.768 79.29599999999999 64.76V62.936L75.2 68.408Q74.496 68.824 73.488 69.288Q72.48 69.752 72.416 69.72Q72.19200000000001 69.176 71.712 67.832Q71.232 66.488 71.232 66.36L72.224 66.328Q72.96000000000001 66.328 73.21600000000001 66.28Q73.472 66.232 74.176 65.976Q78.624 61.4 78.624 61.176Q78.624 61.112 78.112 61.144Q77.888 61.176 77.344 61.192Q76.8 61.208 75.936 61.304Q74.272 61.432 73.728 61.56Q73.088 61.688 73.024 61.688Q72.832 61.688 72.73599999999999 61.512Q72.64 61.336 72.52799999999999 60.855999999999995Q72.416 60.376 72.352 60.056Q72.096 59.192 71.968 58.391999999999996Q71.968 58.36 72.032 58.36L72.352 58.424Q73.088 58.584 74.43199999999999 58.696Q75.776 58.808 77.248 58.808H79.29599999999999V57.24L80.224 57.272Z"/></g></g></svg>`;}
function vaultStamp(id){return `<svg class="vault-stamp" viewBox="0 0 120 120" role="img" aria-label="已典藏"><path d="M113.50 60.00 L113.22 61.31 L112.41 62.57 L111.20 63.78 L109.76 64.90 L108.29 65.96 L107.01 66.97 L106.08 68.00 L105.61 69.07 L105.63 70.25 L106.10 71.55 L106.90 72.98 L107.85 74.51 L108.75 76.10 L109.41 77.68 L109.67 79.16 L109.43 80.47 L108.67 81.57 L107.44 82.44 L105.86 83.08 L104.10 83.57 L102.34 83.98 L100.76 84.43 L99.51 85.02 L98.66 85.83 L98.24 86.93 L98.17 88.31 L98.36 89.94 L98.65 91.72 L98.87 93.53 L98.88 95.24 L98.55 96.71 L97.83 97.83 L96.71 98.55 L95.24 98.88 L93.53 98.87 L91.72 98.65 L89.94 98.36 L88.31 98.17 L86.93 98.24 L85.83 98.66 L85.02 99.51 L84.43 100.76 L83.98 102.34 L83.57 104.10 L83.08 105.86 L82.44 107.44 L81.57 108.67 L80.47 109.43 L79.16 109.67 L77.68 109.41 L76.10 108.75 L74.51 107.85 L72.98 106.90 L71.55 106.10 L70.25 105.63 L69.07 105.61 L68.00 106.08 L66.97 107.01 L65.96 108.29 L64.90 109.76 L63.78 111.20 L62.57 112.41 L61.31 113.22 L60.00 113.50 L58.69 113.22 L57.43 112.41 L56.22 111.20 L55.10 109.76 L54.04 108.29 L53.03 107.01 L52.00 106.08 L50.93 105.61 L49.75 105.63 L48.45 106.10 L47.02 106.90 L45.49 107.85 L43.90 108.75 L42.32 109.41 L40.84 109.67 L39.53 109.43 L38.43 108.67 L37.56 107.44 L36.92 105.86 L36.43 104.10 L36.02 102.34 L35.57 100.76 L34.98 99.51 L34.17 98.66 L33.07 98.24 L31.69 98.17 L30.06 98.36 L28.28 98.65 L26.47 98.87 L24.76 98.88 L23.29 98.55 L22.17 97.83 L21.45 96.71 L21.12 95.24 L21.13 93.53 L21.35 91.72 L21.64 89.94 L21.83 88.31 L21.76 86.93 L21.34 85.83 L20.49 85.02 L19.24 84.43 L17.66 83.98 L15.90 83.57 L14.14 83.08 L12.56 82.44 L11.33 81.57 L10.57 80.47 L10.33 79.16 L10.59 77.68 L11.25 76.10 L12.15 74.51 L13.10 72.98 L13.90 71.55 L14.37 70.25 L14.39 69.07 L13.92 68.00 L12.99 66.97 L11.71 65.96 L10.24 64.90 L8.80 63.78 L7.59 62.57 L6.78 61.31 L6.50 60.00 L6.78 58.69 L7.59 57.43 L8.80 56.22 L10.24 55.10 L11.71 54.04 L12.99 53.03 L13.92 52.00 L14.39 50.93 L14.37 49.75 L13.90 48.45 L13.10 47.02 L12.15 45.49 L11.25 43.90 L10.59 42.32 L10.33 40.84 L10.57 39.53 L11.33 38.43 L12.56 37.56 L14.14 36.92 L15.90 36.43 L17.66 36.02 L19.24 35.57 L20.49 34.98 L21.34 34.17 L21.76 33.07 L21.83 31.69 L21.64 30.06 L21.35 28.28 L21.13 26.47 L21.12 24.76 L21.45 23.29 L22.17 22.17 L23.29 21.45 L24.76 21.12 L26.47 21.13 L28.28 21.35 L30.06 21.64 L31.69 21.83 L33.07 21.76 L34.17 21.34 L34.98 20.49 L35.57 19.24 L36.02 17.66 L36.43 15.90 L36.92 14.14 L37.56 12.56 L38.43 11.33 L39.53 10.57 L40.84 10.33 L42.32 10.59 L43.90 11.25 L45.49 12.15 L47.02 13.10 L48.45 13.90 L49.75 14.37 L50.93 14.39 L52.00 13.92 L53.03 12.99 L54.04 11.71 L55.10 10.24 L56.22 8.80 L57.43 7.59 L58.69 6.78 L60.00 6.50 L61.31 6.78 L62.57 7.59 L63.78 8.80 L64.90 10.24 L65.96 11.71 L66.97 12.99 L68.00 13.92 L69.07 14.39 L70.25 14.37 L71.55 13.90 L72.98 13.10 L74.51 12.15 L76.10 11.25 L77.68 10.59 L79.16 10.33 L80.47 10.57 L81.57 11.33 L82.44 12.56 L83.08 14.14 L83.57 15.90 L83.98 17.66 L84.43 19.24 L85.02 20.49 L85.83 21.34 L86.93 21.76 L88.31 21.83 L89.94 21.64 L91.72 21.35 L93.53 21.13 L95.24 21.12 L96.71 21.45 L97.83 22.17 L98.55 23.29 L98.88 24.76 L98.87 26.47 L98.65 28.28 L98.36 30.06 L98.17 31.69 L98.24 33.07 L98.66 34.17 L99.51 34.98 L100.76 35.57 L102.34 36.02 L104.10 36.43 L105.86 36.92 L107.44 37.56 L108.67 38.43 L109.43 39.53 L109.67 40.84 L109.41 42.32 L108.75 43.90 L107.85 45.49 L106.90 47.02 L106.10 48.45 L105.63 49.75 L105.61 50.93 L106.08 52.00 L107.01 53.03 L108.29 54.04 L109.76 55.10 L111.20 56.22 L112.41 57.43 L113.22 58.69Z" fill="none" stroke="currentColor" stroke-width="8" stroke-linejoin="round"/><circle cx="60" cy="60" r="39" fill="none" stroke="currentColor" stroke-width="2"/><g fill="currentColor" stroke="currentColor" stroke-width="0.8" stroke-linejoin="round" aria-hidden="true"><path d="M48.995000000000005 49.176Q49.025999999999996 49.207 48.623000000000005 49.888999999999996Q48.189 50.602000000000004 48.049499999999995 51.1135Q47.91 51.625 47.879000000000005 52.586L47.848 53.702H48.592Q49.057 53.702 49.4135 53.64Q49.769999999999996 53.578 50.730999999999995 53.33L52.373999999999995 52.927Q52.622 52.927 52.715 53.051L52.870000000000005 53.144V58.29Q52.870000000000005 63.374 52.932 63.374L53.397 63.281L54.42 63.064Q55.691 62.847 56.652 62.32Q56.9 62.134 57.50449999999999 61.8395Q58.108999999999995 61.545 58.357 61.452Q58.388 61.452 58.202 62.1185Q58.016 62.785 57.923 63.064Q57.613 63.839 57.21 64.645Q56.838 65.389 56.667500000000004 65.606Q56.497 65.82300000000001 56.1715 65.9005Q55.846000000000004 65.978 54.823 66.04Q53.489999999999995 66.102 53.025 66.04Q51.289 65.792 46.143 65.792H44.469L42.113 65.854Q39.075 65.916 38.641 65.947L36.223 66.071Q34.239 66.102 32.379 66.443Q31.634999999999998 66.505 31.573 66.474Q31.511 66.412 31.046 64.459Q30.581 62.506 30.612000000000002 62.444L31.48 62.723Q31.79 62.785 32.177499999999995 62.8935Q32.565 63.002 32.689 63.002Q32.906 63.064 34.2235 63.203500000000005Q35.541 63.343 36.13 63.374Q36.192 63.374 36.192 62.475Q36.192 61.204 36.099000000000004 59.328500000000005Q36.006 57.453 35.851 56.244Q35.727000000000004 55.004 35.727000000000004 54.229Q35.727000000000004 53.547 35.851 53.516000000000005L38.083 53.702Q39.974000000000004 53.95 40.47 53.95L40.78 53.888000000000005V53.33Q40.78 52.864999999999995 40.439 51.253L40.098 49.703Q40.098 49.641000000000005 40.222 49.61Q40.346000000000004 49.579 40.625 49.579L41.586 49.61L42.299 49.672Q43.167 49.734 43.167 49.734Q43.198 49.888999999999996 43.167 50.4625Q43.135999999999996 51.036 43.074 51.842Q42.95 53.919 43.012 53.981Q43.012 54.043 44.469 54.043L45.864000000000004 54.135999999999996L45.802 52.214Q45.739999999999995 50.571 45.678 49.765Q45.616 49.207 45.678 49.144999999999996Q46.236000000000004 49.114000000000004 47.352000000000004 49.1295Q48.468 49.144999999999996 48.995000000000005 49.176ZM40.935 55.996H38.144999999999996V58.6H41.028V57.763L40.997 56.461ZM45.833 55.996H43.229V58.662H43.57Q43.973 58.662 44.655 58.569Q45.337 58.476 45.678 58.414Q45.802 58.352000000000004 45.817499999999995 58.0885Q45.833 57.825 45.833 57.143ZM50.513999999999996 55.996H47.817V58.6H47.941Q48.003 58.569 48.499 58.5225Q48.995000000000005 58.476 49.242999999999995 58.445Q50.328 58.383 50.545 58.321L50.7 58.29L50.669 57.36Q50.607 56.306 50.545 56.213ZM49.025999999999996 60.088 47.817 60.025999999999996V63.312L48.84 63.343H50.266L50.607 63.312V61.855000000000004Q50.576 61.049 50.545 60.708Q50.513999999999996 60.367000000000004 50.421 60.274Q50.297 60.15 50.08 60.119Q49.863 60.088 49.025999999999996 60.088ZM41.028 60.119 40.625 60.15 39.168 60.212 38.144999999999996 60.305V63.312L39.199 63.374L40.594 63.528999999999996L40.873 63.56L40.935 62.165L40.997 60.46ZM45.492000000000004 60.15 44.407 60.212 43.291 60.305Q43.229 60.336 43.229 61.824V63.312H45.616L45.678 63.064Q45.771 62.723 45.771 61.513999999999996Q45.771 60.305 45.678 60.212Q45.616 60.15 45.492000000000004 60.15ZM42.237 67.218Q42.268 67.218 42.268 67.28Q42.268 67.497 42.051 67.962Q41.803 68.613 40.748999999999995 70.59700000000001Q39.695 72.581 39.571 72.643H39.54Q39.416 72.643 39.106 72.488Q38.796 72.364 37.339 70.938L35.975 69.574L37.06 69.295Q37.525 69.171 37.819500000000005 69.10900000000001Q38.114000000000004 69.047 38.207 69.016Q39.137 68.706 39.881 68.42699999999999Q40.625 68.148 41.121 67.838Q42.082 67.311 42.113 67.28Q42.175 67.218 42.237 67.218ZM49.491 67.931Q50.979 68.582 51.692 68.84549999999999Q52.405 69.109 53.397 69.295L54.544 69.605L54.233999999999995 69.946Q53.8 70.473 51.785 72.271Q51.475 72.581 51.304500000000004 72.674Q51.134 72.767 50.979 72.767Q50.762 72.767 50.669 72.6585Q50.576 72.55 50.111000000000004 71.899Q49.491 71.0 48.933 69.791Q48.870999999999995 69.667 47.941 67.962Q47.538 67.28 47.631 67.249Q47.662 67.156 47.9875 67.2645Q48.313 67.373 48.778 67.59Q49.242999999999995 67.807 49.491 67.931Z"/><path d="M79.995 48.68Q78.507 48.897 78.352 48.897Q78.352 49.144999999999996 78.507 49.486000000000004L78.724 51.129000000000005V52.183L78.197 52.245000000000005Q75.283 52.462 73.67099999999999 52.462H72.245V51.873000000000005Q72.245 51.129000000000005 73.051 49.734Q73.423 49.021 73.423 48.989999999999995L71.656 49.052L69.79599999999999 49.269000000000005Q69.765 49.3 69.765 49.393Q69.765 49.61 69.951 50.168Q70.23 50.912 70.23 51.222L70.385 51.966Q70.385 52.4 70.32300000000001 52.4Q70.261 52.4 69.92 52.431Q69.57900000000001 52.462 68.897 52.462L67.099 52.555Q66.076 52.555 65.549 52.4H65.394Q64.96 52.338 64.588 52.338Q64.43299999999999 52.338 64.65 52.555L65.332 53.671Q66.107 55.159 66.231 55.159L67.254 54.942Q68.618 54.539 69.79599999999999 54.415L70.53999999999999 54.322V56.275L72.245 56.182V55.531Q72.245 55.004 72.4 54.477000000000004V54.198L74.41499999999999 54.105000000000004Q75.376 54.105000000000004 76.399 54.043Q78.042 53.888000000000005 78.352 53.888000000000005H78.941Q79.003 54.446 78.941 55.004Q78.941 55.283 78.786 55.686L80.739 56.275Q80.646 55.407 80.646 55.066V53.733000000000004H81.173Q81.824 53.733000000000004 84.366 54.105000000000004L85.42 54.322L85.637 54.105000000000004L86.319 52.617000000000004Q87.001 51.129000000000005 86.815 51.129000000000005Q86.72200000000001 51.129000000000005 86.58250000000001 51.191Q86.443 51.253 86.226 51.284Q85.97800000000001 51.408 85.11 51.594L83.777 51.811Q82.878 51.966 81.855 52.028Q80.956 52.09 80.429 52.09V51.656Q80.46000000000001 51.501000000000005 80.491 51.284000000000006Q80.52199999999999 51.067 80.584 50.912Q80.67699999999999 50.292 81.39 49.207L81.7 48.68V48.617999999999995ZM83.839 54.787Q83.219 54.911 82.351 55.004Q81.886 55.097 81.607 55.1745Q81.328 55.252 81.328 55.314Q81.328 55.407 81.607 55.593Q81.979 55.81 82.971 56.275Q83.715 56.647 83.777 56.647Q83.994 56.647 83.994 56.43L84.459 54.787L84.366 54.694ZM76.926 55.903 75.748 56.275 75.717 56.337Q75.717 56.399 75.903 56.554L76.399 57.236000000000004L76.771 57.67Q76.771 57.732 75.934 57.732L73.423 57.67Q70.32300000000001 57.67 69.05199999999999 57.236000000000004H68.742H68.153Q67.998 57.236000000000004 67.998 57.546V58.724000000000004V59.468Q67.347 66.288 67.037 67.218Q66.82 67.621 66.82 67.962Q66.82 68.086 66.541 68.675Q66.262 69.264 66.169 69.481L65.611 70.69Q65.549 70.752 65.25450000000001 71.1705Q64.96 71.589 64.495 71.961Q64.061 72.488 63.627 72.922L63.379 73.17Q63.379 73.232 64.278 73.232Q65.27 73.232 66.231 73.015Q66.727 72.953 67.05250000000001 72.89099999999999Q67.378 72.829 67.471 72.705L67.781 72.054Q68.122 71.031 68.30799999999999 69.822L68.401 69.14Q68.556 68.086 68.68 67.807Q68.866 66.908 69.05199999999999 65.265L69.331 63.281L69.424 62.444Q69.424 61.173 69.858 59.53Q69.858 59.468 69.9045 59.437Q69.951 59.406 70.013 59.406Q70.075 59.313 70.23 59.251Q70.509 59.282 71.253 59.282Q72.92699999999999 59.282 75.748 59.096000000000004L77.887 59.034L78.28999999999999 59.933Q79.22 61.979 79.8865 63.3895Q80.553 64.8 80.739 65.048L80.956 65.637L81.111 65.947Q81.111 66.009 79.902 67.59Q79.065 69.171 77.39099999999999 70.845L76.554 71.682Q76.523 71.775 76.5695 71.79050000000001Q76.616 71.806 76.709 71.806Q77.825 72.178 78.538 72.178Q78.848 72.178 79.096 72.054Q80.863 69.543 82.227 67.497L82.506 68.024Q83.188 69.202 83.467 69.822Q84.211 71.217 84.366 71.372Q84.55199999999999 71.527 84.955 71.93Q85.358 72.333 85.699 72.55Q86.257 73.015 86.753 73.015Q87.28 73.015 87.931 72.333Q88.42699999999999 71.93 89.357 70.783Q90.194 69.45 90.411 68.241L90.473 67.59L89.357 68.241Q88.365 68.923 88.179 68.923Q87.962 68.923 87.714 69.078Q87.342 69.357 86.908 69.357Q86.536 69.357 85.699 68.768Q85.265 68.52 84.583 67.435Q83.80799999999999 65.854 83.715 65.854Q83.622 65.854 83.622 65.73Q83.59100000000001 65.699 83.59100000000001 65.606Q83.59100000000001 65.389 83.777 64.986Q84.18 64.18 84.366 63.932Q84.428 63.839 84.62950000000001 63.56Q84.831 63.281 84.893 63.033Q84.986 62.847 85.07900000000001 62.629999999999995Q85.172 62.413 85.265 62.289L85.42 62.072Q84.459 61.111000000000004 84.149 60.894L82.661 60.057L82.878 61.638L82.69200000000001 62.289Q82.661 62.382 82.61449999999999 62.6145Q82.568 62.847 82.506 62.971000000000004Q82.444 63.095 82.32 63.296499999999995Q82.196 63.498 82.134 63.498Q81.886 63.219 81.607 62.661Q80.491 60.397999999999996 79.902 59.034H80.739H82.816L83.901 59.065Q84.118 59.096000000000004 84.521 59.096000000000004Q85.07900000000001 59.189 85.203 59.096000000000004Q85.234 59.096000000000004 85.327 58.972Q85.42 58.848 85.482 58.724000000000004L86.226 57.391Q86.815 56.337 86.753 56.337Q86.505 56.43 86.164 56.492000000000004Q85.358 56.771 84.19550000000001 57.019Q83.033 57.266999999999996 82.816 57.298Q82.227 57.391 80.739 57.391L79.313 57.453L79.158 56.926Q79.003 56.647 78.507 55.376Q77.639 55.686 76.926 55.903ZM75.531 60.274Q75.128 60.522 72.772 60.522L70.32300000000001 60.584L70.447 62.599000000000004V65.575L70.013 71.31Q70.013 71.372 70.04400000000001 71.40299999999999Q70.075 71.434 70.168 71.434L70.757 71.155Q71.811 70.845 72.307 70.845Q72.741 70.845 73.02 70.814L74.849 70.783L76.64699999999999 70.845L77.019 70.628Q77.36 70.194 77.453 70.039L77.887 69.357L78.259 68.923V68.768L77.887 68.83Q77.732 68.892 77.48400000000001 68.95400000000001Q77.236 69.016 77.143 69.078Q76.709 69.202 76.027 69.202Q75.438 69.295 75.066 69.295Q75.004 69.295 75.004 68.458V67.59Q75.035 67.59 75.314 67.5435Q75.593 67.497 76.182 67.497H77.236L77.081 66.598Q77.05 66.381 77.05 65.916Q77.05 65.389 77.143 64.831Q77.236 63.684 77.236 63.033L76.182 63.126Q75.81 63.219 75.593 63.219Q75.345 63.219 75.159 63.188V62.134H76.864Q77.143 62.227000000000004 77.608 62.227000000000004Q77.608 61.731 77.763 61.173L77.98 59.902Q77.484 60.15 77.143 60.212ZM73.516 63.405Q73.423 63.498 73.144 63.498H72.307Q72.245 63.498 72.214 63.451499999999996Q72.18299999999999 63.405 72.18299999999999 63.343V62.816V62.289Q72.214 62.289 72.4 62.258Q72.586 62.227000000000004 72.92699999999999 62.227000000000004L73.051 62.134Q73.33 62.134 73.578 62.227000000000004Q73.67099999999999 62.227000000000004 73.67099999999999 62.506V62.661ZM75.655 66.164H73.733L72.028 66.226V65.42V64.676Q72.059 64.676 72.3535 64.64500000000001Q72.648 64.614 73.361 64.614L75.655 64.676V65.42ZM73.423 69.357Q73.361 69.45 72.772 69.45H72.028Q71.935 68.675 71.935 68.241Q71.935 67.59 72.028 67.497H72.617H73.361H73.67099999999999Q73.578 68.055 73.578 68.458Q73.578 69.357 73.423 69.357ZM68.68 62.444 68.835 62.227000000000004Q69.083 61.885999999999996 69.207 61.545Q69.517 60.987 69.424 60.894L69.114 60.739000000000004H68.525Q68.215 60.801 66.975 60.801Q65.89 60.801 65.17699999999999 60.646Q64.557 60.522 64.495 60.522Q64.464 60.367000000000004 64.464 60.119Q64.464 59.778 64.588 59.53Q64.65 59.189 64.96 58.29Q65.084 58.073 65.17699999999999 57.825Q65.27 57.577 65.332 57.453V57.391L65.239 57.298L63.999 57.453L62.883 57.608000000000004V58.879L62.263 62.506L67.099 62.289ZM62.511 64.893Q62.542 65.172 62.542 65.699Q62.542 68.303 60.651 70.318V70.566Q61.333 71.372 62.418 71.372Q62.511 71.372 62.666 71.124Q62.821 70.876 63.007 70.473Q64.092 68.272 64.588 65.048L66.076 64.986L67.998 64.893L68.153 64.676Q68.184 64.583 68.2615 64.4125Q68.339 64.242 68.463 63.994Q68.68 63.653 68.68 63.405Q68.618 63.405 68.494 63.374Q68.37 63.343 68.215 63.343H67.471Q67.068 63.56 65.983 63.56H64.123H62.635H62.046L62.139 63.777L62.418 64.614Z"/></g></svg>`;}
const pendingReads=new Set(),openReads=new Set();
function updateVersion(record){
 const note=String(record.flowerUpdate||'').normalize('NFKC').replace(/\s+/g,'');
 return JSON.stringify([/\d+集/.test(note)?null:record.date,note]);
}
function flowerUnread(r){
 if(cloudRead(r))return false;
 try{
  const stored=JSON.parse(localStorage.getItem(updateKey(r))||'null');
  if(!Array.isArray(stored))return true;
  const old=stored.length===3?updateVersion({date:stored[0],flowerUpdate:stored[2]}):JSON.stringify(stored);
  return old!==updateVersion(r);
 }catch{return true}
}
function updateKey(record){return 'flower-read:'+ (account?.id||'guest')+':'+record.id;}
function rememberCurrentUpdates(ids){
 syncReads();const selected=new Set(ids);
 for(const r of data)if(r.pageUpdate&&selected.has(r.id)){
  pageReadMemory.add(pageReadKey(r));
  try{localStorage.setItem(pageReadKey(r),'1');}catch{}
 }
 for(const r of data)if(r.flowerUpdate&&selected.has(r.id)){
  try{localStorage.setItem(updateKey(r),updateVersion(r));}catch{}
 }
}
function newerThanWatch(group,r){
 const status=groupWatchStatus(group);
 if(status!=='watched'&&!groupFollowing(group))return true;
 const times=account?(cloudListTimes.userId===account.id?cloudListTimes.watch:{}):localListTimes.watch;
 const since=Math.max(0,...group.members.filter(m=>watchState[m.id]===status).map(m=>Number(times?.[m.id])||0));
 if(!since)return true;
 if(r.sortAt>0)return (r.sortAt<1e11?r.sortAt*1000:r.sortAt)>since;
 if(r.date)return r.date>new Date(since+28800000).toISOString().slice(0,10);
 return false;
}
function hasLibraryUpdate(group){
 if(!groupFollowing(group)&&groupWatchStatus(group)!=='watched')return false;
 return group.members.some(r=>(r.pageUpdate?pageUnread(r):r.flowerUpdate&&flowerUnread(r))&&newerThanWatch(group,r));
}
function hasFollowUpdate(group){return groupFollowing(group)&&hasLibraryUpdate(group)}
function acknowledgeExpansion(group){
 if(!group||groupFlag(group,'folded')||pendingReads.has(group.id))return;
 const followed=hasFollowUpdate(group);
 if(!followed&&hasLibraryUpdate(group)){
  rememberCurrentUpdates(group.members.map(m=>m.id));
  render();
  return;
 }
 if(followed)rememberCurrentUpdates(group.members.map(m=>m.id));
 if(group.members.some(pageUnread))syncReads();
 for(const record of group.members.filter(pageUnread)){
  const key=pageReadKey(record);
  pageReadMemory.add(key);
  try{localStorage.setItem(key,'1');}catch{}
 }
 if(!followed)return;
 const ids=group.members.map(m=>m.id);
 pendingReads.add(group.id);
 if(watchFilter==='want'&&$('#want-kind').value==='following')openReads.add(group.id);
 updatePersonal({operation:'following',ids,value:false}).then(ok=>{
  pendingReads.delete(group.id);
  if(!ok)openReads.delete(group.id);
 });
}
function completionBadge(group,detail=false){
 const states=new Map();
 for(const m of sourceEntries(group)){
  if(!['已完结','未完结','分季完结'].includes(m.completion))continue;
  if(!states.has(m.completion))states.set(m.completion,new Set());
  states.get(m.completion).add(({a:'种花',b:'甜度满分',c:'喵仔',d:'第七页',e:'短喵'})[m.source]);
 }
 if(!states.size)return '';
 if(!detail&&states.size>1)states.delete('分季完结');
 if(states.size>1&&!detail)return '<span class="end-state mixed">已/未完结</span>';
 return [...states].map(([status,sources])=>'<span class="end-state '+(status==='已完结'?'done':'ongoing')+'">'+(states.size>1?[...sources].join('、')+' · ':'')+status+'</span>').join('');
}
function flowerUpdateBadge(d){
 const record=d.members.find(m=>m.source==='a'&&m.flowerUpdate);
 return record?`<span class="flower-update${hasLibraryUpdate(d)?' has-update':''}" title="种花更新 · ${esc(record.date||'')}">${esc(record.flowerUpdate)}</span>`:'';
}
const watchIcons={待看:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',已看:'<path d="M3.5 12.5l5.4 5.4L20.5 6"/>'};
function markWatch(d){
 const status=groupWatchStatus(d);
 const icon=(key,label,path)=>`<button type="button" class="markwatch" data-watch-group="${esc(d.id)}" data-watch="${key}" aria-label="${label}" title="${status===key?'取消':''}${label}" aria-pressed="${status===key}" data-status="${key}"><svg viewBox="0 0 24 24">${path}</svg></button>`;
 return icon('want','待看',watchIcons.待看)+icon('watched','已看',watchIcons.已看)
}
function waterfallCard(d,index){
 const id=esc(d.id),vault=Number.isFinite(vaultRank(d)),down=d.members.some(m=>disliked.includes(m.id));
 const favorite=d.members.some(m=>saved.includes(m.id)),platforms=dramaPlatforms(d);
 const labels={e:'短',a:'种',b:'甜',c:'喵',d:'七'};
 const scores=sourceEntries(d).filter(m=>m.score).sort((a,b)=>Number(b.source==='e')-Number(a.source==='e')).map(m=>
  `<span class="score-pill" data-score-source="${m.source}" title="${esc(SOURCE_NAMES[m.source])}" aria-label="${esc(SOURCE_NAMES[m.source])} ${m.score[0].toFixed(1)} 分">${labels[m.source]} ${m.score[0].toFixed(1)}</span>`).join('');
 const updated=hasLibraryUpdate(d)||d.members.some(m=>pageUnread(m)&&newerThanWatch(d,m));
 return `<article class="card flow-card" style="--ratio:${[1.94,1.44,1.64,1.55,2,1.84][index%6]}">
 <div class="flow-picture">
 <span class="cover-placeholder">${d.manual?'个人剧集':'暂无封面'}</span>
 ${d.manual?'':`<img data-flow-cover="${id}" alt="" referrerpolicy="no-referrer" decoding="async">`}
 ${completionBadge(d)}${heartButton(d)}${markWatch(d)}
 ${down?dislikeStamp(id):vault?vaultStamp(id):groupFollowing(d)?'<span class="following-stamp">追更</span>':''}
 </div>
 <div class="flow-info">
 <button type="button" class="flow-title" data-open-bio="${id}">${extraLibrary==='vault'?'№ '+(index+1)+' · ':''}${updated?'<i aria-label="有更新"></i>':''}${esc(d.title)}</button>
 <div class="flow-scores">${scores||'<small>暂无评分</small>'}</div>
 <div class="flow-meta">${groupNote(d)?'<span aria-label="有备注" title="有备注">✎</span>':''}<span>${esc(d.manual?(d.date||'个人剧集'):platforms.join(' · '))}</span>
 <button class="goldstar" data-id="${id}" aria-label="收藏" aria-pressed="${favorite}">${favorite?'★':'☆'}</button></div>
 ${d.manual?`<div class="flow-manual"><button data-edit-manual="${id}">修改剧名</button><button data-delete-manual="${id}">删除</button></div>`:''}
 ${vaultOrdering(d)}</div></article>`;
}
function sizeFlowCard(card){
 const span=Math.ceil((card.getBoundingClientRect().height+10)/4);
 if(span>2)card.style.gridRowEnd='span '+span;
}
const flowResize=typeof ResizeObserver==='function'?new ResizeObserver(entries=>{
 for(const {target} of entries)if(target.isConnected)sizeFlowCard(target);
}):null;
function layoutWaterfall(){
 flowResize?.disconnect();
 const cards=[...document.querySelectorAll('#result .flow-card')];
 const heights=cards.map(c=>c.getBoundingClientRect().height);
 cards.forEach((card,i)=>{
  if(heights[i])card.style.gridRowEnd='span '+Math.ceil((heights[i]+10)/4);
  flowResize?.observe(card);
  card.onclick=e=>{
   if(!e.target.closest('button,a,details,input,form'))card.querySelector('.flow-title').click();
  };
 });
}
function dramaCard(d,compact){const resourcesHidden=$('#display-mode').value==='summary'&&!expandedCards.has(d.id);compact=collapsedCards.has(d.id)||((compact||groupFlag(d,'folded'))&&!expandedCards.has(d.id));const names=[...new Set(sourceEntries(d).map(m=>SOURCE_NAMES[m.source]))],isDisliked=d.members.some(m=>disliked.includes(m.id)),isVault=Number.isFinite(vaultRank(d));return `<article class="card${compact?' compact-card':''}${isDisliked?' disliked-card':''}${isVault?' vault-card':''}">${isDisliked?dislikeStamp(d.id):''}${isVault?vaultStamp(d.id):''}${groupFollowing(d)?'<span class="following-stamp" aria-label="追更">追更</span>':''}${heartButton(d)}<button class="goldstar" data-id="${d.id}" aria-label="收藏" aria-pressed="${d.members.some(m=>saved.includes(m.id))}">${d.members.some(m=>saved.includes(m.id))?'★':'☆'}</button>${extraLibrary==='vault'?`<div class="vault-number">典藏 № ${vaultGroups().findIndex(g=>g.id===d.id)+1}</div>`:''}<div class="top" data-expand-card="${d.id}">${d.manual?markWatch(d):`<div class="cover-column"><div class="cover"><span class="cover-placeholder">暂无封面</span><button type="button" class="cover-retry" hidden>重试封面</button><img role="button" tabindex="0" aria-haspopup="dialog" title="查看大图" loading="lazy" data-cover="${d.id}" alt="${esc(d.title)}封面" referrerpolicy="no-referrer" decoding="async" hidden>${markWatch(d)}</div>${platformBadges(d)}</div>`}<div class="drama-info"><h2><span role="button" tabindex="0" data-card-toggle="${d.id}" aria-haspopup="dialog">${esc(d.title)}</span>${completionBadge(d)}${flowerUpdateBadge(d)}</h2>${compact?`<div class="en">${esc(d.en)}</div>`:`<div class="en">${esc(d.en)}</div>${aliasPreview(d)}${d.manual?'':`<div class="cover-proposal-links">${[['alias','别名'],['merge','合并'],['split','拆分']].map(([kind,label])=>`<button type="button" data-suggest="${d.id}" data-suggest-kind="${kind}">${label}</button>`).join('<span aria-hidden="true">｜</span>')}</div>`}`}${d.manual?`<div class="manual-origin">手动添加 · 仅自己可见<span class="manual-added-date">添加日期：${esc(d.date||'未记录')}</span></div>`:scorePreview(d)}<button data-open-bio="${d.id}">详情 ›</button><div class="drama-controls">${watchButtons(d)}</div>${compact?'':`${proposalsFor(d)}`}</div></div>${compact?'':`<div class="card-actions"><button type="button" data-vault="${d.id}" aria-pressed="${Number.isFinite(vaultRank(d))}"><svg viewBox="0 0 24 24"><path d="M5 3h14v18l-7-5-7 5z"/></svg>${Number.isFinite(vaultRank(d))?'已典藏':'典藏'}</button><button data-dislike="${d.id}" aria-pressed="${d.members.some(m=>disliked.includes(m.id))}"><svg viewBox="0 0 24 24"><path d="M7 14H3V3h4m0 11V3h12l2 3-3 8h-5l1 6-3 1z"/></svg>${d.members.some(m=>disliked.includes(m.id))?'已狠踩':'狠踩'}</button><button type="button" data-personal-flag="following" data-flag-group="${d.id}" aria-pressed="${groupFollowing(d)}"><svg viewBox="0 0 24 24"><path d="M4 17h16l-2-4V9a6 6 0 0 0-12 0v4zM10 20h4"/></svg>${groupFollowing(d)?'取消追更':'追更'}</button>${d.manual?`<button type="button" data-edit-manual="${d.id}">修改剧名</button><button type="button" class="delete-manual-button" data-delete-manual="${d.id}">删除</button>`:''}</div>`}<div class="card-note-tools">${notesCard(d)}<div class="card-secondary-links"><button type="button" data-personal-flag="folded" data-flag-group="${d.id}" aria-pressed="${groupFlag(d,'folded')}">${groupFlag(d,'folded')?'取消折叠':'折叠该剧'}</button>${introEntry(d)?'<span aria-hidden="true">｜</span>'+introEntry(d):''}</div></div>${compact||d.manual||!names.length?'':`<details class="source-details" ${resourcesHidden?'':'open'}><summary>来源与资源 · ${names.length} 站</summary><div class="rows">${sourceRows(d)}</div></details>`}${vaultOrdering(d)}</article>`;}
const starAnchors=new Map();
globalThis.addEventListener?.('resize',()=>requestAnimationFrame(positionStars));
function positionStars(){
 if($('#display-mode').value==='waterfall')return;
 const cards=document.querySelectorAll('#result .card');
 const positions=[];
 for(const card of cards){
  const star=card.querySelector('.goldstar');
  if(!star)continue;
  const key=star.dataset.id, width=card.offsetWidth;
  const previous=starAnchors.get(key);
  const compact=card.classList.contains('compact-card');
  const top=card.querySelector('.top');
  let y=previous?.width===width?previous.y:top.offsetTop+top.offsetHeight-29;
  if(compact&&!card.querySelector('.drama-notes[open]')){
   y=star.offsetTop;
   starAnchors.set(key,{width,y});
  }
  positions.push([card,Math.min(y,card.clientHeight-39)]);
 }
 for(const [card,y] of positions)card.style.setProperty('--star-anchor',y+'px');
}
function toggleDrama(id){
 const group=groupedCatalog().find(g=>g.id===id);
 if(!group)return;
 const mode=$('#display-mode').value;
 const folded=groupFlag(group,'folded');
 const opening=collapsedCards.has(id)||(!expandedCards.has(id)&&(folded||mode==='summary'||mode==='compact'));
 if(opening){
  collapsedCards.delete(id);
  expandedCards.add(id);
  acknowledgeExpansion(group);
 }else{
  openReads.delete(id);
  expandedCards.delete(id);
  if(mode!=='summary'&&!folded)collapsedCards.add(id);
 }
 render();
}
const browseFields=['q','completion-filter','platform-filter','source-filter','date-filter','date-end','min-rating','tag-filter','sort-filter','want-kind'];
function saveBrowseState(){try{sessionStorage.setItem('drama-browse-state',JSON.stringify({values:Object.fromEntries(browseFields.map(id=>[id,$('#'+id).value])),tags:selectedTags,onlyFav,watchFilter,extraLibrary,hideFolded:$('#hide-folded').checked,hideWatched:$('#hide-watched').checked}));}catch{}}
function restoreBrowseState(){try{const state=JSON.parse(sessionStorage.getItem('drama-browse-state')||'null');if(!state||typeof state!=='object')return;for(const id of browseFields){const value=state.values?.[id];if(typeof value!=='string'||value.length>500)continue;if(id==='completion-filter'&&!['','已完结','未完结'].includes(value))continue;if(id==='source-filter'&&!['','a','b','c','d','e'].includes(value))continue;if(id==='sort-filter'&&!['latest','rating'].includes(value))continue;if(id==='want-kind'&&!['','following','unwatched'].includes(value))continue;if(id==='date-filter'&&value&&!/^\d{4}-\d{2}-\d{2}$/.test(value))continue;if(id==='date-end'&&!['','same'].includes(value)&&!/^\d{4}-\d{2}-\d{2}$/.test(value))continue;if(id==='date-end'&&/^\d{4}-\d{2}-\d{2}$/.test(value))$('#date-end').innerHTML+='<option value="'+value+'">'+value+'</option>';$('#'+id).value=value;}selectedTags.splice(0,selectedTags.length,...(Array.isArray(state.tags)?state.tags.filter(t=>t&&typeof t.tag==='string'&&t.tag.length<=80&&['','a','b','c','d','e'].includes(t.source)).slice(0,100):[]));onlyFav=state.onlyFav===true;watchFilter=['watched','want'].includes(state.watchFilter)?state.watchFilter:'';extraLibrary=['likes','vault'].includes(state.extraLibrary)?state.extraLibrary:'';$('#hide-watched').checked=state.hideWatched===true;$('#hide-folded').checked=state.hideFolded===true;}catch{}}
function renderAppliedFilters(){
 const chips=[];
 function add(key,label){
  chips.push(`<button type="button" data-remove-filter="${key}" aria-label="移除${esc(label)}">${esc(label)}<span aria-hidden="true">×</span></button>`);
 }
 const source=$('#source-filter').value,min=$('#min-rating').value;
 const sites={a:'种花',b:'甜度',c:'喵仔',d:'第七页',e:'短喵'};
 if(source)add('source-filter',sites[source]);
 const completion=$('#completion-filter').value;
 if(completion)add('completion-filter',completion);
 if(min)add('min-rating',`评分 > ${min}`);
 const start=$('#date-filter').value,end=$('#date-end').value;
 if(start)add('date-filter',start+(end==='same'||end===start?'':end?' 至 '+end:' 至今'));
 chosenPlatforms().forEach((name,i)=>add('platform:'+i,name));
 selectedTags.forEach(({tag,source},i)=>add('tag:'+i,(sites[source]?sites[source]+' · ':'')+tag));
 if($('#tag-filter').value.trim())add('tag-filter','标签 · '+$('#tag-filter').value.trim());
 $('#applied-filters').innerHTML=chips.join('');
 $('#filter-caption').textContent=chips.length?'筛选 · '+chips.length:'筛选';
}
$('#applied-filters').onclick=e=>{
 const key=e.target.closest('[data-remove-filter]')?.dataset.removeFilter;
 if(!key)return;
 const [kind,i]=key.split(':');
 if(kind==='platform'){
  $('#platform-filter').value=chosenPlatforms().filter((_,j)=>j!==Number(i)).join('、');
  syncPlatformLabel();
 }else if(kind==='tag')selectedTags.splice(Number(i),1);
 else if(['date-filter','source-filter','min-rating','tag-filter','completion-filter'].includes(kind)){
  $('#'+kind).value='';
  if(kind==='date-filter')$('#date-end').value='same';
 }
 page=1;populateDates();populateTags();render();
};
const jumpCursors={want:{},watched:{}};
let jumpRequested=false;
function tapLibrary(kind){
 const cursor=jumpCursors[kind],now=Date.now();
 const twice=cursor.at&&now-cursor.at<=450;
 cursor.at=twice?0:now;
 if(watchFilter!==kind)chooseLibrary(kind);
 if(!twice||!$('#'+kind).classList.contains('has-update'))return;
 jumpRequested=true;
 render();
}
let renderedGroups=new Map();
function render(){
 document.querySelector("#drama-page[open] .bio-actions")?.repaint?.();
 renderAppliedFilters();
 $('#clear-search').hidden=!$('#q').value;
 $('#want-kind-label').hidden=watchFilter!=='want';
 paintLibraryBase();
 if(typeof skyReady!=='undefined'&&skyReady){
  if(skyTab===0)skyDraw();
  else{
   const category=$('#library-base').dataset.category;
   if(category!=='all')skyMine=category==='fav'?'favorites':category;
   skyActive(category==='all'?1:2);
  }
 }
 saveBrowseState();
 $('#open-date-calendar').textContent=$('#date-filter').value?($('#date-filter').value+($('#date-end').value==='same'?'（同一天）':' 至 '+($('#date-end').value||'今'))):'收录日期 ▦';
 const endValue=$('#date-end').value;$('#open-end-date').textContent=(endValue==='same'?'同一天':endValue||'至今')+' ▾';
 const q=norm($('#q').value);const groups=groupedCatalog();
 renderedGroups=new Map(groups.map(g=>[g.id,g]));
 if(watchFilter!=='want'||$('#want-kind').value!=='following')openReads.clear();
 $('#clear-updates').hidden=!groups.some(g=>hasLibraryUpdate(g)||g.members.some(m=>pageUnread(m)&&newerThanWatch(g,m)));
 $('#want').classList?.toggle('has-update',groups.some(hasFollowUpdate));
 $('#watched').classList?.toggle('has-update',groups.some(g=>groupWatchStatus(g)==='watched'&&hasLibraryUpdate(g)));
 let items=groups.filter(d=>(!onlyFav||d.members.some(m=>saved.includes(m.id)))&&(!watchFilter||groupWatchStatus(d)===watchFilter)&&(!extraLibrary||(extraLibrary==='likes'?groupLiked(d):Number.isFinite(vaultRank(d))))&&(!$('#hide-watched').checked||groupWatchStatus(d)!=='watched')&&(!$('#hide-folded').checked||!groupFlag(d,'folded'))&&(watchFilter!=='want'||!$('#want-kind').value||($('#want-kind').value==='following'?(groupFollowing(d)||openReads.has(d.id)):!groupFollowing(d)))&&matchesCatalogFilters(d)&&(nameMatches([d.title,d.en,...d.aliases],q)||(q&&dramaPlatforms(d).some(n=>norm(n).includes(q)))||d.members.some(m=>personal.notes[m.id]&&norm(personal.notes[m.id]).includes(q))));
 const sort=$('#sort-filter').value;items.sort((a,b)=>extraLibrary!=='vault'&&(watchFilter||onlyFav||extraLibrary==='likes')?(listAddedAt(b)-listAddedAt(a)||a.id.localeCompare(b.id)):extraLibrary==='vault'?vaultRank(a)-vaultRank(b):(sort==='rating'?Math.max(0,...b.members.map(m=>m.score?.[0]||0))-Math.max(0,...a.members.map(m=>m.score?.[0]||0)):0)||compareLatest(a,b));
 let jumpIndex=-1;
 if(jumpRequested){
  jumpRequested=false;
  let {lastUpdateId,nextUpdateIds=[]}=jumpCursors[watchFilter];
  let start=items.findIndex(g=>g.id===lastUpdateId);
  if(start<0&&lastUpdateId){
   const positions=new Map(items.map((g,i)=>[g.id,i]));
   const next=nextUpdateIds.find(id=>positions.has(id));
   if(next)start=positions.get(next)-1;
  }
  for(let i=1;i<=items.length;i++){
   const index=(start+i)%items.length;
   if(hasLibraryUpdate(items[index])){jumpIndex=index;
    lastUpdateId=items[index].id;
    nextUpdateIds=items.slice(index+1).concat(items.slice(0,index)).filter(hasLibraryUpdate).map(g=>g.id);
    Object.assign(jumpCursors[watchFilter],{lastUpdateId,nextUpdateIds});
    break}
  }
  if(jumpIndex<0){
   const hint=document.createElement('div');
   hint.className='update-hint';hint.setAttribute('role','status');
   hint.textContent='有更新的剧被当前筛选条件隐藏了';
   document.body.append(hint);setTimeout(()=>hint.remove(),2500);
  }
 }
 const pageSize=[12,24,48,96].includes(Number($('#page-size').value))?Number($('#page-size').value):24;const total=items.length,pages=Math.max(1,Math.ceil(total/pageSize));if(jumpIndex>=0){
  const targetPage=Math.floor(jumpIndex/pageSize)+1;
  page=$('#reading').value==='stream'?Math.max(page,targetPage):targetPage;
 }
 page=Math.min(page,pages);$('#catalog-summary').textContent=`${total} 部剧集 · ${catalogMeta?.sourceRecordCount||0} 条来源记录 · 第 ${page}/${pages} 页`;for(const suffix of ['','-top']){
 const label=$('#page-label'+suffix),start=Math.max(1,Math.min(page-1,pages-2));
 label.innerHTML=Array.from({length:Math.min(3,pages)},(_,i)=>`<button type="button" data-page="${start+i}" ${start+i===page?'aria-current="page"':''}>${start+i}</button>`).join('');
 const gap=visible=>`<i aria-hidden="true" style="visibility:${visible?'visible':'hidden'}">…</i>`;
 const left=start>1,right=start+2<pages;
 if(left)label.innerHTML=`<button class="lastnum" data-page="1">1</button>`+gap(start>2)+label.innerHTML;
 if(right)label.innerHTML+=gap(start+3<pages)+`<button class="lastnum" data-page="${pages}">${pages}</button>`;
 label.closest?.('nav')?.classList.remove('editing');
 $('#first-page'+suffix).disabled=page===1;
 $('#page-total'+suffix).textContent='/ '+pages;
 $('#jump-page'+suffix).max=String(pages);$('#jump-page'+suffix).value=String(page);$('#previous-page'+suffix).disabled=page<=1;$('#next-page'+suffix).disabled=page>=pages;}const stream=$('#reading').value==='stream';
 document.querySelectorAll('.pager').forEach(n=>n.hidden=stream);
 $('#sky-more').hidden=!stream||page>=pages;
 if(stream)$('#catalog-summary').textContent=total+' 部剧集 · 已显示 '+Math.min(total,page*pageSize)+' 部';
 items=items.slice(stream?0:(page-1)*pageSize,page*pageSize);
 const flow=$('#display-mode').value==='waterfall';
 $('#result').classList?.toggle('flow-grid',flow&&items.length>0);
 const switcher=$('#flow-toggle');
 if(switcher?.dataset){switcher.dataset.mode=flow?'flow':'list';switcher.setAttribute('aria-label',flow?'切换为列表':'切换为瀑布流');}
 $('#result').innerHTML=items.length?items.map((d,i)=>flow?waterfallCard(d,i+(stream?0:(page-1)*pageSize)):dramaCard(d,$('#display-mode').value==='compact')).join(''):'<div id="empty">'+(!catalogLoaded?(catalogLoading?'正在加载剧集目录…':'目录暂未加载，请重试。'):'没有匹配的剧集。')+'</div>';
 if(!catalogLoaded)$('#catalog-summary').textContent=catalogLoading?'正在加载网站目录…':'网站目录暂未加载，当前仅显示个人剧集。';
 if(jumpIndex>=0){
  const card=$('#result').children[stream?jumpIndex:jumpIndex%pageSize];
  if(card){
   card.classList.add('update-target');
   requestAnimationFrame(()=>card.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'}));
   setTimeout(()=>card.classList.remove('update-target'),2400);
  }
 }
 if(flow)layoutWaterfall();else flowResize?.disconnect();
 bindPersonalButtons(groups);paintPendingList();
 positionStars();
 document.querySelectorAll('[data-personal-flag]').forEach(b=>b.onclick=()=>{const group=groups.find(g=>g.id===b.dataset.flagGroup),flag=b.dataset.personalFlag;updatePersonal({operation:flag,ids:group.members.map(m=>m.id),value:flag==='following'?!groupFollowing(group):!groupFlag(group,flag)},b);});
 coverObserver?.disconnect();
 if(flow)document.querySelectorAll('[data-flow-cover]').forEach(img=>setupCover(img,renderedGroups.get(img.dataset.flowCover),true));
 bindProposalVotes();document.querySelectorAll('[data-cover]').forEach(img=>setupCover(img,groups.find(d=>d.id===img.dataset.cover)));
 document.querySelectorAll('[data-watch]').forEach(b=>b.onclick=()=>toggleWatchStatus(groups.find(d=>d.id===b.dataset.watchGroup),b.dataset.watch,b));
 document.querySelectorAll('[data-dislike]').forEach(b=>b.onclick=()=>toggleDislike(groups.find(d=>d.id===b.dataset.dislike),b));
 document.querySelectorAll('[data-id]').forEach(b=>b.onclick=()=>toggleFavorite(groups.find(d=>d.id===b.dataset.id),b));
 document.querySelectorAll('[data-alias-toggle]').forEach(b=>b.onclick=()=>{const expanded=b.getAttribute('aria-expanded')!=='true';b.parentElement.classList.toggle('is-expanded',expanded);b.setAttribute('aria-expanded',String(expanded));b.textContent=expanded?'收起':'展开';});
 document.querySelectorAll('.source-details>summary').forEach(summary=>summary.onclick=()=>{
  const id=summary.closest('.card').querySelector('[data-card-toggle]').dataset.cardToggle;
  if(!summary.parentElement.open){
   expandedCards.add(id);
   acknowledgeExpansion(groups.find(g=>g.id===id));
   summary.closest('.card').querySelectorAll('[data-page-unread]').forEach(el=>el.removeAttribute('data-page-unread'));
  }else if(openReads.delete(id))render();
 });
 document.querySelectorAll('[data-card-toggle]').forEach(b=>b.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();toggleDrama(b.dataset.cardToggle)}});
 document.querySelectorAll('[data-expand-card]').forEach(top=>top.onclick=e=>{if(e.target.closest('button,a,input,select,textarea,summary,details,[role=button]'))return;toggleDrama(top.dataset.expandCard);});
 bindSuggestions();bindProposalVotes();offerWatchImport();
}
const titleFor=id=>data.find(d=>d.id===id)?.title||'未知剧集';
function proposalTitleFor(id){const record=data.find(d=>d.id===id);return record?record.title+' · '+SOURCE_NAMES[record.source]:(catalogLoaded?'该记录已不在当前目录':'剧名加载中…');}
function proposalRow(p){const split=p.kind==='split',pair=p.kind!=='alias';return `<article class="proposal"><div><span class="proposal-kind">${split?'拆分':pair?'合并':'别名'}</span> <strong>${esc(proposalTitleFor(p.left_id))}</strong><span class="proposal-pair">${split?'不是同一部':pair?'与':'也叫'}</span><strong>${esc(pair?proposalTitleFor(p.right_id):p.alias_name)}</strong></div>${p.reason?`<p class="proposal-reason">依据：${esc(p.reason)}</p>`:''}<div class="proposal-bottom"><span class="proposal-status ${p.approved?'approved':''}">${p.approved?(split?'已通过拆分':pair?'已通过':'已添加别名'):`${p.votes} / ${threshold} 个支持`}</span>${p.approved?`<span class="count">${p.votes} 个支持</span>`:p.own?`<button type="button" data-withdraw="${p.id}">撤回提议</button>`:`<button data-vote="${p.id}" ${p.supported?'disabled':''}>${p.supported?'本浏览器已支持':split?'确认不是同一部':'我也确认是同一部'}</button>`}</div></article>`;}
function bindSuggestions(root=document){
 root.querySelectorAll('[data-suggest]').forEach(b=>b.onclick=()=>{openProposal(b.dataset.suggest);if(b.dataset.suggestKind){$('#proposal-kind').value=b.dataset.suggestKind;updateProposalMode();}});
}
function renderBioProposals(){
 const box=document.querySelector('#drama-page .bio-proposals');
 if(!box)return;
 const g=groupedCatalog().find(g=>g.members.some(m=>m.id===box.dataset.record));
 if(!g)return;
 const buttons=[['alias','别名'],['merge','合并'],['split','拆分']];
 const related=relatedProposals(g),expanded=box.querySelector('details')?.open;
 box.innerHTML='<div class="bio-suggest">'+buttons.map(([kind,label])=>`<button type="button" data-suggest="${esc(g.id)}" data-suggest-kind="${kind}">${label}</button>`).join('<span aria-hidden="true">｜</span>')+'</div>'+
 (related.length?`<details ${expanded?'open':''}><summary>待确认的提议（${related.length}）</summary>${related.map(proposalRow).join('')}</details>`:'');
 bindSuggestions(box);
}
function relatedProposals(d){const ids=new Set(d.members.map(m=>m.id));return proposals.filter(p=>!p.approved&&(ids.has(p.left_id)||(p.kind!=='alias'&&ids.has(p.right_id))));}
function proposalsFor(d){const related=relatedProposals(d);return related.length?`<section class="drama-proposals" aria-label="本剧别名、合并与拆分提议"><h3>本剧的别名 / 合并 / 拆分提议</h3>${related.map(proposalRow).join('')}</section>`:'';}
function bindProposalVotes(){
 document.querySelectorAll('[data-withdraw]').forEach(b=>b.onclick=async event=>{
  event.stopPropagation();
  const title=b.closest('.proposal').firstElementChild.textContent;
  if(!confirm('确定撤回这条提议吗？\n'+title))return;
  b.disabled=true;
  try{await postAlias('/api/aliases/withdraw',{id:b.dataset.withdraw});$('#community-status').textContent='提议已撤回。';}
  catch(error){b.disabled=false;alert(error.message);}
 });
 document.querySelectorAll('[data-vote]').forEach(b=>b.onclick=async()=>{b.disabled=true;try{await postAlias('/api/aliases/vote',{id:b.dataset.vote});$('#community-status').textContent='支持已记录。达到 2 个浏览器支持后自动生效。';}catch(error){$('#community-status').textContent=error.message;if(b.closest('.bio-proposals'))alert(error.message);b.disabled=false;}});}
function renderProposals(){
 renderBioProposals();
 const pending=proposals.filter(p=>!p.approved),approved=proposals.filter(p=>p.approved);$('#proposal-list').innerHTML=aliasLoaded?`<details class="community-proposals"><summary>待确认的提议（${pending.length}）</summary>${pending.length?pending.map(proposalRow).join(''):'<p class="count">暂无待确认的提议</p>'}</details><details class="community-proposals"><summary>已通过的提议（${approved.length}）</summary>${approved.length?approved.map(proposalRow).join(''):'<p class="count">暂无已通过的提议</p>'}</details>`:'正在加载社区提议…';
 bindProposalVotes();
}
async function loadAliases(){try{const r=await fetch('/api/aliases',{cache:'no-store'});if(!r.ok)throw Error();const result=await r.json();proposals=result.proposals;threshold=result.threshold;aliasLoaded=true;$('#community-status').textContent='';render();renderProposals();}catch{$('#community-status').textContent='社区提议暂时无法加载。已有样本仍可使用，请稍后点击刷新。';}}
async function postAlias(path,body){
 let r,result;
 try{
  r=await fetch(path,{method:'POST',headers:{'content-type':'application/json',accept:'application/json'},body:JSON.stringify(body)});
  result=await r.json();
 }catch{}
 if(r&&!r.ok&&r.status<500&&typeof result?.error==='string')throw Error(result.error);
 if(!r?.ok||!Array.isArray(result?.proposals)){
  // Verify the outcome without replaying a write after a gateway error.
  let current;
  try{
   const check=await fetch('/api/aliases',{cache:'no-store'});
   if(check.ok)current=await check.json();
  }catch{}
  const rows=current?.proposals;
  const confirmed=Array.isArray(rows)&&(path.endsWith('/withdraw')?!rows.some(p=>p.id===body.id):rows.some(p=>{
   if(!p.supported)return false;
   if(body.id)return p.id===body.id;
   if(p.kind!==body.kind)return false;
   if(body.kind==='alias')return p.left_id===body.left_id&&norm(p.alias_name||'')===norm(body.alias_name);
   return (p.left_id===body.left_id&&p.right_id===body.right_id)||(p.left_id===body.right_id&&p.right_id===body.left_id);
  }));
  if(!confirmed)throw Error('暂时无法确认操作结果'+(r?.status>=400?'（HTTP '+r.status+'）':'')+'。请稍后查看已有提议，确认未生效再重试。');
  result=current;
 }
 proposals=result.proposals;threshold=result.threshold;aliasLoaded=true;render();renderProposals();
}
function updateProposalMode(){const pair=$('#proposal-kind').value!=='alias',split=$('#proposal-kind').value==='split';$('#alias-name-wrap').hidden=pair;$('#merge-target-wrap').hidden=!pair;$('#alias-name').required=!pair;$('#merge-target').required=pair;$('#merge-target-label').textContent=split?'选择要分开的另一条来源记录':'选择另一部剧';$('#merge-target-hint').textContent=split?'选择当前卡片中被误认成同一部剧的记录。通过后两条记录分开展示，并保留各自评分与链接。':'请核实英文名、角色或剧情，确认是同一部再合并。';updateMergeTargets();}
function updateMergeTargets(){const id=$('#proposal-left').value,current=groupedCatalog().find(g=>g.members.some(m=>m.id===id)),query=norm($('#merge-query').value),split=$('#proposal-kind').value==='split';const options=(split?(current?.members||[]).filter(d=>d.id!==id):groupedCatalog().filter(d=>!d.manual&&d.id!==current?.id)).filter(d=>nameMatches([d.title,d.en,...d.aliases],query)).slice(0,40);$('#merge-target').innerHTML='<option value="">请选择另一条记录</option>'+options.map(d=>`<option value="${d.id}">${esc(d.title)} · ${split?esc(SOURCE_NAMES[d.source]):esc(d.en)}</option>`).join('');}
function openProposal(id){$('#proposal-form').reset();$('#proposal-left').value=id;$('#proposal-drama-name').textContent=titleFor(id);updateMergeTargets();$('#proposal-error').textContent='';updateProposalMode();$('#proposal-dialog').showModal();}
$('#merge-query').oninput=updateMergeTargets;
$('#proposal-kind').onchange=updateProposalMode;$('#proposal-close').onclick=()=>$('#proposal-dialog').close();
$('#proposal-form').onsubmit=async event=>{event.preventDefault();const button=$('#proposal-submit');button.disabled=true;$('#proposal-error').textContent='提交中…';try{await postAlias('/api/aliases',{kind:$('#proposal-kind').value,left_id:$('#proposal-left').value,right_id:$('#merge-target').value,alias_name:$('#alias-name').value,reason:$('#proposal-reason').value});$('#proposal-dialog').close();$('#community-status').textContent='提议已提交，包含你的 1 个支持。累计 2 个浏览器支持后自动生效。';}catch(error){$('#proposal-error').textContent=error.message;}finally{button.disabled=false;}};
$('#refresh-proposals').onclick=loadAliases;
async function refreshJSONRequest(url,options={},timeout=8000){
 const controller=typeof AbortController==='function'?new AbortController():null;let timer;
 const request=(async()=>{const response=await fetch(url,{...options,...(controller?{signal:controller.signal}:{})});return {response,result:await response.json()};})();
 if(typeof setTimeout!=='function')return request;
 try{return await Promise.race([request,new Promise((_,reject)=>{timer=setTimeout(()=>{controller?.abort();reject(Error('更新连接超时，已有数据保留，请稍后重试。'));},timeout);})]);}finally{clearTimeout(timer);}
}
async function readManualRefreshResult(response,startedAt){
 try{const result=await response.json();if(result&&typeof result==='object'&&(typeof result.status==='string'||typeof result.error==='string'))return result;}catch{}
 // A proxy error page or truncated JSON does not prove the background update failed.
 try{const {response:check,result:status}=await refreshJSONRequest('/api/refresh-status',{cache:'no-store'});if(check.ok){const {lastRun}=status;if(lastRun?.status==='running')return {status:'already_started'};if(lastRun&&Date.parse(lastRun.startedAt)>=startedAt-5000&&Date.parse(lastRun.finishedAt)>=startedAt&&['succeeded','partial','failed'].includes(lastRun.status)&&Array.isArray(lastRun.summary))return {status:lastRun.status,sources:lastRun.summary,recovered:true};}}catch{}
 throw Error('未能读取更新结果，可能是连接中断或服务器暂时繁忙。已有数据保留，请稍后重试。');
}
async function waitForManualRefresh(){
 const deadline=Date.now()+90000;
 for(let attempt=0;attempt<45&&Date.now()<deadline;attempt++){
  $('#refresh-status').textContent='正在确认后台更新进度（最多等待90秒）…';
  await catalogPause(2000);
  let run;try{const {response,result}=await refreshJSONRequest('/api/refresh-status',{cache:'no-store'},Math.max(1,Math.min(8000,deadline-Date.now())));if(!response.ok)continue;run=result.lastRun;}catch{continue;}
  if(run&&['succeeded','partial'].includes(run.status)&&Array.isArray(run.summary))return {status:run.status,sources:run.summary};
  if(!run||run.status==='failed')throw Error('上次更新已中断或超时，状态已释放，请重新点击手动更新数据。');
 }
 throw Error('暂时未能确认更新完成，已有数据保留，请稍后再试。');
}
$('#refresh-catalog').onclick=async()=>{const button=$('#refresh-catalog');button.disabled=true;$('#refresh-status').textContent='正在读取四个原站，通常需要几秒到几十秒，请稍候…';try{const startedAt=Date.now();let r,result;try{const reply=await refreshJSONRequest('/api/refresh',{method:'POST'},90000);r=reply.response;result=reply.result;}catch{r={ok:true};result=await waitForManualRefresh();}if(!r.ok&&!result.recovered&&result.status!=='already_started')throw Error(result.error||'更新失败，请稍后重试');if(result.status==='already_started')result=await waitForManualRefresh();{const failures=(result.sources||[]).filter(s=>!s.ok);$('#refresh-status').textContent=failures.length?'已更新可用来源；'+failures.map(s=>SOURCE_NAMES[s.source]).join('、')+'暂时失败，已保留上次数据。':'四个来源已更新成功。';const warnings=(result.sources||[]).filter(s=>s.warning);if(warnings.length)$('#refresh-status').textContent+=' '+warnings.map(s=>SOURCE_NAMES[s.source]+'：'+s.warning).join('；');}dramaIntroCache.clear();await loadCatalog(true);await loadAliases();}catch(error){$('#refresh-status').textContent=error?.name==='SyntaxError'?'更新结果格式异常，已有数据保留，请稍后重试。':error?.name==='TypeError'?'更新连接中断，已有数据保留，请稍后重试。':error.message;}finally{button.disabled=false;}};
document.addEventListener('click',e=>{const link=e.target.closest('[data-copy]');if(!link)return;const d=data.find(x=>x.id===link.dataset.copy),status=$('#copy-status');if(!navigator.clipboard?.writeText){status.textContent='当前浏览器无法自动复制，请手动复制剧名：'+d.sourceTitle;return;}navigator.clipboard.writeText(d.sourceTitle).then(()=>{status.textContent='已复制“'+d.sourceTitle+'”。请在原站搜索框中粘贴并搜索。';}).catch(()=>{status.textContent='复制未成功，请手动复制剧名：'+d.sourceTitle;});});
try{const size=localStorage.getItem('drama-page-size');$('#page-size').value=['12','24','48','96'].includes(size)?size:'24';}catch{$('#page-size').value='24';}
$('#page-size').onchange=()=>{page=1;try{localStorage.setItem('drama-page-size',$('#page-size').value);}catch{}render();};
try{$('#hide-watched').checked=localStorage.getItem('drama-hide-watched')==='true';}catch{}
$('#want-kind').onchange=()=>{page=1;render();};
try{$('#hide-folded').checked=localStorage.getItem('drama-hide-folded')==='true';}catch{}
$('#hide-folded').onchange=()=>{page=1;try{localStorage.setItem('drama-hide-folded',String($('#hide-folded').checked));}catch{}render();};
$('#hide-watched').onchange=()=>{page=1;try{localStorage.setItem('drama-hide-watched',String($('#hide-watched').checked));}catch{}render();};
try{const mode=localStorage.getItem('drama-display-mode');$('#display-mode').value=['compact','summary','full','waterfall'].includes(mode)?mode:'waterfall';}catch{}
try{$('#hide-unrated').checked=localStorage.getItem('drama-hide-unrated')==='true';}catch{}
$('#hide-unrated').onchange=()=>{page=1;try{localStorage.setItem('drama-hide-unrated',String($('#hide-unrated').checked))}catch{}render();};
$('#display-mode').onchange=()=>{expandedCards.clear();collapsedCards.clear();try{localStorage.setItem('drama-display-mode',$('#display-mode').value)}catch{}render();};
function bindDoubleBlank(surface,isBlank,close){let previous=null;surface.addEventListener('pointerup',event=>{if(!isBlank(event)){previous=null;return;}const now=Date.now();if(previous&&now-previous.time<400&&Math.hypot(event.clientX-previous.x,event.clientY-previous.y)<32){previous=null;event.preventDefault();close();}else previous={time:now,x:event.clientX,y:event.clientY};});surface.addEventListener('dblclick',event=>{if(isBlank(event)){event.preventDefault();previous=null;close();}});}
const pageScrollLocks=new Set();let pageScrollState=null;
function setPageScrollLock(owner,locked){if(locked)pageScrollLocks.add(owner);else pageScrollLocks.delete(owner);if(!document.body)return;const style=document.body.style;if(pageScrollLocks.size&&!pageScrollState){pageScrollState={y:window.scrollY,position:style.position,top:style.top,width:style.width,overflow:style.overflow};style.position='fixed';style.top=-pageScrollState.y+'px';style.width='100%';style.overflow='hidden';}else if(!pageScrollLocks.size&&pageScrollState){const saved=pageScrollState;pageScrollState=null;style.position=saved.position;style.top=saved.top;style.width=saved.width;style.overflow=saved.overflow;window.scrollTo(0,saved.y);}}
let tagPanelPortal=false;
function syncTagPanel(){const open=$('#tag-picker').open,panel=document.querySelector('.tag-picker-panel'),dialog=$('#tag-dialog'),modal=typeof dialog.showModal==='function'&&typeof dialog.append==='function';if(!tagPanelPortal&&panel){if(modal){dialog.append(panel);tagPanelPortal=true;}else if(document.body?.append){document.body.append(panel);tagPanelPortal=true;}}if(modal&&tagPanelPortal){panel.hidden=false;if(open&&!dialog.open)dialog.showModal();else if(!open&&dialog.open)dialog.close();}else if(panel)panel.hidden=!open;$('#tag-backdrop').hidden=!open||modal&&tagPanelPortal;setPageScrollLock('tags',open);}
$('#date-calendar').addEventListener('close',()=>setPageScrollLock('calendar',false));
function closeTagPicker(){$('#tag-picker').open=false;syncTagPanel();}
$('#tag-picker').ontoggle=event=>{if(event.target===$('#tag-picker'))syncTagPanel();};bindDoubleBlank($('#tag-backdrop'),()=>true,closeTagPicker);$('#tag-backdrop').addEventListener('touchmove',event=>event.preventDefault(),{passive:false});document.addEventListener('keydown',event=>{if(event.key==='Escape'&&$('#tag-picker').open)closeTagPicker();});
$('#tag-filter').oninput=()=>{page=1;render();};$('#tag-filter').onchange=()=>{page=1;render();};$('#close-tag-picker').onclick=closeTagPicker;$('#add-search-tag').onclick=()=>addSearchTag($('#tag-filter').value);$('#tag-filter').onkeydown=e=>{if(e.key==='Escape')closeTagPicker();if(e.key==='Enter'){e.preventDefault();addSearchTag($('#tag-filter').value);}};$('#min-rating').oninput=()=>{page=1;render();};$('#platform-open').onclick=openPlatforms;
$('#platform-search').oninput=drawPlatforms;
$('#platform-grid').onclick=e=>{
 const b=e.target.closest('[data-platform]');if(!b)return;
 const n=b.dataset.platform;
 if(draftPlatforms.has(n))draftPlatforms.delete(n);else draftPlatforms.add(n);
 b.setAttribute('aria-pressed',String(draftPlatforms.has(n)));
 $('#platform-apply').textContent=draftPlatforms.size?'确定（'+draftPlatforms.size+'）':'确定';
};
$('#platform-reset').onclick=()=>{draftPlatforms.clear();$('#platform-search').value='';drawPlatforms()};
$('#platform-close').onclick=()=>$('#platform-dialog').close();
$('#platform-dialog').addEventListener('close',()=>setPageScrollLock('platform',false));
$('#platform-apply').onclick=()=>{
 $('#platform-filter').value=[...draftPlatforms].join('、');
 syncPlatformLabel();$('#platform-dialog').close();page=1;render();
};
$('#clear-filters').onclick=()=>{$('#completion-filter').value='';$('#hide-unrated').checked=false;try{localStorage.removeItem('drama-hide-unrated')}catch{}$('#platform-filter').value='';syncPlatformLabel();$('#hide-folded').checked=false;$('#want-kind').value='';try{localStorage.removeItem('drama-hide-folded');}catch{}$('#hide-watched').checked=false;try{localStorage.removeItem('drama-hide-watched');}catch{}$('#source-filter').value='';$('#date-filter').value='';$('#date-end').value='same';selectedTags.length=0;$('#tag-filter').value='';$('#min-rating').value='';populateDates();populateTags();page=1;render();};
$('#open-end-date').onclick=openEndDate;$('#calendar-end-same').onclick=()=>chooseEndDate('same');$('#calendar-end-now').onclick=()=>chooseEndDate('');bindDoubleBlank($('#date-calendar'),event=>{const box=$('#date-calendar').getBoundingClientRect();return event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom;},closeDateCalendar);
$('#open-date-calendar').onclick=openDateCalendar;$('#close-date-calendar').onclick=closeDateCalendar;$('#calendar-prev').onclick=()=>moveCalendarMonth(-1);$('#calendar-next').onclick=()=>moveCalendarMonth(1);$('#calendar-year').onchange=()=>{calendarYear=Number($('#calendar-year').value);drawDateCalendar();};$('#calendar-month').onchange=()=>{calendarMonth=Number($('#calendar-month').value);drawDateCalendar();};$('#calendar-today').onclick=()=>chooseCalendarDay(calendarToday());$('#calendar-clear').onclick=()=>{$('#reset-date').onclick();closeDateCalendar();};
function submitPageJump(event,input){event.preventDefault();const requested=Number(input.value),maximum=Number(input.max)||1;if(!Number.isInteger(requested)||requested<1||requested>maximum)return;page=requested;render();$('#catalog-summary').scrollIntoView({block:'start'});}
function goPage(n){page=n;render();$('#catalog-summary').scrollIntoView({block:'start'});}
for(const suffix of ['','-top']){
 const nav=$('#first-page'+suffix).closest?.('nav'),input=$('#jump-page'+suffix);
 if(nav)nav.querySelector('.open-jump').onclick=()=>{nav.classList.add('editing');input.focus();input.select()};
 if(nav)nav.querySelector('.cancel-jump').onclick=()=>nav.classList.remove('editing');
 input.onkeydown=e=>{if(e.key==='Escape'&&nav)nav.classList.remove('editing')};
 $('#first-page'+suffix).onclick=()=>goPage(1);
 $('#previous-page'+suffix).onclick=()=>goPage(page-1);
 $('#next-page'+suffix).onclick=()=>goPage(page+1);
 $('#page-label'+suffix).onclick=e=>{if(e.target.dataset.page)goPage(Number(e.target.dataset.page));};
 $('#page-jump'+suffix).onsubmit=event=>submitPageJump(event,$('#jump-page'+suffix));
}
$('#q').oninput=()=>{page=1;render();};$('#source-filter').onchange=()=>{populateDates();populateTags();page=1;render();};$('#sort-filter').onchange=$('#date-filter').onchange=$('#date-end').onchange=()=>{page=1;render();};$('#reset-date').onclick=()=>{$('#date-filter').value='';$('#date-end').value='same';page=1;render();};function chooseLibrary(mode){extraLibrary=['likes','vault'].includes(mode)?mode:'';if(mode==='watched'){$('#hide-watched').checked=false;try{localStorage.setItem('drama-hide-watched','false');}catch{}}onlyFav=mode==='favorites';watchFilter=['watched','want'].includes(mode)?mode:'';page=1;filters();}
$('#likes').onclick=()=>chooseLibrary('likes');$('#vault').onclick=()=>chooseLibrary('vault');$('#all').onclick=()=>chooseLibrary('all');$('#fav').onclick=()=>chooseLibrary('favorites');$('#watched').onclick=()=>tapLibrary('watched');$('#want').onclick=()=>tapLibrary('want');function filters(){$('#likes-icon').textContent=extraLibrary==='likes'?'♥':'♡';$('#fav-icon').textContent=onlyFav?'★':'☆';$('#likes').setAttribute('aria-pressed',extraLibrary==='likes');$('#vault').setAttribute('aria-pressed',extraLibrary==='vault');$('#all').setAttribute('aria-pressed',!onlyFav&&!watchFilter&&!extraLibrary);$('#fav').setAttribute('aria-pressed',onlyFav);$('#watched').setAttribute('aria-pressed',watchFilter==='watched');$('#want').setAttribute('aria-pressed',watchFilter==='want');render();}
try{$('#catalog-filters').open=localStorage.getItem('drama-filters-open-v2')==='true';}catch{}
$('#catalog-filters').ontoggle=event=>{if(event.target!==$('#catalog-filters'))return;if(!$('#catalog-filters').open)closeTagPicker();try{localStorage.setItem('drama-filters-open-v2',String($('#catalog-filters').open));}catch{}};
setupFlowerHost();restoreBrowseState();syncPlatformLabel();populateTags();filters();renderProposals();loadAliases();loadCatalog();document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){loadAliases();loadAccount();if(!catalogLoaded)loadCatalog();}});

let account=null,accountEpoch=0,guestFavoritePromptShown=false,emailEnabled=false,emailProvider='resend',authEmailChallenge=null,bindEmailChallenge=null;
let localSaved=saved.slice();try{guestFavoritePromptShown=localStorage.getItem('drama-no-login-prompt')==='true';}catch{}
function showAccountDialog(){const dialog=$('#account-dialog');$('#account-mode').value='login';$('#account-error').textContent='';updateAccountMode();if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');}
function closeAccountDialog(id){const dialog=$(id);if(typeof dialog.close==='function')dialog.close();else dialog.removeAttribute('open');}
function closeAccountMenu(){$('#account-options').hidden=true;$('#account-label').setAttribute('aria-expanded','false');}
$('#account-label').onclick=()=>{if(!account)return;const opened=$('#account-options').hidden;$('#account-options').hidden=!opened;$('#account-label').setAttribute('aria-expanded',String(opened));};
document.addEventListener('click',event=>{if(!event.target.closest('#account-menu'))closeAccountMenu();});document.addEventListener('keydown',event=>{if(event.key==='Escape'){closeAccountMenu();}});
function paintAccount(){paintFavoriteUndo();closeAccountMenu();$('#rename-account').hidden=!account;$('#delete-account').hidden=!account;$('#account-label').disabled=!account;$('#account-label').textContent=account?'已登录：'+account.username:'收藏可登录同步';$('#open-account').hidden=!!account;$('#logout-account').hidden=!account;$('#manage-email').hidden=!account;$('#manage-email').disabled=!emailEnabled;$('#manage-email').textContent='邮箱设置';}
async function accountRequest(path,body){const response=await fetch(path,{method:body?'POST':'GET',cache:'no-store',...(body?{headers:{'content-type':'application/json'},body:JSON.stringify(body)}:{})});const result=await response.json();if(!response.ok)throw Error(result.error||'账户操作失败');if(result.delta&&result.user?.id===account?.id)applyListDelta(result);if(result.user?.id&&result.listTimes){if(cloudListTimes.userId!==result.user.id)cloudListTimes={userId:result.user.id,watch:{},likes:{},favorites:{}};Object.assign(cloudListTimes,result.listTimes);}return result;}
async function adoptAccount(result,mergeGuest=true,epoch=accountEpoch){
 if(epoch!==accountEpoch)return;if(typeof result.emailEnabled==='boolean')emailEnabled=result.emailEnabled;if(Object.hasOwn(result,'emailProvider'))emailProvider=result.emailProvider;account=result.user;syncReads();personal=account?emptyPersonal():copyPersonal(localPersonal);noteDrafts.clear();
 if(!account){saved=localSaved.slice();disliked=localDisliked.slice();watchState={...localWatchState};personal=copyPersonal(localPersonal);noteDrafts.clear();paintAccount();updateAccountMode();render();return;}
 let cloudDislikes=result.dislikes||[];disliked=[...new Set([...cloudDislikes,...(mergeGuest?localDisliked:[])])];
 let cloud=result.favorites||[],cloudWatch=result.watchlist||{};saved=[...new Set([...cloud,...(mergeGuest?localSaved:[])])];watchState={...(mergeGuest?localWatchState:{}),...cloudWatch};paintAccount();updateAccountMode();render();
 if(mergeGuest&&(localSaved.length||localDisliked.length||Object.keys(localWatchState).length)){try{const incoming=localSaved.slice();for(let i=0;i<incoming.length;i+=100){const update=await accountRequest('/api/account/favorites',{add:incoming.slice(i,i+100),remove:[],merge:true,addedAt:localListTimes.favorites});if(epoch!==accountEpoch)return;cloud=update.favorites;}localSaved=[];try{localStorage.setItem('drama-favs','[]');}catch{}
 for(const status of ['watched','want']){const ids=Object.keys(localWatchState).filter(id=>localWatchState[id]===status);for(let i=0;i<ids.length;i+=100){const update=await accountRequest('/api/account/watchlist',{ids:ids.slice(i,i+100),status,merge:true,addedAt:localListTimes.watch});if(epoch!==accountEpoch)return;cloudWatch=update.watchlist;}}
 for(let i=0;i<localDisliked.length;i+=100){const update=await accountRequest('/api/account/dislikes',{add:localDisliked.slice(i,i+100),remove:[]});if(epoch!==accountEpoch)return;cloudDislikes=update.dislikes;}localDisliked=[];disliked=cloudDislikes;try{localStorage.setItem('drama-dislikes','[]');}catch{}
 localWatchState={};try{localStorage.setItem('drama-watchlist','{}');}catch{}saved=cloud;watchState=cloudWatch;render();}catch{$('#account-sync-status').textContent='已登录，部分本地清单暂未同步成功，稍后刷新会重试；本地记录仍保留';return;}}
 if(await adoptPersonal(mergeGuest,epoch))$('#account-sync-status').textContent='';
}

async function loadAccount(){const epoch=accountEpoch;try{const result=await accountRequest('/api/account');if(epoch!==accountEpoch)return;await adoptAccount(result,localSaved.length>0||localDisliked.length>0||Object.keys(localWatchState).length>0||hasPersonal(localPersonal));}catch{$('#account-sync-status').textContent=account?'暂时无法同步收藏，请稍后重试':'暂时无法连接账号，可继续本地收藏';}}
function updateAccountMode(){const mode=$('#account-mode').value||'login',register=mode==='register',reset=mode==='email-reset',withEmail=register&&$('#register-with-email').checked&&emailEnabled,firebase=emailProvider==='firebase';$('#account-heading').textContent=register?'注册账号':reset||mode==='recover'?'找回密码':'登录账号';$('#account-login-links').hidden=mode!=='login';$('#account-back-login').hidden=mode==='login';$('#account-recovery-methods').hidden=true;$('#account-forgot-link').setAttribute('aria-expanded','false');$('#recover-by-email').disabled=!emailEnabled;$('#account-password').autocomplete=mode==='login'?'current-password':'new-password';$('#account-password-label').textContent=mode==='recover'||reset?'新密码':'密码';$('#account-password-wrap').hidden=firebase&&reset;$('#account-password').required=!(firebase&&reset);$('#account-password').disabled=firebase&&reset;$('#recovery-input-wrap').hidden=mode!=='recover';$('#account-recovery-input').required=mode==='recover';$('#account-username-wrap').hidden=reset;$('#account-username').required=!reset;$('#account-username').disabled=reset;$('#register-email-option').hidden=!register;$('#register-with-email').disabled=!emailEnabled;$('#email-unavailable-note').hidden=emailEnabled;$('#email-reset-option').disabled=!emailEnabled;$('#account-email-wrap').hidden=!(withEmail||reset);$('#account-email').required=withEmail||reset;$('#account-email-code').required=(withEmail||reset)&&!firebase;$('#account-email-code').disabled=firebase;$('#email-code-label').hidden=firebase;$('#send-account-email').textContent=firebase?(reset?'发送找回邮件':'发送验证邮件'):'发送验证码';$('#no-email-warning').hidden=!register||withEmail;$('#no-email-ack').required=register&&!withEmail;$('#account-submit').textContent=firebase&&reset?'发送找回密码邮件':register?(firebase&&withEmail&&authEmailChallenge?.firebasePending?'已验证，注册并登录':'注册并登录'):mode==='recover'||reset?'重设密码并登录':'登录';}

function maybeGuestLibraryPrompt(){if(guestFavoritePromptShown)return;guestFavoritePromptShown=true;const dialog=$('#favorite-login-dialog');if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');}
function saveWatchStatus(group,requested,button,onlyUnmarked=false){if(!group)return Promise.resolve();const epoch=accountEpoch;if(button)button.disabled=true;const execute=async()=>{if(epoch!==accountEpoch||onlyUnmarked&&groupWatchStatus(group))return;const ids=group.members.map(m=>m.id),status=groupWatchStatus(group)===requested?null:requested;try{if(account){let result;for(let i=0;i<ids.length;i+=100){result=await accountRequest('/api/account/watchlist',{delta:!onlyUnmarked,ids:ids.slice(i,i+100),status,...(onlyUnmarked?{merge:true,addedAt:Object.fromEntries(ids.slice(i,i+100).map(id=>[id,Date.now()]))}:{})});if(epoch!==accountEpoch||result.user?.id!==account?.id)return;}watchState=result.watchlist;if(!onlyUnmarked&&status!=='want')personal.following=(personal.following||[]).filter(id=>!ids.includes(id));$('#account-sync-status').textContent=onlyUnmarked&&groupWatchStatus(group)==='watched'?'已保留已看标记':status==='watched'?'已标记已看并同步':status==='want'?'已加入想看并同步':'已取消观看标记';}else{if(status!=='want'){personal.following=(personal.following||[]).filter(id=>!ids.includes(id));persistPersonal();}for(const id of ids){if(status)watchState[id]=status;else delete watchState[id];}if(status)rememberListTime('watch',ids);localWatchState={...watchState};try{localStorage.setItem('drama-watchlist',JSON.stringify(localWatchState));}catch{}if(status&&!button?.classList.contains('markwatch'))maybeGuestLibraryPrompt();}if(status==='watched')rememberCurrentUpdates(ids);render();}catch(error){$('#account-sync-status').textContent=error.message;if(button)button.disabled=false;}};const task=watchSaveQueue.then(execute,execute);watchSaveQueue=task.catch(()=>{});return task;}
async function toggleDislike(group,button){const epoch=accountEpoch;const ids=group.members.map(m=>m.id),remove=ids.some(id=>disliked.includes(id));if(button)button.disabled=true;try{if(account){const result=await accountRequest('/api/account/dislikes',{add:remove?[]:ids,remove:remove?ids:[]});if(epoch!==accountEpoch||result.user?.id!==account?.id)return;disliked=result.dislikes;$('#account-sync-status').textContent=remove?'已取消狠踩':'已狠踩并同步到账号';}else{disliked=remove?disliked.filter(id=>!ids.includes(id)):[...new Set([...disliked,...ids])];localDisliked=disliked.slice();try{localStorage.setItem('drama-dislikes',JSON.stringify(localDisliked));}catch{}if(!remove)maybeGuestLibraryPrompt();}if(!remove){personal.likes=personal.likes.filter(id=>!ids.includes(id));if(!account)persistPersonal();}render();}catch(error){$('#account-sync-status').textContent=error.message;if(button)button.disabled=false;}}
let favoriteUndoStack=[],favoriteQueue=Promise.resolve();
function paintFavoriteUndo(){favoriteUndoStack=favoriteUndoStack.filter(item=>item.epoch===accountEpoch&&item.userId===(account?.id||null)&&item.ids.some(id=>!saved.includes(id)));const item=favoriteUndoStack.at(-1);$('#favorite-undo').hidden=!item;if(item)$('#favorite-undo-text').textContent='已取消收藏《'+item.title+'》';}
function queueFavorite(task){const result=favoriteQueue.then(task,task);favoriteQueue=result.catch(()=>{});return result;}
function saveFavorite(group,button){if(!group)return Promise.resolve();const epoch=accountEpoch;if(button)button.disabled=true;return queueFavorite(async()=>{if(epoch!==accountEpoch)return;const ids=group.members.map(m=>m.id),removedIds=ids.filter(id=>saved.includes(id)),remove=removedIds.length>0;try{if(account){const result=await accountRequest('/api/account/favorites',{delta:true,add:remove?[]:ids,remove:remove?ids:[]});if(epoch!==accountEpoch||result.user?.id!==account?.id)return;saved=result.favorites;}else{if(!remove)rememberListTime('favorites',ids);saved=remove?saved.filter(id=>!ids.includes(id)):[...new Set([...saved,...ids])];localSaved=saved.slice();try{localStorage.setItem('drama-favs',JSON.stringify(localSaved));}catch{}if(!remove)maybeGuestLibraryPrompt();}if(remove){favoriteUndoStack.push({title:group.title,ids:removedIds,epoch,userId:account?.id||null});if(favoriteUndoStack.length>20)favoriteUndoStack.shift();}$('#account-sync-status').textContent='';render();paintFavoriteUndo();}catch(error){$('#account-sync-status').textContent=error.message;if(button)button.disabled=false;}});}
async function undoFavorite(){const button=$('#undo-favorite');if(button.disabled)return;button.disabled=true;try{await queueFavorite(async()=>{paintFavoriteUndo();const item=favoriteUndoStack.at(-1);if(!item)return;const ids=item.ids.filter(id=>!saved.includes(id)),epoch=accountEpoch;try{if(account){const result=await accountRequest('/api/account/favorites',{add:ids,remove:[]});if(epoch!==accountEpoch||result.user?.id!==account?.id)return;saved=result.favorites;}else{rememberListTime('favorites',ids);saved=[...new Set([...saved,...ids])];localSaved=saved.slice();try{localStorage.setItem('drama-favs',JSON.stringify(localSaved));}catch{}}favoriteUndoStack=favoriteUndoStack.filter(entry=>entry!==item);render();paintFavoriteUndo();}catch(error){$('#account-sync-status').textContent=error.message;}});}finally{button.disabled=false;}}
$('#undo-favorite').onclick=undoFavorite;$('#dismiss-favorite-undo').onclick=()=>{favoriteUndoStack=[];paintFavoriteUndo();};

function selectAccountMode(mode){$('#account-mode').value=mode;authEmailChallenge=null;$('#account-email-code').value='';$('#account-password').value='';$('#account-error').textContent='';updateAccountMode();}
$('#account-register-link').onclick=()=>selectAccountMode('register');$('#account-back-login').onclick=()=>selectAccountMode('login');$('#account-forgot-link').onclick=()=>{const open=$('#account-recovery-methods').hidden;$('#account-recovery-methods').hidden=!open;$('#account-forgot-link').setAttribute('aria-expanded',String(open));};$('#recover-by-email').onclick=()=>{if(emailEnabled)selectAccountMode('email-reset');};$('#recover-by-code').onclick=()=>selectAccountMode('recover');
$('#open-account').onclick=showAccountDialog;$('#account-close').onclick=()=>closeAccountDialog('#account-dialog');$('#account-mode').onchange=()=>{authEmailChallenge=null;$('#account-email-code').value='';updateAccountMode();};
function dismissFavoritePrompt(){if($('#favorite-no-remind').checked){try{localStorage.setItem('drama-no-login-prompt','true')}catch{}}closeAccountDialog('#favorite-login-dialog');}
$('#favorite-no-remind').onchange=()=>{try{localStorage.setItem('drama-no-login-prompt',String($('#favorite-no-remind').checked))}catch{}};
$('#favorite-continue').onclick=dismissFavoritePrompt;$('#favorite-login').onclick=()=>{dismissFavoritePrompt();showAccountDialog();};
$('#account-form').onsubmit=async event=>{event.preventDefault();const button=$('#account-submit');button.disabled=true;$('#account-error').textContent='正在处理…';try{const mode=$('#account-mode').value||'login',epoch=++accountEpoch,withEmail=mode==='register'&&$('#register-with-email').checked&&emailEnabled;let result;if(emailProvider==='firebase'&&mode==='email-reset'){result=await accountRequest('/api/account/firebase/reset-email',{email:$('#account-email').value});$('#account-error').textContent=result.message;return;}if(emailProvider==='firebase'&&withEmail){if(!authEmailChallenge?.firebasePending){result=await accountRequest('/api/account/firebase/register',{username:$('#account-username').value,password:$('#account-password').value,email:$('#account-email').value});authEmailChallenge={firebasePending:true};$('#account-error').textContent=result.message;updateAccountMode();return;}result=await accountRequest('/api/account/login',{username:$('#account-email').value,password:$('#account-password').value});}else{const emailDetails=mode==='email-reset'||withEmail?{email:$('#account-email').value,code:$('#account-email-code').value,challengeId:authEmailChallenge?.id}:{};result=await accountRequest(mode==='email-reset'?'/api/account/email/reset':'/api/account/'+mode,{...emailDetails,username:$('#account-username').value,password:$('#account-password').value,...(mode==='recover'?{recoveryCode:$('#account-recovery-input').value}:{})});}if(epoch!==accountEpoch)return;await adoptAccount(result,true);$('#account-password').value='';$('#account-recovery-input').value='';$('#account-email-code').value='';authEmailChallenge=null;closeAccountDialog('#account-dialog');if(result.recoveryCode){$('#recovery-hint').textContent=result.user?.email?'已绑定邮箱，可通过邮件找回密码。恢复码也可作为备份，只显示这一次。':'忘记密码时，使用用户名和此恢复码重设密码。恢复码只显示这一次，请妥善保存。';$('#recovery-code').value=result.recoveryCode;const dialog=$('#recovery-dialog');if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');}}catch(error){$('#account-error').textContent=error.message;}finally{button.disabled=false;}};

$('#logout-account').onclick=()=>{closeAccountMenu();if(!account)return;$('#logout-error').textContent='';const dialog=$('#logout-dialog');if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');};
$('#cancel-logout').onclick=()=>closeAccountDialog('#logout-dialog');
$('#confirm-logout').onclick=async()=>{const button=$('#confirm-logout');if(button.disabled||!account)return;button.disabled=true;$('#logout-error').textContent='';try{++accountEpoch;await accountRequest('/api/account/logout',{});account=null;saved=localSaved.slice();disliked=localDisliked.slice();watchState={...localWatchState};personal=copyPersonal(localPersonal);noteDrafts.clear();paintAccount();render();closeAccountDialog('#logout-dialog');$('#account-sync-status').textContent='已退出，账号收藏仍保存在云端';}catch(error){$('#logout-error').textContent=error.message;}finally{button.disabled=false;}};

$('#recovery-dialog').addEventListener('close',()=>{$('#recovery-code').value='';});$('#recovery-close').onclick=()=>closeAccountDialog('#recovery-dialog');$('#copy-recovery').onclick=async()=>{try{await navigator.clipboard.writeText($('#recovery-code').value);$('#recovery-status').textContent='已复制，请妥善保存';}catch{$('#recovery-status').textContent='请长按恢复码复制并保存';}};
$('#register-with-email').onchange=updateAccountMode;
$('#account-email').oninput=()=>{authEmailChallenge=null;$('#account-email-code').value='';};
$('#send-account-email').onclick=async()=>{const button=$('#send-account-email');button.disabled=true;try{const email=$('#account-email').value,purpose=$('#account-mode').value==='email-reset'?'reset':'register';const result=emailProvider==='firebase'?await accountRequest('/api/account/firebase/'+(purpose==='reset'?'reset-email':'register'),{email,username:$('#account-username').value,password:$('#account-password').value}):await accountRequest('/api/account/email/send',{email,purpose});authEmailChallenge=emailProvider==='firebase'?{firebasePending:purpose==='register'}:{id:result.challengeId,email};$('#email-send-status').textContent=result.message;updateAccountMode();}catch(error){$('#email-send-status').textContent=error.message;}finally{button.disabled=false;}};

$('#manage-email').onclick=()=>{closeAccountMenu();$('#bind-email-address').value=account?.email||'';$('#bound-email-label').textContent=account?.email?'当前已绑定：'+account.email:'验证后可使用邮箱登录和找回密码';$('#bind-email-status').textContent='';$('#bind-email-code-label').hidden=emailProvider==='firebase';$('#bind-email-code').required=emailProvider!=='firebase';$('#bind-email-code').disabled=emailProvider==='firebase';$('#send-bind-email').textContent=emailProvider==='firebase'?'发送验证邮件':'发送验证码';$('#confirm-bind-email').textContent=emailProvider==='firebase'?'已验证，完成绑定':'验证并绑定';bindEmailChallenge=null;const dialog=$('#bind-email-dialog');if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');};
$('#bind-email-close').onclick=()=>closeAccountDialog('#bind-email-dialog');$('#bind-email-dialog').addEventListener('close',()=>{$('#bind-email-password').value='';$('#bind-email-code').value='';});
$('#send-bind-email').onclick=async()=>{const button=$('#send-bind-email');button.disabled=true;try{const result=await accountRequest(emailProvider==='firebase'?'/api/account/firebase/bind':'/api/account/email/send',{purpose:'bind',email:$('#bind-email-address').value,password:$('#bind-email-password').value});if(result.user){await adoptAccount(result,false);closeAccountDialog('#bind-email-dialog');$('#account-sync-status').textContent='邮箱已绑定';return;}bindEmailChallenge=result.challengeId;$('#bind-email-status').textContent=result.message;}catch(error){$('#bind-email-status').textContent=error.message;}finally{button.disabled=false;}};

$('#bind-email-address').oninput=()=>{bindEmailChallenge=null;$('#bind-email-code').value='';};
$('#bind-email-form').onsubmit=async event=>{event.preventDefault();const button=$('#confirm-bind-email');button.disabled=true;try{const result=await accountRequest(emailProvider==='firebase'?'/api/account/firebase/bind':'/api/account/email/bind',{password:$('#bind-email-password').value,email:$('#bind-email-address').value,code:$('#bind-email-code').value,challengeId:bindEmailChallenge});if(result.verificationPending){$('#bind-email-status').textContent=result.message;return;}await adoptAccount(result,false);$('#account-sync-status').textContent='邮箱已绑定，可以用邮箱登录和找回密码';closeAccountDialog('#bind-email-dialog');}catch(error){$('#bind-email-status').textContent=error.message;}finally{button.disabled=false;}};
loadAccount();

let firebaseActionState=null;
$('#firebase-action-form').onsubmit=async event=>{event.preventDefault();if(!firebaseActionState)return;const button=$('#firebase-action-submit');button.disabled=true;try{const result=await accountRequest('/api/account/firebase/action',{...firebaseActionState,...(firebaseActionState.mode==='resetPassword'?{password:$('#firebase-new-password').value}:{})});if(firebaseActionState.mode==='resetPassword'){++accountEpoch;account=null;saved=localSaved.slice();disliked=localDisliked.slice();watchState={...localWatchState};personal=copyPersonal(localPersonal);noteDrafts.clear();paintAccount();render();}$('#firebase-action-message').textContent=result.message;$('#firebase-action-form').hidden=true;$('#firebase-new-password').value='';firebaseActionState=null;$('#firebase-action-close').textContent='返回登录';if(typeof history!=='undefined')history.replaceState(null,'','/');}catch(error){$('#firebase-action-message').textContent=error.message;}finally{button.disabled=false;}};
$('#firebase-action-close').onclick=()=>{firebaseActionState=null;$('#firebase-new-password').value='';closeAccountDialog('#firebase-action-dialog');if(typeof history!=='undefined')history.replaceState(null,'','/');$('#account-mode').value='login';showAccountDialog();};
if(typeof location!=='undefined'){const action=new URLSearchParams(location.search),mode=action.get('mode'),oobCode=action.get('oobCode');if(['verifyEmail','resetPassword'].includes(mode)&&oobCode){firebaseActionState={mode,oobCode};$('#firebase-action-title').textContent=mode==='verifyEmail'?'验证邮箱':'重设密码';$('#firebase-action-message').textContent=mode==='verifyEmail'?'请点击下方按钮完成邮箱验证，之后返回原页面登录或完成绑定。':'请输入至少 8 位的新密码。';$('#firebase-reset-wrap').hidden=mode!=='resetPassword';$('#firebase-new-password').required=mode==='resetPassword';$('#firebase-action-submit').textContent=mode==='verifyEmail'?'验证邮箱':'保存新密码';const dialog=$('#firebase-action-dialog');if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');}}

let editingManualId=null;
function openManualDrama(id=null){const current=(personal.custom||[]).find(r=>r.id===id);editingManualId=current?.id||null;$('#manual-heading').textContent=current?'修改剧名':'手动添加剧集';$('#manual-title').value=current?.title||'';$('#manual-note').value=current?personal.notes[current.id]||'':'';$('#manual-error').textContent='';const dialog=$('#manual-dialog');if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');}
$('#add-manual-drama').onclick=()=>openManualDrama();$('#cancel-manual').onclick=()=>closeAccountDialog('#manual-dialog');$('#manual-note').oninput=()=>{$('#manual-note').value=Array.from($('#manual-note').value).slice(0,100).join('');};
$('#manual-form').onsubmit=async event=>{event.preventDefault();const title=$('#manual-title').value.trim(),text=$('#manual-note').value;if(!title||Array.from(title).length>100||Array.from(text).length>100){$('#manual-error').textContent='请填写剧名，剧名和备注各不超过 100 字';return;}const button=$('#save-manual');button.disabled=true;try{const id=editingManualId||'custom-'+crypto.randomUUID();const ok=await updatePersonal({operation:'manual',ids:[id],title,text},button);if(ok){closeAccountDialog('#manual-dialog');$('#account-sync-status').textContent='';}else $('#manual-error').textContent=$('#account-sync-status').textContent;}finally{button.disabled=false;}};

function openManageDialog(id){closeAccountMenu();const dialog=$(id);if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');}
$('#rename-account').onclick=()=>{if(!account)return;$('#new-username').value=account.username;$('#rename-password').value='';$('#rename-error').textContent='';openManageDialog('#rename-dialog');};$('#cancel-rename').onclick=()=>closeAccountDialog('#rename-dialog');$('#rename-dialog').addEventListener('close',()=>{$('#rename-password').value='';});
$('#rename-form').onsubmit=async event=>{event.preventDefault();const button=$('#save-username');if(button.disabled||!account)return;button.disabled=true;const epoch=++accountEpoch;try{const result=await accountRequest('/api/account/rename',{username:$('#new-username').value,password:$('#rename-password').value});if(epoch!==accountEpoch||result.user?.id!==account?.id)return;account=result.user;paintAccount();render();$('#rename-password').value='';closeAccountDialog('#rename-dialog');}catch(error){$('#rename-error').textContent=error.message;}finally{button.disabled=false;}};
$('#delete-account').onclick=()=>{if(!account)return;$('#delete-account-password').value='';$('#delete-account-confirmation').value='';$('#delete-account-error').textContent='';openManageDialog('#delete-account-dialog');};$('#cancel-delete-account').onclick=()=>closeAccountDialog('#delete-account-dialog');$('#delete-account-dialog').addEventListener('close',()=>{$('#delete-account-password').value='';$('#delete-account-confirmation').value='';});
$('#delete-account-form').onsubmit=async event=>{event.preventDefault();if($('#delete-account-confirmation').value!=='注销账号'){$('#delete-account-error').textContent='请输入“注销账号”确认';return;}const button=$('#confirm-delete-account');if(button.disabled||!account)return;button.disabled=true;const epoch=++accountEpoch;try{await accountRequest('/api/account/delete',{password:$('#delete-account-password').value,confirmation:$('#delete-account-confirmation').value});if(epoch!==accountEpoch)return;account=null;saved=localSaved.slice();disliked=localDisliked.slice();watchState={...localWatchState};personal=copyPersonal(localPersonal);noteDrafts.clear();paintAccount();render();$('#delete-account-password').value='';$('#delete-account-confirmation').value='';closeAccountDialog('#delete-account-dialog');$('#account-sync-status').textContent='账号已注销';}catch(error){$('#delete-account-error').textContent=error.message;}finally{button.disabled=false;}};

// The tab row and entire results panel share horizontal category gestures.
(function enableLibrarySwipe(){const regions=[document.querySelector('.library-tabs'),$('#library-base')].filter(region=>region?.addEventListener);const modes=['all','want','watched','likes','favorites','vault'];let gesture=null,suppressUntil=0;
for(const region of regions){
region.addEventListener('pointerdown',event=>{if(!event.isPrimary||event.button!==0||event.target.closest('input,textarea,select,[contenteditable="true"]'))return;gesture={id:event.pointerId,x:event.clientX,y:event.clientY};});
region.addEventListener('pointercancel',()=>{gesture=null;});
region.addEventListener('pointerup',event=>{if(!gesture||gesture.id!==event.pointerId)return;const dx=event.clientX-gesture.x,dy=event.clientY-gesture.y;gesture=null;if(Math.abs(dx)<35||Math.abs(dx)<Math.abs(dy)*1.5)return;const current=extraLibrary||(onlyFav?'favorites':watchFilter||'all');const next=Math.max(0,Math.min(modes.length-1,modes.indexOf(current)+(dx<0?1:-1)));suppressUntil=Date.now()+450;if(modes[next]!==current)chooseLibrary(modes[next]);});
region.addEventListener('click',event=>{if(Date.now()<suppressUntil){event.preventDefault();event.stopImmediatePropagation();}},true);
}
})();

let deletingManualId=null;
function openDeleteManual(id){const drama=(personal.custom||[]).find(r=>r.id===id);if(!drama)return;deletingManualId=id;$('#delete-manual-title').textContent='确定删除《'+drama.title+'》吗？';$('#delete-manual-error').textContent='';openManageDialog('#delete-manual-dialog');}
$('#cancel-delete-manual').onclick=()=>{deletingManualId=null;closeAccountDialog('#delete-manual-dialog');};
$('#confirm-delete-manual').onclick=async()=>{const id=deletingManualId,button=$('#confirm-delete-manual');if(!id||button.disabled)return;const epoch=accountEpoch;button.disabled=true;try{const ok=await updatePersonal({operation:'manual-delete',ids:[id],confirmed:true},button);if(epoch!==accountEpoch){closeAccountDialog('#delete-manual-dialog');return;}if(ok){deletingManualId=null;closeAccountDialog('#delete-manual-dialog');}else $('#delete-manual-error').textContent=$('#account-sync-status').textContent;}finally{button.disabled=false;}};

function watchImportGroups(){const ids=new Set(pendingWatchImport?.ids||[]);return groupedCatalog().filter(g=>!g.manual&&g.members.some(m=>ids.has(m.id)));}
function clearWatchImport(){pendingWatchImport=null;watchImportOffered=false;if(typeof history!=='undefined'&&typeof location!=='undefined')history.replaceState(null,'',location.pathname+location.search);}
function offerWatchImport(){if(!pendingWatchImport||!catalogLoaded||(watchImportOffered&&!$('#watch-import-dialog').open))return;watchImportOffered=true;const groups=watchImportGroups(),wrong=account&&account.username.normalize('NFKC').toLowerCase()!==pendingWatchImport.username.normalize('NFKC').toLowerCase();$('#watch-import-summary').textContent='准备把 '+groups.length+' 组已有剧集加入 '+pendingWatchImport.username+' 的已看清单。已有的已看标记会保留原时间，其他标记不变。';$('#watch-import-titles').textContent=groups.map(g=>g.title).join('、');$('#watch-import-error').textContent=wrong?'当前登录的账号不一致，请先取消并切换到 '+pendingWatchImport.username+'。':!groups.length?'当前目录未找到这些记录，请核对后再导入。':'';$('#confirm-watch-import').disabled=!!wrong||!groups.length;$('#confirm-watch-import').textContent=account?'确认加入已看':'登录后导入';if(!$('#watch-import-dialog').open)openManageDialog('#watch-import-dialog');}
$('#cancel-watch-import').onclick=()=>{if(watchImportBusy)return;clearWatchImport();closeAccountDialog('#watch-import-dialog');};
$('#confirm-watch-import').onclick=async()=>{if(!pendingWatchImport||watchImportBusy)return;if(!account){watchImportOffered=false;closeAccountDialog('#watch-import-dialog');showAccountDialog();return;}if(account.username.normalize('NFKC').toLowerCase()!==pendingWatchImport.username.normalize('NFKC').toLowerCase())return;const epoch=accountEpoch,groups=watchImportGroups(),ids=[...new Set(groups.flatMap(g=>g.members.map(m=>m.id)))];if(!ids.length)return;watchImportBusy=true;$('#confirm-watch-import').disabled=true;$('#cancel-watch-import').disabled=true;$('#watch-import-error').textContent='正在导入…';try{await watchSaveQueue;for(let i=0;i<ids.length;i+=100){if(epoch!==accountEpoch)throw Error('登录状态已变化，请重新打开导入链接');const result=await accountRequest('/api/account/watchlist',{ids:ids.slice(i,i+100),status:'watched'});if(epoch!==accountEpoch||result.user?.id!==account?.id)throw Error('登录状态已变化，请重试');watchState=result.watchlist;$('#watch-import-error').textContent='已处理 '+Math.min(i+100,ids.length)+' / '+ids.length+' 条来源记录';}clearWatchImport();closeAccountDialog('#watch-import-dialog');chooseLibrary('watched');$('#account-sync-status').textContent='已将 '+groups.length+' 组剧集加入已看，并同步到账号。';}catch(error){$('#watch-import-error').textContent=error.message;}finally{watchImportBusy=false;$('#confirm-watch-import').disabled=false;$('#cancel-watch-import').disabled=false;}};

function resourceHref(record,index){
 const raw=record.resources?.[index]?.url;
 if(typeof raw==='string'&&/^https:\/\//i.test(raw)){
  try{
   const u=new URL(raw);
   if(u.protocol==='https:'&&!u.username&&!u.password)return esc(u.href);
  }catch{}
 }
 return '/go/'+esc(record.linkKey)+'-resource-'+index;
}
function resourceOpenedToWant(event){if(event.type==='auxclick'?event.button!==1:event.button!==0&&event.button!==undefined)return;const link=event.target.closest('a[data-resource-watch]');if(!link)return;const group=renderedGroups.get(link.dataset.resourceWatch)||groupedCatalog().find(g=>g.id===link.dataset.resourceWatch);if(group)return toggleWatchStatus(group,'want',null,true);}
$('#result').addEventListener('click',resourceOpenedToWant);$('#result').addEventListener('auxclick',resourceOpenedToWant);

$('#retry-catalog').onclick=()=>loadCatalog(true);
function introEntry(group){return group.members.some(m=>m.url)?`<div class="drama-intro-entry"><button type="button" data-drama-intro="${group.id}">剧情简介 ↗</button></div>`:'';}
const dramaIntroCache=new Map();let currentIntroRequest=0,currentIntroGroup=null;
async function fetchDramaIntro(ids){const controller=typeof AbortController==='function'?new AbortController():null,timer=controller&&typeof setTimeout==='function'?setTimeout(()=>controller.abort(),12000):null;try{const response=await fetch('/api/drama-intro?ids='+encodeURIComponent(ids.join(',')),{cache:'no-store',...(controller?{signal:controller.signal}:{})});if(!response.ok)throw Error('介绍暂时无法读取，请稍后重试。');const intro=await response.json();if(typeof intro.description!=='string')throw Error('介绍数据不完整');return intro;}finally{if(timer!==null)clearTimeout(timer);}}
async function showDramaIntro(group){const records=group?.members.filter(m=>m.url).slice().sort((a,b)=>a.source.localeCompare(b.source)).slice(0,20);if(!records?.length)return;currentIntroGroup=group;const ids=records.map(r=>r.id),key=ids.join(','),request=++currentIntroRequest;$('#drama-intro-title').textContent=group.title;$('#drama-intro-source').textContent='';$('#drama-intro-body').textContent='正在读取已保存的介绍…';$('#retry-drama-intro').hidden=true;if(!$('#drama-intro-dialog').open)openManageDialog('#drama-intro-dialog');setPageScrollLock('intro',true);try{let intro=dramaIntroCache.get(key);if(!intro){intro=await fetchDramaIntro(ids);dramaIntroCache.set(key,intro);}if(request!==currentIntroRequest)return;$('#drama-intro-title').textContent=intro.title||group.title;$('#drama-intro-source').textContent=intro.source?'来自：'+SOURCE_NAMES[intro.source]:'';$('#drama-intro-body').textContent=intro.description||'已匹配的原站暂未提供这部剧的简介。';}catch(error){if(request!==currentIntroRequest)return;$('#drama-intro-body').textContent=error.name==='AbortError'?'介绍读取超时，请重试。':error.message;$('#retry-drama-intro').hidden=false;}}
$('#result').addEventListener('click',event=>{const button=event.target.closest('[data-drama-intro]');if(button)showDramaIntro(groupedCatalog().find(g=>g.id===button.dataset.dramaIntro));});
$('#close-drama-intro').onclick=()=>{currentIntroRequest++;closeAccountDialog('#drama-intro-dialog');setPageScrollLock('intro',false);};$('#retry-drama-intro').onclick=()=>showDramaIntro(currentIntroGroup);

$('#drama-intro-dialog').addEventListener('close',()=>{currentIntroRequest++;setPageScrollLock('intro',false);});

$('#clear-search').onclick=()=>{$('#q').value='';page=1;render();$('#q').focus?.();};

$('#tag-dialog').addEventListener('close',()=>{if($('#tag-picker').open)closeTagPicker();else setPageScrollLock('tags',false);});bindDoubleBlank($('#tag-dialog'),event=>event.target===$('#tag-dialog'),closeTagPicker);$('#tag-dialog').addEventListener('touchmove',event=>{if(event.target===$('#tag-dialog'))event.preventDefault();},{passive:false});


