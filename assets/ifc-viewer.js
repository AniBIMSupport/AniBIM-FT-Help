const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const params=new URLSearchParams(location.search), de=params.get('lang')==='de';
const t=(en,ger)=>de?ger:en;
document.documentElement.lang=de?'de':'en';
const words={all:t('Model','Modell'),ghost:t('Transparent','Transparent'),rebar:t('Reinforcement only','Nur Bewehrung'),front:t('Front','Vorne'),right:t('Right','Rechts'),top:t('Top','Oben'),iso:'ISO'};
$('#display-label').textContent=t('Display','Darstellung');$('#view-heading').textContent=t('View','Ansicht');$('#fit').textContent=t('Fit','Einpassen');$('#retry').textContent=t('Retry','Erneut versuchen');$('#help').textContent=t('Drag to orbit · Right drag to pan · Scroll/pinch to zoom','Ziehen: Drehen · Rechts ziehen: Verschieben · Scrollen/Pinch: Zoom');$('#full').title=t('Fullscreen','Vollbild');
$$('[data-mode]').forEach(b=>b.textContent=words[b.dataset.mode]);$$('[data-view]').forEach(b=>b.textContent=words[b.dataset.view]);
$('#retry').onclick=()=>location.reload();$('#full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch(e){$('#info').textContent=t('Fullscreen unavailable in this browser','Vollbild in diesem Browser nicht verfügbar')}};
const progress=(en,ger)=>$('#status-text').textContent=t(en,ger);
function fail(error){console.error(error);$('#status').hidden=false;$('#status .spinner').hidden=true;progress('Could not load the IFC model. Check your connection and WebGL support.','IFC-Modell konnte nicht geladen werden. Bitte Verbindung und WebGL prüfen.');$('#retry').hidden=false;$('#info').textContent=t('Model not loaded','Modell nicht geladen');}
// Optional bounded browser cache: exact rendered buffers, not simplified geometry.
const CACHE_MAX=24*1024*1024, CACHE_ENTRIES=3;
let dbPromise;
function cacheDB(){
 if(!dbPromise)dbPromise=new Promise(resolve=>{try{const req=indexedDB.open('anibim-ifc-mesh-v1',1);req.onupgradeneeded=()=>req.result.createObjectStore('models',{keyPath:'key'});req.onsuccess=()=>resolve(req.result);req.onerror=req.onblocked=()=>resolve(null);}catch{resolve(null);}});
 return dbPromise;
}
async function readCache(key){
 if(!key)return null;
 const db=await cacheDB();if(!db)return null;
 return new Promise(resolve=>{try{const req=db.transaction('models','readonly').objectStore('models').get(key);req.onsuccess=()=>resolve(req.result||null);req.onerror=()=>resolve(null);}catch{resolve(null);}});
}
async function saveCache(key,record){
 if(!key)return;const total=record.meshes.reduce((n,m)=>n+m.positions.byteLength+m.normals.byteLength+m.indices.byteLength,0);
 if(total>CACHE_MAX)return;
 const db=await cacheDB();if(!db)return;
 try{const tx=db.transaction('models','readwrite'),store=tx.objectStore('models'),req=store.getAllKeys();req.onsuccess=()=>{const keys=req.result.filter(k=>k!==key);while(keys.length>=CACHE_ENTRIES)store.delete(keys.shift());store.put({key,...record});};}catch{/* cache is optional */}
}
async function downloadIFC(model,entry){
 const url=`assets/ifc/${model}.ifc`,version=entry.hash?'?v='+entry.hash:'';
 if(entry.gzipSize&&typeof DecompressionStream==='function'){
  try{const r=await fetch(url+'.gz'+version);if(!r.ok)throw Error('Compressed IFC unavailable');const bytes=new Uint8Array(await r.arrayBuffer());
   if(bytes[0]===31&&bytes[1]===139){const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));const raw=new Uint8Array(await new Response(stream).arrayBuffer());if(raw.length!==entry.size)throw Error('IFC length mismatch');return raw;}
   if(bytes.length===entry.size&&new TextDecoder().decode(bytes.subarray(0,13)).startsWith('ISO-10303-21'))return bytes;
  }catch{/* older browser/server: fall back to original file */}
 }
 const r=await fetch(url+version);if(!r.ok)throw Error(`IFC HTTP ${r.status}`);const raw=new Uint8Array(await r.arrayBuffer());if(raw.length!==entry.size)throw Error('IFC length mismatch');return raw;
}
async function main(){
 const model=params.get('model')||'hall';
 if(!/^[a-z0-9]+$/.test(model))throw Error('Unknown model');
 const engine=Promise.all([import('three'),import('three/addons/controls/OrbitControls.js'),import('three/addons/utils/BufferGeometryUtils.js')]);engine.catch(()=>{});
 const manifest=await fetch('assets/ifc-manifest.json').then(r=>{if(!r.ok)throw Error('Manifest');return r.json()});
 if(!Object.hasOwn(manifest,model))throw Error('Unknown model');const entry=manifest[model];
 $('#model-name').textContent=de?entry.de:entry.en;document.title=`${$('#model-name').textContent} · AniBIM IFC`;
 progress('Loading 3D engine…','3D-Engine wird geladen…');
 const cacheKey=entry.hash?`${model}:web-ifc-0.0.77:mesh1:${entry.hash}`:null;
 const cached=await Promise.race([readCache(cacheKey),new Promise(resolve=>setTimeout(()=>resolve(null),300))]);
 const validCache=!!(cached&&Array.isArray(cached.meshes)&&cached.meshes.length&&cached.meshes.every(m=>m.positions instanceof Float32Array&&m.normals instanceof Float32Array&&ArrayBuffer.isView(m.indices)&&m.positions.length===m.normals.length&&m.indices.length>=3));
 // Fetch the original bytes while the WASM engine initializes; skip both on cache hits.
 const source=validCache?null:Promise.all([downloadIFC(model,entry),import('web-ifc').then(async IFC=>{const api=new IFC.IfcAPI();api.SetWasmPath('https://cdn.jsdelivr.net/npm/web-ifc@0.0.77/',true);await api.Init(undefined,true);return {IFC,api};})]);source?.catch(()=>{});
 const [THREE,{OrbitControls},{mergeGeometries}]=await engine;
 const viewport=$('#viewport'),scene=new THREE.Scene();scene.background=new THREE.Color(0xeff1f2);
 const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.75));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.setClearColor(0xeff1f2);viewport.prepend(renderer.domElement);
 renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();fail(new Error('WebGL context lost'))});
 const camera=new THREE.OrthographicCamera(-1,1,1,-1,.001,1e6);camera.position.set(4,3,4);
 const controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=false;controls.screenSpacePanning=true;
 scene.add(new THREE.HemisphereLight(0xffffff,0x8c9399,2.0));const key=new THREE.DirectionalLight(0xffffff,2.3);key.position.set(3,6,5);scene.add(key);const fill=new THREE.DirectionalLight(0xffffff,.9);fill.position.set(-4,2,-3);scene.add(fill);
 const group=new THREE.Group();scene.add(group);const render=()=>renderer.render(scene,camera);controls.addEventListener('change',render);
 let span=1;const size=()=>{const w=Math.max(1,viewport.clientWidth),h=Math.max(1,viewport.clientHeight),a=w/h;renderer.setSize(w,h,false);const half=span/Math.min(a,1);camera.left=-half*a;camera.right=half*a;camera.top=half;camera.bottom=-half;camera.updateProjectionMatrix();render()};new ResizeObserver(size).observe(viewport);size();
 let elementCount=0,triangleCount=0,renderedRebar=false;const records=[];
 function addMesh(g,color,isRebar,mat){
  mat=mat||new THREE.MeshStandardMaterial({color:new THREE.Color().setRGB(color[0],color[1],color[2],THREE.SRGBColorSpace),roughness:.72,metalness:0,side:THREE.DoubleSide,opacity:color[3],transparent:color[3]<.999,depthWrite:color[3]>=.999});
  const mesh=new THREE.Mesh(g,mat);mesh.userData={isRebar,alpha:color[3],originalColor:mat.color.clone()};group.add(mesh);if(isRebar)renderedRebar=true;
 }
 if(validCache){
  progress('Restoring cached model…','Gespeichertes Modell wird geladen…');elementCount=cached.elementCount;triangleCount=cached.triangleCount;
  for(const m of cached.meshes){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(m.positions,3));g.setAttribute('normal',new THREE.BufferAttribute(m.normals,3));g.setIndex(new THREE.BufferAttribute(m.indices,1));addMesh(g,m.color,m.isRebar);}
 }else{
 progress('Downloading IFC and preparing engine…','IFC und 3D-Engine werden geladen…');const [data,{IFC,api}]=await source;
 progress('Processing original IFC geometry…','Original-IFC-Geometrie wird verarbeitet…');await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
 const modelID=api.OpenModel(data,{COORDINATE_TO_ORIGIN:true});if(modelID<0)throw Error('OpenModel failed');
 const rebarIDs=new Set(entry.rebarIds||[]);const buckets=new Map();
 try{
  for(const type of [IFC.IFCREINFORCINGBAR,IFC.IFCREINFORCINGMESH,IFC.IFCTENDON,IFC.IFCTENDONANCHOR]){if(!Number.isInteger(type))continue;const ids=api.GetLineIDsWithType(modelID,type);for(let i=0;i<ids.size();i++)rebarIDs.add(ids.get(i));}
  api.StreamAllMeshes(modelID,flat=>{
   let accepted=false;const isRebar=rebarIDs.has(flat.expressID);
   for(let i=0;i<flat.geometries.size();i++){
    const p=flat.geometries.get(i),g=api.GetGeometry(modelID,p.geometryExpressID);let verts,indices;
    try{verts=new Float32Array(api.GetVertexArray(g.GetVertexData(),g.GetVertexDataSize()));indices=new Uint32Array(api.GetIndexArray(g.GetIndexData(),g.GetIndexDataSize()));}finally{g.delete?.();}
    if(verts.length<18||indices.length<3)continue;
    const geometry=new THREE.BufferGeometry();const attr=new THREE.InterleavedBuffer(verts,6);geometry.setAttribute('position',new THREE.InterleavedBufferAttribute(attr,3,0));geometry.setAttribute('normal',new THREE.InterleavedBufferAttribute(attr,3,3));geometry.setIndex(new THREE.BufferAttribute(indices,1));
    // Bake full IFC placement matrix (including mapped geometry and model transforms).
    geometry.applyMatrix4(new THREE.Matrix4().fromArray(p.flatTransformation));
    // Pack both attributes in one pass after the original placement transform.
    const positions=new Float32Array(verts.length/2),normals=new Float32Array(verts.length/2);
    for(let j=0,k=0;j<verts.length;j+=6,k+=3){positions[k]=verts[j];positions[k+1]=verts[j+1];positions[k+2]=verts[j+2];normals[k]=verts[j+3];normals[k+1]=verts[j+4];normals[k+2]=verts[j+5];}
    geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));geometry.setAttribute('normal',new THREE.BufferAttribute(normals,3));
    const color=[p.color.x,p.color.y,p.color.z,p.color.w].map((v,i)=>Number.isFinite(v)?Math.max(0,Math.min(1,v)):i===3?1:.75);const bucketKey=`${isRebar?'r':'m'}:${color.map(v=>v.toFixed(4)).join(',')}`;
    if(!buckets.has(bucketKey))buckets.set(bucketKey,{isRebar,color,geometries:[]});buckets.get(bucketKey).geometries.push(geometry);triangleCount+=indices.length/3;accepted=true;
   }
   if(accepted)elementCount++;
  });
 }finally{api.CloseModel(modelID)}
 for(const bucket of buckets.values()){
  const {color,isRebar,geometries}=bucket;const mat=new THREE.MeshStandardMaterial({color:new THREE.Color().setRGB(color[0],color[1],color[2],THREE.SRGBColorSpace),roughness:.72,metalness:0,side:THREE.DoubleSide,opacity:color[3],transparent:color[3]<.999,depthWrite:color[3]>=.999});
  // Group by colour/type to reduce draw calls. Fall back to individual geometry if a merge fails.
  const merged=geometries.length===1?geometries[0]:mergeGeometries(geometries,false);const display=merged?[merged]:geometries;
  if(merged&&geometries.length>1)geometries.forEach(g=>g.dispose());
  for(const g of display){addMesh(g,color,isRebar,mat);records.push({color,isRebar,positions:g.attributes.position.array,normals:g.attributes.normal.array,indices:g.index.array});}
 }
 }
 if(!group.children.length)throw Error('No renderable IFC geometry');
 const bounds=new THREE.Box3().setFromObject(group);if(bounds.isEmpty())throw Error('Empty IFC bounds');const center=bounds.getCenter(new THREE.Vector3());const dimensions=bounds.getSize(new THREE.Vector3());const radius=Math.max(dimensions.length()*.5,.001);group.position.sub(center);span=radius*1.15;
 camera.near=Math.max(radius*.00005,.00001);camera.far=radius*100;controls.minZoom=.08;controls.maxZoom=80;controls.target.set(0,0,0);
 function fit(view='iso'){const dir={iso:[1,.75,1],front:[0,0,1],right:[1,0,0],top:[0,1,0]}[view]||[1,.75,1];camera.up.set(0,1,0);if(view==='top')camera.up.set(0,0,-1);camera.position.copy(new THREE.Vector3(...dir).normalize().multiplyScalar(radius*3));camera.zoom=1;controls.target.set(0,0,0);camera.lookAt(controls.target);controls.update();size();$('#view-label').textContent=words[view]||'ISO';}
 // OrbitControls assumes Y up; use a nearly vertical standard-up top view.
 function changeView(view){if(view!=='top'){fit(view);return}camera.up.set(0,1,0);camera.position.set(0,radius*3,radius*.0001);camera.zoom=1;controls.target.set(0,0,0);controls.update();size();$('#view-label').textContent=words.top;}
 function mode(value){if(value==='rebar'&&!renderedRebar)value='all';group.children.forEach(mesh=>{const {isRebar,alpha,originalColor}=mesh.userData;mesh.visible=value!=='rebar'||isRebar;const m=mesh.material;if(isRebar&&value!=='all'){m.color.set(0xc45c22);m.opacity=1;m.transparent=false;m.depthWrite=true;}else{m.color.copy(originalColor);m.opacity=value==='ghost'&&!isRebar?Math.min(alpha,.13):alpha;m.transparent=m.opacity<.999;m.depthWrite=!m.transparent;}m.needsUpdate=true;});$$('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===value)));$('#legend').textContent=value==='all'?t('Original IFC colours','Original-IFC-Farben'):t('Orange: exported reinforcement','Orange: exportierte Bewehrung');render();}
 $$('[data-view]').forEach(b=>{b.disabled=false;b.onclick=()=>changeView(b.dataset.view)});$$('[data-mode]').forEach(b=>{b.disabled=b.dataset.mode!=='all'&&!renderedRebar;b.onclick=()=>mode(b.dataset.mode)});$('#fit').disabled=false;$('#fit').onclick=()=>fit('iso');for(const [id,factor] of [['#zoom-in',1.25],['#zoom-out',.8]]){$(id).disabled=false;$(id).onclick=()=>{camera.zoom=Math.min(80,Math.max(.08,camera.zoom*factor));camera.updateProjectionMatrix();render()};}
 $('#info').textContent=`${elementCount.toLocaleString()} ${t('elements','Elemente')} · ${Math.round(triangleCount).toLocaleString()} ${t('triangles','Dreiecke')}`;$('#view-label').hidden=false;$('#legend').hidden=false;fit();mode(['ghost','rebar'].includes(params.get('mode'))&&renderedRebar?params.get('mode'):'all');$('#status').hidden=true;render();
 if(!validCache&&records.length)requestAnimationFrame(()=>{saveCache(cacheKey,{elementCount,triangleCount,meshes:records}).catch(()=>{});});
 window.addEventListener('pagehide',()=>{controls.dispose();group.children.forEach(m=>{m.geometry.dispose();m.material.dispose()});renderer.dispose();renderer.forceContextLoss();},{once:true});
}
main().catch(fail);
