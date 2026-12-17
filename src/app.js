(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const label = {changed:'Changed',added:'Added',removed:'Removed',stable:'Unchanged'};
  const order = ['changed','added','removed','stable'];
  const matrixLabels={changed:'Change',added:'Add',removed:'Remove',stable:'Same'};
  const mark = {changed:'◈',added:'+',removed:'−',stable:'·'};
  const expl = {changed:'Present in both, metadata differs',added:'Only in the after snapshot',removed:'Only in the before snapshot',stable:'Matched, no differences'};
  const fmt = new Intl.NumberFormat('en');
  const tokenCount = n => fmt.format(n)+' '+(n===1?'token':'tokens');
  const initial = demoSnapshots();
  const S = {out:null,demo:true,source:[],names:[],status:'',cell:null,limit:14,matrixLimit:10};
  const pending = [0,0], names = ['', ''];
  const sides = ['before','after'];
  let announceSignal = 0;
  function el(tag, cls, value) {
    const n=document.createElement(tag);
    if(cls)n.className=cls;
    if(value!==undefined)n.textContent=value;
    return n;
  }
  const b=(cls,value)=>{const n=el('button',cls,value);n.type='button';return n;};
  const scopeVal=()=> $('scope').value;
  function announce(value) {
    clearTimeout(announceSignal);
    $('notice').textContent='';
    announceSignal=setTimeout(()=> { $('notice').textContent=value; },40);
  }
  function save(result,raw,fileNames,isDemo) {
    S.out=result;S.source=raw;S.names=fileNames;S.demo=isDemo;
    S.limit=14;S.matrixLimit=10;S.status='';S.cell=null;
    $('query').value='';$('warningsOnly').checked=false;$('scope').value='all';
    for(const [i,side] of sides.entries()) {
      $(side+'Name').textContent=fileNames[i];
      $(side+'Count').textContent=tokenCount(result[side+'Count']);
    }
    $('sampleBadge').textContent=isDemo?'Sample data':'Local snapshots';
    $('export').disabled=false;
    renderSummary();renderMatrix();renderLedger();
    announce('Compared '+result.beforeCount+' before and '+result.afterCount+' after tokens.');
  }
  function setDemo(){save(RevealAtlas.compare(...initial),initial,['Herbarium · Before','Herbarium · Reveal'],true);}
  function setStatus(n) {
    S.status=S.status===n?'':n;S.cell=null;S.limit=14;
    syncSummary();syncMatrix();renderLedger(true);
  }
  function syncSummary() {
    for(const node of $('summary').children)node.setAttribute('aria-pressed', String(S.status===node.dataset.status));
  }
  function renderSummary() {
    $('summary').replaceChildren(...order.map(s=>{
      const btn=b('metric');btn.dataset.status=s;
      const title=el('span','metric-name');
      const icon=el('i','',mark[s]);icon.setAttribute('aria-hidden','true');
      title.append(icon,label[s]);const count=el('strong','',fmt.format(S.out.totals[s]));
      btn.append(title,count,el('small','',expl[s]));
      btn.addEventListener('click',()=>setStatus(s));return btn;
    }));
    syncSummary();
  }
  function setCell(d,s) {
    S.cell=S.cell?.dimension===d.dimension&&S.cell.status===s?null:{dimension:d.dimension,name:d.name,kind:d.kind,status:s};
    S.status='';S.limit=14;syncSummary();syncMatrix();renderLedger(true);
  }
  function syncMatrix() {
    for(const n of $('matrix').querySelectorAll('.mat-cell')) n.setAttribute('aria-pressed',String(S.cell?.dimension===n.dataset.dimension&&S.cell.status===n.dataset.status));
    $('clearMatrix').hidden=!S.cell;
  }
  function renderMatrix() {
    const sc=scopeVal();
    const ds=S.out.dimensions.filter(d=>sc==='all'||d.kind===sc);
    $('matrixCount').textContent=ds.length+' dimensions';
    const panel=$('matrix');
    if(!ds.length)panel.replaceChildren(el('p','empty','No metadata fields for this view.'));
    else {
      const root=el('div','matrix-scroll');
      const head=el('div','matrix-grid');
      head.append(el('div','mat-col','Dimension'));
      for(const s of order) {
        const c=el('div','mat-col',matrixLabels[s]);
        c.dataset.status=s;head.append(c);
      }
      root.append(head);
      for(const d of ds.slice(0,S.matrixLimit)){
        const row=el('div','matrix-grid'), name=el('div','mat-label',d.name||'(empty key)');
        name.append(el('small','',d.kind)); row.append(name);
        const sum=order.reduce((n,s)=>n+d[s],0);
        for(const s of order){
          const count=d[s], n=b('mat-cell',fmt.format(count));
          n.dataset.status=s;n.dataset.dimension=d.dimension;
          n.setAttribute('aria-label',d.kind+' '+(d.name||'(empty key)')+': '+label[s].toLowerCase()+', '+tokenCount(count));
          if(count) {
            const meter=el('meter');meter.min=0;meter.max=sum;meter.value=count;meter.setAttribute('aria-hidden','true');n.append(meter);
            n.addEventListener('click',()=>setCell(d,s));
          } else n.disabled=true;
          row.append(n);
        }
        root.append(row);
      }
      panel.replaceChildren(root);
    }
    $('matrixMore').hidden=ds.length<=S.matrixLimit;
    syncMatrix();
  }
  function hasWarning(t) {return t.beforeWarnings.length||t.afterWarnings.length;}
  function filtered() {
    const q=$('query').value.toLowerCase().trim().replace(/^#/,'');
    let converted='';
    if(q.startsWith('0x')){try{converted=RevealAtlas.uid(q);}catch{}}
    const warns=$('warningsOnly').checked;
    return S.out.rows.filter(r=>(!S.status||S.status===r.status)&&(!S.cell||r.fields.some(f=>f.dimension===S.cell.dimension&&f.status===S.cell.status))&&
      (!warns||hasWarning(r))&&(!q||r.id.includes(q)||r.id===converted||r.name.toLowerCase().includes(q))).sort((a,c)=>order.indexOf(a.status)-order.indexOf(c.status));
  }
  function renderLedger(talk=false) {
    const out=filtered(), term=$('query').value.trim(), warns=$('warningsOnly').checked;
    $('ledgerCount').textContent=tokenCount(out.length);
    $('ledgerFilter').textContent=S.cell?S.cell.kind+' '+S.cell.name+' · '+label[S.cell.status]:S.status?label[S.status]+' tokens':'';
    $('clearAll').hidden=!(S.status||S.cell||term||warns);
    $('tokensMore').hidden=out.length<=S.limit;
    drawSignature(out);
    if(!out.length)$('tokens').replaceChildren(el('p','empty','No tokens match these filters.'));
    else $('tokens').replaceChildren(...out.slice(0,S.limit).map(t=>{
      const n=b('token');n.dataset.status=t.status;n.dataset.id=t.id;
      const id=el('span','token-id','#'+t.id), title=el('span','token-name',t.name||'Unnamed token'), st=el('span','token-state',label[t.status]+' ›');
      if(hasWarning(t)) title.append(el('small','warn','Metadata warning'));
      n.append(id,title,st);
      n.addEventListener('click',()=>showDetail(t));
      return n;
    }));
    if(talk)announce(out.length+' matching tokens.');
  }
  function drawSignature(visible) {
    const field=$('orbitTokens'), chosen=new Set(visible.map(r=>r.id));
    const colors={changed:'#f0ce94',added:'#b0e5c8',removed:'#f0aea6',stable:'#b7a3e8'};
    const rows=S.out.rows, count=Math.min(96,rows.length);
    const dots=[];
    for(let i=0;i<count;i++){
      const r=rows[Math.floor(i*rows.length/count)];
      const theta=2*Math.PI*i/count, ring=i%3;
      const px=253+Math.cos(theta)*(114+ring*12), py=129+Math.sin(theta)*(58+ring*8);
      const rotate=Math.PI/12;
      const x=253+(px-253)*Math.cos(rotate)-(py-129)*Math.sin(rotate);
      const y=129+(px-253)*Math.sin(rotate)+(py-129)*Math.cos(rotate);
      const node=document.createElementNS('http://www.w3.org/2000/svg',r.status==='changed'?'rect':'circle');
      if(r.status==='changed'){
        node.setAttribute('x',x-2.3);node.setAttribute('y',y-2.3);node.setAttribute('width',4.6);node.setAttribute('height',4.6);
        node.setAttribute('transform','rotate(45 '+x+' '+y+')');
      }else{
        node.setAttribute('cx',x);node.setAttribute('cy',y);node.setAttribute('r',r.status==='stable'?1.8:3.0);
      }
      node.setAttribute('fill',colors[r.status]);
      node.setAttribute('opacity',chosen.has(r.id)?'1':'0.22');
      dots.push(node);
    }
    field.replaceChildren(...dots);
    $('mapCaption').textContent=(visible.length===rows.length?tokenCount(rows.length).toUpperCase():visible.length+' OF '+rows.length+' IN VIEW')+(rows.length>96?' · SAMPLED':' · BEFORE → AFTER');
  }
  function detailField(f) {
    const row=el('div','detail-card');row.dataset.status=f.status;
    row.append(el('span','field-status',f.kind+' '+label[f.status]),el('strong','',f.name||'(empty field name)'));
    const vals=el('div','values');
    for(const side of sides){
      const d=el('div');
      d.append(el('small','',side==='before'?'Before':'After'),el('pre','',f[side]??'Not present'));
      vals.append(d);
    }
    row.append(vals);return row;
  }
  function showDetail(t) {
    $('detail-title').textContent=t.name||'Unnamed token';
    $('detailKey').textContent='TOKEN #'+t.id+' / '+label[t.status].toUpperCase();
    const area=$('detailContents');
    const mainFields=t.fields.filter(f=>f.status!=='stable'||S.cell?.dimension===f.dimension);
    const unchanged=t.fields.filter(f=>f.status==='stable'&&!mainFields.includes(f));
    const perspective=t.status==='stable'?'No compared data changed.':'Before and after values for each difference.';
    area.replaceChildren(el('p','detail-summary',perspective));
    for(const side of sides) {
      const warnings=t[side+'Warnings'];
      if(warnings.length) {
        const ls=el('ul','warnlist');
        for(const w of warnings)ls.append(el('li','',(side==='before'?'Before: ':'After: ')+w));
        area.append(ls);
      }
    }
    area.append(...mainFields.map(detailField));
    if(unchanged.length) {
      const expand=el('details','detail-card'), title=el('summary','',unchanged.length+' unchanged '+(unchanged.length===1?'field':'fields'));
      expand.append(title,...unchanged.map(detailField));area.append(expand);
    }
    $('detail').scrollTop=0;$('detail').showModal();
  }
  function setInputs(raw,ns=['','']) {
    for(const [i,side] of sides.entries()){
      pending[i]++;$(side).value=raw[i];names[i]=ns[i];
      $(side+'File').value='';$(side+'Label').textContent=names[i];
    }
    error('');
  }
  function error(msg,side) {
    const node=$('inputError');node.hidden=!msg;node.textContent=msg;
    for(const x of sides){$(x).removeAttribute('aria-invalid');$(x).removeAttribute('aria-describedby');}
    if(msg&&side){$(side).setAttribute('aria-invalid','true');$(side).setAttribute('aria-describedby','inputError');}
  }
  for(const [i,side] of sides.entries()) {
    $(side).addEventListener('input',()=>{pending[i]++;names[i]='';$(side+'Label').textContent='';$(side+'File').value='';error('');});
    $(side+'File').addEventListener('change', async ev=>{
      const f=ev.target.files[0];if(!f)return;
      const run=++pending[i];
      $(side).value='';names[i]='';$(side+'Label').textContent='Reading '+f.name+'…';
      if(f.size>RevealAtlas.MAX_BYTES){$(side+'Label').textContent='';error('That file exceeds 4 MiB.',side);return;}
      try{
        const buf=await f.arrayBuffer();
        const data=new TextDecoder('utf-8',{fatal:true}).decode(buf);
        if(run!==pending[i])return;
        $(side).value=data; names[i]=f.name;$(side+'Label').textContent=f.name;error('');
      }catch{if(run===pending[i]){$(side+'Label').textContent='';error('That file was not readable as UTF-8 JSON.',side);}}
    });
  }
  $('load').addEventListener('click',()=>{
    setInputs(S.demo?['','']:S.source,S.demo?['','']:S.names);$('loader').showModal();$('before').focus();
  });
  $('fillDemo').addEventListener('click',()=>setInputs(initial,['Herbarium · Before','Herbarium · Reveal']));
  $('demo').addEventListener('click',setDemo);
  $('help').addEventListener('click',()=> $('guide').showModal());
  for(const btn of document.querySelectorAll('[data-close]'))btn.addEventListener('click',()=>$(btn.dataset.close).close());
  $('apply').addEventListener('click',()=>{
    const raw=sides.map(x=>$(x).value);
    try{
      const result=RevealAtlas.compare(...raw);
      const isDemo=raw.every((x,i)=>x===initial[i]);
      save(result,raw,[names[0]||'Before snapshot',names[1]||'After snapshot'],isDemo);
      $('loader').close();
    }catch(e){
      const side=e.message.startsWith('Before:')?'before':'after';error(e.message,side);$(side).focus();
    }
  });
  $('scope').addEventListener('change',()=>{S.matrixLimit=10;if(S.cell&&scopeVal()!=='all'&&S.cell.kind!==scopeVal()){S.cell=null;S.limit=14;renderLedger(true);}renderMatrix();});
  $('clearMatrix').addEventListener('click',()=>{S.cell=null;S.limit=14;syncMatrix();renderLedger(true);$('scope').focus();});
  $('matrixMore').addEventListener('click',()=>{
    const prev=S.matrixLimit;S.matrixLimit+=10;renderMatrix();
    const row=$('matrix').querySelectorAll('.matrix-grid')[prev+1];
    if($('matrixMore').hidden)row?.querySelector('button:not(:disabled)')?.focus();
  });
  $('tokensMore').addEventListener('click',()=>{const prev=S.limit;S.limit+=14;renderLedger();$('tokens').children[prev]?.focus();});
  for(const id of ['query','warningsOnly'])$(id).addEventListener(id==='query'?'input':'change',()=>{S.limit=14;renderLedger(true);});
  $('clearAll').addEventListener('click',()=>{S.status='';S.cell=null;S.limit=14;$('query').value='';$('warningsOnly').checked=false;syncSummary();syncMatrix();renderLedger(true);$('query').focus();});
  $('export').addEventListener('click',()=>{
    const data=JSON.stringify(RevealAtlas.makeReport(S.out),null,2)+'\n', url=URL.createObjectURL(new Blob([data],{type:'application/json'}));
    const a=el('a');a.href=url;a.download='Reveal-Atlas-report.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
    announce('Full comparison report downloaded as JSON.');
  });
  setDemo();
})();
