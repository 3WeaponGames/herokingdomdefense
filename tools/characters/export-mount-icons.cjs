'use strict';
// Production library thumbnails, rendered from the original weighted meshes.
// This uses only Spine geometry and decoded pixels; no game or audio runs.
const fs=require('node:fs'),path=require('node:path'),url=require('node:url');
const Mounts=require('../../packages/hkd-characters/lib/mounts'),Entries=require('../../packages/hkd-characters/lib/original-mounts'),Units=require('../../packages/game-data-editor/lib/unit-assets'),Renderer=require('../../packages/game-data-editor/preview/spine-renderer'),PNG=require('../../packages/hkd-characters/lib/png-atlas'),Bake=require('../../packages/hkd-characters/lib/native-bake'),Tx=require('../../packages/hkd-characters/lib/asset-transaction');
const {rasterize}=require('./render-model-portrait.cjs');
function render(root,entry,read){
 const spine=require(Units.enginePath()),layer=Mounts.describe(root,{source:'character-maker/Character',mount:entry.mount},true).layers[0];read(path.join(root,layer.source));read(path.join(root,layer.source.replace(/\.json$/,'.atlas')));
 const atlas=new spine.TextureAtlas(layer.atlas,name=>new spine.FakeTexture(PNG.decode(read(url.fileURLToPath(layer.pages[name]))))),data=new spine.SkeletonJson(new spine.AtlasAttachmentLoader(atlas)).readSkeletonData(layer.json),skeleton=new spine.Skeleton(data);
 skeleton.setSkinByName(entry.skin);skeleton.setToSetupPose();data.findAnimation('idle').apply(skeleton,0,0,false,null,1,spine.MixBlend.replace,spine.MixDirection.mixIn);skeleton.updateWorldTransform();
 const pieces=Renderer.geometry(spine,{skeleton}).filter(piece=>piece.color.a>0);
 return rasterize(pieces);
}
function generate(root){const files=new Map(),reads=new Map(),read=file=>{file=path.resolve(file);if(!reads.has(file))reads.set(file,fs.readFileSync(file));return reads.get(file);};require('../../packages/hkd-characters/lib/current-model').folderMetadata(root,'assets/resources/unit-library/mount-icons',files,read);for(const entry of Entries.assets()){files.set(entry.image,PNG.encode(render(root,entry,read)));const meta=path.join(root,entry.image+'.meta');files.set(entry.image+'.meta',fs.existsSync(meta)?read(meta):JSON.stringify(Bake.textureMeta(entry.image,128,128),null,2)+'\n');}for(const relative of files.keys()){const file=path.join(root,relative);if(!reads.has(file))reads.set(file,fs.existsSync(file)?read(file):null);}return Tx.commit(root,files,reads,Entries.assets()[0].image);}
module.exports={render,generate};
if(require.main===module)console.log(generate(path.resolve(__dirname,'../..')));
