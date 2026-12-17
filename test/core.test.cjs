const test=require('node:test');
const assert=require('node:assert/strict');
const core=require('../src/core.js');
const {parse,snapshot,canonical,uid,compare,makeReport}=core;
const A=(values)=>JSON.stringify(values);
const token=(id, attrs=[], rest={})=>({id,metadata:{attributes:attrs,...rest}});
const tr=(name,value)=>({trait_type:name,value});
const unbounded=(1n<<256n)-1n;
test('JSON accepts only the standard grammar',()=>{
  for(const invalid of ['{','{"a":1,}','[1,]','00','true false','-','1.','1e+','"line\nbreak"','{"a" 1}','[NaN]','[+5]']) assert.throws(()=>parse(invalid),/Invalid JSON/);
  assert.equal(canonical(parse('{"é":"\\u00e9","b":[null,true,false,"\\\\" ]}')),'{"b":[null,true,false,"\\\\"],"é":"é"}');
});
test('duplicate keys including escaped alias are a hard error',()=>{
  for(const invalid of ['{"a":1,"a":2}','{"a":1,"\\u0061":2}','{"a":{"b":1,"b":2}}']) assert.throws(()=>parse(invalid),/Duplicate JSON key/);
});
test('numeric comparison is lossless and numerical not lexical',()=>{
  const eq=(a,b)=>assert.equal(canonical(parse(a)),canonical(parse(b)));
  const ne=(a,b)=>assert.notEqual(canonical(parse(a)),canonical(parse(b)));
  eq('1.00','100e-2');eq('-0.0e999','0');eq('0.0010','10e-4');eq('-12.4','-124e-1');
  ne('9007199254740992','9007199254740993');ne('0.10000000000000001','0.1');ne('1e400','1e401');ne('1','"1"');
});
test('prototype keys are ordinary safe input',()=>{
  const t=parse('{"__proto__":{"polluted":true},"constructor":12}');
  assert.equal(Object.getPrototypeOf(t),null);assert.equal(t.__proto__.polluted,true);
  const result=compare('{"1":{"__proto__":"before"}}','{"1":{"__proto__":"after"}}');
  assert.equal(result.rows[0].fields[0].name,'__proto__');
  assert.equal(({}).polluted,undefined);
});
test('token IDs match decimal, hex, and unchecked JSON integer without precision loss',()=>{
  const id=unbounded.toString();
  const hex='0x'+unbounded.toString(16);
  assert.equal(uid(id),id);assert.equal(uid(hex),id);
  assert.equal(uid(parse(id)),id);assert.equal(uid('00007'),'7');
  const r=compare('[{"id":'+id+', "name":"before"}]','{"'+hex+'":{"name":"after"}}');
  assert.deepEqual(r.totals,{changed:1,added:0,removed:0,stable:0});
  assert.equal(r.rows[0].id,id);
  for(const bad of [-1, true, '-1','1e3','1.0','0x','NaN','0b1','+1',(unbounded+1n).toString()])assert.throws(()=>uid(bad));
});
test('IDs use numerical sorting',()=>assert.deepEqual([...compare('[]','{"1":{},"10":{},"2":{},"18446744073709551616":{}}').rows.map(r=>r.id)],['1','2','10','18446744073709551616']));
test('token duplicates and conflicts stop comparison before joins',()=>{
  assert.throws(()=>compare(A([token('1'),token('0x01')]),'[]'),/Before: Duplicate token ID/);
  assert.throws(()=>compare('[]','{"1":{},"01":{}}'),/After: Duplicate token ID/);
  assert.throws(()=>snapshot('[{"id":1,"tokenId":2}]'),/Conflicting token IDs/);
  assert.equal(snapshot('[{"id":1,"tokenId":"0x01"}]').size,1);
});
test('supported snapshot shapes agree',()=>{
  const a='[{"id":"15","metadata":{"name":"Specimen"}}]', b='{"tokens":[{"tokenId":"0x0f","name":"Specimen"}]}', c='{"15":{"name":"Specimen"}}';
  assert.equal(compare(a,b).totals.stable,1);assert.equal(compare(b,c).totals.stable,1);
  for(const bad of ['null','1','[{"name":"what"}]','{"tokens":"no"}','[{"id":15,"metadata":[1]}]','{"17":"no"}'])assert.throws(()=>snapshot(bad));
});
test('BOM is tolerated',()=>assert.equal(snapshot('\uFEFF [ {"id":1} ]').size,1));
test('inventory separates all four row statuses',()=>{
  const r=compare(A([token('1',[],{name:'A'}),token('2'),token('4')]),A([token('1',[],{name:'B'}),token('3'),token('4')]));
  assert.deepEqual(r.totals,{changed:1,added:1,removed:1,stable:1});
  assert.equal(r.beforeCount,3);assert.equal(r.afterCount,3);
  assert.deepEqual(r.rows.map(x=>x.status),['changed','removed','added','stable']);
});
test('named attributes and plain object keys ignore only order',()=>{
  const before=A([token('1',[tr('Light','Mint'),tr('Orbit','Moon')],{stats:{a:1,b:2},ranks:[1,2]})]);
  const after=A([token('1',[tr('Orbit','Moon'),tr('Light','Mint')],{stats:{b:2,a:1},ranks:[1,2]})]);
  assert.equal(compare(before,after).totals.stable,1);
  assert.equal(compare(before,after.replace('[1,2]','[2,1]')).totals.changed,1);
});
test('attribute extras and type differences count as changes',()=>{
  const a=A([token(1,[{trait_type:'Rank',value:2,display_type:'number'},tr('Light',2)])]);
  const b=A([token(1,[{trait_type:'Rank',value:2},tr('Light','2')])]);
  const r=compare(a,b);assert.equal(r.rows[0].fields.filter(x=>x.status==='changed').length,2);
  assert.match(r.rows[0].fields.find(x=>x.name==='Rank').before,/display_type/);
});
test('repeat traits are multisets and produce warnings',()=>{
  const a=A([token(1,[tr('Light','Mint'),tr('Light','Rose')])]);
  const b=A([token(1,[tr('Light','Rose'),tr('Light','Mint')])]);
  const c=A([token(1,[tr('Light','Mint'),tr('Light','Mint')])]);
  assert.equal(compare(a,b).totals.stable,1);
  assert.match(compare(a,b).rows[0].afterWarnings[0],/Repeated trait/);
  assert.equal(compare(a,c).totals.changed,1);
});
test('malformed trait values are annotated and preserved as comparison data',()=>{
  const r=compare('{"1":{"attributes":[{"value":"a"}]}}','{"1":{"attributes":"not an array"}}');
  assert.match(r.rows[0].beforeWarnings[0],/missing a named trait/);
  assert.match(r.rows[0].afterWarnings[0],/not an array/);
  assert.equal(r.rows[0].fields[0].status,'changed');
});
test('fields named like traits never alias their trait dimensions',()=>{
  const r=compare(A([token(1,[tr('image','a')],{image:'ipfs://same'})]),A([token(1,[tr('image','b')],{image:'ipfs://same'})]));
  assert.equal(r.rows[0].fields.find(x=>x.dimension==='T:image').status,'changed');
  assert.equal(r.rows[0].fields.find(x=>x.dimension==='F:image').status,'stable');
});
test('URIs are compared as strings, not fetched or normalized',()=>{
  const a='{"1":{"image":"ipfs://bafyexample/p.png"}}', b='{"1":{"image":"https://ipfs.io/ipfs/bafyexample/p.png"}}';
  assert.equal(compare(a,b).totals.changed,1);
});
test('matrix counts distinct tokens, not repeated attributes',()=>{
  const a=A([token(1,[tr('X',1),tr('X',2)]),token(2,[tr('X',1)]),token(3,[tr('X',1)])]);
  const b=A([token(1,[tr('X',1),tr('X',3)]),token(2,[tr('X',1)]),token(4,[tr('X',1)])]);
  assert.deepEqual(compare(a,b).dimensions[0],{dimension:'T:X',name:'X',kind:'Trait',changed:1,added:1,removed:1,stable:1});
});
test('export omits unchanged values but retains warning-only tokens',()=>{
  const r=compare('{"1":{"name":"A","description":"Same"}}','{"1":{"name":"B","description":"Same"},"2":{"image":5}}');
  const report=makeReport(r);
  assert.equal(report.schema,'reveal-atlas-report/v1');
  assert.equal(report.tokens.length,2);
  assert.deepEqual(report.tokens[0].fields.map(x=>x.name),['name']);
  assert.equal(compare('{"1":{"name":5}}','{"1":{"name":5}}').totals.stable,1);
  assert.equal(makeReport(compare('{"1":{"name":5}}','{"1":{"name":5}}')).tokens.length,1);
  assert.doesNotThrow(()=>JSON.stringify(report));
});
test('input is bounded by bytes, token count, and nesting',()=>{
  assert.throws(()=>snapshot(A(Array.from({length:2001},(_,id)=>({id})))),/at most 2,000/);
  assert.throws(()=>parse('"'+ 'æ'.repeat(2*1024*1024)+'"'),/4 MiB/);
  assert.throws(()=>parse('['.repeat(47)+'0'+']'.repeat(47)),/deeply nested/);
  assert.throws(()=>parse('1e1234567890'),/supported size/);
});
test('2,000 tokens pair exactly in mixed decimal and hex, independent expected counts',()=>{
  const count=2000;
  const before=[],after=[];
  for(let i=0;i<count;i++){
    const id=BigInt(i)+(1n<<200n);
    before.push(token(id.toString(),[tr('Serial',i)]));
    after.push(token('0x'+id.toString(16),[tr('Serial',i%4===0?i+1:i)]));
  }
  const r=compare(A(before),A(after));
  assert.equal(r.totals.changed,count/4);assert.equal(r.totals.stable,3*count/4);
  assert.equal(r.rows[0].id,(1n<<200n).toString());assert.equal(r.dimensions[0].changed,count/4);
});
test('2,500 generated precise decimal identities and distinct neighbors',()=>{
  for(let i=0n;i<2500n;i++){
    const n=(1n<<120n)+751n*i;
    assert.equal(canonical(parse(n+'00e-2')),canonical(parse(n.toString())));
    assert.notEqual(canonical(parse(n.toString())),canonical(parse((n+1n).toString())));
  }
});
