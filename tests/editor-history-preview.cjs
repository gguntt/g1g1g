// Run: node tests/editor-history-preview.cjs <path-to-playwright>
const {chromium}=require(process.argv[2]||'playwright');
const assert=require('node:assert/strict'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..');
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try {
    const page=await browser.newPage({viewport:{width:1280,height:800}}),errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(process.env.QA_URL||pathToFileURL(path.join(root,'index.html')).href);
    const idle=()=>page.waitForFunction(()=>document.querySelector('#editor').getAttribute('aria-busy')==='false');
    const tool=name=>page.locator('.ed-grid').getByRole('button',{name,exact:true}).click();
    const apply=async()=>{await page.getByRole('button',{name:'Apply',exact:true}).click();await idle();assert.equal(await page.locator('#edStatus.error').count(),0);};
    const original=async()=>{await page.locator('#edHistory').getByRole('button',{name:'Original',exact:true}).click();await idle();};
    const canvas=()=>page.locator('.ed-panel[data-open=true] .ed-live-canvas');
    const dims=()=>canvas().evaluate(c=>({w:c.width,h:c.height,display:c.getBoundingClientRect().width,delay:Number(c.dataset.delay),frame:Number(c.dataset.frame)}));
    await page.click('#editTab');await page.click('#edSample');await idle();
    assert.match(await page.locator('.ed-meta').innerText(),/^sample.gif/);
    assert.match(await page.getByRole('button',{name:'Resize',exact:true}).getAttribute('title'),/카톡/);
    await tool('Resize');assert.equal(await page.locator('.ed-guide').count(),1);
    const initial=await dims();await page.locator('#edX').fill('120');const small=await dims();
    assert.equal(small.w,120);assert.equal(small.h,80);assert.ok(small.display<initial.display*.6);
    await page.locator('#edX').fill('480');assert.ok((await dims()).display>initial.display*1.9);
    await page.locator('#edX').fill('120');await apply();
    await page.getByRole('button',{name:'이어서 편집',exact:true}).click();
    assert.match(await page.locator('.ed-panel-title').innerText(),/Resized GIF/);
    await tool('Speed');await page.locator('#edSpeed').fill('2');assert.equal((await dims()).delay,40);await apply();
    await page.locator('#edHistory').getByRole('button',{name:'Resize',exact:true}).click();await idle();
    assert.equal(await page.locator('#edTools h2').innerText(),'Resize');assert.equal(await page.locator('#edX').inputValue(),'120');
    assert.equal((await dims()).w,120);assert.match(await page.locator('.ed-panel[data-open=true] .ed-panel-title').innerText(),/Resized GIF/);
    await page.locator('.ed-panel-title').first().click();await page.locator('#edX').fill('180');assert.equal((await dims()).w,180);await apply();
    assert.equal(await page.locator('#edHistory button').count(),2);assert.match(await page.locator('.ed-panel').last().innerText(),/180×120/);
    console.log('PASS resize preview, settings restore, history branch');
    await original();await tool('Crop');assert.equal(await page.locator('#edRatio').inputValue(),'0');assert.equal(await page.locator('.ed-crop-handle').count(),8);
    let b=await page.locator('.ed-crop-box').boundingBox();
    await page.mouse.move(b.x+b.width,b.y+b.height);await page.mouse.down();await page.mouse.move(b.x+b.width*.65,b.y+b.height*.65,{steps:5});await page.mouse.up();
    let rect=await page.locator('.ed-crop-box').evaluate(e=>JSON.parse(e.dataset.rect));assert.ok(rect.w<240&&rect.h<160);
    b=await page.locator('.ed-crop-box').boundingBox();await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();await page.mouse.move(b.x+b.width/2+30,b.y+b.height/2+20,{steps:4});await page.mouse.up();
    rect=await page.locator('.ed-crop-box').evaluate(e=>JSON.parse(e.dataset.rect));assert.ok(rect.x>0&&rect.y>0);
    await page.locator('#edRatios').getByRole('button',{name:'1:1',exact:true}).click();
    b=await page.locator('.handle-e').boundingBox();await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();await page.mouse.move(b.x+b.width/2-20,b.y+b.height/2);await page.mouse.up();
    rect=await page.locator('.ed-crop-box').evaluate(e=>JSON.parse(e.dataset.rect));assert.ok(Math.abs(rect.w-rect.h)<.01);
    await page.screenshot({path:path.join(root,'tests/editor-crop-desktop.png'),animations:'disabled'});
    const cropInfo=await page.locator('#edCropInfo').innerText();await apply();assert.match(await page.locator('.ed-panel').last().innerText(),/Cropped_sample.gif/);
    assert.ok((await page.locator('.ed-panel').last().innerText()).includes(cropInfo.split(' · ')[0]));
    await page.getByRole('button',{name:'이어서 편집',exact:true}).click();await tool('Speed');await page.locator('#edSpeed').fill('2');await apply();
    await page.locator('#edHistory').getByRole('button',{name:'Speed',exact:true}).click();await idle();assert.equal(await page.locator('#edSpeed').inputValue(),'2');
    await page.locator('#edSpeed').fill('1');assert.equal((await dims()).delay,70);await apply();assert.match(await page.locator('.ed-panel').last().innerText(),/1.68초/);
    await page.locator('#edHistory').getByRole('button',{name:'Crop',exact:true}).click();await idle();assert.equal(await page.locator('#edRatio').inputValue(),'1');
    assert.equal(await page.locator('.ed-crop-box').count(),0);assert.equal((await dims()).w,(await dims()).h);
    assert.equal(await page.locator('#edCropInfo').innerText(),cropInfo);
    await page.click('#edCropAdjust');assert.equal(await page.locator('.ed-crop-box').count(),1);
    await page.locator('#edRatios').getByRole('button',{name:'16:9',exact:true}).click();await apply();assert.equal(await page.locator('#edHistory button').count(),2);
    console.log('PASS crop handles, movement, ratio, sample filename and re-edit');
    await original();await tool('Rotate');let d=await dims();assert.equal(d.w,160);assert.equal(d.h,240);
    await page.selectOption('#edRotation','180');d=await dims();assert.equal(d.w,240);assert.equal(d.h,160);await page.click('#edBack');
    await tool('Reverse');await page.waitForTimeout(80);const frames=[];for(let i=0;i<3;i++){frames.push((await dims()).frame);await page.waitForTimeout(75);}assert.ok(frames.some((v,i)=>i&&v<frames[i-1]));await page.click('#edBack');
    await tool('Downsizing');assert.equal((await dims()).w,168);await page.uncheck('#edShrink');assert.equal((await dims()).w,240);await page.click('#edBack');
    await tool('Format Convert');await page.selectOption('#edFormat','jpg');await page.waitForTimeout(180);assert.equal((await dims()).frame,0);await page.click('#edBack');
    await tool('Cut');await page.fill('#edStart','4');await page.fill('#edEnd','6');await page.waitForTimeout(100);assert.ok((await dims()).frame>=3&&(await dims()).frame<=5);await page.click('#edBack');
    console.log('PASS rotation, reverse, downsizing, JPG and cut live previews');
    // Settings are stored as values, not references to controls or the result.
    for(const [name,id,value] of [['Rotate','edRotation','180'],['Format Convert','edFormat','zip'],['Cut','edStart','3']]){
      await original();await tool(name);if(name==='Cut')await page.fill('#'+id,value);else await page.selectOption('#'+id,value);await apply();
      await page.locator('#edHistory').getByRole('button',{name,exact:true}).click();await idle();assert.equal(await page.locator('#'+id).inputValue(),value);
    }
    await original();await tool('Resize');await page.click('#edLock');await page.locator('#edX').fill('150');await page.locator('#edY').fill('90');await apply();
    await page.locator('#edHistory').getByRole('button',{name:'Resize',exact:true}).click();await idle();assert.equal(await page.locator('#edLock').getAttribute('aria-pressed'),'false');assert.equal(await page.locator('#edY').inputValue(),'90');
    await original();await tool('Downsizing');await page.uncheck('#edShrink');await page.check('#edSkip');await page.check('#edColors');await apply();
    await page.locator('#edHistory').getByRole('button',{name:'Downsizing',exact:true}).click();await idle();assert.equal(await page.locator('#edShrink').isChecked(),false);assert.equal(await page.locator('#edSkip').isChecked(),true);assert.equal(await page.locator('#edColors').isChecked(),true);await original();
    console.log('PASS per-tool settings and non-cumulative speed re-apply');
    const pixels=await page.evaluate(async()=>{
      const buffer=new Uint8Array(4096),writer=new GifWriter(buffer,4,4,{palette:[0xff0000,0x00ff00,0x0000ff,0xffffff]});
      writer.addFrame(0,0,4,4,new Uint8Array([0,0,1,1,0,0,1,1,2,2,3,3,2,2,3,3]),{delay:10});
      const blob=new Blob([buffer.slice(0,writer.end())],{type:'image/gif'}),source=(await GifEditorProcessor.run({action:'decode',blob})).model;
      const options={crop:{x:1,y:1,w:2,h:2},ratio:1,fill:'cover'},p=GifEditorProcessor.plan(source,'Crop',options);
      const src=document.createElement('canvas');src.width=src.height=4;src.getContext('2d').putImageData(new ImageData(source.frames[0].data,4,4),0,0);
      const dst=document.createElement('canvas');dst.width=dst.height=2;GifEditorProcessor.drawFrame(dst.getContext('2d'),src,source,p,'Crop',options);
      const encoded=(await GifEditorProcessor.run({action:'process',blob,tool:'Crop',options})).blob,result=(await GifEditorProcessor.run({action:'decode',blob:encoded})).model;
      return {preview:Array.from(dst.getContext('2d').getImageData(0,0,2,2).data),output:Array.from(result.frames[0].data)};
    });
    assert.deepEqual(pixels.output,[255,0,0,255,0,255,0,255,0,0,255,255,255,255,255,255]);assert.deepEqual(pixels.preview,pixels.output);console.log('PASS crop preview/export pixel equality');
    await page.setViewportSize({width:375,height:667});
    for(const name of ['Resize','Crop','Downsizing','Format Convert','Rotate','Optimize','Reverse','Speed','Cut']){
      await tool(name);const size=await page.locator('.ed-fields').evaluate(e=>({w:e.clientWidth,sw:e.scrollWidth,h:e.clientHeight,sh:e.scrollHeight}));
      assert.ok(size.sw<=size.w,`${name}: horizontal overflow ${JSON.stringify(size)}`);
      assert.ok(size.sh<=size.h+1,`${name}: vertical overflow ${JSON.stringify(size)}`);
      const button=await page.locator('#edGo').boundingBox();assert.ok(button.y+button.height<=667);
      await page.click('#edBack');
    }
    await tool('Crop');await page.screenshot({path:path.join(root,'tests/editor-crop-mobile.png'),animations:'disabled'});
    const cdp=await page.context().newCDPSession(page);let touch=await page.locator('.handle-se').boundingBox();
    const x=touch.x+touch.width/2,y=touch.y+touch.height/2;
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x-30,y:y-20}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    rect=await page.locator('.ed-crop-box').evaluate(e=>JSON.parse(e.dataset.rect));assert.ok(rect.w<240&&rect.h<160);
    console.log('PASS mobile layout and touch cropping');
    assert.deepEqual(errors,[]);console.log('ALL HISTORY/PREVIEW CHECKS PASSED');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
