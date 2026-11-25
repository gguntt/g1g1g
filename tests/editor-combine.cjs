// node tests/editor-combine.cjs <playwright-path> [--file]
const {chromium}=require(process.argv[2]||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),path=require('node:path'),{pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const file=path.resolve(root,'.'+(req.url==='/'?'/index.html':decodeURIComponent(req.url)));if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}fs.readFile(file,(e,b)=>{if(e){res.writeHead(404).end();return;}res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html');res.end(b);});});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1280,height:800}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(process.argv.includes('--file')?pathToFileURL(path.join(root,'index.html')).href:`http://127.0.0.1:${server.address().port}`);
  const idle=()=>page.waitForFunction(()=>document.querySelector('#editor').getAttribute('aria-busy')==='false');
  const tool=name=>page.locator('.ed-grid').getByRole('button',{name,exact:true}).click();
  const apply=async()=>{await page.click('#edGo');await idle();assert.equal(await page.locator('#edStatus.error').count(),0,await page.locator('#edStatus').innerText());};
  const original=async()=>{await page.locator('#edHistory').getByRole('button',{name:'Original',exact:true}).click();await idle();};
  const choose=async(slot,index)=>{await page.click('#edCombine'+slot+'Clip');await page.locator('#edClipChoices button').nth(index).click();};
  await page.click('#editTab');await page.click('#edSample');await idle();assert.equal(await page.locator('.ed-grid button').count(),10);assert.equal(await page.locator('#edClips').getAttribute('open'),null);
  await tool('Cut');await page.fill('#edEnd','6');await page.click('#edKeepCut');await idle();assert.equal(await page.locator('#edClipList .ed-clip-card').count(),1);assert.equal(await page.locator('#edHistory button').count(),1);
  await page.fill('#edEnd','3');await apply();await page.locator('.ed-panel').last().getByRole('button',{name:'보관함에 담기'}).click();assert.equal(await page.locator('#edClipList .ed-clip-card').count(),2);
  await original();await tool('Rotate');await apply();assert.equal(await page.locator('#edHistory').getByRole('button',{name:'Cut',exact:true}).count(),0);assert.equal(await page.locator('#edClipList .ed-clip-card').count(),2);
  await original();await tool('Combine');assert.equal(await page.locator('#edGo').isDisabled(),true);
  await choose('First',0);await choose('Second',1);
  assert.match(await page.locator('#edCombineFirstName').innerText(),/1번/);assert.match(await page.locator('#edCombineSecondName').innerText(),/2번/);
  assert.match(await page.locator('.ed-panel[data-open=true] .ed-meta').innerText(),/0.63초/);
  await page.selectOption('#edCombineMode','side');assert.equal(await page.locator('.ed-live-canvas').getAttribute('width'),'480');assert.match(await page.locator('.ed-panel[data-open=true] .ed-meta').innerText(),/0.42초/);
  await page.selectOption('#edCombineDirection','vertical');assert.equal(await page.locator('.ed-live-canvas').getAttribute('height'),'320');
  await page.click('#edCombineSwap');assert.match(await page.locator('#edCombineFirstName').innerText(),/2번/);
  await page.screenshot({path:path.join(root,'tests/combine-desktop.png'),animations:'disabled'});await apply();assert.match(await page.locator('.ed-panel').last().innerText(),/Combined GIF[\s\S]*Combined_sample.gif/);
  await page.getByRole('button',{name:'1번 조각 삭제',exact:true}).click();assert.equal(await page.locator('#edClipList .ed-clip-card').count(),1);
  await page.locator('#edHistory').getByRole('button',{name:'Combine',exact:true}).click();await idle();assert.equal(await page.locator('#edCombineDirection').inputValue(),'vertical');assert.match(await page.locator('#edCombineSecondName').innerText(),/1번/);await apply();
  console.log('PASS clips independent from history, both input slots, swap, preview and restore');
  // Verify export pixels/timing against the preview, including short GIF loops.
  const checks=await page.evaluate(async()=>{
    const work=q=>location.protocol==='file:'?GifEditorProcessor.run(q):new Promise((resolve,reject)=>{const w=new Worker('editor-worker.js');w.onmessage=({data:d})=>{if(d.done||d.error){w.terminate();d.error?reject(Error(d.error)):resolve(d);}};w.onerror=reject;w.postMessage(q);});
    const fixture=(w,h,colors,delays)=>{const bytes=new Uint8Array(4096),writer=new GifWriter(bytes,w,h,{palette:colors,loop:0});delays.forEach((d,i)=>writer.addFrame(0,0,w,h,new Uint8Array(w*h).fill(i),{delay:d}));return new Blob([bytes.slice(0,writer.end())],{type:'image/gif'});};
    const a=fixture(4,2,[0xff0000,0x00ff00],[10,20]),b=fixture(2,2,[0x0000ff,0xffffff],[5,5]);
    const ma=(await work({action:'decode',blob:a})).model,mb=(await work({action:'decode',blob:b})).model;
    const result={};
    for(const mode of ['sequence','horizontal','vertical','swap']){
      const swap=mode==='swap',firstBlob=swap?b:a,secondBlob=swap?a:b,firstModel=swap?mb:ma,secondModel=swap?ma:mb;
      const options={firstBlob,secondBlob,combineMode:mode==='sequence'?'sequence':'side',direction:mode==='vertical'?'vertical':'horizontal',combineColor:'#000000'};
      const p=GifEditorProcessor.plan(ma,'Combine',{...options,firstModel,secondModel});
      const blob=(await work({action:'process',blob:a,tool:'Combine',options})).blob,m=(await work({action:'decode',blob})).model;
      const canvas=document.createElement('canvas');canvas.width=p.w;canvas.height=p.h;const ctx=canvas.getContext('2d');let equal=true;
      p.frames.forEach((frame,i)=>{GifEditorProcessor.drawCombined(ctx,p,i,options);const pixels=ctx.getImageData(0,0,p.w,p.h).data;if(!pixels.every((v,j)=>v===m.frames[i].data[j]))equal=false;});
      result[mode]={w:m.w,h:m.h,time:m.frames.reduce((s,f)=>s+f.delay,0),equal,frames:m.frames.length};
      if(!equal){GifEditorProcessor.drawCombined(ctx,p,0,options);result[mode].pixels={preview:Array.from(ctx.getImageData(0,0,p.w,p.h).data),output:Array.from(m.frames[0].data)};}
      if(mode==='horizontal')result.loop=m.frames.map(f=>Array.from(f.data.slice(5*4,5*4+3)));
    }
    return {...result,input:Array.from(new Uint8Array(await b.arrayBuffer()))};
  });
  assert.deepEqual(checks.sequence,{w:4,h:2,time:400,equal:true,frames:4});assert.equal(checks.horizontal.w,8);assert.equal(checks.horizontal.time,300);assert.equal(checks.vertical.h,4);assert.equal(checks.swap.w,4);
  for(const key of ['horizontal','vertical','swap'])assert.equal(checks[key].equal,true,JSON.stringify({key,checks}));
  assert.deepEqual(checks.loop,[[0,0,255],[255,255,255],[0,0,255],[255,255,255],[0,0,255],[255,255,255]]);console.log('PASS sequence/side pixels, padding, dimensions, duration and repeat');
  await original();await tool('Combine');await page.setInputFiles('#edCombineInput',{name:'invalid.png',mimeType:'image/png',buffer:Buffer.from('bad')});await idle();assert.match(await page.locator('#edStatus').innerText(),/GIF뿐/);
  await page.setInputFiles('#edCombineInput',{name:'small.gif',mimeType:'image/gif',buffer:Buffer.from(checks.input)});await idle();assert.equal(await page.locator('#edCombineSecondName').innerText(),'small.gif');
  await page.evaluate(input=>{const data=new DataTransfer();data.items.add(new File([new Uint8Array(input)],'dropped.gif',{type:'image/gif'}));document.querySelector('#edCombineDrop').dispatchEvent(new DragEvent('drop',{dataTransfer:data,bubbles:true,cancelable:true}));},checks.input);await idle();assert.equal(await page.locator('#edCombineSecondName').innerText(),'dropped.gif');assert.equal(await page.locator('#edClipList .ed-clip-card').count(),1);
  await page.click('#edCombineSample');await idle();assert.equal(await page.locator('#edCombineSecondName').innerText(),'sample.gif');
  await page.setViewportSize({width:375,height:667});await page.screenshot({path:path.join(root,'tests/combine-mobile.png'),animations:'disabled'});
  let size=await page.locator('.ed-fields').evaluate(e=>({h:e.clientHeight,sh:e.scrollHeight,w:e.clientWidth,sw:e.scrollWidth,children:[...e.children].map(c=>({class:c.className,h:c.getBoundingClientRect().height}))}));assert.ok(size.sw<=size.w,JSON.stringify(size));assert.ok(size.sh<=size.h+1,JSON.stringify(size));
  const bottom=await page.locator('#edClips').boundingBox();assert.ok(bottom.y+bottom.height<=667,JSON.stringify(bottom));await apply();
  // Native save success is shown only after close resolves; canceled/failed writes never show it.
  await page.evaluate(()=>{window.savedBytes=0;window.showSaveFilePicker=async()=>({name:'chosen.gif',createWritable:async()=>({write:async blob=>window.savedBytes=blob.size,close:()=>new Promise(resolve=>window.finishWrite=resolve),abort:async()=>{}})});});
  await page.click('#editorSave');await page.waitForFunction(()=>!!window.finishWrite);assert.equal(await page.locator('#edSaved').isVisible(),false);await page.evaluate(()=>finishWrite());await page.locator('#edSaved').waitFor();assert.equal(await page.locator('#edSavedName').innerText(),'chosen.gif');assert.ok(await page.evaluate(()=>savedBytes>0));
  await page.screenshot({path:path.join(root,'tests/save-complete-mobile.png'),animations:'disabled'});const history=await page.locator('#edHistory').innerText();await page.click('#edSavedContinue');assert.equal(await page.locator('#edHistory').innerText(),history);
  await page.evaluate(()=>{window.showSaveFilePicker=async()=>{throw new DOMException('cancel','AbortError');};});await page.click('#editorSave');await page.waitForFunction(()=>document.querySelector('#edStatus').textContent.includes('취소'));assert.equal(await page.locator('#edSaved').isVisible(),false);
  await page.evaluate(()=>{window.showSaveFilePicker=async()=>({createWritable:async()=>({write:async()=>{throw Error('disk full');},abort:async()=>{window.aborted=true;}})});});await page.click('#editorSave');await page.waitForFunction(()=>window.aborted===true);assert.equal(await page.locator('#edSaved').isVisible(),false);assert.doesNotMatch(await page.locator('#edStatus').innerText(),/disk full/);
  await page.evaluate(()=>{window.showSaveFilePicker=async()=>({name:'done.gif',createWritable:async()=>({write:async()=>{},close:async()=>{}})});});await page.click('#editorSave');await page.locator('#edSaved').waitFor();await page.click('#edSavedMake');assert.equal(await page.locator('.wrap').isVisible(),true);await page.click('#editTab');await page.click('#editorSave');await page.locator('#edSaved').waitFor();await page.click('#edSavedNew');assert.equal(await page.locator('#edWelcome').isVisible(),true);assert.equal(await page.locator('#edClipList .ed-clip-card').count(),0);
  console.log('PASS mobile layout, save success timing, cancellation/failure and all modal actions');
  await page.click('#edSample');await idle();await tool('Cut');await page.fill('#edEnd','2');await page.click('#edKeepCut');await idle();assert.equal(await page.locator('#edClipList .ed-clip-card').count(),1);
  await page.setInputFiles('#edInput',{name:'new.gif',mimeType:'image/gif',buffer:Buffer.from(checks.input)});await idle();assert.equal(await page.locator('#edClipList .ed-clip-card').count(),0);assert.equal(await page.locator('#edClips').getAttribute('open'),null);
  const grid=await page.locator('.ed-grid button').evaluateAll(buttons=>buttons.map(b=>({w:b.getBoundingClientRect().width,h:b.getBoundingClientRect().height})));assert.equal(grid.length,10);assert.ok(grid.every(b=>Math.abs(b.w-grid[0].w)<1&&Math.abs(b.h-grid[0].h)<1));await page.screenshot({path:path.join(root,'tests/tools-ten-mobile.png'),animations:'disabled'});
  await page.evaluate(()=>{window.showSaveFilePicker=undefined;});const downloading=page.waitForEvent('download');await page.click('#editorSave');assert.equal((await downloading).suggestedFilename(),'new_ed.gif');assert.equal(await page.locator('#edSaved').isVisible(),false);assert.match(await page.locator('#edStatus').innerText(),/완료·취소 여부/);
  await page.reload();assert.equal(await page.locator('#edClipList .ed-clip-card').count(),0);
  console.log('PASS drag/drop isolation, new-upload/reload reset, uniform ten-tool grid and honest download fallback');assert.deepEqual(errors,[]);console.log('ALL COMBINE CHECKS PASSED');
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
