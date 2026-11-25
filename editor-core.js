/* GIF processing stays on this device. See vendor/omggif.js for its MIT license. */
(function (global) {
'use strict';
const pause = () => typeof document === 'undefined' ? Promise.resolve() : new Promise(resolve => setTimeout(resolve, 0));
function makeCanvas(w,h) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w,h);
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;return canvas;
}
function guard(w,h,n) {
  if (!w || !h || w > 8192 || h > 8192 || w*h*n*4 > 256*1024*1024)
    throw Error('메모리 한도를 넘어요. 크기나 장면 수가 더 작은 GIF를 사용해 주세요.');
}
async function decode(bytes, report) {
  const r=new GifReader(new Uint8Array(bytes)),w=r.width,h=r.height;
  guard(w,h,r.numFrames());
  let pixels=new Uint8ClampedArray(w*h*4),frames=[];
  for(let i=0;i<r.numFrames();i++) {
    const f=r.frameInfo(i),before=f.disposal===3?pixels.slice():null;
    r.decodeAndBlitFrameRGBA(i,pixels);
    frames.push({data:pixels.slice(),delay:f.delay<2?100:f.delay*10});
    if(f.disposal===2) for(let y=f.y;y<f.y+f.height;y++) pixels.fill(0,(y*w+f.x)*4,(y*w+f.x+f.width)*4);
    if(before) pixels=before;
    report(Math.round((i+1)/r.numFrames()*25)); await pause();
  }
  if(!frames.length) throw Error('읽을 수 있는 장면이 없어요.');
  return {w,h,frames,repeat:r.loopCount()===null?-1:r.loopCount()};
}
function paletteFor(data,colors,exactOnly=false) {
  const map=new Map(),palette=[],index=new Uint8Array(data.length/4);
  let transparentIndex=-1;
  for(let p=0;p<index.length;p++) {
    const k=p*4,alpha=data[k+3]<128,key=alpha?-1:(data[k]<<16)|(data[k+1]<<8)|data[k+2];
    if(!map.has(key)) {
      if(palette.length===colors) break;
      map.set(key,palette.length);if(alpha) transparentIndex=palette.length;
      palette.push(alpha?[0,0,0]:[data[k],data[k+1],data[k+2]]);
    }
    index[p]=map.get(key);
    if(p===index.length-1) return {palette,index,transparentIndex};
  }
  if(exactOnly) throw Error('KEEP_ORIGINAL');
  let alpha=false;for(let p=3;p<data.length;p+=4) if(data[p]<128){alpha=true;break;}
  const pal=quantize(data,colors-(alpha?1:0)),idx=applyPalette(data,pal);
  transparentIndex=-1;
  if(alpha){transparentIndex=pal.length;pal.push([0,0,0]);for(let p=0;p<idx.length;p++) if(data[p*4+3]<128) idx[p]=transparentIndex;}
  return {palette:pal,index:idx,transparentIndex};
}
async function encode(m,colors=256,exactOnly=false,report=()=>{}) {
  const gif=GIFEncoder();
  for (const [i,f] of m.frames.entries()) {
    const {palette,index,transparentIndex}=paletteFor(f.data,colors,exactOnly);
    gif.writeFrame(index,m.w,m.h,{palette,colorDepth:Math.max(2,Math.ceil(Math.log2(palette.length))),delay:f.delay,repeat:m.repeat,transparent:transparentIndex>=0,transparentIndex:Math.max(0,transparentIndex),dispose:2});
    report(25+Math.round((i+1)/m.frames.length*74)); await pause();
  }
  gif.finish();return new Blob([gif.bytes()],{type:'image/gif'});
}
function plan(m,tool,o) {
  if(tool==='Combine')return combinePlan(o.firstModel||m,o.secondModel,o);
  let {w,h}=m,frames=m.frames,colors=256;
  if(tool==='Reverse') frames=[...frames].reverse();
  if(tool==='Cut') frames=frames.slice(o.start-1,o.end);
  if(tool==='Speed') frames=frames.map(f=>({...f,delay:Math.max(20,Math.round(f.delay/o.speed/10)*10)}));
  if(tool==='Downsizing') {
    if(o.shrink){w=Math.max(1,Math.round(w*.7));h=Math.max(1,Math.round(h*.7));}
    if(o.skip) frames=frames.filter((_,i)=>i%2===0).map((f,i)=>({...f,delay:f.delay+(m.frames[i*2+1]?.delay||0)}));
    if(o.colors) colors=64;
  }
  if(tool==='Resize'){w=o.w;h=o.h;}
  let crop=null;
  if(tool==='Crop'){
    if(o.crop){
      const x=Math.max(0,Math.min(m.w-1,Math.round(o.crop.x))),y=Math.max(0,Math.min(m.h-1,Math.round(o.crop.y)));
      crop={x,y,w:Math.max(1,Math.min(m.w-x,Math.round(o.crop.w))),h:Math.max(1,Math.min(m.h-y,Math.round(o.crop.h)))};
      w=crop.w;h=crop.h;
    }else if(o.ratio>0){if(w/h>o.ratio)h=Math.round(w/o.ratio);else w=Math.round(h*o.ratio);}
  }
  if(tool==='Rotate'&&['90','270'].includes(o.rotation)) [w,h]=[h,w];
  guard(w,h,frames.length);
  return {w,h,frames,repeat:m.repeat,colors,crop};
}
function combinePlan(first,second,o){
  if(!second?.frames?.length)throw Error('두 번째 GIF를 먼저 골라 주세요.');
  const duration=m=>m.frames.reduce((sum,f)=>sum+f.delay,0);
  const da=duration(first),db=duration(second),side=o.combineMode==='side';
  const w=first.w*(side&&o.direction!=='vertical'?2:1),h=first.h*(side&&o.direction==='vertical'?2:1),frames=[];
  if(!side){
    first.frames.forEach((f,i)=>frames.push({a:i,b:-1,delay:f.delay}));
    second.frames.forEach((f,i)=>frames.push({a:-1,b:i,delay:f.delay}));
  }else{
    const end=Math.max(da,db),events=new Set([0,end]);
    for(const m of [first,second]){let t=0,i=0;while(t<end){t+=m.frames[i].delay;if(t<end)events.add(t);i=(i+1)%m.frames.length;}}
    // Avoid delays under 20ms, which GIF viewers would stretch; keep total time.
    const times=[0];for(const t of [...events].sort((a,b)=>a-b)){if(t>0&&t<end&&t-times.at(-1)>=20&&end-t>=20)times.push(t);}times.push(end);
    const frameAt=(m,t,d)=>{t%=d;let i=0;while(i<m.frames.length-1&&t>=m.frames[i].delay)t-=m.frames[i++].delay;return i;};
    for(let i=0;i<times.length-1;i++)frames.push({a:frameAt(first,times[i],da),b:frameAt(second,times[i],db),delay:times[i+1]-times[i]});
  }
  guard(w,h,frames.length);
  return {w,h,frames,repeat:first.repeat,colors:256,inputs:[first,second],side};
}
function drawCombined(dx,p,index,o,scratch=[]){
  dx.clearRect(0,0,p.w,p.h);dx.fillStyle=o.combineColor||'#ffffff';dx.fillRect(0,0,p.w,p.h);
  const frame=p.frames[index],cell=p.inputs[0];
  for(let i=0;i<2;i++){
    const fi=i?frame.b:frame.a;if(fi<0)continue;const m=p.inputs[i];
    if(!scratch[i])scratch[i]=makeCanvas(m.w,m.h);
    scratch[i].getContext('2d').putImageData(new ImageData(m.frames[fi].data,m.w,m.h),0,0);
    const s=Math.min(cell.w/m.w,cell.h/m.h),ox=p.side&&i&&o.direction!=='vertical'?cell.w:0,oy=p.side&&i&&o.direction==='vertical'?cell.h:0;
    const dw=Math.max(1,Math.round(m.w*s)),dh=Math.max(1,Math.round(m.h*s));
    dx.drawImage(scratch[i],ox+Math.floor((cell.w-dw)/2),oy+Math.floor((cell.h-dh)/2),dw,dh);
  }
}
// Both the live canvas and exported GIF use this drawing operation.
function drawFrame(dx,src,m,p,tool,o) {
  const {w,h}=p;
  dx.clearRect(0,0,w,h);dx.save();
  if(tool==='Rotate') {
    dx.translate(w/2,h/2);
    if(o.rotation==='horizontal')dx.scale(-1,1);else if(o.rotation==='vertical')dx.scale(1,-1);else dx.rotate(Number(o.rotation)*Math.PI/180);
    dx.drawImage(src,-m.w/2,-m.h/2);
  }else if(tool==='Crop') {
    if(o.fill==='color'){dx.fillStyle=o.color;dx.fillRect(0,0,w,h);}
    const c=p.crop||{x:0,y:0,w:m.w,h:m.h};
    const s=(o.fill==='cover'?Math.max:Math.min)(w/c.w,h/c.h);
    dx.drawImage(src,c.x,c.y,c.w,c.h,(w-c.w*s)/2,(h-c.h*s)/2,c.w*s,c.h*s);
  }else dx.drawImage(src,0,0,w,h);
  dx.restore();
}
function reduceColors(data,colors) {
  const {palette,index,transparentIndex}=paletteFor(data,colors);
  const rgba=new Uint8ClampedArray(data.length);
  for(let i=0;i<index.length;i++){
    const p=index[i],c=palette[p],k=i*4;
    rgba[k]=c[0];rgba[k+1]=c[1];rgba[k+2]=c[2];rgba[k+3]=p===transparentIndex?0:255;
  }
  return rgba;
}
async function transform(m,tool,o) {
  const p=plan(m,tool,o),{w,h,colors}=p;
  let frames=p.frames;
  if(tool==='Combine'){
    const dst=makeCanvas(w,h),dx=dst.getContext('2d',{willReadFrequently:true}),scratch=[],rendered=[];
    for(let i=0;i<frames.length;i++){drawCombined(dx,p,i,o,scratch);rendered.push({data:dx.getImageData(0,0,w,h).data,delay:frames[i].delay});await pause();}
    frames=rendered;
  }else if(['Resize','Crop','Rotate'].includes(tool)||(tool==='Downsizing'&&o.shrink)) {
    const src=makeCanvas(m.w,m.h),sx=src.getContext('2d');
    const dst=makeCanvas(w,h),dx=dst.getContext('2d',{willReadFrequently:true});
    const transformed=[];
    for(const f of frames) {
      sx.putImageData(new ImageData(f.data,m.w,m.h),0,0);
      drawFrame(dx,src,m,p,tool,o);
      transformed.push({data:dx.getImageData(0,0,w,h).data,delay:f.delay}); await pause();
    }
    frames=transformed;
  }
  return {model:{w,h,frames,repeat:m.repeat},colors};
}
async function run(q, report=()=>{}) {
    if(q.action==='sample') {
      const w=240,h=160,frames=[],c=makeCanvas(w,h),x=c.getContext('2d');
      for(let i=0;i<24;i++){x.fillStyle='#e9f5ff';x.fillRect(0,0,w,h);x.fillStyle='#177ce5';x.beginPath();x.arc(35+i*7,80+25*Math.sin(i*Math.PI/12),22,0,Math.PI*2);x.fill();x.fillStyle='#17324d';x.font='bold 18px sans-serif';x.fillText('GIF STUDIO',60,140);frames.push({data:x.getImageData(0,0,w,h).data,delay:70});}
      return {done:true,blob:await encode({w,h,frames,repeat:0},256,false,report)};
    }
    const input=q.tool==='Combine'?(q.options.firstBlob||q.blob):q.blob;
    const model=await decode(await input.arrayBuffer(),report);
    if(q.action==='decode')return {done:true,model};
    let options=q.options;
    if(q.tool==='Combine'){
      if(!options.secondBlob)throw Error('두 번째 GIF를 먼저 골라 주세요.');
      options={...options,firstModel:model,secondModel:await decode(await options.secondBlob.arrayBuffer(),report)};
    }
    const out=await transform(model,q.tool,options);let blob;
    try{blob=await encode(out.model,out.colors,q.tool==='Optimize',report);}catch(e){if(e.message==='KEEP_ORIGINAL'&&q.tool==='Optimize')blob=q.blob;else throw e;}
    return {done:true,blob:q.tool==='Optimize'&&blob.size>=q.blob.size?q.blob:blob};
}
global.GifEditorProcessor={run,plan,drawFrame,drawCombined,reduceColors};
})(globalThis);
