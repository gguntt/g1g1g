// Run: node tests/editor-fallback.cjs <path-to-playwright>
const {chromium}=require(process.argv[2]||'playwright');
const fs=require('node:fs'),http=require('node:http'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{
  const file=path.resolve(root,'.'+(req.url==='/'?'/index.html':decodeURIComponent(req.url)));
  if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
  fs.readFile(file,(error,body)=>{if(error){res.writeHead(404).end();return;}res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html');res.end(body);});
});
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    for(const scenario of ['file','http','constructor-error','script-error','no-worker','no-offscreen'].filter(s=>!process.argv.includes('--http-only')||s!=='file')){
      const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
      await page.addInitScript(scenario=>{
        window.workerStarts=0;window.mainRuns=0;
        const NativeWorker=window.Worker;
        window.Worker=class extends NativeWorker{constructor(...args){window.workerStarts++;if(scenario==='constructor-error')throw new DOMException('Failed to construct Worker: origin null','SecurityError');super(...args);}};
        if(scenario==='no-worker')window.Worker=undefined;
        if(scenario==='no-offscreen'){window.OffscreenCanvas=undefined;window.Worker=undefined;}
      },scenario);
      if(scenario==='script-error')await page.route('**/editor-worker.js',route=>route.abort());
      const local=scenario==='file'||(scenario==='no-offscreen'&&!process.argv.includes('--http-only'));
      await page.goto(local?pathToFileURL(path.join(root,'index.html')).href:`http://127.0.0.1:${server.address().port}`);
      await page.evaluate(()=>{const run=GifEditorProcessor.run;GifEditorProcessor.run=(...args)=>{window.mainRuns++;return run(...args);};});
      await page.click('#editTab');await page.click('#edSample');
      await page.waitForFunction(()=>document.querySelector('#editor').getAttribute('aria-busy')==='false');
      assert.equal(await page.locator('#edWorkspace').isVisible(),true,scenario+': '+await page.locator('#edStatus').innerText());
      await page.getByRole('button',{name:'Resize',exact:true}).click();await page.locator('#edX').fill('120');await page.click('#edGo');
      await page.waitForFunction(()=>document.querySelector('#editor').getAttribute('aria-busy')==='false');
      assert.match(await page.locator('.ed-panel').last().innerText(),/120×80/);
      const counts=await page.evaluate(()=>({worker:workerStarts,main:mainRuns}));
      if(scenario==='http'){assert.ok(counts.worker>=4);assert.equal(counts.main,0);}else{assert.ok(counts.main>=4);assert.equal(counts.worker,['constructor-error','script-error'].includes(scenario)?1:0);}
      // A decoder failure must show Korean guidance, with no raw library error.
      await page.setInputFiles('#edInput',{name:'broken.gif',mimeType:'image/gif',buffer:Buffer.from('GIF89a')});
      await page.waitForFunction(()=>document.querySelector('#editor').getAttribute('aria-busy')==='false');
      const message=await page.locator('#edStatus').innerText();assert.match(message,/[가-힣]/);assert.doesNotMatch(message,/Error|undefined|Invalid|Unknown|Failed|origin|null/);
      assert.deepEqual(errors,[]);console.log('PASS',scenario,counts);await page.close();
    }
  }finally{await browser.close();server.close();}
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
