const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
class Range{constructor(sh,r,c,n=1,m=1){Object.assign(this,{sh,r,c,n,m})}getValues(){return Array.from({length:this.n},(_,i)=>Array.from({length:this.m},(_,j)=>this.sh.rows[this.r+i-1]?.[this.c+j-1]??''))}setValues(a){a.forEach((row,i)=>row.forEach((v,j)=>{const idx=this.r+i-1;this.sh.rows[idx]??=[];this.sh.rows[idx][this.c+j-1]=v}));return this}setValue(v){return this.setValues([[v]])}getValue(){return this.getValues()[0][0]}createTextFinder(id){const self=this;return {matchEntireCell(){return this},findNext(){return self.getValues().flat().includes(id)?{}:null}}}}
class Sheet{rows=[];getLastRow(){return this.rows.length}getRange(r,c,n,m){return new Range(this,r,c,n,m)}appendRow(a){this.rows.push(a)}}
const sheets=new Map(),ss={getSheetByName:n=>sheets.get(n),insertSheet:n=>{const sh=new Sheet();sheets.set(n,sh);return sh;}};
const ctx=vm.createContext({ss,console,LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})},SpreadsheetApp:{flush(){}}});vm.runInContext(fs.readFileSync(__dirname+'/../backend/Codigo.gs','utf8'),ctx);
const run=s=>vm.runInContext(s,ctx);const make=(s,a='AUDITOR 1')=>({sucursal:s,auditor:a,items:[{codigo:'P1',cantTeorica:3,cantFisica:0,serialesTeoricos:[],serialesEscaneados:[]}],sobrantes:[],cruces:[]});
function init(s,a){ctx.input=make(s,a);return run('guardarSesionPistoleoVivo_(ss,input)')}
function send(p){ctx.input=p;return run('aplicarDisparoEnVivo_(ss,input)')}
function read(s){ctx.input=s;return run('obtenerSesionPistoleoVivo_(ss,input)')}
init('ALTAVISTA');init('UNISUR 1');const event={sucursal:'ALTAVISTA',auditor:'AUDITOR 1',eventId:'test-1',tipo:'ITEM_OK',codigo:'P1'};send(event);send(event);assert.equal(read('ALTAVISTA').items[0].cantFisica,1);assert.equal(read('UNISUR 1').items[0].cantFisica,0);console.log('PASS sedes independientes y evento repetido');
init('ALTAVISTA','AUDITOR 2');send({...event,auditor:'AUDITOR 2',eventId:'test-2'});assert.equal(read('ALTAVISTA').items[0].cantFisica,2);assert.equal(read('ALTAVISTA').items[0].cantTeorica,3);console.log('PASS dos carriles / teórico compartido');
send({...event,eventId:'test-3',tipo:'DESHACER_ITEM'});assert.equal(read('ALTAVISTA').items[0].cantFisica,1);console.log('PASS reversión');
assert.throws(()=>send({...event,sucursal:'OTRA',eventId:'x'}));assert.equal(read('ALTAVISTA').items[0].cantFisica,1);console.log('PASS sede inexistente rechazada');
ctx.input=make('GRANDE');ctx.input.items[0].observacion='x'.repeat(226000);assert.throws(()=>run('guardarSesionPistoleoVivo_(ss,input)'));assert.equal(read('ALTAVISTA').items[0].cantFisica,1);console.log('PASS límite sin sobrescribir otra sede');
