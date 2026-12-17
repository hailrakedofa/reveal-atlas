const {readFileSync,writeFileSync}=require('node:fs');
const {createHash}=require('node:crypto');
const {join}=require('node:path');
const root=join(__dirname,'..');
const src=name=>readFileSync(join(root,'src',name),'utf8').replaceAll('\r\n','\n');
const css=src('style.css'), js=['core.js','demo.js','app.js'].map(src).join('\n');
const hash=s=>createHash('sha256').update(s).digest('base64');
const markup=src('index.html').replace('@SCRIPT_HASH@',()=>hash(js)).replace('@STYLE_HASH@',()=>hash(css))
  .replace('/* @CSS@ */',()=>css).replace('/* @JS@ */',()=>js);
if(!markup.includes('class RawNum')||markup.includes('/* @JS@ */')) throw Error('Build template failed.');
writeFileSync(join(root,'Reveal-Atlas.html'),markup);
