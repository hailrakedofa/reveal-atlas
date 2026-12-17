/* Entirely fictional collection, no outside media or token data. */
function demoSnapshots() {
  const classes=['Aster','Lupine','Iris','Clover','Indigo','Cosmos','Sage','Verbena'];
  const orbit=['Near orbit','Outer belt','Lunar highlands','Far orbit'];
  const light=['Ivory','Coral','Lilac','Mint'];
  const base=Array.from({length:32},(_,i)=>({
    id:String(101+i),name:classes[i%8]+' '+String(101+i),image:'ipfs://demo-herbarium/art-'+String(101+i)+'.png',
    attributes:[
      {trait_type:'Orbit',value:orbit[i%4]},
      {trait_type:'Specimen',value:classes[i%8]},
      {trait_type:'Light',value:light[i%4]},
      {trait_type:'Edition',value:i%4===0?'First growth':'Second growth'},
      {trait_type:'Signal',value:10+i%5}
    ]
  }));
  const next=JSON.parse(JSON.stringify(base));
  const trait=(i,n)=> next[i].attributes.find(x=>x.trait_type===n);
  for(const i of [2,3,6,10,15,21,23])trait(i,'Orbit').value='Far orbit';
  for(const i of [0,2,4,6,7,11,14,22,24])trait(i,'Light').value='Ultraviolet';
  for(const i of [2,8,15,23,25])trait(i,'Signal').value+=3;
  for(const i of [2,15,23])next[i].image='ipfs://demo-herbarium/reveal-'+next[i].id+'.png';
  for(const i of [3,11,29])next[i].attributes=next[i].attributes.filter(x=>x.trait_type!=='Edition');
  for(const i of [2,7,11,14,22])next[i].attributes.push({trait_type:'Finish',value:i%2?'Halo':'Bloom'});
  next[18].attributes.push({trait_type:'Light',value:'Amber'});
  next[19].attributes.push({value:'Missing trait type'});
  next.splice(29,2);
  next.push({id:'133',name:'Calendula 133',image:'ipfs://demo-herbarium/reveal-133.png',
    attributes:[{trait_type:'Specimen',value:'Calendula'},{trait_type:'Orbit',value:'Outer belt'},{trait_type:'Light',value:'Amber'},{trait_type:'Signal',value:12}]});
  next.push({id:'134',name:'Lotus 134',image:'ipfs://demo-herbarium/reveal-134.png',
    attributes:[{trait_type:'Specimen',value:'Lotus'},{trait_type:'Orbit',value:'Far orbit'},{trait_type:'Finish',value:'Halo'}]});
  return [JSON.stringify({tokens:base},null,2),JSON.stringify({tokens:next},null,2)];
}
