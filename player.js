'use strict';
const $=id=>document.getElementById(id), video=$('movie'), canvas=$('sphere'),key=new URLSearchParams(location.search),pi=Math.PI;
let zh=key.get('lang')!='en',pick=(a,b)=>zh?a:b,scene,log,off=0,tilt=-.17,zoom=1,rate=1,back=false,quality='4k',study=false,silent=true;
let preview=key.has('preview'),stamp=0,frame=-1,data=null,paths=[],stillTimer,timer,sticky=false,lastYaw=0,targetSeek=0,was=true,visible=true,lastVideoFrame=-1;
const map=$('map'),mc=map.getContext('2d'),pc=$('prediction').getContext('2d'),city=new Image(),time=x=>String(Math.floor(x/60)).padStart(2,'0')+':'+String(Math.floor(x%60)).padStart(2,'0');
city.src='media/streets.png';
const inks={DWA:'#69ddff',TEB:'#ffad62',MPPI:'#f4ec8b',CSM:'#eb8cce',TLP:'#52e8bc',RRM:'#b6a3ff',DDP:'#f98476'};
const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,preserveDrawingBuffer:true});
function toast(msg,duration=2800){clearTimeout(timer);$('notice').textContent=msg;$('notice').hidden=false;timer=setTimeout(()=>$('notice').hidden=true,duration)}
function shader(type,src){
 const sh=gl.createShader(type);gl.shaderSource(sh,src);gl.compileShader(sh);
 if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));return sh;
}
function startGL(){
 if(!gl){video.controls=true;video.style.cssText='position:absolute;width:100%;height:100%;opacity:1;pointer-events:auto;z-index:1';toast('WebGL 2 unavailable');return;}
 const p=gl.createProgram();
 gl.attachShader(p,shader(gl.VERTEX_SHADER,`#version 300 es
 out vec2 uv;
 void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=p*2.-1.;gl_Position=vec4(uv,0.,1.);}`))
 gl.attachShader(p,shader(gl.FRAGMENT_SHADER,`#version 300 es
 precision highp float;in vec2 uv;out vec4 col;uniform vec4 eye;uniform sampler2D film;
 void main(){
  float a=eye.x,b=eye.y;
  vec3 f=vec3(cos(a)*cos(b),sin(a)*cos(b),sin(b));vec3 r=vec3(sin(a),-cos(a),0.);vec3 u=cross(r,f);
  vec3 v=normalize(f+eye.z*(uv.x*eye.w*r+uv.y*u));
  vec2 st=vec2(.5-atan(v.y,v.x)/6.2831853,.5-asin(clamp(v.z,-1.,1.))/3.14159265);
  col=texture(film,st);
 }`))
 gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));gl.useProgram(p)
 const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);
 for(let [k,v] of [[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.REPEAT],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v)
 const eye=gl.getUniformLocation(p,'eye');
 function render(){
  if(visible&&log&&video.readyState>=2){
   const t=video.currentTime,idx=Math.min(log.samples.length-1,Math.max(0,Math.floor(t*30+.001))),j=log.samples[idx];
   const tracked=log.viewTrack?.[idx]
   const chaseAlt=back&&scene.id=='cross',roofAlt=!back&&scene.id=='field'
   const bearing=chaseAlt?j[6]-Math.atan2(.64,1.70):roofAlt?j[6]:(tracked?.[0]??j[6])
   const basePitch=chaseAlt?-.353:roofAlt?-.175:(tracked?.[1]??-.38)
   const yaw=fixedYaw??(bearing+off)
   if(fixedYaw===null)tilt=basePitch-(innerHeight<550?.064:0)
   if(idx!==lastVideoFrame){gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,video);lastVideoFrame=idx}
   gl.uniform4f(eye,yaw,tilt,Math.tan(.575/zoom),canvas.width/canvas.height);gl.drawArrays(gl.TRIANGLES,0,3)
   if(frame!=idx||Math.abs(yaw-lastYaw)>.002){hud(t,j,yaw);frame=idx;lastYaw=yaw}
  }
  requestAnimationFrame(render)
 }
 function fit(){const d=Math.min(devicePixelRatio,1.7,2600/innerWidth);canvas.width=Math.round(innerWidth*d);canvas.height=Math.round(innerHeight*d);gl.viewport(0,0,canvas.width,canvas.height);frame=-1}
 onresize=fit;fit();render()
}
document.addEventListener('visibilitychange',()=>{visible=!document.hidden;frame=lastVideoFrame=-1})
function icon(n){
 const shapes={
 play:'M6 3l15 9L6 21z',pause:'M5 4h5v16H5zM14 4h5v16h-5z',
 mute:'M3 9h4l5-4v14l-5-4H3zM16 9l6 6m0-6-6 6',
 vol:'M3 9h4l5-4v14l-5-4H3zM16 9q3 3 0 6M19 6q6 6 0 12',
 home:'M12 2v4m0 12v4M2 12h4m12 0h4M12 4a8 8 0 1 1-0.01 0M12 10a2 2 0 1 1-.01 0',
 cam:'M3 6h12v12H3zM15 10l6-3v10l-6-3z',
 fs:'M3 9V4h5m8 0h5v5M3 15v5h5m8 0h5v-5'
 };return '<svg viewBox="0 0 24 24"><path d="'+shapes[n]+'"/></svg>'
}
function lang(){
 document.documentElement.lang=zh?'zh-CN':'en';
 for(const a of document.querySelectorAll('[data-en]'))a.textContent=zh?a.dataset.zh:a.dataset.en
 $('lang').textContent=zh?'EN':'中文'
 $('home').innerHTML=icon('home');$('fs').innerHTML=icon('fs')
 for(const [id,x,y] of [['play','播放 / 暂停','Play / pause'],['home','回正视线 R','Recenter R'],['fs','全屏 F','Fullscreen F'],['science','科研层 M','Telemetry M'],['sound','空间声音','Spatial sound'],['cam','切换机位','Change camera'],['speed','倍速','Speed']])$(id).title=pick(x,y)
 $('keys').innerHTML=Object.keys(inks).map(k=>'<span style="color:'+inks[k]+'">● '+k+'</span>').join('')
 titles();frame=-1
}
function titles(){
 if(!scene)return
 const i=catalog.indexOf(scene);$('overline').textContent=scene.series;$('title').querySelector('h1').textContent=scene.jp
 $('routeName').textContent='0'+(i+1)+'    '+(zh?scene.cn:scene.en)
 document.querySelector('#library small').textContent=String(catalog.length).padStart(2,'0');$('shot').textContent=log?.preview?pick('实跑片段','Drive preview'):preview?pick('12 秒样片','12s preview'):pick('闭环仿真','Closed-loop simulation')
 $('where').textContent=scene.id!='field'?pick('东京 · 涩谷','Tokyo · Shibuya'):pick('行驶轨迹','Route')
 $('cam').innerHTML=icon('cam')+'<span>'+(back?(scene.id=='field'?pick('跟拍','Follow'):pick('侧后','Chase')):(scene.id=='field'?pick('车顶','Roof'):pick('跟拍','Follow')))+'</span>';$('cam').hidden=!scene.back||preview
 $('identity').textContent=log?log.model+' · '+log.job:''
 $('sound').innerHTML=icon(silent?'mute':'vol');$('play').innerHTML=icon(video.paused?'play':'pause')
}
function wake(){
 document.body.classList.remove('still');clearTimeout(stillTimer);stillTimer=setTimeout(()=>{if(!study&&!video.paused&&!$('dialog').open&&!sticky)document.body.classList.add('still')},5200)
}
let fixedYaw=null;function home(){off=0;fixedYaw=null;zoom=1;wake()}
function source(at=0,run=true){
 lastVideoFrame=frame=-1;targetSeek=at;was=run;video.pause();video.src='media/'+(preview?(scene.id=='yoko'?'yoko-preview':'preview'):scene.id+'-'+(back?'back':quality))+'.mp4'+(!back&&['bridge','hill','cross'].includes(scene.id)?'?v=cam2':'');video.muted=silent;video.load();titles()
}
async function load(n){
 const id=++stamp;scene=catalog.find(k=>k.id==n)||catalog[0];back=scene.id=='field'?(id!==1||key.get('view')!=='roof'):!!(id===1&&scene.back&&key.get('view')=='chase');log=null
 if(scene.id!='cross'&&scene.id!='yoko')preview=false
 $('cover').style.backgroundImage='url("media/'+scene.id+'.jpg?v=cam2")'
 $('cover').classList.remove('ready'); $('loading').hidden=false; titles()
 if(location.protocol.startsWith('http')){const url=new URL(location.href);url.searchParams.set('scene',scene.id);if(scene.id=='field'&&!back)url.searchParams.set('view','roof');else if(back)url.searchParams.set('view','chase');else url.searchParams.delete('view');if(preview)url.searchParams.set('preview','1');else url.searchParams.delete('preview');history.replaceState(null,'',url)}
 if(!scene.quality.includes(quality))quality=scene.quality[0]||'4k'
 const q=await fetch('media/'+scene.id+'.json?v=cam2')
 if(!q.ok)throw Error('No replay');const l=await q.json();if(id!==stamp)return
 log=l;home();mapBuild();source();wake()
}
let waitTimer
function displayed(){clearTimeout(waitTimer);$('loading').hidden=true;$('cover').classList.add('ready')}
video.addEventListener('loadeddata',displayed)
video.addEventListener('playing',displayed)
video.addEventListener('canplay',displayed)
video.addEventListener('waiting',()=>{clearTimeout(waitTimer);waitTimer=setTimeout(()=>{if(video.readyState<3&&!video.error&&!video.paused)$('loading').hidden=false},420)})
video.addEventListener('error',displayed)
function play(){video.play().catch(e=>{if(e.name!='AbortError')$('resume').hidden=false})}
video.addEventListener('loadedmetadata',()=>{video.playbackRate=rate;video.currentTime=Math.min(video.duration,targetSeek);$('end').textContent=time(video.duration);if(was)play()})
video.addEventListener('seeking',()=>lastVideoFrame=-1)
video.addEventListener('seeked',()=>frame=lastVideoFrame=-1)
video.onplay=()=>{$('resume').hidden=true;titles();wake()}
video.onpause=()=>{wake();titles()}
video.onended=()=>{wake();$('resume').hidden=false;toast(pick('回放结束','End of replay'))}
video.onerror=()=>{toast(pick('无法解码影片，请使用 Chrome 或 Edge。','Please try Chrome or Edge.'),10000)}
function mapBuild(){
 let pts=(preview?log.samples.slice(0,360):log.samples).map(r=>[r[1],r[2]]),xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1])
 let x=(Math.max(...xs)+Math.min(...xs))/2,y=(Math.max(...ys)+Math.min(...ys))/2
 let k=Math.min(351/Math.max(11,Math.max(...xs)-Math.min(...xs)),254/Math.max(10,Math.max(...ys)-Math.min(...ys)))
 data={x,y,k}; paths=pts.map(([a,b])=>[220+(a-x)*k,170-(b-y)*k])
}
function line(ctx,p,color,width){
 if(!p.length)return;ctx.beginPath();ctx.moveTo(...p[0]);for(let i=1;i<p.length;i++)ctx.lineTo(...p[i]);ctx.strokeStyle=color;ctx.lineCap='round';ctx.lineJoin='round';ctx.lineWidth=width;ctx.stroke()
}
function dot(ctx,x,y,col,r){ctx.fillStyle=col;ctx.beginPath();ctx.arc(x,y,r,0,pi*2);ctx.fill()}
function latest(a,t){let lo=0,hi=a.length;while(lo<hi){let mid=lo+hi>>1;if(a[mid][0]<=t)lo=mid+1;else hi=mid}return a[lo-1]}
function hud(t,j,yaw){
 $('elapsed').textContent=time(t);let f=t/video.duration||0;$('seek').value=f;$('seek').style.setProperty('--done',100*f+'%')
 const {x,y,k}=data,p=Math.min(paths.length-1,Math.floor(t*30)),[u,v]=paths[p],end=paths[paths.length-1]
 mc.clearRect(0,0,440,340)
 if(scene.id!='field'&&scene.id!='yoko'&&city.naturalWidth){mc.globalAlpha=.77;mc.drawImage(city,1800+3*(x-220/k),1800-3*(y+170/k),1320/k,1020/k,0,0,440,340);mc.globalAlpha=1}
 else{for(let i=20;i<440;i+=40)for(let l=10;l<350;l+=40)dot(mc,i,l,'#afddff3a',1.4)}
 if(log.outlines)for(const poly of log.outlines){mc.beginPath();for(const [a,b] of poly)mc.lineTo(220+(a-x)*k,170-(b-y)*k);mc.closePath();mc.fillStyle='#ffbc79a0';mc.fill();mc.strokeStyle='#f6c498aa';mc.lineWidth=1;mc.stroke()}
 line(mc,paths,'#b8c5d6',4);line(mc,paths.slice(0,p+1),'#85f8dc',7);dot(mc,...end,'#ffab78',9);dot(mc,...paths[0],'white',6)
 mc.save();mc.translate(u,v);mc.rotate(-yaw);mc.beginPath();mc.moveTo(0,0);mc.arc(0,0,75,-.51/zoom,.51/zoom);mc.fillStyle='#81ffe05a';mc.fill();mc.rotate(yaw-j[3]);mc.beginPath();mc.moveTo(18,0);mc.lineTo(-10,10);mc.lineTo(-6,0);mc.lineTo(-10,-10);mc.closePath();mc.fillStyle='#fff';mc.strokeStyle='#152e3f';mc.lineWidth=3;mc.stroke();mc.fill();mc.restore()
 $('distance').textContent=(Math.hypot(u-end[0],v-end[1])/k).toFixed(1)+' m'
 if(spatial)spatial.update(yaw,t,j)
 if(!study)return
 $('vel').textContent=j[4].toFixed(2);$('mu').textContent=Number(j[5]).toFixed(2);$('drv').textContent=j[7]
 const b=latest(log.forecast,t),q=latest(log.req,t),a=latest(log.ack,t),drive=latest(log.actual||[],t)
 pc.clearRect(0,0,560,320)
 for(let i=1;i<5;i++){pc.strokeStyle='#607f8d66';pc.lineWidth=1;pc.beginPath();pc.arc(280,258,i*55,0,pi*2);pc.stroke()}
 const c=Math.cos(j[3]),s=Math.sin(j[3]);function xy([x,y]){let dx=x-j[1],dy=y-j[2];return[280+(dx*s-dy*c)*55,258-(dx*c+dy*s)*55]}
 let count=0
 if(b&&t-b[0]<.55)for(let [id,pts] of Object.entries(b[1])){count++;const vs=pts.map(xy);line(pc,vs,inks[id]||'#ccc',id==j[7]?6:3);dot(pc,...vs.at(-1),inks[id],4)}
 dot(pc,280,258,'#fff',7);pc.fillStyle='#b7cdd6';pc.font='21px sans-serif';pc.fillText(count?count+'/7 · 2 s':pick('此刻无可用预测','No prediction available'),5,32)
 const event=q?q[1]+' @ '+q[0].toFixed(2)+'s':'—'
 $('event').textContent=pick('最近请求  ','Request  ')+event+(scene.id=='field'?'':'   ·   ')+(a?'ACK '+a[1]+' @ '+a[0].toFixed(2)+'s':scene.id=='field'?'':'ACK —')+(drive?'  '+pick('接管 ','Active ')+drive[1]+' @ '+drive[0].toFixed(2)+'s':'')
}
function toggle(){if(video.paused)play();else video.pause()}
function research(){study=!study;$('research').hidden=!study;document.body.classList.toggle('science',study);$('science').classList.toggle('on',study);frame=-1;wake()}
function full(){if(document.fullscreenElement)document.exitFullscreen();else document.documentElement.requestFullscreen?.()}
function panel(mode){
 const d=$('dialog'),p=$('panel'),title=$('dialogTitle')
 if(mode=='list'){
  title.textContent=pick('选择场景','Choose a route')
  p.innerHTML='<div class="tiles">'+catalog.map((s,i)=>'<button class="tile" data-id="'+s.id+'"><img src="media/'+s.id+'.jpg?v=cam2" alt=""><span><b>0'+(i+1)+'</b>'+(zh?s.cn:s.en)+'<small>'+s.length+'</small></span></button>').join('')+'</div><p><button id="miniAtlas">'+pick('东京地图','Tokyo map')+'</button>　/　<button id="miniLight">'+pick('光影对照','Lighting study')+'</button>　/　<button id="miniClip">'+pick('12 秒样片','12s clip')+'</button>　/　<a href="media/trailer.mp4?v=cam2" target="_blank" rel="noopener">'+pick('16∶9 预告','16∶9 trailer')+'</a></p>'
  for(const b of p.querySelectorAll('[data-id]'))b.onclick=()=>{d.close();preview=false;load(b.dataset.id).catch(e=>{displayed();toast(String(e),12000)})}
  $('miniAtlas').onclick=()=>panel('map');$('miniLight').onclick=()=>panel('light');$('miniClip').onclick=()=>{d.close();preview=true;load('yoko')}
 }else{
  title.textContent=mode=='map'?pick('东京 · 涩谷与港区','Tokyo · Shibuya & Minato'):pick('同机位 · 清晨 / 蓝调 / 夜雨','Dawn / dusk / night')
  p.innerHTML='<img src="media/'+(mode=='map'?'atlas':'compare')+'.jpg"><p>'+(mode=='map'?pick('日本国土交通省 PLATEAU 2025 涩谷区三维城市模型，经 WorldNav 加工。','Adapted from MLIT PLATEAU 2025 Shibuya CityGML.'):'Blender Cycles / NVIDIA A100 · 4096 × 2048')+'　<a href="credits.html" target="_blank">'+pick('数据与制作','Credits')+'</a></p>'
 }
 if(mode=='light')studyPanel(p,title)
 if(mode=='map')p.innerHTML+='<h3>'+pick('雨后夜市 · 交错障碍与实跑轨迹','Lantern alley · obstacles and recorded drive')+'</h3><img loading="lazy" alt="Yokocho" src="media/yoko-plan.png"><h3>'+pick('港区 · 东京塔周边 3.6 × 3.6 公里','Minato · Tokyo Tower district, 3.6 × 3.6 km')+'</h3><img loading="lazy" alt="Minato" src="media/minato.jpg"><p>'+pick('浅色线为规划草案，尚未实跑。','Proposed corridor. No drive recorded.')+'</p>'
 if(!d.open)d.showModal()
 d.scrollTop=0;p.scrollTop=0
}
$('close').onclick=()=>$('dialog').close();$('dialog').onclick=e=>{if(e.target===$('dialog'))$('dialog').close()}
$('lang').onclick=()=>{zh=!zh;lang()};$('atlas').onclick=()=>panel('map');$('grade').onclick=()=>panel('light');$('library').onclick=()=>panel('list')
$('play').onclick=toggle;$('resume').onclick=play;$('science').onclick=research;$('shut').onclick=research;$('fs').onclick=full;$('home').onclick=home
$('cam').onclick=()=>{back=!back;const u=new URL(location.href);if(back)u.searchParams.set('view','chase');else if(scene.id=='field')u.searchParams.set('view','roof');else u.searchParams.delete('view');history.replaceState(null,'',u);if(fixedYaw==null)home();source(video.currentTime,!video.paused)}
$('seek').oninput=()=>{if(video.duration)video.currentTime=video.duration*$('seek').value}
$('speed').onclick=()=>{rate=({1:1.25,1.25:1.5,1.5:2,2:.5,.5:1})[rate];video.playbackRate=rate;$('speed').textContent=rate+'×'}
map.onclick=e=>{const q=map.getBoundingClientRect();let x=(e.clientX-q.x)*440/q.width,y=(e.clientY-q.y)*340/q.height,dist=1e9,pos=0;paths.forEach(([a,b],i)=>{let r=(a-x)**2+(b-y)**2;if(r<dist){dist=r;pos=i}});video.currentTime=Math.min(pos/30,video.duration-.04)}
let spatial
function audio(){
 const ctx=new AudioContext(),src=ctx.createMediaElementSource(video),pan=ctx.createStereoPanner()
 src.connect(pan);pan.connect(ctx.destination)
 const sources=[]
 for(let i=0;i<3;i++){
  const b=ctx.createBuffer(1,ctx.sampleRate*4,ctx.sampleRate),v=b.getChannelData(0)
  let s=0
  for(let k=0;k<v.length;k++){s=(.999-i*.013)*s+Math.random()-.5;v[k]=s*.06}
  const a=ctx.createBufferSource(),p=ctx.createStereoPanner(),g=ctx.createGain();g.gain.value=0;a.buffer=b;a.loop=true;a.connect(g).connect(p).connect(ctx.destination);a.start();sources.push([g,p])
 }
 return {ctx,update:(y,t,j)=>{pan.pan.setTargetAtTime(.48*Math.sin(y-j[3]),ctx.currentTime,.04);sources.forEach(([g,p],i)=>{p.pan.setTargetAtTime(Math.sin(y-[.1,3.6,1.23][i]),ctx.currentTime,.05);g.gain.setTargetAtTime(silent||video.paused?0:[.067*Math.exp(-(((t-13)/5)**2)),.055*Math.exp(-t*.17),.041*j[4]][i],ctx.currentTime,.05)})}}
}
$('sound').onclick=()=>{if(!spatial)spatial=audio();silent=!silent;video.muted=silent;if(!silent)spatial.ctx.resume();else spatial.ctx.suspend();titles()}
video.addEventListener('pause',()=>spatial?.ctx.suspend());video.addEventListener('play',()=>{if(!silent)spatial?.ctx.resume()})
const points=new Map();let pinch=0
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);points.set(e.pointerId,[e.clientX,e.clientY]);document.body.classList.add('viewing');wake()}
canvas.onpointermove=e=>{
 if(!points.has(e.pointerId))return
 const [x,y]=points.get(e.pointerId);points.set(e.pointerId,[e.clientX,e.clientY])
 if(points.size==2){const [a,b]=[...points.values()],l=Math.hypot(a[0]-b[0],a[1]-b[1]);if(pinch)zoom=Math.max(.66,Math.min(2.7,zoom*l/pinch));pinch=l}
 else{const delta=(e.clientX-x)*1.63/(innerHeight*zoom);off+=delta;fixedYaw=(fixedYaw??lastYaw)+delta;tilt=Math.max(-1.565,Math.min(1.565,tilt+(e.clientY-y)*1.63/(innerHeight*zoom)))}
}
canvas.onpointerup=canvas.onpointercancel=e=>{points.delete(e.pointerId);pinch=0};canvas.ondblclick=home
canvas.onwheel=e=>{e.preventDefault();zoom=Math.min(2.7,Math.max(.66,zoom*Math.exp(-e.deltaY*.0015)));wake()}
document.onpointermove=wake;document.onpointerdown=wake
document.onkeydown=e=>{
 if($('dialog').open)return
 if(e.key==' '){e.preventDefault();toggle()}
 if(e.key=='ArrowRight'||e.key=='ArrowLeft')video.currentTime=Math.min(video.duration,Math.max(0,video.currentTime+(e.key=='ArrowRight'?5:-5)))
 const fn={m:research,f:full,r:home}[e.key.toLowerCase()];if(fn)fn();wake()
}
for(let a of document.querySelectorAll('header,footer,aside')){a.onmouseenter=()=>sticky=true;a.onmouseleave=()=>{sticky=false;wake()}}
startGL();lang();load(key.get('scene')||catalog[0].id).catch(e=>{displayed();toast(String(e),18000)});video.addEventListener('playing',()=>setTimeout(()=>document.body.classList.add('viewing'),4200),{once:true})

