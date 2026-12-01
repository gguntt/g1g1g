// Native picker boundaries are injected; all application actions use real browser UI.
// node tests/full-flow.cjs <playwright-path> [round]
const {chromium}=require(process.argv[2]||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),round=process.argv[3]||'dev';
const out=path.join(root,'tests','qa-results');fs.mkdirSync(out,{recursive:true});
const reports=[];
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
 for(const viewport of [{width:1280,height:800},{width:390,height:844},{width:375,height:667}]){
  const page=await browser.newPage({viewport}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(15000);
  await page.addInitScript(()=>{
   window.qaSaved=[];window.qaPickerOptions=[];window.qaSaveMode='ok';
   window.showSaveFilePicker=async options=>{
    window.qaPickerOptions.push(options);
    if(qaSaveMode==='cancel')throw new DOMException('User cancelled','AbortError');
    return {name:options.suggestedName,createWritable:async()=>({
     async write(blob){if(qaSaveMode==='fail')throw Error('disk full');window.qaSaved.push({blob,name:options.suggestedName});},
     async close(){},async abort(){window.qaAborted=true;}
    })};
   };
  });
  await page.goto(process.env.QA_URL||'http://127.0.0.1:8766');
  const idle=()=>page.waitForFunction(()=>document.querySelector('#editor').getAttribute('aria-busy')==='false');
  const makerIdle=()=>page.waitForFunction(()=>!state.busy&&!!state.video&&!document.querySelector('#startBtn').disabled);
  const tool=name=>page.locator('.ed-grid').getByRole('button',{name,exact:true}).click();
  const apply=async()=>{await page.click('#edGo');await idle();assert.equal(await page.locator('#edStatus.error').count(),0,await page.locator('#edStatus').innerText());};
  const original=async()=>{await page.locator('#edHistory button').first().click();await idle();};
  const save=async selector=>{const n=await page.evaluate(()=>qaSaved.length);await page.click(selector);await page.waitForFunction(n=>qaSaved.length===n+1,n);const saved=await page.evaluate(async()=>{const s=qaSaved.at(-1);return {name:s.name,bytes:Array.from(new Uint8Array(await s.blob.arrayBuffer()))};});fs.writeFileSync(path.join(out,`${round}-${viewport.width}-${selector.slice(1)}${path.extname(saved.name)}`),Buffer.from(saved.bytes));return saved;};
  const drop=async(selector,file)=>{await page.locator(selector).scrollIntoViewIfNeeded().catch(()=>{});return page.evaluate(({selector,file})=>{const d=new DataTransfer(),target=document.querySelector(selector),r=target.getBoundingClientRect();d.items.add(new File([new Uint8Array(file.bytes)],file.name,{type:file.type}));target.dispatchEvent(new DragEvent('drop',{dataTransfer:d,bubbles:true,cancelable:true,clientX:r.x+r.width/2,clientY:r.y+r.height/2}));},{selector,file});};
  assert.equal(await page.locator('#editorSave').isDisabled(),true);
  assert.equal(await page.locator('.logo-link').getAttribute('href'),'https://kmou.ac.kr');
  assert.equal(await page.locator('.logo-link').getAttribute('target'),'_blank');
  await page.click('#editTab');await page.click('#makeTab');await page.click('#editTab');
  await page.setInputFiles('#edInput',{name:'bad.png',mimeType:'image/png',buffer:Buffer.from('bad')});await idle();assert.match(await page.locator('#edStatus').innerText(),/GIF뿐/);
  await page.setInputFiles('#edInput',{name:'broken.gif',mimeType:'image/gif',buffer:Buffer.from('GIF89a')});await idle();assert.match(await page.locator('#edStatus').innerText(),/[가-힣]/);
  await page.click('#edSample');await idle();
  const gif=await page.locator('.ed-stage img').evaluate(async img=>Array.from(new Uint8Array(await(await fetch(img.src)).arrayBuffer())));
  await drop('#edDrop',{name:'drop.gif',type:'image/gif',bytes:gif});await idle();assert.match(await page.locator('.ed-meta').innerText(),/drop.gif/);
  // Open-picker handle is injected: verify the saved picker starts at this handle.
  await page.evaluate(bytes=>{window.qaInputHandle={kind:'file',name:'chosen.gif',getFile:async()=>new File([new Uint8Array(bytes)],'chosen.gif',{type:'image/gif'})};window.showOpenFilePicker=async()=>[qaInputHandle];},gif);
  await page.click('#edNew');await idle();assert.match(await page.locator('.ed-meta').innerText(),/chosen.gif/);
  await save('#editorSave');await page.locator('#edSaved').waitFor();assert.equal(await page.evaluate(()=>qaPickerOptions.at(-1).startIn===qaInputHandle),true);await page.click('#edSavedContinue');
  for(const name of ['Resize','Crop','Downsizing','Rotate','Optimize','Reverse','Speed','Cut']){
   await original();await tool(name);await page.click('#edBack');await tool(name);
   if(name==='Resize'){await page.locator('#edX').fill('120');assert.equal(await page.locator('#edY').inputValue(),'80');await page.click('#edLock');await page.locator('#edY').fill('90');}
   if(name==='Crop'){for(const ratio of ['1:1','4:3','3:4','16:9','9:16','자유'])await page.locator('#edRatios').getByRole('button',{name:ratio,exact:true}).click();await page.selectOption('#edFill','cover');await page.selectOption('#edFill','color');await page.locator('#edColor').fill('#ff0000');}
   if(name==='Downsizing'){await page.check('#edSkip');await page.check('#edColors');}
   if(name==='Rotate')for(const r of ['90','180','270','horizontal','vertical'])await page.selectOption('#edRotation',r);
   if(name==='Speed')for(const s of ['0.25','4','2'])await page.locator('#edSpeed').fill(s);
   if(name==='Cut'){await page.fill('#edStart','0');await page.click('#edGo');assert.match(await page.locator('#edStatus').innerText(),/올바른 범위/);await page.fill('#edStart','3');await page.fill('#edEnd','8');await page.click('#edKeepCut');await idle();}
   await apply();assert.equal(await page.locator('.ed-panel').count(),2);
   await page.locator('.ed-panel-title').last().click();assert.equal(await page.locator('.ed-panel[data-open=true]').count(),0);
   await page.locator('.ed-panel-title').last().click();assert.equal(await page.locator('.ed-panel[data-open=true]').count(),1);
   await page.getByRole('button',{name:'비교',exact:true}).click();await page.getByRole('slider',{name:'원본과 결과 비교 위치'}).fill('25');await page.getByRole('button',{name:'비교',exact:true}).click();
  }
  console.log('PASS tools, comparison, collapse',viewport.width);
  await page.getByRole('button',{name:'보관함에 담기',exact:true}).click();
  await original();await tool('Combine');assert.equal(await page.locator('#edGo').isDisabled(),true);
  await page.click('#edCombineFirstClip');await page.locator('#edClipChoices button').first().click();await page.click('#edCombineSecondClip');await page.locator('#edClipChoices button').last().click();
  for(const direction of ['sequence','horizontal','vertical']){
   if(direction!=='sequence'){await tool('Combine');await page.selectOption('#edCombineMode','side');await page.selectOption('#edCombineDirection',direction);}
   await apply();
  }
  await tool('Combine');await page.click('#edCombineSwap');await page.locator('#edCombineColor').fill('#000000');await page.click('#edBack');await tool('Combine');
  await page.setInputFiles('#edCombineInput',{name:'input.gif',mimeType:'image/gif',buffer:Buffer.from(gif)});await idle();
  await drop('#edCombineDrop',{name:'second.gif',type:'image/gif',bytes:gif});await idle();assert.equal(await page.locator('#edCombineSecondName').innerText(),'second.gif');
  await page.click('#edCombineSample');await idle();await apply();await page.getByRole('button',{name:'1번 조각 삭제',exact:true}).click();
  await page.getByRole('button',{name:'이어서 편집',exact:true}).click();await tool('Resize');await apply();
  await page.locator('#edHistory button').nth(1).click();await idle();await page.click('#edBack');
  await original();
  for(const format of ['jpg','zip','mp4']){
   await tool('Format Convert');await page.click('#edBack');await tool('Format Convert');await page.selectOption('#edFormat',format);await apply();
   const saved=await save('#editorSave');await page.locator('#edSaved').waitFor();await page.click('#edSavedContinue');assert.ok(saved.bytes.length>100);
   if(format==='jpg')assert.deepEqual(saved.bytes.slice(0,3),[255,216,255]);
   if(format==='zip')assert.equal(Buffer.from(saved.bytes).readUInt32LE(0),0x04034b50);
   if(format==='mp4'){await page.waitForFunction(()=>document.querySelector('.ed-panel video')?.readyState>=2);const v=await page.locator('.ed-panel video').evaluate(v=>({w:v.videoWidth,h:v.videoHeight,error:v.error?.message}));assert.equal(v.w,240);assert.equal(v.h,160);assert.equal(v.error,undefined);var video=Buffer.from(saved.bytes);var videoName=saved.name;}
  }
  console.log('PASS combine and JPG/ZIP/video outputs',viewport.width);
  await page.evaluate(()=>qaSaveMode='cancel');await page.click('#editorSave');await page.getByText('저장을 취소했어요.',{exact:true}).waitFor();assert.equal(await page.locator('#edSaved').isVisible(),false);
  await page.evaluate(()=>qaSaveMode='fail');await page.click('#editorSave');await page.waitForFunction(()=>qaAborted);assert.doesNotMatch(await page.locator('#edStatus').innerText(),/disk full/);
  await page.evaluate(()=>qaSaveMode='ok');await save('#editorSave');await page.locator('#edSaved').waitFor();await page.click('#edSavedMake');assert.equal(await page.locator('.wrap').isVisible(),true);
  await page.setInputFiles('#fileInput',{name:'empty.mp4',mimeType:'video/mp4',buffer:Buffer.alloc(0)});assert.match(await page.locator('#messages').innerText(),/빈 파일/);
  await page.setInputFiles('#fileInput',{name:'bad.txt',mimeType:'text/plain',buffer:Buffer.from('bad')});assert.match(await page.locator('#messages').innerText(),/지원하지/);
  await page.setInputFiles('#fileInput',{name:'broken.mp4',mimeType:'video/mp4',buffer:Buffer.from('bad')});await page.getByText(/영상을 열 수 없어/).waitFor();
  await page.setInputFiles('#fileInput',{name:videoName,mimeType:'video/mp4',buffer:video});await makerIdle();assert.match(await page.locator('#info').innerText(),/240×160/);
  for(const selector of ['.choice.size','.choice.ratio','.choice.fill','.choice[data-speed]','.choice.loop'])for(const b of await page.locator(selector).all()){await b.click();assert.equal(await b.getAttribute('aria-checked'),'true');}
  await page.locator('.choice.size[data-edge="320"]').click();await page.locator('.choice.ratio[data-ratio="1:1"]').click();await page.locator('.choice.fill[data-fill="1"]').click();
  const stage=page.locator('.preview-stage');if(await stage.count()){const b=await stage.boundingBox();await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();await page.mouse.move(b.x+b.width/2+20,b.y+b.height/2+10);await page.mouse.up();}
  await page.locator('#player').getByRole('radio',{name:'원본',exact:true}).click();await page.locator('#player').getByRole('radio',{name:'적용된 모습',exact:true}).click();
  for(const rate of ['1','2','5','10']){
   await page.locator(`.extract-rate[data-rate="${rate}"]`).click();await page.click('#extractBtn');await page.waitForFunction(()=>state.framesReady&&!state.busy);assert.equal(await page.locator('#extractPct').innerText(),'100%');
  }
  await page.locator('#thumbs input[type=checkbox]').first().check();await page.locator('#thumbs img').first().click();const png=await save('#saveOneBtn');assert.deepEqual(png.bytes.slice(0,8),[137,80,78,71,13,10,26,10]);await page.click('#closeFrameBtn');
  const selected=await save('#saveSelectedBtn'),all=await save('#saveAllBtn');assert.ok(all.bytes.length>selected.bytes.length);assert.equal(Buffer.from(all.bytes).readUInt32LE(0),0x04034b50);assert.equal(Buffer.from(selected.bytes).readUInt16LE(selected.bytes.length-12),1);assert.equal(Buffer.from(all.bytes).readUInt16LE(all.bytes.length-12),await page.locator('#thumbs img').count());
  await page.click('#startBtn');await page.click('#cancelBtn');await page.waitForFunction(()=>!state.busy);assert.match(await page.locator('#messages').innerText(),/취소/);
  let normalFrames;
  for(const mode of ['once','loop','boomerang']){
   await page.locator(`.choice.loop[data-mode="${mode}"]`).click();await page.click('#remakeBtn');await page.waitForFunction(()=>!state.busy&&!!state.gifBlob);const saved=await save('#downloadBtn');assert.match(Buffer.from(saved.bytes.slice(0,6)).toString(),/^GIF8/);assert.equal(await page.locator('#pct').innerText(),'100%');
   const actual=await page.evaluate(bytes=>{const r=new GifReader(new Uint8Array(bytes));return {w:r.width,h:r.height,n:r.numFrames(),loop:r.loopCount()};},saved.bytes);assert.equal(actual.w,320);assert.equal(actual.h,320);assert.equal(actual.loop,mode==='once'?null:0);if(mode==='once')normalFrames=actual.n;else assert.equal(actual.n,mode==='loop'?normalFrames:normalFrames*2-2);
  }
  await page.click('#sendToEditor');await idle();await save('#editorSave');await page.locator('#edSaved').waitFor();await page.click('#edSavedNew');assert.equal(await page.locator('#edWelcome').isVisible(),true);
  await page.click('#makeTab');await page.click('#resetBtn');assert.equal(await page.locator('#settings').isVisible(),false);assert.equal(await page.locator('#downloadBtn').isDisabled(),true);
  await drop('#dropzone',{name:videoName,type:'video/mp4',bytes:Array.from(video)});await makerIdle();await page.click('#startBtn');await page.click('#resetBtn');await page.waitForFunction(()=>!state.busy&&!state.video);assert.equal(await page.locator('#settings').isVisible(),false);
  await page.click('#editTab');await page.click('#edSample');await idle();await page.screenshot({path:path.join(out,`round-${round}-${viewport.width}.png`)});
  assert.deepEqual(errors,[]);reports.push({viewport,result:'PASS',errors});console.log('PASS full UI flow',viewport);
  await page.close();
 }
 }finally{await browser.close();fs.writeFileSync(path.join(out,`round-${round}.json`),JSON.stringify(reports,null,2));}
})().catch(e=>{console.error(e);process.exitCode=1;});
