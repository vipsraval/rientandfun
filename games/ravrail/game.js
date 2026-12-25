import * as THREE from 'three';
import {buildTrain,makeCab,posePantograph,setHeadlights,CAR_SPACING} from './train.js?v=4';
import {buildWorld,point,yawAt,DEST} from './world.js?v=3';
import {initialState,stepPhysics} from './physics.js?v=3';
const $=id=>document.getElementById(id);
const canvas=$('world');let renderer;
try{renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});}catch(e){$('startBtn').textContent='WebGL 2 is unavailable';throw e;}
const low=matchMedia('(max-width: 800px)').matches;renderer.setPixelRatio(Math.min(devicePixelRatio||1,low?1.25:1.65));renderer.setSize(innerWidth,innerHeight);renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.04;renderer.shadowMap.enabled=!low;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
const scene=new THREE.Scene();scene.background=new THREE.Color('#a3c9df');scene.fog=new THREE.FogExp2('#b8cdd4',.00185);
const camera=new THREE.PerspectiveCamera(55,innerWidth/innerHeight,.065,1400);
const hemi=new THREE.HemisphereLight(0xe9f5ff,0x7b694c,2.0);scene.add(hemi);
const sun=new THREE.DirectionalLight(0xffe4c6,2.5);sun.castShadow=!low;sun.shadow.mapSize.set(1024,1024);Object.assign(sun.shadow.camera,{left:-55,right:55,top:65,bottom:-65,near:.5,far:220});sun.shadow.normalBias=.07;scene.add(sun,sun.target);
buildWorld(scene);
const cars=buildTrain(scene),cab=makeCab(scene);
let state=initialState(),started=false,mode=0,toastTimer,spin=0,lastHud=0;
const target=new THREE.Vector3(),desired=new THREE.Vector3(),look=new THREE.Vector3();
const viewNames=['Front exterior','Loco pilot / Cab','Chase','Trackside','Passenger side'];
function notify(message){$('toast').textContent=message;$('toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),3000);}
function modal(title,body){$('modalTitle').textContent=title;$('modalText').textContent=body;$('modal').hidden=false;}
function limit(){return state.position>2100?40:state.position>1950?60:100;}
function setSwitch(id,on,label){const el=$(id);el.setAttribute('aria-pressed',String(on));el.querySelector('small').textContent=label;}
function driveStatus(){if(state.finished)return 'Journey complete';if(state.emergency)return 'Emergency braking';if(state.park)return 'Parking brake set';if(!state.panto)return 'Raise pantograph';if(!state.breaker)return 'Close main breaker';if(state.direction===0)return 'Set reverser';if(state.brake>0)return 'Train brake applied';if(state.pressure>.15)return 'Brake pipe charging';if(Math.abs(state.speed*3.6)>limit())return 'Reduce speed — limit '+limit()+' km/h';if(state.position>2250)return 'Approaching platform — prepare to stop';return state.force>0?'Traction active':'Coasting';}
function hud(){const km=Math.abs(state.speed*3.6);$('speed').textContent=Math.round(km);$('needle').setAttribute('transform','rotate('+(-90+Math.min(km/160,1)*180)+' 90 94)');$('speedArc').setAttribute('stroke-dashoffset',String(226.2*(1-Math.min(km/160,1))));$('limit').textContent='LIMIT '+limit();$('force').innerHTML=Math.round(state.force/1000)+' <em>kN</em>';$('pressure').innerHTML=(5-state.pressure*.8).toFixed(1)+' <em>bar</em>';$('voltage').innerHTML=(state.panto?25:0)+' <em>kV</em>';$('amps').innerHTML=Math.round(state.amps)+' <em>A</em>';$('power').value=state.power;$('powerLabel').textContent=state.power?'P'+state.power:'COAST';$('brake').value=state.brake;$('brakeLabel').textContent=state.brake===0?'RELEASE':state.brake===5?'FULL SERVICE':'B'+state.brake;$('direction').value=state.direction;$('distance').textContent=Math.max(0,(DEST-state.position)/1000).toFixed(2)+' km';$('progress').style.width=Math.max(0,Math.min(100,state.position/DEST*100))+'%';$('status').textContent=driveStatus();setSwitch('panto',state.panto,state.panto?'UP':'DOWN');setSwitch('breaker',state.breaker,state.breaker?'CLOSED':'OPEN');setSwitch('park',state.park,state.park?'SET':'RELEASED');setSwitch('lights',state.lights,state.lights?'ON':'OFF');$('emergency').setAttribute('aria-pressed',String(state.emergency));$('emergency').textContent=state.emergency?'RESET EB':'EMERGENCY';}
function setPower(v){state.power=THREE.MathUtils.clamp(Number(v),0,8);hud();}
function setBrake(v){state.brake=THREE.MathUtils.clamp(Number(v),0,5);if(state.brake>0)state.power=0;hud();}
function setDirection(v){if(Math.abs(state.speed)>.15||state.power>0){notify('Stop the train and set power to coast before changing direction.');hud();return;}state.direction=Number(v);hud();}
$('power').oninput=e=>setPower(e.target.value);$('brake').oninput=e=>setBrake(e.target.value);$('direction').onchange=e=>setDirection(e.target.value);
$('panto').onclick=()=>{state.panto=!state.panto;if(!state.panto){state.breaker=false;state.power=0;}cars.forEach(c=>posePantograph(c.panto,state.panto));hud();};
$('breaker').onclick=()=>{if(!state.panto){notify('Raise the pantograph first.');return;}state.breaker=!state.breaker;if(!state.breaker)state.power=0;hud();};
$('park').onclick=()=>{if(Math.abs(state.speed)>.15){notify('Parking brake can only be changed while stopped.');return;}state.park=!state.park;hud();};
$('lights').onclick=()=>{state.lights=!state.lights;setHeadlights(cars,state.lights);hud();};
$('emergency').onclick=()=>{if(state.emergency){if(Math.abs(state.speed)>.1){notify('Wait until the train is fully stopped.');return;}state.emergency=false;state.brake=5;notify('Emergency brake reset.');}else{state.emergency=true;state.brake=5;state.power=0;notify('Emergency brake applied');}hud();};
function changeView(v){mode=Number(v);$('camera').value=mode;cars[0].g.visible=mode!==1;cab.g.visible=mode===1;updateTrain();frameCamera();updateCamera(1,true);}
$('camera').onchange=e=>changeView(e.target.value);
function reset(){state=initialState();spin=0;cars.forEach(c=>posePantograph(c.panto,false));setHeadlights(cars,true);hud();updateTrain();updateCamera(1,true);notify('Train reset and secured');}
$('reset').onclick=reset;
$('helpBtn').onclick=()=>modal('Driving the RavRail Express','Raise pantograph, close main breaker, select Forward, release Parking brake and Train brake. Move Master Controller to P1–P8. W/S power, A/D brake, C camera, H horn, E emergency. To stop, coast then apply service brake. Loco pilot view is available from the View menu. Stop within 25 m of Pine Grove marker.');
$('closeModal').onclick=()=>{$('modal').hidden=true;};
$('startBtn').onclick=()=>{started=true;$('welcome').hidden=true;notify('Prepare the train using the systems switches.');};
function updateTrain(){cars.forEach((car,i)=>{const z=state.position-i*CAR_SPACING,rot=yawAt(z);car.g.position.copy(point(z));car.g.rotation.y=rot+(car.reverse?Math.PI:0);for(const b of car.b){b.g.rotation.y=yawAt(z+b.g.position.z)*(car.reverse?-1:1)-rot*(car.reverse?-1:1);for(const w of b.wheels)w.rotation.x=spin;}});if(mode===1){cab.g.position.copy(point(state.position+8.35,0));cab.g.position.y=3.5;cab.g.rotation.y=yawAt(state.position);cab.update(Math.abs(state.speed*3.6),state.power,state.brake,state.panto?25:0);}}
function frameCamera(){camera.fov=mode===1?70:55;camera.updateProjectionMatrix();const deskHeight=document.querySelector('.desk').offsetHeight;camera.setViewOffset(innerWidth,innerHeight,0,mode===1?0:deskHeight*.35,innerWidth,innerHeight);}
function updateCamera(dt,snap=false){const z=state.position;
 if(mode===1){desired.copy(point(z+7.60,-.40));desired.y=3.6;look.copy(point(z+90,-.4));look.y=-6.5;}
 else if(mode===0){desired.copy(point(z+22,-13.5));desired.y=6.2;look.copy(point(z-11));look.y=2.6;}
 else if(mode===2){desired.copy(point(z-28,16));desired.y=10;look.copy(point(z+7));look.y=2.5;}
 else if(mode===3){const anchor=Math.floor(z/90)*90+44;desired.copy(point(anchor,-13));desired.y=3.1;look.copy(point(z-2));look.y=2.3;}
 else {desired.copy(point(z-CAR_SPACING*2,7.2));desired.y=3.65;look.copy(point(z-CAR_SPACING*2+8,30));look.y=2.9;}
 const alpha=snap||mode===1?1:Math.min(1,dt*5);camera.position.lerp(desired,alpha);target.lerp(look,alpha);camera.lookAt(target);
 // Frame the lead car above the HTML driving desk on exterior views.
 
}
const gauge=$('gaugeTicks'),ns='http://www.w3.org/2000/svg';for(let i=0;i<=8;i++){const a=(-90+i*180/8)*Math.PI/180;const line=document.createElementNS(ns,'line');line.setAttribute('x1',90+Math.sin(a)*65);line.setAttribute('y1',94-Math.cos(a)*65);line.setAttribute('x2',90+Math.sin(a)*72);line.setAttribute('y2',94-Math.cos(a)*72);line.setAttribute('stroke','#9aabb0');line.setAttribute('stroke-width','2');gauge.append(line);}
document.addEventListener('keydown',e=>{if(!started||!$('modal').hidden)return;const k=e.key.toLowerCase();if('wsadche'.includes(k))e.preventDefault();if(k==='w')setPower(state.power+1);if(k==='s')setPower(state.power-1);if(k==='a')setBrake(state.brake-1);if(k==='d')setBrake(state.brake+1);if(k==='c'&&!e.repeat)changeView((mode+1)%viewNames.length);if(k==='h'&&!e.repeat)$('horn').click();if(k==='e'&&!e.repeat)$('emergency').click();});
let audioCtx=null;function horn(){try{audioCtx ||=new (window.AudioContext||window.webkitAudioContext)();audioCtx.resume();const now=audioCtx.currentTime;for(const freq of [225,300,450]){const osc=audioCtx.createOscillator(),gain=audioCtx.createGain();osc.type='sawtooth';osc.frequency.value=freq;gain.gain.setValueAtTime(.0001,now);gain.gain.exponentialRampToValueAtTime(.045,now+.07);gain.gain.setValueAtTime(.045,now+.4);gain.gain.exponentialRampToValueAtTime(.0001,now+.7);osc.connect(gain).connect(audioCtx.destination);osc.start(now);osc.stop(now+.75);}}catch(e){toast('Horn audio unavailable');}}

$('horn').onclick=horn;
window.addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);frameCamera();updateCamera(1,true);});
reset();frameCamera();$('startBtn').disabled=false;$('startBtn').textContent='Enter driving cab';// Initial exterior view showcases the original model.
$('startBtn').onclick=()=>{started=true;$('welcome').hidden=true;changeView(1);notify('Prepare the train using the systems switches. Use View for the exterior.');};
let prev=performance.now();renderer.setAnimationLoop(now=>{const dt=Math.min(.25,Math.max(.001,(now-prev)/1000));prev=now;if(started&&!state.finished&&$('modal').hidden){const steps=Math.ceil(dt/.025);for(let k=0;k<steps;k++)stepPhysics(state,dt/steps);spin+=state.speed*dt/.50;if(state.position>=DEST-25&&state.position<=DEST+25&&Math.abs(state.speed)<.35){state.finished=true;state.speed=0;state.power=0;state.brake=5;modal('Journey complete','You stopped at Pine Grove. Well driven! Use Reset to run another service.');}else if(state.position>DEST+105){state.finished=true;state.speed=0;state.power=0;state.brake=5;modal('Platform overshot','You passed the stopping point. Reset the journey and begin braking earlier.');}}
 updateTrain();updateCamera(dt);const p=point(state.position);sun.position.set(p.x-30,85,p.z+45);sun.target.position.copy(p);sun.target.updateMatrixWorld();if(now-lastHud>125){hud();lastHud=now;}renderer.render(scene,camera);
});