function studyPanel(p,title){
 const entries=[["am", "08:15", 0.04, 18.525], ["noon", "12:00", 0.0, 34.262], ["gold", "15:48", 0.17, 7.226], ["cloud", "13:30", 0.27, 27.596], ["drizzle", "15:30", 0.76, 10.332], ["after", "16:50", 0.94, -4.111], ["dry", "20:20", 0, -46.017], ["wet", "20:20", 1.0, -46.017]]
 const zhTitle=['晴天上午','正午','夕照','阴天','小雨','雨后','干燥夜景','夜间积水'],enTitle=['Morning','Noon','Sunset','Overcast','Drizzle','After rain','Dry night','Wet night']
 title.textContent=pick('横丁 · 同机位光影','Lantern alley · Light study')
 const initial=p.innerHTML
 p.innerHTML='<div class="lookTabs">'+entries.map((row,i)=>'<button data-preset="'+i+'">'+pick(zhTitle[i],enTitle[i])+'</button>').join('')+'</div><a id="enlarge" target="_blank" rel="noopener"><img alt="" id="stillPhoto"></a><div class="studyMeta"><span id="shotInfo"></span><a href="media/study/presets.json" target="_blank">Blender Cycles  ↗</a></div><h3>'+pick('涩谷十字路口 · 晨暮夜','Crossing · Dawn to night')+'</h3>'+initial
 const tabs=[...p.querySelectorAll('[data-preset]')]
 function show(i){
  const [k,when,wet,alt]=entries[i],path='media/study/'+k+'.jpg'
  $('enlarge').href=path;$('stillPhoto').src=path;$('stillPhoto').alt=pick(zhTitle[i],enTitle[i])
  $('shotInfo').textContent=when+' JST   /   '+pick('太阳高度 ','Sun elevation ')+alt.toFixed(1)+'°   /   '+pick('湿润度 ','Wetness ')+wet.toFixed(2)
  tabs.forEach((b,j)=>b.setAttribute('aria-pressed',String(j===i)))
 }
 tabs.forEach((b,i)=>b.onclick=()=>show(i));show(5)
}
