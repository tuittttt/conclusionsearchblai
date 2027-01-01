import fs from 'node:fs';
import assert from 'node:assert/strict';
const code=fs.readFileSync('worker/catalog.js','utf8');
const {normalizeFlower,topFlowerMessages}=await import('data:text/javascript;base64,'+Buffer.from("import {webcrypto} from 'node:crypto';const crypto=webcrypto;async function digest(s){return Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))).toString('hex');}\n"+code+'\nexport {normalizeFlower,topFlowerMessages};').toString('base64'));
const raw={items:[{title:'缓存剧集 Cached Drama',rating:'⭐ 观众评分：3.0 / 5（2条评分）'},{title:'目录剧集 Summary Drama',rating:'⭐ 观众评分：4.9 / 5（21条评分）'},{title:'历史剧集 Previous Drama'},{title:'新剧集 New Drama',rating:'⭐ 观众评分：暂无评分'}]};
const previous=[{sourceTitle:'历史剧集 Previous Drama',score:[4.1,5]}];
const reviews={ready:true,stale:true,reviews:[{drama:raw.items[0].title,rating:4},{drama:raw.items[0].title,rating:5}]};
let rows=await normalizeFlower(raw,reviews,'now',previous);
assert.deepEqual(rows.map(r=>r.score),[[4.5,2],[4.9,21],[4.1,5],null]);
rows=await normalizeFlower(raw,null,'now',previous);assert.deepEqual(rows.map(r=>r.score),[[3,2],[4.9,21],[4.1,5],null]);
rows=await normalizeFlower({items:[{title:raw.items[2].title}]},{ready:true,stale:false,reviews:[]},'now',previous);assert.equal(rows[0].score,null);
console.log('PASS: stale upstream ratings remain usable, catalog summary fallback, previous score preservation, unrated titles and healthy empty reviews');
const first={id:785,title:'更新样例 Example',date:'2026-12-01'};
const newer={...first,update:true,update_note:'更至70集',date:'2026-12-17'};
for(const items of [[first,newer],[newer,first]]){
 const merged=await normalizeFlower({items},{ready:true,dramas:[{id:785,count:5,sum:20}]},'now');
 assert.equal(merged.length,1);
 assert.equal(merged[0].flowerUpdate,'更至70集');
 assert.deepEqual(merged[0].score,[4,5]);
 assert.equal(merged[0].date,newer.date);
}
for(const [zh,en] of [['血狮：献祭牢笼','Blood Lion：The Sacrificial Cage'],['我的兄弟，我的主人','My Brother，My Master'],['禁忌之恋：我的Alpha继兄','Forbidden Love: My Alpha Stepbrother']]){
 const title=zh+' '+en;
 const [row]=await normalizeFlower({items:[{title}]});
 assert.equal(row.title,zh);
 assert.equal(row.en,en);
 assert.equal(row.sourceTitle,title);
}
const [tagged]=await normalizeFlower({items:[{id:722,title:'新名字'}]},null,null,[],{options:['治愈','其他'],tags:[{id:722,tag:'已迁移至弹幕墙',count:50},{id:722,drama:'旧名字',tag:'治愈',count:1},{id:723,drama:'新名字',tag:'其他',count:10}]});
assert.deepEqual(tagged.tags,['治愈']);
assert.equal(tagged.flowerId,722);
const wall=topFlowerMessages({id:722,items:Array.from({length:21},(_,n)=>({text:'弹幕'+n,n,mine:false}))},722);
assert.deepEqual(wall,Array.from({length:15},(_,i)=>({text:'弹幕'+(20-i),likes:20-i})));
assert.throws(()=>topFlowerMessages({id:723,items:[]},722));
const flowerBadge=async (counts,override)=>{
 const [row]=await normalizeFlower({items:[{id:1212,title:'当新年找到我们 When the New Year Finds Us'}]},null,null,[],{options:['甜宠'],tags:Object.entries(counts).map(([tag,count])=>({id:1212,tag,count}))},{items:{1212:override}});
 assert.ok(row.tags.every(t=>t==='甜宠'));
 return row.completion;
};
assert.equal(await flowerBadge({'未完结':1,'甜宠':2}),'未完结');
assert.equal(await flowerBadge({'未完结':1,'已完结':4}),'已完结');
assert.equal(await flowerBadge({'未完结':8},'已完结'),'已完结');
assert.equal(await flowerBadge({'已完结':5,'本季完结':2,'蹲第二季':1}),'分季完结');
assert.equal(await flowerBadge({'甜宠':2}),'');
