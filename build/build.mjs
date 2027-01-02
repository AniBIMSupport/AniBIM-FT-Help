import fs from 'node:fs';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out=path.join(root,'dist');
fs.rmSync(out,{recursive:true,force:true});
fs.mkdirSync(out,{recursive:true});
const excluded=new Set(['assets/bim-viewer.js','assets/bim-viewer.css','assets/bim-data','assets/vendor']);
const filter=src=>{
 if(/\.(rfa|rft|rgt|rte|rvt)$/i.test(src))throw Error('Private Revit file must not be in public website assets: '+path.relative(root,src));
 const rel=path.relative(root,src).split(path.sep).join('/');
 return !excluded.has(rel)&&!/^README.*\.txt$/i.test(path.basename(src))&&!/PUT_INSTALLER_HERE\.txt$/i.test(path.basename(src));
};
for(const name of fs.readdirSync(root)){
 if(name.endsWith('.html')||['assets','downloads','drawings','CNAME','robots.txt','sitemap.xml','_redirects','_routes.json','404.html'].includes(name)){
   fs.cpSync(path.join(root,name),path.join(out,name),{recursive:true,filter});
 }
}
const manifest=JSON.parse(fs.readFileSync(path.join(out,'assets/ifc-manifest.json'),'utf8'));
for(const [id,entry] of Object.entries(manifest)){
 const filename=path.join(out,'assets/ifc',id+'.ifc');
 if(!fs.existsSync(filename)||fs.statSync(filename).size!==entry.size)throw Error('Missing or incomplete IFC: '+id);
 const raw=fs.readFileSync(filename);
 entry.hash=createHash('sha256').update(raw).update(JSON.stringify(entry.rebarIds||[])).digest('hex');
 const zipped=gzipSync(raw,{level:6});
 if(zipped.length<raw.length){fs.writeFileSync(filename+'.gz',zipped);entry.gzipSize=zipped.length;}
 console.log(`${id}: ${raw.length} bytes -> ${zipped.length} bytes (gzip)`);
}
fs.writeFileSync(path.join(out,'assets/ifc-manifest.json'),JSON.stringify(manifest));
for(const f of ['ifc-viewer.html','service.html','assets/ifc-viewer.js','assets/ifc-viewer.css','assets/model-browser.js','assets/drawings/manifest.json','families.html','assets/family-catalog-data.js']){
 if(!fs.existsSync(path.join(out,f)))throw Error('Missing website asset: '+f);
}
function checkSizes(dir){for(const ent of fs.readdirSync(dir,{withFileTypes:true})){const p=path.join(dir,ent.name);if(ent.isDirectory())checkSizes(p);else if(fs.statSync(p).size>25*1024*1024)throw Error('Cloudflare Pages asset exceeds 25 MiB: '+path.relative(out,p));}}
checkSizes(out);
const {familyEntries}=await import('../assets/family-catalog-data.js');
const {products}=await import('../assets/store-catalog.js');
if(products.some(p=>!Number.isInteger(p.amount)||p.amount<500))throw Error('Invalid family price');
const familyIds=new Set();
for(const f of familyEntries){
 if(!/^rfa-[0-9a-f]{32}$/.test(f.id)||familyIds.has(f.id)||!Number.isInteger(f.version)||f.version<2000||f.version>2099||!f.name||!f.familyCategory)throw Error('Invalid family catalogue entry');
 familyIds.add(f.id);
 if(f.image&&(!/^assets\/family-previews\/rfa-[0-9a-f]{32}-[0-9a-f]{12}\.webp$/.test(f.image)||!fs.existsSync(path.join(out,f.image))))throw Error('Missing or invalid family thumbnail: '+f.id);
}
console.log('Family catalogue: '+familyEntries.length+' published metadata records.');
console.log('Static site ready: '+Object.keys(manifest).length+' original IFC files. No geometry conversion required.');
