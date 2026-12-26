import test from 'node:test';
import assert from 'node:assert/strict';
import { getLatestDueReminder, runReminders } from './src/services/reminderService.js';
import Customer from './src/models/Customer.js';
import Reminder from './src/models/Reminder.js';
import Template from './src/models/Template.js';
import Message from './src/models/Message.js';
import axios from 'axios';
import { dueToday } from './src/services/reminderService.js';

test('explicit date takes priority and is eligible only on its Indian calendar day',()=>{
  const c={purchaseDate:start,nextServiceDate:new Date(+start+40*day)};
  assert.equal(dueToday(c,new Date(+start+30*day)),null);
  assert.equal(dueToday(c,new Date(+start+40*day-1)),null);
  assert.ok(dueToday(c,new Date(+start+40*day)));
  assert.equal(dueToday(c,new Date(+start+41*day)),null);
  assert.equal(dueToday({purchaseDate:start},new Date(+start+31*day)),null);
});

test('scheduled template needs no chat and is submitted once on its saved date',async t=>{
  Object.assign(process.env,{WHATSAPP_MODE:'cloud',WHATSAPP_ACCESS_TOKEN:'dummy',WHATSAPP_PHONE_NUMBER_ID:'123',WHATSAPP_API_VERSION:'v25.0'});
  const customer=new Customer({name:'Customer',phone:'919999999999',serviceOptIn:true,vehicleModel:'Access',nextServiceDate:start});
  t.mock.method(Customer,'find',async()=>[customer]);
  t.mock.method(Template,'findOne',async()=>new Template({active:true,language:'en',metaTemplateName:'service_reminder_30_day'}));
  let record;
  t.mock.method(Reminder,'findOne',async()=>record);
  t.mock.method(Reminder,'create',async data=>record={...data,save:async()=>{}});
  t.mock.method(Message,'create',async data=>({...data,_id:'test',save:async()=>{}}));
  const post=t.mock.method(axios,'post',async()=>({status:200,data:{messages:[{id:'test'}]}}));
  assert.equal((await runReminders({now:start})).sent,1);
  assert.equal((await runReminders({now:start})).skipped,1);
  assert.equal(post.mock.callCount(),1);
  const payload=post.mock.calls[0].arguments[1];
  assert.equal(payload.type,'template');
  assert.equal(payload.template.name,'service_reminder_30_day');
  assert.deepEqual(payload.template.components[0].parameters.map(x=>x.text),['Customer','Access','1/1/2026']);
});

const day = 86400000;
test('Hinglish requires approval and sends a single static template without English parameters',async t=>{
  Object.assign(process.env,{WHATSAPP_MODE:'cloud',WHATSAPP_ACCESS_TOKEN:'dummy',WHATSAPP_PHONE_NUMBER_ID:'123',WHATSAPP_API_VERSION:'v25.0'});
  const customer=new Customer({name:'Test',phone:'919999999999',serviceOptIn:true,reminderLanguage:'hi',nextServiceDate:start});
  const template=new Template({name:'service_reminder_hinglish',metaTemplateName:'service_reminder_hinglish',language:'hi',active:false,reviewStatus:'PENDING',body:'Namaste'});
  t.mock.method(Customer,'find',async()=>[customer]);
  t.mock.method(Template,'findOne',async q=>q.name===template.name?template:{} );
  t.mock.method(Reminder,'findOne',async()=>null);
  t.mock.method(Reminder,'create',async data=>({...data,save:async()=>{}}));
  t.mock.method(Message,'create',async data=>({...data,_id:'test',save:async()=>{}}));
  const post=t.mock.method(axios,'post',async()=>({status:200,data:{messages:[{id:'test'}]}}));
  assert.equal((await runReminders({now:start})).skipped,1);
  template.active=true;
  template.reviewStatus='APPROVED';
  assert.equal((await runReminders({now:start})).sent,1);
  assert.equal(post.mock.callCount(),1);
  assert.deepEqual(post.mock.calls[0].arguments[1].template,{name:template.name,language:{code:'hi'}});
});
const start = new Date('2026-01-01T00:00:00+05:30');
for (const [days, number] of [[29,0],[30,1],[119,1],[120,2],[210,3],[391,5]]) {
  test('India calendar day '+days, () => {
    const due = getLatestDueReminder({ purchaseDate: start }, new Date(+start + days*day));
    assert.equal(due?.reminderNumber ?? 0, number);
    if (number) assert.equal(+due.dueAt, +start+(30+90*(number-1))*day);
  });
}

test('purchase fallback, correct message date, duplicate suppression and service reset', async t => {
  process.env.WHATSAPP_MODE = 'simulation';
  const purchaseDate = new Date(Date.now()-120*day);
  const customer = new Customer({name:'Demo', phone:'000', purchaseDate, vehicleModel:'Bike'});
  const template = new Template({name:'service_reminder_30_day',active:true,metaTemplateName:'demo',body:'Due {{serviceDate}}'});
  let record;
  const messages = [];
  t.mock.method(Template,'findOne',async()=>template);
  t.mock.method(Customer,'find',async q=>{
    assert.equal(q.serviceOptIn,true);
    assert.equal(q.optedOut,false);
    assert.ok(q.$or.some(x=>x.purchaseDate));
    return [customer];
  });
  t.mock.method(Reminder,'findOne',async()=>record);
  t.mock.method(Reminder,'create',async data=>record={...data,save:async()=>{}});
  t.mock.method(Message,'create',async data=>{
    messages.push(data.body);
    return {...data,save:async()=>{}};
  });
  assert.equal((await runReminders()).sent,1);
  assert.equal(record.reminderNumber,2);
  assert.equal((await runReminders()).skipped,1);
  customer.lastServiceDate = new Date(Date.now()-89*day);
  assert.equal((await runReminders()).matched,0);
  assert.equal(messages.length,1);
  assert.ok(messages[0].includes(new Date(+purchaseDate+120*day).toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata'})));
});


for (const [days, number] of [[30,0],[89,0],[90,1],[179,1],[180,2],[270,3]]) {
  test('Completed service takes precedence on day '+days, () => {
    const customer = {purchaseDate: new Date(+start-60*day), lastServiceDate:start};
    const due = getLatestDueReminder(customer, new Date(+start + days*day));
    assert.equal(due?.reminderNumber ?? 0, number);
    if (number) assert.equal(+due.dueAt, +start + number*90*day);
  });
}

test('A later service cancels an earlier due date even without purchase history', () => {
  const customer = {lastServiceDate:new Date(+start+80*day)};
  assert.equal(getLatestDueReminder(customer, new Date(+start+90*day)), null);
  assert.equal(+getLatestDueReminder(customer, new Date(+start+170*day)).dueAt,+start+170*day);
});
