import * as THREE from 'three';
import {buildTrain,makeCab,posePantograph,setHeadlights,CAR_SPACING} from './train.js?v=coast1';
import {buildWorld,point,yawAt,DEST,sectionAt,LEG,stops,indication} from './world.js?v=coast1';
import {buildTraffic} from './traffic.js?v=coast1';
import {initialState,stepPhysics} from './physics.js?v=coast1';
const $=id=>document.getElementById(id);
const canvas=$('world');let renderer;
try{renderer=new THREE.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance'});}catch(e){$('startBtn').textContent='WebGL 2 is unavailable';throw e;}
const gl=renderer.getContext(),gpuExt=gl.getExtension('WEBGL_debug_renderer_info');const gpuName=gpuExt?gl.getParameter(gpuExt.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER);$('gpuInfo').textContent='GPU: '+gpuName;
const low=matchMedia('(max-width: 800px)').matches;const baseDpr=Math.min(devicePixelRatio||1,low?1:1.25);const pixelBudget=Math.min(baseDpr,Math.sqrt(1000000/(innerWidth*innerHeight)));let renderScale=Math.min(.8,pixelBudget);renderer.setPixelRatio(renderScale);renderer.setSize(innerWidth,innerHeight);renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.NoToneMapping;renderer.toneMappingExposure=1.04;renderer.shadowMap.enabled=false;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
const scene=new THREE.Scene();scene.background=new THREE.Color('#a3c9df');scene.fog=new THREE.FogExp2('#a3c9df',.0055);
const camera=new THREE.PerspectiveCamera(55,innerWidth/innerHeight,.1,480);
const hemi=new THREE.HemisphereLight(0xe9f5ff,0x7b694c,1.7);scene.add(hemi);
const sun=new THREE.DirectionalLight(0xffe9d6,2.7);sun.position.set(-40,85,45);sun.castShadow=false;sun.shadow.mapSize.set(1024,1024);Object.assign(sun.shadow.camera,{left:-55,right:55,top:65,bottom:-65,near:.5,far:220});sun.shadow.normalBias=.07;scene.add(sun,sun.target);
const updateScenery=buildWorld(scene);
const cars=buildTrain(scene),cab=makeCab(scene),traffic=buildTraffic(scene);let trafficInfo={visible:false,delta:0};
let accumulator=0,previousPosition=0;function resetMotion(){accumulator=0;previousPosition=state.position;}
let state=initialState(),started=false,quickMode=true,paused=false,mode=0,toastTimer,spin=0,lastHud=0,soundOn=true;
const target=new THREE.Vector3(),desired=new THREE.Vector3(),look=new THREE.Vector3();
const viewNames=['Front exterior','Loco pilot / Cab','Chase','Trackside','Passenger side'];
function notify(message){$('toast').textContent=message;$('toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),3000);}
function modal(title,body){$('modalTitle').textContent=title;$('modalText').textContent=body;$('modal').hidden=false;}

let next=1,elapsed=0,night=false;
function remaining(){return next*LEG-state.position;}
function limit(){const limit=indication(state.position,next)[1];return limit||15;}
function arrival(){
 const left=remaining();
 if(Math.abs(left)<=25&&Math.abs(state.speed)<.05){
  state.power=0;state.brake=5;state.speed=0;
  const name=stops[next][0];
  if(next===stops.length-1){state.finished=true;modal('Mumbai · Journey complete','All eight stops served. Reset to drive again.');return;}
  next++;modal(name+' · Boarding','Next stop is '+stops[next][0]+'. Continue, release the brake and apply power when ready.');
 }else if(left< -25){
  state.finished=true;state.speed=0;state.power=0;state.brake=5;
  modal('Missed '+stops[next][0],'Continue to retry the last 1.5 km of the approach.');
 }
}
$('night').onclick=()=>{
 night=!night;$('night').textContent=night?'Day':'Night';$('night').setAttribute('aria-pressed',night);
 scene.background.setHex(night?0x091326:0xa3c9df);scene.fog.color.copy(scene.background);scene.fog.density=night?.009:.0055;
 hemi.intensity=night?1.25:1.7;sun.intensity=night?.85:2.7;
};
const dusk={value:0},center={value:0},beam={value:0};
const prepared=new WeakSet();let lastChunk=Infinity,lastPose='';
function illuminate(){
 dusk.value=+night;center.value=Math.round(state.position/LEG)*LEG;beam.value=state.lights?state.position+12:-10000;
 const chunk=Math.floor(camera.position.z/200),pose=state.panto+'-'+mode;
 if(chunk===lastChunk&&pose===lastPose)return;lastChunk=chunk;lastPose=pose;
 scene.traverse(o=>{
  const m=o.material;if(!m||prepared.has(m)||m.fog===false)return;prepared.add(m);
  if(m.isLineBasicMaterial)return;
  m.onBeforeCompile=shader=>{
   Object.assign(shader.uniforms,{dusk,centerZ:center,beamZ:beam});
   shader.vertexShader='varying vec3 riWorld;\n'+shader.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
    vec4 wp=vec4(transformed,1.);
    #ifdef USE_INSTANCING
     wp=instanceMatrix*wp;
    #endif
    riWorld=(modelMatrix*wp).xyz;`);
   shader.fragmentShader='varying vec3 riWorld;uniform float dusk, centerZ, beamZ;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
    if(dusk>.5){
     float z=riWorld.z-centerZ;
     float pool=1.-smoothstep(103.,126.,abs(z+8.));
     float x=abs(riWorld.x-2.5);
     float platform=min(abs(x-8.5),abs(x-20.));
     float light=pool*(1.-smoothstep(2.,7.,platform))*(.73+.25*cos((z+116.)*.69813));
     float dz=riWorld.z-beamZ;
     float head=step(0.,dz)*(1.-smoothstep(5.,95.,dz))*(1.-smoothstep(.2,1.,riWorld.y));
     outgoingLight*=vec3(.055,.082,.165)+vec3(1.18,1.05,.86)*light+vec3(.53,.51,.41)*head;
     if(pool>.5 && abs(riWorld.y-4.83)<.05 && abs(platform-1.96)<.1) outgoingLight+=vec3(2.,1.85,1.6);
    }
    #include <opaque_fragment>`);
  };m.needsUpdate=true;
 });
}
function setSwitch(id,on,label){const el=$(id);el.setAttribute('aria-pressed',String(on));el.querySelector('small').textContent=label;}
function driveStatus(){if(state.finished)return remaining() < -25?'Station missed':'Journey complete';if(state.emergency)return 'Emergency braking';if(state.park)return 'Parking brake set';if(!state.panto)return 'Raise pantograph';if(!state.breaker)return 'Close main breaker';if(state.direction===0)return 'Set reverser';if(state.brake>0)return 'Train brake applied';if(state.pressure>.15)return 'Brake pipe charging';if(Math.abs(state.speed*3.6)>limit())return 'Reduce speed — limit '+limit()+' km/h';if(remaining()<1700)return 'Brake for '+stops[next][0];return state.force>0?'Traction active':'Coasting';}
function hud(){const km=Math.abs(state.speed*3.6);$('speed').textContent=Math.round(km);$('speedMeter').style.width=(Math.min(km/160,1)*100)+'%';$('limit').textContent='LIMIT '+limit();$('force').innerHTML=Math.round(state.force/1000)+' <em>kN</em>';$('pressure').innerHTML=(5-state.pressure*.8).toFixed(1)+' <em>bar</em>';$('voltage').innerHTML=(state.panto?25:0)+' <em>kV</em>';$('amps').innerHTML=Math.round(state.amps)+' <em>A</em>';$('power').value=state.power;$('powerLabel').textContent=state.power?'P'+state.power:'COAST';$('brake').value=state.brake;$('brakeLabel').textContent=state.brake===0?'RELEASE':state.brake===5?'FULL SERVICE':'B'+state.brake;$('direction').value=state.direction;const kmLeft=Math.max(0,remaining()/1000);
 $('nextName').textContent=stops[next][0];const [aspect,speed,color]=indication(state.position,next);
 $('aspect').style.color='#'+color.toString(16).padStart(6,'0');
 $('aspect').textContent='● '+aspect+(speed?' · '+speed+' km/h':' · '+Math.round(remaining())+' m');
 $('distance').textContent=(kmLeft/1.609344).toFixed(1)+' mi / '+kmLeft.toFixed(1)+' km';$('routeSection').textContent=sectionAt(state.position).name;$('trafficStatus').textContent=trafficInfo.visible?(trafficInfo.delta>0?'Northbound train · '+Math.round(trafficInfo.delta)+' m ahead':'Northbound train passing'):'Parallel track clear';$('progress').style.width=Math.max(0,Math.min(100,(1-remaining()/LEG)*100))+'%';$('status').textContent=driveStatus();setSwitch('panto',state.panto,state.panto?'UP':'DOWN');setSwitch('breaker',state.breaker,state.breaker?'CLOSED':'OPEN');setSwitch('park',state.park,state.park?'SET':'RELEASED');setSwitch('lights',state.lights,state.lights?'ON':'OFF');$('emergency').setAttribute('aria-pressed',String(state.emergency));$('emergency').textContent=state.emergency?'RESET EB':'EMERGENCY';}
function setPower(v){state.power=THREE.MathUtils.clamp(Number(v),0,8);if(state.power>0&&state.brake>0)notify('Release the train brake to apply power.');hud();}
function setBrake(v){state.brake=THREE.MathUtils.clamp(Number(v),0,5);if(state.brake>0)state.power=0;hud();}
function setDirection(v){if(Math.abs(state.speed)>.15||state.power>0){notify('Stop the train and set power to coast before changing direction.');hud();return;}state.direction=Number(v);hud();}
$('power').oninput=e=>setPower(e.target.value);$('brake').oninput=e=>setBrake(e.target.value);$('direction').onchange=e=>setDirection(e.target.value);$('powerDown').onclick=()=>setPower(state.power-1);$('powerUp').onclick=()=>setPower(state.power+1);$('brakeDown').onclick=()=>setBrake(state.brake-1);$('brakeUp').onclick=()=>setBrake(state.brake+1);
$('panto').onclick=()=>{state.panto=!state.panto;if(!state.panto){state.breaker=false;state.power=0;}cars.forEach(c=>posePantograph(c.panto,state.panto));hud();};
$('breaker').onclick=()=>{if(!state.panto){notify('Raise the pantograph first.');return;}state.breaker=!state.breaker;if(!state.breaker)state.power=0;hud();};
$('park').onclick=()=>{if(Math.abs(state.speed)>.15){notify('Parking brake can only be changed while stopped.');return;}state.park=!state.park;hud();};
$('lights').onclick=()=>{state.lights=!state.lights;setHeadlights(cars,state.lights);hud();};
$('emergency').onclick=()=>{if(state.emergency){if(Math.abs(state.speed)>.1){notify('Wait until the train is fully stopped.');return;}state.emergency=false;state.brake=5;notify('Emergency brake reset.');}else{state.emergency=true;state.brake=5;state.power=0;notify('Emergency brake applied');}hud();};
function changeView(v){mode=Number(v);$('camera').value=mode;cars[0].g.visible=mode!==1;cab.g.visible=mode===1;updateTrain();frameCamera();updateCamera(1,true);}
$('camera').onchange=e=>changeView(e.target.value);$('viewNext').onclick=()=>changeView((mode+1)%viewNames.length);
function showSystems(on){$('advancedPanel').hidden=!on;$('systems').setAttribute('aria-expanded',String(on));if(on){$('advancedPanel').style.bottom=(document.querySelector('.desk').offsetHeight+10)+'px';}}$('systems').onclick=()=>showSystems($('advancedPanel').hidden);$('closeAdvanced').onclick=()=>showSystems(false);
function ready(){if(Math.abs(state.speed)>.1){notify('Stop the train before running startup.');return;}Object.assign(state,{panto:true,breaker:true,park:false,brake:0,pressure:0,direction:1,power:0,emergency:false});cars.forEach(c=>posePantograph(c.panto,true));hud();notify('Ready to depart. Increase power to move.');} $('quickReady').onclick=ready;
function reset(){next=1;elapsed=0;state=initialState();resetMotion();traffic.reset();trafficInfo={visible:false,delta:0};spin=0;paused=false;$('pause').textContent='Pause';$('pause').setAttribute('aria-pressed','false');cars.forEach(c=>posePantograph(c.panto,false));setHeadlights(cars,true);hud();updateTrain();updateCamera(1,true);if(started&&quickMode)ready();else notify('Train reset and secured');}
$('reset').onclick=reset;
$('helpBtn').onclick=()=>modal('Driving RI Railways','Quick start prepares the train. Move Power to P1–P8 to accelerate; reduce power and apply Train Brake to stop. Systems opens manual pantograph, main breaker, reverser and parking brake. W/S power, A/D brake, C camera, H horn, E emergency, P pause. Switch to Loco pilot for a clear view ahead. Drive eight 10-mile legs to Mumbai. Green means proceed, yellow means brake for the displayed limit, red means stop within 25 m of the station marker. The last 300 m have a 15 km/h approach limit.');
$('closeModal').onclick=()=>{if(state.finished&&remaining()< -25){state.position=next*LEG-1500;state.finished=false;resetMotion();} $('modal').hidden=true;};

function updateTrain(position=state.position){cars.forEach((car,i)=>{const z=position-i*CAR_SPACING,rot=yawAt(z);car.g.position.copy(point(z));car.g.rotation.y=rot+(car.reverse?Math.PI:0);for(const b of car.b){b.g.rotation.y=yawAt(z+b.g.position.z)*(car.reverse?-1:1)-rot*(car.reverse?-1:1);for(const w of b.wheels)w.rotation.x=spin;}});if(mode===1){cab.g.position.copy(point(position+8.35,0));cab.g.position.y=3.4;cab.g.rotation.y=yawAt(position);}}
function frameCamera(){camera.fov=mode===1?62:55;camera.updateProjectionMatrix();const deskHeight=document.querySelector('.desk').offsetHeight;camera.setViewOffset(innerWidth,innerHeight,0,mode===1?deskHeight*.20:deskHeight*.34,innerWidth,innerHeight);}
function updateCamera(dt,snap=false,position=state.position){const z=position;
 if(mode===1){desired.copy(point(z+8.05,-.42));desired.y=3.63;look.copy(point(z+100,-.40));look.y=.25;}
 else if(mode===0){desired.copy(point(z+19,-3.35));desired.y=3.23;look.copy(point(z+7));look.y=2.55;}
 else if(mode===2){desired.copy(point(z-28,16));desired.y=10;look.copy(point(z+7));look.y=2.5;}
 else if(mode===3){const blend=THREE.MathUtils.smoothstep(Math.abs(z-Math.round(z/LEG)*LEG),165,250);desired.copy(point(z+3,-4.7-11.3*blend));desired.y=2.37+.73*blend;look.copy(point(z+2));look.y=2.29;}
 else {desired.copy(point(z-CAR_SPACING*2,7.2));desired.y=3.65;look.copy(point(z-CAR_SPACING*2+8,30));look.y=2.9;}
 camera.position.copy(desired);target.copy(look);camera.lookAt(target);
 // Frame the lead car above the HTML driving desk on exterior views.
 
}
document.addEventListener('keydown',e=>{if(!started||!$('modal').hidden)return;const k=e.key.toLowerCase();if('wsadchep'.includes(k))e.preventDefault();if(k==='w')setPower(state.power+1);if(k==='s')setPower(state.power-1);if(k==='a')setBrake(state.brake-1);if(k==='d')setBrake(state.brake+1);if(k==='c'&&!e.repeat)changeView((mode+1)%viewNames.length);if(k==='h'&&!e.repeat)$('horn').click();if(k==='e'&&!e.repeat)$('emergency').click();if(k==='p'&&!e.repeat)$('pause').click();});
const audioBase=new URL('./audio/',import.meta.url);
const hornAudio=new Audio(new URL('indian-horn.mp3',audioBase));hornAudio.preload='auto';
const passingAudio=new Audio(new URL('indian-passing.mp3',audioBase));passingAudio.preload='auto';passingAudio.volume=.7;
const rollingAudio=new Audio(new URL('indian-running.mp3',audioBase));rollingAudio.loop=true;rollingAudio.preload='auto';
let audioActivated=false,rollingWanted=false,ctx=null,rollGain=null,rollSource=null,rollBuffer=null,hornBuffer=null,loadAudioPromise=null,audioError=false;
const AudioEngine=window.AudioContext||window.webkitAudioContext;document.addEventListener('visibilitychange',()=>{if(document.hidden){if(rollGain)rollGain.gain.setTargetAtTime(0,ctx.currentTime,.03);rollingAudio.pause();}else if(audioActivated&&soundOn)unlockAudio();});
function ensureAudio(){
 if(!AudioEngine)return Promise.resolve();
 if(!ctx){ctx=new AudioEngine();rollGain=ctx.createGain();rollGain.gain.value=0;rollGain.connect(ctx.destination);}
 const resumed=ctx.resume().catch(()=>{});
 if(!loadAudioPromise){loadAudioPromise=Promise.all(['indian-running.mp3','indian-horn.mp3'].map(async file=>{const r=await fetch(new URL(file,audioBase));if(!r.ok)throw Error('Audio unavailable');return ctx.decodeAudioData(await r.arrayBuffer());})).then(([run,horn])=>{rollBuffer=run;hornBuffer=horn;rollSource=ctx.createBufferSource();rollSource.buffer=run;rollSource.loop=true;rollSource.connect(rollGain);rollSource.start();}).catch(()=>{audioError=true;});}
 return Promise.all([resumed,loadAudioPromise]);
}
function unlockAudio(){if(!soundOn)return;audioActivated=true;ensureAudio().catch(()=>{audioError=true;});if(!AudioEngine||audioError){rollingAudio.volume=.8;rollingAudio.muted=false;rollingAudio.play().catch(()=>{});}}
function horn(){if(!soundOn){notify('Turn sound on to hear the horn.');return;}unlockAudio();if(ctx&&hornBuffer&&ctx.state==='running'){const src=ctx.createBufferSource();src.buffer=hornBuffer;src.connect(ctx.destination);src.start();}else{hornAudio.currentTime=0;hornAudio.volume=.95;hornAudio.play().catch(()=>notify('Tap Sound on to enable audio.'));}}
$('horn').onclick=horn;
$('sound').onclick=()=>{soundOn=!soundOn;$('sound').textContent=soundOn?'Sound on':'Sound off';$('sound').setAttribute('aria-pressed',String(soundOn));if(soundOn)unlockAudio();else{if(rollGain)rollGain.gain.setTargetAtTime(0,ctx.currentTime,.06);rollingAudio.pause();hornAudio.pause();passingAudio.pause();rollingWanted=false;}};
$('pause').onclick=()=>{paused=!paused;$('pause').textContent=paused?'Resume':'Pause';$('pause').setAttribute('aria-pressed',String(paused));if(paused){if(rollGain)rollGain.gain.setTargetAtTime(0,ctx.currentTime,.06);rollingAudio.pause();}else if(soundOn)unlockAudio();};
function updateAudio(){const speed=Math.abs(state.speed*3.6),want=soundOn&&audioActivated&&started&&!paused&&!state.finished&&$('modal').hidden&&speed>.4;
 const volume=want?Math.min(1.0,.55+speed/110):0,rate=Math.max(.8,Math.min(1.24,.8+speed/220));
 if(ctx&&rollSource&&!audioError){rollGain.gain.setTargetAtTime(volume,ctx.currentTime,.08);rollSource.playbackRate.setTargetAtTime(rate,ctx.currentTime,.12);if(!rollingAudio.paused)rollingAudio.pause();}
 else if(!AudioEngine||audioError){if(want){rollingAudio.volume=volume;rollingAudio.playbackRate=rate;if(rollingAudio.paused)rollingAudio.play().catch(()=>{});}else rollingAudio.pause();}
 $('audioStatus').textContent=!soundOn?'Audio off':!audioActivated?'Audio waiting for start':ctx?.state==='suspended'?'Audio blocked — toggle Sound':ctx&&rollSource?(want?'Running audio active':'Audio ready'):audioError?'Audio fallback':!AudioEngine?'Audio ready':'Loading sound…';
}
$('quality').onchange=()=>{const q=$('quality').value;stable=0;setScale(q==='smooth'?Math.min(.55,baseDpr):q==='high'?baseDpr:Math.min(renderScale,baseDpr));};
window.addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight,false);frameCamera();updateCamera(1,true);if(!$('advancedPanel').hidden)showSystems(true);});
reset();frameCamera();$('startBtn').disabled=false;$('manualBtn').disabled=false;$('startBtn').textContent='Quick start';
function begin(manual){started=true;quickMode=!manual;$('welcome').hidden=true;changeView(0);unlockAudio();if(manual){showSystems(true);notify('Configure locomotive systems before departure.');}else ready();}
$('startBtn').onclick=()=>begin(false);$('manualBtn').onclick=()=>begin(true);
// Automatically reduce internal resolution if the device cannot sustain fluid frames.
let prev=performance.now(),sampleStart=prev,frames=0,stable=0,fps=0,slowWindows=0;const tick=1/120;
function setScale(value){renderScale=value;renderer.setPixelRatio(value);}
renderer.setAnimationLoop(now=>{if(document.hidden){prev=now;sampleStart=now;frames=0;accumulator=0;previousPosition=state.position;return;}const realDt=(now-prev)/1000;const dt=Math.min(.5,Math.max(.001,realDt));prev=now;
 if(realDt>0&&!document.hidden&&started&&!paused){frames++;if(now-sampleStart>=2000){fps=frames*1000/(now-sampleStart);const q=$('quality').value;
  if(q==='auto'){
   if(fps<27&&renderScale>.50){if(++slowWindows>=2){setScale(Math.max(.50,renderScale*.88));slowWindows=0;}stable=0;}
   else if(fps>52){slowWindows=0;if(++stable>=4&&renderScale<pixelBudget){setScale(Math.min(pixelBudget,renderScale*1.06));stable=0;}}else{stable=0;slowWindows=0;}
  }
  $('fps').textContent=Math.round(fps)+' FPS';$('renderStats').textContent=renderer.info.render.calls+' draw calls · '+renderer.info.render.triangles+' triangles · '+Math.round(renderScale*100)+'% scale';frames=0;sampleStart=now;
 }}else{frames=0;sampleStart=now;}
if(started&&!paused&&!state.finished&&$('modal').hidden){accumulator+=Math.min(realDt,.16);while(accumulator>=tick){previousPosition=state.position;stepPhysics(state,tick);accumulator-=tick;}spin+=state.speed*dt/.50;elapsed+=Math.min(realDt,.16);arrival();}
 const advancing=started&&!paused&&!state.finished&&$('modal').hidden;if(!advancing){accumulator=0;previousPosition=state.position;}const displayPosition=advancing?previousPosition+(state.position-previousPosition)*(accumulator/tick):state.position;updateTrain(displayPosition);updateCamera(dt,false,displayPosition);updateScenery(camera.position.z,elapsed,night,next);trafficInfo=traffic.update(Math.min(realDt,.16),displayPosition,advancing);if(trafficInfo.passing&&soundOn&&audioActivated){passingAudio.currentTime=0;passingAudio.play().catch(()=>{});}if(now-lastHud>125){hud();updateAudio();if(mode===1)cab.update(Math.abs(state.speed*3.6),state.power,state.brake,state.panto?25:0);lastHud=now;}illuminate();renderer.render(scene,camera);
});
