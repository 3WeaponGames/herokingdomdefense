'use strict';
const UnitRecords=require('./unit-records');
const fs = require('fs');
const path = require('path');
const url = require('url');
const AttackTimings = require('./attack-timing-defaults');
const AssetValidation = require('./asset-validation');
const StageProfiles = require('../../../assets/_script/EnemyStageProfiles');
const AttackRules = require('../../../assets/_script/UnitAttackRules');
const AttackProfile = require('./attack-profile');
let cachedRoot = '', cachedIndex = null, cachedSpineRoot = '', cachedSpineIndex = null;
let combatRoot, combatPrefabs, combatClips;
function index(root, spineOnly) {
    if (spineOnly && cachedSpineRoot === root && cachedSpineIndex) return cachedSpineIndex;
    if (!spineOnly && cachedRoot === root && cachedIndex) return cachedIndex;
    const result = { uuids: {}, files: [] };
    function walk(dir) {
        fs.readdirSync(dir, { withFileTypes: true }).forEach(entry => {
            const file = path.join(dir, entry.name);
            if (entry.isDirectory()) walk(file);
            else {
                result.files.push(file);
                if ((spineOnly ? /\.json\.meta$/i : /\.meta$/).test(file)) {
                    try { const meta = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')); if (meta.uuid) result.uuids[meta.uuid] = file.slice(0, -5); } catch (_) {}
                }
            }
        });
    }
    walk(path.join(root, 'assets'));
    if (spineOnly) { cachedSpineRoot = root; cachedSpineIndex = result; }
    else { cachedRoot = root; cachedIndex = result; }
    return result;
}
function enginePath() {
    // A standalone Spine dependency supports asset authoring and headless
    // validation without pretending a complete Creator installation exists.
    const configuredRoot = process.env.COCOS_ENGINE_ROOT || process.env.COCOS_SPINE_ROOT;
    if (configuredRoot) {
        const configuredName = process.env.COCOS_ENGINE_ROOT ? 'COCOS_ENGINE_ROOT' : 'COCOS_SPINE_ROOT';
        const configured = path.join(configuredRoot, 'extensions/spine/lib/spine.js');
        if (!fs.existsSync(configured) || !fs.statSync(configured).isFile()) throw new Error('Configured ' + configuredName + ' has no Creator Spine runtime: ' + configured);
        return configured;
    }
    const roots = [process.env.COCOS_ENGINE_ROOT, path.join(path.dirname(process.execPath), 'resources/engine'), 'C:/ProgramData/cocos/editors/Creator/2.4.13/resources/engine'].filter(Boolean);
    const found = roots.map(root => path.join(root, 'extensions/spine/lib/spine.js')).find(file => fs.existsSync(file));
    if (!found) throw new Error('Creator Spine runtime could not be found. Set COCOS_ENGINE_ROOT to this Creator installation\'s resources/engine folder.');
    return found;
}
function json(file) { return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')); }
function relative(root, file) { return path.relative(root, file).replace(/\\/g, '/'); }
function layer(root, component, prefab, files) {
    const uuid = component._N$skeletonData && component._N$skeletonData.__uuid__, file = files.uuids[uuid];
    if (!file || !/\.json$/i.test(file)) throw new Error('Missing Spine asset ' + uuid);
    const atlasFile = file.replace(/\.json$/i, '.atlas'), skeleton = json(file), atlas = fs.readFileSync(atlasFile, 'utf8');
    const pages = {}, lines = atlas.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
        if (lines[i].trim() && (i === 0 || !lines[i - 1].trim()) && lines[i + 1] && /^(size|format):/.test(lines[i + 1].trim())) {
            const name = lines[i].trim(), texture = path.resolve(path.dirname(file), name);
            if (path.dirname(texture) !== path.dirname(file) || !fs.existsSync(texture)) throw new Error('Missing atlas page ' + name);
            pages[name] = url.pathToFileURL(texture).href+'?revision='+fs.statSync(texture).mtimeMs;
        }
    }
    const node = prefab[component.node.__id__], trs = node._trs && node._trs.array, importScale=json(file+'.meta').scale;
    return { uuid, source: relative(root, file), name: node._name, json: skeleton, atlas, pages,
        skin: component.defaultSkin || 'default', animation: component.defaultAnimation || 'idle',
        x: trs ? trs[0] : 0, y: trs ? trs[1] : 0, scaleX: trs ? trs[7] : 1, scaleY: trs ? trs[8] : 1,
        ...(typeof importScale==='number'&&importScale>0&&importScale!==1?{importScale}:{}),
        skins: (skeleton.skins || []).map(s => s.name), animations: Object.keys(skeleton.animations || {}) };
}
function projectile(prefab, type, id) {
    const controller = prefab.find(c => c.ctrArr && (type !== 'hero' || c.ctrPlayAni));
    const component = controller ? prefab[controller.ctrArr.__id__] : prefab.find(c => c.bullet && c.speed !== undefined);
    if (!component) return null;
    return { speed: component.speed === undefined ? 600 : component.speed,
        angle: component.angle === undefined ? 20 : component.angle,
        angleSpeed: component.angleSpeed === undefined ? 50 : component.angleSpeed,
        addAngleSpeed: 100, arrivalRadius: 25, straight: type === 'hero' || Number(id) === 90008,
        directHoming: type === 'enemy' && Number(id) === 90008 };
}
function unitRig(type, id, record) {
    const source = UnitRecords.boss(id) ? Number(id) : record?.BehaviorTemplate;
    const boss = type === 'enemy' && UnitRecords.boss(source);
    return {
        boss,
        prefabName: boss ? 'ItemEnemy10' : (type === 'ally' ? 'Play' : '') + record.prefab,
        rendererIndex: boss ? Number(source) - 90010 : 0
    };
}
function enemyKeys(record, id, settings) {
    const ids = record && (record.ID >= 100000 || record.ProfileBaseID) ? StageProfiles.referenceIds(record, settings) : [Number(id)];
    return ids.map(parent => 'enemy:' + parent + ':' + UnitRecords.form('enemy', parent));
}
function unitAppearance(characters, keys) {
    for (const key of keys) {
        const profile = characters?.profiles?.[characters.assignments?.[key]];
        if (profile && typeof profile === 'object' && !Array.isArray(profile)) return profile;
    }
    return null;
}

// The cards only need combat metadata. Share reads across profiles using the
// same rig and skip atlases, texture validation and preview initialization.
function combatMetadata(root, characters, settings) {
    if (combatRoot !== root || !combatPrefabs) {
        combatRoot = root;
        combatPrefabs = new Map();
        combatClips = new Map();
    }
    const prefabs = combatPrefabs, clips = combatClips;
    return (record, type, level) => {
        const id = record.ProfileBaseID || record.ID;
        const {prefabName, rendererIndex} = unitRig(type, id, record);
        const key = type + ':' + id + ':' + UnitRecords.form(type, id);
        const keys = type === 'enemy' ? enemyKeys(record, id, settings) : level ? ['ally:' + id + ':level:' + level, key] : [key];
        const speeds = characters?.unitAnimationSpeeds || {};
        const relative = keys.map(key => speeds[key]).find(value => Number.isFinite(value) && value >= 0 && value <= 2);
        const result = { ...(relative === undefined ? {} : {unitAnimationSpeed: relative}), ...(level ? {level} : {}) };
        if (!/^[A-Za-z0-9_-]+$/.test(prefabName)) return result;
        if (!prefabs.has(prefabName)) {
            let data = null;
            try {
                const prefab = json(path.join(root, 'assets/KinghtFallEnemy', prefabName + '.prefab'));
                data = { renderers: prefab.filter(row => row.__type__ === 'sp.Skeleton'), projectile: projectile(prefab, type, id) };
            } catch (_) { /* Invalid or absent asset keeps the saved gameplay timings usable. */ }
            prefabs.set(prefabName, data);
        }
        const data = prefabs.get(prefabName), stock = data?.renderers[rendererIndex];
        if (!AttackRules.active(record) && data?.projectile) result.projectileSpeed = data.projectile.speed;
        const uuid = unitAppearance(characters, keys)?.baked?.uuid || stock?.['_N$skeletonData']?.__uuid__;
        if (uuid && !clips.has(uuid)) {
            let clip = null;
            try {
                const file = index(root, true).uuids[uuid], skeleton = json(file);
                const pack = skeleton._fantasy?.pack;
                clip = {duration: AttackProfile.duration(skeleton.animations?.attack),
                    modelAnimationSpeed: pack === 'fantasy-bosses' ? .25 : pack === 'fantasy-monsters' ? .35 : 1};
            } catch (_) { /* The animation's duration is optional while a model is being authored. */ }
            clips.set(uuid, clip);
        }
        return Object.assign(result, clips.get(uuid));
    };
}
function battleHeroLayers(prefab, gamePrefab, layers) {
    const Maps = require('./map-assets');
    const source = Maps.model(prefab), game = Maps.model(gamePrefab);
    const controller = gamePrefab.find(component => component.ctrPlayAni && component.ndAgg);
    const ground = controller && game.byId[controller.node.__id__];
    if (!ground) throw new Error('The gameplay hero reference is missing.');

    // The battle reparents the hero to ndMain and sets its position there.
    // Keep the actor's scale and rotation and measure the layers from its ground origin.
    const basis = Maps.transform(ground.source);
    basis[4] = basis[5] = 0;
    const relativeToGround = Maps.multiply(basis, Maps.inverse(ground.world));
    return layers.map(layer => {
        const node = source.nodes.find(entry => entry.name === layer.name);
        const native = game.nodes.find(entry => entry.name === layer.name);
        if (!node || !native) throw new Error('Missing gameplay hero layer ' + layer.name);

        // Carry the appearance adjustments from the detached rig onto the battle instance.
        const placement = Maps.multiply(Maps.multiply(relativeToGround, native.world), Maps.inverse(Maps.transform(node.source)));
        const angle = (layer.rotation || 0) * Math.PI / 180, c = Math.cos(angle), s = Math.sin(angle);
        const local = [c * layer.scaleX, s * layer.scaleX, -s * layer.scaleY, c * layer.scaleY, layer.x, layer.y];
        const pose = Maps.multiply(placement, local), scaleX = Math.hypot(pose[0], pose[1]);
        return { ...layer, x: pose[4], y: pose[5], scaleX, scaleY: scaleX ? (pose[0] * pose[3] - pose[1] * pose[2]) / scaleX : 0, rotation: Math.atan2(pose[1], pose[0]) * 180 / Math.PI };
    });
}
function battleTroopLayer(prefab, component, description, profile, visual) {
    const Maps = require('./map-assets'), model = Maps.model(prefab), root = model.byId[model.root];
    const node = model.byId[component.node.__id__], parent = model.byId[node.parent];
    const trs = node.source._trs && node.source._trs.array || [0,0,0,0,0,0,1,1,1,1];
    const hasVisual = Object.keys(visual).length > 0;
    const base = hasVisual ? Math.abs(trs[8]) : trs[8];
    const modelScale = profile && profile.scale || 1;
    const edit = profile && profile.models && profile.models[description.uuid] || {};
    const sx = base * (visual.scaleX===undefined?1:visual.scaleX) * (visual.mirrorX?-1:1) * modelScale * (edit.scaleX===undefined?1:edit.scaleX);
    const sy = base * (visual.scaleY===undefined?1:visual.scaleY) * modelScale * (edit.scaleY===undefined?1:edit.scaleY);
    const angle = 2*Math.atan2(trs[5],trs[6]) + ((visual.rotation||0)+(edit.rotation||0))*Math.PI/180;
    const c=Math.cos(angle),s=Math.sin(angle);
    const local = [c*sx,s*sx,-s*sy,c*sy,trs[0]+(visual.x||0)+(edit.x||0),trs[1]+(visual.y||0)+(edit.y||0)];
    const matrix = parent ? Maps.multiply(parent.world,local) : local;
    matrix[4]-=root.world[4];matrix[5]-=root.world[5];
    const skin=profile&&profile.skins&&profile.skins[description.uuid]||description.skin;
    return {...description,matrix,skin,tint:edit.tint||visual.tint,opacity:(node.source._opacity===undefined?255:node.source._opacity)/255*(edit.opacity===undefined?1:edit.opacity)};
}
function describe(root, request) {
    const type = request.type || 'enemy', id = String(request.id || 'hero');
    const documents = request.documents || {}, cfg = documents.A ? documents.A.data : json(path.join(root, 'assets/KinghtFallConfig/GameJsonCfg.json')), settings=documents.overrides?documents.overrides.data:cfg.GameTools;
    if (type === 'building') {
        const record = request.record || cfg.BuildEnum[id], level = record && record.levelList && record.levelList[request.levelIndex || 0];
        let file = null,weaponFile=null;const weaponImages={};
        if (level) {
            try { file = level.Appearance ? AssetValidation.imported(root,'resources',level.Appearance.sprite,'sprite').file : AssetValidation.imported(root, 'KinghtFallIconBuild', level.Icon, 'sprite').file; }
            catch (_) { /* An absent or invalid draft icon has no static preview. */ }
            if(level.Appearance&&level.Appearance.weapon)try{weaponFile=AssetValidation.imported(root,'resources',level.Appearance.weapon.sprite,'sprite').file;}catch(_){/* Invalid draft weapon artwork has no preview. */}
            const views=level.Appearance&&level.Appearance.weapon&&level.Appearance.weapon.views;
            if(views)['north','northeast','southeast','south'].forEach(name=>{if(views[name])try{weaponImages[name]=url.pathToFileURL(AssetValidation.imported(root,'resources',views[name].sprite,'sprite').file).href;}catch(_){weaponImages[name]=null;}});
        }
        return { type, id, layers: [], image: file ? url.pathToFileURL(file).href : null, weaponImage:weaponFile?url.pathToFileURL(weaponFile).href:null, weaponImages, label: level ? level.Icon : 'Building', appearance:level&&level.Appearance||null, runtimePath: null };
    }
    if (['hero', 'enemy', 'ally'].indexOf(type) < 0) throw new Error('Unknown unit category.');
    // A layered preview resolves only JSON Spine UUIDs. Avoid reading every
    // texture/sprite metadata file; the full public index remains available.
    const files = index(root, true);
    const record = request.record || (type === 'ally' && cfg.AllyCfg && cfg.AllyCfg[id]) || cfg.SoldierCfg[id];
    if (type !== 'hero' && !record) throw new Error('Unit does not exist.');
    const rig = type === 'hero' ? {} : unitRig(type, id, record);
    const {prefabName, boss, rendererIndex} = rig;
    if (prefabName && !/^[A-Za-z0-9_-]+$/.test(prefabName)) throw new Error('Invalid unit prefab name.');
    const file = type === 'hero' ? path.join(root, 'assets/KinghtFallEnemyAni/ndPlay.prefab') : path.join(root, 'assets/KinghtFallEnemy', prefabName + '.prefab');
    const prefab = json(file), skeletons = prefab.filter(c => c.__type__ === 'sp.Skeleton');
    let chosen = type === 'hero' ? skeletons : [skeletons[rendererIndex]];
    if (!chosen[0]) throw new Error('Unit has no display skeleton.');
    const levels=type==='ally'?[...new Set(Object.values(cfg.BuildEnum||{}).flatMap(build=>(build.levelList||[]).filter(level=>level.Data&&Number(level.Data[1])===Number(id)&&Number.isInteger(level.level)&&level.level>0).map(level=>level.level)))].sort((a,b)=>a-b):[];
    const characterFile=path.join(root,'assets/resources/characters/catalog.json'),characters=fs.existsSync(characterFile)?json(characterFile):null;
    const ModelScale=require('../../../assets/_script/CharacterPartsCore');
    const modelSize=type==='enemy'?ModelScale.enemyModelScale(characters?.enemyModelScales,ModelScale.enemyModelKey(record)):1;
    const parentKeys=type==='enemy'?enemyKeys(record,id,settings):[];
    let levelProfile=null;
    if(type==='ally'&&request.level){
        if(!Number.isInteger(request.level)||!(levels.length?levels:[1]).includes(request.level))throw Error('Choose an existing ally level.');
        if(characters){const selected=characters.assignments['ally:'+id+':level:'+request.level]||characters.assignments['ally:'+id+':default'];levelProfile=characters.profiles[selected];}
    }
    if(type==='enemy')levelProfile=unitAppearance(characters,parentKeys);
    let layers = chosen.map(c => layer(root,levelProfile&&levelProfile.baked?Object.assign({},c,{_N$skeletonData:{__uuid__:levelProfile.baked.uuid},defaultSkin:'default'}):c,prefab,files));
    if(type==='hero'&&!request.noAppearance){
        const items=path.join(root,'assets/resources/hero-items/catalog.json'),profiles=[];
        if(characters)profiles.push(characters.profiles[characters.assignments['hero:hero:default']]);
        if(fs.existsSync(items)){
            const catalog=json(items),Weapons=require('../../../assets/_script/HeroWeapons'),style=(Weapons.find(request.heroStyle)||Weapons.styles[0]).id;
            for(const gear of cfg.EquipCfg){const level=Math.max(1,Math.min(gear.levelInfo.length,Number((request.heroLevels||{})[gear.id])||1));profiles.push(catalog.profiles[require('../../../assets/_script/EquipmentTiers').profileId(catalog,cfg.EquipCfg,gear.id,level,style)]);}
        }
        const replacements=Object.assign({},...profiles.filter(Boolean).map(profile=>profile.bakedLayers||{}));
        layers=layers.map((original,index)=>{
            const saved=replacements[original.uuid];if(!saved||!files.uuids[saved.uuid])return original;
            const published=layer(root,Object.assign({},chosen[index],{_N$skeletonData:{__uuid__:saved.uuid}}),prefab,files);
            return Object.assign(published,{uuid:original.uuid,publishedUuid:saved.uuid,name:original.name});
        });
        const appearance=require('../../../assets/_script/HeroItemLooks').merge(profiles[0],profiles.slice(1));
        for(const original of layers){if(appearance.skins[original.uuid])original.itemSkin=appearance.skins[original.uuid];const model=appearance.models[original.uuid]||{};original.x+=(model.x||0);original.y+=(model.y||0);original.scaleX*=appearance.scale*(model.scaleX===undefined?1:model.scaleX);original.scaleY*=appearance.scale*(model.scaleY===undefined?1:model.scaleY);original.rotation=(original.rotation||0)+(model.rotation||0);original.opacity=model.opacity===undefined?1:model.opacity;if(model.tint)original.tint=model.tint;}
    }
    const equipment = [];
    if (type === 'hero') {
        const roles = { ma: 6, doupeng: 1, tou: 2, gong: 4, jian: 3, shou: 5 };
        layers.forEach(l => {
            const role = Object.keys(roles).find(r => l.name === 'wqyl_lead_' + r);
            if (!role) return;
            const equip = cfg.EquipCfg.find(e => e.id === roles[role]);
            if (!equip) return;
            const level = Math.max(0, Math.min(equip.levelInfo.length - 1, Number((request.heroLevels || {})[equip.id] || 1) - 1));
            l.skin = equip.levelInfo[level].EquipSkin;
            const view=require('../../../assets/_script/HeroWeapons').gear(request.heroStyle,equip.id,'upgrade');
            equipment.push({ id: equip.id, label: view?view.name:{1:'Chest',2:'Helmet',5:'Cloak',6:'Mount'}[equip.id], level: level + 1, max: equip.levelInfo.length, levels:equip.levelInfo.map(row=>({value:row.Level,label:require('../../../assets/_script/EquipmentTiers').label(equip,row.Level)+' · Upgrade '+row.Level})) });
        });
        const style=require('../../../assets/_script/HeroWeapons').find(request.heroStyle)||require('../../../assets/_script/HeroWeapons').styles[0];
        for(const l of layers)if(l.json._heroMaker&&[3,4,5].includes(l.json._heroMaker.role))l.skin=style.id+'_'+l.skin;
        for(const l of layers)if(l.itemSkin)l.skin=l.itemSkin;
        const horse=layers.find(l=>l.name==='wqyl_lead_ma');
        if(horse&&layers.some(l=>l.json._heroMaker))for(const l of layers.filter(l=>l.json._heroMaker))l.followMount={layer:horse.uuid,bone:'bone2',translationOnly:true};
    }
    const sourceSet = new Set(layers.map(l => l.uuid)), shared = [];
    if(!request.noShared) files.files.filter(f => /(?:ItemEnemy\d+|ndPlay)\.prefab$/.test(f)).forEach(f => {
        if (f === file) return;
        try { if (json(f).some(c => c.__type__ === 'sp.Skeleton' && c._N$skeletonData && sourceSet.has(c._N$skeletonData.__uuid__))) shared.push(relative(root, f)); } catch (_) {}
    });
    const form = UnitRecords.form(type,id), behavior=UnitRecords.behavior(record,id);
    if(request.battleSpace&&type!=='hero'){
        const visual=settings&&settings.visuals&&settings.visuals[type+':'+id+':'+form]||{};
        const sizedVisual={...visual,scaleX:(visual.scaleX??1)*modelSize,scaleY:(visual.scaleY??1)*modelSize};
        // The published rig already includes its Characters size and transforms.
        const liveLook=levelProfile&&!levelProfile.baked?levelProfile:null;
        layers=layers.map((description,i)=>battleTroopLayer(prefab,chosen[i],description,liveLook,sizedVisual));
    }
    const custom=AttackRules.active(record);
    const effect = custom
        ? custom.delivery === 'ranged' ? 'Projectile release' : custom.pattern === 'splash' ? 'Hit and splash damage' : 'Melee hit'
        : type === 'hero' || record && record.AttackType === 2 ? 'Projectile release' : behavior === 90006 ? 'Attack-speed buff' : behavior === 90009 ? 'Healing pulse' : behavior === 90007 ? 'Hit and splash damage' : 'Melee hit';
    let shotPrefab = prefab;
    if (type === 'hero') {
        shotPrefab = json(path.join(root, 'assets/KinghtFallPrefabs/game/KinghtFallUIGame.prefab'));
        if (request.battleSpace) layers = battleHeroLayers(prefab, shotPrefab, layers);
    }
    const timing = AttackTimings.fromLayers(layers);
    let shotSettings=/Projectile/.test(effect)?projectile(shotPrefab,type,behavior):null;
    if(custom&&custom.delivery==='ranged')shotSettings={...(shotSettings||{speed:500}),straight:true,directHoming:['single','volley','chain'].includes(custom.pattern),arrivalRadius:0};
    const speedKey=type+':'+id+':'+form;let savedSpeed=settings&&settings.projectileSpeeds&&settings.projectileSpeeds[speedKey];
    if(savedSpeed===undefined&&type==='enemy')for(const key of parentKeys){const value=settings&&settings.projectileSpeeds&&settings.projectileSpeeds[key];if(value!==undefined){savedSpeed=value;break;}}
    if(shotSettings&&typeof savedSpeed==='number'&&Number.isFinite(savedSpeed)&&savedSpeed>=1&&savedSpeed<=20000)shotSettings.speed=savedSpeed;
    // Saved whole-unit playback is independent of the model/appearance and of
    // the Units panel's legacy attack-only override. Reading a preview never
    // changes or retimes the authored Spine data.
    let unitAnimationSpeed;
    if(characters){
        const speeds=characters.unitAnimationSpeeds||{},keys=type==='ally'&&request.level?['ally:'+id+':level:'+request.level,type+':'+id+':'+form]:type==='enemy'?parentKeys:[type+':'+id+':'+form];
        for(const key of keys){const value=speeds[key];if(Object.prototype.hasOwnProperty.call(speeds,key)&&typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=2){unitAnimationSpeed=value;break;}}
    }
    return { type, id, form, key: type + ':' + id + ':' + form, source: relative(root, file), layers, shared, equipment,
        ...(request.battleSpace?{battleSpace:true}:{}),
        ...(!request.battleSpace&&modelSize!==1?{modelScale:modelSize}:{}),
        ...(unitAnimationSpeed===undefined?{}:{unitAnimationSpeed}),
        defaultTiming: timing.defaultTiming, timingDefaultSource: timing.timingDefaultSource, timingEvents: timing.timingEvents,
        effect, projectile: shotSettings,
        forms: boss ? (()=>{const profiles=cfg.GameTools&&cfg.GameTools.unitProfiles,linked=profiles&&profiles.bossForms&&profiles.bossForms[id],first=UnitRecords.boss(id)?90010:linked?linked.profileId:Number(id),second=cfg.SoldierCfg[first].Data[2],third=cfg.SoldierCfg[second].Data[2];return[first,second,third].map((id,index)=>({id,label:'Form '+(index+1)}));})() : [],
        ...(type==='ally'?{levels:levels.length?levels:[1],level:request.level||0}:{}),runtimePath: request.noRuntime ? null : enginePath(), silence: 'Render only; audio and gameplay are not loaded.' };
}
module.exports = { describe, combatMetadata, index, layer, enginePath, invalidate: function () {
    cachedIndex = null;
    cachedSpineIndex = null;
    combatPrefabs = null;
    combatClips = null;
} };
