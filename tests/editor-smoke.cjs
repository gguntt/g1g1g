// Run: node tests/editor-smoke.cjs <path-to-playwright>
const { chromium }=require(process.argv[2]||'playwright');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{let file=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]==='/'?'/index.html':req.url.split('?')[0]));if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}fs.readFile(file,(err,content)=>{if(err){res.writeHead(404).end();return;}res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.html')?'text/html':'application/octet-stream');res.end(content);});});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 const page=await browser.newPage({viewport:{width:1280,height:800}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(process.argv.includes('--file')?require('node:url').pathToFileURL(path.join(root,'index.html')).href:`http://127.0.0.1:${server.address().port}`);await page.click('#editTab');
 await page.setInputFiles('#edInput',{name:'bad.png',mimeType:'image/png',buffer:Buffer.from('not a gif')});await page.getByText('편집할 수 있는 파일은 GIF뿐이에요',{exact:false}).waitFor();
 await page.click('#edSample');await page.waitForFunction(()=>document.querySelector('#editor').getAttribute('aria-busy')==='false');console.log('SAMPLE STATUS',await page.locator('#edStatus').innerText());await page.locator('#edWorkspace').waitFor();
 async function idle(){await page.waitForFunction(()=>document.querySelector('#editor').getAttribute('aria-busy')==='false');}
 async function tool(name){await page.locator('.ed-grid').getByRole('button',{name,exact:true}).click();}
 async function go(){await page.click('#edGo');await idle();assert.equal(await page.locator('#edStatus.error').count(),0);}
 async function reset(){await page.locator('#edHistory button').first().click();await idle();}
 for(const name of ['Resize','Crop','Downsizing','Rotate','Optimize','Reverse','Speed','Cut']){
   await reset();await tool(name);
   if(name==='Resize')await page.locator('#edX').fill('120');
   if(name==='Downsizing'){await page.check('#edSkip');await page.check('#edColors');}
   if(name==='Speed')await page.locator('#edSpeed').fill('2');
   if(name==='Cut'){await page.fill('#edStart','3');await page.fill('#edEnd','8');}
   await go();assert.equal(await page.locator('.ed-panel[data-open=true]').count(),1);assert.equal(await page.locator('.ed-panel').count(),2);
   const metadata=await page.locator('.ed-panel').last().locator('.ed-meta').innerText();
   if(name==='Resize')assert.match(metadata,/120×80/);
   if(name==='Rotate')assert.match(metadata,/160×240/);
   if(name==='Cut')assert.match(metadata,/6 장면/);
   if(name==='Downsizing')assert.match(metadata,/12 장면/);
   console.log('PASS',name,metadata.replace(/\n/g,' | '));
 }
 await reset();await tool('Resize');await page.locator('#edX').fill('120');await go();await page.getByRole('button',{name:'이어서 편집',exact:true}).click();await tool('Rotate');await go();assert.match(await page.locator('#edHistory').innerText(),/Resize[\s\S]*Rotate/);
 await page.getByRole('button',{name:'비교',exact:true}).click();await page.getByRole('slider',{name:'원본과 결과 비교 위치'}).fill('25');
 await page.screenshot({path:path.join(root,'tests/editor-desktop.png')});
 for(const viewport of [{width:390,height:844},{width:375,height:667}]){await page.setViewportSize(viewport);await page.screenshot({path:path.join(root,`tests/editor-mobile-${viewport.height}.png`)});const dimensions=await page.evaluate(()=>({height:document.documentElement.scrollHeight,client:innerHeight,width:document.documentElement.scrollWidth,vw:innerWidth}));assert.ok(dimensions.height<=dimensions.client+1,JSON.stringify(dimensions));assert.ok(dimensions.width<=dimensions.vw,JSON.stringify(dimensions));console.log('PASS mobile',viewport);}
 await reset();for(const format of ['jpg','zip','mp4']){await tool('Format Convert');await page.selectOption('#edFormat',format);await go();const result=await page.locator('.ed-panel').last().innerText();assert.match(result,/Converted/);console.log('PASS format',format);}
 await page.evaluate(()=>{window.showSaveFilePicker=undefined;});
 const downloadPromise=page.waitForEvent('download');await page.click('#editorSave');const download=await downloadPromise;assert.match(download.suggestedFilename(),/^sample_ed\.(mp4|webm)$/);console.log('PASS download fallback',download.suggestedFilename());
 await page.evaluate(()=>{const supported=MediaRecorder.isTypeSupported.bind(MediaRecorder);MediaRecorder.isTypeSupported=t=>!t.startsWith('video/mp4')&&supported(t);});
 await tool('Format Convert');await go();assert.match(await page.locator('.ed-panel').last().innerText(),/WebM/);console.log('PASS WebM fallback');
 // Independently decode worker output: verify exact pixels, timing, transparency and disposal.
 const results=await page.evaluate(async()=>{
   const job=q=>location.protocol==='file:'?GifEditorProcessor.run(q):new Promise((resolve,reject)=>{const w=new Worker('editor-worker.js');w.onmessage=({data:d})=>{if(d.done||d.error){w.terminate();d.error?reject(Error(d.error)):resolve(d);}};w.onerror=reject;w.postMessage(q);});
   const sample=(await job({action:'sample'})).blob,original=(await job({action:'decode',blob:sample})).model;
   const check=async(tool,options)=>{const b=(await job({action:'process',blob:sample,tool,options})).blob;return (await job({action:'decode',blob:b})).model;};
   const rev=await check('Reverse',{}),cut=await check('Cut',{start:3,end:8}),down=await check('Downsizing',{skip:true}),speed=await check('Speed',{speed:2});
   const same=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
   const buffer=new Uint8Array(4096),writer=new GifWriter(buffer,3,2,{loop:2,palette:[0xff0000,0x0000ff,0x00ff00,0]});
   writer.addFrame(0,0,3,2,new Uint8Array([0,0,0,0,0,0]),{delay:5,disposal:1});
   writer.addFrame(0,0,1,1,new Uint8Array([1]),{delay:7,disposal:3});
   writer.addFrame(1,0,1,1,new Uint8Array([2]),{delay:9,disposal:2});
   writer.addFrame(2,0,1,1,new Uint8Array([1]),{delay:11,disposal:1});
   const fixture=new Blob([buffer.slice(0,writer.end())],{type:'image/gif'}),decoded=(await job({action:'decode',blob:fixture})).model;
   const reversed=(await job({action:'process',blob:fixture,tool:'Reverse',options:{}})).blob,roundtrip=(await job({action:'decode',blob:reversed})).model;
   const disposal=decoded.frames[2].data[0]===255&&decoded.frames[2].data[4+1]===255&&decoded.frames[3].data[7]===0;
   const transparency=same(roundtrip.frames[0].data,decoded.frames[3].data)&&roundtrip.repeat===2;
   const optimized=(await job({action:'process',blob:fixture,tool:'Optimize',options:{}})).blob,opt=(await job({action:'decode',blob:optimized})).model;
   return {reverse:same(rev.frames[0].data,original.frames.at(-1).data),cut:same(cut.frames[0].data,original.frames[2].data)&&cut.frames.length===6,down:down.frames.length===12&&down.frames.reduce((n,f)=>n+f.delay,0)===original.frames.reduce((n,f)=>n+f.delay,0),speed:speed.frames.every(f=>f.delay===40),disposal,transparency,optimize:optimized.size<=fixture.size&&opt.frames.every((f,i)=>same(f.data,decoded.frames[i].data))};
 });assert.ok(Object.values(results).every(Boolean),JSON.stringify(results));console.log('PASS frame checks',results);
 // Feed an actual generated video through the unchanged maker, then hand off its GIF.
 const videoBytes=await page.locator('.ed-panel video').evaluate(async v=>Array.from(new Uint8Array(await(await fetch(v.src)).arrayBuffer())));
 await page.click('#makeTab');await page.setInputFiles('#fileInput',{name:'roundtrip.webm',mimeType:'video/webm',buffer:Buffer.from(videoBytes)});await page.locator('#settings').waitFor();await page.click('#startBtn');await page.waitForFunction(()=>!document.querySelector('#downloadBtn').disabled,{},{timeout:60000});await page.click('#sendToEditor');await idle();assert.match(await page.locator('.ed-meta').innerText(),/roundtrip/);console.log('PASS maker to editor');
 for(const name of toolsForLayout=['Resize','Crop','Downsizing','Format Convert','Rotate','Optimize','Reverse','Speed','Cut']){await tool(name);const sizes=await page.locator('.ed-fields').evaluate(e=>({content:e.scrollHeight,box:e.clientHeight}));assert.ok(sizes.content<=sizes.box+1,`${name}: ${JSON.stringify(sizes)}`);await page.click('#edBack');}console.log('PASS mobile settings fit');
 assert.deepEqual(errors,[]);console.log('ALL CHECKS PASSED');
}finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
