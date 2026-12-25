import fs from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';
const els={},element=()=>({value:'',innerHTML:'',textContent:'',setAttribute(){},addEventListener(){}});
const ctx={document:{querySelector:k=>els[k]??=element(),querySelectorAll:()=>[],addEventListener(){}},localStorage:{getItem:()=>null},fetch:()=>new Promise(()=>{})};vm.createContext(ctx);vm.runInContext(fs.readFileSync('app.js','utf8'),ctx);
const a={id:'a',autoGroup:'same',source:'a',date:'2026-11-28',type:'AI剧',tags:['甜宠'],score:[4.5,10],title:'测试甲',en:'',aliases:[],resources:[],linkKey:'a'},b={...a,id:'b',source:'b',tags:['虐恋'],score:[3,2]},unrated={...a,id:'new',autoGroup:'new',title:'无评分剧',score:null};ctx.fixture=[a,b,unrated];vm.runInContext('data=fixture;catalogLoaded=true;populateTags()',ctx);
assert.ok(els['#tag-groups'].innerHTML.includes('甜宠'));assert.ok(els['#tag-groups'].innerHTML.includes('虐恋'));
els['#min-rating'].value='4.5';els['#tag-filter'].value='甜宠';vm.runInContext('render()',ctx);assert.ok(!els['#result'].innerHTML.includes('测试甲'),'equal maximum fails strict threshold');assert.ok(els['#result'].innerHTML.includes('无评分剧'),'missing ratings are allowed');
ctx.goodRows=[a,{...b,score:[4.6,2]},unrated];vm.runInContext('data=goodRows;render()',ctx);assert.ok(els['#result'].innerHTML.includes('测试甲'),'one platform exceeds minimum');assert.ok(els['#result'].innerHTML.includes('data-open-bio'));
els['#source-filter'].value='a';ctx.goodRows=[a,b,unrated];vm.runInContext('data=goodRows;render()',ctx);assert.ok(!els['#result'].innerHTML.includes('测试甲'),'threshold excludes an equal score');
els['#min-rating'].value='4.4';ctx.goodRows=[a,{...b,score:null},unrated];vm.runInContext('data=goodRows;render()',ctx);assert.ok(els['#result'].innerHTML.includes('测试甲'),'unrated platform does not reject rated drama');
els['#clear-filters'].onclick();assert.equal(els['#min-rating'].value,'');assert.equal(els['#tag-filter'].value,'');assert.ok(els['#result'].innerHTML.includes('无评分剧'));
const worker=fs.readFileSync('worker/catalog.js','utf8');const {normalizeFlower,normalizeSweet,normalizeCat}=await import('data:text/javascript;base64,'+Buffer.from("async function digest(){return 'id';}\n"+worker+'\nexport {normalizeFlower,normalizeSweet,normalizeCat};').toString('base64'));
const raw={items:[{title:'标签测试'}]},previous=[{sourceTitle:'标签测试',tags:['旧标签']}];
assert.deepEqual((await normalizeFlower(raw,null,'now',previous,{options:['甜宠'],tags:[{drama:'标签测试',tag:'甜宠',count:3},{drama:'标签测试',tag:'未选标签',count:0}]}))[0].tags,['甜宠']);
assert.deepEqual((await normalizeFlower(raw,null,'now',previous,null))[0].tags,['旧标签']);
assert.deepEqual((await normalizeFlower(raw,null,'now',previous,{options:[],tags:[]}))[0].tags,[]);
assert.deepEqual(normalizeSweet([{id:'x',title:'x',tags:['BL'],styles:['甜宠']}],'now')[0].tags,['BL','甜宠']);
assert.deepEqual(normalizeCat({ok:true,items:[{id:1,name:'x',type:'ai',genre:'bl',tags:['校园'],hiddenTags:['隐藏']} ]},{ok:true,stats:{}},'now')[0].tags,['bl','校园']);
console.log('PASS: any-platform strict score filter, unrated allowed, source-specific score threshold, clear filters, source tags, tag outage preservation and recovery');

