import fs from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const src=fs.readFileSync('app.js','utf8');
const start=src.indexOf('async function postAlias');
const fn=src.slice(start,src.indexOf('\n}',start)+2);
let writes=0,rows=[];
const post=vm.runInNewContext('('+fn+')',{
 render(){},renderProposals(){},
 fetch:async (url,opts)=>{
  if(opts.method==='POST'){
   writes++;
   return new Response('<!DOCTYPE html>',{status:502});
  }
  return Response.json({proposals:rows,threshold:2});
 }
});
const body={kind:'merge',left_id:'a',right_id:'b'};
await assert.rejects(post('/api/aliases',body),/无法确认操作结果/);
rows=[{kind:'merge',left_id:'b',right_id:'a',supported:true}];
await post('/api/aliases',body);
assert.equal(writes,2);
console.log('PASS: gateway failure before and after merge without replay');
