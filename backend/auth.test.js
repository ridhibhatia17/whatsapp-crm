import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import bcrypt from 'bcryptjs';
import User from './src/models/User.js';
import routes from './src/routes/authRoutes.js';
import {ownerEmail, mail} from './src/services/email.js';
import {auth} from './src/middleware/authMiddleware.js';

test('only the owner gets a purpose-bound code and only one verification can sign in',async t=>{
  process.env.JWT_SECRET='test-only';
  process.env.RESEND_API_KEY='fake';
  process.env.RESET_FROM_EMAIL='test@example.com';
  const app=express();
  app.use(express.json(),routes);
  app.get('/private',auth,(_,res)=>res.sendStatus(200));
  const server=app.listen(0,'127.0.0.1');
  t.after(()=>{server.closeAllConnections();server.close()});
  await new Promise(r=>server.once('listening',r));
  const base='http://127.0.0.1:'+server.address().port;
  const post=async (path,body)=>fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:ownerEmail,...body})});
  const password='test account password';
  const user=new User({email:ownerEmail,passwordHash:await bcrypt.hash(password,4)});
  const send=t.mock.method(mail,'send',async()=>{});
  t.mock.method(User,'findOne',async()=>user);
  t.mock.method(User,'updateOne',async(_,change)=>{user.set(change.$set);return {matchedCount:1}});
  t.mock.method(User,'findOneAndUpdate',async(filter,update)=>{
    const challenge=user.otp.login;
    if(!challenge||challenge.id!==filter['otp.login.id'])return null;
    if(update.$inc){challenge.attempts++;return user}
    user.otp.login=undefined;
    user.sessionDigest=update.$set.sessionDigest;
    return user;
  });
  t.mock.method(User,'exists',async q=>q.sessionDigest===user.sessionDigest);
  assert.equal((await post('/login',{email:'other@example.org',password})).status,401);
  assert.equal((await post('/forgot',{email:'other@example.org'})).status,202);
  assert.equal((await post('/login',{password:'wrong'})).status,401);
  assert.equal(send.mock.callCount(),0);
  const first=await (await post('/login',{password})).json();
  assert.ok(first.challenge);
  assert.equal(first.token,undefined);
  const code=send.mock.calls[0].arguments[0];
  assert.match(code,/^[0-9]{6}$/);
  assert.equal((await post('/verify',{...first,code:'000000'})).status,400);
  const result=await (await post('/verify',{...first,code})).json();
  assert.ok(result.token);
  assert.equal((await post('/verify',{...first,code})).status,400);
  const check=()=>fetch(base+'/private',{headers:{Authorization:'Bearer '+result.token}});
  assert.equal((await check()).status,200);
  user.sessionDigest=undefined;
  assert.equal((await check()).status,401);
});

test('mailer never uses an address from the client',async t=>{
  const request=t.mock.method(globalThis,'fetch',async()=>({ok:true}));
  await mail.send('123456','login');
  const body=JSON.parse(request.mock.calls[0].arguments[1].body);
  assert.deepEqual(body.to,['vishalbht3@gmail.com']);
});