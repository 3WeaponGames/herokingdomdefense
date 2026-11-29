'use strict';
// A local palette menu: opening it never changes the selected tool or asset.
function create(root,actions){
 let current=null;
 const document=root.ownerDocument,window=document.defaultView,eventRoot=root.getRootNode();
 function close(restore){
  if(!current)return;
  const previous=current;current=null;previous.menu.remove();
  document.removeEventListener('pointerdown',outside,true);
  document.removeEventListener('keydown',key,true);
  document.removeEventListener('scroll',scroll,true);
  if(eventRoot!==document)eventRoot.removeEventListener('scroll',scroll,true);
  window.removeEventListener('blur',blur);
  if(restore&&previous.anchor.isConnected)previous.anchor.focus({preventScroll:true});
 }
 // Cocos panels use Shadow DOM, so document listeners see the panel host as
 // event.target even when the user presses a menu item inside the panel.
 function inside(event){return current&&(current.menu.contains(event.target)||typeof event.composedPath==='function'&&event.composedPath().includes(current.menu));}
 function outside(event){if(current&&!inside(event))close(false);}
 function scroll(){close(false);}
 function blur(){close(false);}
 function key(event){
  if(!current)return;
  if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close(true);return;}
  if(!inside(event))return;
  event.stopPropagation();
  if(['ArrowDown','ArrowUp','Home','End'].includes(event.key)){
   event.preventDefault();const items=Array.from(current.menu.querySelectorAll('button')).filter(b=>!b.disabled);if(!items.length)return;
   const path=typeof event.composedPath==='function'?event.composedPath():[event.target];
   let at=items.findIndex(item=>path.includes(item));
   at=event.key==='Home'?0:event.key==='End'?items.length-1:(at+(event.key==='ArrowUp'?-1:1)+items.length)%items.length;
   items[at].focus();
  }
 }
 function open(event,asset,anchor){
  if(event){event.preventDefault();event.stopPropagation();}close(false);
  if(actions.busy&&actions.busy())return;
  if(actions.beforeOpen)actions.beforeOpen();
  const menu=document.createElement('div');menu.className='world-asset-menu';menu.setAttribute('role','menu');menu.setAttribute('aria-label',actions.label?actions.label(asset):'Asset actions for '+asset.name);
  current={menu,anchor};
  const entries=actions.items?actions.items(asset):[{label:'Rename',action:actions.rename,disabled:!!asset.builtin,title:asset.builtin?'Built-in animation object':undefined},{label:'Delete',action:actions.remove,disabled:!!asset.builtin,title:asset.builtin?'Built-in animation object':undefined}];
  for(const entry of entries){
   const item=document.createElement('button');item.textContent=(entry.checked===true?'✓ ':'')+entry.label;item.setAttribute('role',entry.radio?'menuitemradio':entry.checked===undefined?'menuitem':'menuitemcheckbox');if(entry.checked!==undefined)item.setAttribute('aria-checked',String(entry.checked));item.disabled=!!entry.disabled;if(entry.title)item.title=entry.title;
   item.onclick=()=>{if(item.disabled)return;close(false);Promise.resolve().then(()=>entry.action(asset)).catch(actions.error);};menu.appendChild(item);
  }
  root.appendChild(menu);const bounds=anchor.getBoundingClientRect(),x=Number.isFinite(event?.clientX)?event.clientX:bounds.left,y=Number.isFinite(event?.clientY)?event.clientY:bounds.bottom;
  menu.style.left=Math.max(0,Math.min(x,window.innerWidth-menu.offsetWidth-4))+'px';menu.style.top=Math.max(0,Math.min(y,window.innerHeight-menu.offsetHeight-4))+'px';
  document.addEventListener('pointerdown',outside,true);document.addEventListener('keydown',key,true);document.addEventListener('scroll',scroll,true);window.addEventListener('blur',blur);menu.tabIndex=-1;(Array.from(menu.querySelectorAll('button')).find(b=>!b.disabled)||menu).focus({preventScroll:true});
  // Scroll events do not cross Shadow DOM boundaries.
  if(eventRoot!==document)eventRoot.addEventListener('scroll',scroll,true);
 }
 function bind(anchor,asset){
  const show=event=>{const target=typeof asset==='function'?asset():asset;if(target)open(event,target,anchor);};
  anchor.oncontextmenu=show;
  anchor.addEventListener('keydown',event=>{if(event.key==='ContextMenu'||event.key==='F10'&&event.shiftKey)show(event);});
 }
 return {bind,open,close,destroy:()=>close(false)};
}
module.exports={create};
