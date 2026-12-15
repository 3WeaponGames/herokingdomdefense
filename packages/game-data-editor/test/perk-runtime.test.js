'use strict';
const assert=require('assert'),fs=require('fs'),path=require('path'),vm=require('vm');
const root=path.resolve(__dirname,'../../..'),cfg=JSON.parse(fs.readFileSync(path.join(root,'assets/KinghtFallConfig/GameJsonCfg.json'),'utf8'));
function fixture(file,custom,services){
    function Base(){};let draws=0;
    const data={BuffCfg:file===baseline?cfg.BuffCfg.filter(row=>!row.Repeatable):cfg.BuffCfg,GameTools:custom},mgr={data,getBuffCfgList:()=>data.BuffCfg,getTalentLevelCfgById:()=>({kindID:0})};
    const gameData={buffList:[]},game={gameData,perkRefreshesUntilGuarantee:()=>3};
    const modules={KinghtFallDataMgr:{KinghtFallDataMgr:{getInstance:()=>mgr}},KinghtFallUIGame:{default:{instance:{ctrGame:game}}},KinghtFallPlayerMgr:{KinghtFallPlayerMgr:{getInstance:()=>({getUserData:()=>({getTalent:()=>[]}),getGuideData:()=>({getGroupId:()=>1})})}},Utils:{Utils:{weight_rand:items=>{draws++;return items.filter(i=>i.weight>0)[0];}}}};
    Object.assign(modules, services);
    const cc={_decorator:{ccclass:x=>x,property:()=>()=>{}},Label:function(){},Node:function(){},Component:Base,Enum:x=>x,isValid:value=>!!value&&!value.destroyed};
    const helperContext={exports:{},require:id=>modules[id],cc};vm.runInNewContext(fs.readFileSync(path.join(root,'assets/_script/GameToolsOverrides.js'),'utf8'),helperContext);modules.GameToolsOverrides=helperContext.exports;
    const context={exports:{},require:id=>modules[id]||{default:Base},cc,sp:{Skeleton:function(){}},__extends(c,b){c.prototype=Object.create((b||Base).prototype);},__decorate:(d,t)=>t,__spreadArrays:(...a)=>[].concat(...a),Math:Object.assign(Object.create(Math),{random:()=>.5})};
    const baseContext={...context,exports:{}};vm.runInNewContext(fs.readFileSync(path.join(root,'assets/_script/BaseUI.js'),'utf8'),baseContext);modules.BaseUI=baseContext.exports;
    vm.runInNewContext(fs.readFileSync(file,'utf8'),context);const obj=Object.create(context.exports.default.prototype);Object.assign(obj,{canOutBuff:[],selInfo:[],minQua:3});return{obj,data,gameData,game,modules,draws:()=>draws};
}
let count=0;function test(name,fn){fn();console.log('PASS '+name);count++;}
const live=path.join(root,'assets/_script/KinghtFallUIBuff.js'),baseline=path.join(__dirname,'fixtures/legacy-perk.js');
test('no override preserves perk eligibility and the draw order for normal and guaranteed offers',()=>{
    const a=fixture(baseline),b=fixture(live);
    a.obj.initData();b.obj.initData();
    assert.deepStrictEqual(JSON.parse(JSON.stringify(b.obj.canOutBuff)),JSON.parse(JSON.stringify(a.obj.canOutBuff)));
    for(const remaining of [3,2,1,0]){
        b.game.perkRefreshesUntilGuarantee=()=>remaining;
        a.obj.onRefreshBuff(remaining===0);
        b.obj.onRefreshBuff();
        assert.deepStrictEqual(Array.from(b.obj.selInfo),Array.from(a.obj.selInfo));
        assert.equal(b.draws(),a.draws());
    }
});
test('explicit disable removes only that perk from eligible pool',()=>{const a=fixture(live),b=fixture(live,{perks:{50001:{enabled:false}}});a.obj.initData();b.obj.initData();assert.deepStrictEqual(Array.from(b.obj.canOutBuff,i=>i.id),Array.from(a.obj.canOutBuff.filter(i=>i.id!==50001),i=>i.id));});
test('custom pool without guaranteed rarity falls back without an invalid choice',()=>{
    const f=fixture(live,{perks:{50001:{enabled:false}}});
    f.game.perkRefreshesUntilGuarantee=()=>0;
    f.obj.canOutBuff=[{id:1,qua:1,weight:1}];
    f.obj.onRefreshBuff();
    assert.deepStrictEqual(Array.from(f.obj.selInfo),[1]);
});
test('an empty legacy pool closes and returns no perks',()=>{const f=fixture(live,{perks:{}});let result,closed=false;f.gameData.endless=true;f.data.BuffCfg=[];f.obj.scheduleOnce=fn=>fn();f.obj.callBack=ids=>result=ids;f.obj.closeUI=()=>closed=true;f.obj.start();assert.deepStrictEqual(Array.from(result),[]);assert(closed);});
test('Endless offers the three green perks only after the last eligible regular perk, then offers them every wave',()=>{
    const f=fixture(live,{perks:{50001:{enabled:false}}});
    f.gameData.endless=true;
    const repeatable=cfg.BuffCfg.filter(p=>p.Repeatable);
    const ids=repeatable.map(p=>p.ID).sort();
    assert.deepStrictEqual(ids,[50069,50070,50071]);
    assert(repeatable.every(p=>p.Quality===1&&p.Pamer[0]===.1&&p.Pamer[1]===.1));
    const regular=cfg.BuffCfg.filter(p=>!p.Repeatable&&!p.Unlock&&p.ID!==50001);
    f.gameData.buffList=regular.slice(0,-1).map(p=>({id:p.ID}));
    f.obj.initData();
    f.obj.onRefreshBuff();
    assert.deepStrictEqual(Array.from(f.obj.selInfo),[regular.at(-1).ID]);
    f.gameData.buffList.push({id:regular.at(-1).ID});

    for(let wave=0;wave<50;wave++){
        f.obj.initData();
        f.obj.onRefreshBuff();
        const offer=Array.from(f.obj.selInfo).sort();
        assert.deepStrictEqual(offer,ids);
        for(const id of offer)f.gameData.buffList.push({id});
    }
    f.obj.requestPerkChoice('refresh',()=>assert.fail('The fixed offer needs no reroll'));
});
test('a regular offer needs an alternative before a refresh can spend Silver', () => {
    for (const count of [1, 2, 3, 4]) {
        const actions = [];
        const f = fixture(live, undefined, {
            SdkMgr: { SdkMgr: { getInstance: () => assert.fail('Perk refresh uses Silver') } }
        });
        const game = f.modules.KinghtFallUIGame.default.instance.ctrGame;
        f.gameData.coin = 50;
        game.perkSilverCost = () => 2;
        game.perkRefreshesRemaining = () => 3;
        game.spendSilverOnPerk = () => { actions.push('silver'); return true; };
        f.obj.canOutBuff = Array.from({ length: count }, (_, index) => ({ id: index + 1, qua: 3, weight: 1 }));
        f.obj.requestPerkChoice('refresh', commit => assert.equal(commit(), true));
        assert.deepStrictEqual(actions, count < 4 ? [] : ['silver']);
    }
});
console.log(count+' perk runtime tests passed');
