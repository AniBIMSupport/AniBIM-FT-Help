/* Shared navigation and bilingual documentation search. No IFC changes. */
(()=>{'use strict';
 if(document.body.classList.contains('page-service')&&!document.body.classList.contains('page-projects')){const params=new URLSearchParams(location.search);if(params.has('model')){const url=new URL('projects.html',location.href);url.search=location.search;url.hash=location.hash||'#portfolio';location.replace(url.href);return;}}
 const groups=[...document.querySelectorAll('.v3-nav-group')];
 groups.forEach(g=>g.addEventListener('toggle',()=>{if(g.open)groups.filter(x=>x!==g).forEach(x=>x.open=false)}));
 document.addEventListener('click',e=>groups.forEach(g=>{if(!g.contains(e.target))g.open=false}));
 document.addEventListener('keydown',e=>{if(e.key==='Escape')groups.forEach(g=>{if(g.open){g.open=false;g.querySelector('summary')?.focus()}})});
 // Localize generated controls, not just the static HTML. Preserve official software names.
 function localizeControls(){const de=document.documentElement.lang==='de',tr=(en,ger)=>de?ger:en;
  const labels=[['.mobile-menu-toggle','Open navigation','Navigation öffnen'],['#anibim-assistant-trigger','Open AniBIM Assistant','AniBIM-Assistent öffnen'],['#assistant-close','Close','Schließen'],['#assistant-form button','Send','Senden'],['.whatsapp-support','Chat with AniBIM Support on WhatsApp','AniBIM-Support über WhatsApp kontaktieren']];
  for(const [sel,en,ger] of labels){const el=document.querySelector(sel);if(el)el.setAttribute('aria-label',tr(en,ger))}
  const menu=document.querySelector('.mobile-menu-toggle');if(menu?.getAttribute('aria-expanded')==='true')menu.setAttribute('aria-label',tr('Close navigation','Navigation schließen'));
  const wa=document.querySelector('.whatsapp-support');if(wa)wa.title=tr('WhatsApp Support','WhatsApp-Support');
 }
 document.addEventListener('anibim-language-changed',localizeControls);document.addEventListener('click',e=>{if(e.target.closest('.mobile-menu-toggle'))localizeControls()});localizeControls();
 const q=document.querySelector('#v3-doc-query');if(!q)return;
 const nav=document.querySelector('.docs-nav'), links=[...nav.querySelectorAll('a[href^="#"]')], headings=[...nav.querySelectorAll(':scope > strong')], status=document.querySelector('#v3-doc-status');
 const normal=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 function update(){const lang=document.documentElement.lang==='de'?'de':'en',term=normal(q.value.trim());let n=0;links.forEach(a=>{const label=a.querySelector(`[data-lang="${lang}"]`)?.textContent||a.textContent;const match=!term||normal(label+' '+a.textContent+' '+a.hash).includes(term);a.hidden=!match;if(match)n++});headings.forEach(h=>{let x=h.nextElementSibling,any=false;while(x&&x.tagName!=='STRONG'){if(x.tagName==='A'&&!x.hidden)any=true;x=x.nextElementSibling}h.hidden=!any});status.textContent=term?(lang==='de'?`${n} Werkzeuge gefunden`:`${n} matching tools`):''}
 q.addEventListener('input',update);document.addEventListener('anibim-language-changed',update);update();
})();
