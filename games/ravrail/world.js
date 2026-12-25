import * as THREE from 'three';
export const START=-190,END=3100,DEST=2500;
const rand=n=>{const x=Math.sin(n*127.1+83.47)*43758.5453;return x-Math.floor(x);};
export function trackX(z){return 35*Math.sin(z/355)+16*Math.sin(z/138);}
export function yawAt(z){return Math.atan(35/355*Math.cos(z/355)+16/138*Math.cos(z/138));}
export function point(z,offset=0){const y=yawAt(z);return new THREE.Vector3(trackX(z)+Math.cos(y)*offset,0,z-Math.sin(y)*offset);}
function terrainHeight(x,z){const d=Math.abs(x-trackX(z)),t=THREE.MathUtils.smoothstep(d,11,65);return -.28+t*(1.5*Math.sin(z/170+x/67)+.9*Math.sin(z/62-x/36)+Math.max(0,d-35)*.042);}
// Use inexpensive diffuse lighting on background objects; only polished rails need specular.
const mat=(color,roughness=1,metalness=0)=>metalness>.45?new THREE.MeshPhongMaterial({color,shininess:Math.max(8,(1-roughness)*65),specular:0x777777}):new THREE.MeshLambertMaterial({color});
function canvasTexture(kind){const c=document.createElement('canvas');c.width=c.height=128;const a=c.getContext('2d');a.fillStyle=kind==='ballast'?'#6f6e60':'#66834b';a.fillRect(0,0,128,128);for(let i=0;i<3800;i++){const q=rand(i*7+11),s=1+rand(i*13+25)*3,x=rand(i*2+3)*128,y=rand(i*5+41)*128;if(kind==='ballast'){a.fillStyle=['#454647','#5c5d59','#969184','#b0aaa0','#77776a'][Math.floor(q*5)];a.fillRect(x,y,s,s*.75);}else{a.fillStyle=['#415d31','#6e884e','#8d9b61','#a8a96d','#536c39'][Math.floor(q*5)];a.fillRect(x,y,1,s);}}const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=1;return t;}
function strip(scene,width,height,offset,material,repeat=3){
 for(let start=START;start<END;start+=120){
  const end=Math.min(END,start+120),n=Math.ceil((end-start)/3),pos=[],norm=[],uv=[],idx=[];
  for(let i=0;i<=n;i++){const z=start+(end-start)*i/n;for(const side of [-1,1]){const p=point(z,offset+side*width/2);pos.push(p.x,height,p.z);norm.push(0,1,0);uv.push((side+1)*.5,z/repeat);}if(i<n){const a=i*2;idx.push(a,a+2,a+1,a+1,a+2,a+3);}}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(norm,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeBoundingSphere();const m=new THREE.Mesh(g,material);m.userData.chunkCenter=(start+end)/2;scene.add(m);
 }
}
function meshBox(parent,w,h,d,material,x,y,z){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;}
function instance(scene,geometry,material,transforms,shadow=false){
 // Spatial chunks allow WebGL to skip scenery outside the camera frustum.
 const chunks=new Map(),o=new THREE.Object3D();
 for(const v of transforms){const k=Math.floor(v.z/180),a=chunks.get(k)||[];a.push(v);chunks.set(k,a);}
 for(const list of chunks.values()){
  const m=new THREE.InstancedMesh(geometry,material,list.length);
  list.forEach((v,i)=>{o.position.set(v.x,v.y,v.z);o.rotation.set(v.rx||0,v.ry||0,v.rz||0);o.scale.set(v.sx??1,v.sy??1,v.sz??1);o.updateMatrix();m.setMatrixAt(i,o.matrix);});
  m.instanceMatrix.needsUpdate=true;m.castShadow=shadow;m.receiveShadow=true;m.computeBoundingSphere();m.userData.chunkCenter=m.boundingSphere.center.z;scene.add(m);
 }
}
function terrain(scene){
 const material=new THREE.MeshBasicMaterial({map:canvasTexture('grass'),vertexColors:true,side:THREE.DoubleSide});
 const cols=48,start=START-150,end=END+190,c=new THREE.Color();
 for(let z0=start;z0<end;z0+=160){const z1=Math.min(end,z0+160),rows=Math.ceil((z1-z0)/28),pos=[],uv=[],col=[],idx=[];
  for(let iz=0;iz<=rows;iz++){const z=z0+(z1-z0)*iz/rows;for(let ix=0;ix<=cols;ix++){const x=-370+740*ix/cols,y=terrainHeight(x,z);pos.push(x,y,z);uv.push(x/8,z/8);const t=.42+rand(ix*29+Math.round(z)*3)*.14;c.setHSL(.23+t*.05,.29,.42+t*.15);col.push(c.r,c.g,c.b);if(iz<rows&&ix<cols){const j=iz*(cols+1)+ix;idx.push(j,j+cols+1,j+1,j+1,j+cols+1,j+cols+2);}}}
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geo.setAttribute('color',new THREE.Float32BufferAttribute(col,3));geo.setIndex(idx);geo.computeBoundingSphere();const m=new THREE.Mesh(geo,material);m.userData.chunkCenter=(z0+z1)/2;scene.add(m);
 }
}
function rails(scene){
 const ballast=new THREE.MeshBasicMaterial({map:canvasTexture('ballast'),side:THREE.DoubleSide});strip(scene,5.4,-.12,0,ballast);
 const c=document.createElement('canvas');c.width=256;c.height=64;const g=c.getContext('2d');
 // Each tile represents one sleeper spaced every 70 cm with ballast visible between sleepers.
 for(let i=0;i<10000;i++){const x=rand(i*11+7)*256,y=rand(i*17+5)*64;g.fillStyle=['#77746b','#8e8b80','#b0aba0','#615f57'][Math.floor(rand(i*7+3)*4)];g.fillRect(x,y,3,2);}
 g.fillStyle='#504f49';g.fillRect(5,21,246,27);g.fillStyle='#a5a399';g.fillRect(5,17,246,24);g.fillStyle='#c2bfb4';g.fillRect(5,17,246,3);g.fillStyle='#858278';g.fillRect(5,38,246,3);
 for(let i=0;i<800;i++){g.fillStyle=i%2?'#ffffff15':'#00000012';g.fillRect(6+rand(i*13)*244,18+rand(i*17)*19,2,1);}
 const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;tex.wrapT=THREE.RepeatWrapping;tex.minFilter=THREE.LinearMipmapLinearFilter;tex.anisotropy=1;
 strip(scene,3.25,.05,0,new THREE.MeshBasicMaterial({map:tex,side:THREE.DoubleSide}),.70);
 const steel=new THREE.MeshBasicMaterial({color:0xb4b8b9}),rust=new THREE.MeshBasicMaterial({color:0x62564c});
 for(const side of [-1,1]){strip(scene,.23,.09,side*.85,rust);strip(scene,.14,.18,side*.85,steel);}
}
function overhead(scene){const steel=mat(0x6c7b7e,.65,.4),dark=mat(0x343c3e,.76,.4),posts=[],cross=[],arms=[],pins=[];const segments=[];const addLine=(a,b)=>segments.push(...a,...b);for(let z=START+15;z<=END;z+=48){const p=point(z,-4.75),r=point(z),y=yawAt(z);posts.push({x:p.x,y:3.4,z:p.z,ry:y});cross.push({x:(p.x+r.x)/2,y:6.65,z:(p.z+r.z)/2,ry:y});for(let j=0;j<5;j++)pins.push({x:p.x,y:.55+j*1.28,z:p.z,ry:y});const nxt=point(Math.min(z+48,END));addLine([r.x,6.16,r.z],[nxt.x,6.16,nxt.z]);addLine([r.x,6.72,r.z],[nxt.x,6.72,nxt.z]);addLine([p.x,6.46,p.z],[r.x,6.16,r.z]);for(let i=0;i<=6;i++){const t=i/6,xx=r.x+(nxt.x-r.x)*t,zz=r.z+(nxt.z-r.z)*t;addLine([xx,6.16,zz],[xx,6.72,zz]);}}
instance(scene,new THREE.BoxGeometry(.21,6.8,.24),steel,posts);instance(scene,new THREE.BoxGeometry(4.85,.11,.12),steel,cross);instance(scene,new THREE.BoxGeometry(.55,.12,.32),dark,pins);const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(segments,3));scene.add(new THREE.LineSegments(g,new THREE.LineBasicMaterial({color:0x3b4143,transparent:true,opacity:.9})));
}
function plants(scene){const trunk=[],crown=[],leaves=[],bush=[];for(let i=0;i<650;i++){const z=START+rand(i*17+5)*(END-START),side=rand(i*3+8)>.5?1:-1,d=17+rand(i*13+1)*250,x=trackX(z)+side*d,y=terrainHeight(x,z),s=.7+rand(i*9+2)*1.6;if(i%3===0){trunk.push({x,y:y+1.65*s,z,sx:s,sy:s,sz:s});crown.push({x,y:y+4*s,z,sx:s,sy:s,sz:s});leaves.push({x:x+.8*s,y:y+3.5*s,z:z+.45*s,sx:s,sy:s,sz:s});}else bush.push({x,y:y+.25*s,z,sx:s,sy:s*.65,sz:s});}instance(scene,new THREE.CylinderGeometry(.12,.24,3.3,6),mat(0x685b42),trunk);instance(scene,new THREE.IcosahedronGeometry(2.1,0),mat(0x385437),crown);instance(scene,new THREE.IcosahedronGeometry(1.6,0),mat(0x627c44),leaves);instance(scene,new THREE.IcosahedronGeometry(.55,0),mat(0x617747),bush);}
function station(scene,z,name,side){const p=point(z,side*7.1),g=new THREE.Group();g.position.copy(p);g.rotation.y=yawAt(z);scene.add(g);const concrete=mat(0xb7b6a9),red=mat(0x9a4c3c),blue=mat(0x436e84),steel=mat(0x556468);meshBox(g,5.8,.65,155,concrete,0,.18,0);meshBox(g,.28,.055,155,mat(0xd1a24c),-side*2.68,.54,0);for(let j=-4;j<=4;j++)meshBox(g,.19,3.5,.19,steel,.95,2.18,j*16);meshBox(g,4.9,.19,143,blue,.6,4.1,0);meshBox(g,4.9,.16,143,red,.6,4.25,0);for(let j of [-2,1]){meshBox(g,.35,.5,2.7,steel,1,.85,j*22);meshBox(g,.35,.19,2.7,mat(0x967b57),1,1.18,j*22);}
const canvas=document.createElement('canvas');canvas.width=512;canvas.height=128;const c=canvas.getContext('2d');c.fillStyle='#e6b83f';c.fillRect(0,0,512,128);c.fillStyle='#272725';c.textAlign='center';c.font='bold 48px system-ui';c.fillText(name,256,82);const t=new THREE.CanvasTexture(canvas);t.colorSpace=THREE.SRGBColorSpace;const board=new THREE.Mesh(new THREE.PlaneGeometry(7,1.35),new THREE.MeshBasicMaterial({map:t,side:THREE.DoubleSide}));board.rotation.y=-side*Math.PI/2;board.position.set(-side*2.1,2.65,-40);g.add(board);for(const j of [-1,1])meshBox(g,.10,2.5,.12,steel,-side*2.1,1.35,-40+j*3);}
function signals(scene){for(let z of [130,1100,2200,2475]){const p=point(z,-3.4),g=new THREE.Group();g.position.copy(p);g.rotation.y=yawAt(z);scene.add(g);const m=mat(0x62686a),b=mat(0x24292c);meshBox(g,.11,3.8,.13,m,0,1.9,0);meshBox(g,.40,.92,.28,b,0,3.75,0);for(let i=0;i<3;i++){const lamp=new THREE.Mesh(new THREE.SphereGeometry(.105,12,8),new THREE.MeshBasicMaterial({color:i===(z===2475?1:2)?(z===2475?0xffc343:0x64e955):0x263330}));lamp.position.set(0,3.45+i*.3,-.16);g.add(lamp);}}}
export function buildWorld(scene){terrain(scene);rails(scene);overhead(scene);plants(scene);station(scene,-39,'GREEN VALLEY',1);station(scene,DEST-42,'PINE GROVE',-1);signals(scene);const chunks=scene.children.filter(m=>m.userData.chunkCenter!==undefined);let last=Infinity;return function updateScenery(z,range=380){if(Math.abs(z-last)<12)return;last=z;for(const m of chunks)m.visible=Math.abs(m.userData.chunkCenter-z)<range+110;};}
