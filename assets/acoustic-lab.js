(()=>{
"use strict";
const zh=document.documentElement.matches(':lang(zh)');
const labels=zh?{
  tx:'发射',rx:'接收',meters:' 米',seconds:' 秒',
  noSound:'声音不可用',audioError:'当前浏览器无法播放声音',
  on:'声音已开',off:'声音已关',enable:'开启合成提示音',disable:'关闭合成提示音',
  imageError:'视频预览加载失败，请刷新页面后重试。',
  phases:[['发出脉冲','回传应答','完成往返'],['发送数据','水中传播','接收数据','译码'],['发送视频','接收数据','恢复画面','播放视频']],
  complete:'演示结束',ready:'准备就绪',paths:n=>n+' 条声线',
  pause:'暂停',replay:'重新播放',resume:'继续播放',play:'播放演示',
  filmHint:'观察接收端如何逐帧恢复视频。',poolHint:'拖动水池可旋转视角。'
}:{
  tx:'TX',rx:'RX',meters:' m',seconds:' s',
  noSound:'No audio',audioError:'Audio unavailable in this browser',
  on:'Sound on',off:'Sound off',enable:'Enable synthetic sound',disable:'Disable synthetic sound',
  imageError:'Preview could not load. Reload the page to try again.',
  phases:[['Outbound pulse','Return pulse','Round trip'],['Send','Propagation','Receive','Decode'],['Sending','Receiving','Recovering','Playback']],
  complete:'Complete',ready:'Ready',paths:n=>n+(n===1?' path':' paths'),
  pause:'Pause',replay:'Replay',resume:'Resume',play:'Play demo',
  filmHint:'Watch the clip reassemble frame by frame.',poolHint:'Drag the pool to rotate the view.'
};
// Public, geometry-only illustration. A common path distance drives all pulses.
const poolIllustration = (() => {
  const R=2.5, H=1.3, tau=2*Math.PI;
  const direct='#54F8E4', bottom='#FFBC63', surface='#56B9FF', wall='#9F99FF', multiple='#4A94CE';
  const plans=new Map(), layouts=new Map(), layers=new WeakMap();
  const limit=(x,a,b)=>Math.max(a,Math.min(b,x));
  const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
  const length=(a,b)=>Math.hypot(...a.map((v,i)=>b[i]-v));

  // In the horizontal plane a circular wall preserves the signed distance
  // from a chord to the centre. Solve for every departure angle whose last
  // chord goes through the opposite transducer.
  function chords(n) {
    if(plans.has(n))return plans.get(n);
    if(!n)return [[]];
    function evaluate(t) {
      const p=-2*Math.sin(t),dp=-2*Math.cos(t);
      const angle=t+n*(Math.PI-2*Math.asin(p/R));
      return [2*Math.sin(angle)-p,2*Math.cos(angle)*(1-2*n*dp/Math.sqrt(R*R-p*p))-dp];
    }
    function bisect(a,b,idx,fa){
      for(let i=0;i<52;i++){
        const x=(a+b)/2;
        if(evaluate(x)[idx]*fa>0)a=x;else b=x;
      }
      return (a+b)/2;
    }
    const roots=[];
    function interval(a,b,fa,fb){
      if(Math.abs(fa)<1e-11)roots.push(a);
      else if(fa*fb<0 && Math.abs(fb)>=1e-11)roots.push(bisect(a,b,0,fa));
    }
    for(let i=1,t=0,prev=evaluate(0);i<=2048;i++){
      const q=i*tau/2048,z=evaluate(q);
      if(prev[1]*z[1]<0) {
        const x=bisect(t,q,1,prev[1]),y=evaluate(x)[0];
        interval(t,x,prev[0],y);
        interval(x,q,y,z[0]);
      } else interval(t,q,prev[0],z[0]);
      prev=z;t=q;
    }
    const lines=roots.filter((t,i)=>!i||t-roots[i-1]>1e-8).map(t=>{
      const a=Math.asin(-2*Math.sin(t)/R);
      return Array.from({length:n},(_,i)=>{
        const u=t-a+i*(Math.PI-2*a);
        return [R*Math.cos(u),R*Math.sin(u)];
      });
    });
    plans.set(n,lines);
    return lines;
  }

  // Mirror the receiver across successive water surfaces and floors, then
  // fold each ray back into the pool. Omit singular hits exactly on the rim.
  function layout(depth,order){
    const key=depth+'-'+order;
    if(layouts.has(key))return layouts.get(key);
    const A=[-2,0,.6], B=[2,0,depth], rays=[];
    function add(walls,layer) {
      const n=walls.length, m=Math.abs(layer), bounces=n+m;
      const xy=[A.slice(0,2),...walls,B.slice(0,2)], steps=[0];
      for(let j=1;j<xy.length;j++)steps.push(steps[j-1]+length(xy[j-1],xy[j]));
      const total=steps[steps.length-1];
      const dz=layer*H+(m%2?H-depth:depth)-A[2];
      const hits=walls.map((p,i)=>{
        const t=steps[i+1]/total, z=Math.abs(A[2]+dz*t)%(2*H);
        return {t,p:[...p,Math.min(z,2*H-z)]};
      });
      for(let j=0;j<m;j++) {
        const edge=layer>0?j+1:-j, t=(edge*H-A[2])/dz;
        if(hits.some(h=>Math.abs(h.t-t)<1e-9))return;
        const d=t*total;
        let k=0;
        while(k<n && d>steps[k+1])k++;
        const p=mix(xy[k],xy[k+1],(d-steps[k])/(steps[k+1]-steps[k]));
        hits.push({t,p:[...p,edge%2?H:0]});
      }
      hits.sort((a,b)=>a.t-b.t);
      const points=[A,...hits.map(h=>h.p),B], dist=[0];
      for(let i=1;i<points.length;i++)dist.push(dist[i-1]+length(points[i-1],points[i]));
      const color=bounces>1?multiple:n?wall:layer>0?bottom:layer<0?surface:direct;
      rays.push({points,bounces,dist,color,total:dist[dist.length-1]});
    }
    for(let n=0;n<=order;n++)for(const walls of chords(n)){
      add(walls,0);
      for(let z=1;z<=order-n;z++){add(walls,z);add(walls,-z);}
    }
    rays.sort((a,b)=>a.total-b.total);
    const result={A,B,rays};
    layouts.set(key,result);
    return result;
  }

  function graphics(g){
    function path(p,c,l=1,alpha=1,dash=[],fill=false){
      g.beginPath();p.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));
      g.globalAlpha=alpha;
      if(fill){g.fillStyle=c;g.fill();}
      else{g.lineWidth=l;g.strokeStyle=c;g.setLineDash(dash);g.stroke();g.setLineDash([]);}
      g.globalAlpha=1;
    }
    function ellipse(x,y,r,v,c,l=1,a=1,from=0,to=tau){
      g.beginPath();g.ellipse(x,y,Math.abs(r),Math.abs(v),0,from,to);g.globalAlpha=a;
      if(l){g.strokeStyle=c;g.lineWidth=l;g.stroke();}
      else{g.fillStyle=c;g.fill();}
      g.globalAlpha=1;
    }
    function fade(x,y,xx,yy,...colors){
      const f=g.createLinearGradient(x,y,xx,yy);
      colors.forEach((c,i)=>f.addColorStop(i/(colors.length-1),c));return f;
    }
    function glow(x,y,r,c,a=1){
      const f=g.createRadialGradient(x,y,0,x,y,r);
      f.addColorStop(0,c);f.addColorStop(.38,c+'66');f.addColorStop(1,c+'00');
      g.fillStyle=f;g.globalAlpha=a;g.fillRect(x-r,y-r,2*r,2*r);g.globalAlpha=1;
    }
    return {path,ellipse,fade,glow};
  }

  function background(g,w,h,model,yaw,tilt,reverse){
    const {path,ellipse,fade,glow}=graphics(g);
    const {rays,A,B}=model, small=w<475, pi=Math.PI;
    const ca=Math.cos(yaw),sa=Math.sin(yaw),ce=Math.cos(tilt),se=Math.sin(tilt);
    const k=Math.min((w-(small?26:44))/(2*R+.08),(h-(small?32:27))/(2*R*se+H*ce+.06));
    const cx=w/2,cy=h/2+(small?5:0),r=R*k,ry=r*se,top=cy-k*.5*H*ce,base=2*cy-top;
    const P=([x,y,d])=>[cx+k*(x*ca+y*sa),cy+k*((x*sa-y*ca)*se+(d-H/2)*ce)];
    const rim=(angle,z)=>[cx+r*Math.cos(angle),z+ry*Math.sin(angle)];
    g.lineJoin='round';g.lineCap='round';

    // Glass drum, a cutaway front wall and a projected grid on the floor.
    const sea='#67C9F4',edge='#7DE9FF';
    function band(y0,y1,side,color,opacity=1){
      const upper=[],lower=[];
      for(let i=0;i<=96;i++){
        upper.push(rim(side*pi*i/96,y0));
        lower.push(rim(side*pi*i/96,y1));
      }
      path(upper.concat(lower.reverse()),color,0,opacity,[],true);
    }
    g.save();g.translate(cx,base+5);g.scale(1,Math.max(.05,se));
    glow(0,0,r*1.24,'#0089DE',.23);
    g.restore();
    band(top,base,-1,fade(0,top-ry,0,base,'#135782','#0A314F','#051C34'),.75);
    for(let i=1;i<5;i++)ellipse(cx,top+(base-top)*i/5,r,ry,sea,.7,.20,pi,tau);
    for(let i=0;i<=32;i++){
      const t=-pi*i/32;
      path([rim(t,top),rim(t,base)],sea,i%4?.55:1,i%4?.12:.3);
    }
    band(base,base+5,1,fade(cx-r,0,cx+r,0,'#387391','#103A56','#1B5274','#123753','#387391'));
    ellipse(cx,base,r,ry,fade(0,base-ry,0,base+ry,'#092944','#073155','#051A2D'),0,.94);
    for(let j=-9;j<10;j++){
      const x=j*.25,z=Math.sqrt(R*R-x*x);
      for(const pair of [[[x,z,H],[x,-z,H]],[[z,x,H],[-z,x,H]]])
        path(pair.map(P),sea,j%2?.55:.8,j%2?.08:.18);
    }
    for(const rad of [.5,1,1.5,2,2.5])
      ellipse(cx,base,k*rad,k*rad*se,sea,.7,rad===2.5?.68:.17);
    ellipse(cx,base+5,r,ry,edge,.8,.45,0,pi);
    band(top,base,1,fade(cx-r,0,cx+r,0,'#38AEF6','#1683BE','#0C5680','#1683BE','#38AEF6'),.10);
    for(const x of [cx-r,cx+r]){
      path([[x,top],[x,base+4]],edge,1.3,.66);
      for(let i=1;i<13;i++){
        const y=top+(base-top)*i/13;
        path([[x,y],[x+Math.sign(cx-x)*(i%5?4:7),y]],edge,.8,i%5?.36:.7);
      }
    }
    ellipse(cx,top,r,ry,fade(cx-r,top-ry,cx+r,top+ry,'#25B2F7','#51DDE9','#2181D8'),0,.13);
    ellipse(cx,top,r,ry,edge,3.6,.12);
    ellipse(cx,top,r,ry,edge,1.1,.82,pi,tau);
    ellipse(cx,top,r,ry,'#75D7FA',.95,.5,0,pi);
    for(let i=0;i<96;i++) {
      const t=tau*i/96;
      const [x,y]=rim(t,top);
      path([[x,y],[x,y-(i%6?2:4)]],edge,.72,i%6?.28:.72);
    }

    const stations=[A,B].map((q,i)=>{
      const [x,y]=P(q),u=P([q[0],q[1],0])[1],tx=!!i===reverse;
      const color=tx?direct:'#8DD6FF';
      const r=limit(.088*k,5,11);
      const reach=P([q[0]+Math.sign(q[0])*.51,q[1],0]);
      path([reach,[x,u]],'#0C263C',5);
      path([reach,[x,u]],'#95C4D6',2.5);
      ellipse(x,u,r*1.35,r*1.35*se,color,1,.45);
      path([[x,u],[x,y]],'#061522',3);
      path([[x,u],[x,y]],'#B9E8F4',1.1,.9);
      ellipse(x,u,r*.55,r*.32,'#143D58',0);
      ellipse(x,u,r*.55,r*.32,'#B7E2F2',1.3);
      return {x,y,u,r,color,tx,q};
    });

    const lines=rays.map(ray=>({...ray,xy:ray.points.map(P)}));
    function drawRay(ray){
      const {xy,color,bounces}=ray;
      if(bounces>1){
        path(xy,color,bounces===2?1.05:.76,Math.min(.5,3.7/Math.sqrt(rays.length))*(2/bounces));
        return;
      }
      const primary=!bounces, lateral=color===wall;
      const thick=primary?small?2.5:3.1:lateral?1.3:small?1.6:2;
      const dash=lateral?[4,4]:[];
      path(xy,'#03111E',thick+2,.68,dash);
      path(xy,color,thick+5,primary?.17:.08,dash);
      path(xy,color,thick,lateral?.83:1,dash);
      if(primary)path(xy,'#EFFFFD',.8,.8);
      for(let i=1;i<xy.length;i++){
        if(lateral || length(xy[i-1],xy[i])<(small?40:60))continue;
        const from=xy[i-1],to=xy[i];
        const [x,y]=mix(from,to,reverse?.42:.58);
        g.save();g.translate(x,y);g.rotate(Math.atan2(to[1]-from[1],to[0]-from[0])+(reverse?pi:0));
        const s=primary?1.25:.94;
        path([[5*s,0],[-4*s,-3.6*s],[-2*s,0],[-4*s,3.6*s]],color,0,1,[],true);
        g.restore();
      }
      if(!primary){
        const [x,y]=xy[1],size=lateral?2.55:3.35;
        glow(x,y,14,color,.43);
        ellipse(x,y,size,size,'#062036',0);
        ellipse(x,y,size,size,color,1.55);
      }
    }
    for(let i=lines.length-1;i>=0;i--)drawRay(lines[i]);

    // Cylindrical transducers with a bright band at the acoustic centre.
    for(const {x,y,r,color} of stations){
      glow(x,y,r*3.5,color,.42);
      const shell=fade(x-r,y,x+r,y,'#33637A','#B7D4E1','#F4FCFF','#739DB3','#23445B');
      const b=Math.max(1,r*se);
      const plate=(z,u,v,c)=>{
        g.fillStyle=c;g.fillRect(x-u,z,u*2,v);ellipse(x,z+v,u,b,c,0);
        ellipse(x,z,u,b,'#C5E4F1',0);ellipse(x,z,u,b,'#436981',.8);
      };
      plate(y-.98*r,r*.42,r*.47,shell);
      plate(y-.59*r,r,r*1.23,shell);
      plate(y-.23*r,r*1.03,r*.53,'#082238');
      ellipse(x,y,r*1.05,b,color,1.8,1,0,pi);
      ellipse(x,y,1.8,1.8,'#E7FFFF',0);
    }

    // Keep both callouts legible when the pair lines up in the camera.
    const bw=zh?(small?92:115):(small?80:103),bh=small?25:30;
    const order=stations[0].x<=stations[1].x?[0,1]:[1,0];
    for(let i=0;i<2;i++){
      const {x,u,color,tx,q}=stations[order[i]], side=i?1:-1;
      const bx=limit(x+side*(small?2:11),i?cx+bw/2+3:bw/2+3,i?w-bw/2-3:cx-bw/2-3);
      const by=limit(Math.min(u-(small?29:37),h*.155),bh/2+5,h*.26);
      path([[x,u-5],[x,by+bh/2+7],[bx,by+bh/2]],color,.95,.72);
      g.beginPath();g.roundRect(bx-bw/2,by-bh/2,bw,bh,6);
      g.fillStyle='#061827F5';g.fill();g.strokeStyle=color+'80';g.lineWidth=1;g.stroke();
      g.textAlign='left';g.textBaseline='middle';
      g.fillStyle=color;g.font='700 '+(small?11:13)+'px "Segoe UI",Arial,sans-serif';
      g.fillText(tx?labels.tx:labels.rx,bx-bw/2+(small?8:11),by+.5);
      g.textAlign='right';g.fillStyle='#F1FBFF';
      g.font='500 '+(small?11:13)+'px "Segoe UI",Arial,sans-serif';
      g.fillText(q[2].toFixed(2)+labels.meters,bx+bw/2-(small?8:11),by+.5);
    }
    return {lines,stations};
  }

  function animate(g,state,phase,reverse){
    const {lines,stations}=state,{glow,ellipse}=graphics(g);
    const distance=phase*lines[lines.length-1].total;
    for(let i=lines.length-1;i>=0;i--){
      const {total,dist,xy,color,bounces}=lines[i];
      if(distance>total)continue;
      const d=reverse?total-distance:distance;
      let j=1;
      while(j<dist.length-1 && d>dist[j])j++;
      const f=(d-dist[j-1])/(dist[j]-dist[j-1]);
      const [x,y]=mix(xy[j-1],xy[j],f);
      if(bounces>1){ellipse(x,y,1.6,1.6,'#79C6FF',0,Math.min(.9,6/Math.sqrt(lines.length)));continue;}
      glow(x,y,bounces?12:18,color,.87);
      ellipse(x,y,bounces?3:4,bounces?3:4,color,0);
      ellipse(x,y,bounces?1.9:2.7,bounces?1.9:2.7,'#FFFFFF',0);
    }
    for(const {x,y,r,tx,color} of stations){
      const t=distance-(tx?0:lines[0].total);
      if(t>=0 && t<1)ellipse(x,y,r+3+22*t,r+3+22*t,color,1.4,.95*(1-t));
    }
  }

  return function(canvas,opts={}){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!(w>0 && h>0))return {count:0};
    const dpr=limit(globalThis.devicePixelRatio||1,1,3);
    const W=Math.round(w*dpr),Y=Math.round(h*dpr);
    if(canvas.width!==W)canvas.width=W;
    if(canvas.height!==Y)canvas.height=Y;
    const depth=opts.depth===.6?.6:1,reverse=opts.direction===-1;
    const yaw=Number.isFinite(opts.yaw)?opts.yaw:-.18;
    const tilt=limit(Number.isFinite(opts.tilt)?opts.tilt:.42,.01,Math.PI/2);
    const order=opts.display==='direct'?0:limit(Math.trunc(opts.reflections)||1,1,5);
    const key=[w,h,dpr,depth,reverse,yaw,tilt,order].join('|');
    let state=layers.get(canvas);
    if(!state || state.key!==key){
      const layer=state?.layer || canvas.ownerDocument.createElement('canvas');
      layer.width=W;layer.height=Y;
      const ctx=layer.getContext('2d');
      ctx.scale(W/w,Y/h);
      state={key,layer,...background(ctx,w,h,layout(depth,order),yaw,tilt,reverse)};
      layers.set(canvas,state);
    }
    const g=canvas.getContext('2d');
    g.save();g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,W,Y);
    g.drawImage(state.layer,0,0);g.scale(W/w,Y/h);
    if(Number.isFinite(opts.phase))animate(g,state,limit(opts.phase,0,1),reverse);
    g.restore();
    return {count:state.lines.length};
  };
})();

