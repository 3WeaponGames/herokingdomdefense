'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),Picker=require('../worlds/unit-picker');
class Element{constructor(tag,text,cls){this.tagName=tag;this.className=cls||'';this.children=[];this.attributes={};this._text=text||'';}appendChild(child){child.parentNode=this;this.children.push(child);return child;}setAttribute(key,value){this.attributes[key]=String(value);}set textContent(value){this._text=value;this.children=[];}get textContent(){return this._text+this.children.map(c=>c.textContent).join('');}}
function fixture(){const fields={},buttons={},calls=[],el=(...args)=>new Element(...args),host=el('div'),roles=['fighter','guardian','vanguard','skirmisher','bruiser','mystic'],units=[1,2].flatMap(group=>roles.map((role,index)=>({id:group*10+index,name:group===1?'Green Slime':'Fire Lizard',description:group===1?'Forest creature':'Desert creature',modelKey:'group:'+group,unitType:role,unitTypeName:role[0].toUpperCase()+role.slice(1),fightingProfile:true,defaultProfile:group===2&&role==='vanguard'}))),c={el,button(parent,text,fn){const b=el('button',text);b.onclick=fn;parent.appendChild(b);buttons[text]=b;return b;},field(parent,name,value,fn,choices){const label=el('label'),span=el('span',name),select=el('select');select.value=String(value);select.change=fn;label.appendChild(span);label.appendChild(select);parent.appendChild(label);for(const choice of choices){const option=el('option',choice.label);option.value=String(choice.value);select.appendChild(option);}fields[name]=select;return select;},manageProfiles(id){calls.push(['profiles',id]);}};Picker.unitField(c,host,units,11,id=>calls.push(['change',id]),()=>calls.push(['switch']));return{c,host,fields,buttons,calls};}
test('search, Switch and Profiles share the top row; Unit and Profile have independent selectors below',()=>{const f=fixture(),row=f.host.children[0],toolbar=row.children[0],fields=row.children[1];assert.equal(toolbar.children[0].tagName,'input');assert.equal(f.buttons.Switch.parentNode,toolbar);assert.equal(f.buttons['Profiles…'].parentNode,toolbar);assert.equal(f.fields.Unit.parentNode.parentNode,fields);assert.equal(f.fields.Profile.parentNode.parentNode,fields);assert.deepEqual(f.fields.Unit.children.map(o=>o.textContent),['Green Slime','Fire Lizard']);assert.deepEqual(f.fields.Profile.children.map(o=>o.textContent),['Fighter','Guardian','Vanguard','Skirmisher','Bruiser','Mystic']);assert.deepEqual(f.calls,[]);});
test('changing units selects their saved default and keeps explicit profile edits scoped to the current row',()=>{
 const f=fixture();
 f.fields.Unit.change('group:2');
 assert.deepEqual(f.calls.at(-1),['change',22]);
 assert.equal(f.fields.Profile.value,'default');
 f.fields.Profile.change('25');
 assert.deepEqual(f.calls.at(-1),['change',25]);
 f.buttons['Profiles…'].onclick();
 assert.deepEqual(f.calls.at(-1),['profiles',25]);
 f.fields.Unit.change('group:1');
 assert.deepEqual(f.calls.at(-1),['change',10]);
 f.fields.Unit.change('group:2');
 assert.deepEqual(f.calls.at(-1),['change',22]);
 f.buttons.Switch.onclick();
 assert.deepEqual(f.calls.at(-1),['switch']);
});
test('search filters unit names and descriptions without changing the selected profile',()=>{const f=fixture(),search=f.host.children[0].children[0].children[0];search.value='desert';search.oninput();assert.equal(f.fields.Unit.children.length,2,'the selected unit stays visible alongside the search match');search.value='missing';search.oninput();assert.deepEqual(f.fields.Unit.children.map(o=>o.textContent),['Green Slime']);assert.deepEqual(f.calls,[]);});
