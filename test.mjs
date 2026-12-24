import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from './worker.mjs';
const sqlite=new DatabaseSync(':memory:');
sqlite.exec('PRAGMA foreign_keys=ON;'+readFileSync(new URL('./schema.sql',import.meta.url),'utf8'));
const DB={
 prepare(sql){return new class {
  args=[];bind(...values){this.args=values;return this;}
  all(){return {results:sqlite.prepare(sql).all(...this.args)};}
  first(){return sqlite.prepare(sql).get(...this.args)||null;}
  run(){return {meta:{changes:Number(sqlite.prepare(sql).run(...this.args).changes)}};}
 }()},
 async batch(statements){return await Promise.all(statements.map(s=>s.all()));}
};
const send=async(path,participant,body,code='SMOKKEL27',origin='http://localhost')=>{
 const headers={'X-Dossier-Code':code,'X-Participant':participant,'Origin':origin};
 const opts={headers};
 if(body!==undefined){opts.method='POST';opts.body=JSON.stringify(body);headers['Content-Type']='application/json';}
 return worker.fetch(new Request('http://localhost'+path,opts),{DB});
};
const a=crypto.randomUUID(),b=crypto.randomUUID();
assert.equal((await send('/api/register',a,undefined,'WRONG')).status,401);
assert.equal((await send('/api/register','bad')).status,400);
assert.deepEqual((await (await send('/api/register',a)).json()).entries,[]);
const first={codename:'Agent A',message:'Hallo <script>alert(1)</script>',wish:'2027!',country:'BE',city:'Herentals',vote:'silent'};
assert.equal((await send('/api/register',a,first,'SMOKKEL27','https://foreign.example')).status,403);
assert.equal((await send('/api/register',a,{...first,codename:'x'.repeat(41)})).status,400);
let r=await send('/api/register',a,first);assert.equal(r.status,200);
let d=await r.json();assert.equal(d.entries.length,1);assert.equal(d.own.codename,'Agent A');assert.equal(d.entries[0].participant,undefined);
assert.equal((await send('/api/register',a,first)).status,429);
d=await (await send('/api/register',b)).json();assert.equal(d.entries.length,1);assert.equal(d.own,null);
assert.equal((await send('/api/reaction',b,{id:d.entries[0].id,kind:'knal'})).status,403);
r=await send('/api/register',b,{...first,codename:'Agent B',country:'NL',city:'Groningen',vote:'guilty'});assert.equal(r.status,200);
d=await r.json();assert.equal(d.entries.length,2);
const id=d.entries.find(x=>x.codename==='Agent A').id;
r=await send('/api/reaction',b,{id,kind:'knal'});assert.equal(r.status,200);
d=await r.json();assert.equal(d.entries.find(x=>x.id===id).reactions.knal,1);
r=await send('/api/reaction',b,{id,kind:'wish'});
d=await r.json();assert.equal(d.entries.find(x=>x.id===id).reactions.knal,0);assert.equal(d.entries.find(x=>x.id===id).myReaction,'wish');
r=await send('/api/reaction',b,{id,kind:null});
d=await r.json();assert.equal(d.entries.find(x=>x.id===id).reactions.wish,0);
sqlite.prepare('UPDATE declarations SET updated_at=updated_at-6000 WHERE participant=?').run(a);
r=await send('/api/register',a,{...first,message:'Aangepast'});assert.equal(r.status,200);
d=await r.json();assert.equal(d.entries.length,2);assert.equal(d.own.message,'Aangepast');assert.equal(d.own.id,id);
console.log('PASS: auth, validation, origin, registration, sharing, update, one reaction per person, switch and remove, privacy.');
export {DB};
