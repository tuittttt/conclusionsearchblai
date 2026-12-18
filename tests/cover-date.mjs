import fs from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';
const elements={},element=()=>({value:'',innerHTML:'',textContent:'',setAttribute(){},addEventListener(){}});
const ctx={document:{querySelector:k=>elements[k]??=element(),querySelectorAll:()=>[],addEventListener(){}},localStorage:{getItem:()=>null},fetch:()=>new Promise(()=>{})};vm.createContext(ctx);vm.runInContext(fs.readFileSync('app.js','utf8'),ctx);
const placeholder={hidden:false},img={hidden:true,loading:'lazy',style:{},parentElement:{querySelector:()=>placeholder},removeAttribute(){delete this.src;}};
ctx.setupCover(img,{members:[{source:'c',cover:'third'},{source:'a',cover:'first'},{source:'b',cover:'second'}]});
assert.equal(img.hidden,false,'lazy image must occupy layout before it can load');assert.equal(img.src,'first');assert.equal(img.style.opacity,'0');img.onerror();assert.equal(img.hidden,false);assert.equal(img.src,'second');img.onload();assert.equal(img.style.opacity,'1');assert.equal(placeholder.hidden,true);img.onerror();assert.equal(img.src,'third');img.onerror();assert.equal(img.hidden,true);assert.equal(placeholder.hidden,false);
const group={members:[{source:'a',date:'2026-11-23'},{source:'b',date:'2026-11-22'}]};assert.equal(ctx.matchesSourceDate(group,'','2026-11-22'),true);assert.equal(ctx.matchesSourceDate(group,'a','2026-11-22'),false);assert.equal(ctx.matchesSourceDate(group,'b','2026-11-22'),true);assert.equal(ctx.matchesSourceDate(group,'a',''),true);
ctx.fixture=[{id:'a',source:'a',date:'2026-11-23',title:'甲剧',en:'',aliases:[],autoGroup:'a',score:null,resources:[],linkKey:'a-a'},{id:'b',source:'b',date:'2026-11-22',title:'乙剧',en:'',aliases:[],autoGroup:'b',score:null,resources:[],linkKey:'b-b'}];vm.runInContext('data=fixture;populateDates()',ctx);assert.ok(elements['#date-options'].innerHTML.indexOf('2026-11-23')<elements['#date-options'].innerHTML.indexOf('2026-11-22'));
elements['#date-filter'].value='2026-11-22';elements['#date-end'].value='2026-11-22';vm.runInContext('render()',ctx);assert.ok(elements['#result'].innerHTML.includes('乙剧'));assert.ok(!elements['#result'].innerHTML.includes('甲剧'));elements['#reset-date'].onclick();assert.equal(elements['#date-filter'].value,'');assert.ok(elements['#result'].innerHTML.includes('甲剧'));
console.log('PASS: visible lazy-load frame, a/b/c fallback, placeholder state, source-specific date filtering, descending dates and clearing');

ctx.setupCover(img,{members:[{source:'c',cover:'https://mztj666.com/posters_tn/test.jpg'},{source:'d',cover:'https://www.pagevii.com/api/media?key=test'}]});assert.equal(img.crossOrigin,'anonymous');img.onerror();assert.equal(img.crossOrigin,null,'clear CORS mode for sources that do not advertise CORS');assert.ok(img.src.startsWith('https://www.pagevii.com/'));
const flower={source:'a',cover:'https://aishort.cloudofflowers.com/covers/example.webp'};
const retry={hidden:true};
img.parentElement.querySelector=selector=>selector==='.cover-retry'?retry:placeholder;
ctx.setupCover(img,flower);
for(const h of ['cn.cloudsflowers.com','www.cloudsflowers.com','cloudsflowers.com','aishort.cloudofflowers.com']){
 assert.equal(img.src,'https://'+h+'/covers/example.webp');
 img.onerror();
}
assert.equal(retry.hidden,false);
retry.onclick();
assert.match(img.src,/coverRetry=/);
img.onload();
assert.equal(img.style.opacity,'1');
assert.equal(retry.hidden,true);
