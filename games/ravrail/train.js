import * as THREE from 'three';
// Batch static parts by material into one indexed mesh per moving group.
// Keep independently animated bogies, wheels and pantographs separate.
const fastPaints=new Map();
function batchedMaterial(m){
 if(!m.isMeshPhongMaterial||m.map)return m;
 const k='baked';
 if(!fastPaints.has(k))fastPaints.set(k,new THREE.MeshBasicMaterial({color:0xffffff,vertexColors:true,side:THREE.DoubleSide}));
 return fastPaints.get(k);
}
function batchStatic(root, keep=new Set()){
 root.updateMatrixWorld(true);
 const inverse=root.matrixWorld.clone().invert(),groups=new Map();
 function visit(node){
  if(keep.has(node))return;
  if(node.isMesh && !Array.isArray(node.material) && !node.material.transparent){
   const m=batchedMaterial(node.material), list=groups.get(m)||[];
   list.push(node);groups.set(m,list);
  }
  for(const child of [...node.children])visit(child);
 }
 for(const child of [...root.children])visit(child);
 for(const [material,meshes] of groups){
  if(meshes.length<2 && !material.vertexColors)continue;
  let vertices=0,indices=0;
  for(const m of meshes){vertices+=m.geometry.attributes.position.count;indices+=m.geometry.index?.count??m.geometry.attributes.position.count;}
  const pos=new Float32Array(vertices*3),norm=new Float32Array(vertices*3),uv=new Float32Array(vertices*2),colors=material.vertexColors?new Float32Array(vertices*3):null,index=new (vertices>65535?Uint32Array:Uint16Array)(indices);
  let v=0,k=0;const vec=new THREE.Vector3(),n=new THREE.Vector3(),matrix=new THREE.Matrix4(),normalMatrix=new THREE.Matrix3();
  for(const m of meshes){
   const geo=m.geometry,a=geo.attributes.position,b=geo.attributes.normal,c=geo.attributes.uv;
   matrix.multiplyMatrices(inverse,m.matrixWorld);normalMatrix.getNormalMatrix(matrix);
   for(let i=0;i<a.count;i++){
    vec.fromBufferAttribute(a,i).applyMatrix4(matrix).toArray(pos,(v+i)*3);
    if(b)n.fromBufferAttribute(b,i).applyNormalMatrix(normalMatrix).toArray(norm,(v+i)*3);
    if(c){uv[(v+i)*2]=c.getX(i);uv[(v+i)*2+1]=c.getY(i);}if(colors){const tint=m.material.color;const light=.72+.42*Math.max(0,n.y)+.15*Math.abs(n.x)+.08*Math.abs(n.z);const gloss=m.material.shininess>=46?Math.pow(Math.max(0,n.y),6)*.03:0;colors[(v+i)*3]=tint.r*light+gloss;colors[(v+i)*3+1]=tint.g*light+gloss;colors[(v+i)*3+2]=tint.b*light+gloss;}
   }
   for(let i=0;i<(geo.index?.count??a.count);i++)index[k++]=v+(geo.index?geo.index.getX(i):i);
   v+=a.count;m.removeFromParent();
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.BufferAttribute(pos,3));geo.setAttribute('normal',new THREE.BufferAttribute(norm,3));geo.setAttribute('uv',new THREE.BufferAttribute(uv,2));if(colors)geo.setAttribute('color',new THREE.BufferAttribute(colors,3));geo.setIndex(new THREE.BufferAttribute(index,1));geo.computeBoundingSphere();
  const mesh=new THREE.Mesh(geo,material);mesh.castShadow=meshes.some(m=>m.castShadow);mesh.receiveShadow=true;root.add(mesh);
 }
}
export const CAR_LENGTH=23.0, CAR_SPACING=23.5;
const paint=(color,roughness=.45,metalness=.25)=>new THREE.MeshPhongMaterial({color,shininess:Math.max(4,(1-roughness)*78),specular:new THREE.Color().setScalar(.10+metalness*.24)});
const orange=paint(0xda631d,.24,.32), charcoal=paint(0x484b4e,.35,.35), roof=paint(0x8c9497,.35,.55), black=paint(0x182028,.66,.25), metal=paint(0x74818a,.34,.72), silver=paint(0xc4ccd0,.25,.65), glass=paint(0x324b55,.12,.62), rubber=paint(0x151a1c,.85,.1), seat=paint(0x204547,.8,.0);
const grayBody=paint(0x686d6d,.37,.36), darkGray=paint(0x494c4c,.42,.35), sill=paint(0x3b3e3e,.61,.18), gasket=paint(0x202426,.62,.05), windowTrim=paint(0x9da8ac,.28,.58);
const cabGlass=new THREE.MeshStandardMaterial({color:0x9cb9c1,transparent:true,opacity:.13,roughness:.12,metalness:.05,side:THREE.DoubleSide,depthWrite:false});
const lamps=new THREE.MeshLambertMaterial({color:0xfff9d8,emissive:0xffeec0,emissiveIntensity:2.8});
const tail=new THREE.MeshLambertMaterial({color:0xa61e21,emissive:0xff2920,emissiveIntensity:.9});
const boxCache=new Map();
function box(parent,w,h,d,mat,x=0,y=0,z=0){const k=[w,h,d].join(',');if(!boxCache.has(k))boxCache.set(k,new THREE.BoxGeometry(w,h,d));const m=new THREE.Mesh(boxCache.get(k),mat);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;}
function rod(parent,a,b,r,mat){const v1=new THREE.Vector3(...a),v2=new THREE.Vector3(...b),dist=v1.distanceTo(v2);const m=new THREE.Mesh(new THREE.CylinderGeometry(r,r,dist,6),mat);m.position.copy(v1.add(v2).multiplyScalar(.5));m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),v2.sub(new THREE.Vector3(...a)).normalize());parent.add(m);return m;}
function cylinder(parent,r,h,mat,x,y,z,axis='x',radial=12){const m=new THREE.Mesh(new THREE.CylinderGeometry(r,r,h,radial),mat);if(axis==='x')m.rotation.z=Math.PI/2;if(axis==='z')m.rotation.x=Math.PI/2;m.position.set(x,y,z);m.castShadow=true;parent.add(m);return m;}
// Loft a rounded, tapered body in the longitudinal direction. Each section is
// z, half width, lower edge, roof edge. The ring has a rounded shoulder and skirt.
const profile=[[-.76,0],[-.96,.12],[-1,.33],[-1,.70],[-.91,.85],[-.64,.97],[-.28,1],[.28,1],[.64,.97],[.91,.85],[1,.70],[1,.33],[.96,.12],[.76,0]];
function loft(parent,sections,material){
  const pos=[],idx=[],n=profile.length;
  for(const [z,w,b,t] of sections)for(const [x,y] of profile)pos.push(x*w,b+y*(t-b),z);
  for(let j=0;j<sections.length-1;j++)for(let i=0;i<n;i++){let a=j*n+i,b=j*n+(i+1)%n,c=(j+1)*n+i,d=(j+1)*n+(i+1)%n;idx.push(a,c,b,b,c,d);}
  // End caps have their own vertices to retain the flat end face.
  for(const [j,rev] of [[0,true],[sections.length-1,false]]){const [z,w,b,t]=sections[j],first=pos.length/3;pos.push(0,(b+t)/2,z);for(let i=0;i<n;i++){const [x,y]=profile[i];pos.push(x*w,b+y*(t-b),z);}for(let i=0;i<n;i++){const a=first+1+i,b=first+1+(i+1)%n;idx.push(first,rev?b:a,rev?a:b);}}
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geo.setIndex(idx);geo.computeVertexNormals();const mesh=new THREE.Mesh(geo,material);mesh.material.side=THREE.DoubleSide;mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;
}
function patch(parent,vertices,material){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(vertices.flat(),3));g.setIndex([0,1,2,0,2,3]);g.computeVertexNormals();const m=new THREE.Mesh(g,material);m.material.side=THREE.DoubleSide;parent.add(m);return m;}
function labelTexture(text,bg,fg){const c=document.createElement('canvas');c.width=512;c.height=128;const a=c.getContext('2d');a.fillStyle=bg;a.fillRect(0,0,512,128);a.fillStyle=fg;a.font='bold 47px system-ui';a.textAlign='center';a.textBaseline='middle';a.fillText(text,256,64);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;}
let badgeMaterial;
function badge(parent,text,side,z,y=2.3,w=3.1){badgeMaterial??=new THREE.MeshBasicMaterial({map:labelTexture(text,'#343a40','#f6eee3'),side:THREE.DoubleSide});const m=new THREE.Mesh(new THREE.PlaneGeometry(w,.48),badgeMaterial);m.rotation.y=side*Math.PI/2;m.position.set(side*1.633,y,z);parent.add(m);}
function bogie(parent,z){
 const g=new THREE.Group();g.position.z=z;parent.add(g);
 const wheels=[],steel=paint(0x777b7e),rim=paint(0xb4b6b6),hub=paint(0x575858),shade=paint(0x262628);
 box(g,1.55,.19,3.13,shade,0,.99,0);
 for(const a of [-1.10,1.10]){
  const spin=new THREE.Group();spin.position.set(0,.68,a);g.add(spin);wheels.push(spin);
  cylinder(spin,.088,1.93,shade,0,0,0);
  for(const s of [-1,1]){
   cylinder(spin,.5,.15,steel,s*.85,0,0,'x',32);
   cylinder(spin,.522,.033,shade,s*.773,0,0,'x',32);
   cylinder(spin,.467,.025,rim,s*.93,0,0,'x',32);
   cylinder(spin,.435,.031,hub,s*.935,0,0,'x',32);
   cylinder(spin,.335,.035,shade,s*.942,0,0,'x',24);
   cylinder(spin,.299,.038,steel,s*.947,0,0,'x',24);
   for(let k=0;k<6;k++){let t=k*Math.PI/3;box(spin,.022,.04,.04,shade,s*.975,.242*Math.sin(t),.242*Math.cos(t));}
   cylinder(g,.159,.30,hub,s*1.07,.68,a,'x',18);cylinder(g,.125,.035,metal,s*1.235,.68,a,'x',16);
   box(g,.15,.08,.44,hub,s*1.135,.832,a);
   for(let k=0;k<5;k++)cylinder(g,.128,.029,k%2?steel:rim,s*1.14,.88+k*.058,a,'y',12);
   rod(g,[s*1.19,.72,a*.76],[s*1.19,1.095,a*.58],.043,steel);
   rod(g,[s*1.13,.68,a],[s*1.13,.87,0],.06,hub);
  }
  batchStatic(spin);
 }
 for(const s of [-1,1]){box(g,.17,.159,3.26,hub,s*1.15,1.125,0);cylinder(g,.19,.11,shade,s*1.16,.89,0);cylinder(g,.13,.13,steel,s*1.18,.89,0);}
 batchStatic(g,new Set(wheels));return {g,wheels};
}
function underframe(g,isCab){box(g,2.55,.36,21.4,black,0,1.1,0);for(let i=-2;i<=2;i++){box(g,1.9,.38,1.8,i%2?roof:black,0,.88,i*1.9);for(const side of [-1,1]){for(let j=0;j<5;j++)box(g,.025,.25,.05,metal,side*.97,.91,i*1.9-.65+j*.27);}}for(const z of (isCab?[-11.35]:[-11.35,11.35]))box(g,1.0,.33,.65,rubber,0,.81,z);}
function roofEquipment(g,powered){for(const z of [-5.5,3.7]){box(g,1.9,.23,2.3,roof,0,4.39,z);for(let i=0;i<7;i++)box(g,1.62,.035,.12,black,0,4.53,z-.87+i*.29);}let panto=null;if(powered){for(const x of [-.58,.58]){cylinder(g,.13,.22,silver,x,4.45,-2.4,'y');for(let i=0;i<3;i++)cylinder(g,.16,.025,black,x,4.4+i*.06,-2.4,'y');}box(g,1.65,.13,1.12,black,0,4.48,-2.4);panto=new THREE.Group();panto.position.set(0,4.53,-2.4);g.add(panto);}return panto;}
export function posePantograph(panto,raised){if(!panto)return;const state=raised?'up':'down';if(panto.userData.pose===state)return;panto.userData.pose=state;while(panto.children.length){const m=panto.children[0];panto.remove(m);m.geometry?.dispose();}const h=raised?1.65:.18;for(let s of [-1,1]){const x=s*.42;rod(panto,[x,0,-.39],[x,h*.52,.52],.045,metal);rod(panto,[x,h*.52,.52],[x,h,-.22],.047,metal);}rod(panto,[-.85,h,-.22],[.85,h,-.22],.045,black);batchStatic(panto);}
function curveSection(keys,z){
 let i=0;while(i<keys.length-2&&z>keys[i+1][0])i++;
 const a=keys[i],b=keys[i+1],t=Math.max(0,Math.min(1,(z-a[0])/(b[0]-a[0]))),prev=keys[Math.max(0,i-1)],next=keys[Math.min(keys.length-1,i+2)],span=b[0]-a[0];
 return [z,...[1,2,3].map(k=>{let m0=(b[k]-prev[k])/(b[0]-prev[0]||1)*span,m1=(next[k]-a[k])/(next[0]-a[0]||1)*span;const v=(2*t*t*t-3*t*t+1)*a[k]+(t*t*t-2*t*t+t)*m0+(-2*t*t*t+3*t*t)*b[k]+(t*t*t-t*t)*m1;return Math.max(Math.min(a[k],b[k]),Math.min(Math.max(a[k],b[k]),v));})];
}
function rows(keys,from,to,n=30){return Array.from({length:n+1},(_,i)=>curveSection(keys,from+(to-from)*i/n));}
// Original streamlined EMU shell. Dimensions are illustrative, not manufacturer CAD.
// Horizontal sections follow the car's rolled shoulders and the nose's complex taper.
const halfProfile=[[0,0],[.55,0],[.76,.008],[.88,.025],[.956,.068],[.991,.124],[1,.19],[1,.40],[1,.62],[.995,.70],[.98,.77],[.945,.83],[.89,.89],[.80,.938],[.66,.974],[.48,.991],[.25,.998],[0,1]];
const bodyStart=-11.18, noseStart=7.58;
const skins=new Map();
function noise(x,y){let n=Math.imul(x+173,374761393)+Math.imul(y+29,668265263);n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295;}
function textureCanvas(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c;}
function reflectionCube(){
 const faces=[];for(let face=0;face<6;face++){
  const c=textureCanvas(128,128),a=c.getContext('2d');
  const grad=a.createLinearGradient(0,0,0,128);grad.addColorStop(0,'#7ca4c6');grad.addColorStop(.35,'#d1deea');grad.addColorStop(.49,'#b8c9ce');grad.addColorStop(.53,'#64776b');grad.addColorStop(.73,'#7e8068');grad.addColorStop(1,'#3e443c');a.fillStyle=face===2?'#b2cce4':face===3?'#57584c':grad;a.fillRect(0,0,128,128);
  if(face!==2&&face!==3){for(let i=0;i<10;i++){const h=6+noise(i,face)*26,x=i*15;a.fillStyle=i%2?'#90999c':'#777e7d';a.fillRect(x,65-h,12,h);a.fillStyle='#434d53';for(let j=0;j<h-4;j+=5)a.fillRect(x+2,67-h+j,8,1);}a.strokeStyle='#d9dce0';a.lineWidth=1;a.beginPath();a.moveTo(0,38);a.lineTo(128,52);a.stroke();}
  faces.push(c);
 }
 const cube=new THREE.CubeTexture(faces);cube.colorSpace=THREE.SRGBColorSpace;cube.needsUpdate=true;return cube;
}
let shellEnv;
function surfaceMaterial(canvas,reflectivity=.17){
 const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=4;
 shellEnv??=reflectionCube();
 return new THREE.MeshBasicMaterial({map,vertexColors:true,envMap:shellEnv,combine:THREE.MixOperation,reflectivity,side:THREE.DoubleSide});
}
function windowReflection(a,x,y,w,h,seed){
 const grad=a.createLinearGradient(0,y,0,y+h);
 grad.addColorStop(0,'#374a54');grad.addColorStop(.15,'#61747b');grad.addColorStop(.39,'#34474e');grad.addColorStop(.48,'#223238');grad.addColorStop(.68,'#364341');grad.addColorStop(1,'#17272c');
 a.fillStyle=grad;a.fillRect(x,y,w,h);
 a.save();a.beginPath();a.rect(x,y,w,h);a.clip();
 // Subdued interior seats and reflections of the surrounding railway landscape.
 for(let k=0;k<Math.ceil(w/22);k++){const xx=x+k*22+noise(k,seed)*5,hh=h*(.25+noise(k+17,seed)*.24);a.fillStyle='rgba(8,17,20,.48)';a.beginPath();a.roundRect(xx,y+h-hh,12,hh+4,4);a.fill();}
 for(let k=0;k<Math.ceil(w/32);k++){const xx=x+k*32+noise(k+8,seed)*11,hh=h*(.18+noise(k+19,seed)*.31);a.fillStyle='rgba(156,177,181,.16)';a.fillRect(xx,y+h*.54-hh,22,hh);a.fillStyle='rgba(25,35,40,.23)';for(let j=0;j<hh;j+=8)a.fillRect(xx+3,y+h*.54-hh+j,16,2);}
 a.strokeStyle='rgba(193,211,220,.27)';a.lineWidth=1.5;a.beginPath();a.moveTo(x,y+h*.21);a.lineTo(x+w,y+h*.37);a.moveTo(x,y+h*.32);a.lineTo(x+w,y+h*.48);a.stroke();
 a.fillStyle='rgba(215,232,241,.08)';a.beginPath();a.moveTo(x+w*.15,y);a.lineTo(x+w*.25,y);a.lineTo(x+w*.04,y+h);a.lineTo(x,y+h);a.closePath();a.fill();
 a.restore();
}
function bodySkin(isCab,side){
 const key='body:'+isCab+':'+side;if(skins.has(key))return skins.get(key);
 const end=isCab?noseStart:11.18,L=end-bodyStart,W=2048,H=384,c=textureCanvas(W,H),a=c.getContext('2d');
 const X=z=>(side<0?z-bodyStart:end-z)/L*W,Y=y=>H*(1-y);
 function rect(z,y,w,h,color){const x0=X(z-w/2),x1=X(z+w/2);a.fillStyle=color;a.fillRect(Math.min(x0,x1),Y(y+h/2),Math.abs(x1-x0),H*h);}
 const coat=a.createLinearGradient(0,0,0,H);for(const [p,v] of [[0,'#727b7f'],[.045,'#899195'],[.11,'#ad4d22'],[.15,'#e77533'],[.20,'#f99755'],[.245,'#d75c21'],[.29,'#42484a'],[.64,'#4b4d4b'],[.74,'#e45d24'],[.81,'#65645e'],[.92,'#444644'],[1,'#272e30']])coat.addColorStop(p,v);
 a.fillStyle=coat;a.fillRect(0,0,W,H);
 const lower=a.createLinearGradient(0,H*.72,0,H);lower.addColorStop(0,'#e0e4e5');lower.addColorStop(.55,'#b8c2c9');lower.addColorStop(1,'#84929c');
 a.fillStyle=lower;a.fillRect(0,H*.765,W,H*.235);
 rect((end+bodyStart)/2,.303,L,.138,'#ef732f');
 if(isCab){a.fillStyle='#ea702f';a.fillRect(Math.min(X(7.4),X(7.58)),0,Math.abs(X(7.4)-X(7.58)),H*.765);}
 
 // Continuous flush glazing with no oversized silver frames.
 rect((end+bodyStart)/2,.545,L,.31,'#252c2e');
 const windowEnd=isCab?4.60:9.10;
 for(let z=-8.12;z<=windowEnd;z+=1.72){
  const w=1.62,xx=Math.min(X(z-w/2),X(z+w/2)),ww=Math.abs(X(z+w/2)-X(z-w/2)),yy=Y(.685),hh=H*.27;
  a.fillStyle='#121b1f';a.fillRect(xx-1,yy-2,ww+2,hh+4);a.fillStyle='#10202b';a.fillRect(xx,yy,ww,hh);a.fillStyle='rgba(174,191,194,.36)';a.fillRect(xx+2,yy+1,ww-4,1);
 }
 for(const z of [-9.75,isCab?5.83:9.78]){
  const xx=Math.min(X(z-.51),X(z+.51)),ww=Math.abs(X(z+.51)-X(z-.51)),yy=Y(.77),hh=H*.69;
  a.fillStyle='#272d30';a.fillRect(xx-2,yy-1,ww+4,hh+2);
  const d=a.createLinearGradient(xx,0,xx+ww,0);d.addColorStop(0,'#8b3d1c');d.addColorStop(.07,'#db6628');d.addColorStop(.5,'#e37335');d.addColorStop(.94,'#cd561f');d.addColorStop(1,'#633321');a.fillStyle=d;a.fillRect(xx,yy,ww,hh);a.fillStyle='#242b2f';a.fillRect(xx+ww*.2,yy+hh*.06,ww*.6,hh*.54);windowReflection(a,xx+ww*.23,yy+hh*.08,ww*.54,hh*.50,Math.round(z*31));a.fillStyle='#b5b5ad';a.fillRect(xx+ww*.80,yy+hh*.57,2,hh*.1);
  a.fillStyle='#b2ada1';a.fillRect(xx,yy+hh-3,ww,2);
 }
 if(isCab){
  const xx=Math.min(X(6.50),X(7.58)),ww=Math.abs(X(6.50)-X(7.58));a.fillStyle='#252d31';a.fillRect(xx,Y(.73),ww,H*.30);windowReflection(a,xx+3,Y(.715),ww-5,H*.27,71);
 }
 // Panel seams, car numbers, destination display, fine service panels.
 for(let z=-10;z<end;z+=3.3){rect(z,.195,.009,.37,'rgba(25,27,27,.34)');}
 for(let z=-7.9;z<end-1.3;z+=3.6){rect(z,.105,.92,.095,'#343a3a');for(let k=0;k<4;k++)rect(z,.078+k*.018,.78,.004,'#70726b');}
 rect(-3.95,.748,1.58,.071,'#252722');a.fillStyle='#f4ad4f';a.font='bold 15px monospace';a.textAlign='center';a.textBaseline='middle';a.fillText('AHMEDABAD  >  MUMBAI',X(-3.95),Y(.748),Math.abs(X(-3.16)-X(-4.74))-7);
 a.fillStyle='#233847';a.font='bold 20px sans-serif';a.fillText('RI  EXPRESS',X(-1.55),Y(.195));a.font='11px monospace';a.fillText(isCab?'RI  24001':'RI  24002',X(2.52),Y(.17));
 for(let i=0;i<3500;i++){const x=noise(i,4)*W,y=H*(.80+noise(i,5)*.20);a.fillStyle=i%3?'rgba(21,21,18,.07)':'rgba(205,192,164,.10)';a.fillRect(x,y,1+noise(i,8)*3,1);}
 const m=surfaceMaterial(c,.055);skins.set(key,m);return m;
}
function shell(g,sections,side,material){
 const P=[],U=[],I=[],colors=[],N=halfProfile.length,L=sections.at(-1)[0]-sections[0][0];
 for(const [z,w,b,t] of sections)for(const [x,y] of halfProfile){P.push(side*x*w,b+y*(t-b),z);U.push(side<0?(z-sections[0][0])/L:1-(z-sections[0][0])/L,y);}
 for(let j=0;j<sections.length-1;j++)for(let i=0;i<N-1;i++){const a=j*N+i,b=a+1,c=a+N,d=c+1;side<0?I.push(a,c,b,b,c,d):I.push(a,b,c,b,d,c);}
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(P,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(U,2));geo.setIndex(I);geo.computeVertexNormals();
 const n=geo.attributes.normal;for(let i=0;i<n.count;i++){const ny=n.getY(i),nx=n.getX(i),nz=n.getZ(i),light=.75+.22*Math.max(0,ny)+.11*Math.max(0,-nx)+.07*Math.max(0,nz);colors.push(light,light,light);}
 geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geo.computeBoundingSphere();const mesh=new THREE.Mesh(geo,material);g.add(mesh);return mesh;
}
// Front is modeled in horizontal slices rather than painting a windshield over
// a closed bullet shell. The front windows are actual openings with glazing.
const faceBottom=1.18, faceTop=4.32;
const faceRows=[[1.18,10.42],[1.26,10.91],[1.42,11.25],[1.63,11.45],[1.90,11.54],[2.15,11.51],[2.40,11.32],[2.64,11.07],[2.86,10.83],[3.10,10.55],[3.34,10.26],[3.58,9.94],[3.82,9.58],[4.00,9.18],[4.15,8.80],[4.26,8.28],[4.32,7.58]];
function widthAtY(y){
 const f=(y-faceBottom)/(faceTop-faceBottom);
 let i=2;while(i<halfProfile.length-1&&halfProfile[i][1]<f)i++;
 const [x0,y0]=halfProfile[i-1],[x1,y1]=halfProfile[i];
 return 1.63*(x0+(x1-x0)*THREE.MathUtils.clamp((f-y0)/(y1-y0||1),0,1));
}
function faceAt(u,y,offset=0){
 let i=0;while(i<faceRows.length-2&&faceRows[i+1][0]<y)i++;
 const [y0,z0]=faceRows[i],[y1,z1]=faceRows[i+1],t=THREE.MathUtils.clamp((y-y0)/(y1-y0),0,1);
 const p=faceRows[Math.max(i-1,0)],q=faceRows[Math.min(i+2,faceRows.length-1)],span=y1-y0;
 const m0=(z1-p[1])/(y1-p[0])*span,m1=(q[1]-z0)/(q[0]-y0)*span;
 const z=THREE.MathUtils.clamp((2*t*t*t-3*t*t+1)*z0+(t*t*t-2*t*t+t)*m0+(-2*t*t*t+3*t*t)*z1+(t*t*t-t*t)*m1,Math.min(z0,z1),Math.max(z0,z1));
 const wrap=Math.pow(Math.max(0,1-u*u),.27);
 return [u*(widthAtY(y)+offset*.52),y+offset*.18,noseStart+(z-noseStart)*wrap+offset];
}
let faceMaterial,clearFrontGlass;
function facePaint(){
 if(faceMaterial)return faceMaterial;
 const W=1024,H=1024,c=textureCanvas(W,H),a=c.getContext('2d'),X=u=>(u+1)*W/2,Y=y=>(faceTop-y)/(faceTop-faceBottom)*H;
 const orange=a.createLinearGradient(0,0,0,H);
 for(const [p,v] of [[0,'#e99455'],[.20,'#ff8b42'],[.44,'#e9662a'],[.74,'#f16b30'],[1,'#b13d14']])orange.addColorStop(p,v);
 a.fillStyle=orange;a.fillRect(0,0,W,H);
 function poly(points,fill){a.beginPath();for(let i=0;i<points.length;i++){const [u,y]=points[i];i?a.lineTo(X(u),Y(y)):a.moveTo(X(u),Y(y));}a.closePath();a.fillStyle=fill;a.fill();}
 // Charcoal mask surrounds an actual windshield aperture and upper display.
 poly([[-.56,4.30],[-.78,4.04],[-.82,3.86],[-.82,2.89],[-.75,2.60],[.75,2.60],[.82,2.89],[.82,3.86],[.78,4.04],[.56,4.30]],'#20272b');
 // Cool grey front valance of the orange/white reference livery.
 const apron=a.createLinearGradient(0,Y(2.05),0,Y(1.18));apron.addColorStop(0,'#e0e4e5');apron.addColorStop(.55,'#b8c2c9');apron.addColorStop(1,'#84929c');
 poly([[-1,1.88],[-.78,1.83],[0,1.77],[.78,1.83],[1,1.88],[1,1.18],[-1,1.18]],apron);
 // Window surrounds continue onto the quarter windows, leaving a robust orange pillar.
 for(const s of [-1,1]){
  poly([[s*.82,3.70],[s*.995,3.67],[s*.995,2.68],[s*.85,2.76]],'#22292b');
  poly([[s*.80,2.79],[s*.96,2.69],[s*.96,2.38],[s*.79,2.46]],'#10191e');
  poly([[s*.83,2.73],[s*.93,2.65],[s*.93,2.43],[s*.82,2.50]],'#56616a');
 }
 // Upper destination display and separate lower black band.
 a.fillStyle='#10191d';a.fillRect(X(-.45),Y(4.14),X(.45)-X(-.45),Y(3.96)-Y(4.14));
 a.fillStyle='#ebbb63';a.font='bold 21px monospace';a.textAlign='center';a.textBaseline='middle';a.fillText('RI  EXPRESS',X(0),Y(4.06));a.fillStyle='#c6d3d7';a.font='bold 25px sans-serif';a.fillText('RI',X(0),Y(2.74));
 // Soft illumination, not a painted fake window: the window region is removed.
 a.strokeStyle='rgba(255,230,190,.35)';a.lineWidth=2;
 for(const s of [-1,1]){a.beginPath();a.moveTo(X(s*.89),Y(4));a.bezierCurveTo(X(s*.93),Y(3.45),X(s*.85),Y(2.3),X(s*.72),Y(2.08));a.stroke();}
 const m=surfaceMaterial(c,.10);faceMaterial=m;return m;
}
const faceU=[-1,-.998,-.99,-.96,-.94,-.90,-.85,-.80,-.76,-.72,-.64,-.54,-.42,-.28,-.14,0,.14,.28,.42,.54,.64,.72,.76,.80,.85,.90,.94,.96,.99,.998,1];
const faceY=[...new Set([...faceRows.map(r=>r[0]),2.80,2.86,2.90,3.00,3.20,3.40,3.50,3.60,3.70,3.78,3.82,3.90])].sort((a,b)=>a-b);
function glassCell(u,y){
 const a=Math.abs(u);
 return (a<.72&&y>2.90&&y<3.82)||(a>.85&&a<.96&&y>2.90&&y<3.60);
}
function faceMesh(g,isGlass,mat){
 const p=[],uv=[],idx=[],colors=[],N=faceU.length;
 for(const y of faceY)for(const u of faceU){p.push(...faceAt(u,y,isGlass?-.008:0));uv.push((u+1)/2,(y-faceBottom)/(faceTop-faceBottom));}
 for(let j=0;j<faceY.length-1;j++)for(let i=0;i<N-1;i++){
  const window=glassCell((faceU[i]+faceU[i+1])/2,(faceY[j]+faceY[j+1])/2);
  if(window!==isGlass)continue;
  const a=j*N+i,b=a+1,c=a+N,d=c+1;idx.push(a,b,c,b,d,c);
 }
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geo.setIndex(idx);geo.computeVertexNormals();
 const n=geo.attributes.normal;for(let i=0;i<n.count;i++){const light=.83+.13*Math.max(0,n.getY(i))+.07*Math.max(0,-n.getX(i))+.05*Math.max(0,n.getZ(i));colors.push(light,light,light);}
 geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geo.computeBoundingSphere();
 const mesh=new THREE.Mesh(geo,mat);if(isGlass){mesh.renderOrder=3;mesh.name='Transparent cab windscreen';}g.add(mesh);return mesh;
}
function faceLens(g,u,y,w,h,mat){
 const p=[...faceAt(u,y,.033)],idx=[];
 for(let i=0;i<16;i++){const t=i*Math.PI/8;p.push(...faceAt(u+Math.cos(t)*w/2,y+Math.sin(t)*h/2,.033));idx.push(0,1+i,1+(i+1)%16);}
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));geo.setIndex(idx);geo.computeVertexNormals();mat.side=THREE.DoubleSide;
 const m=new THREE.Mesh(geo,mat);g.add(m);return m;
}
function newExteriorCab(g){
 // Opaque cab interior behind the clear windscreen, separate from the body.
 const pale=paint(0x879297,.65,.04),desk=paint(0x34434a,.54,.06),screen=paint(0x426372,.4,.1),back=paint(0x4b5357,.82,.0),cushion=paint(0x3b4d58,.92,0);
 box(g,2.90,.10,2.65,desk,0,2.10,8.78);
 box(g,2.74,1.83,.09,back,0,3.01,7.73);
 box(g,2.50,.13,1.03,desk,0,2.83,9.69);
 box(g,2.45,.26,.71,desk,0,2.64,9.65);
 box(g,2.48,.055,.25,pale,0,2.92,9.22);
 for(const s of [-1,1]){
  const z=8.48;
  box(g,.55,.13,.53,cushion,s*.64,2.48,z);
  const b=box(g,.50,.64,.13,cushion,s*.64,2.82,z-.26);b.rotation.x=-.10;
  box(g,.29,.24,.15,cushion,s*.64,3.23,z-.28);
  cylinder(g,.07,.35,black,s*.64,2.26,z,'y');
  const display=box(g,.44,.24,.055,screen,s*.64,2.98,9.67);display.rotation.x=-.22;
  box(g,.11,.055,.12,orange,s*.90,2.93,9.48);
 }
 box(g,.57,1.53,.045,pale,0,3.04,7.68);
}
function detailedNose(g){
 shellEnv??=reflectionCube();
 clearFrontGlass??=new THREE.MeshBasicMaterial({color:0x9db8c6,envMap:shellEnv,reflectivity:.36,combine:THREE.MixOperation,transparent:true,opacity:.26,depthWrite:false,side:THREE.DoubleSide});
 faceMesh(g,false,facePaint());newExteriorCab(g);faceMesh(g,true,clearFrontGlass);
 const lights=[];
 // Real rubber seal and wiper arms sit on the outside of the separate glazing.
 for(const s of [-1,1]){
  const paths=[
   Array.from({length:11},(_,i)=>[s*.72,2.90+i*.092]),
   Array.from({length:11},(_,i)=>[s*i*.072,2.90]),
   Array.from({length:11},(_,i)=>[s*i*.072,3.82])
  ];
  for(const path of paths)for(let i=1;i<path.length;i++)rod(g,faceAt(...path[i-1],.022),faceAt(...path[i],.022),.020,rubber);
  const pivot=faceAt(s*.48,2.86,.052),joint=faceAt(s*.33,3.26,.057),tip=faceAt(s*.22,3.65,.054);
  rod(g,pivot,joint,.021,black);rod(g,joint,tip,.018,black);
  rod(g,faceAt(s*.37,3.00,.063),faceAt(s*.25,3.68,.063),.012,black);
  for(const y of [2.59,2.47]){
   faceLens(g,s*.86,y,.105,.115,windowTrim);lights.push(faceLens(g,s*.86,y,.074,.085,lamps));
  }
  faceLens(g,s*.87,2.36,.06,.055,tail);
  cylinder(g,.083,.23,black,s*.53,4.41,7.95,'z',12);
  const bell=new THREE.Mesh(new THREE.ConeGeometry(.14,.19,12,1,true),black);bell.rotation.x=-Math.PI/2;bell.position.set(s*.53,4.41,8.14);g.add(bell);
 }
 // Smooth lower skirt and recessed coupler cover, not a protruding black bumper.
 box(g,1.78,.22,.38,sill,0,1.10,10.77);
 return lights;
}
function makeCar(isCab,powered){
 const g=new THREE.Group(),end=isCab?noseStart:11.18;
 const sections=[[-11.18,1.54,1.23,4.23],[-11.04,1.61,1.19,4.30],[-10.78,1.63,1.18,4.32],[end-.12,1.63,1.18,4.32],[end,isCab?1.63:1.55,isCab?1.18:1.23,isCab?4.32:4.23]];
 for(const side of [-1,1])shell(g,sections,side,bodySkin(isCab,side));
 // Dark end bulkhead and gangway bellows; body envelope remains one continuous shell.
 for(const z of (isCab?[-11.18]:[-11.18,11.18])){
  const back=box(g,2.76,2.66,.075,darkGray,0,2.65,z);box(g,1.30,2.31,.19,rubber,0,2.55,z+(z<0?-.09:.09));box(g,.91,1.94,.20,black,0,2.56,z+(z<0?-.17:.17));
  for(let j=0;j<4;j++)box(g,1.43,.035,.23,black,0,1.5+j*.65,z+(z<0?-.13:.13));
 }
 for(const side of [-1,1])for(const z of [-9.75,isCab?5.83:9.78]){
  for(let j=0;j<2;j++)box(g,.24,.045,.82,metal,side*(1.43+j*.10),1.08-j*.13,z);
  rod(g,[side*1.65,1.47,z+.52],[side*1.65,2.55,z+.52],.013,metal);
 }
 // Painted equipment cabinets, air reservoirs and conduits between the bogies.
 underframe(g,isCab);
 for(const side of [-1,1]){
  for(const z of [-3.5,2.0]){cylinder(g,.20,1.50,metal,side*.90,.81,z,'z',10);box(g,.10,.08,1.7,black,side*.90,.99,z);}
  rod(g,[side*1.13,.76,-4.8],[side*1.13,.76,4.8],.028,metal);
 }
 // Flush, individually edged glass panels with recessed seat silhouettes.
 const panes=new THREE.Group();g.add(panes);
 const tint=new THREE.MeshBasicMaterial({color:0x294351,envMap:shellEnv,reflectivity:.21,combine:THREE.MixOperation});
 for(const side of [-1,1])for(let z=-8.12;z<=(isCab?4.60:9.10);z+=1.72){
  box(panes,.021,.885,1.64,gasket,side*1.639,2.91,z);
  box(panes,.025,.802,1.555,tint,side*1.651,2.915,z);
  box(panes,.020,.022,1.54,metal,side*1.664,3.302,z);
  box(panes,.02,.806,.028,black,side*1.665,2.914,z+.35);
  for(const off of [-.53,-.12,.32]){box(panes,.013,.22,.27,black,side*1.67,2.64,z+off);box(panes,.013,.046,.24,glass,side*1.67,2.77,z+off);}
 }
 const b=[bogie(g,-7.4),bogie(g,7.4)],panto=roofEquipment(g,powered),lightMeshes=isCab?detailedNose(g):[];
 
 // Textured shell meshes carry their own vertex colors; keep them unmodified by the batching pass.
 const surfaces=g.children.filter(m=>m.isMesh&&m.material.envMap);batchStatic(g,new Set([...b.map(x=>x.g),panto,...surfaces]));
 return {g,b,panto,lightMeshes};
}
export function buildTrain(scene){const cars=[makeCar(true,false),makeCar(false,true),makeCar(false,false),makeCar(false,true),makeCar(true,false)];cars.forEach((car,i)=>{car.reverse=i===cars.length-1;scene.add(car.g);});return cars;}
export function setHeadlights(cars,on){lamps.emissiveIntensity=on?3:0;lamps.color.setHex(on?0xfff9d8:0x8d9188);}
export function makeCab(scene){
 const g=new THREE.Group();scene.add(g);g.visible=false;
 const panel=paint(0x48535b,.66,.05),trim=paint(0x263238,.7,0),rubberized=paint(0x182127,.85,0);
 // Broad one-piece windscreen, no center pillar. Slim side pillars and parked wipers frame the view.
 box(g,3.32,.12,2.9,trim,0,1.34,.10);
 for(const side of [-1,1]){const pillar=box(g,.10,1.74,.12,trim,side*1.52,.43,1.86);pillar.rotation.x=-.14;box(g,.11,.42,2.55,panel,side*1.6,-.82,.24);}
 box(g,3.05,.075,.10,trim,0,1.24,2.0);box(g,3.06,.065,.10,trim,0,-.46,1.67);
 patch(g,[[-1.50,1.20,2.0],[1.50,1.20,2.0],[1.50,-.42,1.69],[-1.50,-.42,1.69]],new THREE.MeshBasicMaterial({color:0xb3d0d8,transparent:true,opacity:.045,side:THREE.DoubleSide,depthWrite:false}));
 for(const side of [-1,1]){rod(g,[side*.26,-.415,1.705],[side*1.30,-.37,1.73],.013,rubberized);rod(g,[side*.42,-.40,1.715],[side*1.36,-.35,1.745],.010,rubberized);}
 const desk=box(g,3.05,.14,1.0,panel,0,-.78,1.13);desk.rotation.x=.08;
 box(g,3.0,.36,.75,trim,0,-.98,1.15);
 const displays=[];
 for(const x of [-.92,0,.92]){
   const screen=box(g,.71,.36,.06,rubberized,x,-.56,1.42);screen.rotation.x=.25;
   const c=document.createElement('canvas');c.width=512;c.height=256;const ctx=c.getContext('2d'),tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;
   const m=new THREE.Mesh(new THREE.PlaneGeometry(.65,.30),new THREE.MeshBasicMaterial({map:tex,side:THREE.DoubleSide}));m.rotation.set(.25,Math.PI,0);m.position.set(x,-.55,1.377);g.add(m);displays.push({ctx,tex});
 }
 for(const x of [-.90,.93]){const h=new THREE.Group();h.position.set(x,-.70,.82);rod(h,[0,0,0],[0,.18,.04],.027,metal);box(h,.16,.09,.12,x<0?black:orange,0,.19,.04);g.add(h);h.name=x<0?'power-handle':'brake-handle';}
 for(let i=0;i<8;i++)cylinder(g,.032,.018,i%4===0?orange:metal,-.50+i*.14,-.695,.87,'y');
 // The global hemisphere light illuminates the cab without an extra per-pixel light.
 batchStatic(g,new Set([g.getObjectByName('power-handle'),g.getObjectByName('brake-handle')]));
 let last='';return {g,update(speed,power,brake,voltage){g.getObjectByName('power-handle').rotation.x=-.45+power/8;g.getObjectByName('brake-handle').rotation.x=-.45+brake/5;const key=[Math.round(speed),power,brake,voltage].join();if(key===last)return;last=key;for(let i=0;i<displays.length;i++){const {ctx,tex}=displays[i];ctx.fillStyle='#13252e';ctx.fillRect(0,0,512,256);ctx.fillStyle='#abc9d0';ctx.font='27px monospace';ctx.fillText(['TRACTION','SPEED','BRAKE / LINE'][i],22,43);ctx.fillStyle='#d4f4c8';ctx.font='bold 90px monospace';ctx.fillText([power?'P'+power:'COAST',String(Math.round(speed)),brake?'B'+brake:'REL'][i],22,154);ctx.font='25px monospace';ctx.fillStyle='#ffd3a0';ctx.fillText(['MASTER CONTROL','km/h',voltage+' kV'][i],22,220);tex.needsUpdate=true;}}};
}
