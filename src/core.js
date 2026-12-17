/* Bounded, lossless JSON and metadata comparison. Browser / Node, no dependencies. */
const MB = 1024 * 1024, MAX_BYTES = 4 * MB, MAX_TOKENS = 2000;
const MAX_ID = (1n << 256n) - 1n;
const own = (o,k) => Object.hasOwn(o,k);
const cmp = (a,b) => a < b ? -1 : a > b ? 1 : 0;
const str = JSON.stringify;
class RawNum {
  constructor(raw) {
    const [, sign, int, frac = '', exp = '0'] = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/i.exec(raw);
    if (raw.length > 256 || exp.length > 9) throw Error('Numeric literal exceeds the supported size.');
    const leading = (int + frac).replace(/^0+/, '');
    const digits = leading.replace(/0+$/, '');
    this.raw = raw;
    this.key = digits ? sign + digits + 'e' + (Number(exp) - frac.length + leading.length - digits.length) : '0';
    Object.freeze(this);
  }
}
const obj = v => v !== null && typeof v === 'object' && !Array.isArray(v) && !(v instanceof RawNum);
function parse(source) {
  if (typeof source !== 'string' || new TextEncoder().encode(source).length > MAX_BYTES)
    throw Error('Snapshot exceeds the 4 MiB limit.');
  let p=0,nodes=0;
  const num = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
  const ws = /[\r\n\t ]*/y;
  const skip=()=> { ws.lastIndex=p;ws.exec(source);p=ws.lastIndex; };
  const fail=()=> { throw Error('Invalid JSON near character '+(p+1)+'.'); };
  function string() {
    const a=p++;
    while (p<source.length) {
      const ch=source[p++];
      if (ch==='\\') { p++; continue; }
      if (ch==='"') {
        try { return JSON.parse(source.slice(a,p)); } catch { return fail(); }
      }
    }
    return fail();
  }
  function value(depth=0) {
    if (depth>45 || ++nodes>160000) throw Error('Snapshot is too deeply nested or complex.');
    skip();
    const ch=source[p];
    if(ch==='"') return string();
    if(ch==='{' || ch==='[') {
      const object=ch==='{', close=object?'}':']', out=object?Object.create(null):[];
      p++;skip();
      if(source[p]===close){p++;return out;}
      for(;;){
        if(object){
          if(source[p]!=='"')return fail();
          const key=string();skip();
          if(own(out,key))throw Error('Duplicate JSON key near character '+(p+1)+'.');
          if(source[p++]!==':')return fail();
          out[key]=value(depth+1);
        } else out.push(value(depth+1));
        skip();
        if(source[p]===close){p++;return out;}
        if(source[p++]!==',')return fail();
        skip();
      }
    }
    for(const [lit,v] of [['true',true],['false',false],['null',null]]) {
      if(source.startsWith(lit,p)){p+=lit.length;return v;}
    }
    num.lastIndex = p;
    const match=num.exec(source);
    if(!match)return fail();
    p=num.lastIndex;
    return new RawNum(match[0]);
  }
  const out=value();skip();if(p!==source.length)return fail();
  return out;
}
function uid(v) {
  if(v instanceof RawNum) v=v.raw;
  if(typeof v!=='string'||v.length>100||!/^(?:[0-9]+|0x[0-9a-f]+)$/i.test(v))throw Error('A token ID must be an unsigned decimal integer or a 0x-prefixed hex integer.');
  const id=BigInt(v);
  if(id>MAX_ID)throw Error('A token ID exceeds uint256.');
  return id.toString();
}
function printable(v) {
  if(v instanceof RawNum)return v.raw;
  if(Array.isArray(v))return '['+v.map(printable).join(',')+']';
  if(obj(v))return '{'+Object.keys(v).sort(cmp).map(k=>str(k)+':'+printable(v[k])).join(',')+'}';
  return str(v);
}
function canonical(v) {
  if(v instanceof RawNum)return '#'+v.key;
  if(Array.isArray(v))return '['+v.map(canonical).join(',')+']';
  if(obj(v))return '{'+Object.keys(v).sort(cmp).map(k=>str(k)+':'+canonical(v[k])).join(',')+'}';
  return str(v);
}
const traitKey = name => 'T:'+ name;
const fieldKey = name => 'F:'+ name;
function summarize(meta) {
  const dimensions=new Map(), warnings=[];
  for(const k of Object.keys(meta)) if(k!=='attributes') dimensions.set(fieldKey(k),{key:canonical(meta[k]), display:printable(meta[k])});
  const attrs=meta.attributes;
  if (attrs !== undefined) {
    if(!Array.isArray(attrs)) {
      warnings.push('Attributes is not an array.');
      dimensions.set(fieldKey('attributes'),{key:canonical(attrs),display:printable(attrs)});
    } else {
      const traits=new Map(), invalid=[];
      for(const a of attrs){
        if(!obj(a)||typeof a.trait_type!=='string'||!a.trait_type.trim()||!own(a,'value')){
          invalid.push(a);continue;
        }
        if(!traits.has(a.trait_type))traits.set(a.trait_type,[]);
        traits.get(a.trait_type).push(a);
      }
      for(const [k,list] of traits) {
        if(list.length>1) warnings.push('Repeated trait type: '+k);
        const full=list.map(canonical).sort(cmp);
        const values=list.map(a=>{
          const keys=Object.keys(a).filter(x=>x!=='trait_type'&&x!=='value').sort(cmp);
          return printable(a.value)+(keys.length ? ' ('+keys.map(x=>x+'='+printable(a[x])).join(', ')+')' : '');
        }).sort(cmp);
        dimensions.set(traitKey(k),{key:str(full),display:values.join(' · ')});
      }
      if(invalid.length) {
        warnings.push(invalid.length+' attribute '+(invalid.length===1?'entry is':'entries are')+' missing a named trait or value.');
        dimensions.set(fieldKey('attributes'),{key:str(invalid.map(canonical).sort(cmp)),display:invalid.map(printable).join(' · ')});
      }
    }
  }
  for(const k of ['name','description','image']) if(own(meta,k)&&typeof meta[k]!=='string') warnings.push(k+' is not a string.');
  if (!dimensions.size) warnings.push('No comparable metadata fields.');
  return {dimensions, warnings};
}
function snapshot(source) {
  let data=parse(source.replace(/^\uFEFF/,''));
  if(obj(data)&&own(data,'tokens'))data=data.tokens;
  if(!Array.isArray(data)&&!obj(data))throw Error('Use a token array, { "tokens": [...] }, or an object keyed by token ID.');
  if((Array.isArray(data)?data.length:Object.keys(data).length)>MAX_TOKENS)throw Error('Each snapshot can contain at most 2,000 tokens.');
  const items=new Map();
  const entries=Array.isArray(data)?data.map((v,i)=>[i,v]):Object.entries(data);
  for(const [i,v] of entries){
    let id,meta;
    if(Array.isArray(data)){
      if(!obj(v)||(!own(v,'id')&&!own(v,'tokenId')))throw Error('Token row '+(i+1)+' must contain id or tokenId.');
      id=uid(own(v,'id')?v.id:v.tokenId);
      if(own(v,'tokenId')&&own(v,'id')&&uid(v.tokenId)!==id)throw Error('Conflicting token IDs on row '+(i+1)+'.');
      if(own(v,'metadata'))meta=v.metadata;
      else meta=Object.fromEntries(Object.entries(v).filter(([k])=>!['id','tokenId'].includes(k)));
    }else{ id=uid(i);meta=v; }
    if(!obj(meta))throw Error('Metadata for token '+id+' must be a JSON object.');
    if(items.has(id))throw Error('Duplicate token ID #'+id+'. No comparison was made.');
    items.set(id,{id,name:typeof meta.name==='string'?meta.name:'',...summarize(meta)});
  }
  return items;
}
const formatKeys = id => ({name:id.slice(2),kind:id.startsWith('T:')?'Trait':'Field'});
const zero = () => ({changed:0,added:0,removed:0,stable:0});
function compare(before,after) {
  const sides=[before,after].map((x,i)=>{try{return snapshot(x);}catch(e){throw Error((i?'After':'Before')+': '+e.message);}});
  const [a,b]=sides, ids=[...new Set([...a.keys(),...b.keys()])].sort((x,y)=>cmp(x.length,y.length)||cmp(x,y));
  const totals=zero(),matrix=new Map(), rows=[];
  for(const id of ids) {
    const av=a.get(id),bv=b.get(id);
    const dims=[...new Set([...(av?.dimensions.keys()||[]),...(bv?.dimensions.keys()||[])])].sort((x,y)=>cmp(y[0],x[0])||cmp(x,y));
    const fields=[];
    for(const dimension of dims){
      const l=av?.dimensions.get(dimension),r=bv?.dimensions.get(dimension);
      const status=!l?'added':!r?'removed':l.key!==r.key?'changed':'stable';
      if(!matrix.has(dimension))matrix.set(dimension,{dimension,...formatKeys(dimension),...zero()});
      matrix.get(dimension)[status]++;
      fields.push({dimension,...formatKeys(dimension), status, before:l?.display??null, after:r?.display??null});
    }
    const status=!av?'added':!bv?'removed':fields.some(x=>x.status!=='stable')?'changed':'stable';
    totals[status]++;
    rows.push({id,name:bv?.name||av?.name||'',status,fields,beforeWarnings:av?.warnings||[],afterWarnings:bv?.warnings||[]});
  }
  const activity=x=>x.changed+x.added+x.removed;
  return {beforeCount:a.size,afterCount:b.size, totals, rows,
    dimensions:[...matrix.values()].sort((x,y)=>activity(y)-activity(x)||cmp(x.dimension,y.dimension))};
}
function makeReport(result) {
  return {schema:'reveal-atlas-report/v1',beforeCount:result.beforeCount,afterCount:result.afterCount,totals:result.totals,
    dimensions:result.dimensions, tokens:result.rows.filter(r=>r.status!=='stable'||r.beforeWarnings.length||r.afterWarnings.length)
      .map(r=>({...r,fields:r.fields.filter(f=>f.status!=='stable')}))};
}
const RevealAtlas=Object.freeze({parse,snapshot,canonical,uid,compare,makeReport,MAX_BYTES,MAX_TOKENS});
if(typeof module!=='undefined' && module.exports)module.exports=RevealAtlas;
