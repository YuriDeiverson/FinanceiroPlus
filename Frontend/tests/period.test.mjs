import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
const compile=async name=>ts.transpileModule(await readFile(new URL('../src/finance/'+name+'.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const uri=text=>'data:text/javascript;base64,'+Buffer.from(text).toString('base64');
const modelURI=uri(await compile('model'));
const {overview}=await import(modelURI);
const {monthRange,inRange,rangeFlow}=await import(uri((await compile('period')).replaceAll('"./model"',JSON.stringify(modelURI)).replaceAll("'./model'",JSON.stringify(modelURI))));
const {bankColor}=await import(uri(await compile('bankColors')));
test('date ranges include both ends and respect leap years and month boundaries',()=>{
 assert.deepEqual(monthRange('2028-02'),{start:'2028-02-01',end:'2028-02-29'});
 assert.deepEqual(monthRange('2026-02'),{start:'2026-02-01',end:'2026-02-28'});
 const range={start:'2026-11-15',end:'2026-12-15'};
 assert.equal(inRange('2026-11-15',range),true);assert.equal(inRange('2026-12-15T23:00:00Z',range),true);assert.equal(inRange('2026-11-14',range),false);assert.equal(inRange('2026-12-16',range),false);
});
test('range cash flow uses actual cash dates, includes refunds, and excludes internal transfers',()=>{
 const s={entries:[],payments:[],movements:[{kind:'income',date:'2026-11-15',amount:1000},{kind:'income',date:'2026-12-15',amount:2000},{kind:'expense',date:'2026-11-15',amount:-100},{kind:'invoice',date:'2026-12-15',amount:-300},{kind:'refund',date:'2026-12-15',amount:25},{kind:'transfer',date:'2026-12-01',amount:700},{kind:'income',date:'2026-12-16',amount:900}]};
 const rows=rangeFlow(s,{start:'2026-11-15',end:'2026-12-15'});
 assert.equal(rows.length,31);assert.equal(rows.reduce((n,r)=>n+r.Receitas,0),3000);assert.equal(rows.reduce((n,r)=>n+r.Saídas,0),375);
 const long=rangeFlow(s,{start:'2026-10-20',end:'2027-01-10'});assert.equal(long.length,4);assert.equal(long.reduce((n,r)=>n+r.Receitas,0),3900);
});
test('range overview changes period income while preserving cumulative available and reserved balances',()=>{
 const s={today:'2026-12-30',entries:[{id:'old',type:'income',amount:1000,income_available:1000,received:true,date:'2026-11-10'},{id:'new',type:'income',amount:2000,income_available:2000,received:true,date:'2026-12-10'}],charges:[],payments:[],budgets:[],goals:[],balances:{available:2600,reserved:400}};
 const nov=overview(s,'2026-11',monthRange('2026-11')),dec=overview(s,'2026-12',monthRange('2026-12'));
 assert.equal(nov.income,1000);assert.equal(dec.income,2000);assert.equal(nov.available,2600);assert.equal(dec.available,2600);assert.equal(nov.reserved,400);
});
test('bank names identify the expected colors with accents and casing',()=>{
 assert.equal(bankColor('Itaú Unibanco'),'#ec7000');assert.equal(bankColor('NUbank'),'#820ad1');assert.equal(bankColor('Banco Santander'),'#ec0000');assert.equal(bankColor('Outro','','#123456'),'#123456');
});

test('closing-day purchase appears once in December while installments and cash remain separate',()=>{
 const s={today:'2026-12-30',entries:[{id:'purchase',type:'expense',category:'Feira',date:'2026-12-20',amount:300},{id:'cancelled',type:'expense',category:'Feira',amount:150,date:'2026-12-01',cancelled:true}],charges:[1,2,3].map(i=>({entry_id:'purchase',due_date:'2027-0'+i+'-28',amount:100,paid_amount:0,installment:i})),payments:[],budgets:[],goals:[],balances:{available:800,reserved:100}};
 const dec=overview(s,'2026-12'),jan=overview(s,'2027-01');
 assert.equal(dec.purchaseTotal,300);
 assert.deepEqual(dec.ranked,[{name:'Feira',value:300}]);
 assert.equal(dec.expenses,0);
 assert.equal(jan.expenses,100);
 assert.equal(jan.purchaseTotal,0);
 assert.equal(jan.available,800);
});
