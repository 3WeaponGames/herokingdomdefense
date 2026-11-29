'use strict';
const Menu=require('./asset-menu'),Data=require('./object-shadow-data'),M=require('./model');
const depthModes=[
 {value:'ground',label:'Grounded'},
 {value:'world',label:'Depth'},
 {value:'layer',label:'Use layer setting'}
];
const layerDepthModes=[
 {value:'auto',label:'Per object',indicator:'G/D',help:'Uses each object’s own depth setting.'},
 {value:'ground',label:'Grounded',indicator:'G',help:'Objects draw beneath units. Eligible scenery can bake into the ground texture.'},
 {value:'world',label:'Depth',indicator:'D',help:'Taller objects can cover units behind their ground point.'}
];
function layerDepthMode(layer){return layerDepthModes.find(mode=>mode.value===M.layerRenderDepth(layer))||layerDepthModes[0];}
function create(root,api){
 return Menu.create(root,{
  busy:api.busy,error:api.error,beforeOpen:api.beforeOpen,
  label({layer,objects,depthOnly}){
   if(layer)return (depthOnly?'Layer depth for ':'Layer actions for ')+(layer.name||layer.id);
   return objects.length===1?'Actions for '+(objects[0].object.name||objects[0].object.id):'Actions for '+objects.length+' selected objects';
  },
  items({layer,objects,ground=false,depthOnly=false}){
   const shadowTitle='Use the shared building sun direction and ground-shadow settings.';
   if(depthOnly){
    const current=layerDepthMode(layer);
    return layerDepthModes.map(mode=>({label:mode.label,radio:true,checked:current===mode,disabled:layer.locked||layer.hidden,
     title:mode.help,action:()=>api.setLayerDepth(layer.id,mode.value)}));
   }
   if(layer){
    const items=[],solo=api.isSoloLayer(layer.id,ground);
    const checked=Data.enabled(layer);
    if(!ground)items.push({label:'Use global shadow',checked,disabled:layer.locked||layer.hidden,title:shadowTitle,
     action:()=>api.assignLayerShadow({layerId:layer.id,enabled:!checked})});
    items.push({label:'Solo this layer',checked:solo,disabled:layer.hidden&&!solo,
     title:layer.hidden&&!solo?'Show this layer before using Solo.':'Show this layer on its own in the map preview.',
     action:()=>api.setSolo(solo?null:{id:layer.id,ground})},
    {label:'Rename layer',action:()=>api.renameLayer(layer.id,ground)},
    {label:layer.locked?'Unlock layer':'Lock layer',action:()=>api.setLayerLocked(layer.id,ground,!layer.locked)});
    return items;
   }
   const blocked=objects.some(({object,layer})=>layer.locked||layer.hidden||object.locked||object.hidden);
   const local=objects.filter(({layer})=>layer.globalShadow!==true);
   const allInherited=local.length===0;
   const allEnabled=objects.every(({layer,object})=>Data.enabled(layer,object));
   const someEnabled=objects.some(({layer,object})=>Data.enabled(layer,object));
   const shadow={
    label:allInherited?(objects.length===1?'Global shadow — inherited from '+(objects[0].layer.name||objects[0].layer.id):'Global shadow — inherited'):'Use global shadow',
    checked:allEnabled||someEnabled&&'mixed',disabled:blocked||allInherited,
    title:blocked?'Show and unlock every selected object to edit it.':local.length<objects.length?'Objects with a layer shadow keep it.':shadowTitle,
    action:()=>api.editObjects(objects,({layer,object})=>{
     if(layer.globalShadow!==true)Data.setEnabled(object,!allEnabled);
    })
   };
   return [shadow,...depthModes.map(({label,value})=>({label,radio:true,disabled:blocked,
    checked:objects.every(({object})=>(object.renderDepth||'layer')===value),action:()=>api.setDepth(objects,value)}))];
  }
 });
}
function badge(document,layer,object){const source=Data.source(layer,object);if(!source)return null;const icon=document.createElement('span');icon.className='world-shadow-badge'+(source==='layer'&&object?' inherited':'');icon.textContent='☀';icon.title=object&&source==='layer'?'Global shadow inherited from '+(layer.name||layer.id):'Global shadow';icon.setAttribute('aria-label',icon.title);return icon;}
module.exports={create,badge,depthModes,layerDepthModes,layerDepthMode};
