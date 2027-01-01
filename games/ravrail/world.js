import * as THREE from 'three';
export const DEST=80467.2,START=-500,END=DEST+500,OTHER_TRACK=5.0,CHUNK=200;
// 50-mile fictionalized corridor; position values are in simulated meters.
export const SECTIONS=[
 {at:0,name:'Ahmedabad',type:'city',span:2600},
 {at:3900,name:'Maninagar outskirts',type:'city',span:1050},
 {at:16800,name:'Mahemdavad',type:'town',span:1250},
 {at:33000,name:'Nadiad',type:'city',span:1550},
 {at:50000,name:'Anand',type:'city',span:1800},
 {at:66500,name:'Vasad',type:'town',span:1300},
 {at:DEST,name:'Baroda (Vadodara)',type:'city',span:3500}
];
export function sectionAt(z){for(const s of SECTIONS)if(Math.abs(z-s.at)<s.span)return s;return {name:'Gujarat countryside',type:'rural'};}
const rand=n=>{const x=Math.sin(n*127.1+83.47)*43758.5453;return x-Math.floor(x);};
const smooth=(a,b,x)=>THREE.MathUtils.smoothstep(x,a,b);
function envelope(z){return smooth(350,1000,Math.abs(z))*smooth(350,1000,Math.abs(z-DEST));}
export function trackX(z){return (25*Math.sin(z/490)+10*Math.sin(z/203)+50*Math.sin(z/3200))*envelope(z);}
export function yawAt(z){return Math.atan((trackX(z+.5)-trackX(z-.5)));}
export function point(z,offset=0){const y=yawAt(z);return new THREE.Vector3(trackX(z)+Math.cos(y)*offset,0,z-Math.sin(y)*offset);}
function terrainHeight(x,z){const d=Math.abs(x-trackX(z)),t=smooth(30,95,d);return -.26+t*(.8*Math.sin(z/180+x/75)+.55*Math.sin(z/62-x/36));}
function basic(color,extra={}){return new THREE.MeshBasicMaterial({color,...extra});}
function lit(color){return new THREE.MeshLambertMaterial({color});}
function tex(canvas,repeat=false){const t=new THREE.CanvasTexture(canvas);t.colorSpace=THREE.SRGBColorSpace;if(repeat)t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=2;return t;}
function canvas(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c;}
function noiseTexture(kind){const c=canvas(128,128),g=c.getContext('2d'),grass=kind==='grass';g.fillStyle=grass?'#809461':'#77736a';g.fillRect(0,0,128,128);const palette=grass?['#607444','#82965b','#9da96c','#a8ae77','#748455']:['#555653','#73716b','#b0aca0','#98958a','#65645c'];for(let i=0;i<4500;i++){g.fillStyle=palette[Math.floor(rand(i*7)*5)];g.fillRect(rand(i*13)*128,rand(i*19)*128,grass?1:1+rand(i*23)*3,1+rand(i*29)*3);}return tex(c,true);}
function tieTexture(){const c=canvas(256,64),g=c.getContext('2d');g.fillStyle='#858178';g.fillRect(0,0,256,64);for(let i=0;i<6500;i++){g.fillStyle=['#77746b','#8e8b80','#b0aba0','#615f57'][Math.floor(rand(i*7+3)*4)];g.fillRect(rand(i*11+7)*256,rand(i*17+5)*64,3,2);}g.fillStyle='#504f49';g.fillRect(5,21,246,27);g.fillStyle='#a5a399';g.fillRect(5,17,246,24);g.fillStyle='#c2bfb4';g.fillRect(5,17,246,3);g.fillStyle='#858278';g.fillRect(5,38,246,3);return tex(c,true);}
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
function rails(group,z0,z1,m,others=[0,OTHER_TRACK]){strip(group,z0,z1,others,4.45,-.11,m.ballast);strip(group,z0,z1,others,3.3,.05,m.ties,.7);const railOffsets=others.flatMap(x=>[x-.85,x+.85]);strip(group,z0,z1,railOffsets,.22,.09,m.rust);strip(group,z0,z1,railOffsets,.13,.18,m.steel);}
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
function signMaterial(name,gujarati,hindi){const c=canvas(768,256),g=c.getContext('2d');g.fillStyle='#eac447';g.fillRect(0,0,768,256);g.strokeStyle='#252722';g.lineWidth=8;g.strokeRect(5,5,758,246);g.fillStyle='#202421';g.textAlign='center';g.textBaseline='middle';g.font='bold 42px sans-serif';g.fillText(gujarati,384,48);g.fillText(hindi,384,116);g.font='bold 54px sans-serif';g.fillText(name,384,199);return basic(0xffffff,{map:tex(c),side:THREE.DoubleSide});}
function station(scene,center,name,gujarati,hindi,m){const g=new THREE.Group();g.name=name;scene.add(g);const platform=[],edges=[],roof=[],columns=[],benches=[],poleshapes=[],heads=[],torsos=[],legs=[],baggage=[],seed=Math.round(center)+765;
 sidings(g,center,m);
 // Four physical platforms, two island platforms between the main tracks and sidings.
 const offsets=[-17.5,-6,11,22.5],stationSigns=signMaterial(name,gujarati,hindi);
 for(let pi=0;pi<offsets.length;pi++){const x=offsets[pi],q=point(center,x),len=310;
  platform.push({x:q.x,y:.29,z:q.z,w:5.8,h:.65,d:len});for(const side of [-1,1])edges.push({x:q.x+side*2.72,y:.629,z:q.z,w:.19,h:.042,d:len});
  roof.push({x:q.x,y:4.48,z:q.z,w:5.35,h:.22,d:228});roof.push({x:q.x,y:4.67,z:q.z,w:4.7,h:.20,d:228});for(let j=-6;j<=6;j++){columns.push({x:q.x+.65,y:2.61,z:q.z+j*17,w:.16,h:3.93,d:.16});}
  for(let j=-3;j<=3;j++)benches.push({x:q.x+.6,y:1.15,z:q.z+j*31,w:.48,h:.18,d:2.1});
  for(let j=0;j<22;j++){const n=seed+pi*713+j*37,z=q.z-133+rand(n)*266,xx=q.x+(rand(n+1)-.5)*3.5,h=.9+rand(n+8)*.23,skin=[0xb98964,0x996345,0xd2a77e,0x81573e][Math.floor(rand(n+16)*4)],shirt=[0x476a85,0xd1ad43,0xbb6d55,0xeee2c8,0x487d64,0x735e8c][Math.floor(rand(n+19)*6)];
   heads.push({x:xx,y:.63+1.48*h,z,w:.115*h,h:.145*h,d:.115*h,color:skin});torsos.push({x:xx,y:.63+1.03*h,z,w:.34*h,h:.64*h,d:.22*h,color:shirt});for(const side of [-1,1]){legs.push({x:xx+side*.087*h,y:.63+.36*h,z,w:.125*h,h:.65*h,d:.14*h,color:0x34434d});torsos.push({x:xx+side*.22*h,y:.63+1.04*h,z,w:.10*h,h:.47*h,d:.11*h,color:shirt});}if(j%4===0)baggage.push({x:xx+.4,y:.88,z,w:.32,h:.5,d:.25,color:0x694d3e});
  }
  for(const dz of [-108,108]){const sg=put(g,new THREE.PlaneGeometry(5.8,1.9),stationSigns,q.x,2.95,q.z+dz,1,1,1,Math.PI/2);sg.material.side=THREE.DoubleSide;for(const k of [-2.4,2.4])poleshapes.push({x:q.x,y:1.73,z:q.z+dz+k,w:.09,h:2.2,d:.09});}
 }
 batch(g,flatBox,m.platform,platform);batch(g,flatBox,m.edge,edges);batch(g,flatBox,m.canopy,roof);batch(g,flatBox,m.gantry,columns.concat(poleshapes));batch(g,flatBox,m.bench,benches);
 batch(g,headGeo,m.people,heads);batch(g,flatBox,m.people,torsos.concat(legs,baggage));
 // Footbridge over all four tracks, with approach stairs outside the electrified corridor.
 const z=center-110;put(g,flatBox,m.gantry,2.5,8.9,z,49,.48,3.4);put(g,flatBox,m.canopy,2.5,11.35,z,49,.25,4);const steps=[];for(const side of [-1,1]){put(g,flatBox,m.gantry,side*23+2.5,4.4,z,.6,8.8,.6);for(let i=0;i<11;i++)steps.push({x:side*25+2.5,y:8.65-i*.72,z:z+side*i*.7,w:3,h:.26,d:1.15});}batch(g,flatBox,m.platform,steps);
 g.visible=false;return g;
}
function disposeChunk(g){g.traverse(o=>{if(o.geometry&&!shared.has(o.geometry))o.geometry.dispose();if(o.isInstancedMesh)o.dispose?.();});g.removeFromParent();}
export function buildWorld(scene){
 const m={terrain:basic(0xffffff,{map:noiseTexture('grass'),vertexColors:true,side:THREE.DoubleSide}),ballast:basic(0xffffff,{map:noiseTexture('ballast'),side:THREE.DoubleSide}),ties:basic(0xffffff,{map:tieTexture(),side:THREE.DoubleSide}),steel:basic(0xb8bec0,{side:THREE.DoubleSide}),rust:basic(0x655c50,{side:THREE.DoubleSide}),gantry:lit(0x7d898b),dark:basic(0x434a4b),wire:new THREE.LineBasicMaterial({color:0x414a50}),trunk:lit(0x745c43),crown:lit(0xffffff),bush:lit(0x74834c),facade:[0,1,2].map(i=>basic(0xffffff,{map:facadeTexture(i)})),roof:basic(0x83837c),road:basic(0x777976,{side:THREE.DoubleSide}),roadLine:basic(0xb8b8ac,{side:THREE.DoubleSide}),field:basic(0xffffff),platform:lit(0xc2bfb2),edge:basic(0xd8b540),canopy:lit(0x8d5440),bench:lit(0x7a5a40),people:lit(0xffffff)};
 const stations=[station(scene,0,'AHMEDABAD JN','અમદાવાદ જં.','अहमदाबाद जं.',m),station(scene,DEST,'BARODA / VADODARA JN','વડોદરા જં.','वडोदरा जं.',m)];
 const chunks=new Map();let current=Infinity;const create=k=>{const z0=k*CHUNK,z1=z0+CHUNK,g=new THREE.Group();g.name='route-chunk-'+k;terrain(g,z0,z1,m);rails(g,z0,z1,m);overhead(g,z0,z1,m);landscape(g,z0,z1,m);scene.add(g);chunks.set(k,g);};
 function update(z){const k=Math.floor(z/CHUNK);if(current===k){return;}current=k;for(let n=k-3;n<=k+3;n++)if(!chunks.has(n)&&n*CHUNK<END&&(n+1)*CHUNK>START)create(n);for(const [n,g] of chunks)if(Math.abs(n-k)>4){disposeChunk(g);chunks.delete(n);}stations[0].visible=Math.abs(z)<650;stations[1].visible=Math.abs(z-DEST)<650;}
 update(0);return update;
}
