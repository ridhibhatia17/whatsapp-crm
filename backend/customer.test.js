import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import Customer from './src/models/Customer.js';
import routes from './src/routes/customerRoutes.js';

test('customer creation, profile, consent-safe edits and deletion', async t => {
  const app = express();
  app.use(express.json(), routes);
  const server = app.listen(0, '127.0.0.1');
  t.after(() => {server.closeAllConnections(); server.close()});
  await new Promise(resolve => server.once('listening', resolve));
  const request = (method, path, body) => fetch('http://127.0.0.1:'+server.address().port+path, {
    method, headers: {'Content-Type':'application/json'}, body:JSON.stringify(body)
  });
  let row;
  const id = 'a'.repeat(24);
  t.mock.method(Customer, 'create', async values => {
    if (row) throw Object.assign(new Error(), {code:11000});
    return row = {_id:id,...values};
  });
  t.mock.method(Customer, 'findById', async () => row);
  t.mock.method(Customer, 'findOneAndUpdate', async (_, change) => Object.assign(row,change.$set));
  t.mock.method(Customer, 'findByIdAndDelete', async () => {
    const deleted=row; row=null; return deleted;
  });
  const sample={name:' Demo ',phone:'9999999999',serviceOptIn:true};
  assert.equal((await request('POST','/',sample)).status,201);
  assert.equal((await request('POST','/',sample)).status,409);
  assert.equal((await request('GET','/bad')).status,400);
  const path='/'+id;
  const profile=await (await request('GET',path)).json();
  assert.equal(profile.name,'Demo');
  assert.equal(profile.phone,'919999999999');
  assert.equal((await request('PUT',path,{phone:'invalid'})).status,400);
  assert.equal((await request('PUT',path,{notes:'Notes',nextServiceDate:null})).status,200);
  assert.equal(row.serviceOptIn,true);
  await request('PUT',path,{phone:'9999999998',marketingOptIn:true});
  assert.equal(row.marketingOptIn,false);
  assert.equal(row.serviceOptIn,false);
  row.optedOut=true;
  await request('PUT',path,{serviceOptIn:true,optedOut:false});
  assert.equal(row.optedOut,true);
  assert.equal(row.serviceOptIn,false);
  assert.equal((await request('DELETE',path)).status,204);
  for(const method of ['GET','PUT','DELETE']){
    assert.equal((await request(method,path,method==='PUT'?sample:undefined)).status,404);
  }
});
