const $=id=>document.getElementById(id),q=new URLSearchParams(location.search),de=q.get('lang')==='de',t=(en,ger)=>de?ger:en;
const origin='https://embed.ifclite.com',frame=$('viewer');let url,timer;
document.documentElement.lang=de?'de':'en';$('standalone').textContent=t('Open standalone ↗','Separat öffnen ↗');$('full').title=t('Full screen','Vollbild');$('retry').textContent=t('Retry','Erneut versuchen');
const setNotice=(en,ger)=>$('notice').textContent=t(en,ger);
$('full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch(e){setNotice('Use Open standalone for a larger viewer.','Für eine größere Ansicht separat öffnen.')}};
$('retry').onclick=()=>location.reload();
function error(en,ger){clearTimeout(timer);$('status').hidden=true;$('retry').hidden=false;setNotice(en,ger)}
window.addEventListener('message',event=>{if(event.origin!==origin||event.source!==frame.contentWindow)return;const m=event.data;if(!m||m.source!=='ifc-lite-embed'||m.version!=='1.0')return;if(m.type==='READY'){frame.contentWindow.postMessage({source:'ifc-lite-embed',version:'1.0',type:'INIT',data:{}},origin);$('status').hidden=true;setNotice('IFClite · Loading original IFC…','IFClite · Original-IFC wird geladen…');}else if(m.type==='MODEL_LOADED'){clearTimeout(timer);$('status').hidden=true;setNotice('IFClite · Original IFC · Model geometry received','IFClite · Original-IFC · Modellgeometrie empfangen');}else if(m.type==='MODEL_ERROR'){error('Model could not load. Try standalone or Retry.','Modell konnte nicht geladen werden. Separat öffnen oder erneut versuchen.');}});
async function main(){
 $('status').textContent=t('Preparing IFC model…','IFC-Modell wird vorbereitet…');
 const res=await fetch('assets/ifc-manifest.json');if(!res.ok)throw Error('Manifest');const manifest=await res.json(),id=q.get('model')||'hall';if(!Object.hasOwn(manifest,id))throw Error('Unknown model');const model=manifest[id];
 $('model-name').textContent=de?model.de:model.en;document.title=`${$('model-name').textContent} · AniBIM / IFClite`;
 const modelUrl=new URL(`assets/ifc/${id}.ifc`,location.href);if(!['http:','https:'].includes(modelUrl.protocol))throw Error('HTTP required');
 url=new URL('/v1',origin);url.searchParams.set('modelUrl',modelUrl.href);url.searchParams.set('theme','light');url.searchParams.set('bg','eff1f2');url.searchParams.set('controls','all');url.searchParams.set('parentOrigin',location.origin);url.searchParams.set('allowOrigin',location.origin);
 if(q.get('mode')==='rebar'&&model.rebarIds?.length)url.searchParams.set('isolate',model.rebarIds.join(','));
 // Standalone uses the same documented viewer but no parent-frame restriction.
 const standalone=new URL(url);standalone.searchParams.delete('parentOrigin');standalone.searchParams.delete('allowOrigin');$('standalone').href=standalone.href;$('standalone').hidden=false;
 frame.hidden=false;frame.src=url.href;frame.addEventListener('load',()=>{$('status').hidden=true;},{once:true});
 setNotice('IFClite · Requires a WebGPU-capable browser','IFClite · WebGPU-fähiger Browser erforderlich');
 timer=setTimeout(()=>error('If the model is not visible, use Open standalone or Retry.','Falls das Modell nicht sichtbar ist, separat öffnen oder erneut versuchen.'),45000);
 if(!navigator.gpu)setNotice('WebGPU is unavailable. Try a current Chrome or Edge browser.','WebGPU ist nicht verfügbar. Aktuelles Chrome oder Edge verwenden.');
}
main().catch(e=>{console.error(e);$('status').hidden=false;$('status').textContent=t('Viewer unavailable. Serve this site over HTTPS or localhost.','Viewer nicht verfügbar. Website über HTTPS oder localhost öffnen.');$('retry').hidden=false;});