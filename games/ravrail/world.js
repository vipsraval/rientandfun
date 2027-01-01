import * as THREE from 'three';
export const LEG=16093.44;
export const stops=[
 ['Ahmedabad','અમદાવાદ જં.','अहमदाबाद जं.'],['Nadiad','નડિયાદ','नडियाद'],['Anand','આણંદ','आणंद'],['Baroda','વડોદરા','वडोदरा'],['Ankleshwar','અંકલેશ્વર','अंकलेश्वर'],['Surat','સુરત','सूरत'],['Valsad','વલસાડ','वलसाड'],['Navsari','નવસારી','नवसारी'],['Mumbai','मुंबई','मुंबई सेंट्रल']
];
export const DEST=LEG*(stops.length-1),START=-500,END=DEST+500,OTHER_TRACK=5,CHUNK=200;
export const SECTIONS=stops.map(([name],i)=>({name,at:i*LEG,type:'city',span:i===0||i===8?3100:1800}));
export function sectionAt(z){return SECTIONS.find(s=>Math.abs(z-s.at)<s.span)||{name:z>7*LEG?'Western corridor':'Gujarat countryside',type:'rural'};}
export function indication(position,next){
 const left=LEG*next-position,from=position-LEG*(next-1);
 if(left<=300)return ['STOP',0,0xff4343];
 if(left<=1700)return ['SLOW',left<=650?40:80,0xffc331];
 return ['GO',from<350?40:from<1100?80:sectionAt(position).type==='city'?100:130,0x54ff98];
}
const rand=n=>{const x=Math.sin(n*127.1+83.47)*43758.5453;return x-Math.floor(x);};
const smooth=(a,b,x)=>THREE.MathUtils.smoothstep(x,a,b);
function envelope(z){return smooth(360,1600,Math.abs(z-Math.round(z/LEG)*LEG));}
export function trackX(z){return (25*Math.sin(z/490)+10*Math.sin(z/203)+50*Math.sin(z/3200))*envelope(z);}
export function yawAt(z){return Math.atan((trackX(z+.5)-trackX(z-.5)));}
export function point(z,offset=0){const y=yawAt(z);return new THREE.Vector3(trackX(z)+Math.cos(y)*offset,0,z-Math.sin(y)*offset);}
function terrainHeight(x,z){const d=Math.abs(x-trackX(z)),t=smooth(30,95,d);return -.26+t*(.8*Math.sin(z/180+x/75)+.55*Math.sin(z/62-x/36));}
function basic(color,extra={}){return new THREE.MeshBasicMaterial({color,...extra});}
function lit(color){return new THREE.MeshLambertMaterial({color});}
function tex(canvas,repeat=false){const t=new THREE.CanvasTexture(canvas);t.colorSpace=THREE.SRGBColorSpace;if(repeat)t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=2;return t;}
function canvas(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c;}
function noiseTexture(kind){const c=canvas(128,128),g=c.getContext('2d'),grass=kind==='grass';g.fillStyle=grass?'#809461':'#77736a';g.fillRect(0,0,128,128);const palette=grass?['#607444','#82965b','#9da96c','#a8ae77','#748455']:['#1c1e20','#343436','#646467','#464442','#252629'];for(let i=0;i<4500;i++){g.fillStyle=palette[Math.floor(rand(i*7)*5)];g.fillRect(rand(i*13)*128,rand(i*19)*128,grass?1:1+rand(i*23)*3,1+rand(i*29)*3);}return tex(c,true);}
function tieTexture(){const c=canvas(256,64),g=c.getContext('2d');g.fillStyle='#858178';g.fillRect(0,0,256,64);for(let i=0;i<6500;i++){g.fillStyle=['#343336','#191c20','#686767','#393735'][Math.floor(rand(i*7+3)*4)];g.fillRect(rand(i*11+7)*256,rand(i*17+5)*64,3,2);}g.fillStyle='#504f49';g.fillRect(5,21,246,27);g.fillStyle='#787777';g.fillRect(5,17,246,24);g.fillStyle='#97948e';g.fillRect(5,17,246,3);g.fillStyle='#474648';g.fillRect(5,38,246,3);return tex(c,true);}
function facadeTexture(style){const c=canvas(256,256),g=c.getContext('2d');const colors=['#d3c6ab','#e0d7c4','#ba8670'];g.fillStyle=colors[style];g.fillRect(0,0,256,256);
 for(let i=0;i<2200;i++){g.fillStyle=i%2?'#ffffff12':'#3932290c';g.fillRect(rand(i*13+style)*256,rand(i*31+style)*256,2,5);}
 for(let y=8;y<224;y+=43){g.fillStyle='#827d72';g.fillRect(0,y+38,256,5);g.fillStyle='#f2ebd7';g.fillRect(0,y+35,256,3);for(let x=12;x<245;x+=60){g.fillStyle='#6d6d61';g.fillRect(x-2,y-1,44,34);const grad=g.createLinearGradient(x,y,x+40,y+32);grad.addColorStop(0,'#92a8b0');grad.addColorStop(.45,'#4d6572');grad.addColorStop(1,'#263e49');g.fillStyle=grad;g.fillRect(x,y,40,30);g.fillStyle='#cfcdc0';g.fillRect(x+19,y,2,30);g.fillRect(x,y+13,40,2);if(style!==2){g.fillStyle='#d5cfc1';g.fillRect(x-4,y+27,48,8);g.fillStyle='#4d5354';for(let k=0;k<4;k++)g.fillRect(x+k*11,y+26,2,7);}}}
 // The last atlas row provides rooftop surfaces.
 g.fillStyle='#90918a';g.fillRect(0,232,256,24);g.fillStyle='#a5a49b';g.fillRect(2,234,252,2);return tex(c);}