function drawPool(canvas,opts={}) {return poolIllustration(canvas,opts);}

const lab=document.getElementById("acoustic-lab");
if(!lab)return;
const el=s=>lab.querySelector(s), list=s=>[...lab.querySelectorAll(s)];
const tabs=list('[role=tab]'), reports=list('[role=tabpanel]');
const play=el('#lab-play'), sound=el('#lab-sound'), bar=el('.lab-seek input');
const pool=el('#lab-pool'), canvas=el('#lab-canvas'), film=el('#lab-film');
const previews=list('#lab-film canvas'), tiles=el('#lab-tiles');
for(let i=0;i<24;i++)tiles.append(document.createElement('i'));
const view={depth:1,yaw:-.18,tilt:.42,reflections:3,display:'all'};
const durations=[7.5,8,9];
let mode=0, time=0, playing=false, last=0, frame=0, audio, audible=false;
let sprite, track=-1, gesture=null, visible=false;
const tones=new Set();
function quiet(){
  for(const n of tones){try{n.stop()}catch{}}
  tones.clear();
}
// Musical cues for the animation. No recording or modem is used.
function chime(k){
  if(!audible||!audio||!playing)return;
  const freq=[[392,523.25,659.25],[330,440,554.37,660],[349,440,523.25,698]][mode][k];
  [1,1.5].forEach((ratio,i)=>{
    const n=audio.createOscillator(), env=audio.createGain(), at=audio.currentTime+.02+i*.1;
    n.type='sine';n.frequency.value=freq*ratio;
    env.gain.setValueAtTime(0,at);
    env.gain.linearRampToValueAtTime(.055,at+.02);
    env.gain.exponentialRampToValueAtTime(.0001,at+.34);
    n.connect(env);env.connect(audio.destination);tones.add(n);
    n.onended=()=>{tones.delete(n);n.disconnect();env.disconnect()};
    n.start(at);n.stop(at+.35);
  });
}
function noAudio(){
  quiet();audible=false;sound.disabled=true;
  sound.setAttribute('aria-pressed','false');
  sound.querySelector('span').textContent=labels.noSound;
  sound.title=labels.audioError;
}
sound.onclick=()=>{
  audible=!audible;
  if(audible){
    try{
      audio ||= new (window.AudioContext||window.webkitAudioContext)();
      audio.resume().catch(noAudio);
      if(playing)chime(Math.max(0,track));
    }catch{noAudio();return}
  }else quiet();
  sound.setAttribute('aria-pressed',String(audible));
  sound.querySelector('span').textContent=audible?labels.on:labels.off;
  sound.title=audible?labels.disable:labels.enable;
};
function resetView(){view.yaw=-.18;view.tilt=.42;paint()}
function spin(x,y){
  view.yaw+=x;view.tilt=Math.max(.035,Math.min(1.56,view.tilt+y));paint();
}
canvas.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0)return;
  gesture=[e.pointerId,e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId);
};
canvas.onpointermove=e=>{
  if(gesture?.[0]!==e.pointerId)return;
  spin((e.clientX-gesture[1])*.008,(gesture[2]-e.clientY)*.006);
  gesture=[e.pointerId,e.clientX,e.clientY];
};
canvas.onlostpointercapture=()=>gesture=null;
canvas.ondblclick=el('#lab-home').onclick=resetView;
canvas.onkeydown=e=>{
  const delta={ArrowLeft:[-.12,0],ArrowRight:[.12,0],ArrowUp:[0,.09],ArrowDown:[0,-.09]}[e.key];
  if(e.key==='Home')resetView();else if(delta)spin(...delta);else return;
  e.preventDefault();
};
function setDepth(d){
  view.depth=d;
  list('[data-depth]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.depth===d)));
  list('[data-match]').forEach(b=>b.classList.toggle('lab-active',+b.dataset.match===d));
  paint();
}
list('[data-depth]').forEach(b=>b.onclick=()=>setDepth(+b.dataset.depth));
el('.lab-order select').onchange=e=>{
  view.reflections=+e.target.value;
  view.display=view.reflections?'all':'direct';
  list('.lab-key span').forEach((s,i)=>s.hidden=i>0&&(!view.reflections||(i===4&&view.reflections===1)));
  paint();
};
function filmReady(){
  if(sprite)return;
  sprite=new Image();
  sprite.onload=()=>{if(mode===2)paint()};
  sprite.onerror=()=>{el('#lab-hint').textContent=labels.imageError;pause()};
  sprite.src='assets/acoustic-preview.webp';
}
function still(c,i,cut){
  const g=c.getContext('2d');
  g.clearRect(0,0,144,254);
  if(!sprite?.naturalWidth)return;
  g.drawImage(sprite,(i%6)*144,Math.floor(i/6)*254,144,254,0,0,144,254);
  if(cut){
    g.fillStyle='#041421d6';
    for(let j=0;j<24;j++){
      if((j*7)%24>=24-cut)g.fillRect(j%4*36,Math.floor(j/4)*43,36,43);
    }
  }
}
function paintFilm(){
  const n=Math.min(24,Math.floor(24*time/6.9));
  const index=Math.min(23,Math.floor((time%2.1)/2.1*24));
  const rx=time>=6.9?Math.min(23,Math.floor((time-6.9)/2.1*24)):Math.max(0,n-1);
  still(previews[0],time>=6.9?rx:index,0);
  still(previews[1],rx,24-n);
  [...tiles.children].forEach((a,i)=>a.classList.toggle('lit',i<n));
  el('#lab-fcount').textContent=n+' / 24';
}
function paint(){
  const t=time/durations[mode],done=t>=1;
  const names=labels.phases[mode];
  const k=mode===2?(time>=6.9?3:Math.floor(time/2.3)):Math.min(names.length-1,Math.floor(t*names.length));
  if(k!==track){track=k;chime(k)}
  el('#lab-step').textContent=done?labels.complete:!playing&&!time?labels.ready:names[k];
  el('#lab-clock').textContent=time.toFixed(1)+' / '+durations[mode].toFixed(1)+labels.seconds;
  bar.value=String(Math.round(t*1000));
  bar.style.setProperty('--complete',100*t+'%');
  bar.setAttribute('aria-valuetext',el('#lab-step').textContent+' · '+el('#lab-clock').textContent);
  if(mode===2){paintFilm();return}
  if(!visible)return;
  const reverse=mode===0&&k===1;
  const phase=!time||done||k===names.length-1?null:(t*names.length)%1;
  const count=drawPool(canvas,{...view,phase,direction:reverse?-1:1}).count;
  el('#lab-count').textContent=labels.paths(count);
}
function buttons(){
  const done=time>=durations[mode];
  play.querySelector('span').textContent=playing?labels.pause:done?labels.replay:time?labels.resume:labels.play;
  play.querySelector('path').setAttribute('d',playing?'M5 4h5v16H5zM14 4h5v16h-5z':'M6 4v16l13-8Z');
}
function pause(){
  cancelAnimationFrame(frame);playing=false;quiet();buttons();
}
function tick(now){
  if(!playing)return;
  time=Math.min(durations[mode],time+Math.max(0,now-last)/1000);last=now;
  paint();
  if(time>=durations[mode])pause();else frame=requestAnimationFrame(tick);
}
play.onclick=()=>{
  if(playing){pause();return}
  if(time>=durations[mode])time=0;
  if(audible)audio?.resume().catch(noAudio);
  playing=true;track=-1;last=performance.now();paint();buttons();frame=requestAnimationFrame(tick);
};
bar.oninput=()=>{
  quiet();time=durations[mode]*(+bar.value/1000);last=performance.now();
  if(time===durations[mode])pause();
  paint();buttons();
};
function choose(n){
  pause();mode=n;time=0;track=-1;buttons();
  tabs.forEach((b,i)=>{
    b.setAttribute('aria-selected',String(i===n));b.tabIndex=i===n?0:-1;reports[i].hidden=i!==n;
  });
  pool.hidden=n===2;film.hidden=n!==2;
  el('#lab-hint').textContent=n===2?labels.filmHint:labels.poolHint;
  if(n===2)filmReady();
  paint();
}
tabs.forEach((b,i)=>{
  b.onclick=()=>{if(mode!==i)choose(i)};
  b.onkeydown=e=>{
    const k={ArrowLeft:(i+2)%3,ArrowRight:(i+1)%3,Home:0,End:2}[e.key];
    if(k===undefined)return;
    e.preventDefault();choose(k);tabs[k].focus();
  };
});
new ResizeObserver(()=>{if(mode!==2&&visible)paint()}).observe(canvas);
new IntersectionObserver(([e])=>{
  visible=e.isIntersecting;
  if(!visible)pause();else paint();
}).observe(el('.lab-stage'));
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
window.addEventListener('pagehide',pause);
setDepth(1);choose(0);

})();
