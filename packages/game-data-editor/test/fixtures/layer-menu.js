'use strict';

async function chooseLayerAction(row,label){
 const {defaultView:win}=row.ownerDocument,rect=row.getBoundingClientRect();
 row.dispatchEvent(new win.MouseEvent('contextmenu',{
  button:2,clientX:rect.left+16,clientY:rect.top+8,bubbles:true,cancelable:true,composed:true
 }));
 const menu=row.closest('.world-tool').querySelector('[role="menu"]');
 const item=menu&&Array.from(menu.querySelectorAll('button')).find(button=>button.textContent.replace(/^✓ /,'')===label);
 if(!item||item.disabled)throw Error('Layer action is unavailable: '+label);
 item.click();
 await Promise.resolve();
}

module.exports=chooseLayerAction;
