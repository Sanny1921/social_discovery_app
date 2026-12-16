import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as wait } from 'node:timers/promises';
const image = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAABQAAAAZCAIAAAC+dZmEAAAAIElEQVR4nGP8f+A0A7mAiWydo5pHNY9qHtU8qnkgNAMAtvUCvPFhhsAAAAAASUVORK5CYII=', 'base64');
async function freePort() {
  const socket = createServer(); socket.listen(0,'127.0.0.1'); await once(socket,'listening');
  const port=socket.address().port; await new Promise((done)=>socket.close(done)); return port;
}
test('three-user local release contract',async(t)=>{
  const temp=await mkdtemp(path.join(tmpdir(),'vibematch-test-'));
  const mail=path.join(temp,'local-mail.jsonl');
  const port=await freePort();
  const base='http://127.0.0.1:'+port;
  const webOrigin='https://vibematch.test';
  const env={...process.env,NODE_ENV:'test',PORT:String(port),CLIENT_ORIGIN:webOrigin,
    VIBEMATCH_DB_PATH:path.join(temp,'qa.db'),VIBEMATCH_QA_MAIL_PATH:mail,
    EMAIL_USER:'qa@vibematch.example',EMAIL_PASS:'test-only-transport-not-a-credential',
    SUPABASE_URL:'',SUPABASE_SERVICE_ROLE_KEY:'',SUPABASE_ANON_KEY:''};
  const server=spawn(process.execPath,['--import',fileURLToPath(new URL('./fixtures/mail-capture.mjs',import.meta.url)),'dist/index.js'],{cwd:fileURLToPath(new URL('../',import.meta.url)),env,stdio:['ignore','pipe','pipe']});
  let logs='';
  for(const stream of [server.stdout,server.stderr])stream.on('data',data=>{logs=(logs+data).slice(-12000)});
  t.after(async()=>{if(server.exitCode===null){server.kill(); await once(server,'exit');}await rm(temp,{recursive:true,force:true});});
  let ready=false;
  for(let i=0;i<60;i++){try{const r=await fetch(base+'/api/health');if(r.ok){ready=true;break}}catch{} if(server.exitCode!==null)break; await wait(75);}
  assert.ok(ready,logs);
  async function api(method,endpoint,{token,body,status=200,origin}={}){
    const headers={...(token&&{Authorization:'Bearer '+token}),...(origin&&{Origin:origin})};
    if(body!==undefined&&!(body instanceof FormData)){headers['Content-Type']='application/json';body=JSON.stringify(body);}
    const res=await fetch(base+'/api'+endpoint,{method,headers,body});
    const output=res.headers.get('content-type')?.includes('json')?await res.json():await res.arrayBuffer();
    assert.equal(res.status,status,method+' '+endpoint+' '+(output.message??''));
    return {output,res};
  }
  for (const endpoint of ['/auth/otp/send','/auth/otp/verify']) {
    const {output}=await api('POST',endpoint,{body:{},status:410});
    assert.equal(output.success,false);
    assert.match(output.message,/email login/i);
  }
  async function signIn(alias,{verifyOnly=false}={}){
    const email=alias+'@vibematch.example';
    if(!verifyOnly)await api('POST','/auth/email/send',{body:{email}});
    const records=(await readFile(mail,'utf8')).trim().split('\n').map(x=>JSON.parse(x));
    const otp=records.findLast(x=>x.to===email)?.code; assert.ok(otp);
    const {output}=await api('POST','/auth/email/verify',{body:{email,otp,acceptedTerms:true}});
    assert.ok(output.token);
    assert.equal(output.terms?.accepted,true);
    return output;
  }
  async function savePhotos(token){
    const req=new FormData(); req.set('manifest',JSON.stringify([{upload:0},{upload:1}]));
    req.append('images',new Blob([image],{type:'image/png'}),'profile-1.png');
    req.append('images',new Blob([image],{type:'image/png'}),'profile-2.png');
    const {output}=await api('PUT','/profile/photos',{token,body:req});
    assert.equal(output.data.length,2);
    for(const ref of output.data){
      const access=await fetch(new URL(ref,base),{headers:{Authorization:'Bearer '+token}});
      assert.equal(access.status,200);assert.ok(access.headers.get('content-type')?.startsWith('image/'));
      assert.ok((await access.arrayBuffer()).byteLength>0);
    }
  }
  async function complete(actor,name,lat,lng,intent){
    const {token}=actor;
    await api('PUT','/profile',{token,body:{name,dateOfBirth:'2000-01-15',gender:'Prefer not to say'}});
    const partial=(await api('GET','/profile/completion',{token})).output;assert.equal(partial.completed,false);assert.equal(partial.nextStep,'photos');
    await savePhotos(token);
    await api('PUT','/profile/interests',{token,body:{interests:['Gaming','Music','Nature']}});
    await api('PUT','/profile/intent',{token,body:{intents:[intent]}});
    await api('PUT','/profile/location',{token,body:{locationName:name,latitude:lat,longitude:lng}});
    const done=(await api('POST','/profile/onboarding/complete',{token,body:{}})).output;
    assert.equal(done.completed,true);assert.equal(done.nextStep,null);
  }
  // A new account needs an explicit terms acceptance.
  const pendingEmail='no-terms@vibematch.example';
  await api('POST','/auth/email/send',{body:{email:pendingEmail}});
  const pendingRecords=(await readFile(mail,'utf8')).trim().split('\n').map(x=>JSON.parse(x));
  const pendingOtp=pendingRecords.findLast(x=>x.to===pendingEmail)?.code; assert.ok(pendingOtp);
  const refused=await api('POST','/auth/email/verify',{body:{email:pendingEmail,otp:pendingOtp},status:400});
  assert.equal(refused.output.code,'TERMS_REQUIRED');

  const a=await signIn('patna-a'),b=await signIn('patna-b'),c=await signIn('delhi-c');
  assert.equal(a.onboarding?.nextStep,'profile');
  await api('PUT','/profile',{token:a.token,body:{name:'Eligible QA',dateOfBirth:'2020-01-01',gender:'Prefer not to say'},status:403});
  await complete(a,'Patna A',25.5941,85.1376,'Friendship');
  await complete(b,'Patna B',25.6041,85.1476,'Friendship');
  await complete(c,'Delhi C',28.6139,77.2090,'Dating');
  assert.equal((await api('GET','/auth/me',{token:a.token})).output.onboarding?.completed,true);
  const discover=(await api('GET','/users/discovery',{token:a.token})).output.data;
  assert.ok(discover.some(x=>x.id===b.user.id));
  assert.ok(!discover.some(x=>x.id===c.user.id));
  const candidate=discover.find(x=>x.id===b.user.id);
  assert.ok(Array.isArray(candidate.connectionIntents??candidate.intents));
  assert.equal(candidate.latitude,undefined);assert.equal(candidate.longitude,undefined);
  const join1=await api('POST','/talk-now/join',{token:a.token,body:{topic:'Gaming'}});
  assert.equal(join1.output.matched,false);
  const join2=await api('POST','/talk-now/join',{token:c.token,body:{topic:'Gaming'}});
  assert.equal(join2.output.matched,false);
  const join3=await api('POST','/talk-now/join',{token:b.token,body:{topic:'Gaming'}});
  assert.equal(join3.output.matched,true);
  const matchId=join3.output.match.matchId;
  assert.ok((await api('GET','/matches',{token:a.token})).output.data.some(x=>x.id===matchId));
  await api('GET','/profile',{status:401});
  const post=await api('POST','/social/posts',{token:a.token,body:{caption:'Isolated QA',mediaUrl:'https://vibematch.test/fixture.png'}});
  await api('POST','/social/posts/'+post.output.postId+'/like',{token:b.token,body:{}});
  assert.ok((await api('GET','/social/feed',{token:b.token})).output.data.posts.some(x=>x.id===post.output.postId));
  const allowed=await api('GET','/health',{origin:webOrigin});
  assert.equal(allowed.res.headers.get('access-control-allow-origin'),webOrigin);
  const denied=await api('GET','/health',{origin:'https://unknown.invalid'});
  assert.equal(denied.res.headers.get('access-control-allow-origin'),null);
});
