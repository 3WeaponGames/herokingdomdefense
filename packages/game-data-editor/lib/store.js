'use strict';
const fs=require('fs'),path=require('path'),crypto=require('crypto');
const JSONDocument=require('./json-document');
const MapCatalog=require('./map-catalog');
const {withAttackTime}=require('./unit-records');
const clone=v=>v===undefined?undefined:JSON.parse(JSON.stringify(v));
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const hash=text=>crypto.createHash('sha256').update(text).digest('hex');
const defaults=()=>({version:1,timings:{},parameters:{},perks:{}});
const files={A:'assets/KinghtFallConfig/GameJsonCfg.json',catalog:'assets/resources/localization/catalog.json'};
function readJournal(file) {
    const journal=JSON.parse(fs.readFileSync(file,'utf8'));
    const revision=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
    if(!journal||!['prepared','recovery-required','complete','rolled-back','recovered'].includes(journal.status)||
        !Array.isArray(journal.files)||!journal.files.length||
        !journal.files.every(entry=>entry&&typeof entry.path==='string'&&entry.path&&revision(entry.before)&&revision(entry.after))||
        new Set(journal.files.map(entry=>entry.path)).size!==journal.files.length) {
        throw Error('Invalid transaction journal: '+file);
    }
    return journal;
}
function writeJournal(file,journal) {
    const temporary=file+'.'+crypto.randomBytes(8).toString('hex')+'.tmp';
    try {
        fs.writeFileSync(temporary,JSON.stringify(journal,null,2),{encoding:'utf8',flag:'wx'});
        fs.renameSync(temporary,file);
    } finally {
        if(fs.existsSync(temporary))fs.unlinkSync(temporary);
    }
}
function issueKey(i){return [i.doc,JSON.stringify(i.path||[]),i.message].join(':');}
function issueValue(documents,issue){let value=documents[issue.doc]&&documents[issue.doc].data;for(const key of issue.path||[]){if(value==null)return undefined;value=value[key];}return value;}

function diskConflict(file, field) {
    const location = field.length ? field.join(' / ') : 'the document';
    return Error(file+' changed outside these panels. The saved file and this draft both changed '+location+'. Your drafts are retained.');
}
function stableBuildingLevels(field, before, draft, saved) {
    if (field.length !== 3 || field[0] !== 'BuildEnum' || field[2] !== 'levelList') return false;
    const ids = new Set();
    return before.every((row,index)=>{
        if(!row||!own(row,'index')||ids.has(row.index)||!draft[index]||!saved[index])return false;
        ids.add(row.index);
        return ['ID','index','level','Skin'].every(key=>JSONDocument.equal(row[key],draft[index][key])&&JSONDocument.equal(row[key],saved[index][key]));
    });
}
function mergePublishedCampaign(source, overrides, published) {
    const {GameTools: previousTools, ...before} = source.original;
    const {GameTools: savedTools, ...saved} = published.original;
    const {GameTools: unused, ...draft} = source.data;
    const conflict = field => diskConflict(source.path, field);
    const atomicBuilding = (field, previous, edited, current) => field[0] === 'BuildEnum' &&
        (field.length === 2 && previous && edited && current && ['enumKey','enumValue'].some(key=>
            !JSONDocument.equal(previous[key],edited[key]) || !JSONDocument.equal(previous[key],current[key])) ||
        field.length === 5 && field[2] === 'levelList' && field[4] === 'Nightlight');
    const data = clone(JSONDocument.merge(before, draft, saved, conflict, atomicBuilding, stableBuildingLevels));
    if (savedTools !== undefined) data.GameTools = clone(savedTools);
    if (JSONDocument.equal(previousTools, savedTools)) {
        return {A:{...published, data}, overrides:{...overrides, revision:published.revision}};
    }

    // Empty override tables are virtual until the first actual settings edit.
    const edited = previousTools === undefined
        ? Object.fromEntries(Object.entries(overrides.data).filter(([key, value])=>!JSONDocument.equal(value, overrides.original[key])))
        : overrides.data;
    const atomic = field => field[0] === 'timings' && field.length === 2 ||
        field[0] === 'unitProfiles' && field[1] === 'entries' && field[3] === 'timing' && field.length === 4 ||
        field[0] === 'unitTypes' && field[2] === 'damageTaken' && field.length === 3;
    const original = savedTools === undefined ? defaults() : clone(savedTools);
    const merged = JSONDocument.merge(previousTools === undefined ? {} : previousTools, edited, savedTools, field=>conflict(['GameTools', ...field]), atomic);
    return {A:{...published, data}, overrides:{...overrides, original, data:merged === undefined ? defaults() : clone(merged), revision:published.revision}};
}

