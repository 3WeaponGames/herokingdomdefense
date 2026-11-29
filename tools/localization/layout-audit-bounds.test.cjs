'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),cp=require('node:child_process');
const root=path.resolve(__dirname,'../..');
test('layout audit accepts explicit natural unwrapped width and rejects invalid or wrapped zero bounds',t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hkd-layout-audit-'));
  t.after(()=>{assert.equal(path.dirname(path.resolve(dir)),path.resolve(os.tmpdir()));assert(path.basename(dir).startsWith('hkd-layout-audit-'));fs.rmSync(dir,{recursive:true,force:true});});
  const catalog=JSON.parse(fs.readFileSync(path.join(root,'assets/resources/localization/catalog.json'),'utf8')),input=path.join(dir,'catalog.json'),report=path.join(dir,'report.json');
  function add(key,options){catalog.entries[key]={en:'Layout check',zh:'布局检查'};catalog.labelStyles[key]={en:options};}
  function run(){fs.writeFileSync(input,JSON.stringify(catalog));const result=cp.spawnSync(process.execPath,['tools/localization/audit-project.cjs','--catalog',input,'--report',report],{cwd:root,encoding:'utf8',env:{...process.env,HKD_ARTIFACT_DIR:dir},windowsHide:true,maxBuffer:4*1024*1024});assert.ifError(result.error);return{status:result.status,report:JSON.parse(fs.readFileSync(report,'utf8'))};}
  add('audit.natural.width',{width:0,wrap:false,maxLines:1});
  const valid=run();
  assert.equal(valid.status,valid.report.errors.length?1:0);
  assert(!valid.report.errors.some(e=>e.source.startsWith('audit.')),JSON.stringify(valid.report.errors));
  assert(!valid.report.errors.some(e=>e.type==='raw-config-copy' && /:LevelCfg\.\d+\.EnemyProfiles\.\d+\.name$/.test(e.source)));
  for(const [key,options]of Object.entries({negative:{width:-1},wrapped:{width:0,wrap:true},missing:{wrap:false},height:{width:100,height:0}}))add('audit.invalid.'+key,options);
  const invalid=run();assert.equal(invalid.status,1);
  const errors=invalid.report.errors.filter(e=>e.source.startsWith('audit.'));
  assert.deepEqual(errors.map(e=>e.source),['negative','wrapped','missing','height'].map(key=>'audit.invalid.'+key+':en'));
  assert(errors.every(e=>e.type==='invalid-layout-bounds'));
  assert.deepEqual(invalid.report.errors.filter(e=>!e.source.startsWith('audit.')),valid.report.errors);
});
