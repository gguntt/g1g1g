const {chromium}=require(process.argv[2]||'playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
 for(const fault of ['empty-mp4','empty-all','encoder-error']){
  const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(fault=>{
   const Native=MediaRecorder;window.qaTracks=[];
   window.MediaRecorder=class{
    static isTypeSupported(t){return Native.isTypeSupported(t);}
    constructor(stream,options){
     qaTracks.push(...stream.getTracks());
     if(fault==='empty-mp4'&&!options.mimeType.startsWith('video/mp4'))return new Native(stream,options);
     this.state='inactive';
    }
    start(){this.state='recording';if(fault==='encoder-error')setTimeout(()=>{this.onerror?.(new Event('error'));},0);}
    stop(){this.state='inactive';queueMicrotask(()=>{this.ondataavailable?.({data:new Blob([])});this.onstop?.();});}
   };
  },fault);
  await page.goto(process.env.QA_URL||'http://127.0.0.1:8766');await page.click('#editTab');await page.click('#edSample');await page.waitForFunction(()=>document.querySelector('#editor').getAttribute('aria-busy')==='false');
  await page.getByRole('button',{name:'Format Convert',exact:true}).click();await page.click('#edGo');await page.waitForFunction(()=>document.querySelector('#editor').getAttribute('aria-busy')==='false');
  if(fault==='empty-mp4'){
   assert.match(await page.locator('.ed-panel').last().innerText(),/Converted WEBM/);
   await page.waitForFunction(()=>document.querySelector('video')?.readyState>=2);
   const n=await page.locator('video').evaluate(async v=>(await(await fetch(v.src)).blob()).size);assert.ok(n>0);
  }else{
   assert.equal(await page.locator('#edHistory button').count(),1);
   assert.match(await page.locator('#edStatus').innerText(),/동영상 인코딩/);
   await page.click('#edBack');assert.equal(await page.locator('.ed-grid button').count(),10);
  }
  assert.equal(await page.evaluate(()=>qaTracks.every(t=>t.readyState==='ended')),true);
  assert.deepEqual(errors,[]);console.log('PASS video failure recovery',fault);await page.close();
 }
 const page=await browser.newPage();await page.goto(process.env.QA_URL||'http://127.0.0.1:8766');await page.click('#editTab');await page.click('#edSample');await page.waitForFunction(()=>document.querySelector('#editor').getAttribute('aria-busy')==='false');
 await page.getByRole('button',{name:'Speed',exact:true}).click();await page.locator('#edSpeed').fill('2');
 await page.locator('.ed-panel-title').click();assert.equal(await page.locator('.ed-panel[data-open=true]').count(),0);
 await page.locator('.ed-panel-title').click();assert.equal(await page.locator('.ed-live-canvas').isVisible(),true);assert.equal(await page.locator('.ed-live-canvas').getAttribute('data-delay'),'40');
 await page.click('#edGo');await page.waitForFunction(()=>document.querySelector('#editor').getAttribute('aria-busy')==='false');
 await page.locator('.ed-panel-title').last().click();assert.equal(await page.locator('.ed-panel[data-open=true]').count(),0);
 await page.locator('.ed-panel-title').last().click();assert.match(await page.locator('.ed-panel').last().innerText(),/0.96초/);
 console.log('PASS collapse, reopen, live preview, apply');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
