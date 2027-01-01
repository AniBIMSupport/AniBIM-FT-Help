import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');process.chdir(root);
const run=(cmd,args)=>execFileSync(cmd,args,{stdio:'inherit',env:{...process.env,NODE_OPTIONS:'--max-old-space-size=6144'}});
const python=process.env.PYTHON || (process.platform==='win32'?'python':'python3');
const venv=path.join(root,'.ifc-build-env');
const py=path.join(venv,process.platform==='win32'?'Scripts/python.exe':'bin/python');
if(!fs.existsSync(py))run(python,['-m','venv',venv]);
run(py,['-m','pip','install','ifcopenshell==0.9.0.post1']);
const out=path.join(root,'dist'), temp=path.join(root,'.ifc-build-cache');
fs.rmSync(out,{recursive:true,force:true});fs.mkdirSync(out);fs.mkdirSync(temp,{recursive:true});
for(const name of fs.readdirSync(root))if(name.endsWith('.html')||['CNAME','_headers','downloads'].includes(name))fs.cpSync(name,path.join(out,name),{recursive:true});
fs.cpSync('assets',path.join(out,'assets'),{recursive:true,filter:src=>path.resolve(src)!==path.join(root,'assets','ifc')});
const vendor=path.join(out,'assets/vendor');fs.mkdirSync(vendor,{recursive:true});
const viewerPackage='node_modules/@xeokit/xeokit-bim-viewer/dist';
for(const n of ['xeokit-bim-viewer.es.js','xeokit-bim-viewer.css','messages.js'])fs.copyFileSync(path.join(viewerPackage,n),path.join(vendor,n));
fs.cpSync('node_modules/@fortawesome/fontawesome-free/css',path.join(vendor,'fontawesome/css'),{recursive:true});
fs.cpSync('node_modules/@fortawesome/fontawesome-free/webfonts',path.join(vendor,'fontawesome/webfonts'),{recursive:true});
const manifest=JSON.parse(fs.readFileSync('assets/ifc-manifest.json','utf8'));
const projects=path.join(out,'assets/bim-data/projects');fs.mkdirSync(projects,{recursive:true});
const reports=[];const index=[];
for(const [id,m] of Object.entries(manifest)){
 const project=path.join(projects,id), model=path.join(project,'models',id);fs.mkdirSync(model,{recursive:true});
 const glb=path.join(temp,id+'.glb'), meta=path.join(temp,id+'.json'), report=path.join(temp,id+'-report.json');
 run(py,['build/convert.py',`assets/ifc/${id}.ifc`,glb,meta,report]);
 const r=JSON.parse(fs.readFileSync(report,'utf8'));if(r.reinforcementCount<(m.rebarIds?.length||0))throw Error(`Reinforcement count mismatch: ${id}`);
 const xktFiles=[];
 if(!r.parts?.length)throw Error('No mesh parts: '+id);
 for(const part of r.parts){
  const partGLB=path.join(temp,part.name+'.glb'),partMeta=path.join(temp,part.name+'.json');
  const filename=r.parts.length===1?'geometry.xkt':part.name+'.xkt';
  const output=path.join(model,filename);
  run(process.execPath,['node_modules/@xeokit/xeokit-convert/convert2xkt.js','--source',partGLB,'--metamodel',partMeta,'--output',output,'--disabletextures','--log']);
  if(!fs.existsSync(output)||fs.statSync(output).size<100)throw Error('Missing XKT: '+part.name);
  const bytes=fs.statSync(output).size;
  if(bytes>25*1024*1024)throw Error(`XKT part exceeds Cloudflare Pages file limit: ${part.name} (${bytes} bytes)`);
  part.xktBytes=bytes;xktFiles.push(filename);
  fs.rmSync(partGLB);fs.rmSync(partMeta);
 }
 const modelEntry={id,name:m.en};
 if(xktFiles.length>1){modelEntry.manifest='manifest.json';fs.writeFileSync(path.join(model,'manifest.json'),JSON.stringify({xktFiles}));}
 fs.writeFileSync(path.join(project,'index.json'),JSON.stringify({id,name:m.en,models:[modelEntry],viewerConfigs:{backgroundColor:[.94,.95,.96],saoEnabled:false},viewerContent:{modelsLoaded:[id]},viewerState:{tabOpen:'classes',expandClassesTree:1}},null,2));
 const {sourceOriginMeters,...publicReport}=r;fs.writeFileSync(path.join(project,'geometry-report.json'),JSON.stringify(publicReport));index.push({id,name:m.en});reports.push(publicReport);
 console.log(`${id}: ${xktFiles.length} XKT file(s), ${r.parts.reduce((sum,p)=>sum+p.xktBytes,0)} bytes total`);
}
fs.writeFileSync(path.join(projects,'index.json'),JSON.stringify({projects:index}));
fs.writeFileSync(path.join(out,'assets/bim-data/conversion-report.json'),JSON.stringify(reports,null,2));
fs.writeFileSync(path.join(out,'_headers'),'/assets/bim-data/*\n  Cache-Control: public, max-age=86400\n');
console.log(`Built ${index.length} models. Run npm run test:viewer before publishing dist.`);
