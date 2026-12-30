import {test} from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {randomUUID} from "node:crypto";
import {PGlite} from "@electric-sql/pglite";
const USER='10000000-0000-4000-8000-000000000001',DASH='20000000-0000-4000-8000-000000000001';
const migration=async name=>readFile(new URL(`../migrations/${name}`,import.meta.url),'utf8');
async function fixture(){const db=new PGlite();await db.exec(`CREATE TABLE dashboards(id uuid PRIMARY KEY,created_by uuid);CREATE TABLE user_dashboards(user_id uuid,dashboard_id uuid,role text);INSERT INTO dashboards VALUES('${DASH}','${USER}');INSERT INTO user_dashboards VALUES('${USER}','${DASH}','owner');`);await db.exec(await migration('001_finance_ecosystem.sql'));try { await db.exec(await migration('002_planning_reviews.sql')); } catch(e) { throw new Error(e.code+': '+e.message+' '+(e.where||'')); } return db;}
const execute=async(db,action,payload,id=randomUUID())=>(await db.query('SELECT finance_execute($1,$2,$3,$4,$5) r',[USER,DASH,action,JSON.stringify(payload),id])).rows[0].r;
const snapshot=async db=>(await db.query('SELECT finance_snapshot($1,$2) r',[USER,DASH])).rows[0].r;
test('accounts, salary distribution, reserved funding and investment redemption conserve money',async()=>{
 const db=await fixture();try{
  let s=await snapshot(db);assert.equal(s.version,3);const account=s.accounts[0].id,today=s.today;
  const goal=await execute(db,'save_goal',{name:'Seguro anual',kind:'sinking',target:1200,deadline:'2027-12-01',monthly_contribution:100});
  await execute(db,'save_allocation_profile',{category:'Salário',available_percent:70,goals:[{goal_id:goal.id,percent:10}]});
  const salary=await execute(db,'add_entry',{type:'income',description:'Salário',amount:5000,date:today,category:'Salário'});
  s=await snapshot(db);assert.equal(s.balances.available,3500);assert.equal(s.balances.reserved,1500);assert.equal(s.movements.reduce((n,m)=>n+Number(m.amount),0),5000);assert.equal(s.income_allocations[0].amount,500);
  await execute(db,'release_income',{id:salary.id,amount:200});s=await snapshot(db);assert.equal(s.balances.available,3700);assert.equal(s.income_allocations[0].amount,500);
  const checking=await execute(db,'save_account',{name:'Carteira',kind:'cash',date:today,opening_balance:0});
  await execute(db,'transfer',{from_account:account,to_account:checking.id,date:today,amount:100});s=await snapshot(db);assert.equal(s.balances.available,3700);assert.equal(s.balances.account_total,5000);
  const investment=await execute(db,'save_account',{name:'Investimentos',kind:'investment',date:today,opening_balance:0});
  await execute(db,'transfer',{from_account:account,to_account:investment.id,date:today,amount:200,funding_type:'income',funding_id:salary.id});
  s=await snapshot(db);assert.equal(s.balances.available,3700);assert.equal(s.balances.reserved,1300); // original reserved 1300 after first release, contribution only changes location
  const beforeIncome=s.entries.filter(e=>e.type==='income').reduce((n,e)=>n+Number(e.amount),0);
  await execute(db,'save_allocation_profile',{category:'Rendimentos',available_percent:0,goals:[{goal_id:goal.id,percent:50}]});
  await execute(db,'transfer',{from_account:investment.id,to_account:account,date:today,amount:220,principal:200,remaining_balance:0,release_principal:false});
  s=await snapshot(db);assert.equal(s.balances.account_total,5020);assert.equal(s.balances.available,3700);assert.equal(s.balances.reserved,1320);assert.equal(s.entries.filter(e=>e.type==='income').reduce((n,e)=>n+Number(e.amount),0),beforeIncome+20);
  assert.equal(s.movements.filter(m=>m.account_id===investment.id).reduce((n,m)=>n+Number(m.amount),0),0);
  const profit=s.entries.find(e=>e.category==='Rendimentos');assert.equal(s.income_allocations.find(a=>a.entry_id===profit.id).amount,10);await assert.rejects(execute(db,'refund_entry',{id:profit.id,date:today,reason:'Correção deve preservar o resgate'}));
  const rec=await execute(db,'reconcile',{account_id:checking.id,date:today,observed:95,adjust:true,reason:'Conferência manual de dinheiro'});assert.ok(rec.id);s=await snapshot(db);assert.equal(s.balances.available,3695);assert.equal(s.balances.account_total,5015);
  await db.exec(await migration('002_planning_reviews.sql'));assert.equal((await snapshot(db)).balances.account_total,5015);
 }finally{await db.close();}
});
test('income forecasts confirm once, apply distributions and enforce dashboard access',async()=>{
 const db=await fixture();try {
  let s=await snapshot(db),today=s.today;const month=today.slice(0,7)+'-01',day=Number(today.slice(8));
  await execute(db,'save_allocation_profile',{category:'Salário',available_percent:80,goals:[]});
  const plan=await execute(db,'save_income_plan',{name:'Salário previsto',amount:3000,category:'Salário',day,start_month:month,reliable:true,active:true});
  const id=randomUUID(),payload={plan_id:plan.id,occurrence:today,date:today,amount:3200};
  await execute(db,'receive_plan',payload,id);await execute(db,'receive_plan',payload,id);s=await snapshot(db);
  assert.equal(s.entries.length,1);assert.equal(s.entries[0].income_plan_id,plan.id);assert.equal(s.entries[0].income_available,2560);assert.equal(s.balances.reserved,640);
  await assert.rejects(execute(db,'receive_plan',payload));
  const invalid={type:'income',description:'Outra categoria',amount:100,date:today,category:'Presente',income_plan_id:plan.id,plan_date:today};await assert.rejects(execute(db,'add_entry',invalid));assert.equal((await snapshot(db)).entries.length,1);
  await assert.rejects(db.query('SELECT finance_snapshot($1,$2)',['90000000-0000-4000-8000-000000000001',DASH]));
  await assert.rejects(db.query('SELECT finance_execute($1,$2,$3,$4,$5)',['90000000-0000-4000-8000-000000000001',DASH,'save_settings','{}',randomUUID()]));
 }finally{await db.close();}
});
test('refunds and payment reversals preserve originals and do not fabricate cash',async()=>{
 const db=await fixture();try{
  let s=await snapshot(db),today=s.today;
  await execute(db,'add_entry',{type:'income',description:'Saldo recebido',amount:2000,date:today,category:'Salário'});
  const card=await execute(db,'save_card',{name:'Principal',credit_limit:1000,closing_day:31,due_day:5});
  const purchase=await execute(db,'add_entry',{type:'expense',description:'Compra',amount:300,date:today,method:'credit',card_id:card.id,installments:3});
  await execute(db,'pay_invoice',{card_id:card.id,invoice_month:'2035-12-01',amount:50});
  s=await snapshot(db);const payment=s.payments.find(p=>p.kind==='invoice');assert.equal(s.balances.available,1950);
  const key=randomUUID();await execute(db,'refund_entry',{id:purchase.id,date:today,reason:'Compra cancelada pelo estabelecimento'},key);await execute(db,'refund_entry',{id:purchase.id,date:today,reason:'Compra cancelada pelo estabelecimento'},key);
  s=await snapshot(db);assert.equal(s.refunds.length,1);assert.equal(s.balances.available,1950);assert.equal(s.card_credits[0].remaining,50);assert.equal(s.entries.find(e=>e.id===purchase.id).cancelled,true);assert.equal(s.payments.length,1);
  const next=await execute(db,'add_entry',{type:'expense',description:'Outra compra',amount:30,date:today,method:'credit',card_id:card.id});s=await snapshot(db);assert.equal(s.card_credits[0].remaining,20);assert.equal(s.charges.find(c=>c.entry_id===next.id).paid_amount,30);assert.equal(s.balances.available,1950);
  await assert.rejects(execute(db,'reverse_payment',{id:payment.id,date:today,reason:'Não permitido pois a compra foi estornada'}));
  const pix=await execute(db,'add_entry',{type:'expense',description:'Conta PIX',amount:100,date:today,method:'PIX',paid:true});s=await snapshot(db);const pp=s.payments.find(p=>p.kind==='expense');assert.equal(s.balances.available,1850);
  await execute(db,'reverse_payment',{id:pp.id,date:today,reason:'Pagamento não foi concluído no banco'});s=await snapshot(db);assert.equal(s.balances.available,1950);assert.equal(s.charges.find(c=>c.entry_id===pix.id).paid_amount,0);assert.equal(s.reversals.length,1);assert.ok(s.audit.some(a=>a.action==='reverse_payment'));
 }finally{await db.close();}
});
test('guided closing requires review, blocks backdating, and keeps previous revisions immutable',async()=>{
 const db=await fixture();try{
  await snapshot(db);
  await execute(db,'add_entry',{type:'income',description:'Salário histórico',amount:500,date:'2024-01-01',category:'Salário'});
  await execute(db,'add_entry',{type:'expense',description:'Despesa histórica',amount:100,date:'2024-01-10',method:'PIX',paid:true});
  await assert.rejects(execute(db,'close_month',{month:'2024-01-01',checklist:{}}));
  const checklist={transactions:true,accounts:true,payments:true,reserves:true,reviewed:true};
  await execute(db,'save_review',{kind:'weekly',date:'2024-01-20',checklist,notes:'Conferido'});
  await execute(db,'close_month',{month:'2024-01-01',checklist,notes:'Fechamento conferido'});let s=await snapshot(db);const original=JSON.stringify(s.closures[0].summary);assert.equal(s.closures[0].revision,1);assert.equal(s.closures[0].summary.expenses,100);
  await assert.rejects(execute(db,'add_entry',{type:'expense',description:'Correção',amount:30,date:'2024-01-20',method:'PIX'}));
  await execute(db,'reopen_month',{month:'2024-01-01',reason:'Incluir lançamento esquecido'});
  await execute(db,'add_entry',{type:'expense',description:'Correção',amount:30,date:'2024-01-20',method:'PIX'});
  await execute(db,'close_month',{month:'2024-01-01',checklist,notes:'Fechamento corrigido'});s=await snapshot(db);assert.equal(s.closures.length,2);assert.equal(s.closures.find(c=>c.revision===2).summary.expenses,130);assert.equal(JSON.stringify(s.closures.find(c=>c.revision===1).summary),original);
 }finally{await db.close();}
});