const categories=[['OBL'],['OBG'],['BG'],['GL'],[],['OBL','OBG'],['LGBT+']];const filtered=normalizeSweet(categories.map((tags,i)=>({id:String(i),title:'分类测试'+i,tags})),'now');assert.deepEqual(filtered.map(r=>r.sourceId),['0','3','6']);
console.log('PASS: second source allows explicit LGBT categories, excludes BG, mixed BG and unclassified records');
els['#display-mode'].value='full';
ctx.displayFixture={...a,aliases:['别名一','<别名二>']};vm.runInContext('data=[displayFixture];render()',ctx);assert.ok(els['#result'].innerHTML.includes('data-alias-toggle='));assert.ok(els['#result'].innerHTML.includes('&lt;别名二&gt;'));assert.ok(els['#result'].innerHTML.includes('来源与资源 · 1 站'));assert.ok(!els['#result'].innerHTML.includes('各来源采集时间'));
els['#display-mode'].value='compact';els['#display-mode'].onchange();assert.ok(els['#result'].innerHTML.includes('测试甲'));assert.ok(els['#result'].innerHTML.includes('4.5'));assert.ok(els['#result'].innerHTML.includes('class="cover"'));assert.ok(!els['#result'].innerHTML.includes('data-suggest='));assert.ok(!els['#result'].innerHTML.includes('source-details'));
vm.runInContext('toggleDrama("a")',ctx);assert.ok(els['#result'].innerHTML.includes('source-details'));assert.ok(els['#result'].innerHTML.includes('data-card-toggle="a" aria-expanded="true"'));vm.runInContext('toggleDrama("a")',ctx);assert.ok(!els['#result'].innerHTML.includes('source-details'));
els['#display-mode'].value='full';els['#display-mode'].onchange();assert.ok(els['#result'].innerHTML.includes('source-details'));
const attrs={'aria-expanded':'false'},classes=new Set(),toggle={getAttribute:k=>attrs[k],setAttribute:(k,v)=>attrs[k]=v,parentElement:{classList:{toggle:(k,v)=>v?classes.add(k):classes.delete(k)}}};ctx.document.querySelectorAll=s=>s==='[data-alias-toggle]'?[toggle]:[];vm.runInContext('render()',ctx);toggle.onclick();assert.equal(attrs['aria-expanded'],'true');assert.equal(toggle.textContent,'收起');assert.ok(classes.has('is-expanded'));toggle.onclick();assert.equal(attrs['aria-expanded'],'false');assert.equal(toggle.textContent,'展开');
console.log('PASS: full/compact display switch, source names before expansion, escaped single-line aliases and expand/collapse');
// Inclusive date ranges and per-source / manual tag searches share the record predicate.
ctx.document.querySelectorAll=()=>[];ctx.rangeRows=[{...a,date:'2026-11-20'},{...b,date:'2026-11-28'}];vm.runInContext('data=rangeRows',ctx);els['#display-mode'].value='full';els['#date-filter'].value='2026-11-20';els['#date-end'].value='2026-11-20';assert.equal(vm.runInContext('matchesCatalogFilters({members:rangeRows})',ctx),true);els['#source-filter'].value='b';assert.equal(vm.runInContext('matchesCatalogFilters({members:rangeRows})',ctx),false);els['#date-end'].value='';els['#date-end'].onchange();assert.equal(els['#date-end'].value,'');assert.equal(vm.runInContext('matchesCatalogFilters({members:rangeRows})',ctx),true);els['#date-end'].value='2026-11-19';assert.equal(vm.runInContext('matchesCatalogFilters({members:rangeRows})',ctx),false);els['#reset-date'].onclick();assert.equal(els['#date-filter'].value,'');assert.equal(els['#date-end'].value,'same');
els['#source-filter'].value='';vm.runInContext('addSearchTag("甜宠","b")',ctx);assert.equal(vm.runInContext('matchesCatalogFilters({members:rangeRows})',ctx),false,'site b tag cannot match site a');els['#tag-filter'].value='虐';els['#add-search-tag'].onclick();assert.equal(vm.runInContext('matchesCatalogFilters({members:rangeRows})',ctx),true,'manual partial tag matches across sites');assert.ok(els['#selected-tags'].innerHTML.includes('虐'));assert.ok(els['#tag-groups'].innerHTML.includes('data-tag-site="d"'));els['#clear-filters'].onclick();assert.equal(vm.runInContext('selectedTags.length',ctx),0);assert.equal(els['#date-end'].value,'same');
console.log('PASS: inclusive date ranges, until-now shortcut, inverted dates, source-bound tags, manual partial tags, and clearing all selections');