const flatBox=new THREE.BoxGeometry(1,1,1),treeTrunk=new THREE.CylinderGeometry(.13,.24,3.2,6),treeCrown=new THREE.IcosahedronGeometry(1,1),bushGeo=new THREE.IcosahedronGeometry(1,0),headGeo=new THREE.SphereGeometry(1,7,5);
const buildingGeo=new THREE.BoxGeometry(1,1,1);{
 const uv=buildingGeo.attributes.uv;for(const group of buildingGeo.groups){const face=group.materialIndex;for(const j of new Set(Array.from({length:group.count},(_,i)=>buildingGeo.index.getX(group.start+i)))){const isTop=face===2||face===3;uv.setY(j,isTop?.025+uv.getY(j)*.065:.11+uv.getY(j)*.89);}}buildingGeo.clearGroups();uv.needsUpdate=true;
}
function geometry(pos,idx,uv,colors){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));if(uv)g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));if(colors)g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.setIndex(idx);g.computeBoundingSphere();return g;}
const shared=new Set([flatBox,treeTrunk,treeCrown,bushGeo,headGeo,buildingGeo]);
function put(group,geo,material,x,y,z,w=1,h=1,d=1,ry=0){const m=new THREE.Mesh(geo,material);m.position.set(x,y,z);m.scale.set(w,h,d);m.rotation.y=ry;group.add(m);return m;}
function batch(group,geo,material,list){if(!list.length)return;const m=new THREE.InstancedMesh(geo,material,list.length),o=new THREE.Object3D();for(let i=0;i<list.length;i++){const a=list[i];o.position.set(a.x,a.y,a.z);o.rotation.set(0,a.ry||0,0);o.scale.set(a.w??1,a.h??1,a.d??1);o.updateMatrix();m.setMatrixAt(i,o.matrix);if(a.color!==undefined)m.setColorAt(i,new THREE.Color(a.color));}m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;m.computeBoundingSphere();group.add(m);return m;}
function strip(group,z0,z1,offsets,width,height,material,repeat=3){const p=[],uv=[],idx=[],n=Math.max(1,Math.ceil((z1-z0)/5));for(const off of offsets){const base=p.length/3;for(let i=0;i<=n;i++){const z=z0+(z1-z0)*i/n;for(const s of [-1,1]){const q=point(z,off+s*width/2);p.push(q.x,height,q.z);uv.push((s+1)*.5,z/repeat);}if(i<n){const a=base+i*2;idx.push(a,a+2,a+1,a+1,a+2,a+3);}}}group.add(new THREE.Mesh(geometry(p,idx,uv),material));}
function offsetStrip(group,z0,z1,offsetFn,width,height,material,repeat=3){const p=[],uv=[],idx=[],n=Math.max(1,Math.ceil((z1-z0)/5));for(let i=0;i<=n;i++){const z=z0+(z1-z0)*i/n,off=offsetFn(z);for(const s of [-1,1]){const q=point(z,off+s*width/2);p.push(q.x,height,q.z);uv.push((s+1)*.5,z/repeat);}if(i<n){const a=i*2;idx.push(a,a+2,a+1,a+1,a+2,a+3);}}group.add(new THREE.Mesh(geometry(p,idx,uv),material));}
function rails(group,z0,z1,m,others=[0,OTHER_TRACK]){strip(group,z0,z1,others,4.45,-.11,m.ballast);strip(group,z0,z1,others,3.3,.05,m.ties,.7);const railOffsets=others.flatMap(x=>[x-.85,x+.85]);strip(group,z0,z1,railOffsets,.22,.09,m.rust);strip(group,z0,z1,railOffsets,.13,.18,m.steel);
 const webs=[];for(let z=z0;z<z1;z+=4)for(const off of railOffsets){const q=point(z+2,off);webs.push({x:q.x,y:.13,z:q.z,w:.084,h:.09,d:4.05,ry:yawAt(z+2)});}batch(group,flatBox,m.rust,webs);}
