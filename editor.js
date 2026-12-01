(() => {
  'use strict';
  const $=s=>document.querySelector(s);
  const tools=['Resize','Crop','Downsizing','Format Convert','Rotate','Optimize','Reverse','Speed','Cut'];
  const names=['Resized','Cropped','Downsized','Converted','Rotated','Optimized','Reversed','Speed','Cut'];
  const tips=['카톡이나 발표자료에 넣기 좋게 크기를 맞추고 싶을 때','필요 없는 가장자리를 잘라내고 원하는 부분만 남기고 싶을 때','파일이 너무 커서 메신저로 안 보내질 때','소리 없는 짧은 영상(MP4)이나 사진 한 장(JPG)으로 바꿔 올려야 할 때','옆으로 누운 영상을 바로 세우거나 좌우를 뒤집고 싶을 때','화질은 그대로 두고 용량만 조금이라도 줄이고 싶을 때','장면을 거꾸로 돌려 재미있는 효과를 주고 싶을 때','움직임을 느리게 보여주거나 빠르게 넘기고 싶을 때','긴 GIF에서 마음에 드는 장면만 남기고 싶을 때'];
  const paths=['M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5M4 4l6 6m10 10-6-6','M6 2v16h16M2 6h16v16','M4 4l6 6m0-5v5H5m15 10-6-6m0 5v-5h5','M4 4h10l6 6v10H4zM14 4v6h6M7 15h10','M4 9a8 8 0 1 1 0 6M4 3v6h6','M12 3l2 6 6 3-6 2-2 7-2-7-6-2 6-3z','M11 5l-8 7 8 7zM21 5l-8 7 8 7z','M4 18a9 9 0 1 1 16 0M12 12l5-5M12 17v1','M8 8l12 12M8 16L20 4M4 3a3 3 0 1 0 0 6 3 3 0 0 0 0-6M4 15a3 3 0 1 0 0 6 3 3 0 0 0 0-6'];
  const icon=i=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[i]}"/></svg>`;
  paths[0]='M3 13h8v8H3zM8 3h13v13H8zM5 10l7-6m-4 0h4v4';
  paths[2]='M5 3h9l5 5v13H5zM14 3v5h5M12 10v8m-3-3 3 3 3-3';
  tools.push('Combine');names.push('Combined');tips.push('짧은 움짤 두 개를 이어 하나로 만들거나, 전후 모습을 나란히 비교하고 싶을 때');
  paths.push('M2 3h7v7H2zM15 3h7v7h-7zM5 12l5 4m9-4-5 4M8 16h8v6H8z');
  const E={source:null,result:null,model:null,history:[],at:0,sourceAt:0,editIndex:null,preview:null,cropRect:null,handle:null,base:'animation',busy:false,tool:null,urls:new Set(),compare:false};
  Object.assign(E,{clips:[],clipSerial:0,combine:null,saving:false});
  const url=b=>{const u=URL.createObjectURL(b);E.urls.add(u);return u;};
  const bytes=n=>n<1048576?`${(n/1024).toFixed(1)} KB`:`${(n/1048576).toFixed(2)} MB`;
  const duration=m=>m.frames.reduce((n,f)=>n+f.delay,0);
  const text=(tag,value,cls)=>{const e=document.createElement(tag);e.textContent=value;if(cls)e.className=cls;return e;};
  $('.topbar').insertAdjacentHTML('beforeend',`<nav class="mode-tabs" aria-label="작업 화면"><button id="makeTab" aria-selected="true">만들기</button><button id="editTab" aria-selected="false">편집하기</button></nav><button id="editorSave" class="ed-primary" disabled>저장</button>`);
  $('body').insertAdjacentHTML('beforeend',`<main id="editor" hidden>
    <section id="edWelcome"><span class="ed-eyebrow">GIF EDITOR · 내 기기에서 안전하게</span><h1>움짤 공방</h1><p>자르고, 돌리고, 빠르게 — 내 GIF를 다듬는 곳</p>
      <div id="edDrop" tabindex="0" role="button" aria-label="GIF 파일 올리기"><span class="gif-file" aria-hidden="true">GIF</span><strong>GIF를 여기로 끌어다 놓으세요</strong><button id="edPick" class="ed-primary">GIF 선택</button><span>한 번에 하나 · 서버 전송 없이 편집</span></div>
      <button id="edSample" class="ed-link">샘플 GIF로 체험하기</button>
    </section>
    <section id="edWorkspace" hidden><div class="ed-work-head"><div id="edHistory" aria-label="편집 기록"></div><button id="edNew" class="ed-link">다른 GIF 열기</button></div><div class="ed-columns"><section id="edPanels" aria-label="GIF 미리보기"></section><aside id="edTools"><h2>Editor Tools</h2><div id="edToolBody"></div></aside></div></section>
    <div id="edStatus" role="status" aria-live="polite" hidden></div>
    <div id="edProgress" hidden><label for="edMeter">처리 중 <span id="edPercent">0%</span></label><progress id="edMeter" max="100" value="0"></progress></div>
    <input id="edInput" type="file" accept=".gif,image/gif" hidden>
  </main>`);
  $('#edTools').insertAdjacentHTML('beforeend','<details id="edClips"><summary>조각 보관함 <span id="edClipCount">0</span></summary><div id="edClipList"></div></details>');
  $('body').insertAdjacentHTML('beforeend',`<dialog id="edClipPicker" class="ed-dialog" aria-labelledby="edClipPickerTitle"><h2 id="edClipPickerTitle">보관함에서 고르기</h2><div id="edClipChoices"></div><button id="edClipPickerClose">닫기</button></dialog><dialog id="edSaved" class="ed-dialog" aria-labelledby="edSavedTitle"><h2 id="edSavedTitle">저장 완료</h2><div id="edSavedMedia"></div><p id="edSavedName"></p><p id="edSavedSize"></p><div class="ed-saved-actions"><button id="edSavedNew">새 GIF 편집하기</button><button id="edSavedContinue" class="ed-primary">이어서 편집하기</button><button id="edSavedMake">동영상으로 GIF 만들기</button></div></dialog>`);
  $('#edClipPickerClose').onclick=()=>$('#edClipPicker').close();
  $('#edSavedContinue').onclick=()=>$('#edSaved').close();
  $('#edSavedNew').onclick=()=>{$('#edSaved').close();resetEditor();mode(true);};
  $('#edSavedMake').onclick=()=>{$('#edSaved').close();mode(false);};
  const send=text('button','편집하기로 보내기','btn btn-ghost');send.id='sendToEditor';$('#gifBox').append(send);
  send.onclick=()=>{if(state.gifBlob){mode(true);load(state.gifBlob,state.gifName||'animation.gif');}};
  function mode(edit){if(E.busy)return;$('.wrap').hidden=edit;$('#editor').hidden=!edit;document.body.classList.toggle('editing',edit);$('#makeTab').setAttribute('aria-selected',!edit);$('#editTab').setAttribute('aria-selected',edit);$('#editorSave').disabled=edit?!E.source:!state.gifBlob;}
  $('#makeTab').onclick=()=>mode(false);$('#editTab').onclick=()=>mode(true);
  new MutationObserver(()=>{if(!document.body.classList.contains('editing'))$('#editorSave').disabled=!state.gifBlob;}).observe($('#downloadBtn'),{attributes:true,attributeFilter:['disabled']});
  function notice(message,error=false){const e=$('#edStatus');e.hidden=!message;e.textContent=message;e.classList.toggle('error',error);}
  function busy(on){E.busy=on;$('#editor').setAttribute('aria-busy',on);$('#edWorkspace').inert=on;$('#edWelcome').inert=on;$('#edProgress').hidden=!on;$('#makeTab').disabled=on;$('#editTab').disabled=on;$('#editorSave').disabled=on||!E.source;}
  function progress(n){$('#edMeter').value=n;$('#edPercent').textContent=`${Math.round(n)}%`;}
  // Local file pages cannot reliably start workers. The same engine also runs
  // as a classic script, without fetch/module requests that file:// blocks.
  let useWorker=location.protocol!=='file:' && typeof Worker==='function';
  function job(q){
    const onPage=()=>{
      if(!window.GifEditorProcessor)throw Error('GIF 편집에 필요한 파일을 불러오지 못했어요. 내려받은 파일을 같은 폴더에 두고 다시 열어 주세요.');
      return window.GifEditorProcessor.run(q,progress);
    };
    if(!useWorker)return Promise.resolve().then(onPage);
    return new Promise((resolve,reject)=>{
      let worker,settled=false;
      const finish=()=>{settled=true;if(worker){worker.onmessage=null;worker.onerror=null;worker.onmessageerror=null;worker.terminate();}};
      const fallback=()=>{if(settled)return;finish();useWorker=false;Promise.resolve().then(onPage).then(resolve,reject);};
      try{
        worker=new Worker('editor-worker.js');
        worker.onmessage=({data:d})=>{
          if(settled)return;
          if(d.progress!==undefined)progress(d.progress);
          if(d.done||d.error){finish();d.error?reject(Error(d.error)):resolve(d);}
        };
        worker.onerror=event=>{event.preventDefault();fallback();};
        worker.onmessageerror=fallback;
        worker.postMessage(q);
      }catch{fallback();}
    });
  }
  function friendlyError(error,fallback='GIF를 처리하지 못했어요. 파일이 손상되지 않았는지 확인하고 다시 시도해 주세요.'){
    const message=error?.message||'';
    // Keep our own Korean guidance, never expose native/library diagnostics.
    return /^(?:메모리 한도|읽을 수 있는 장면|이 GIF|GIF 편집에 필요한 파일|80 MB|▧ GIF|이 브라우저|동영상 인코딩|정확한 동영상|JPG 변환|동영상 변환|두 번째 GIF|시작·끝 장면)/.test(message)?message:fallback;
  }
  async function run(fn){if(E.busy)return;busy(true);progress(0);notice('');try{await fn();}catch(e){notice(friendlyError(e),true);}finally{busy(false);}}
  async function read(blob,name){const {model}=await job({action:'decode',blob});return {blob,name,model,url:url(blob),type:'gif'};}
  async function load(blob,name,handle=null){await run(async()=>{
    name=typeof name==='string'&&name&&!name.startsWith('blob:')?name:(blob.name||'sample.gif');
    if(blob.size>80*1024*1024)throw Error('80 MB 이하의 GIF를 올려 주세요.');
    const sig=new TextDecoder().decode(await blob.slice(0,6).arrayBuffer());
    if(!/^GIF8[79]a$/.test(sig))throw Error('▧ GIF · 편집할 수 있는 파일은 GIF뿐이에요');
    const item=await read(blob,name);
    for(const u of E.urls)if(u!==item.url){URL.revokeObjectURL(u);E.urls.delete(u);}
    E.source=item;E.model=item.model;E.result=null;E.history=[{blob:item.blob,name:item.name,label:'Original'}];E.at=0;E.sourceAt=0;E.handle=handle;E.base=name.replace(/\.gif$/i,'');
    E.clips=[];E.clipSerial=0;E.combine=null;renderClips();
    $('#edWelcome').hidden=true;$('#edWorkspace').hidden=false;renderPanels();renderHistory();menu();
    if(!handle)notice('이 업로드 방식에서는 원래 폴더를 알 수 없어요. 저장할 때 위치를 선택해 주세요.');
  });}
  async function pick(){if(E.busy)return;if(window.showOpenFilePicker){try{const [h]=await showOpenFilePicker({id:'gif-studio',multiple:false,types:[{description:'GIF',accept:{'image/gif':['.gif']}}]});await load(await h.getFile(),h.name,h);}catch(e){if(e.name!=='AbortError')$('#edInput').click();}}else $('#edInput').click();}
  $('#edPick').onclick=e=>{e.stopPropagation();pick();};$('#edDrop').onclick=pick;$('#edDrop').onkeydown=e=>{if(e.target===e.currentTarget&&['Enter',' '].includes(e.key)){e.preventDefault();pick();}};
  $('#edNew').onclick=pick;
  $('#edInput').onchange=e=>{if(e.target.files[0])load(e.target.files[0],e.target.files[0].name);e.target.value='';};
  $('#editor').ondragover=e=>{e.preventDefault();$('#edDrop').classList.add('over');};
  $('#editor').ondragleave=()=>$('#edDrop').classList.remove('over');
  $('#editor').ondrop=async e=>{e.preventDefault();e.stopPropagation();$('#edDrop').classList.remove('over');if(E.busy)return;const files=[...e.dataTransfer.files];if(files.length!==1){notice('GIF를 한 개만 올려 주세요.',true);return;}const pending=e.dataTransfer.items[0]?.getAsFileSystemHandle?.();let handle=null;try{handle=pending?await pending:null;}catch{}await load(files[0],files[0].name,handle);};
  $('#edSample').onclick=()=>run(async()=>{const {blob}=await job({action:'sample'});const sample=new File([blob],'sample.gif',{type:'image/gif'});busy(false);await load(sample,sample.name);});
  function meta(item){const row=document.createElement('div');row.className='ed-meta';const m=item.model;[item.name,bytes(item.blob.size),`${m.w}×${m.h}`,`${m.frames.length} 장면`,`${(duration(m)/1000).toFixed(2)}초`].forEach(v=>row.append(text('span',v)));return row;}
  function renderPanels(){stopPreview();const host=$('#edPanels');host.replaceChildren();E.compare=false;
    [E.source,E.result].filter(Boolean).forEach((item,i)=>{
      const panel=document.createElement('section');panel.className='ed-panel';panel.dataset.open=String(E.result?i===1:true);
      const head=text('button',`${panel.dataset.open==='true'?'−':'+'}  ${item.title||'Original GIF'}`,'ed-panel-title');head.setAttribute('aria-expanded',panel.dataset.open);
      const body=document.createElement('div');body.className='ed-panel-body';
      const stage=document.createElement('div');stage.className='ed-stage';
      const media=document.createElement(item.type==='mp4'||item.type==='webm'?'video':'img');media.src=item.preview||item.url;media.alt=i?'편집 결과':'원본 GIF';if(media.tagName==='VIDEO'){media.controls=true;media.loop=true;media.muted=true;media.playsInline=true;}stage.append(media);body.append(stage,meta(item));
      if(i){const actions=document.createElement('div');actions.className='ed-actions';const download=text('button','다운로드','ed-primary');download.onclick=()=>save(item,item.name);actions.append(download);
        if(item.type==='gif'){const next=text('button','이어서 편집');next.onclick=()=>{E.source=item;E.model=item.model;E.sourceAt=E.at;E.result=null;renderPanels();menu();};const compare=text('button','비교');compare.onclick=()=>{E.compare=!E.compare;if(!E.compare){renderPanels();return;}stage.replaceChildren();stage.classList.add('ed-compare');const a=document.createElement('img'),b=document.createElement('img');a.src=E.source.url;b.src=item.url;a.alt='원본';b.alt='결과';a.className='compare-before';b.className='compare-after';const line=document.createElement('div');line.className='compare-line';const slider=document.createElement('input');slider.type='range';slider.min=0;slider.max=100;slider.value=50;slider.setAttribute('aria-label','원본과 결과 비교 위치');slider.oninput=()=>stage.style.setProperty('--split',`${slider.value}%`);stage.append(b,a,line,slider,text('span','원본 | 결과','compare-label'));};actions.append(next,compare);}
        if(item.title==='Cut GIF'){const keep=text('button','보관함에 담기');keep.onclick=()=>keepClip(item);actions.append(keep);}
        body.append(actions);if(item.note)body.append(text('p',item.note,'ed-result-note'));
      }
      head.onclick=()=>{const expand=panel.dataset.open!=='true';host.querySelectorAll('.ed-panel').forEach(p=>{const open=p===panel&&expand;p.dataset.open=String(open);const b=p.querySelector('.ed-panel-title');b.setAttribute('aria-expanded',open);b.textContent=(open?'−':'+')+b.textContent.slice(1);});if(E.tool){if(expand)startPreview(E.tool==='Crop');else stopPreview();}};panel.append(head,body);host.append(panel);
    });
  }
  function stopPreview(){E.preview?.destroy();E.preview=null;}
  function previewOptions(){return E.tool==='Combine'?{...options(),firstModel:E.combine?.first?.model,secondModel:E.combine?.second?.model}:options();}
  function startPreview(cropEditing=false){
    stopPreview();
    const stage=$('.ed-panel[data-open="true"] .ed-stage');
    if(!stage||!E.tool)return;
    if(E.tool==='Combine'&&!E.combine?.second)return;
    E.preview=new GifEditorPreview(stage,E.model,E.tool,previewOptions(),{
      cropEditing,
      onCrop:rect=>{E.cropRect=rect;refreshPreview(true);},
      onInfo:info=>{
        const tags=stage.parentElement.querySelectorAll('.ed-meta span');
        if(tags[2])tags[2].textContent=`${info.w}×${info.h}`;
        if(tags[3])tags[3].textContent=`${info.frames} 장면`;
        if(tags[4])tags[4].textContent=`${(info.duration/1000).toFixed(2)}초`;
        if($('#edCropInfo'))$('#edCropInfo').textContent=`${info.w}×${info.h} · X ${Math.round(E.cropRect.x)}, Y ${Math.round(E.cropRect.y)}`;
      },
      onError:error=>notice(friendlyError(error),true)
    });
  }
  function refreshPreview(cropEditing=E.preview?.cropEditing){
    if(!E.preview)return;
    if(E.preview.stage!==$('.ed-panel[data-open="true"] .ed-stage')){startPreview(cropEditing);return;}
    const o=previewOptions();
    if(E.tool==='Cut'&&(!Number.isInteger(o.start)||!Number.isInteger(o.end)||o.start<1||o.end>E.model.frames.length||o.start>o.end))return;
    E.preview.update(o,cropEditing);
  }
  async function historyItem(index){
    const item=E.history[index];
    if(!item.type||item.type==='gif')return {...await read(item.blob,item.name),title:item.title};
    return {...item,url:url(item.blob)};
  }
  function renderHistory(){
    const host=$('#edHistory');host.replaceChildren();
    E.history.forEach((item,index)=>{
      if(index)host.append(text('span','→'));
      const button=text('button',item.label);button.setAttribute('aria-current',index===E.at?'step':'false');
      button.onclick=()=>run(async()=>{
        stopPreview();
        const selected=await historyItem(index);
        E.at=index;
        if(index===0){E.source=selected;E.model=selected.model;E.sourceAt=0;E.result=null;menu();}
        else{
          E.source=await historyItem(index-1);E.model=E.source.model;E.sourceAt=index-1;
          E.result=selected;E.editIndex=index;renderPanels();
          if(item.label==='Combine')E.combine={first:await read(item.options.firstBlob,item.options.firstName),second:await read(item.options.secondBlob,item.options.secondName)};
          settings(item.label,item.options,{restoring:true});
        }
        renderHistory();
      });
      host.append(button);
    });
  }
  function menu(){
    stopPreview();E.tool=null;E.editIndex=null;
    renderPanels();$('#edTools h2').textContent='Editor Tools';
    const host=$('#edToolBody');host.className='ed-grid';host.replaceChildren();
    tools.forEach((tool,index)=>{
      const button=document.createElement('button');button.innerHTML=icon(index);
      button.append(text('span',tool));button.title=tips[index];
      button.onclick=()=>settings(tool);host.append(button);
    });
  }
  const range=(id,label,min,max,value,step=1)=>`<label class="ed-range" for="${id}"><span>${label}</span><output id="${id}Value">${value}</output><input id="${id}" type="range" min="${min}" max="${max}" value="${value}" step="${step}"></label>`;
  function settings(tool,saved=null,{restoring=false}={}){
    stopPreview();notice('');E.tool=tool;if(!restoring)E.editIndex=null;
    if(tool==='Combine'&&!restoring)E.combine={first:E.source,second:E.combine?.second||null};
    $('#edTools h2').textContent=tool;
    const host=$('#edToolBody');host.className='ed-settings';const m=E.model;
    const select=(id,label,opts)=>`<label class="ed-select">${label}<select id="${id}">${opts.map(([v,l])=>`<option value="${v}">${l}</option>`).join('')}</select></label>`;
    E.cropRect=saved?.crop?structuredClone(saved.crop):{x:0,y:0,w:m.w,h:m.h};
    let html='';
    if(tool==='Resize')html=range('edX','가로 X · px',Math.max(1,Math.round(m.w*.05)),m.w*3,m.w)+`<button id="edLock" aria-pressed="true" class="ed-lock">비율 잠금</button>`+range('edY','세로 Y · px',Math.max(1,Math.round(m.h*.05)),m.h*3,m.h);
    if(tool==='Crop')html=`<div id="edRatios" role="group" aria-label="자르기 비율">${[['0','자유'],['1','1:1'],[4/3,'4:3'],[3/4,'3:4'],[16/9,'16:9'],[9/16,'9:16']].map(([value,label])=>`<button type="button" data-ratio="${value}" aria-pressed="${Number(value)===0}">${label}</button>`).join('')}</div><input id="edRatio" type="hidden" value="0"><div class="ed-crop-info"><output id="edCropInfo"></output><button id="edCropAdjust" type="button">영역 조정</button></div>`+select('edFill','화면 채우기',[['color','한 가지 색으로 여백 채우기'],['cover','확대해서 꽉 채우기']])+`<label id="edColorLabel">여백 색 <input type="color" id="edColor" value="#ffffff"></label>`;
    if(tool==='Downsizing')html=`<label><input type="checkbox" id="edShrink" checked> 크기 줄이기 (70%)</label><label><input type="checkbox" id="edSkip"> 장면 일부 빼기 (한 장씩 건너뛰기)</label><label><input type="checkbox" id="edColors"> 색 수 줄이기 (64색)</label><p id="edEstimate"></p><small>예상값이며, 실제 용량은 장면에 따라 달라요.</small>`;
    if(tool==='Format Convert')html=select('edFormat','저장 형식',[['mp4','MP4 동영상'],['jpg','JPG 첫 장면'],['zip','모든 장면 JPG · ZIP']])+`<p>동영상은 한 번 재생하는 시간만큼 변환 시간이 필요해요. 투명한 부분은 흰색으로 저장됩니다.</p>`;
    if(tool==='Rotate')html=select('edRotation','회전 / 뒤집기',[['90','90° 시계 방향'],['180','180°'],['270','270° 시계 방향'],['horizontal','좌우 뒤집기'],['vertical','위아래 뒤집기']]);
    if(tool==='Optimize')html=`<p>장면과 재생 시간을 유지하며 색상표와 압축을 다시 정리해요.</p><p>이미 충분히 작은 GIF는 원본 용량을 유지합니다.</p>`;
    if(tool==='Reverse')html=`<p>마지막 장면부터 처음 장면 순서로 재생합니다.</p>`;
    if(tool==='Speed')html=range('edSpeed','재생 속도 · 배',.25,4,1,.05)+`<p id="edDuration"></p><small>GIF 시간 단위에 맞춰 반올림됩니다. 장면당 최소 0.02초.</small>`;
    if(tool==='Cut')html=`<div id="edFilm" aria-label="장면 목록"></div><div class="ed-cut-inputs"><label>시작 장면 <input id="edStart" type="number" min="1" max="${m.frames.length}" value="1"></label><label>끝 장면 <input id="edEnd" type="number" min="1" max="${m.frames.length}" value="${m.frames.length}"></label></div><p>장면 사진을 눌러 시작·끝을 차례로 골라 주세요.</p>`;
    if(tool==='Combine')html=combineHTML();
    host.innerHTML=`<div class="ed-fields"><p class="ed-guide"><strong>이럴 때 사용해 보세요</strong>${tips[tools.indexOf(tool)]}</p>${html}</div><div class="ed-setting-actions"><button id="edBack">Back</button><button id="edGo" class="ed-primary">Apply</button></div>`;
    const mapping={edX:'w',edY:'h',edRatio:'ratio',edFill:'fill',edColor:'color',edShrink:'shrink',edSkip:'skip',edColors:'colors',edRotation:'rotation',edSpeed:'speed',edStart:'start',edEnd:'end',edFormat:'format',edCombineMode:'combineMode',edCombineDirection:'direction',edCombineColor:'combineColor'};
    if(saved)for(const [id,key] of Object.entries(mapping)){
      const input=$('#'+id);if(!input||saved[key]===undefined)continue;
      if(input.type==='checkbox')input.checked=saved[key];else input.value=saved[key];
    }
    $('#edBack').onclick=()=>{
      if(E.editIndex!==null&&E.result?.type==='gif'){E.source=E.result;E.model=E.result.model;E.sourceAt=E.at;E.result=null;}
      menu();
    };
    $('#edGo').onclick=apply;
    if(tool==='Cut'){const keep=text('button','보관함에 담기');keep.id='edKeepCut';keep.onclick=keepCurrentCut;$('#edGo').before(keep);}
    if(tool==='Combine')setupCombine();
    const rangeValues=()=>host.querySelectorAll('input[type=range]').forEach(input=>$('#'+input.id+'Value').value=input.value);
    rangeValues();
    if(tool==='Resize'){
      let locked=saved?.locked!==false;
      const paintLock=()=>{$('#edLock').setAttribute('aria-pressed',locked);$('#edLock').innerHTML=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="${locked?'M8 10V6a4 4 0 0 1 8 0v4':'M8 10V6a4 4 0 0 1 8 0'}"/></svg>${locked?'비율 잠금':'비율 해제'}`;};
      paintLock();$('#edLock').onclick=()=>{locked=!locked;paintLock();};
      ['edX','edY'].forEach(id=>$('#'+id).oninput=()=>{
        if(locked){if(id==='edX')$('#edY').value=Math.round(Number($('#edX').value)*m.h/m.w);else $('#edX').value=Math.round(Number($('#edY').value)*m.w/m.h);}
        rangeValues();
      });
    }
    if(tool==='Crop'){
      const mark=()=>$('#edRatios').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',Number(b.dataset.ratio)===Number($('#edRatio').value)));
      mark();$('#edRatios').querySelectorAll('button').forEach(button=>button.onclick=()=>{
        const ratio=Number(button.dataset.ratio);$('#edRatio').value=ratio;
        const c=E.cropRect,cx=c.x+c.w/2,cy=c.y+c.h/2;let {w,h}=c;
        if(ratio){if(w/h>ratio)w=h*ratio;else h=w/ratio;}
        E.cropRect={x:cx-w/2,y:cy-h/2,w,h};mark();refreshPreview(true);
      });
      $('#edCropAdjust').onclick=()=>refreshPreview(true);
      const colorVisibility=()=>$('#edColorLabel').hidden=$('#edFill').value==='cover';
      $('#edFill').onchange=colorVisibility;colorVisibility();
    }
    if(tool==='Downsizing'){
      const update=()=>$('#edEstimate').textContent=`예상 용량 ≈ ${bytes(E.source.blob.size*($('#edShrink').checked?.49:1)*($('#edSkip').checked?.6:1)*($('#edColors').checked?.65:1))}`;
      host.querySelectorAll('input').forEach(input=>input.onchange=update);update();
    }
    if(tool==='Speed'){
      const update=()=>{rangeValues();$('#edDuration').textContent=`변경 후 ${(m.frames.reduce((sum,f)=>sum+Math.max(20,Math.round(f.delay/Number($('#edSpeed').value)/10)*10),0)/1000).toFixed(2)}초`;};
      $('#edSpeed').oninput=update;update();
    }
    if(tool==='Cut'){
      let start=true;const film=$('#edFilm');
      const highlight=()=>film.querySelectorAll('button').forEach((b,i)=>b.classList.toggle('selected',i+1>=Number($('#edStart').value)&&i+1<=Number($('#edEnd').value)));
      m.frames.forEach((frame,i)=>{
        const source=canvasFrame(frame),thumb=document.createElement('canvas');thumb.width=80;thumb.height=Math.max(1,Math.round(80*m.h/m.w));thumb.getContext('2d').drawImage(source,0,0,thumb.width,thumb.height);
        const button=document.createElement('button');button.append(thumb,text('span',String(i+1)));
        button.onclick=()=>{const input=$(start?'#edStart':'#edEnd');input.value=i+1;start=!start;if(Number($('#edStart').value)>Number($('#edEnd').value))$('#edEnd').value=$('#edStart').value;highlight();refreshPreview();};film.append(button);
      });
      $('#edStart').oninput=highlight;$('#edEnd').oninput=highlight;highlight();
    }
    host.oninput=()=>refreshPreview(tool==='Crop'?true:undefined);
    host.onchange=()=>refreshPreview(tool==='Crop'?true:undefined);
    startPreview(tool==='Crop'&&!restoring);
  }
  function options(){
    const value=id=>$('#'+id)?.value,checked=id=>!!$('#'+id)?.checked;
    return {w:Number(value('edX')),h:Number(value('edY')),locked:$('#edLock')?.getAttribute('aria-pressed')!=='false',ratio:Number(value('edRatio')),crop:E.tool==='Crop'?structuredClone(E.cropRect):undefined,fill:value('edFill'),color:value('edColor'),shrink:checked('edShrink'),skip:checked('edSkip'),colors:checked('edColors'),rotation:value('edRotation'),speed:Number(value('edSpeed')),start:Number(value('edStart')),end:Number(value('edEnd')),format:value('edFormat'),...(E.tool==='Combine'?{combineMode:value('edCombineMode'),direction:value('edCombineDirection'),combineColor:value('edCombineColor'),firstBlob:E.combine?.first?.blob,secondBlob:E.combine?.second?.blob,firstName:E.combine?.first?.name,secondName:E.combine?.second?.name}:{})};
  }
  async function apply(){
    const tool=E.tool,o=options();
    if(tool==='Combine'&&!o.secondBlob){notice('두 번째 GIF를 먼저 골라 주세요.',true);return;}
    if(tool==='Cut'&&(!Number.isInteger(o.start)||!Number.isInteger(o.end)||o.start<1||o.end>E.model.frames.length||o.start>o.end)){notice('시작·끝 장면을 올바른 범위로 골라 주세요.',true);return;}
    await run(async()=>{
      stopPreview();
      const prefix=names[tools.indexOf(tool)],inputIndex=E.editIndex===null?E.sourceAt:E.editIndex-1;
      let result;
      if(tool==='Format Convert')result=await convertFormat(o.format);
      else{
        const {blob}=await job({action:'process',blob:E.source.blob,tool,options:o});
        result=await read(blob,`${prefix}_${E.base}.gif`);result.title=`${prefix} GIF`;
        if(tool==='Optimize')result.note=`${bytes(E.source.blob.size)} → ${bytes(blob.size)} · ${Math.max(0,(1-blob.size/E.source.blob.size)*100).toFixed(1)}% 감소`;
      }
      E.result=result;
      E.history=E.history.slice(0,inputIndex+1);
      E.history.push({blob:result.blob,name:result.name,title:result.title,type:result.type,preview:result.preview,model:result.type==='gif'?null:result.model,label:tool,options:structuredClone(o)});
      E.at=E.history.length-1;renderHistory();menu();progress(100);
    });
  }

  function thumbnail(item){
    const m=item.model,source=document.createElement('canvas'),thumb=document.createElement('canvas');
    source.width=m.w;source.height=m.h;source.getContext('2d').putImageData(new ImageData(m.frames[0].data,m.w,m.h),0,0);
    const s=Math.min(100/m.w,60/m.h);thumb.width=Math.max(1,Math.round(m.w*s));thumb.height=Math.max(1,Math.round(m.h*s));
    thumb.getContext('2d').drawImage(source,0,0,thumb.width,thumb.height);return thumb.toDataURL('image/png');
  }
  function renderClips(expand=false){
    const details=$('#edClips'),list=$('#edClipList');list.replaceChildren();$('#edClipCount').textContent=E.clips.length;
    if(!E.clips.length){details.open=false;list.append(text('p','Cut에서 마음에 드는 구간을 담아 주세요.'));}
    else if(expand)details.open=true;
    E.clips.forEach(clip=>{
      const card=document.createElement('div');card.className='ed-clip-card';
      const img=document.createElement('img');img.src=clip.thumb;img.alt=`${clip.id}번 조각`;
      const label=text('span',`${clip.id}번 조각 · ${(duration(clip.model)/1000).toFixed(2).replace(/0$/,'')}초`);
      const remove=text('button','×');remove.setAttribute('aria-label',`${clip.id}번 조각 삭제`);
      remove.onclick=()=>{E.clips=E.clips.filter(c=>c!==clip);renderClips();if(E.tool==='Combine')syncCombine();};
      card.append(img,label,remove);list.append(card);
    });
  }
  function keepClip(item){
    const id=++E.clipSerial;
    // A separate blob reference keeps a fragment independent from history edits.
    const clip={...item,id,name:`${id}번 조각.gif`,url:url(item.blob),thumb:thumbnail(item)};
    E.clips.push(clip);renderClips(true);
  }
  async function keepCurrentCut(){
    const o=options();
    if(!Number.isInteger(o.start)||!Number.isInteger(o.end)||o.start<1||o.end>E.model.frames.length||o.start>o.end){notice('시작·끝 장면을 올바른 범위로 골라 주세요.',true);return;}
    await run(async()=>{
      const {blob}=await job({action:'process',blob:E.source.blob,tool:'Cut',options:o});
      keepClip(await read(blob,`Cut_${E.base}.gif`));
    });
  }
  function chooseClip(slot){
    const host=$('#edClipChoices');host.replaceChildren();$('#edClipPickerTitle').textContent=`${slot==='first'?'첫 번째':'두 번째'} GIF · 보관함에서 고르기`;
    if(!E.clips.length)host.append(text('p','Cut에서 먼저 조각을 담아 주세요.'));
    E.clips.forEach(clip=>{
      const button=document.createElement('button'),img=document.createElement('img');img.src=clip.thumb;img.alt='';
      button.append(img,text('span',`${clip.id}번 조각 · ${(duration(clip.model)/1000).toFixed(2)}초`));
      button.onclick=()=>{E.combine[slot]=clip;$('#edClipPicker').close();syncCombine();startPreview();};host.append(button);
    });
    $('#edClipPicker').showModal();
  }
  function combineHTML(){return `<div class="ed-combine-slots"><div class="ed-combine-slot"><strong>첫 번째 GIF</strong><div class="ed-combine-file"><img id="edCombineFirstImage" alt="첫 번째 GIF"><span id="edCombineFirstName"></span></div><button id="edCombineFirstClip">보관함에서 고르기</button></div><div class="ed-combine-slot" id="edCombineDrop"><strong>두 번째 GIF · 끌어 놓기</strong><div class="ed-combine-file"><img id="edCombineSecondImage" alt="두 번째 GIF" hidden><span id="edCombineSecondName">GIF를 골라 주세요</span></div><div class="ed-combine-pick"><button id="edCombinePick">파일 선택</button><button id="edCombineSample">샘플</button></div><button id="edCombineSecondClip">보관함에서 고르기</button><input id="edCombineInput" type="file" accept=".gif,image/gif" hidden></div></div><div class="ed-combine-controls"><label>합치는 방법<select id="edCombineMode"><option value="sequence">이어 붙이기</option><option value="side">나란히 붙이기</option></select></label><label id="edCombineDirectionLabel">방향<select id="edCombineDirection"><option value="horizontal">좌우</option><option value="vertical">위아래</option></select></label></div><div class="ed-combine-bottom"><label>여백 색 <input type="color" id="edCombineColor" value="#ffffff"></label><button id="edCombineSwap">순서 바꾸기</button></div>`;}
  function syncCombine(){
    if(!$('#edCombineMode'))return;
    for(const slot of ['first','second']){
      const cap=slot==='first'?'First':'Second',item=E.combine[slot],img=$('#edCombine'+cap+'Image');
      img.hidden=!item;if(item)img.src=item.url;
      $('#edCombine'+cap+'Name').textContent=item?item.name:'GIF를 골라 주세요';
      $('#edCombine'+cap+'Clip').disabled=!E.clips.length;
    }
    $('#edCombineSwap').disabled=!E.combine.second;$('#edGo').disabled=!E.combine.second;
    $('#edCombineDirectionLabel').hidden=$('#edCombineMode').value!=='side';
  }
  async function loadSecond(file){
    await run(async()=>{
      if(file.size>80*1024*1024)throw Error('80 MB 이하의 GIF를 올려 주세요.');
      if(!/^GIF8[79]a$/.test(new TextDecoder().decode(await file.slice(0,6).arrayBuffer())))throw Error('▧ GIF · 편집할 수 있는 파일은 GIF뿐이에요');
      E.combine.second=await read(file,file.name||'sample.gif');syncCombine();startPreview();
    });
  }
  function setupCombine(){
    $('#edCombinePick').textContent='파일';$('#edCombinePick').setAttribute('aria-label','두 번째 GIF 파일 선택');
    $('#edCombineSecondClip').textContent='보관함';$('#edCombineSecondClip').setAttribute('aria-label','두 번째 GIF 보관함에서 고르기');
    $('.ed-combine-pick').append($('#edCombineSecondClip'));
    $('#edCombinePick').onclick=()=>$('#edCombineInput').click();
    $('#edCombineInput').onchange=e=>{const file=e.target.files[0];e.target.value='';if(file)loadSecond(file);};
    $('#edCombineSample').onclick=()=>run(async()=>{const {blob}=await job({action:'sample'});E.combine.second=await read(blob,'sample.gif');syncCombine();startPreview();});
    $('#edCombineFirstClip').onclick=()=>chooseClip('first');$('#edCombineSecondClip').onclick=()=>chooseClip('second');
    $('#edCombineSwap').onclick=()=>{[E.combine.first,E.combine.second]=[E.combine.second,E.combine.first];syncCombine();startPreview();};
    $('#edCombineMode').onchange=syncCombine;
    const drop=$('#edCombineDrop');
    drop.ondragover=e=>{e.preventDefault();e.stopPropagation();drop.classList.add('over');};
    drop.ondragleave=()=>drop.classList.remove('over');
    drop.ondrop=e=>{e.preventDefault();e.stopPropagation();drop.classList.remove('over');if(E.busy)return;const files=[...e.dataTransfer.files];if(files.length!==1){notice('GIF를 한 개만 올려 주세요.',true);return;}loadSecond(files[0]);};
    syncCombine();
  }
  function resetEditor(){
    stopPreview();for(const u of E.urls)URL.revokeObjectURL(u);E.urls.clear();
    Object.assign(E,{source:null,result:null,model:null,history:[],at:0,sourceAt:0,editIndex:null,tool:null,handle:null,clips:[],clipSerial:0,combine:null});
    $('#edPanels').replaceChildren();$('#edHistory').replaceChildren();$('#edWorkspace').hidden=true;$('#edWelcome').hidden=false;$('#editorSave').disabled=true;renderClips();notice('');
  }
  function showSaved(item,name){
    const host=$('#edSavedMedia');host.replaceChildren();
    const video=['mp4','webm'].includes(item.type),media=document.createElement(video?'video':'img');
    media.src=item.type==='zip'?thumbnail(item):url(item.blob);media.alt='저장한 파일 미리보기';
    if(video){media.controls=true;media.muted=true;media.loop=true;media.playsInline=true;}
    host.append(media);$('#edSavedName').textContent=name;$('#edSavedSize').textContent=bytes(item.blob.size);$('#edSaved').showModal();$('#edSavedContinue').focus();
  }
  function canvasFrame(f){const c=document.createElement('canvas');c.width=E.model.w;c.height=E.model.h;c.getContext('2d').putImageData(new ImageData(f.data,c.width,c.height),0,0);return c;}
  function jpeg(f){const source=canvasFrame(f),c=document.createElement('canvas');c.width=source.width;c.height=source.height;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(source,0,0);return new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error('JPG 변환에 실패했어요.')),'image/jpeg',.95));}
  async function convertFormat(format){let blob,type=format,note='',preview;const model=E.model;
    if(format==='jpg')blob=await jpeg(model.frames[0]);
    else if(format==='zip'){const entries=[];for(let i=0;i<model.frames.length;i++){entries.push({name:`${E.base}_${String(i+1).padStart(4,'0')}.jpg`,data:new Uint8Array(await (await jpeg(model.frames[i])).arrayBuffer())});progress((i+1)/model.frames.length*100);}blob=buildZip(entries);preview=url(await jpeg(model.frames[0]));}
    else {
      if(!window.MediaRecorder)throw Error('이 브라우저는 동영상 저장을 지원하지 않아요. JPG 또는 ZIP을 선택해 주세요.');
      const mimes=['video/mp4;codecs=avc1.42E01E','video/mp4','video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm'].filter(t=>MediaRecorder.isTypeSupported(t));
      for(const mime of mimes){
        try{blob=await recordVideo(model,mime);type=mime.startsWith('video/mp4')?'mp4':'webm';break;}
        catch(error){if(error.message.startsWith('정확한 동영상'))throw error;}
      }
      if(!blob)throw Error('동영상 인코딩을 지원하지 않아요. JPG 또는 ZIP을 선택해 주세요.');
      if(type==='webm')note='이 브라우저는 MP4 인코딩을 지원하지 않아 WebM으로 저장했어요.';
    }
    return {blob,type,model:format==='jpg'?{...model,frames:[model.frames[0]]}:model,url:url(blob),preview,name:`Converted_${E.base}.${type}`,title:`Converted ${type.toUpperCase()}`,note};
  }
  async function recordVideo(model,mime){
    const c=document.createElement('canvas');c.width=model.w;c.height=model.h;
    const x=c.getContext('2d'),stream=c.captureStream(60),track=stream.getVideoTracks()[0],parts=[];
    let recorder,timer,hidden=document.hidden,recordingError;
    const visibility=()=>{if(document.hidden)hidden=true;};
    document.addEventListener('visibilitychange',visibility);
    try{
      recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:6000000});
      // Resolve on errors too, so an early encoder error cannot become an
      // unhandled rejection while the frame loop is still running.
      const done=new Promise(resolve=>{
        recorder.ondataavailable=e=>{if(e.data.size)parts.push(e.data);};
        recorder.onstop=resolve;
        recorder.onerror=()=>{recordingError=true;resolve();};
        timer=setTimeout(()=>{recordingError=true;resolve();},duration(model)+15000);
      });
      recorder.start();
      for(let i=0;i<model.frames.length;i++){
        if(hidden)throw Error('정확한 동영상 저장을 위해 이 화면을 연 상태로 다시 변환해 주세요.');
        if(recordingError)throw Error('동영상 변환 중 오류가 발생했어요.');
        x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(canvasFrame(model.frames[i]),0,0);
        track.requestFrame?.();
        await new Promise(resolve=>setTimeout(resolve,model.frames[i].delay));
        progress((i+1)/model.frames.length*99);
      }
      if(recorder.state!=='inactive')recorder.stop();
      await done;
      const result=new Blob(parts,{type:mime.split(';')[0]});
      if(recordingError||!result.size)throw Error('동영상 변환 중 오류가 발생했어요.');
      progress(100);return result;
    }finally{
      clearTimeout(timer);
      if(recorder&&recorder.state!=='inactive')recorder.stop();
      stream.getTracks().forEach(t=>t.stop());document.removeEventListener('visibilitychange',visibility);
    }
  }
  async function save(item,name){
    if(E.saving)return;E.saving=true;$('#editorSave').disabled=true;let writer;
    try{
      if(window.showSaveFilePicker){
        const handle=await showSaveFilePicker({id:'gif-studio',suggestedName:name,...(E.handle&&document.body.classList.contains('editing')?{startIn:E.handle}:{}),types:[{description:item.type.toUpperCase(),accept:{[item.blob.type||'application/octet-stream']:[`.${item.type}`]}}]});
        writer=await handle.createWritable();await writer.write(item.blob);await writer.close();writer=null;
        notice('');showSaved(item,handle.name||name);
      }else{
        const a=document.createElement('a');a.href=item.url;a.download=name;document.body.append(a);a.click();a.remove();
        notice('다운로드를 시작했어요. 이 브라우저에서는 완료·취소 여부를 확인할 수 없으니 다운로드 목록을 확인해 주세요.');
      }
    }catch(error){
      if(writer)try{await writer.abort();}catch{}
      notice(error.name==='AbortError'?'저장을 취소했어요.':friendlyError(error,'저장하지 못했어요. 저장할 폴더와 권한을 확인하고 다시 시도해 주세요.'),error.name!=='AbortError');
    }finally{E.saving=false;$('#editorSave').disabled=document.body.classList.contains('editing')?!E.source:!state.gifBlob;}
  }
  $('#editorSave').onclick=()=>{if(!document.body.classList.contains('editing')){if(state.gifBlob)save({blob:state.gifBlob,type:'gif',url:gifPreview.src},state.gifName||'animation.gif');return;}const item=E.result||E.source;if(item)save(item,`${E.base}_ed.${item.type}`);};
})();