class Store {
    constructor(root,options){this.root=path.resolve(root);this.options=options||{};this.version=0;this.documents={};this.undoStack=[];this.redoStack=[];this.load();}
    absolute(relative){const result=path.resolve(this.root,relative);if(!result.startsWith(this.root+path.sep))throw Error('Path leaves project');return result;}
    backupFolder(){return this.options.backupRoot?path.resolve(this.options.backupRoot):this.absolute('local/game-data-editor/backups');}
    readDocument(id,relative){const file=this.absolute(relative),text=fs.readFileSync(file,'utf8'),data=JSON.parse(text.replace(/^\uFEFF/,''));return{id,path:relative,original:clone(data),data,text,revision:hash(text)};}
    load(){
        const maps=Object.keys(this.documents).filter(id=>id.indexOf('map:')===0).map(id=>({id,path:this.documents[id].path}));
        const documents={};Object.keys(files).forEach(id=>{documents[id]=this.readDocument(id,files[id]);});
        maps.forEach(m=>{documents[m.id]=this.readDocument(m.id,m.path);});
        const original=documents.A.data.GameTools===undefined?defaults():clone(documents.A.data.GameTools);
        documents.overrides={id:'overrides',path:files.A+'#GameTools',original:clone(original),data:original,revision:documents.A.revision,virtual:true};
        this.documents=documents;
        this.undoStack=[];this.redoStack=[];this.version++;return this.snapshot();
    }
    checkVersion(request){if(!request||request.version!==this.version)throw Error('Another panel changed these drafts. Refresh this panel and try again.');}
    addMap(id){
        if(!MapCatalog.has(id))throw Error('Unknown playable map');const key='map:'+id;
        if(!this.documents[key]){this.documents[key]=this.readDocument(key,'assets/KinghtFallIconMap/'+id+'.prefab');this.version++;}
        return this.snapshot();
    }
    changes(){const result=[];Object.keys(this.documents).forEach(id=>JSONDocument.diff(this.documents[id].original,this.documents[id].data).forEach(change=>result.push(Object.assign({doc:id},change))));return result;}
    currentState(){return Object.fromEntries(Object.entries(this.documents).map(([id,doc])=>[id,doc.data]));}
    draftState(){return clone(this.currentState());}
    editSnapshot(request,before){return this.snapshot(request.draftOnly?{draftOnly:true,before}:undefined);}
    // Only the store owns these states. Edits copy the affected paths, so undo
    // history can share the untouched data.
    restore(state){Object.keys(state).forEach(id=>{if(this.documents[id])this.documents[id].data=state[id];});this.version++;}
    change(request){
        this.checkVersion(request);
        const before=this.currentState(),next={...before};
        const snapshot=()=>this.editSnapshot(request,before);
        if(!Array.isArray(request.edits)||!request.edits.length)return snapshot();
        request.edits.forEach(edit=>{
            if(!own(next,edit.doc))throw Error('Unknown document');
            if(edit.doc==='A'&&edit.path&&edit.path[0]==='GameTools')throw Error('Edit runtime overrides through the overrides document');
            if(Array.isArray(edit.path)&&!edit.path.length&&edit.doc.indexOf('map:')===0){if(!Array.isArray(edit.value)||edit.remove)throw Error('A complete serialized map is required');next[edit.doc]=clone(edit.value);return;}
            const doc=next[edit.doc];
            const attackTime=edit.doc==='overrides'&&Array.isArray(edit.path)&&edit.path.length===2&&edit.path[0]==='timings'&&
                (edit.remove||edit.value&&own(edit.value,'attack')&&Object.keys(edit.value).length===1&&edit.value.attack!==undefined);
            if(attackTime){
                const timing=withAttackTime(doc.timings&&doc.timings[edit.path[1]],edit.remove?undefined:edit.value.attack);
                next[edit.doc]=JSONDocument.withEdit(doc,edit.path,timing,timing===undefined);
            }else next[edit.doc]=JSONDocument.withEdit(doc,edit.path,clone(edit.value),edit.remove);
        });
        const profiles=require('./unit-profiles');
        if(request.edits.some(profiles.affectsResolution)){
            // Profile resolution can update fields outside the edited path.
            next.A=clone(next.A);next.overrides=clone(next.overrides);
            profiles.reconcile(before,next);
        }
        if(JSONDocument.equal(next,before))return snapshot();
        const group=request.draftOnly&&request.undoGroup;
        const continued=group&&this.undoGroup&&this.undoGroup.id===group&&this.undoGroup.version===this.version;
        if(!continued){
            this.undoStack.push(before);
            if(this.undoStack.length>100)this.undoStack.shift();
        }
        const returned=continued&&JSONDocument.equal(next,this.undoStack[this.undoStack.length-1]);
        if(returned)this.undoStack.pop();
        this.redoStack=[];
        this.restore(next);
        this.undoGroup=group&&!returned?{id:group,version:this.version}:null;
        return snapshot();
    }
    undo(request){this.checkVersion(request);const before=this.currentState();if(this.undoStack.length){this.redoStack.push(before);this.restore(this.undoStack.pop());}return this.editSnapshot(request,before);}
    redo(request){this.checkVersion(request);const before=this.currentState();if(this.redoStack.length){this.undoStack.push(before);this.restore(this.redoStack.pop());}return this.editSnapshot(request,before);}
    discard(request){this.checkVersion(request);const before=this.currentState();Object.keys(this.documents).forEach(id=>{this.documents[id].data=clone(this.documents[id].original);});this.undoStack=[];this.redoStack=[];this.version++;return this.editSnapshot(request,before);}
    refresh(){if(this.changes().length)throw Error('Save or discard drafts before reloading files');return this.load();}
    sync(){
        if(!this.redoStack.length&&!this.changes().length&&Object.values(this.documents).some(d=>!d.virtual&&hash(fs.readFileSync(this.absolute(d.path),'utf8'))!==d.revision))return this.load();
        return this.snapshot();
    }
    recoveries(){
        const primary=this.backupFolder(),legacy=this.absolute('local/game-data-editor/backups');
        return [...new Set([primary,legacy])].flatMap(folder=>{
            if(!fs.existsSync(folder))return [];
            return fs.readdirSync(folder,{withFileTypes:true}).filter(d=>d.isDirectory()).map(d=>{
                const location=path.join(folder,d.name),id=(folder===primary?'':'legacy:')+d.name;
                try {
                    const journal=readJournal(path.join(location,'transaction.json'));
                    return ['prepared','recovery-required'].includes(journal.status)?{id,location,status:journal.status,files:journal.files.map(file=>file.path)}:null;
                } catch(error) {
                    return error.code==='ENOENT'?null:{id,location,status:'invalid',files:[]};
                }
            }).filter(Boolean);
        });
    }

