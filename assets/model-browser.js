(()=>{'use strict';
const section=document.querySelector('#portfolio'),frame=document.querySelector('#mf-frame');if(!section||!frame)return;
const models=[...section.querySelectorAll('[data-model]')],filters=[...section.querySelectorAll('[data-filter]')];
const $=id=>document.getElementById(id), select=$('mf-select'),list=$('mf-models'),prev=$('mf-prev'),next=$('mf-next'),draw=$('mf-drawing'),standalone=$('mf-standalone');
let visible=models.slice(), current=models[0], loaded=false, lastURL='', zoom=1, lastFocus=null;
const lang=()=>document.documentElement.lang==='de'?'de':'en';
const name=b=>b.querySelector(`.mf-name [data-lang="${lang()}"]`).textContent;
const requested=new URLSearchParams(location.search).get('model');if(requested){current=models.find(b=>b.dataset.model===requested)||current;}
function viewerURL(){const url=new URL('ifc-viewer.html',location.href);url.searchParams.set('model',current.dataset.model);url.searchParams.set('mode','all');url.searchParams.set('lang',lang());return url.href;}
function rebuildSelect(){select.replaceChildren(...visible.map(b=>{const o=document.createElement('option');o.value=b.dataset.model;o.textContent=name(b);return o;}));select.value=current.dataset.model;}
function update(){const idx=visible.indexOf(current);models.forEach(b=>b.setAttribute('aria-pressed',String(b===current)));select.value=current.dataset.model;$('mf-position').textContent=`${idx+1} / ${visible.length}`;$('mf-count').textContent=String(visible.length);prev.disabled=idx<=0;next.disabled=idx>=visible.length-1;draw.hidden=!current.dataset.drawing;standalone.href=viewerURL();if(loaded){const url=viewerURL();if(url!==lastURL){lastURL=url;frame.removeAttribute('data-loaded');$('mf-wait').hidden=false;frame.src=url;}}}
function start(){if(!loaded){loaded=true;update();}}
function choose(b){if(!b)return;current=b;start();update();if(!b.hidden&&list.clientHeight){const row=b.getBoundingClientRect(), pane=list.getBoundingClientRect();if(row.top<pane.top)list.scrollTop+=row.top-pane.top;else if(row.bottom>pane.bottom)list.scrollTop+=row.bottom-pane.bottom;}}
frame.addEventListener('load',()=>{if(!lastURL||frame.getAttribute('src')!==lastURL)return;frame.setAttribute('data-loaded','');$('mf-wait').hidden=true;});
models.forEach(b=>b.addEventListener('click',()=>choose(b)));select.addEventListener('change',()=>choose(visible.find(b=>b.dataset.model===select.value)));
prev.addEventListener('click',()=>choose(visible[visible.indexOf(current)-1]));next.addEventListener('click',()=>choose(visible[visible.indexOf(current)+1]));
filters.forEach(f=>f.addEventListener('click',()=>{filters.forEach(b=>b.setAttribute('aria-pressed',String(b===f)));visible=models.filter(b=>f.dataset.filter==='all'||b.dataset.software===f.dataset.filter);models.forEach(b=>b.hidden=!visible.includes(b));if(!visible.includes(current))current=visible[0];rebuildSelect();list.scrollTop=0;start();update();}));
const dialog=$('pf-dialog'),big=dialog.querySelector('img');draw.addEventListener('click',()=>{if(!current.dataset.drawing)return;lastFocus=draw;zoom=1;big.style.width='100%';big.src=current.dataset.drawing;big.alt=lang()==='de'?'Planausschnitt':'Engineering drawing';dialog.showModal();});dialog.querySelector('.pf-close').addEventListener('click',()=>dialog.close());dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close();});dialog.addEventListener('close',()=>lastFocus?.focus());dialog.querySelectorAll('[data-zoom]').forEach(b=>b.addEventListener('click',()=>{zoom=Math.max(1,Math.min(3,zoom+(b.dataset.zoom==='plus'?.5:-.5)));big.style.width=(zoom*100)+'%';}));
document.addEventListener('anibim-language-changed',()=>{rebuildSelect();update();});
rebuildSelect();update();if('IntersectionObserver'in window){const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){observer.disconnect();start();}},{rootMargin:'160px 0px'});observer.observe($('mf-stage'));}else start();
})();
