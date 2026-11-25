/* Live playback and pointer-based cropping. No encoding or network requests. */
(() => {
  const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
  class GifEditorPreview {
    constructor(stage,model,tool,options,{onCrop,onInfo,onError,cropEditing=false}={}) {
      this.stage=stage;this.model=model;this.tool=tool;this.onCrop=onCrop;this.onInfo=onInfo;this.onError=onError;
      this.source=document.createElement('canvas');this.source.width=model.w;this.source.height=model.h;
      this.sourceContext=this.source.getContext('2d');
      this.canvas=document.createElement('canvas');this.canvas.className='ed-live-canvas';this.canvas.setAttribute('aria-label','적용 전 실시간 미리보기');
      this.context=this.canvas.getContext('2d',{willReadFrequently:true});
      this.surface=document.createElement('div');this.surface.className='ed-live-surface';this.surface.append(this.canvas);
      this.badge=document.createElement('span');this.badge.className='ed-live-label';this.badge.textContent='미리보기 · 아직 저장되지 않았어요';
      stage.replaceChildren(this.surface,this.badge);stage.classList.add('ed-live');
      this.resizeObserver=new ResizeObserver(()=>this.layout());this.resizeObserver.observe(stage);
      this.started=performance.now();this.update(options,cropEditing);
      const tick=now=>{if(this.stopped)return;this.paint(now);this.raf=requestAnimationFrame(tick);};
      this.raf=requestAnimationFrame(tick);
    }
    update(options,cropEditing=this.cropEditing) {
      try {
        const {firstModel,secondModel,...values}=options;
        this.options={...structuredClone(values),firstModel,secondModel};this.plan=GifEditorProcessor.plan(this.model,this.tool,this.options);this.combineScratch=[];
        if(this.tool==='Format Convert'&&options.format==='jpg')this.plan.frames=this.plan.frames.slice(0,1);
        this.total=this.plan.frames.reduce((sum,f)=>sum+f.delay,0);this.lastFrame=-1;
        this.cropEditing=this.tool==='Crop'&&cropEditing;
        this.canvas.width=this.cropEditing?this.model.w:this.plan.w;
        this.canvas.height=this.cropEditing?this.model.h:this.plan.h;
        if(this.cropEditing&&!this.box)this.createCrop();
        if(!this.cropEditing&&this.box){this.box.remove();this.box=null;this.mini.remove();this.mini=null;this.surface.onpointerdown=null;}
        this.layout();this.paint(performance.now());
        this.onInfo?.({w:this.plan.w,h:this.plan.h,frames:this.plan.frames.length,duration:this.total});
      }catch(error){this.onError?.(error);}
    }
    layout() {
      if(!this.plan)return;
      const roomW=Math.max(1,this.stage.clientWidth-20),roomH=Math.max(1,this.stage.clientHeight-24);
      // A constant reference scale makes Resize visibly grow/shrink as dragged.
      const reference=this.tool==='Resize'?3:1;
      this.scale=Math.min(roomW/(this.model.w*reference),roomH/(this.model.h*reference));
      if(this.tool!=='Resize')this.scale=Math.min(roomW/this.canvas.width,roomH/this.canvas.height);
      this.surface.style.width=`${this.canvas.width*this.scale}px`;
      this.surface.style.height=`${this.canvas.height*this.scale}px`;
      this.positionCrop();
    }
    paint(now) {
      if(!this.plan?.frames.length||this.stopped)return;
      let time=(now-this.started)%this.total,index=0;
      while(index<this.plan.frames.length-1&&time>=this.plan.frames[index].delay){time-=this.plan.frames[index].delay;index++;}
      if(index===this.lastFrame)return;this.lastFrame=index;
      const frame=this.plan.frames[index],m=this.model;
      if(this.tool==='Combine'){
        GifEditorProcessor.drawCombined(this.context,this.plan,index,this.options,this.combineScratch);
        this.canvas.dataset.frame=String(index);this.canvas.dataset.delay=String(frame.delay);return;
      }
      this.sourceContext.putImageData(new ImageData(frame.data,m.w,m.h),0,0);
      const x=this.context;
      if(this.cropEditing){x.clearRect(0,0,m.w,m.h);x.drawImage(this.source,0,0);}
      else GifEditorProcessor.drawFrame(x,this.source,m,this.plan,this.tool,this.options);
      if(this.tool==='Downsizing'&&this.options.colors){
        const data=x.getImageData(0,0,this.canvas.width,this.canvas.height);
        x.putImageData(new ImageData(GifEditorProcessor.reduceColors(data.data,64),data.width,data.height),0,0);
      }
      if(this.tool==='Format Convert'){
        x.save();x.globalCompositeOperation='destination-over';x.fillStyle='#fff';x.fillRect(0,0,this.canvas.width,this.canvas.height);x.restore();
      }
      if(this.cropEditing&&this.mini){
        const mini=this.mini,ctx=mini.getContext('2d');
        // The same crop mapping is shown in the small output preview.
        ctx.clearRect(0,0,mini.width,mini.height);ctx.save();ctx.scale(mini.width/this.plan.w,mini.height/this.plan.h);
        GifEditorProcessor.drawFrame(ctx,this.source,m,this.plan,this.tool,this.options);ctx.restore();
      }
      this.canvas.dataset.frame=String(m.frames.findIndex(f=>f.data===frame.data));
      this.canvas.dataset.delay=String(frame.delay);
    }
    createCrop() {
      this.box=document.createElement('div');this.box.className='ed-crop-box';this.box.tabIndex=0;
      this.box.setAttribute('aria-label','자르기 영역. 방향키로 이동, Shift와 방향키로 크기 조절');
      for(const dir of ['nw','n','ne','e','se','s','sw','w']){
        const handle=document.createElement('span');handle.className=`ed-crop-handle handle-${dir}`;handle.dataset.handle=dir;this.box.append(handle);
      }
      this.surface.append(this.box);
      this.mini=document.createElement('canvas');this.mini.className='ed-crop-output';this.mini.setAttribute('aria-label','자르기 결과 미리보기');this.stage.append(this.mini);
      this.surface.onpointerdown=event=>{
        if(event.button!==0)return;event.preventDefault();
        const bounds=this.surface.getBoundingClientRect();
        const point={x:clamp((event.clientX-bounds.left)/this.scale,0,this.model.w),y:clamp((event.clientY-bounds.top)/this.scale,0,this.model.h)};
        const dir=event.target.dataset.handle||(this.box.contains(event.target)?'move':'new');
        this.drag={point,rect:{...this.options.crop},dir,id:event.pointerId};
        this.surface.setPointerCapture(event.pointerId);
      };
      this.surface.onpointermove=event=>{
        if(!this.drag||event.pointerId!==this.drag.id)return;
        const bounds=this.surface.getBoundingClientRect();
        const p={x:(event.clientX-bounds.left)/this.scale,y:(event.clientY-bounds.top)/this.scale};
        const rect=this.dragRect(p);this.onCrop?.(rect);
      };
      const end=()=>{this.drag=null;};this.surface.onpointerup=end;this.surface.onpointercancel=end;this.surface.onlostpointercapture=end;
      this.box.onkeydown=event=>{
        if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key))return;event.preventDefault();
        const dx=event.key==='ArrowLeft'?-1:event.key==='ArrowRight'?1:0,dy=event.key==='ArrowUp'?-1:event.key==='ArrowDown'?1:0;
        const r=this.options.crop;
        this.drag={point:{x:0,y:0},rect:{...r},dir:event.shiftKey?'se':'move'};
        this.onCrop?.(this.dragRect({x:dx,y:dy}));this.drag=null;
      };
    }
    dragRect(p) {
      const {point,rect:r,dir}=this.drag,m=this.model,ratio=this.options.ratio||0;
      let dx=p.x-point.x,dy=p.y-point.y;
      if(dir==='move')return {...r,x:clamp(r.x+dx,0,m.w-r.w),y:clamp(r.y+dy,0,m.h-r.h)};
      if(dir==='new') {
        let w=Math.max(1,Math.abs(dx)),h=Math.max(1,Math.abs(dy));
        if(ratio){if(w/h>ratio)h=w/ratio;else w=h*ratio;}
        const maxW=dx<0?point.x:m.w-point.x,maxH=dy<0?point.y:m.h-point.y;
        const scale=Math.min(1,maxW/w,maxH/h);w*=scale;h*=scale;
        return {x:dx<0?point.x-w:point.x,y:dy<0?point.y-h:point.y,w:Math.max(1,w),h:Math.max(1,h)};
      }
      const sx=dir.includes('w')?-1:dir.includes('e')?1:0,sy=dir.includes('n')?-1:dir.includes('s')?1:0;
      const ax=sx<0?r.x+r.w:sx>0?r.x:r.x+r.w/2,ay=sy<0?r.y+r.h:sy>0?r.y:r.y+r.h/2;
      let w=Math.max(1,r.w+sx*dx),h=Math.max(1,r.h+sy*dy);
      if(ratio){if(!sx)w=h*ratio;else if(!sy)h=w/ratio;else if(Math.abs(dx/r.w)>Math.abs(dy/r.h))h=w/ratio;else w=h*ratio;}
      const maxW=sx<0?ax:sx>0?m.w-ax:2*Math.min(ax,m.w-ax),maxH=sy<0?ay:sy>0?m.h-ay:2*Math.min(ay,m.h-ay);
      if(ratio){const scale=Math.min(1,maxW/w,maxH/h);w*=scale;h*=scale;}else {w=Math.min(w,maxW);h=Math.min(h,maxH);}
      return {x:sx<0?ax-w:sx>0?ax:ax-w/2,y:sy<0?ay-h:sy>0?ay:ay-h/2,w,h};
    }
    positionCrop() {
      if(!this.box||!this.options.crop)return;
      const c=this.options.crop,s=this.scale;
      Object.assign(this.box.style,{left:`${c.x*s}px`,top:`${c.y*s}px`,width:`${c.w*s}px`,height:`${c.h*s}px`});
      this.box.dataset.rect=JSON.stringify(c);
      const miniScale=Math.min(110/this.plan.w,74/this.plan.h);
      this.mini.width=Math.max(1,Math.round(this.plan.w*miniScale));this.mini.height=Math.max(1,Math.round(this.plan.h*miniScale));
    }
    destroy(){this.stopped=true;cancelAnimationFrame(this.raf);this.resizeObserver.disconnect();this.stage.classList.remove('ed-live');}
  }
  window.GifEditorPreview=GifEditorPreview;
})();
