const $=id=>document.getElementById(id),q=new URLSearchParams(location.search),de=q.get('lang')==='de',t=(en,ger)=>de?ger:en;
const status=$('status'),notice=$('notice');let bim,ids=[],bars=[],other=[];document.documentElement.lang=de?'de':'en';
const labels={all:t('Complete model','Gesamtmodell'),rebar:t('Reinforcement only','Nur Bewehrung'),xray:t('Transparent structure','Tragwerk transparent'),fit:t('Fit view','Einpassen'),tree:t('Model tree','Modellbaum')};for(const [id,label] of Object.entries(labels))$(id).textContent=label;
function error(e){console.error(e);status.hidden=false;status.classList.add('error');status.textContent=t('Viewer could not load. '+e.message,'Viewer konnte nicht geladen werden. '+e.message);document.body.dataset.viewerState='error';notice.textContent=t('Model not verified.','Modell nicht verifiziert.');}
function mode(which){if(!bim||!ids.length)return;const isRebar=which==='rebar',xray=which==='xray';if((isRebar||xray)&&!bars.length)return;bim.setAllObjectsSelected(false);bim.setAllObjectsXRayed(false);bim.setAllObjectsVisible(true);if(isRebar)bim.setObjectsVisible(other,false);if(xray)bim.setObjectsXRayed(other,true);for(const id of ['all','rebar','xray'])$(id).setAttribute('aria-pressed',String(id===which));document.body.dataset.visibilityMode=which;notice.textContent=isRebar?t(`${bars.length} reinforcing objects isolated`,`${bars.length} Bewehrungsobjekte isoliert`):xray?t('Reinforcement visible through structure','Bewehrung im transparenten Tragwerk sichtbar'):t(`${ids.length} IFC-derived objects`,`${ids.length} IFC-Objekte`);}
for(const id of ['all','rebar','xray'])$(id).onclick=()=>mode(id);$('fit').onclick=()=>{if(document.body.dataset.visibilityMode==='rebar')bim.viewFitObjects(bars);else bim.viewFitAll();};
const setTree=visible=>{$('myExplorer').classList.toggle('active',visible);$('tree').setAttribute('aria-expanded',String(visible));};setTree(innerWidth>650);$('tree').onclick=()=>setTree(!$('myExplorer').classList.contains('active'));$('full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{notice.textContent=t('Use Open viewer for a larger view.','Viewer separat öffnen.')}};
async function json(url){const r=await fetch(url);if(!r.ok)throw Error('Missing '+url);return r.json();}
async function main(){
 const manifest=await json('assets/ifc-manifest.json'),id=q.get('model')||'hall';if(!Object.hasOwn(manifest,id))throw Error('Unknown model');$('model-name').textContent=de?manifest[id].de:manifest[id].en;
 const report=await json(`assets/bim-data/projects/${id}/geometry-report.json`);
 const {BIMViewer,Server}=await import('./vendor/xeokit-bim-viewer.es.js');
 bim=new BIMViewer(new Server({dataDir:'./assets/bim-data'}),{canvasElement:$('myCanvas'),explorerElement:$('myExplorer'),toolbarElement:$('myToolbar'),navCubeCanvasElement:$('myNavCubeCanvas'),busyModelBackdropElement:$('busy'),enableMeasurements:true,enableEditModels:false});
 // Use the existing viewer's native UI and camera control, not a custom 3D renderer.
 await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Project loading timed out')),90000);bim.loadProject(id,()=>{clearTimeout(timer);resolve();},e=>{clearTimeout(timer);reject(new Error(String(e)));});});
 // A project callback may precede the initial XKT model's loaded event.
 await new Promise((resolve,reject)=>{const started=performance.now();const poll=()=>{if(bim.isModelLoaded(id)&&Object.keys(bim.viewer.scene.objects).length)resolve();else if(performance.now()-started>90000)reject(Error('Geometry loading timed out'));else setTimeout(poll,150);};poll();});
 const scene=bim.viewer.scene,meta=bim.viewer.metaScene.metaObjects;ids=Object.keys(scene.objects);
 const expected=new Set(report.reinforcementGuids),geometry=new Set(report.geometryGuids),actual=new Set();
 const guidOf=oid=>{const m=meta[oid],candidates=[oid,m?.originalSystemId,m?.id,oid.split('#').at(-1)];return candidates.find(x=>geometry.has(x));};
 for(const oid of ids){const guid=guidOf(oid);if(guid)actual.add(guid);if(expected.has(guid))bars.push(oid);else other.push(oid);}
 const missing=[...geometry].filter(x=>!actual.has(x));if(missing.length)throw Error(`${missing.length} IFC objects missing from converted viewer`);
 const found=new Set(bars.map(guidOf));if(found.size!==expected.size)throw Error('Reinforcement identification mismatch');
 $('all').disabled=false;$('fit').disabled=false;$('rebar').disabled=!bars.length;$('xray').disabled=!bars.length;
 if(!bars.length)$('rebar').title=t('No reinforcing objects in this IFC','Keine Bewehrung in dieser IFC');
 status.hidden=true;document.body.dataset.viewerState='ready';mode(q.get('mode')==='rebar'&&bars.length?'rebar':'all');if(q.get('mode')==='rebar'&&bars.length)bim.viewFitObjects(bars);else bim.viewFitAll();
 // Local browser acceptance test reads rendered scene state; no private data leaves the page.
 window.anibimViewerCheck=()=>({count:ids.length,barCount:bars.length,expectedBarCount:expected.size,visible:ids.filter(i=>scene.objects[i].visible).length,visibleBars:bars.filter(i=>scene.objects[i].visible).length,visibleOther:other.filter(i=>scene.objects[i].visible).length,xrayedOther:other.filter(i=>scene.objects[i].xrayed).length,eye:Array.from(bim.viewer.camera.eye),look:Array.from(bim.viewer.camera.look),canvas:!!$('myCanvas').getContext('webgl2')||!!$('myCanvas').getContext('webgl')});
}
main().catch(error);window.addEventListener('pagehide',()=>{try{bim?.destroy()}catch{}});