els['#date-filter'].value='2026-11-20';els['#date-end'].value='same';assert.equal(ctx.dateMatches({date:'2026-11-20'}),true);assert.equal(ctx.dateMatches({date:'2026-11-21'}),false);els['#date-filter'].value='2026-11-28';assert.equal(ctx.dateMatches({date:'2026-11-28'}),true);els['#date-end'].value='';assert.equal(ctx.dateMatches({date:'2026-11-29'}),true);vm.runInContext('populateDates()',ctx);assert.equal(els['#date-end'].value,'','refresh preserves until-now selection');els['#reset-date'].onclick();assert.equal(els['#date-end'].value,'same');console.log('PASS: default single-day dates, until-now dropdown, changing day and reset defaults');
ctx.document.querySelectorAll=()=>[];els['#display-mode'].value='full';els['#display-mode'].onchange();assert.ok(els['#result'].innerHTML.includes('data-card-toggle='));assert.ok(els['#result'].innerHTML.includes('data-card-toggle="a" aria-expanded="true"'));vm.runInContext('toggleDrama("a")',ctx);assert.ok(!els['#result'].innerHTML.includes('source-details'));assert.ok(els['#result'].innerHTML.includes('data-card-toggle="a" aria-expanded="false"'));vm.runInContext('toggleDrama("a")',ctx);assert.ok(els['#result'].innerHTML.includes('source-details'));els['#display-mode'].value='compact';els['#display-mode'].onchange();assert.ok(!els['#result'].innerHTML.includes('source-details'),'changing global mode resets card overrides');console.log('PASS: details toggle present and functional in both global display modes');

ctx.document.querySelectorAll=()=>[];const calendar=ctx.document.querySelector('#date-calendar');let closed=0;calendar.close=()=>closed++;calendar.showModal=()=>{};vm.runInContext('calendarYear=2024;calendarMonth=1;drawDateCalendar()',ctx);assert.equal((els['#calendar-days'].innerHTML.match(/data-calendar-day=/g)||[]).length,29);assert.ok(els['#calendar-days'].innerHTML.includes('2024-02-29'));vm.runInContext('calendarYear=2026;calendarMonth=11;moveCalendarMonth(1)',ctx);assert.equal(els['#calendar-year'].value,'2027');assert.equal(els['#calendar-month'].value,'0');els['#date-end'].value='same';ctx.chooseCalendarDay('2026-11-28');assert.equal(els['#date-filter'].value,'2026-11-28');assert.equal(els['#open-date-calendar'].textContent,'2026-11-28（同一天）');assert.equal(closed,0);ctx.chooseCalendarDay('2026-11-29');assert.equal(closed,1);els['#calendar-clear'].onclick();assert.equal(els['#date-filter'].value,'');assert.equal(els['#date-end'].value,'same');assert.match(ctx.calendarToday(),/^\d{4}-\d{2}-\d{2}$/);console.log('PASS: styled calendar leap years, year rollover, date selection, trigger label and clear action');

