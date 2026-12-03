'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),test=require('node:test'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..'),PNG=require('../../packages/hkd-characters/lib/png-atlas');
test('the requested 90 GUI icons and 320 pictograms have stable Cocos frames and only 128px textures',()=>{
 const pictograms=require('./pictograms.catalog.json'),other=require('./gui-pro.catalog.json'),icons=pictograms.icons.concat(other.icons),ids=new Set();assert.equal(pictograms.icons.length,320);assert.equal(other.icons.length,90);
 for(const icon of icons){const bytes=fs.readFileSync(path.join(root,icon.image)),meta=JSON.parse(fs.readFileSync(path.join(root,icon.image+'.meta')));assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),icon.sha256);assert.equal(bytes.readUInt32BE(16),128);assert.equal(bytes.readUInt32BE(20),128);assert.equal(meta.type,'sprite');assert.equal(meta.genMipmaps,false);assert(!ids.has(meta.uuid));ids.add(meta.uuid);assert(icon.reference.startsWith('@icon/icons/'));const frame=Object.values(meta.subMetas)[0];assert.equal(frame.width,128);assert.equal(frame.height,128);assert.equal(frame.rawTextureUuid,meta.uuid);}
});
test('GUI imports contain only the requested icons, lobby backgrounds and shop components',()=>{
 const catalog=require('./gui-pro.catalog.json');assert(catalog.icons.every(icon=>icon.source.startsWith('ResourcesData/Sprite/Component/Icon_ItemIcons(x2)/128/')));
 const folders=fs.readdirSync(path.join(root,'assets/resources/icons/GUI-Pro'),{withFileTypes:true}).filter(e=>e.isDirectory()).map(e=>e.name).sort();assert.deepEqual(folders,['Buttons','Icons','ShopCards']);assert(!catalog.icons.some(icon=>/rune/i.test(icon.source)));
 assert.deepEqual(fs.readdirSync(path.join(root,'assets/resources/icons/GUI-Pro/Buttons')).filter(name=>name.endsWith('.png')).sort(),['Btn_MainButton_Gray.png','Btn_MainButton_Sky.png','Frame_BarFrame_Top01_Navy.png','Icon_MenuIcon00_TabMenu_Focus.png','LobbyModeBlue.png','LobbyModeGold.png']);
 const cards=['Background_06','Common_Glow_Circle_White','Frame_CardFrame00_Base','Frame_CardFrame02_Frame','Frame_ItemFrame01_Color_Blue','Frame_ItemFrame01_Color_Green','Frame_ItemFrame01_Color_Purple','Frame_ItemFrame01_Color_Yellow','Frame_ListFrame11_Green','Frame_ListFrame12_Blue','Frame_ListFrame12_Purple','Frame_ListFrame12_Yellow','Frame_ListFrame14_n_Blue','Frame_ListFrame14_s','Icon_Chest','Icon_ImageIcon_Info','Icon_ImageIcon_Gem01_s','Icon_Potion01_Blue','Icon_ShopIcon_Gem0','Icon_ShopIcon_Gem1','Icon_ShopIcon_Gem2','Icon_ShopIcon_Gem3','Icon_ShopIcon_Gem4','Icon_ShopIcon_GemBox','Icon_ShopIcon_Gold0','Icon_ShopIcon_Gold1','Icon_ShopIcon_Gold2','Icon_ShopIcon_Gold3','Label_LeftLabel02','StatusBarIcon_Gold','fx_rotate_line_small'];
 assert.deepEqual(fs.readdirSync(path.join(root,'assets/resources/icons/GUI-Pro/ShopCards')).filter(name=>name.endsWith('.png')).sort(),cards.map(name=>name+'.png').sort());
});
test('enemy portraits frame the saved models and retain their transparent 128px sprites',()=>{
 const config=require('../../assets/KinghtFallConfig/GameJsonCfg.json');
 const Units=require('../../packages/game-data-editor/lib/unit-assets'),Portrait=require('../characters/render-model-portrait.cjs');
 const icons=new Map();
 for(const unit of Object.values(config.SoldierCfg)){
  assert.match(unit.loadIcon,/^@icon\/icons\/(?:enemy-heads|monster-roster)\//);
  if(!icons.has(unit.loadIcon))icons.set(unit.loadIcon,unit.ID);
 }
 assert.equal([...icons.keys()].filter(icon=>icon.includes('/enemy-heads/')).length,12);
 for(const [icon,id] of icons){
  const file=path.join(root,'assets/resources',icon.slice(6)+'.png');
  const image=PNG.decode(fs.readFileSync(file));
  assert.equal(image.width,128);
  assert.equal(image.height,128);
  assert(image.rgba.some((value,index)=>index%4===3&&value>64),icon);
  for(let edge=0;edge<128;edge++){
   for(const pixel of [edge,edge*128,(127*128)+edge,edge*128+127])assert.equal(image.rgba[pixel*4+3],0,icon);
  }
  if(id===90001||id===91037){
   const description=Units.describe(root,{type:'enemy',id,battleSpace:true,noRuntime:true,noShared:true,documents:{A:{data:config}}});
   assert.deepEqual(image.rgba,Portrait.render(description).rgba,icon);
  }
 }
});