    recover(request){
        this.checkVersion(request);if(this.changes().length)throw Error('Discard drafts before recovering an interrupted save');
        const recovery=this.recoveries().find(r=>r.id===request.id);if(!recovery)throw Error('Unknown recovery transaction');
        if(recovery.status==='invalid')throw Error('The interrupted save journal could not be read. The backup is retained at '+recovery.location);
        const folder=recovery.location,journalFile=path.join(folder,'transaction.json'),journal=readJournal(journalFile);
        if(!['prepared','recovery-required'].includes(journal.status))throw Error('Another editor resolved this interrupted save. Refresh the recovery list.');
        const files=journal.files.map(f=>{const file=this.absolute(f.path),backup=path.resolve(folder,f.path);if(!backup.startsWith(folder+path.sep))throw Error('Invalid recovery path');const before=fs.readFileSync(backup,'utf8'),current=fs.readFileSync(file,'utf8');if(hash(before)!==f.before)throw Error('Recovery backup failed verification: '+f.path);if(hash(current)!==f.before&&hash(current)!==f.after)throw Error('External changes prevent automatic recovery: '+f.path);return{file,before,revision:hash(current),changed:hash(current)!==f.before};});
        // Recovery is an explicit UI action. Opening an editor never runs this.
        files.forEach(f=>{let temp;try{if(f.changed){temp=f.file+'.game-tools-recover-'+crypto.randomBytes(8).toString('hex')+'.tmp';fs.writeFileSync(temp,f.before,{encoding:'utf8',flag:'wx'});}if(hash(fs.readFileSync(f.file,'utf8'))!==f.revision)throw Error('File changed during recovery: '+f.file);if(temp)fs.renameSync(temp,f.file);}finally{if(temp&&fs.existsSync(temp))fs.unlinkSync(temp);}});
        journal.status='recovered';writeJournal(journalFile,journal);return Object.assign(this.load(),{result:{recovered:true,files:journal.files.map(f=>f.path)}});
    }
    validate(originalDocuments,changes=this.changes()){
        const validators=this.options.validators||[], docs={}, baseline={};
        Object.keys(this.documents).forEach(id=>{docs[id]={data:this.documents[id].data};baseline[id]={data:(originalDocuments||this.documents)[id].original};});
        const all=[];
        validators.forEach(validate=>{
            const previous=new Set(validate(baseline,[]).map(issueKey));
            validate(docs,changes).forEach(issue=>{const item=Object.assign({},issue);if(previous.has(issueKey(issue))&&item.severity==='error'&&JSONDocument.equal(issueValue(baseline,issue),issueValue(docs,issue))){item.severity='warning';item.existing=true;}all.push(item);});
        });
        return all;
    }
    saveCandidate(){
        // Merge supported disjoint edits and refresh untouched inputs in
        // isolation. A failed save must retain the draft and undo/redo history.
        const documents=require('./nightlight-save-merge').documents(this)||Object.assign({},this.documents);
        const overridesChanged=!JSONDocument.equal(documents.overrides.original,documents.overrides.data);
        Object.keys(documents).filter(id=>!documents[id].virtual).forEach(id=>{
            const d=documents[id],text=fs.readFileSync(this.absolute(d.path),'utf8');
            const revision=hash(text);if(revision===d.revision)return;
            const dirty=!JSONDocument.equal(d.original,d.data)||(id==='A'&&overridesChanged);
            const data=JSON.parse(text.replace(/^\uFEFF/,''));
            const published={id,path:d.path,original:clone(data),data,text,revision};
            if(dirty&&id==='A'){
                Object.assign(documents,mergePublishedCampaign(d,documents.overrides,published));return;
            }
            if(dirty)published.data=clone(JSONDocument.merge(d.original,d.data,data,field=>diskConflict(d.path,field)));
            documents[id]=published;
            if(id==='A'){
                const original=data.GameTools===undefined?defaults():clone(data.GameTools);
                documents.overrides={id:'overrides',path:files.A+'#GameTools',original:clone(original),data:original,revision:documents.A.revision,virtual:true};
            }
        });
        return Object.assign(Object.create(Object.getPrototypeOf(this)),this,{documents});
    }
    snapshot({draftOnly=false,before}={}){
        const changes=this.changes();
        const detachedChanges=changes.map(change=>({...change,before:clone(change.before),after:clone(change.after)}));
        const result={version:this.version,dirty:changes.length>0,changes:detachedChanges,canUndo:this.undoStack.length>0,canRedo:this.redoStack.length>0,root:this.root};
        if(draftOnly&&before){
            const documentChanges=Object.entries(this.documents).flatMap(([doc,d])=>
                JSONDocument.diff(before[doc],d.data).map(change=>({doc,path:change.path,after:clone(change.after)})));
            return {...result,draftOnly,documentChanges};
        }
        const documents=Object.fromEntries(Object.entries(this.documents).map(([id,d])=>
            [id,{path:d.path,data:clone(d.data),revision:d.revision,virtual:!!d.virtual}]));
        if(draftOnly)return {...result,draftOnly,documents};
        return {...result,documents,issues:this.validate(undefined,changes),recoveries:this.recoveries()};
    }
    save(request){
        this.checkVersion(request);if(!this.changes().length)return Object.assign(this.snapshot(),{result:{saved:false,noChanges:true}});
        if(this.recoveries().length)throw Error('Recover the interrupted save before saving further edits');
        const candidate=this.saveCandidate();
        const checkProfileReferences=require('./unit-profiles').checkRemovals(this.root,candidate.documents.A.original,candidate.draftState(),this.options.profileDrafts&&this.options.profileDrafts());
        // Keep the old baseline for advisory classification: broken references
        // introduced externally must not become "existing" warnings by refresh.
        const issues=candidate.validate(this.documents),errors=issues.filter(i=>i.severity==='error');if(errors.length)throw Error('Fix validation errors before saving: '+errors.slice(0,5).map(i=>i.message).join('; '));
        const values=candidate.draftState();
        if(!JSONDocument.equal(candidate.documents.overrides.original,values.overrides)) {
            if(JSONDocument.equal(values.overrides,defaults()))delete values.A.GameTools;
            else values.A.GameTools=clone(values.overrides);
        }
        const prepared=[];
        Object.keys(candidate.documents).filter(id=>!candidate.documents[id].virtual).forEach(id=>{
            const d=candidate.documents[id];if(JSONDocument.equal(d.original,values[id]))return;
            const file=this.absolute(d.path),current=fs.readFileSync(file,'utf8');
            if(hash(current)!==d.revision)throw Error(d.path+' changed outside these panels. Save cancelled; your drafts are retained.');
            const text=JSONDocument.patch(d.text,d.original,values[id]);prepared.push({id,path:d.path,file,before:d.text,after:text});
        });
        if(!prepared.length)return Object.assign(this.load(),{result:{saved:false,noChanges:true}});
        // Check all read dependencies too: a referenced unit/map/translation could
        // have changed even when its own document has no draft edit.
        const physical=Object.values(candidate.documents).filter(d=>!d.virtual);
        const checkRevision=(file,relative,revision)=>{
            if(hash(fs.readFileSync(file,'utf8'))!==revision)throw Error(relative+' changed again during save. Save cancelled; your drafts are retained. Please retry.');
        };
        physical.forEach(d=>checkRevision(this.absolute(d.path),d.path,d.revision));
        const stamp=new Date().toISOString().replace(/[:.]/g,'-')+'-'+crypto.randomBytes(3).toString('hex');
        const backupDir=path.join(this.backupFolder(),stamp);fs.mkdirSync(backupDir,{recursive:true});
        const journal={version:1,status:'prepared',files:prepared.map(p=>({path:p.path,before:hash(p.before),after:hash(p.after)}))};
        const journalFile=path.join(backupDir,'transaction.json');
        const committed=[];
        try {
            prepared.forEach(p=>{const backup=path.join(backupDir,p.path);fs.mkdirSync(path.dirname(backup),{recursive:true});fs.writeFileSync(backup,p.before,'utf8');p.temp=p.file+'.game-tools-'+stamp+'.tmp';fs.writeFileSync(p.temp,p.after,'utf8');});
            writeJournal(journalFile,journal);
            prepared.forEach((p,index)=>{if(this.options.beforeCommit)this.options.beforeCommit(index,p);checkProfileReferences();if(hash(fs.readFileSync(p.file,'utf8'))!==hash(p.before))throw Error('File changed during save: '+p.path);fs.renameSync(p.temp,p.file);committed.push(p);});
            const written=new Map(prepared.map(p=>[p.id,hash(p.after)]));
            physical.forEach(d=>checkRevision(this.absolute(d.path),d.path,written.get(d.id)||d.revision));
            checkProfileReferences();
            journal.status='complete';writeJournal(journalFile,journal);
        } catch(error) {
            const recovery=[];
            committed.reverse().forEach(p=>{try{
                checkRevision(p.file,p.path,hash(p.after));
                fs.writeFileSync(p.temp,p.before,{encoding:'utf8',flag:'wx'});
                checkRevision(p.file,p.path,hash(p.after));
                fs.renameSync(p.temp,p.file);
            }catch(e){recovery.push(p.path);}});
            prepared.forEach(p=>{if(p.temp&&fs.existsSync(p.temp))fs.unlinkSync(p.temp);});
            journal.status=recovery.length?'recovery-required':'rolled-back';journal.error=error.message;journal.recovery=recovery;
            writeJournal(journalFile,journal);
            throw Error(error.message+' Drafts retained. Backup: '+backupDir+(recovery.length?' Manual recovery required for '+recovery.join(', '):''));
        }
        return Object.assign(this.load(),{result:{saved:true,files:prepared.map(p=>p.path),backup:backupDir,reloadRequired:true}});
    }
}
module.exports={Store,files,defaults,hash};