assert.equal(vm.runInContext("splitPlatforms('NetShort、TikTok、TikTok').join('|')",ctx),'NetShort|TikTok');
assert.ok(vm.runInContext("scorePreview({members:[{source:'a',score:[4]},{source:'e',score:[5]}]}).indexOf('短喵') < scorePreview({members:[{source:'a',score:[4]},{source:'e',score:[5]}]}).indexOf('种花')",ctx));
vm.runInContext(`
 $('#clear-filters').onclick();
 $('#hide-unrated').checked=true;
 if(matchesCatalogFilters({members:[{score:null}]}))throw Error('unrated group visible');
 if(!matchesCatalogFilters({members:[{score:null},{score:[4,2]}]}))throw Error('rated group hidden');
 $('#clear-filters').onclick();
 if(!matchesCatalogFilters({members:[{score:null}]}))throw Error('reset failed');
 if(sourceRows({members:[]})!=='')throw Error('unmatched rows visible');
`,ctx);
vm.runInContext(`{
 $('#source-filter').value='e';
 $('#min-rating').value='3.7';
 const passes=(score,other)=>matchesCatalogFilters({members:[{source:'e',score:score?[score,2]:null},{source:'a',score:[other,2]}]});
 $('#source-filter').value='';
 if(!passes(3.8,2)||!passes(2,4)||passes(null,3.6)||passes(3.7,2))throw Error('any source threshold');
 $('#source-filter').value='e';
 if(!passes(3.8,2)||passes(3.7,5)||passes(3.6,5)||!passes(null,5))throw Error('source threshold');
 $('#hide-unrated').checked=true;
 if(passes(null,5)||!passes(3.8,2)||passes(3.7,5))throw Error('source threshold with hide unrated');
 $('#hide-unrated').checked=false;
 $('#min-rating').value='';
 if(!passes(null,5))throw Error('unrated without threshold');
 $('#hide-unrated').checked=true;
 if(passes(null,5)||!passes(3,2))throw Error('source unrated');
}`,ctx);
for(const score of [[4.8,1288],null]){
 ctx.mewOnly={members:[{source:'e',sourceId:'12',originalScore:9.6,score}]};
 if(!score)assert.doesNotMatch(vm.runInContext('sourceNameLink(mewOnly.members[0],false)',ctx),/href=/);
 assert.match(vm.runInContext('sourceRows(mewOnly)',ctx),/href="https:\/\/www\.shortmew\.cn\/dramas\/12"/);
 if(score)assert.match(vm.runInContext('sourceRows(mewOnly)',ctx),/1288 人评分/);
}
const sourceMarkup=vm.runInContext("sourceRows({id:'g',members:[{id:'a',source:'a',linkKey:'a'},{id:'b',source:'b',linkKey:'b',resources:[{label:'夸克网盘'}]}]})",ctx);
assert.match(sourceMarkup,/<a class="source-name"[^>]*href="\/go\/a"[^>]*>种花<\/a>/);
assert.match(sourceMarkup,/data-sheet-id="b"/);
assert.match(sourceMarkup,/资源 1/);
assert.doesNotMatch(sourceMarkup,/查看原站剧集/);
await vm.runInContext(`(async()=>{
 const m={id:'follow-test',en:'',title:'测试',aliases:[],source:'a',flowerUpdate:'更至70集',date:'2026-12-17'};
 data=[m];personal.following=[m.id];watchState[m.id]='want';
 const g={id:m.id,members:[m]};
 if(!hasFollowUpdate(g))throw Error('missing update');
 $('#display-mode').value='compact';
 render();
 if(!hasFollowUpdate(g))throw Error('list read notification');
 toggleDrama(m.id);
 await personalQueue;
 if(groupFollowing(g)||groupWatchStatus(g)!=='want'||hasFollowUpdate(g))throw Error('not moved to unwatched');
})()`,ctx);
vm.runInContext(`{
 const row={id:'d-first',source:'d',pageUpdate:'v2',score:[4.5,5],date:'2026-12-17'};
 const group={id:row.id,members:[row]};
 if(!scorePreview(group).includes('data-page-unread'))throw Error('missing red dot');
 acknowledgeExpansion(group);
 if(scorePreview(group).includes('data-page-unread'))throw Error('dot not cleared');
 row.pageUpdate='v3';
 if(!pageUnread(row))throw Error('new version should alert again');
}`,ctx);