function sidings(group,center,m){for(const [base,target] of [[0,-12],[OTHER_TRACK,17]]){const offset=z=>base+(target-base)*(1-smooth(175,340,Math.abs(z-center)));const a=center-340,b=center+340;offsetStrip(group,a,b,offset,4.1,-.105,m.ballast);offsetStrip(group,a,b,offset,3.3,.055,m.ties,.7);for(const s of [-1,1]){offsetStrip(group,a,b,z=>offset(z)+s*.85,.22,.095,m.rust);offsetStrip(group,a,b,z=>offset(z)+s*.85,.13,.185,m.steel);}}}
function terrain(group,z0,z1,m){const pos=[],uv=[],col=[],idx=[],w=250,cols=24,rows=9,c=new THREE.Color();const zone=sectionAt((z0+z1)/2);for(let i=0;i<=rows;i++){const z=z0+(z1-z0)*i/rows;for(let j=0;j<=cols;j++){const x=trackX(z)-w+2*w*j/cols,y=terrainHeight(x,z);pos.push(x,y,z);uv.push(x/8,z/8);const k=rand(j*93+Math.round(z)*3);if(zone.type==='rural')c.setHSL(.19+k*.065,.20,.48+k*.10);else c.setHSL(.12+k*.035,.12,.55+k*.10);col.push(c.r,c.g,c.b);if(i<rows&&j<cols){const a=i*(cols+1)+j;idx.push(a,a+cols+1,a+1,a+1,a+cols+1,a+cols+2);}}}group.add(new THREE.Mesh(geometry(pos,idx,uv,col),m.terrain));}
function overhead(group,z0,z1,m){const posts=[],arms=[],pins=[],segments=[];const line=(a,b)=>segments.push(...a,...b);const step=48;for(let z=Math.floor(z0/step)*step;z<z1;z+=step){if(z<z0)continue;const a=point(z,-4.6),b=point(z,OTHER_TRACK+4.6),r=yawAt(z);for(const q of [a,b]){posts.push({x:q.x,y:3.45,z:q.z,w:.21,h:6.9,d:.25,ry:r});for(let i=0;i<3;i++)pins.push({x:q.x,y:1+i*1.7,z:q.z,w:.42,h:.1,d:.28,ry:r});}arms.push({x:(a.x+b.x)/2,y:6.7,z:(a.z+b.z)/2,w:OTHER_TRACK+9.2,h:.105,d:.16,ry:r});for(const off of [0,OTHER_TRACK]){const p=point(z,off),n=point(z+step,off);for(const y of [6.13,6.63])line([p.x,y,p.z],[n.x,y,n.z]);for(let j=0;j<5;j++){const t=j/5,x=p.x+(n.x-p.x)*t,zz=p.z+(n.z-p.z)*t;line([x,6.13,zz],[x,6.63,zz]);}}}batch(group,flatBox,m.gantry,posts.concat(arms));batch(group,flatBox,m.dark,pins);const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(segments,3));group.add(new THREE.LineSegments(g,m.wire));}
function landscape(group,z0,z1,m){const seed=Math.round(z0/CHUNK)*1901,zone=sectionAt((z0+z1)/2),trunk=[],crown=[],bush=[],buildings=[[],[],[]],roofs=[],roads=[];const city=zone.type==='city',town=zone.type==='town',dense=city||town;
 for(let i=0;i<(dense?19:26);i++){const n=seed+i*41,z=z0+rand(n+2)*(z1-z0),side=rand(n+3)>.5?1:-1,d=(dense?32:20)+rand(n+4)*150,q=point(z,side*d),y=terrainHeight(q.x,q.z),s=.6+rand(n+5)*1.35;if(i%3===0)bush.push({x:q.x,y:y+.35,z:q.z,w:s*.8,h:s*.45,d:s*.8});else{trunk.push({x:q.x,y:y+1.6*s,z:q.z,w:s,h:s,d:s});crown.push({x:q.x,y:y+4*s,z:q.z,w:2.2*s,h:2.2*s,d:2.1*s,color:i%3===0?0x557642:0x45693d});}}
 if(dense){for(const side of [-1,1]){for(let j=0;j<(city?12:6);j++){const n=seed+j*61+side*555,z=z0+12+j*(z1-z0-24)/(city?12:6)+rand(n)*7,d=35+(j%3)*23+rand(n+3)*12,q=point(z,side*d),w=7+rand(n+13)*9,h=city?7+Math.floor(rand(n+31)*5)*3:4+rand(n+31)*6,depth=8+rand(n+17)*10,y=terrainHeight(q.x,q.z);buildings[j%3].push({x:q.x,y:y+h/2,z:q.z,w,h,d:depth,ry:yawAt(z)});roofs.push({x:q.x,y:y+h+.32,z:q.z,w:w+.22,h:.65,d:depth+.22,ry:yawAt(z)});}}
  // Service roads alongside the corridor.
  strip(group,z0,z1,[-26,31],5,.01,m.road);strip(group,z0,z1,[-26,31],.10,.018,m.roadLine);
 }else{for(const side of [-1,1])for(let t=0;t<3;t++){const q=point((z0+z1)/2,side*(45+t*32));roads.push({x:q.x,y:-.19,z:q.z,w:27,h:.025,d:z1-z0-6,ry:yawAt((z0+z1)/2),color:[0x768247,0xa49d61,0x60844d][Math.floor(rand(seed+t*89+side)*3)]});}}
 batch(group,treeTrunk,m.trunk,trunk);batch(group,treeCrown,m.crown,crown);batch(group,bushGeo,m.bush,bush);for(let i=0;i<3;i++)batch(group,buildingGeo,m.facade[i],buildings[i]);batch(group,flatBox,m.roof,roofs);batch(group,flatBox,m.field,roads);
}
function signMaterial(name,gujarati,hindi){const c=canvas(768,256),g=c.getContext('2d');g.fillStyle='#eac447';g.fillRect(0,0,768,256);g.strokeStyle='#252722';g.lineWidth=8;g.strokeRect(5,5,758,246);g.fillStyle='#202421';g.textAlign='center';g.textBaseline='middle';g.font='bold 42px sans-serif';g.fillText(gujarati,384,48);g.fillText(hindi,384,116);g.font='bold 54px sans-serif';g.fillText(name,384,199,730);return basic(0xffffff,{map:tex(c),side:THREE.DoubleSide});}
// A single platform complex is reused along the route. Local coordinates keep
// the instanced details and signage stable during long journeys.
function crowd(g,m){
 const poses=[],geo=new THREE.SphereGeometry(1,6,4),o=new THREE.Object3D();
 const people=new THREE.InstancedMesh(geo,m.people,208*22);g.add(people);people.frustumCulled=false;
 for(let i=0;i<208;i++){
  const walking=i%5===0,side=i%2?1:-1;
  poses.push({x:[-6,11,-17.5,22.5][i%4]+(walking?-2.42:(i%3===1?-1:1)*(.55+rand(i+5)*1.65)),z:(rand(i+31)-.5)*205,scale:.91+.16*rand(i+8),dir:side,walking,
   skin:[0xbd8258,0x915537,0xcd9467,0x83543e][i%4],cloth:[0xe9ddc4,0x345674,0xb03e40,0x1f898c,0xe1a343,0x805481,0xd2dddf][i%7]});
 }
 let last=-1;
 return (time,localZ)=>{
  if(Math.abs(time-last)<.075)return;last=time;let n=0;
  poses.forEach(({x,z,scale:s,dir,walking,skin,cloth},i)=>{
   if(Math.abs(z-localZ)>125)return;const phase=time*3.9+i,step=walking?Math.sin(phase):0,angle=walking?(dir===1?0:Math.PI):Math.PI*.5*dir+.43*Math.sin(i);
   if(walking)z+=dir*11*Math.sin(time*.095+i);
   const turn=walking&&Math.cos(time*.095+i)<0?Math.PI+angle:angle;
   function part(dx,y,dz,w,h,d,color,tilt=0){
    o.position.set(x+s*(dx*Math.cos(turn)+dz*Math.sin(turn)),.85+s*y,z+s*(dz*Math.cos(turn)-dx*Math.sin(turn)));
    o.rotation.set(tilt,turn,0,'YXZ');o.scale.set(w*s,h*s,d*s);o.updateMatrix();people.setMatrixAt(n,o.matrix);people.setColorAt(n,new THREE.Color(color));n++;
   }
   if(Math.abs(z-localZ)>38){
    part(0,1.53,0,.12,.155,.125,skin);part(0,1.11,0,.22,.38,.16,cloth);
    for(const k of [-1,1])part(k*.09,.42,k*.09*step,.087,.44,.10,0x303947);
    return;
   }
   const sari=i%4===1;
   part(0,1.12,0,.211,.365,.143,cloth);part(0,1.39,0,.071,.115,.072,skin);
   part(0,1.56,.01,.109,.147,.113,skin);part(0,1.64,-.02,.116,.095,.122,0x211f20);
   part(0,1.55,.117,.026,.033,.025,skin);
   if(sari){part(0,.65,0,.229,.535,.179,cloth);part(0,1.38,-.10,.11,.26,.077,0x251e1d);}
   for(const k of [-1,1]){
    const a=step*k;
    if(!sari){part(k*.09,.66,a*.08,.095,.26,.094,0x374352,-a*.34);part(k*.09,.262,a*.20,.067,.247,.074,0x303947,-a*.23);}
    part(k*.09,.055,.045+a*.25,.069,.055,.131,0x201f22);
    part(k*.215,1.205,-a*.055,.07,.20,.071,cloth,a*.30);part(k*.223,.937,.031-a*.14,.046,.155,.052,skin,a*.26-.24);
    part(k*.22,.802,.072-a*.18,.048,.075,.044,skin);
   }
   if(i%3===1)part(0,1.144,-.17,.174,.219,.091,0x343032);
  });
  people.count=n;people.instanceMatrix.needsUpdate=true;people.instanceColor.needsUpdate=true;people.userData.ready=true;
 };
}
function parked(g){
 const shells=[],gear=[],wheels=[],glass=[],bands=[];
 for(const x of [-12,17])for(let j=-5;j<=5;j++){
  const z=j*23+(x<0?8:-4),blue=x<0;
  shells.push({x,y:2.55,z,w:3.15,h:2.78,d:22.48,color:blue?0x264b83:0xaf3733});
  gear.push({x,y:4.03,z,w:3.03,h:.24,d:22.45,color:0xb5bbc1},{x,y:1.06,z,w:2.63,h:.31,d:22.62,color:0x242526},{x,y:2.48,z:z+11.3,w:1.49,h:2.3,d:.65,color:0x222527});
  for(const s of [-1,1]){
   bands.push({x:x+s*1.58,y:blue?2.88:1.68,z,w:.018,h:blue?1.13:.96,d:22.41,color:blue?0xb1cede:0xc5c6c5});
   for(let k=-5;k<=5;k++){
    const zz=z+1.66*k;glass.push({x:x+s*1.6,y:2.9,z:zz,w:.04,h:.82,d:1.29,color:k%3?0x1e3039:0x314654});
    if(blue)for(const dy of [-.19,0,.19])bands.push({x:x+s*1.63,y:2.9+dy,z:zz,w:.025,h:.024,d:1.31,color:0x828e98});
   }
   for(const a of [-1,1]){
    gear.push({x:x+s*1.60,y:2.49,z:z+a*10,w:.05,h:2.47,d:1.06,color:blue?0x173253:0x782823},{x:x+s*1.64,y:2.95,z:z+a*10,w:.06,h:.94,d:.69,color:0x162631});
    for(const b of [-1,1])wheels.push({x:x+s*.87,y:.68,z:z+a*7.8+b*1.12});
   }
  }
 }
 const wheel=new THREE.CylinderGeometry(.5,.5,.19,18);wheel.rotateZ(Math.PI/2);
 batch(g,wheel,lit(0x36383a),wheels);batch(g,flatBox,lit(0xffffff),shells.concat(gear,bands,glass));
}
function station(scene,m){
 const g=new THREE.Group();scene.add(g);
 parked(g);const solids=[],lamps=[],signs=[],digits=[],walk=crowd(g,m);
 function block(x,y,z,w,h,d,color,arr=solids){arr.push({x,y,z,w,h,d,color});}
 const clock=canvas(256,90),clockMat=basic(0xffffff,{fog:false,map:tex(clock),side:THREE.DoubleSide});
 const boards=stops.map(([n,gu,hi])=>signMaterial(n.toUpperCase()+(n==='Ahmedabad'?' JUNCTION':''),gu,hi));
 const panel=new THREE.PlaneGeometry(1,1);
 function board(x,y,z,w,h,material,ry){return put(g,panel,material,x,y,z,w,h,1,ry);}
 for(const [pi,x] of [-17.5,-6,11,22.5].entries()){
  const num=canvas(128,128),ctx=num.getContext('2d');ctx.fillStyle='#124ea5';ctx.fillRect(0,0,128,128);ctx.fillStyle='white';ctx.font='bold 106px sans-serif';ctx.textAlign='center';ctx.fillText(String(pi+1),64,102);
  const number=basic(0xffffff,{fog:false,map:tex(num),side:THREE.DoubleSide});
  block(x,.33,0,6.8,.89,310,0x966859);block(x,.80,0,6.84,.10,310,0xbdb7ac);
  for(const s of [-1,1]){
   block(x+s*3.32,.827,0,.18,.08,310,0xf1ebd7);
   block(x+s*2.82,.859,0,.145,.014,310,0xe4b33b);
   for(let z=-154;z<155;z+=2)block(x+s*3.401,.386,z,.015,.74,.027,0x604944);
   block(x+s*3.15,5.25,-8,.14,.43,226,0xd6d6cb);
   block(x+s*2.85,4.99,-8,.1,.12,226,0x566471);
  }
  block(x,5.34,-8,6.42,.18,226,0xb5bfca);
  for(let z=-116;z<=100;z+=9){
   block(x,2.91,z,.24,4.14,.28,0x909b9f);block(x,1.22,z,.42,.74,.46,0x833f32);
   block(x,4.95,z,6.34,.18,.17,0x626e76);
   for(const s of [-1,1]){
    block(x+s*1.96,4.83,z,.17,.07,4.4,0xfff5dc,lamps);
    block(x+s*1.96,4.9,z,.24,.082,4.55,0x394957);
   }
   if((z+116)%27===0){
    block(x+.59,1.32,z+3,.56,.10,2.6,0x785142);block(x+.33,1.59,z+3,.09,.58,2.6,0x875c44);
    for(const s of [-1,1])block(x+.59,1.07,z+3+s,.38,.47,.10,0x384045);
    block(x+.96,1.13,z+5,.37,.56,.29,0x17677a);block(x+.96,1.54,z+5,.038,.29,.05,0x282831);
    for(const s of [-1,1]){board(x+1.53,4.23,z+s*.10,.69,.69,number,s>0?0:Math.PI);board(x-1.38,4.26,z+s*.11,1.39,.49,clockMat,s>0?0:Math.PI);}
    block(x,4.68,z,3.3,.045,.06,0x353d46);
   }
  }
  for(const dz of [-132,28,131]){
   for(const s of [-1,1]){signs.push(board(x+s*.05,2.95,dz,5.6,1.88,boards[0],s*Math.PI/2));block(x,2.37,dz+s*2.78,.10,3.05,.12,0x544a38);}
  }
 }
 for(let z=-151;z<=151;z+=4)block(2.5,.66,z,.085,1.62,.095,0x303940);
 for(const h of [.89,1.45])block(2.5,h,0,.12,.12,302,0x387099);
 block(2.5,8,-89,49,.39,3.5,0x657782);block(2.5,10.7,-89,49,.2,4,0x4679a1);
 for(let i=-21;i<27;i+=2)block(i,9.3,-87.4,.08,2.65,.09,0x63717d);
 for(const x of [-20,25]){block(x,4,-89,.5,8,.55,0x778088);for(let j=0;j<36;j++)block(x,8-j*.20,-89+j*.34,2.5,.21,.37,0x959795);}
 batch(g,flatBox,lit(0xffffff),solids);batch(g,flatBox,basic(0xffffff),lamps);
 let current=-1,stamp='';
 return (z,t,night)=>{
  const i=THREE.MathUtils.clamp(Math.round(z/LEG),0,stops.length-1);
  g.visible=Math.abs(z-i*LEG)<680;if(!g.visible)return;
  if(i!==current){current=i;g.position.z=i*LEG;signs.forEach(s=>s.material=boards[i]);}
  walk(t,z-i*LEG);
  const min=Math.floor(t/60)+(night?1236:496),str=String(Math.floor(min/60)%24).padStart(2,'0')+':'+String(min%60).padStart(2,'0');
  if(stamp!==str){stamp=str;const a=clock.getContext('2d');a.fillStyle='#120a0a';a.fillRect(0,0,256,90);a.font='bold 74px monospace';a.fillStyle='#ff4737';a.shadowBlur=9;a.shadowColor='red';a.fillText(str,15,70);clockMat.map.needsUpdate=true;}
 };
}
function signals(scene){
 const group=new THREE.Group();scene.add(group);
 const mast=lit(0x91989a),housing=basic(0x12171c),lens=new THREE.SphereGeometry(.13,12,8),poles=[];
 for(let i=0;i<5;i++){
  const root=new THREE.Group();group.add(root);put(root,flatBox,mast,0,1.74,0,.12,3.5,.12);put(root,flatBox,housing,0,3.51,0,.49,1.42,.27);
  const bulbs=[0xff3333,0xffbd20,0x28ff82].map((color,k)=>{put(root,flatBox,housing,0,3.27+k*.41,-.21,.39,.05,.29);const bulb=put(root,lens,basic(color,{fog:false}),0,3.09+k*.41,-.155);return bulb;});
  poles.push({root,bulbs});
 }
 return (z,next)=>{
  const leg=Math.max(0,Math.min(7,Math.floor((z+100)/LEG))),base=leg*LEG;
  const marks=[...[0,1,2,3,4,5,6,7].map(i=>[base+i*2000+40,2]),[base+LEG-1700,1],[base+LEG-650,1],[base+LEG+40,next>leg+1?2:0]];
  if(leg>0&&next===leg)marks[0][1]=0;
  let k=0;for(const [at,aspect] of marks)if(Math.abs(at-z)<420){
   const {root,bulbs}=poles[k++];root.visible=true;root.position.copy(point(at,-2.09));root.rotation.y=yawAt(at);
   bulbs.forEach((b,i)=>b.material.color.setHex(i===aspect?[0xff3030,0xffbd20,0x32ff86][i]:0x353736));
  }for(;k<poles.length;k++)poles[k].root.visible=false;
 };
}
function disposeChunk(g){g.traverse(o=>{if(o.geometry&&!shared.has(o.geometry))o.geometry.dispose();if(o.isInstancedMesh)o.dispose?.();});g.removeFromParent();}
export function buildWorld(scene){
 const m={terrain:basic(0xffffff,{map:noiseTexture('grass'),vertexColors:true,side:THREE.DoubleSide}),ballast:basic(0xffffff,{map:noiseTexture('ballast'),side:THREE.DoubleSide}),ties:basic(0xffffff,{map:tieTexture(),side:THREE.DoubleSide}),steel:basic(0x272a2b,{side:THREE.DoubleSide}),rust:basic(0x121213,{side:THREE.DoubleSide}),gantry:lit(0x7d898b),dark:basic(0x434a4b),wire:new THREE.LineBasicMaterial({color:0x414a50}),trunk:lit(0x745c43),crown:lit(0xffffff),bush:lit(0x74834c),facade:[0,1,2].map(i=>basic(0xffffff,{map:facadeTexture(i)})),roof:basic(0x83837c),road:basic(0x777976,{side:THREE.DoubleSide}),roadLine:basic(0xb8b8ac,{side:THREE.DoubleSide}),field:basic(0xffffff),platform:lit(0xc2bfb2),edge:basic(0xd8b540),canopy:lit(0x8d5440),bench:lit(0x7a5a40),people:lit(0xffffff)};
 const hub=station(scene,m),posts=signals(scene);
 const yard=new THREE.Group();scene.add(yard);sidings(yard,0,m);
 const chunks=new Map();let current=Infinity;const create=k=>{const z0=k*CHUNK,z1=z0+CHUNK,g=new THREE.Group();g.name='route-chunk-'+k;terrain(g,z0,z1,m);rails(g,z0,z1,m);overhead(g,z0,z1,m);landscape(g,z0,z1,m);scene.add(g);chunks.set(k,g);};
 function update(z,t=0,night=false,next=1){
 hub(z,t,night);posts(z,next);yard.position.z=Math.round(z/LEG)*LEG;yard.visible=Math.abs(z-yard.position.z)<830;
 const k=Math.floor(z/CHUNK);if(current===k){return;}current=k;for(let n=k-3;n<=k+3;n++)if(!chunks.has(n)&&n*CHUNK<END&&(n+1)*CHUNK>START)create(n);for(const [n,g] of chunks)if(Math.abs(n-k)>4){disposeChunk(g);chunks.delete(n);}}
 update(0);return update;
}
