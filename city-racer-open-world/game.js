/* City Racer – Open World · 3D-Demo v0.1 | Single-player browser game
   Rendering: three.js r161 (external CDN). All gameplay stays client-side.
*/
const $ = id => document.getElementById(id);
const loadMessage = $('loadmsg');
let THREE;
try {
  THREE = await import('https://cdn.jsdelivr.net/npm/three@0.161.0/build/three.module.js');
} catch (first) {
  try { THREE = await import('https://unpkg.com/three@0.161.0/build/three.module.js'); }
  catch (second) {
    loadMessage.textContent = '3D-Bibliothek konnte nicht geladen werden. Bitte Internetverbindung prüfen und neu laden.';
    throw second;
  }
}
let swMapData,buildSchutterwaldWorld;
try {
  loadMessage.textContent='🗺️ Lade echte Schutterwald-GP-Kartendaten …';
  const swRes=await fetch('./schutterwald-map.json?v=20');
  if(!swRes.ok)throw new Error('GP-Kartendatei HTTP '+swRes.status);
  swMapData=await swRes.json();
  if(swMapData.points.length<2000||swMapData.buildings.length<1000)
    throw new Error('Schutterwald-Kartendaten unvollständig');
  ({buildSchutterwaldWorld}=await import('./schutterwald-world.js?v=20'));
} catch (error) {
  loadMessage.textContent='Schutterwald-Karte konnte nicht geladen werden: '+error.message;
  throw error;
}
let swWorld=null;
let renderer;
try {
  renderer = new THREE.WebGLRenderer({antialias: true, powerPreference:'high-performance'});
} catch (e) {
  loadMessage.textContent = 'WebGL wird auf diesem Gerät/Browser nicht unterstützt.';
  throw e;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, /iPad|iPhone|Android/i.test(navigator.userAgent)?1.35:1.6));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.2;
$('game').appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color('#92bdd7');
scene.fog = new THREE.Fog('#a6c4d6', 200, 570);
const camera = new THREE.PerspectiveCamera(68, innerWidth/innerHeight, 0.1, 1250);
const ambient = new THREE.HemisphereLight(0xcbe4ff, 0x708064, 2.0);
scene.add(ambient);
const sun = new THREE.DirectionalLight(0xffedc5, 2.15);
sun.position.set(110,180,-90);
scene.add(sun);
const mats = new Map();
function material(color,roughness=0.85,metalness=0) {
  const key = String(color)+'-'+roughness+'-'+metalness;
  if (!mats.has(key)) mats.set(key, new THREE.MeshStandardMaterial({color,roughness,metalness}));
  return mats.get(key);
}
function box(parent,w,h,d,color,x=0,y=0,z=0,customMat) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w,h,d),customMat || material(color));
  mesh.position.set(x,y,z); parent.add(mesh);return mesh;
}
function cyl(parent,r,h,color,x=0,y=0,z=0,r2=r) {
  const m=new THREE.Mesh(new THREE.CylinderGeometry(r2,r,h,9), material(color));
  m.position.set(x,y,z);parent.add(m);return m;
}
function sphere(parent,r,color,x=0,y=0,z=0) {
  const m=new THREE.Mesh(new THREE.SphereGeometry(r,10,8),material(color));
  m.position.set(x,y,z);parent.add(m);return m;
}
function sign(text,x,y,z,width=10,color='#ffffff',bg='#163047',parent=scene) {
  const canvas=document.createElement('canvas');
  canvas.width=512;canvas.height=128;
  const c=canvas.getContext('2d');
  c.fillStyle=bg;c.fillRect(0,0,512,128);
  c.strokeStyle='rgba(255,255,255,.34)';c.lineWidth=5;c.strokeRect(5,5,502,118);
  c.font='900 48px system-ui';c.fillStyle=color;c.textAlign='center';c.textBaseline='middle';
  c.fillText(text,256,66,490);
  const tex=new THREE.CanvasTexture(canvas);
  tex.colorSpace=THREE.SRGBColorSpace;
  const m=new THREE.Mesh(new THREE.PlaneGeometry(width,width/4),new THREE.MeshBasicMaterial({map:tex,side:THREE.DoubleSide}));
  m.position.set(x,y,z);parent.add(m);
  return m;
}
// Front facades face negative Z: reverse their signs so text isn't mirrored
// when read from the street. Other signs may face positive Z as before.
function frontSign(...args){
  const mesh=sign(...args);
  mesh.rotation.y=Math.PI;
  return mesh;
}
const ground=box(scene,2600,0.5,1250,'#719368',620,-.43,0);
const roads=[-315,-210,-105,0,105,210,315];
const additionalEastRoads=[420,525];
const solids=[],shops=[],cars=[],npcs=[],traffic=[],collectibles=[],objects=[];
const obstacles=[],trafficLights=[],pedestrianLights=[],crosswalkers=[],bicycles=[],mountainBases=[],burglarHomes=[];
const garages=[]; // Real Schutterwald map: no invented multi-storey garages.
const edeka={x:799,z:30,w:68,d:67,front:-3.5,roof:null,
  products:[],cart:null,carrying:false,basket:[],register:{x:820,z:6},cartStation:{x:779,z:-9}};
const groceryCatalog=[
  {name:'Äpfel',price:12,color:'#db5d41'},
  {name:'Brot',price:17,color:'#b88f5a'},
  {name:'Milch',price:14,color:'#e4f0e5'},
  {name:'Nudeln',price:11,color:'#ddbd69'},
  {name:'Käse',price:19,color:'#e9c85d'},
  {name:'Wasser',price:7,color:'#6db9d2'},
  {name:'Eier',price:15,color:'#eee6ce'},
  {name:'Schokolade',price:13,color:'#6b483c'}
];
const home={x:-329,z:8,w:40,d:35,roof:null};
const busStops=[
  {x:50.6,z:181.7,name:'ORTSMITTE'},
  {x:93,z:236,name:'RATHAUS'},
  {x:799,z:30,name:'EDEKA OBERLE'},
  {x:900,z:128,name:'AUTOHAUS STAHL'},
  {x:440,z:-840,name:'BAGGERSEE'},
  {x:-406,z:-1922,name:'LANGHURST'},
  {x:-892,z:-520,name:'WALDSTADION'},
  {x:-652,z:1198,name:'HÖFEN'}
];
const cityBuses=[],busRide={bus:null,seat:0};
const mountainPeaks=[
 {x:-80,z:-510,r:105,h:78},{x:80,z:-536,r:112,h:102},
 {x:260,z:-521,r:118,h:137},{x:455,z:-544,r:112,h:119},
 {x:595,z:-518,r:107,h:92}
];
const hiking={huts:[],trails:[],fires:[],terrain:null};
const atlantic={shoreZ:535,seaMin:540,seaMax:1210,seaMesh:null,
 foam:[],board:null,onboard:false,speed:0,heading:Math.PI,x:735,z:554,
 waveTime:0,shop:{x:755,z:487},markers:[]};
const crimeState={wanted:0,seconds:0,punchWait:0,attackTime:0,arrestTime:0};
const rail={x:-351,stations:[{name:'Hauptbahnhof CITY',z:-190},{name:'Walddorf',z:248}],train:null,onboard:false,tickets:0,phase:0,dir:1,stop:0,locked:false,gates:[],gateClosed:false};
const airports=[
  {name:'SPIEL-REISEPORTAL SCHUTTERWALD',country:'Deutschland',gate:{x:1830,z:-120},terminal:{x:1830,z:-172},runway:{x:1975,z:-220},parkX:1930},
  {name:'RIVIÈRE AÉROPORT',country:'Frankreich',gate:{x:2820,z:-120},terminal:{x:2820,z:-172},runway:{x:3000,z:-220},parkX:2960}
];
const flight={plane:null,tickets:0,side:0,stop:0,phase:'parked',phaseTime:0,progress:0,onboard:false};
const france={built:false,x:3500,z:0,w:2600,d:1250,bridges:[-105,150,375],roadsZ:[-105,150,375],roadsX:[2600,3020,3400,3800,4200,4600],rental:null,deliveries:0,activeJob:false,deliveryTarget:null,landmarks:[],ground:null,carMarket:null,cars:[]};
const law={suspect:null,arrestTimer:0,prisoner:null};
const prison={x:262.5,z:-262.5,w:65,d:65};
const station={x:390,z:-70,pumps:[{x:374,z:-85},{x:393,z:-85},{x:411,z:-85}]};
let seed=809;
function rng(){seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;}
function colorBuilding(){
  return ['#a3b3bc','#b8b1a0','#b3bbb9','#a8a99f','#8fa7b2','#b3a79b','#879ba9'][Math.floor(rng()*7)];
}
function windowsForBuilding(x,z,w,d,h) {
  const floorCount=Math.min(11,Math.floor(h/4));
  const cols=Math.max(3,Math.floor(w/6));
  for(let f=0;f<floorCount;f++){
    const wy=3.5+f*3.9;
    for(let k=0;k<cols;k++){
      const wx=x-w/2+(k+0.5)*w/cols;
      const tint=rng()>.77?'#d8d3a5':'#35576b';
      box(scene,Math.min(3.2,w/cols*.64),2.4,.12,tint,wx,wy,z-d/2-.09);
      if(f%3!==2) box(scene,Math.min(2.8,w/cols*.59),.14,.27,'#d4d4cb',wx,wy-1.32,z-d/2-.16);
    }
    const depthCols=Math.max(3,Math.floor(d/7));
    for(let k=0;k<depthCols;k++){
      const wz=z-d/2+(k+.5)*d/depthCols;
      const a=rng()>.8?'#d4d8b1':'#36566b';
      box(scene,.12,2.2,Math.min(3,d/depthCols*.6),a,x-w/2-.08,wy,wz);
    }
  }
}
function genericBuilding(x,z,w,d,h) {
  const color=colorBuilding();
  box(scene,w,h,d,color,x,h/2,z);
  box(scene,w+1.5,1.0,d+1.5,'#67757a',x,h+.5,z);
  // Architectural details add silhouette depth with modest GPU cost.
  box(scene,w+.7,.45,d+.7,'#c5c6be',x,3.3,z);
  box(scene,w+.6,.35,d+.6,'#4d606b',x,h-1,z);
  box(scene,w*.23,.55,d*.18,'#64757d',x-w*.25,h+1.5,z);
  for(const side of [-1,1]){
    box(scene,.22,h-3,.36,'#d0d2cb',x+side*(w/2+.2),(h-3)/2+2,z-d/2-.25);
    box(scene,w*.17,.22,1.2,'#556d76',x+side*w*.32,5.2,z-d/2-1.0);
  }
  box(scene,w+.2,2.3,d+.2,'#68777a',x,1.15,z);
  windowsForBuilding(x,z,w,d,h);
  if(rng()>.45)box(scene,w*.22,1.2,d*.20,'#777e78',x+w*.27,h+1.1,z);
  // Architectural awnings and ground-floor doors help the street feel inhabited.
  box(scene,5.1,4.3,.20,'#526776',x,2.22,z-d/2-.35);
  box(scene,6.5,.32,2.1,'#78949b',x,4.70,z-d/2-1.10);
  box(scene,.30,4.6,.24,'#c0c6c2',x-2.85,2.36,z-d/2-.53);
  box(scene,.30,4.6,.24,'#c0c6c2',x+2.85,2.36,z-d/2-.53);
  solids.push({x,z,w,d});
}
const shopDefs=[
  {id:'markt',type:'shop',name:'SPIELMARKT SCHUTTERWALD',x:225,z:251,color:'#c9a97b'},
  {id:'job',type:'job',name:'SCHUTTERWALD JOBS',x:-20,z:145,color:'#c6b78e'},
  {id:'cars',type:'cars',name:'AUTOHAUS STAHL',x:900,z:128,color:'#a9bac7'},
  {id:'cafe',type:'cafe',name:'GASTHAUS PFLUG',x:334,z:140,color:'#ceb29f'},
  {id:'service',type:'service',name:'WERKSTATT SCHUTTERWALD',x:390,z:-70,color:'#9dacb5'}
];
// Two driveable parking garages with switchback ramps: right ramp to level 1,
// cross over at the rear, left ramp to level 2. Elevation is part of car physics.
function parkingGarageAt(x,z){
  return garages.find(g=>Math.abs(x-g.x)<35.4&&Math.abs(z-g.z)<35.4);
}
function parkingGarageHeight(c,x,z){
  const g=parkingGarageAt(x,z);if(!g)return 0;
  const prev=c.elevation||0,dx=x-g.x,dz=z-g.z;
  if(Math.abs(dx-24)<7&&dz>=-29&&dz<=29){
    return 5*THREE.MathUtils.clamp((dz+29)/58,0,1);
  }
  if(Math.abs(dx+24)<7&&dz>=-29&&dz<=29&&prev>3.2){
    return 5+5*THREE.MathUtils.clamp((29-dz)/58,0,1);
  }
  if(dz>23&&prev>2.6)return 5;
  if(dz< -23&&prev>7.2)return 10;
  if(prev>7.2)return 10;
  if(prev>2.6)return 5;
  return 0;
}
function garageRailingCollision(x,z,radius,car){
  const g=garages.find(p=>Math.abs(x-p.x)<43&&Math.abs(z-p.z)<45);
  if(!g)return false;
  const height=car?.elevation||0;
  // Upper decks have no street-level exit. Drive down via both ramps first.
  if(height>1.3&&z<g.z-31&&Math.abs(x-g.x)<32)return true;
  return false;
}
function createParkingGarage(g){
  const {x,z}=g,low='#7b8a92';
  box(scene,75,.22,76,'#70797c',x,.13,z);
  for(const height of [0,5,10]){
    for(const side of [-1,1]){
      // Floor lane markings, parking boxes and arrows.
      for(let n=-2;n<=2;n++){
        const zz=z+n*11;
        box(scene,7,.06,.22,'#f3f0d7',x+side*13,height+.19,zz);
      }
    }
  }
  const decks=[];
  for(const height of [5,10]){
    const center=box(scene,36,.40,58,'#b2b9ba',x,height,z);
    decks.push(center);
    for(let n=-2;n<=2;n++){
      const dz=n*11;
      for(const side of [-1,1]){
        box(scene,7,.07,.17,'#f2ebcf',x+side*11,height+.25,z+dz);
        box(scene,.18,.07,10,'#f2ebcf',x+side*17,height+.25,z+dz);
      }
    }
  }
  // Inclined drivable 3D ramps: slopes match parkingGarageHeight.
  const length=Math.hypot(58,5);
  const ascent=box(scene,13,.4,length,'#999eaa',x+24,2.5,z);
  ascent.rotation.x=-Math.atan2(5,58);
  const second=box(scene,13,.4,length,'#a4aaa9',x-24,7.5,z);
  second.rotation.x=Math.atan2(5,58);
  const rearBridge=box(scene,68,.4,14,'#afb4b1',x,5,z+29);
  const upperBridge=box(scene,65,.4,14,'#aeb4b6',x,10,z-29);
  decks.push(rearBridge,upperBridge);
  const rooftop=box(scene,74,.4,73,'#596975',x,14.4,z);
  g.decks=decks;g.rooftop=rooftop;g.level=0;
  // Open entrance and separate fixed walls; no blocking volume at floor center.
  for(const sx of [-1,1]){
    box(scene,1.3,14,75,'#bdc5c6',x+sx*36,7.0,z);
    solids.push({x:x+sx*36,z,w:1.3,d:75});
  }
  box(scene,74,14,1.2,'#bdc5c6',x,7,z+36);
  solids.push({x,z:z+36,w:74,d:1.2});
  for(const side of [-1,1]){
    box(scene,25,14,1.1,'#bcc4c4',x+side*24,7,z-36);
    solids.push({x:x+side*24,z:z-36,w:25,d:1.1});
  }
  for(const side of [-1,1])for(const dz of [-27,27])
    box(scene,1.15,14,1.15,'#576772',x+side*34,7,z+dz);
  // Safety barriers: visible colored ramps and open-air parking decks.
  for(const sx of [-1,1]){
    for(const level of [5,10]){
      box(scene,.7,1.1,50,'#c7cdcf',x+sx*18,level+.7,z);
    }
  }
  for(const p of [x-22,x,x+22])box(scene,12,.1,3,'#e1e2d3',p,.17,z-34);
  frontSign(g.name,x,16.3,z-37.1,35,'#fff5dc','#2c5366');
  frontSign('P  ↗  2 EBENEN  ↙',x,13,z-37.5,33,'#fdfac9','#235a6c');
  for(const [xx,zz,label,height] of [
    [x+24,z-23,'1 ↑',2.4],[x+24,z+23,'1 →',7.0],
    [x-24,z+23,'2 ↑',9.4],[x-24,z-23,'2 →',12.4]]){
    frontSign(label,xx,height+1.6,zz,7,'#fff','#1b5570');
  }
  // Some simple parked display cars on the upper decks, away from ramp lanes.
  for(const h of [5,10])for(const dx of [-9,9]){
    const parked=createCar(h===5?'#5c8ca4':'#c78365');
    parked.group.scale.multiplyScalar(.86);
    parked.group.position.set(x+dx,h+.15,z+12);
    parked.group.rotation.y=Math.PI/2;
    scene.add(parked.group);
  }
}
function createShoppingCart(){
  const g=new THREE.Group();
  g.userData.wheels=[];
  for(const zz of [-.9,.9])for(const side of [-1,1]){
    const axle=new THREE.Group();
    axle.position.set(side*.73,.27,zz);
    const wheel=cyl(axle,.22,.21,'#303a3e',0,0,0);
    wheel.rotation.z=Math.PI/2;
    g.add(axle);g.userData.wheels.push(axle);
  }
  box(g,1.85,.10,2.5,'#bac8c9',0,.64,0);
  for(const side of [-1,1])
    box(g,.16,1.25,2.5,'#8faeb8',side*.91,1.20,0);
  for(const zz of [-1.17,1.17])
    box(g,1.85,1.14,.11,'#86a9b5',0,1.18,zz);
  for(const side of [-1,1])for(const zz of [-.9,.9])
    box(g,.10,.95,.12,'#d7e2e4',side*.85,.50,zz);
  box(g,2.1,.14,.18,'#276e85',0,1.74,1.31);
  const basket=box(g,1.6,.15,2.1,'#c3d6da',0,1.16,0);
  g.userData.basket=basket;
  return g;
}
function createEdeka(){
  const {x,z,w,d,front}=edeka;
  const root=new THREE.Group();scene.add(root);
  if(swWorld)root.position.y=swWorld.elevation(x,z);
  box(root,78,.14,77,'#8b9892',x,.07,z);
  box(root,w,.24,d,'#e1ded4',x,.13,z);
  // Real walls with wide central entry rather than a solid building block.
  for(const sx of [-1,1]){
    box(root,1.1,9,d,'#d9e1d9',x+sx*w/2,4.5,z);
    solids.push({x:x+sx*w/2,z,w:1.1,d});
  }
  box(root,w,9,1.0,'#d1ddda',x,4.5,z+d/2);
  solids.push({x,z:z+d/2,w,d:1});
  for(const side of [-1,1]){
    const piece=(w-19)/2;
    box(root,piece,9,1.0,'#e6e3d8',x+side*(19+piece)/2,4.5,front);
    solids.push({x:x+side*(19+piece)/2,z:front,w:piece,d:1});
    box(root,.2,6,.22,'#9ccbd6',x+side*9.5,3.3,front-.3);
    box(root,2.4,6,.12,'#9ac9d3',x+side*7.7,3.4,front-.22);
  }
  box(root,19,1.5,1.0,'#e0e6dc',x,8.25,front);
  const roofBase=box(root,w+1,1.10,d+1,'#4e6659',x,9.5,z);
  const roof=box(root,w+2,.5,d+2,'#376f4d',x,10.3,z);
  edeka.roof=roof;edeka.roofBase=roofBase;
  frontSign('EDEKA  •  SUPERMARKT',x,11.8,front-1,39,'#fce648','#255d45');
  frontSign('EINKAUFEN · FRISCHE WAREN',x,8.1,front-1,29,'#fff7ca','#376c54');
  // Grocery aisles with real shelf edges and individually modeled packages.
  const positions=[x-20,x-7,x+7,x+20],names=['OBST','FRÜHSTÜCK','GETRÄNKE','SÜSSES'];
  for(const [aisle,sx] of positions.entries()){
    frontSign(names[aisle],sx,6.2,z-16,9,'#fff7da','#467057',root);
    for(let shelf=0;shelf<2;shelf++){
      const sz=z-8+shelf*17;
      box(root,3.3,2.8,13,'#81969a',sx,1.45,sz);
      solids.push({x:sx,z:sz,w:3.3,d:13});
      for(const sy of [.75,1.65,2.55]){
        box(root,4.8,.14,13,'#d4d7cf',sx,sy,sz);
        for(let slot=0;slot<5;slot++){
          const item=groceryCatalog[(aisle*3+shelf*2+slot)%groceryCatalog.length];
          const zz=sz-5.0+slot*2.35;
          for(const side of [-1,1]){
            box(root,.85,.85,.72,item.color,sx+side*2.5,sy+.52,zz);
            if(sy===1.65){
              edeka.products.push({x:sx+side*3.0,z:zz,
                name:item.name,price:item.price,color:item.color});
              // Small shelf price-tag.
              box(root,.70,.13,.8,'#f0d55f',sx+side*2.2,sy+.08,zz);
            }
          }
        }
      }
    }
  }
  // Fully modeled checkout register, belt, card terminal, and cashier NPC.
  const k=edeka.register;
  box(root,5.5,1.7,7,'#a1a39c',k.x,.85,k.z);
  solids.push({x:k.x,z:k.z,w:5.5,d:7});
  box(root,4.9,.12,4.7,'#434b50',k.x,1.78,k.z+.8);
  box(root,1.6,.23,.22,'#c2ced1',k.x-1.3,2.05,k.z-2.0);
  box(root,1.4,1.5,.4,'#293946',k.x+1.9,2.35,k.z-1.1);
  box(root,1.6,.95,.15,'#75b8bd',k.x+1.9,2.45,k.z-1.36);
  box(root,.55,.35,.55,'#1c3441',k.x+.75,2.15,k.z-2.0);
  const cashier=makeHuman('#246b51','#d0a589');
  cashier.group.position.set(k.x+4.4,0,k.z+3.0);scene.add(cashier.group);
  frontSign('KASSE',k.x,6.6,k.z-3.5,9,'#fff8dd','#346f54');
  edeka.cart=createShoppingCart();
  edeka.cart.position.set(edeka.cartStation.x,0,edeka.cartStation.z);
  scene.add(edeka.cart);
  frontSign('🛒 EINKAUFSWAGEN',edeka.cartStation.x,4.5,edeka.cartStation.z,15,'#fff5cf','#356c54');
}
function edekaTotal(){return edeka.basket.reduce((sum,item)=>sum+item.price,0);}
function isInEdeka(){return Math.abs(player.x-edeka.x)<edeka.w/2-1&&
  player.z>edeka.front+.8&&player.z<edeka.z+edeka.d/2-1;}
function edekaCheckout(){
  if(!edeka.carrying){toast('🛒 Nimm erst einen Einkaufswagen!',2);return;}
  if(!edeka.basket.length){toast('🛒 Der Wagen ist noch leer. Nimm Waren aus den Regalen!',3);return;}
  const amount=edekaTotal();
  const lines=edeka.basket.map(item=>'• '+item.name+' · '+item.price+' €').join('\n');
  openModal('🧾 EDEKA – richtige Kasse',
    'Deine Artikel auf dem Kassenband:\n'+lines+'\n\nSUMME: '+amount+' € Spielgeld',[
    {label:'💳 Alle Waren bezahlen · '+amount+' €',primary:true,
      disabled:state.cash<amount,
      run:()=>spend(amount,()=>{
        state.inventory.push(...edeka.basket.map(p=>p.name));
        edeka.basket=[];save();toast('✅ Bezahlt! Die Einkäufe sind jetzt in deinem Inventar.',4);
      })},
    {label:'🛒 Weiter einkaufen',run:()=>{}},
    {label:'❌ Einkauf abbrechen und Waren zurücklegen',run:()=>{
      edeka.basket=[];toast('Alle Waren zurück ins Regal gelegt.',2);
    }}
  ]);
}
function edekaAction(){
  if(!playing||player.car||rail.onboard||flight.onboard)return false;
  const station=edeka.cartStation;
  if(near(player,station,6)){
    if(!edeka.carrying){
      edeka.carrying=true;edeka.cart.visible=true;
      toast('🛒 Einkaufswagen genommen! Geh zu den Regalen.',3);
    }else if(!edeka.basket.length){
      edeka.carrying=false;edeka.cart.position.set(station.x,0,station.z);
      toast('🛒 Einkaufswagen zurückgestellt.',2);
    }else toast('🛒 Erst an der Kasse bezahlen oder Artikel zurücklegen.',3);
    return true;
  }
  if(!isInEdeka())return false;
  if(near(player,edeka.register,6)){edekaCheckout();return true;}
  const nearby=edeka.products
    .map(p=>({...p,dist:Math.hypot(player.x-p.x,player.z-p.z)}))
    .filter(p=>p.dist<4.6).sort((a,b)=>a.dist-b.dist)[0];
  if(nearby){
    if(!edeka.carrying){toast('🛒 Hol dir zuerst draußen einen Einkaufswagen.',3);return true;}
    if(edeka.basket.length>=20){toast('🛒 Dein Einkaufswagen ist voll. Geh zur Kasse!',3);return true;}
    edeka.basket.push({name:nearby.name,price:nearby.price});
    toast('🛒 '+nearby.name+' · '+nearby.price+' € im Wagen (Gesamt '+edekaTotal()+' €)',2);
    return true;
  }
  toast('🛒 Gehe an ein Regal und drücke AKTION. Die Kasse ist rechts am Eingang.',3);
  return true;
}
function updateEdekaCart(){
  if(!edeka.cart||!edeka.carrying)return;
  if(rail.onboard||flight.onboard||
      Math.hypot(player.x-edeka.x,player.z-edeka.z)>96){
    edeka.carrying=false;edeka.basket=[];
    edeka.cart.position.set(edeka.cartStation.x,0,edeka.cartStation.z);
    edeka.cart.rotation.y=0;
    toast('🛒 Einkaufswagen am EDEKA zurückgegeben. Nicht bezahlte Waren liegen wieder im Regal.',4);
    return;
  }
  const back=player.heading;
  const nx=player.x-Math.sin(back)*1.6,nz=player.z+Math.cos(back)*1.6;
  const dist=Math.min(2,Math.hypot(nx-edeka.cart.position.x,nz-edeka.cart.position.z));
  for(const wheel of edeka.cart.userData.wheels||[])wheel.rotation.x+=dist/.22;
  edeka.cart.position.set(nx,0,nz);
  edeka.cart.rotation.y=-back;
}

function createShop(def){
  const x=def.x,z=def.z,w=66,d=64,front=z-d/2,wall=7;
  const root=new THREE.Group();scene.add(root);
  if(swWorld)root.position.y=swWorld.elevation(x,z);
  box(root,w,.25,d,'#b4b2ac',x,.03,z);
  box(root,w,wall,1,'#c6d3d8',x,wall/2,z+d/2);
  box(root,1,wall,d,'#c6d3d8',x-w/2,wall/2,z);
  box(root,1,wall,d,'#c6d3d8',x+w/2,wall/2,z);
  const gap=def.type==='cars'?22:10, side=(w-gap)/2;
  box(root,side,wall,1,'#9faeb4',x-(gap+side)/2,wall/2,front);
  box(root,side,wall,1,'#9faeb4',x+(gap+side)/2,wall/2,front);
  box(root,gap,1.6,1,'#c2d1d5',x,wall-.8,front);
  const glazing=new THREE.MeshStandardMaterial({color:'#9bc4d5',roughness:.16,metalness:.15,transparent:true,opacity:.34});
  box(root,side-3,4.4,.1,null,x-(gap+side)/2,3.9,front-.60,glazing);
  box(root,side-3,4.4,.1,null,x+(gap+side)/2,3.9,front-.60,glazing);
  // Both doors stay visibly slid aside. The showroom opening fits a car; shop doors fit pedestrians.
  box(root,.24,5.25,.3,'#d0e3e8',x-gap/2,2.7,front-.42);
  box(root,.24,5.25,.3,'#d0e3e8',x+gap/2,2.7,front-.42);
  box(root,2.1,4.8,.09,null,x-gap/2+1.14,2.45,front-.35,glazing);
  box(root,2.1,4.8,.09,null,x+gap/2-1.14,2.45,front-.35,glazing);
  box(root,1.1,.12,.25,'#e9dfb5',x-gap/2+2.9,2.6,front-.55);
  box(root,1.1,.12,.25,'#e9dfb5',x+gap/2-2.9,2.6,front-.55);
  const roofBase=box(root,w,1.5,d,'#425563',x,wall+.75,z);
  const roof=box(root,w,.55,d,'#323f49',x,wall+1.67,z);
  frontSign(def.name,x,7.8,front-1.12,Math.min(w*.70,29),'#ffe6aa','#162b3b',root);
  box(root,18,1.35,3,'#755c49',x,0.73,z+9);
  box(root,16,.15,2,'#d6c5a5',x,1.48,z+9);
  for(let i=0;i<4;i++)box(root,3.3,2.1,1.7,'#7996a2',x-22+i*15,1.12,z+23);
  for(let i=0;i<6;i++){box(root,2.4,.75,2.5,i%2?'#c6b06d':'#86a58f',x-23+i*9,2.0,z+8);}
  if(def.type==='cars'){
    const showcase=createCar('#dd5141',true);
    showcase.group.position.set(x+17,0,z+18);scene.add(showcase.group);
  }
  if(def.type==='service')frontSign('TANKEN + TUNING',x,5,front-3,24,'#ffe2ac','#5a4035',root);
  if(def.type==='cars'){
    // Visible open garage frame and broad exit lane directly onto the street.
    for(const dir of [-1,1]){
      box(root,.32,wall,.42,'#e4ddd0',x+dir*(gap/2),wall/2,front-.3);
      box(root,1.3,.24,2.1,'#e8c879',x+dir*(gap/2-1),.17,front-3.1);
    }
    box(root,gap+.8,.55,.72,'#e6c6a2',x,wall-.3,front-.3);
    box(root,gap-2,.12,5,'#8ca1a5',x,.13,front-3.6);
    frontSign('🚘 AUSFAHRT',x,wall+.65,front-1.45,17,'#faf4e5','#2a5969',root);
  }
  shops.push({...def,w,d,front,door:gap,roof,roofBase});
}
function tree(x,z,size=1){
  obstacles.push({x,z,r:.55*size});
  cyl(scene,.37*size,3.6*size,'#66503b',x,1.8*size,z);
  sphere(scene,2.4*size,'#32674d',x,5.5*size,z);
  sphere(scene,1.9*size,'#437b59',x-1.5*size,4.4*size,z);
  sphere(scene,1.8*size,'#3a744f',x+1.4*size,4.7*size,z);
}
function streetLight(x,z){
  obstacles.push({x,z,r:.6});
  const metal=material('#6e8790',.38,.55);
  const post=new THREE.Mesh(new THREE.CylinderGeometry(.13,.25,7.0,12),metal);
  post.position.set(x,3.5,z);scene.add(post);
  // Segmented, gently arched lamp neck instead of an angular box.
  for(let i=0;i<5;i++){
    const a=i/5*Math.PI/2, b=(i+1)/5*Math.PI/2;
    const ax=x+.9*(1-Math.cos(a)),ay=7.03+.9*Math.sin(a);
    const bx=x+.9*(1-Math.cos(b)),by=7.03+.9*Math.sin(b);
    const d=Math.hypot(bx-ax,by-ay);
    const seg=new THREE.Mesh(new THREE.CylinderGeometry(.105,.105,d,10),metal);
    seg.position.set((ax+bx)/2,(ay+by)/2,z);
    seg.rotation.z=-Math.atan2(bx-ax,by-ay);scene.add(seg);
    sphere(scene,.115,'#6e8790',bx,by,z);
  }
  const lampMat=new THREE.MeshStandardMaterial({
    color:'#fff3df',emissive:'#ffd089',emissiveIntensity:.55,roughness:.38
  });
  const lamp=new THREE.Mesh(new THREE.SphereGeometry(.55,14,10),lampMat);
  lamp.scale.set(1.7,.32,.72);
  lamp.position.set(x+.95,7.88,z);scene.add(lamp);
}
function createRailway(){
  // Dedicated western railway: real animated 3D carriage, not teleport-only travel.
  const x=rail.x,nearStop=rail.stations[0],farStop=rail.stations[1];
  box(scene,11,.2,660,'#747d7f',x,.08,-10);
  for(const offset of [-1.6,1.6])box(scene,.22,.25,660,'#8d9da5',x+offset,.24,-10);
  for(let z=-336;z<=322;z+=5)box(scene,5.2,.15,.5,'#6b5445',x,.20,z);
  rail.stations.forEach((stop,i)=>{
    const z=stop.z;
    box(scene,12,.55,64,'#c8c4b8',x+10,.32,z);
    box(scene,.44,.10,60,'#f2cd53',x+4.4,.66,z); // safety line near rail
    box(scene,.34,.12,60,'#eef2ed',x+5.1,.65,z); // tactile platform strip
    for(const zz of [z-17,z+16]){
      box(scene,5,.65,1.3,'#798f9c',x+12,.55,zz);
      box(scene,5,1.5,.20,'#38667c',x+12,1.58,zz+.63);
    }
    box(scene,11,1.4,19,'#c0cad1',x+19,1.1,z+12);
    box(scene,12,.5,20,'#374f5d',x+19,4.8,z+12);
    for(const side of [-1,1])box(scene,.3,4,.4,'#8399a6',x+15+side*4,2.6,z+7);
    sign(i===0?'CITY HAUPTBAHNHOF':'WALDDORF BAHNHOF',x+21,6,z+12,34,'#ffffff','#19456d');
    for(const zz of [z-28,z+28]){
      box(scene,.33,5.5,.33,'#7c909c',x+5.3,2.75,zz);
      box(scene,2.5,.22,1.0,'#e5e9d8',x+6.6,5.52,zz);
    }
    sign('🎫 TICKETS',x+15,3,z-20,10,'#ffe9bb','#285d74');
    box(scene,2.3,3.7,2,'#266aa4',x+15,1.86,z-20);
    box(scene,1.5,.9,.12,'#adced5',x+15,2.25,z-21.05);
    sign('GLEIS 1',x+8,3,z+29,10,'#f9f1d8','#263f54');
    for(let k=-1;k<=1;k++){
      const passenger=makeHuman(k?'#495e6b':'#a46a4c');
      passenger.group.position.set(x+9+k*2.4,0,z+4);
      scene.add(passenger.group);
    }
  });
  // Distinct settlement on the northern terminus, away from the central skyline.
  sign('WILLKOMMEN IN WALDDORF',-270,8,314,32,'#f5e3ac','#45664e');
  for(let i=0;i<5;i++){
    const z=256+i*15;
    const x=-270+(i%2)*25;
    const h=4.5+i%3*1.8;
    box(scene,12,h,11,'#d3bc97',x,h/2,z);
    box(scene,13,1,12,'#775246',x,h+.6,z);
    box(scene,2,3,.2,'#614938',x,1.5,z-5.6);
  }
  // Three-car regional train with a true hollow passenger cabin.
  const train=new THREE.Group();
  const glazing=new THREE.MeshStandardMaterial({color:'#a2c9d6',roughness:.12,metalness:.1,transparent:true,opacity:.23,side:THREE.DoubleSide,depthWrite:false});
  const seatMat=material('#315e80',.91);
  for(const [index,offset] of [-14,0,14].entries()){
    const color=index===0?'#37769f':'#e7ebea';
    box(train,3.8,.33,12.7,'#47565e',0,1.32,offset);
    box(train,3.85,.40,12.7,color,0,5.55,offset);
    box(train,3.85,.15,12.8,'#2d6c83',0,5.85,offset);
    for(const side of [-1,1]){
      box(train,.16,.96,12.7,color,side*1.83,1.97,offset);
      box(train,.16,.62,12.7,color,side*1.83,5.13,offset);
      for(let n=0;n<6;n++){
        const zz=offset-5.3+n*2.15;
        box(train,.08,2.4,1.9,null,side*1.87,3.60,zz,glazing);
        box(train,.20,2.50,.14,'#738e98',side*1.89,3.60,zz+1.01);
      }
      for(const wheel of [-3.8,3.8]){
        const w=cyl(train,.57,.30,'#303a40',side*1.91,.80,offset+wheel);w.rotation.z=Math.PI/2;
        const hub=cyl(train,.22,.33,'#b0c1c6',side*1.91,.80,offset+wheel);hub.rotation.z=Math.PI/2;
      }
    }
    for(const end of [-1,1]){
      const zz=offset+end*6.28;
      for(const side of [-1,1])box(train,1.05,3.6,.16,color,side*1.36,3.65,zz);
      box(train,1.55,.45,.17,color,0,5.08,zz);
      box(train,1.19,2.85,.12,null,0,3.53,zz,glazing);
    }
    // Four paired rows per carriage, with a central aisle.
    for(const zz of [-4.25,-1.50,1.25,4]){
      for(const side of [-1,1]){
        const xx=side*1.12,z=offset+zz;
        box(train,.96,.20,1.22,null,xx,2.03,z,seatMat);
        box(train,1.0,1.2,.23,null,xx,2.72,z+.57,seatMat);
        box(train,.12,.52,.12,'#bec9ce',xx-side*.37,1.72,z);
        box(train,.12,.52,.12,'#bec9ce',xx+side*.37,1.72,z);
      }
    }
    for(const zz of [offset-4,offset,offset+4]){
      box(train,1.16,.11,1.35,'#f1e7c6',0,5.22,zz);
      for(const side of [-1,1])box(train,.28,.13,3.0,'#a5b7bf',side*1.54,4.78,zz);
    }
  }
  for(const dir of [-1,1]){
    const end=dir*20.52;
    box(train,3.20,1.5,.13,null,0,4.42,end,glazing);
    box(train,3.85,.52,.2,'#2e789e',0,5.64,end);
    for(const xx of [-1.25,1.25])box(train,.30,.34,.15,'#fff0c8',xx,2.78,end);
  }
  const conductor=makeHuman('#253e6e','#d1aa82');
  conductor.group.scale.set(.84,.84,.84);
  conductor.group.position.set(.13,1.45,2.2);
  train.add(conductor.group);
  sign('TICKETKONTROLLE',.9,5,0,3.0,'#fff2dc','#2c5472',train);
  for(const [xx,zz] of [[-1.10,-11.5],[1.10,11.55],[-1.10,15.10]]){
    const passenger=makeHuman('#88766d','#bb9279');
    passenger.group.scale.set(.59,.59,.59);
    passenger.group.position.set(xx,1.9,zz);
    train.add(passenger.group);
  }
  rail.conductor=conductor.group;
  rail.interior={cameraY:3.3,seat:0,walkZ:-3.2,walkX:0};
  train.position.set(x,0,nearStop.z);
  scene.add(train);
  rail.train=train;rail.phase=0;rail.stop=0;rail.dir=1;
}
function nearestRailStop(){
  if(swWorld)return -1;
  return rail.stations.findIndex(st=>Math.hypot(player.x-(rail.x+14),player.z-st.z)<29);
}
function sitInTrain(side){
  if(!rail.interior)return;
  // Snap the seated viewpoint onto the nearest real seat row.
  const positions=[-18.25,-15.5,-12.75,-10,-4.25,-1.5,1.25,4,9.75,12.5,15.25,18];
  const current=rail.interior.walkZ||0;
  let closest=positions[0];
  for(const z of positions)if(Math.abs(z-current)<Math.abs(closest-current))closest=z;
  rail.interior.walkZ=closest;
  rail.interior.seat=side;
  if(!firstPerson)changeCamera();
  player.cameraYaw=rail.stop===0?Math.PI:0;
}
function trainSeatMenu(){
  if(!rail.onboard||!rail.train)return;
  openModal('🚆 Regionalzug – Sitze & Schaffner',
    'Stehe auf und laufe mit dem iPad-Joystick oder WASD durch den Mittelgang aller drei Wagen. Du kannst dich setzen und den Schaffner ansehen.',
    [
      {label:'🪟 Fensterplatz links',primary:true,run:()=>sitInTrain(-1)},
      {label:'🪟 Fensterplatz rechts',run:()=>sitInTrain(1)},
      {label:'🚶 Aufstehen und durch den Mittelgang laufen',run:()=>{rail.interior.seat=0;if(!firstPerson)changeCamera();player.cameraYaw=rail.stop===0?Math.PI:0;}},
      {label:'👁 Außenkamera',run:()=>{if(firstPerson)changeCamera();}},
      {label:'Schließen',run:()=>{}}
    ]);
}
function updateTrainWalk(dt){
  if(!rail.onboard||!firstPerson||!rail.interior||rail.interior.seat!==0)return;
  // Real movement along a continuous passage through all three carriages.
  const forward=Math.max(-1,Math.min(1,input.forward));
  const sideways=Math.max(-1,Math.min(1,input.side));
  const yaw=player.cameraYaw,speed=(input.sprint?6.2:4.2)*dt;
  const dx=(Math.sin(yaw)*forward+Math.cos(yaw)*sideways)*speed;
  const dz=(-Math.cos(yaw)*forward+Math.sin(yaw)*sideways)*speed;
  rail.interior.walkX=THREE.MathUtils.clamp((rail.interior.walkX||0)+dx,-.33,.33);
  rail.interior.walkZ=THREE.MathUtils.clamp((rail.interior.walkZ||0)+dz,-17.8,17.8);
}
function trainAction(){
  if(rail.onboard){toast('🚆 Bitte bis zur nächsten Station mitfahren.',2);return true;}
  const stop=nearestRailStop();
  if(stop<0 || player.car)return false;
  const board=()=>{const dst=rail.stop===0?1:0;
    if(rail.stop!==stop||rail.phase>0){toast('🚆 Zug ist unterwegs. Bitte am Bahnsteig warten.');return;}
    if(rail.tickets<1){toast('🎫 Erst ein Ticket am Automaten kaufen!');return;}
    rail.tickets--;rail.onboard=true;rail.interior.seat=0;
    rail.interior.walkZ=rail.stop===0?-3.2:3.2;rail.interior.walkX=0;
    player.cameraYaw=rail.stop===0?Math.PI:0;player.camPitch=.04;
    if(!firstPerson)changeCamera();
    save();avatar.group.visible=false;
    toast('🚆 Eingestiegen! Nächster Halt: '+rail.stations[dst].name,4);
  };
  const opts=[{label:'🎫 Ticket kaufen · 25 €',primary:true,run:()=>spend(25,()=>{rail.tickets++;toast('🎫 Ticket gekauft. Du kannst einsteigen!');})}];
  if(rail.stop===stop&&rail.phase===0)opts.push({label:'🚆 Mit gültigem Ticket einsteigen ('+rail.tickets+' vorhanden)',disabled:rail.tickets<1,run:board});
  opts.push({label:'Schließen',run:()=>{}});
  openModal('🚉 '+rail.stations[stop].name,'Fahrkarte am blauen Automaten kaufen. Der Zug fährt wirklich zwischen Stadt und Dorf und hält an beiden Bahnhöfen. Fahrpreis: 25 € virtuelles Spielgeld.',opts);
  return true;
}
function updateRail(dt){
  if(!rail.train)return;
  const from=rail.stations[rail.stop],to=rail.stations[1-rail.stop];
  if(rail.phase===0){rail.phaseTime=(rail.phaseTime||0)+dt;if(rail.phaseTime>10){rail.phase=1;rail.phaseTime=0;}}
  else{
    const delta=to.z-rail.train.position.z;
    const speed=Math.min(18,Math.max(4,Math.abs(delta)*.25));
    const step=Math.sign(delta)*Math.min(Math.abs(delta),speed*dt);
    rail.train.position.z+=step;
    if(Math.abs(to.z-rail.train.position.z)<.3){
      rail.train.position.z=to.z;rail.stop=1-rail.stop;rail.phase=0;rail.phaseTime=0;
      if(rail.onboard){
        rail.onboard=false;if(firstPerson)changeCamera();player.x=rail.x+13;player.z=to.z;
        player.y=0;avatar.group.visible=true;save();
        toast('🚉 Angekommen in '+to.name+'! Gute Reise.',5);
      }
    }
  }
  if(rail.conductor)rail.conductor.position.z=2.2+Math.sin(elapsed*.6)*1.25;
  if(rail.onboard){player.x=rail.x;player.z=rail.train.position.z;avatar.group.visible=false;}
}
function createLevelCrossing(){
  const x=rail.x;
  box(scene,30,.19,19,'#b7adb0',x,.13,0);
  for(const z of [-7,7]){
    box(scene,12,.22,.55,'#fbf6e8',x,.28,z);
    for(const side of [-1,1]){
      box(scene,.48,5.4,.48,'#e9e3da',x+side*17,2.7,z+side*8);
    }
  }
  for(const gx of [x-15,x+15]){
    const pivot=new THREE.Group();
    pivot.position.set(gx,1.9,0);
    box(pivot,.45,.38,22,'#f6eeea',0,0,0);
    for(let d=-9;d<=9;d+=3)box(pivot,.55,.40,1.2,'#e04138',0,.02,d);
    scene.add(pivot);
    box(scene,1.2,2.5,1.1,'#414f57',gx,1.25,12.5);
    const red=sphere(scene,.5,'#9d2422',gx,3,12.5);
    red.material=new THREE.MeshBasicMaterial({color:'#8c2724'});
    rail.gates.push({x:gx,pivot,signal:red});
  }
  // The prominent BAHNÜBERGANG sign is removed; working gates and warning lamps remain.
}
function updateLevelCrossing(dt){
  if(!rail.train)return;
  const active=rail.phase!==0&&Math.abs(rail.train.position.z)<85;
  rail.gateClosed=active;
  for(const g of rail.gates){
    const target=active?0:1.3;
    g.pivot.rotation.x=THREE.MathUtils.lerp(g.pivot.rotation.x,target,Math.min(1,dt*3));
    g.signal.material.color.set(active&&Math.floor(elapsed*4)%2===0?'#ff3838':'#632725');
  }
}
function crossingCollision(x,z,radius=2){
  return rail.gateClosed&&Math.abs(z)<12+radius&&rail.gates.some(g=>Math.abs(x-g.x)<.7+radius);
}
// Scheduled player shuttle plus independent, visibly arriving AI flights.
const aiFlights=[];
const AIRLINE_STAND_SECONDS=16;
const AIRLINE_TRAVEL_SECONDS=23;
function buildRegionalJet(accent='#24638b',tag='REGIONAL AIR'){
  const g=new THREE.Group(),paint=material('#e9eef0',.38,.26);
  // Regional jet fuselage along local X.
  const body=cyl(g,2.18,26,'#e9eef0',0,4.0,0);
  body.material=paint;body.rotation.z=Math.PI/2;
  const nose=sphere(g,2.1,'#e9eef0',13.05,4,0);
  nose.scale.set(1.0,.95,.95);
  const rear=sphere(g,1.85,'#dbe5e8',-13.1,4,0);
  rear.scale.set(1.05,.90,.90);
  // Swept low wing planform, not a rectangular block.
  const wingShape=new THREE.Shape();
  wingShape.moveTo(-5,-2);wingShape.lineTo(-2.8,-16.3);
  wingShape.lineTo(-.5,-16.3);wingShape.lineTo(4,-2);
  wingShape.lineTo(4,2);wingShape.lineTo(-.5,16.3);
  wingShape.lineTo(-2.8,16.3);wingShape.lineTo(-5,2);
  wingShape.closePath();
  const wings=new THREE.Mesh(new THREE.ShapeGeometry(wingShape),
    new THREE.MeshStandardMaterial({color:'#d9e3e7',roughness:.43,metalness:.27,side:THREE.DoubleSide}));
  wings.rotation.x=-Math.PI/2;wings.position.y=3.65;g.add(wings);
  // Tail: swept stabilizers and vertical fin.
  box(g,6,.24,10.8,accent,-11.2,5.4,0);
  const finShape=new THREE.Shape();
  finShape.moveTo(-14.0,5.8);finShape.lineTo(-12.2,11.9);
  finShape.lineTo(-9.5,11.9);finShape.lineTo(-8.2,5.8);finShape.closePath();
  const fin=new THREE.Mesh(new THREE.ShapeGeometry(finShape),
    new THREE.MeshStandardMaterial({color:accent,roughness:.53,metalness:.12,side:THREE.DoubleSide}));
  g.add(fin);
  for(const z of [-2.05,2.05]){
    // Blue window row and painted airline stripe.
    for(let x=-8.5;x<9.5;x+=1.9)
      box(g,.95,.55,.09,'#426d88',x,4.72,z<0?-2.07:2.07);
    box(g,22,.15,.07,accent,0,3.60,z<0?-2.20:2.20);
    const engine=cyl(g,.86,4.0,'#a8b7bd',-.1,2.1,z*3.1);
    engine.rotation.z=Math.PI/2;
    const inlet=cyl(g,.63,.12,'#273b48',1.97,2.1,z*3.1);inlet.rotation.z=Math.PI/2;
    const light=sphere(g,.25,z<0?'#e34242':'#43df6b',-2.7,3.75,z<0?-16.4:16.4);
    light.material=new THREE.MeshBasicMaterial({color:z<0?'#ee4f46':'#56ed80'});
  }
  for(const z of [-1.12,1.12])box(g,1.6,.7,.12,'#456c82',11.9,5.02,z);
  for(const x of [-9.0,9.0])for(const z of [-1.85,1.85]){
    const wheel=cyl(g,.46,.25,'#253038',x,1.15,z);
    wheel.rotation.x=Math.PI/2;
    const hub=cyl(g,.22,.27,'#879ca7',x,1.15,z);hub.rotation.x=Math.PI/2;
  }
  box(g,.16,2.4,.15,'#abb8bf',9,2.15,0);
  // Boarding door and unmistakable tail logo/livery.
  box(g,2.1,2.5,.09,'#c6d6dc',7.4,3.76,-2.17);
  box(g,.1,2.4,.12,accent,6.35,3.76,-2.24);
  sign(tag,0,6.5,0,10,'#fff',accent,g);
  return g;
}
function createAirliner(){
  const g=buildRegionalJet('#24638b','REGIONAL AIR');
  g.position.set(airports[0].parkX,0,-220);
  scene.add(g);
  flight.plane=g;
  // Two extra AI planes per airport, offset so something approaches often.
  const configs=[
    {airport:0,offset:0,color:'#bb5747',tag:'CITY JET'},
    {airport:0,offset:18,color:'#3b8375',tag:'EURO EXPRESS'},
    {airport:1,offset:8,color:'#b3793e',tag:'RIVIÈRE AIR'},
    {airport:1,offset:26,color:'#5888ab',tag:'SKY REGIONAL'}
  ];
  for(const cfg of configs){
    const jet=buildRegionalJet(cfg.color,cfg.tag);
    jet.visible=cfg.airport===0;
    jet.scale.set(.84,.84,.84);
    scene.add(jet);
    aiFlights.push({...cfg,group:jet});
  }
}
function updateAIFlights(){
  // Every ~18s a different jet lands in Germany or France.
  // These are AI traffic; the ticketed Regional Air shuttle is separately boardable.
  const cycle=36;
  for(const plane of aiFlights){
    const enabled=plane.airport===0||france.built;
    const g=plane.group;
    if(!enabled){g.visible=false;continue;}
    const airport=airports[plane.airport];
    const t=(elapsed+plane.offset)%cycle;
    // Approach -> land/taxi -> take off; then the same aircraft re-enters later.
    const arrival=t<16,waiting=t>=16&&t<21;
    let x,y;
    if(arrival){
      const k=t/16;
      x=airport.runway.x-235+235*k;
      y=110*Math.pow(1-k,1.55);
    }else if(waiting){
      x=airport.runway.x+(t-16)*4.5;
      y=0;
    }else{
      const k=(t-21)/15;
      x=airport.runway.x+23+242*k;
      y=110*Math.pow(Math.max(0,k),1.2);
    }
    // Hide distant AI rather than drawing across the full empty gap.
    const focusX=flight.onboard?flight.plane.position.x:player.x;
    g.visible=Math.abs(x-focusX)<570;
    g.position.set(x,y,airport.runway.z+(plane.offset%2===0?10:-12));
    g.rotation.y=0;
    g.rotation.z=waiting?0:(arrival?-.10:.12);
  }
}

function airportIndexNearby(){
  if(player.car||rail.onboard||flight.onboard)return -1;
  return airports.findIndex(a=>near(player,a.gate,23));
}
function airportAction(){
  const here=airportIndexNearby();
  if(here<0)return false;
  const dest=airports[1-here];
  const boardingAllowed=flight.phase==='parked'&&flight.stop===here&&flight.phaseTime<AIRLINE_STAND_SECONDS-2;
  const remaining=flight.stop===here
    ?(flight.phase==='parked'?(boardingAllowed?0:(AIRLINE_STAND_SECONDS-flight.phaseTime+AIRLINE_TRAVEL_SECONDS+AIRLINE_STAND_SECONDS+AIRLINE_TRAVEL_SECONDS))
      :(AIRLINE_TRAVEL_SECONDS*(1-flight.progress)+AIRLINE_STAND_SECONDS+AIRLINE_TRAVEL_SECONDS))
    :(flight.phase==='parked'?(AIRLINE_STAND_SECONDS-flight.phaseTime+AIRLINE_TRAVEL_SECONDS)
      :AIRLINE_TRAVEL_SECONDS*(1-flight.progress));
  const arrivalText=boardingAllowed?'Regional Air steht bereit.':
    'Nächster buchbarer Regional-Air-Flug in ungefähr '+Math.max(1,Math.ceil(remaining))+' Sekunden.';
  const options=[{
    label:'🎫 Flugticket nach '+dest.country+' kaufen · 100 €',primary:true,
    run:()=>spend(100,()=>{flight.tickets++;toast('🎫 Flugticket gekauft!');})
  }];
  options.push({
    label:'✈️ Einsteigen ('+flight.tickets+' Ticket'+(flight.tickets===1?'':'s')+' vorhanden)',
    disabled:!boardingAllowed||flight.tickets<1,
    run:()=>{
      if(!(flight.phase==='parked'&&flight.stop===here&&flight.tickets>0))return;
      flight.tickets--;flight.onboard=true;if(firstPerson)changeCamera();avatar.group.visible=false;save();renderHUD();
      toast('✈️ Boarding abgeschlossen · Ziel: '+dest.country+'!',4);
    }
  });
  options.push({label:'Schließen',run:()=>{}});
  openModal('✈️ '+airports[here].name,
    'Flug von '+airports[here].country+' nach '+dest.country+'. Ticket: 100 € Spielgeld. '+arrivalText+' Vier weitere KI-Flugzeuge sorgen für häufigere sichtbare Landungen und Starts (diese sind nicht buchbar).',options);
  return true;
}
function updateFlight(dt){
  if(!flight.plane)return;
  if(flight.side===1&&!france.built)createFranceRegion();
  if(flight.phase==='parked'){
    flight.phaseTime+=dt;
    flight.plane.position.set(airports[flight.stop].parkX,0,-220);
    flight.plane.rotation.y=flight.stop===0?0:Math.PI;
    flight.plane.rotation.z=0;
    if(flight.phaseTime>=AIRLINE_STAND_SECONDS){
      flight.phase='flying';flight.progress=0;flight.phaseTime=0;
      if(flight.onboard){toast('🛫 Start! Wir fliegen nach '+airports[1-flight.stop].country+'.',4);}
    }
  }else{
    flight.progress=Math.min(1,flight.progress+dt/AIRLINE_TRAVEL_SECONDS);
    if(flight.stop===0&&flight.progress>.40&&!france.built)createFranceRegion();
    const a=airports[flight.stop],b=airports[1-flight.stop],t=flight.progress;
    flight.plane.position.set(a.parkX+(b.parkX-a.parkX)*t,Math.sin(Math.PI*t)*148,-220);
    flight.plane.rotation.y=flight.stop===0?0:Math.PI;
    flight.plane.rotation.z=(flight.stop===0?1:-1)*.11*Math.cos(Math.PI*t);
    if(t>=1){
      flight.stop=1-flight.stop;flight.phase='parked';flight.phaseTime=0;flight.progress=0;
      flight.plane.rotation.z=0;
      if(flight.onboard){
        flight.onboard=false;flight.side=flight.stop;
        player.x=airports[flight.side].gate.x;player.z=airports[flight.side].gate.z;
        player.y=0;player.vertical=0;avatar.group.visible=true;avatar.group.position.set(player.x,0,player.z);
        player.cameraYaw=flight.side===1?Math.PI/2:0;player.camPitch=.12;save();renderHUD();
        toast(flight.side===1?'🇫🇷 Bienvenue en France! Neue, genauso große Landschaft: Dörfer, Weinberge, Fluss, Château!':'🇩🇪 Willkommen zurück in CITY!',5);
      }
    }
  }
  if(flight.onboard){
    player.x=flight.plane.position.x;player.z=flight.plane.position.z;
    avatar.group.visible=false;
  }
}
function createAirports(){
  airports.slice(0,1).forEach((a,i)=>{
    const {x,z}=a.terminal,runway=a.runway;
    box(scene,365,.08,110,'#546167',runway.x,.02,runway.z);
    box(scene,270,.11,48,'#343d44',runway.x,.10,runway.z);
    for(let xx=runway.x-118;xx<runway.x+120;xx+=24)box(scene,11,.13,.7,'#eff0e5',xx,.21,runway.z);
    for(const dz of [-22,22])for(let xx=runway.x-127;xx<runway.x+130;xx+=20)
      box(scene,2,.22,.35,'#fff9bb',xx,.23,runway.z+dz);
    box(scene,103,.18,56,'#8d9fa8',x,.10,z);
    box(scene,88,11,36,i?'#b8c3c6':'#c6d0d3',x,5.5,z);
    box(scene,94,1.1,43,'#516772',x,11.5,z);
    const glass=new THREE.MeshStandardMaterial({color:'#83b8ce',roughness:.19,metalness:.14,transparent:true,opacity:.48});
    box(scene,78,7,.17,null,x,5,z+18.3,glass);
    for(let k=-3;k<=3;k++)box(scene,.4,7,.3,'#d2e0e3',x+k*10,5,z+18.45);
    box(scene,20,1.8,7,'#e6e2cb',x,1,z+22);
    const towerX=x+44;
    cyl(scene,4.0,27,'#99b1be',towerX,13.5,z-10);
    box(scene,13,4,13,'#405965',towerX,29,z-10);
    box(scene,15,.7,15,'#253743',towerX,31.4,z-10);
    sign(i?'FRANCE – RIVIÈRE':'CITY AIRPORT',x,13.2,z+19.5,45,'#f2f5ff','#1f557c');
    sign('FLUGTICKETS',a.gate.x,4.3,a.gate.z-3.5,15,'#ffeaba','#28558b');
    box(scene,2.8,4.2,2.0,'#3166ae',a.gate.x,2.1,a.gate.z-4);
    box(scene,1.7,1.2,.15,'#99d6ef',a.gate.x,2.65,a.gate.z-5.05);
    for(let k=0;k<5;k++){
      const traveler=makeHuman(k%2?'#527089':'#b36d55');
      traveler.group.position.set(x-26+k*12,0,z+24);
      scene.add(traveler.group);
    }
    solids.push({x,z:z-3,w:88,d:36});
  });
  box(scene,410,.10,18,'#43545b',560,.07,-105);

}

/* France is a second, separately sized 2,600 × 1,250 3D region.
   Built just once during descent or when a previously saved French session loads.
   Shared geometry and instanced field/trees keep the iPad draw-call budget sensible.
*/
function riverX(z){return 3605+35*Math.sin(z/133);}
function riverCollision(x,z,radius=1){
  if(france.bridges.some(b=>Math.abs(z-b)<13-radius*.15))return false;
  return Math.abs(x-riverX(z))<23+radius;
}
function franceInstanced(color,w,h,d,positions){
  if(!positions.length)return;
  const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(w,h,d),material(color),positions.length);
  const obj=new THREE.Object3D();
  for(let i=0;i<positions.length;i++){
    const p=positions[i];obj.position.set(p.x,p.y,p.z);
    obj.rotation.y=p.yaw||0;obj.scale.set(p.sx||1,p.sy||1,p.sz||1);
    obj.updateMatrix();mesh.setMatrixAt(i,obj.matrix);
  }
  mesh.instanceMatrix.needsUpdate=true;
  mesh.frustumCulled=false;
  scene.add(mesh);
  return mesh;
}
function frenchVilla(x,z,w=19,d=17,roof='#ac745f',walls='#ead8bd'){
  const height=6+Math.floor(rng()*2)*2;
  box(scene,w,height,d,walls,x,height/2,z);
  // Distinctive Provençal pitched red-tile roof, shutters and veranda.
  const half=(w+3)/2;
  const left=box(scene,half,.55,d+3,roof,x-half/2+.3,height+1.1,z);
  const right=box(scene,half,.55,d+3,roof,x+half/2-.3,height+1.1,z);
  left.rotation.z=-.29;right.rotation.z=.29;
  for(const side of [-1,1]){
    box(scene,2.8,2.7,.17,'#76a9b6',x+side*w*.27,3.9,z-d/2-.19);
    box(scene,.42,2.8,.22,'#496b7f',x+side*w*.27-1.7,3.9,z-d/2-.3);
    box(scene,.42,2.8,.22,'#496b7f',x+side*w*.27+1.7,3.9,z-d/2-.3);
  }
  box(scene,2.8,4,.17,'#966c52',x,2.1,z-d/2-.22);
  box(scene,6,.25,3.6,'#beab8a',x,.18,z-d/2-1.6);
  solids.push({x,z,w,d});
}
function frenchVillage(name,x,z,count){
  const warm=['#f1e0c5','#e5d5c0','#dbbda3','#e9cbbb','#f0dccd'];
  const roofs=['#aa7762','#b96955','#896c61'];
  // Small pedestrian square and a fountain.
  box(scene,70,.18,65,'#c2b49d',x,.10,z);
  cyl(scene,4,.55,'#8eabae',x,.35,z);
  cyl(scene,2.2,2.1,'#a3c4c6',x,1.1,z);
  cyl(scene,.42,4,'#d0d1c6',x,3,z);
  for(let i=0;i<count;i++){
    const ang=2*Math.PI*i/count;
    const px=x+Math.cos(ang)*(47+Math.floor(i%3)*18);
    const pz=z+Math.sin(ang)*(44+Math.floor(i%4)*19);
    frenchVilla(px,pz,15+(i%3)*3,14+(i%2)*3,roofs[i%roofs.length],warm[i%warm.length]);
  }
  frontSign(name,x,9,z-36,34,'#f5e9c7','#54735d');
  france.landmarks.push({name,x,z});
}
function frenchTreesAndFields(){
  // Vast vineyard plots on the west and south of Rivière. Instanced objects
  // are efficiently drawn with just a few geometry/material batches.
  const vines=[],lavender=[],cypresses=[],trunks=[],oliveTrees=[];
  const plots=[
    {x:2590,z:310,cols:23,rows:16,dx:11,dz:13},
    {x:3140,z:388,cols:25,rows:12,dx:11,dz:14},
    {x:3930,z:410,cols:26,rows:12,dx:12,dz:13},
    {x:4270,z:395,cols:18,rows:13,dx:12,dz:13},
    {x:2380,z:-375,cols:20,rows:13,dx:12,dz:13}
  ];
  for(const plot of plots){
    box(scene,plot.cols*plot.dx+8,.12,plot.rows*plot.dz+8,'#b7a184',plot.x+plot.cols*plot.dx/2,.02,plot.z+plot.rows*plot.dz/2);
    for(let row=0;row<plot.rows;row++)for(let col=0;col<plot.cols;col++){
      const x=plot.x+col*plot.dx,z=plot.z+row*plot.dz;
      if(x>3400&&x<3655)continue;
      const p={x,y:.8,z};(row%4===0?lavender:vines).push(p);
    }
  }
  const forestZones=[
    {x:4535,z:-350,w:175,d:160,n:54},
    {x:4550,z:280,w:160,d:115,n:35},
    {x:2370,z:150,w:130,d:165,n:28},
    {x:3235,z:-485,w:225,d:92,n:28}
  ];
  for(const forest of forestZones)for(let k=0;k<forest.n;k++){
    const x=forest.x+(rng()-.5)*forest.w,z=forest.z+(rng()-.5)*forest.d;
    if(france.roadsZ.some(r=>Math.abs(z-r)<16)||france.roadsX.some(r=>Math.abs(x-r)<15)||Math.abs(x-riverX(z))<38)continue;
    cypresses.push({x,y:6+rng()*2,z,sx:.7+rng()*.45,sy:.8+rng()*.6,sz:.7+rng()*.45});
    trunks.push({x,y:2,z});
    if(k%5===0)obstacles.push({x,z,r:1.5});
  }
  for(let i=0;i<74;i++){
    const x=2350+rng()*2250,z=-550+rng()*1040;
    if(Math.abs(x-riverX(z))<40||france.roadsZ.some(r=>Math.abs(z-r)<25)||france.roadsX.some(r=>Math.abs(x-r)<23))continue;
    oliveTrees.push({x,y:3.2,z});
    trunks.push({x,y:1.7,z});
  }
  franceInstanced('#49764e',3.3,1.5,2.5,vines);
  franceInstanced('#9881ae',3.1,1.1,2.8,lavender);
  franceInstanced('#436d51',3.7,11,3.7,cypresses);
  franceInstanced('#547754',7,6.2,7,oliveTrees);
  franceInstanced('#775f4c',.7,3.4,.7,trunks);
}
function frenchLandmarks(){
  // Stone château, chapel, market stalls and a hilltop viewpoint.
  const castleX=4260,castleZ=-360;
  box(scene,108,.18,100,'#c1b39c',castleX,.10,castleZ);
  box(scene,74,16,40,'#e5d6b5',castleX,8.2,castleZ);
  box(scene,81,1.5,45,'#9c6c58',castleX,17,castleZ);
  for(const side of [-1,1]){
    cyl(scene,7,23,'#c6b89d',castleX+side*38,11.6,castleZ-10);
    const roof=new THREE.Mesh(new THREE.ConeGeometry(9,9,10),material('#8d6b63'));
    roof.position.set(castleX+side*38,27,castleZ-10);scene.add(roof);
    for(let n=0;n<3;n++)box(scene,3,5,.25,'#5e7887',castleX+side*26,5+n*5,castleZ-20.2);
  }
  solids.push({x:castleX,z:castleZ,w:75,d:40});
  frontSign('CHÂTEAU DE RIVIÈRE',castleX,23,castleZ-23,37,'#fff8df','#72584d');
  france.landmarks.push({name:'Château',x:castleX,z:castleZ});
  const chapelX=3990,chapelZ=270;
  box(scene,24,13,33,'#e8d9bf',chapelX,6.5,chapelZ);
  box(scene,26,1.0,35,'#ab705d',chapelX,13.7,chapelZ);
  box(scene,8,25,8,'#e0d3be',chapelX,12.5,chapelZ-16);
  const steeple=new THREE.Mesh(new THREE.ConeGeometry(7,9,6),material('#96705e'));
  steeple.position.set(chapelX,29,chapelZ-16);scene.add(steeple);
  frontSign('ÉGLISE',chapelX,18,chapelZ-17,15,'#fff5d3','#67735e');
  solids.push({x:chapelX,z:chapelZ,w:24,d:33});
  france.landmarks.push({name:'Église',x:chapelX,z:chapelZ});
  // Market near the eastern village.
  const marketX=4140,marketZ=115;
  for(let i=0;i<5;i++){
    const xx=marketX+(i-2)*13;
    box(scene,9,1.0,6,'#a38162',xx,.62,marketZ);
    box(scene,10,.35,7,i%2?'#b26f59':'#6c9b85',xx,4.1,marketZ);
    for(const sid of [-1,1])for(const zd of [-1,1])
      box(scene,.25,4,.25,'#e0d9c4',xx+sid*4.5,2.0,marketZ+zd*3);
  }
  frontSign('MARCHÉ PROVENÇAL',marketX,6.8,marketZ-11,38,'#fff6df','#6a7963');
  france.landmarks.push({name:'Marché',x:marketX,z:marketZ});
  for(const m of [
    {x:4685,z:-455,r:75,h:70},
    {x:4640,z:490,r:96,h:95},
    {x:2310,z:-480,r:80,h:62}
  ]){
    const hill=new THREE.Mesh(new THREE.ConeGeometry(m.r,m.h,10,3),material('#899883'));
    hill.position.set(m.x,m.h/2,m.z);scene.add(hill);
    mountainBases.push({x:m.x,z:m.z,r:m.r*.7});
  }
  sign('FRANCE – RÉGION RIVIÈRE',3215,10,100,39,'#f9e8be','#415f62');
}
// Cars in France: local traffic and a separately buyable French selection.
function createFrenchCarMarket(){
  if(france.carMarket)return;
  const x=3090,z=243,front=z-23;
  box(scene,70,.20,51,'#b7b2a1',x,.13,z);
  for(const side of [-1,1]){
    box(scene,1.1,7.8,46,'#ded4c4',x+side*32,3.9,z);
    solids.push({x:x+side*32,z,w:1.1,d:46});
    box(scene,22,7.8,1,'#e6d9c8',x+side*21,3.9,front);
    solids.push({x:x+side*21,z:front,w:22,d:1});
  }
  box(scene,65,8,.95,'#e1d7c7',x,4,z+23);
  solids.push({x,z:z+23,w:65,d:.95});
  const roof=box(scene,68,.65,48,'#956f58',x,8.35,z);
  frontSign('AUTOS RIVIÈRE',x,9.3,front-1,31,'#fff2dc','#42637c');
  box(scene,150,.13,17,'#737d7a',x-24,.09,183);
  for(const dx of [-24,0,24])box(scene,12,.16,.3,'#f1e7d5',x+dx,.18,188);
  const defs=[
    {name:'Renault 5',x:x-24,z:181,color:'#65a6a8',price:690,kind:'standard'},
    {name:'Peugeot 3008',x:x,z:181,color:'#858f76',price:1150,kind:'suv'},
    {name:'Citroën C3',x:x+24,z:181,color:'#c97768',price:790,kind:'standard'}
  ];
  for(const def of defs){
    const owned=state.purchasedModels.includes(def.name);
    const car=addHeroCar(def.x,def.z,def.color,def.name,def.price,owned,false,false,def.kind);
    car.group.visible=owned;
    car.heading=0;france.cars.push(car);
    frontSign(def.name,def.x,4.0,def.z-7,17,'#fff4d7','#3a6070');
  }
  france.carMarket={x,z,front,roof,cars:france.cars};
  france.landmarks.push({name:'Autos Rivière',x,z:front});
}
function frenchCarMarketAction(){
  if(!france.carMarket||player.car||!near(player,{x:france.carMarket.x,z:france.carMarket.front-4},17))return false;
  const options=france.cars.map(car=>({
    label:car.owned?'✅ '+car.name+' gehört dir':'🚗 '+car.name+' · '+car.price+' €',
    disabled:car.owned,
    run:()=>spend(car.price,()=>{
      car.owned=true;car.group.visible=true;
      if(!state.purchasedModels.includes(car.name))state.purchasedModels.push(car.name);
      toast('🚗 '+car.name+' gekauft! Er steht draußen auf dem französischen Parkplatz.',4);
    })
  }));
  options.push({label:'Schließen',run:()=>{}});
  openModal('🇫🇷 Autos Rivière','Kaufe hier französische Autos mit Spielgeld. Gekaufte Fahrzeuge kannst du draußen mit F / AUTO fahren.',options);
  return true;
}
function createFrenchTraffic(){
  if(france.trafficCreated)return;
  france.trafficCreated=true;
  const hues=['#78a6af','#dfb67a','#8493ab','#c98577','#638d79','#e5e4d7'];
  for(let i=0;i<16;i++){
    const horizontal=i<10,axis=horizontal?'x':'z';
    const road=horizontal?france.roadsZ[i%france.roadsZ.length]:
      france.roadsX[(i-10)%france.roadsX.length];
    const dir=i%2===0?1:-1;
    const x=horizontal?2380+(i*137)%2210:road+(dir>0?2.8:-2.8);
    const z=horizontal?road+(dir>0?-3:3):(-408+(i*97)%785);
    const kinds=['standard','suv','standard','porsche','lamborghini'];
    const model=createCar(hues[i%hues.length],i%5===3,kinds[i%kinds.length]);
    model.group.position.set(x,0,z);scene.add(model.group);
    traffic.push({g:model.group,x,z,axis,dir,speed:8+(i%6)*1.8,
      french:true,style:kinds[i%kinds.length],driver:null});
  }
  france.landmarks.push({name:'Verkehr in Frankreich',x:4200,z:150});
}

function createFranceRegion(){
  if(france.built)return;
  france.built=true;
  france.ground=box(scene,france.w,.5,france.d,'#9aab76',france.x,-.43,0);
  box(scene,2550,.15,155,'#c3af8f',france.x,.01,515);
  // Country-wide riverside with three driveable road bridges.
  const riverPieces=[],riverBanks=[];
  for(let z=-600;z<=600;z+=22){
    const center=riverX(z);
    riverPieces.push({x:center,y:.13,z,yaw:Math.atan2(riverX(z+11)-riverX(z-11),22)});
    riverBanks.push({x:center-28,y:.05,z},{x:center+28,y:.05,z});
  }
  franceInstanced('#4495af',45,.12,23,riverPieces);
  franceInstanced('#a5b391',8,.15,23,riverBanks);
  // Road markings use instancing to keep mobile draw calls low.
  const horizontalDashes=[],verticalDashes=[];
  // Real drivable asphalt roads, crossing via bridges above the river.
  for(const z of france.roadsZ){
    box(scene,2430,.14,19,'#596365',3500,.10,z);
    box(scene,2430,.15,2.1,'#c9bbaa',3500,.12,z-10.3);
    box(scene,2430,.15,2.1,'#c9bbaa',3500,.12,z+10.3);
    box(scene,94,.24,21,'#778186',riverX(z),.33,z);
    for(let k=-1150;k<=1150;k+=24){
      if(Math.abs(k+3500-riverX(z))<47)continue;
      horizontalDashes.push({x:3500+k,y:.20,z});
    }
  }
  for(const x of france.roadsX){
    box(scene,17,.14,960,'#596365',x,.10,-5);
    for(let z=-450;z<460;z+=25)
      if(!france.roadsZ.some(r=>Math.abs(r-z)<24))
        verticalDashes.push({x,y:.20,z});
  }
  franceInstanced('#e1e1cf',10,.18,.42,horizontalDashes);
  franceInstanced('#e1e1cf',.4,.16,9,verticalDashes);
  for(const b of france.bridges){
    const bx=riverX(b);
    for(const bank of [-1,1]){
      box(scene,94,1.3,.75,'#d1d5cd',bx,1.0,b+bank*10.8);
      box(scene,94,.25,.7,'#e9e7dc',bx,1.84,b+bank*10.8);
    }
  }
  frenchTreesAndFields();
  frenchVillage('VILLAGE DES VIGNES',3220,64,9);
  frenchVillage('RIVIÈRE CENTRE',4080,76,12);
  frenchVillage('SAINT-LAURENT',4550,-35,8);
  frenchLandmarks();
  // Country-specific airport: identical ticket/boarding functionality, but distinct scenery.
  createFrenchAirport();
  createFrenchCarMarket();
  createFrenchTraffic();
  france.rental=addHeroCar(2874,-104,'#477e98','Rivière Mietwagen',0,false,false,true);
  sign('VOITURE DE LOCATION',2885,5,-94,24,'#fff3dd','#336878');
  france.jobMarker=marker(2884,-80,'#bfffa8');
  france.targetMarker=marker(4100,150,'#b6f97d');
  france.targetMarker.visible=false;
  for(const [i,pos] of [
    [0,[2840,-85]],[1,[2860,-95]],[2,[2885,-80]],[3,[2910,-105]],[4,[2945,-103]],
    [5,[3170,65]],[6,[3220,150]],[7,[3800,150]],[8,[4080,80]],
    [9,[4260,-360]],[10,[4550,100]]
  ]){
    const p=sphere(scene,.72,'#f6cc55',pos[0],1.4,pos[1]);
    p.scale.set(1,.20,1);
    collectibles.push({x:pos[0],z:pos[1],obj:p,taken:false,phase:20+i});
  }
  france.landmarks.push({name:'Aéroport Rivière',x:airports[1].gate.x,z:airports[1].gate.z});
}
function createFrenchAirport(){
  const a=airports[1],{x,z}=a.terminal,runway=a.runway;
  box(scene,430,.12,112,'#9c9f9c',runway.x,.08,runway.z);
  box(scene,300,.15,50,'#454f54',runway.x,.16,runway.z);
  for(let xx=runway.x-135;xx<=runway.x+135;xx+=26)
    box(scene,12,.17,.72,'#f6eee0',xx,.25,runway.z);
  for(const side of [-1,1]){
    for(let xx=runway.x-135;xx<runway.x+135;xx+=22)
      box(scene,1.8,.25,.40,'#ffe8ac',xx,.27,runway.z+side*23);
  }
  box(scene,110,.25,58,'#b2aaa0',x,.11,z);
  box(scene,93,11,38,'#dbcbb9',x,5.5,z);
  box(scene,100,.85,44,'#765e56',x,11.55,z);
  const glass=new THREE.MeshStandardMaterial({color:'#80b5c5',roughness:.2,metalness:.13,transparent:true,opacity:.49});
  box(scene,79,7,.2,null,x,5,z+19.2,glass);
  for(let i=-3;i<=3;i++)box(scene,.4,7,.25,'#eaded2',x+i*11,5,z+19.3);
  const towerX=x+43;
  cyl(scene,4.3,25,'#b7ad9f',towerX,12.5,z-12);
  box(scene,14,3.9,14,'#456277',towerX,27.1,z-12);
  box(scene,15,.7,15,'#566c79',towerX,29.4,z-12);
  sign('RIVIÈRE – FRANCE',x,14.1,z+20,38,'#ffecd2','#506b79');
  box(scene,3.4,4,2.3,'#3964a3',a.gate.x,2,a.gate.z-4);
  box(scene,2.2,1.1,.12,'#a2e1e9',a.gate.x,2.4,a.gate.z-5.2);
  sign('BILLETS / FLUGTICKETS',a.gate.x,5.2,a.gate.z-7,24,'#fff3d5','#385a79');
  box(scene,260,.13,18,'#636961',a.gate.x+130,.11,-105);
  solids.push({x,z:z-3,w:93,d:38});
  for(let i=0;i<4;i++){
    const traveler=makeHuman(i%2?'#9f786b':'#637f83');
    traveler.group.position.set(x-30+i*15,0,z+29);
    scene.add(traveler.group);
  }
  sign('BIENVENUE EN FRANCE',x+14,8,-52,35,'#fff5c9','#567560');
}
function startFrenchDelivery(){
  if(france.activeJob){toast('📦 Bringe zuerst dein französisches Paket zum Markt!',3);return;}
  france.activeJob=true;france.targetMarker.visible=true;
  toast('🇫🇷 Paket übernommen! Fahre zum grünen Marktmarker. Belohnung: 200 €.',4);renderHUD();
}
function finishFrenchDelivery(){
  if(!france.activeJob)return;
  france.activeJob=false;france.targetMarker.visible=false;
  france.deliveries++;state.cash+=200;save();renderHUD();
  toast('🇫🇷 Livraison réussie! +200 € Spielgeld.',5);
}
function franceAction(){
  if(!france.built||player.x<2200)return false;
  if(frenchCarMarketAction())return true;
  if(!player.car&&near(player,{x:2884,z:-80},10)){startFrenchDelivery();return true;}
  if(france.activeJob&&!player.car&&near(player,{x:4100,z:150},20)){
    finishFrenchDelivery();return true;
  }
  return false;
}


function createBusModel(color='#e8cc5a',line='1'){
  const group=new THREE.Group(),paint=material(color,.57,.14);
  // A city bus with rounded ends, curved roof, transparent windows and
  // a walkable-looking, modelled driver/passenger area.
  box(group,3.55,.37,11.5,'#485a60',0,.76,0);
  box(group,3.38,.29,11.2,'#d7e5df',0,3.77,0);
  for(const z of [-5.2,5.2]){
    const cap=new THREE.Mesh(new THREE.SphereGeometry(1.78,14,10),paint);
    cap.scale.set(.98,1.05,.42);
    cap.position.set(0,2.1,z);group.add(cap);
  }
  for(const side of [-1,1]){
    box(group,.16,.85,10.7,color,side*1.72,1.25,0);
    box(group,.16,.45,10.9,color,side*1.72,3.53,0);
    for(let i=0;i<5;i++){
      const window=new THREE.Mesh(
        new THREE.PlaneGeometry(1.82,1.55),
        new THREE.MeshStandardMaterial({color:'#6daec2',roughness:.22,transparent:true,opacity:.43,side:THREE.DoubleSide}));
      window.position.set(side*1.81,2.55,-4+i*2.0);
      window.rotation.y=Math.PI/2;group.add(window);
    }
    for(const z of [-3.6,3.6]){
      const wheel=cyl(group,.65,.31,'#30363b',side*1.78,.65,z);
      wheel.rotation.z=Math.PI/2;
      const hub=cyl(group,.3,.32,'#b4c3c4',side*1.79,.65,z);hub.rotation.z=Math.PI/2;
    }
  }
  box(group,3.36,.63,11.1,null,0,1.10,0,paint);
  for(const z of [-5.7,5.7]){
    const pane=new THREE.Mesh(new THREE.PlaneGeometry(2.95,1.67),
      new THREE.MeshStandardMaterial({color:'#82b7cf',roughness:.19,transparent:true,opacity:.53,side:THREE.DoubleSide}));
    pane.position.set(0,2.65,z);group.add(pane);
  }
  for(const x of [-1.25,1.25])for(const z of [-3.8,-1.7,.4,2.5]){
    box(group,.84,.18,.95,'#4d8192',x,1.48,z);
    box(group,.85,.82,.16,'#3f7184',x,1.91,z+.44);
  }
  const driver=makeHuman('#355f72','#cda381');
  driver.group.scale.set(.72,.72,.72);driver.group.position.set(-1.0,1.1,-4.45);
  group.add(driver.group);
  const led=frontSign('BUS '+line,0,4.07,-5.78,2.9,'#ffec9f','#15344a',group);
  for(const x of [-1.20,1.20]){
    const light=sphere(group,.32,'#ffe7b0',x,1.35,-5.75);
    light.scale.set(1,.66,.32);
  }
  return group;
}
function createCityBuses(){
  for(const [index,stop] of busStops.entries()){
    const postX=stop.x+7,postZ=stop.z+7,y=swWorld.elevation(postX,postZ);
    cyl(scene,.18,4.1,'#53717d',postX,y+2.05,postZ);
    const head=new THREE.Mesh(new THREE.SphereGeometry(.55,12,10),material('#d9b752'));
    head.position.set(postX,y+4.15,postZ);head.scale.set(1,.20,1);scene.add(head);
    frontSign('H · '+stop.name,postX,y+5,postZ-1.0,12,'#eafff5','#225a71');
    box(scene,5,.44,1.75,'#8b9b9e',postX+2,y+.28,postZ+3);
  }
  for(const [i,index] of [0,4].entries()){
    const start=busStops[index];
    const g=createBusModel(i===0?'#ead15a':'#77b3d2',String(i+1));
    g.position.set(start.x,swWorld.elevation(start.x,start.z),start.z);scene.add(g);
    cityBuses.push({group:g,x:start.x,z:start.z,heading:i===0?Math.PI/2:-Math.PI/2,
      speed:i===0?18:17,stopIndex:index,dwell:8,routeId:i+1,boarded:false,
      path:swWorld.route(start,busStops[(index+1)%busStops.length]),waypoint:1});
  }
}

function nearestBusStop(){
  if(player.car||rail.onboard||flight.onboard)return -1;
  return busStops.findIndex(stop=>near(player,stop,20));
}
function busAtStop(index){
  return cityBuses.find(bus=>bus.stopIndex===index&&bus.dwell>0&&
    Math.hypot(bus.x-busStops[index].x,bus.z-busStops[index].z)<2);
}
function busAction(){
  if(busRide.bus){
    const bus=busRide.bus,stop=busStops[bus.stopIndex];
    const canExit=bus.dwell>0&&near(bus,stop,2);
    openModal('🚌 Stadtbus – Linie '+bus.routeId,
      'Du fährst gerade mit dem Bus durch CITY. Nächster Halt: '+busStops[(bus.stopIndex+1)%busStops.length].name+
      '. Bei einer Haltestelle kannst du aussteigen.',
      [{label:'🚶 An Haltestelle '+stop.name+' aussteigen',primary:true,disabled:!canExit,run:()=>{
        if(!(bus.dwell>0&&near(bus,stop,2)))return;
        busRide.bus=null;bus.boarded=false;
        if(firstPerson)changeCamera();
        player.x=stop.x+12;player.z=stop.z+12;
        avatar.group.position.set(player.x,0,player.z);
        avatar.group.visible=true;renderHUD();
        toast('🚌 Ausgestiegen: '+stop.name,3);
      }},{label:'Weiterfahren',run:()=>{}}]);
    return true;
  }
  const i=nearestBusStop();if(i<0)return false;
  const bus=busAtStop(i),stop=busStops[i];
  const options=[];
  if(bus){
    options.push({label:'🚌 In Linie '+bus.routeId+' einsteigen · kostenlos',primary:true,run:()=>{
      if(!busAtStop(i)||busRide.bus)return;
      busRide.bus=bus;bus.boarded=true;busRide.seat=0;
      if(!firstPerson)changeCamera();
      avatar.group.visible=false;player.cameraYaw=bus.heading;renderHUD();
      toast('🚌 Eingestiegen! Nächster Halt: '+busStops[(i+1)%busStops.length].name,4);
    }});
  }else{
    options.push({label:'🕒 Gerade kein Bus an der Haltestelle',disabled:true,run:()=>{}});
  }
  options.push({label:'Schließen',run:()=>{}});
  openModal('🚏 Haltestelle '+stop.name,
    'Linie 1 und 2 fahren in Deutschland über Stadtzentrum, EDEKA, Flughafen, Neustadt, Parkhaus, Stadtpark, Atlantikstrand und Schwarzwald-Wanderweg. Halte Ausschau nach den fahrenden Bussen.',options);
  return true;
}
function updateCityBuses(dt){
  for(const bus of cityBuses){
    if(bus.dwell>0)bus.dwell=Math.max(0,bus.dwell-dt);
    else{
      if(!bus.path?.length){
        bus.path=swWorld.route(busStops[bus.stopIndex],busStops[(bus.stopIndex+1)%busStops.length]);
        bus.waypoint=1;
      }
      let remaining=bus.speed*dt,guard=0;
      while(remaining>0&&guard++<35){
        const target=bus.path[bus.waypoint];
        if(!target){
          bus.stopIndex=(bus.stopIndex+1)%busStops.length;
          const stop=busStops[bus.stopIndex];
          bus.x=stop.x;bus.z=stop.z;bus.dwell=8;
          bus.path=swWorld.route(stop,busStops[(bus.stopIndex+1)%busStops.length]);
          bus.waypoint=1;
          if(busRide.bus===bus)toast('🚏 '+stop.name+' erreicht. E / AKTION zum Aussteigen.',3);
          break;
        }
        const dx=target[0]-bus.x,dz=target[1]-bus.z,dist=Math.hypot(dx,dz);
        if(dist<.05){bus.waypoint++;continue;}
        const heading=Math.atan2(dx,-dz),old=bus.heading;
        bus.heading=heading;
        if(busRide.bus===bus){
          let delta=heading-old;
          while(delta>Math.PI)delta-=Math.PI*2;
          while(delta< -Math.PI)delta+=Math.PI*2;
          player.cameraYaw+=delta;
        }
        const moved=Math.min(remaining,dist);
        bus.x+=dx/dist*moved;bus.z+=dz/dist*moved;
        remaining-=moved;
        if(moved>=dist-.001)bus.waypoint++;
      }
    }
    bus.group.position.set(bus.x,swWorld.elevation(bus.x,bus.z),bus.z);
    bus.group.rotation.y=-bus.heading;
  }
  if(busRide.bus){
    const bus=busRide.bus;player.x=bus.x;player.z=bus.z;
    player.y=swWorld.elevation(bus.x,bus.z);
    avatar.group.visible=false;
  }
}

function pedestrianGreen(axis){
  const cycle=elapsed%24;
  return axis==='x'?cycle<10:(cycle>=12&&cycle<22);
}
function createPedestrianLights(){
  const corners=[[0,0],[-105,0],[105,0],[0,-105],[0,105]];
  for(const [x,z] of corners){
    for(const axis of ['x','z']){
      const walkX=axis==='x'?x-13.2:x+13.2;
      const walkZ=axis==='x'?z+13.3:z-13.2;
      cyl(scene,.15,4.7,'#6b8791',walkX,2.35,walkZ);
      box(scene,1.15,2.10,.66,'#233a42',walkX,3.55,walkZ);
      const red=sphere(scene,.38,'#f64d51',walkX,4.06,walkZ-.37);
      const green=sphere(scene,.38,'#39894d',walkX,3.03,walkZ-.37);
      // Mark the zebra crossing across the relevant road, not just its sign.
      for(let k=-3;k<=3;k++){
        if(axis==='x')box(scene,2.15,.09,1.7,'#e6e9df',x+k*2.55,.18,z+13.4);
        else box(scene,1.7,.09,2.15,'#e6e9df',x+13.4,.18,z+k*2.55);
      }
      pedestrianLights.push({axis,x,z,red,green});
      // One walker at every zebra crossing, waiting at its traffic lights.
      const ped=makeHuman('#6f8b96','#c39b7e');
      ped.group.scale.set(.84,.84,.84);scene.add(ped.group);
      const w={axis,x,z,offset:-11.5,dir:1,speed:2.6,group:ped.group,legs:ped.legs};
      crosswalkers.push(w);
      ped.group.position.set(axis==='x'?x-11.5:x+13.4,0,axis==='x'?z+13.4:z-11.5);
    }
  }
}
function updatePedestrianLights(dt){
  for(const signal of pedestrianLights){
    const walk=pedestrianGreen(signal.axis);
    signal.red.material=material(walk?'#54282c':'#ff343a',.35);
    signal.green.material=material(walk?'#55f17b':'#23583e',.35);
  }
  for(const w of crosswalkers){
    const walk=pedestrianGreen(w.axis);
    if(walk){
      w.offset+=w.dir*w.speed*dt;
      if(w.offset>11.5){w.offset=11.5;w.dir=-1;}
      if(w.offset< -11.5){w.offset=-11.5;w.dir=1;}
    }
    const nx=w.axis==='x'?w.x+w.offset:w.x+13.4;
    const nz=w.axis==='x'?w.z+13.4:w.z+w.offset;
    w.group.position.set(nx,0,nz);
    w.group.rotation.y=w.axis==='x'?(w.dir>0?-Math.PI/2:Math.PI/2):(w.dir>0?Math.PI:0);
    for(const [k,leg] of w.legs.entries())leg.rotation.x=walk?Math.sin(elapsed*10)*(k===0?.29:-.29):0;
  }
}

function createTrafficLights(){
  // Signals switch in two alternating phases: red really stops approaching cars.
  for(const cross of [[0,0],[-105,0],[105,0],[0,-105],[0,105]]){
    const [x,z]=cross;
    for(const side of [-1,1]){
      const postX=x+side*12.3,postZ=z+side*12.3;
      cyl(scene,.2,7,'#506872',postX,3.5,postZ);
      const housing=box(scene,1.1,3.0,.7,'#25313a',postX,7.2,postZ);
      const lamps=[];
      for(const [i,color] of ['#fa3c3c','#f0c148','#50f07a'].entries()){
        const lamp=sphere(scene,.36,color,postX,8.2-i*1.0,postZ-.43);
        lamps.push(lamp);
      }
      trafficLights.push({x,z,axis:side===-1?'x':'z',lamps});
      obstacles.push({x:postX,z:postZ,r:.60});
    }
  }
  createPedestrianLights();
}
function signalGreen(axis){
  const cycle=(elapsed%24);
  return axis==='x'?cycle<10:(cycle>=12&&cycle<22);
}
function updateTrafficLights(dt){
  for(const s of trafficLights){
    const green=signalGreen(s.axis);
    for(let i=0;i<3;i++)s.lamps[i].material=material(i===0?(green?'#482a30':'#ff2424'):i===1?((elapsed%24>=10&&elapsed%24<12)||(elapsed%24>=22)?'#ffe348':'#66542c'):(green?'#3afc63':'#21442f'),.4);
  }
  updatePedestrianLights(dt);
}
function makeBicycle(x,z,color='#32b0a8'){
  const g=new THREE.Group();
  g.userData.wheels=[];
  // Wheel planes run along the bicycle's direction of travel (Z).
  // Their axle points across the bike (X), not into the road like before.
  for(const offset of [-1.0,1.0]){
    const axle=new THREE.Group();
    axle.position.set(0,.63,offset);
    const tire=new THREE.Mesh(new THREE.TorusGeometry(.59,.105,8,18),material('#23272b'));
    tire.rotation.y=Math.PI/2;axle.add(tire);
    const rim=new THREE.Mesh(new THREE.TorusGeometry(.43,.055,7,18),material('#c7d1d6'));
    rim.rotation.y=Math.PI/2;axle.add(rim);
    for(let i=0;i<8;i++){
      const spoke=box(axle,.035,.035,.91,'#b1b8c0',0,0,0);
      spoke.rotation.x=i*Math.PI/8;
    }
    g.add(axle);g.userData.wheels.push(axle);
  }
  const frame=box(g,.13,.14,1.95,color,0,1.04,0);frame.rotation.x=.10;
  const beam=(ay,az,by,bz)=>{
    const dy=by-ay,dz=bz-az,bar=box(g,.10,.10,Math.hypot(dy,dz),color,0,(ay+by)/2,(az+bz)/2);
    bar.rotation.x=-Math.atan2(dy,dz);
  };
  beam(.63,1.0,1.7,-.15);
  beam(.63,-1.0,1.7,-.15);
  beam(.63,1.0,1.17,.23);
  beam(1.7,-.15,1.17,.23);
  box(g,.85,.10,.14,color,0,1.55,-.90);
  box(g,.85,.13,.3,'#252b31',0,1.32,.38);
  cyl(g,.1,.6,'#718b93',0,1.36,-.85);
  const rider=makeHuman('#6678a0','#d8ad88');rider.group.position.set(0,.50,.15);rider.group.scale.set(.7,.7,.7);g.add(rider.group);
  g.position.set(x,0,z);scene.add(g);return g;
}
function createBicycles(){
  if(!swWorld)return;
  const graph=swWorld.map,edges=graph.edges.filter(e=>e[3]===0&&e[2]>=38);
  for(let i=0;i<6;i++){
    const e=edges[(i*113+8)%edges.length],a=graph.points[e[0]],b=graph.points[e[1]];
    const model=makeBicycle(a[0],a[1],i%2?'#2ac3af':'#ce805b');
    bicycles.push({group:model,gp:true,a,b,progress:.1+(i%3)*.25,
      x:a[0],z:a[1],dir:i%2?1:-1});
  }
}

function updateBicycles(dt){
  for(const b of bicycles){
    if(b.gp){
      const dx=b.b[0]-b.a[0],dz=b.b[1]-b.a[1],len=Math.max(1,Math.hypot(dx,dz));
      b.progress+=b.dir*dt*3.2/len;
      if(b.progress>1){b.progress=1;b.dir=-1;}
      if(b.progress<0){b.progress=0;b.dir=1;}
      b.x=b.a[0]+dx*b.progress;b.z=b.a[1]+dz*b.progress;
      b.group.position.set(b.x,swWorld.elevation(b.x,b.z),b.z);
      b.group.rotation.y=-Math.atan2(dx*b.dir,-dz*b.dir);
    }else{
      b.z+=b.dir*dt*3.2;
      if(b.z>344)b.z=-344;if(b.z< -344)b.z=344;
      b.group.position.set(b.x,0,b.z);
      b.group.rotation.y=b.dir<0?0:Math.PI;
    }
    for(const axle of b.group.userData.wheels||[])axle.rotation.x+=b.dir*dt*3.2/.59;
  }
}

function mustStopAtRed(x,z,heading,speed){
  if(speed<=0)return false;
  const horizontal=Math.abs(Math.sin(heading))>.70;
  for(const c of [[0,0],[-105,0],[105,0],[0,-105],[0,105]]){
    const [cx,cz]=c;
    if(horizontal){
      if(Math.abs(z-cz)>7||signalGreen('x'))continue;
      const d=cx-x,forward=Math.sign(Math.sin(heading));
      if(d*forward>0&&d*forward<18)return true;
    }else{
      if(Math.abs(x-cx)>7||signalGreen('z'))continue;
      const d=cz-z,forward=-Math.sign(Math.cos(heading));
      if(d*forward>0&&d*forward<18)return true;
    }
  }
  return false;
}
function buildCity() {
  for(const p of roads){
    box(scene,18,.09,760,'#3f5056',p,.03,0);
    box(scene,1140,.09,18,'#3f5056',170,.035,p);
    box(scene,2.3,.16,760,'#a8a9a2',p-10.3,.08,0);
    box(scene,2.3,.16,760,'#a8a9a2',p+10.3,.08,0);
    box(scene,1140,.16,2.3,'#a8a9a2',170,.08,p-10.3);
    box(scene,1140,.16,2.3,'#a8a9a2',170,.08,p+10.3);
    for(let t=-352;t<=352;t+=18){
      if(roads.some(other=>Math.abs(t-other)<18))continue;
      box(scene,.22,.12,8,'#d0cebf',p,.10,t);
      box(scene,8,.12,.22,'#d0cebf',t,.10,p);
    }
  }
  // New eastern residential district extends the street grid without
  // changing existing buildings, routes, or the airport approach.
  const eastRoadX=[630,735,840,945];
  for(const rx of eastRoadX){
    box(scene,18,.09,520,'#40535b',rx,.035,165);
    for(const sx of [-1,1])box(scene,2.3,.16,520,'#b0b4ae',rx+sx*10.4,.08,165);
    for(let zz=-70;zz<=418;zz+=21)
      if(![105,210,315,420].some(road=>Math.abs(road-zz)<15))
        box(scene,.24,.14,8,'#e1e4d8',rx,.13,zz);
  }
  for(const rz of [105,210,315,420]){
    box(scene,430,.09,18,'#40535b',742,.045,rz);
    for(const sz of [-1,1])box(scene,430,.15,2.2,'#b0b4ae',742,.09,rz+sz*10.4);
  }
  for(const x of [577.5,682.5,787.5,892.5])
    for(const z of [157.5,262.5,367.5]){
      // Twelve more actual neighborhoods with solid buildings and sidewalks.
      box(scene,84,.1,84,'#899283',x,.04,z);
      genericBuilding(x,z,43+(x%3)*3,44+(z%3)*2,12+Math.floor(rng()*4)*4);
      tree(x+35,z+36,.72);
      streetLight(x-38,z-36);
    }
  for(const x of additionalEastRoads){
    box(scene,18,.09,760,'#3f5056',x,.03,0);
    for(const side of [-1,1])box(scene,2.3,.16,760,'#a8a9a2',x+side*10.3,.08,0);
    for(let z=-352;z<=352;z+=22){
      if(roads.some(r=>Math.abs(r-z)<14))continue;
      box(scene,.22,.12,8,'#d0cebf',x,.10,z);
    }
  }
  for(const a of roads.concat(additionalEastRoads))for(const b of roads){
    if(a===-210||a===210||b===-210||b===210)continue;
    for(let v=-7;v<=7;v+=3.5){
      box(scene,1.6,.15,3.3,'#d6d9ce',a+v,.14,b+13.5);
      box(scene,3.3,.15,1.6,'#d6d9ce',a+13.5,.14,b+v);
    }
  }
  for(const x of [-262.5,-157.5,-52.5,52.5,157.5,262.5,367.5,472.5])
    for(const z of [-262.5,-157.5,-52.5,52.5,157.5,262.5]){
      box(scene,87,.09,87,'#878f81',x,.02,z);
      const specialty=shopDefs.find(s=>s.x===x&&s.z===z);
      if(x===station.x&&z===station.z)createGasStation();
      else if(x===edeka.x&&z===edeka.z)createEdeka();
      else if(garages.some(g=>g.x===x&&g.z===z))createParkingGarage(garages.find(g=>g.x===x&&g.z===z));
      else if(x===prison.x&&z===prison.z)createPrison();
      else if(specialty)createShop(specialty);
      else if(x===home.x&&z===home.z){box(scene,83,.16,83,'#668b65',x,.07,z);}
      else if((x===-262.5&&z===-157.5)||(x===367.5&&z===52.5))createTargetHome(x,z);
      else genericBuilding(x,z,54+rng()*11,52+rng()*16,13+Math.floor(rng()*8)*4.2);
      for(let k=-1;k<=1;k+=2){
        tree(x+k*39,z+38,0.75+rng()*.25);
      }
      streetLight(x-42,z-42);
    }
  createRailway();
  createLevelCrossing();
  createAirports();
  createMountains();
  createAtlanticCoast();
  createAirliner();
  createTrafficLights();
  // A riverside park, additional skyline and city border
  box(scene,150,.1,35,'#648d69',0,.1,360);
  for(let i=0;i<14;i++){
    const x=-350+i*50;
    if(Math.abs(x)<315)tree(x,350,0.75+rng()*.5);
  }
  for(let i=0;i<15;i++){
    const x=-360+rng()*720,z=-360+rng()*720;
    if(roads.some(r=>Math.abs(x-r)<23||Math.abs(z-r)<23))continue;
    // Decorative light urban stones in unused corners
    if(rng()>.5)box(scene,1.8,.32,1.4,'#a6a49a',x,.16,z);
  }
}
function createGasStation(){
  const {x,z}=station;
  box(scene,87,.22,87,'#69737a',x,.12,z);
  // Open-front visual shell: the customer can see staff behind the transparent glass.
  box(scene,48,7,1,'#d4d8d5',x,3.55,z+39);
  box(scene,1,7,23,'#d4d8d5',x-23.5,3.55,z+28);
  box(scene,1,7,23,'#d4d8d5',x+23.5,3.55,z+28);
  box(scene,48,1.3,1,'#d4d8d5',x,6.35,z+16.5);
  const shopGlass=new THREE.MeshStandardMaterial({color:'#a9d4d9',transparent:true,opacity:.22,roughness:.17,metalness:.1,side:THREE.DoubleSide});
  box(scene,48,5.6,.12,null,x,3.2,z+16.5,shopGlass);
  box(scene,50,1.2,26,'#315a63',x,7.35,z+28);
  box(scene,11,4,.13,'#487382',x,3.3,z+16.35);
  frontSign('SPIEL-TANKSTELLE',x,8.8,z+15.95,24,'#fcf3dc','#22586a');
  solids.push({x,z:z+28,w:48,d:23});
  box(scene,67,.85,28,'#f0f1e7',x,8,z-13);
  for(const px of [x-29,x+29])for(const pz of [z-23,z-3])box(scene,.85,7,.85,'#d1d7d4',px,3.5,pz);
  station.pumps.forEach((pump,i)=>{
    obstacles.push({x:pump.x,z:pump.z,r:2});
    box(scene,2.2,3.4,1.5,'#e4e8e5',pump.x,1.7,pump.z);
    box(scene,2.4,.8,1.8,'#348b77',pump.x,3.6,pump.z);
    box(scene,1.4,.9,.12,'#263f50',pump.x,2.5,pump.z-.82);
    box(scene,.4,1.65,.4,'#152a32',pump.x+1.25,2,pump.z);
    frontSign('PUMPE '+(i+1),pump.x,4.75,pump.z-1.1,5,'#fff6b1','#257a72');
  });
  // Counter is visible behind the glass, staffed by two cashiers.
  box(scene,13,1.4,2.8,'#7b5d46',x,1.0,z+26);
  box(scene,12,.15,2.9,'#e0c9a6',x,1.75,z+26);
  for(const px of [x-4,x+4]){
    const clerk=makeHuman('#286358','#c79d7e');
    clerk.group.position.set(px,0,z+30.5);
    scene.add(clerk.group);
    box(scene,1.3,.45,.35,'#354b56',px,2.2,z+26);
  }
  frontSign('TANKSTELLE →',x,5.2,z-39,24,'#fff8ca','#205d63');
}
function createPrison(){
  const {x,z,w,d}=prison;
  box(scene,w,13,d,'#82929c',x,6.5,z);
  box(scene,w+1,1.1,d+1,'#455764',x,13.6,z);
  box(scene,w+1,1.5,d+1,'#657883',x,1,z);
  for(let side of [-1,1]){
    for(let k=0;k<5;k++){
      const xx=x-23+k*11;
      box(scene,4,4,.18,'#243b4d',xx,8,z+side*(d/2+.12));
      for(let bar=0;bar<3;bar++)box(scene,.15,4,.25,'#a7b3bb',xx-1.35+bar*1.35,8,z+side*(d/2+.28));
    }
  }
  // A guarded entrance and exterior fence form a visible prison campus.
  box(scene,9,6,.25,'#4a5660',x,3,z-d/2-.22);
  box(scene,4,5,.28,'#253440',x,2.6,z-d/2-.44);
  frontSign('STADTGEFÄNGNIS',x,15,z-d/2-1,34,'#f5ebd2','#25394b');
  for(const side of [-1,1])for(let k=-1;k<=1;k++){
    box(scene,.27,4.8,10,'#b9c2c5',x+side*36,2.4,z+k*12);
  }
  solids.push({x,z,w,d});
}
function makeHuman(clothes='#27384b',skin='#d5a785'){
  const g=new THREE.Group();
  const capsule=(radius,length,color,x,y,z,segments=8)=>{
    const mesh=new THREE.Mesh(new THREE.CapsuleGeometry(radius,length,4,segments),material(color,.89));
    mesh.position.set(x,y,z);g.add(mesh);return mesh;
  };
  // Rounded shoulders, natural oval head, limbs and shoes without blocky prisms.
  const body=capsule(.34,.50,clothes,0,1.45,0,10);
  body.scale.z=.75;
  const neck=capsule(.115,.12,skin,0,2.03,0);
  const face=sphere(g,.36,skin,0,2.33,-.02);face.scale.set(.93,1.07,.88);
  const hair=sphere(g,.36,'#332920',0,2.59,.01);hair.scale.set(1,.34,1);
  for(const side of [-1,1]){
    sphere(g,.065,'#28333d',side*.145,2.38,-.34);
    const arm=capsule(.12,.58,skin,side*.47,1.42,-.01);
    arm.rotation.z=side*.09;
  }
  const l1=capsule(.145,.53,'#344550',-.19,.49,0);
  const l2=capsule(.145,.53,'#344550',.19,.49,0);
  for(const side of [-1,1]){
    const shoe=sphere(g,.18,'#eff0ef',side*.19,.12,-.12);
    shoe.scale.set(1,.6,1.35);
  }
  return {group:g,legs:[l1,l2],body};
}
function createCar(color='#eec277',sport=false,kind='standard'){
  const group=new THREE.Group();
  const paint=material(color,.34,.36);
  const length=sport?4.8:4.25;
  box(group,2.14,.55,length,null,0,.68,0,paint);
  box(group,1.75,.58,sport?2.1:2.3,'#354a59',0,1.2,.24);
  box(group,1.69,.035,.35,'#9ac7d4',0,1.34,-.42);
  box(group,1.72,.08,.36,'#d1d9d8',0,.78,-length/2+.28);
  for(const side of [-1,1]){
    box(group,.13,.18,.5,'#192e39',side*1.02,1.08,-.12);
    box(group,.13,.16,.7,'#bdcbd0',side*.90,.52,-length/2+.22);
  }
  box(group,1.73,.10,1.0,null,0,1.51,.40,paint);
  box(group,1.80,.06,.27,'#e6f0ec',0,.98,-1.92);
  for(const side of [-1,1])for(const front of [-1,1]){
    const wheel=cyl(group,.43,.29,'#22252a',side*1.05,.45,front*1.42);
    wheel.rotation.z=Math.PI/2;
    const hub=cyl(group,.18,.31,'#b5b9bb',side*1.05,.45,front*1.42);
    hub.rotation.z=Math.PI/2;
  }
  for(const side of [-1,1]){
    box(group,.46,.22,.12,'#ffecd9',side*.72,.67,-length/2-.02);
    box(group,.47,.21,.12,'#ba3029',side*.73,.66,length/2+.02);
  }
  if(sport)box(group,2.0,.12,.48,null,0,1.13,length/2-.27,paint);
  // Larger proportions make cars easier to see beside pedestrians.
  group.scale.set(1.16,1.14,1.16);
  if(kind==='suv'){
    box(group,2.13,1.18,2.65,null,0,1.77,.22,paint);
    box(group,2.19,.25,2.8,'#2c3d48',0,2.44,.22);
    for(const side of [-1,1]){
      box(group,.16,.53,1.1,'#a5c1cb',side*1.12,1.85,-.41);
      box(group,.35,.21,1.7,'#3f5058',side*1.2,.53,.0);
    }
    box(group,2.2,.23,.17,'#d3d9db',0,1.45,-1.7);
  }else if(kind==='porsche'){
    box(group,1.8,.26,1.35,null,0,.91,-1.15,paint);
    for(const xx of [-.78,.78])sphere(group,.34,'#f1f0dc',xx,1.07,-2.05);
    box(group,1.87,.14,.56,null,0,1.50,1.83,paint);
  }else if(kind==='lamborghini'){
    box(group,2.05,.26,1.72,null,0,.73,-1.36,paint);
    box(group,1.96,.28,1.83,'#233c4d',0,1.01,.28);
    box(group,2.12,.15,.45,'#1c2a30',0,1.49,1.93);
    for(const side of [-1,1])box(group,.38,.19,.25,'#f1e2bd',side*.75,.67,-2.2);
  }
  group.userData={length,kind};
  return {group,color,sport,kind};
}
function makeMotorbike(){
  const g=new THREE.Group();
  for(const wz of [-1.15,1.1]){
    const tire=cyl(g,.62,.27,'#22282f',0,.66,wz);
    tire.rotation.z=Math.PI/2;
    const rim=cyl(g,.36,.30,'#a3b6c0',0,.66,wz);
    rim.rotation.z=Math.PI/2;
  }
  box(g,.45,.35,2.2,'#293840',0,1.02,0);
  box(g,.84,.43,1.3,'#ce4e35',0,1.42,-.22);
  box(g,.66,.25,.77,'#27282e',0,1.63,.60);
  box(g,1.45,.12,.20,'#bbc9d1',0,2.06,-.91);
  cyl(g,.12,.65,'#a3b5c0',0,1.73,-.97);
  sphere(g,.3,'#fff2cc',0,1.42,-1.25);
  box(g,.45,.23,.30,'#be302d',0,1.13,1.20);
  for(const side of [-1,1])box(g,.14,.14,.9,'#a1acb1',side*.47,.9,.32);
  const rider=makeHuman('#23435d','#bb917b');
  rider.group.scale.set(.63,.63,.63);
  rider.group.position.set(0,.71,.35);
  g.add(rider.group);
  return {group:g,rider};
}
function addMotorbike(){
  const obj=makeMotorbike(),x=home.x+6,z=home.z-27;
  obj.group.position.set(x,swWorld?swWorld.elevation(x,z):0,z);scene.add(obj.group);
  sign('DEIN MOTORRAD',x+8,5.0,z+1,15,'#fff3d7','#4d392f');
  const bike={group:obj.group,name:'DMP Moto 250',x,z,heading:0,speed:0,max:37,
    accel:24,health:100,fuel:100,loaner:true,owned:true,bike:true,price:0,rider:obj.rider};
  cars.push(bike);
  return bike;
}
let player={x:50.6,z:181.7,y:0,vertical:0,heading:0,cameraYaw:0,camPitch:0.15,car:null};
const avatar=makeHuman('#253d55');
scene.add(avatar.group);
// A tiny visible 3D device sits in the character's raised hand.
// The larger touch display is composited in front of the camera for iPad play.
const avatarPhone=new THREE.Group();
box(avatarPhone,.53,1.02,.12,'#131d2b',0,0,0);
box(avatarPhone,.45,.86,.025,'#82bce0',0,0,-.076);
box(avatarPhone,.18,.025,.02,'#142d3e',0,.44,-.095);
avatarPhone.position.set(.77,1.91,-.44);
avatarPhone.rotation.set(-.3,-.24,.15);
avatarPhone.visible=false;
avatar.group.add(avatarPhone);
const phoneResponders=[];
const heroCars=[];
let collisionCooldown=0;
let qualitySamples=0,qualityTime=0,qualityReduced=false;
function addHeroCar(x,z,color,name,price,owned=false,sport=false,loaner=false,kind='standard'){
  const v=createCar(color,sport,kind);
  v.group.position.set(x,0,z);
  v.group.rotation.y=0;
  scene.add(v.group);
  const entry={...v,x,z,heading:0,speed:0,max:sport?39:29,accel:sport?23:18,
    name,price,owned,loaner,health:100,fuel:100};
  cars.push(entry);heroCars.push(entry);return entry;
}
function createNPCs(){
  if(!swWorld)return;
  const graph=swWorld.map,usable=graph.edges.filter(e=>e[3]===0&&e[2]>=42);
  for(let i=0;i<32;i++){
    const e=usable[(i*51+23)%usable.length];
    const a=graph.points[e[0]],b=graph.points[e[1]];
    const hue=['#395867','#8c695f','#5d697d','#937b62','#315d5a'][i%5];
    const npc=makeHuman(hue,i%3?'#d1a37f':'#9f7256');
    const t=.12+(i%6)*.12,x=a[0]+(b[0]-a[0])*t,z=a[1]+(b[1]-a[1])*t;
    npc.group.position.set(x,swWorld.elevation(x,z),z);scene.add(npc.group);
    npcs.push({g:npc.group,legs:npc.legs,gp:true,a,b,progress:t,
      dir:i%3===0?-1:1,speed:.8+rng()*1.2,phase:rng()*5,robbed:false,stunned:0});
  }
}

function addTrafficDriver(car,color='#7189a1'){
  const rider=makeHuman(color,'#caa07c');
  rider.group.scale.set(.86,.86,.86);
  rider.group.visible=false;scene.add(rider.group);
  const hinge=new THREE.Group();
  hinge.position.set(-1.22,1.30,0);
  box(hinge,.13,.86,1.28,color,0,0,.2);
  car.g.add(hinge);
  car.driver=rider;
  car.door=hinge;
  car.parked=false;
  car.parkElapsed=0;
}
function updateTrafficDriver(t,dt){
  if(!t.driver)return;
  if(!t.parked){
    t.stopAfter-=dt;
    t.driver.group.visible=false;
    t.door.rotation.y=0;
    if(t.stopAfter<=0){
      t.parked=true;t.parkElapsed=0;
      t.stopAfter=35+(Math.floor(Math.abs(t.x+t.z))%15);
    }
    return;
  }
  t.parkElapsed+=dt;
  const time=t.parkElapsed,up=Math.min(1,time/1.0),down=Math.min(1,Math.max(0,(12-time)/1.2));
  t.door.rotation.y=-.88*Math.min(up,down);
  const person=t.driver.group;
  if(time>1.0&&time<11){
    const out=Math.min(1,(time-1)/2,(11-time)/2);
    const dist=1.3+Math.max(0,out)*1.6;
    const theta=t.g.rotation.y;
    person.position.set(t.x-dist*Math.cos(theta),0,t.z+dist*Math.sin(theta));
    person.rotation.y=theta+(t.dir<0?Math.PI*.2:-Math.PI*.2);
    person.visible=true;
    for(const limb of t.driver.legs)limb.rotation.x=Math.sin(elapsed*8)*.16;
  }else person.visible=false;
  if(time>=12){t.parked=false;t.parkElapsed=0;t.door.rotation.y=0;person.visible=false;}
}
function createTraffic(){
  if(!swWorld)return;
  const graph=swWorld.map;
  const good=graph.edges.filter(e=>e[3]===0&&e[2]>=42);
  const colors=['#889ca7','#b6aa99','#7f9291','#b4bac5','#b06f61','#6e8496'];
  for(let i=0;i<20;i++){
    const e=good[(i*79+14)%good.length],a=graph.points[e[0]],b=graph.points[e[1]];
    const car=createCar(colors[i%colors.length],i%7===0);
    scene.add(car.group);
    const t={g:car.group,x:(a[0]+b[0])/2,z:(a[1]+b[1])/2,
      gp:true,from:e[0],to:e[1],speed:6+(i%6)*1.3,dir:1,
      axis:'z',french:false,stopAfter:12+i*2.7};
    traffic.push(t);
    if(i%3===0)addTrafficDriver(t,colors[i%colors.length]);
  }
}

function createPoliceAndHeli(){
  // Patrol vehicle stays on the northern extension, safely off the initial road crossing.
  patrolCar=createCar('#eff2f5',false);
  scene.add(patrolCar.group);
  box(patrolCar.group,1.2,.18,.7,'#203da8',0,1.65,0);
  box(patrolCar.group,.45,.14,.35,'#e33d3d',-.38,1.78,0);
  box(patrolCar.group,.45,.14,.35,'#5f9fff',.38,1.78,0);
  patrolCar.group.position.set(-315,0,-330);
  sign('POLIZEI',-315,7,-337,20,'#d9eeff','#193e67');
  helicopter=new THREE.Group();
  box(helicopter,4.5,1.9,7,'#3d5969',0,0,0);
  box(helicopter,3.2,.85,3.3,'#7cb4cb',0,.7,-1.1);
  box(helicopter,1.1,.65,7,'#455a67',0,.3,5);
  box(helicopter,3.2,.2,1.2,'#273e4c',0,.9,8.4);
  for(const x of [-2,2]){
    box(helicopter,.18,.2,7,'#d5d6d2',x,-1.3,0);
    box(helicopter,.13,1,.15,'#b5c5c8',x,-.9,-2);
    box(helicopter,.13,1,.15,'#b5c5c8',x,-.9,2);
  }
  heliBlades=new THREE.Group();
  box(heliBlades,20,.16,.55,'#272a2e');
  box(heliBlades,.55,.16,20,'#272a2e');
  heliBlades.position.y=1.8;helicopter.add(heliBlades);
  scene.add(helicopter);
}
function updatePoliceAndHeli(dt){
  if(helicopter){
    helicopter.position.set(-220+Math.cos(elapsed*.12)*90,55+Math.sin(elapsed*.36)*6,-222+Math.sin(elapsed*.12)*90);
    helicopter.rotation.y=-elapsed*.12;
    heliBlades.rotation.y+=dt*16;
  }
  if(patrolCar&&!crimeState.wanted){
    const u=(elapsed*9)%620;
    patrolCar.group.position.set(-315,0,-310+u);
    patrolCar.group.rotation.y=Math.PI;
  }
}

function createRobberyEvent(){
  // Fictional NPC wrongdoing: a thief is apprehended by the patrol and taken to prison.
  const thief=makeHuman('#6c4350','#b88973');
  thief.group.position.set(-240,0,-300);
  scene.add(thief.group);
  law.suspect=thief.group;
  law.arrestTimer=0;
  const guard=makeHuman('#213d72','#bd9377');
  guard.group.position.set(prison.x-38,0,prison.z-35);
  scene.add(guard.group);
  law.guard=guard.group;
  law.messageShown=false;
  law.prisoner=false;
  sign('POLIZEIWACHE',-315,7,-337,23,'#ebf5fa','#244764');
}
function updateCrime(dt){
  if(!law.suspect)return;
  law.arrestTimer+=dt;
  const t=law.arrestTimer;
  if(t<22){
    law.suspect.visible=true;
    law.suspect.position.set(-240+Math.min(t*3,45),0,-300);
  }else if(t<37){
    law.suspect.visible=false;
    if(!law.messageShown){
      law.messageShown=true;
      toast('🚓 Polizei: Ein NPC wurde nach einem Raub festgenommen.',5);
    }
  }else{
    law.suspect.visible=true;
    law.suspect.position.set(prison.x,0,prison.z+3);
    if(!law.prisoner){
      law.prisoner=true;
      toast('🚔 Der festgenommene Räuber sitzt nun im Stadtgefängnis.',5);
    }
  }
}
function marker(x,z,color='#ffd35f'){
  const g=new THREE.Group();g.position.set(x,0,z);
  const ring=new THREE.Mesh(new THREE.TorusGeometry(2.45,.23,8,32),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.9}));
  ring.position.y=3.35;g.add(ring);
  cyl(g,.64,.28,color,0,.12,0);
  scene.add(g);return g;
}
const savedKey='dmp_city_racer_3d_demo_01';
let state={cash:0,wins:0,owned:false,purchasedModels:[],deliveries:0,inventory:[],built:false,burgled:[],job:false,jobTarget:-1};
try{
  const data=JSON.parse(localStorage.getItem(savedKey)||'null');
  if(data&&typeof data==='object'){
    state.cash=Math.max(0,Number(data.cash)||0);
    state.wins=Math.max(0,Number(data.wins)||0);
    state.owned=!!data.owned;
    state.purchasedModels=Array.isArray(data.purchasedModels)?data.purchasedModels.filter(x=>typeof x==='string').slice(0,12):[];
    state.deliveries=Math.max(0,Number(data.deliveries)||0);
    state.inventory=Array.isArray(data.inventory)?data.inventory.slice(0,160):[];
    state.built=!!data.built;
    state.burgled=Array.isArray(data.burgled)?data.burgled.filter(Number.isInteger).slice(0,20):[];
    rail.tickets=Math.max(0,Math.min(99,Number(data.trainTickets)||0));
    flight.tickets=Math.max(0,Math.min(99,Number(data.flightTickets)||0));
    flight.side=data.flightSide===1?1:0;
    flight.stop=flight.side;
    if(flight.side===1){player.x=airports[1].gate.x;player.z=airports[1].gate.z;}
  }
}catch(e){}
let day=0.27,playing=false,firstPerson=false,showModal=false,race=null,elapsed=0,toastUntil=0,lastFrame=performance.now();
const input={forward:0,side:0,gas:false,brake:false,sprint:false};
const keys={};
const jobMarker=marker(-20,126,'#ffd167');
const raceMarker=marker(53,155,'#72d9ff');
const deliveryMarkers=[marker(93,236,'#5bffab'),marker(334,140,'#5bffab'),marker(237,341,'#5bffab')];
deliveryMarkers.forEach(m=>m.visible=false);
const checkpoint=marker(0,-105,'#50edff');checkpoint.visible=false;
const vehicleLoan=addHeroCar(63,184,'#d8ae54','City Compact (Leihwagen)',0,false,false,true);
// Place the owned car inside the open dealership's *central* drivable exit lane,
// facing negative Z towards the street. Existing saves own this car too.
const personal=addHeroCar(900,113,'#c74237','Veloce GT',950,state.owned,true,false);
personal.group.visible=state.owned;
const premiumCars=[
  addHeroCar(872,83,'#3c566d','Porsche 911',1600,!!state.purchasedModels?.includes('Porsche 911'),true,false,'porsche'),
  addHeroCar(900,83,'#f2b43f','Lamborghini Huracán',2300,!!state.purchasedModels?.includes('Lamborghini Huracán'),true,false,'lamborghini'),
  addHeroCar(927,83,'#64776b','CITY 4×4 Geländewagen',1250,!!state.purchasedModels?.includes('CITY 4×4 Geländewagen'),false,false,'suv')
];
for(const car of premiumCars)car.group.visible=car.owned;
const npcRace=createCar('#46bee6',true);scene.add(npcRace.group);npcRace.group.visible=false;
function collectiblesCreate(){
  const locs=[[-16,-70],[40,-109],[-175,-110],[-95,74],[105,115],[175,-105],[-213,140],[0,206],[-178,0],[104,-209],[207,28],[-3,-206]];
  locs.forEach(([x,z],i)=>{
    const s=sphere(scene,.72,'#f6cc55',x,1.4,z);
    s.scale.set(1,.20,1);collectibles.push({x,z,obj:s,taken:false,phase:i});
  });
}
function wall(x,z,w,d,h=7,color='#d4c7a8'){
  box(scene,w,h,d,color,x,h/2,z);
  solids.push({x,z,w,d});
}
function buildHouse(){
  // An accessible starter home is always present, including when an old save says built=true.
  const {x,z,w,d}=home;
  box(scene,w,.28,d,'#a9a59c',x,.15,z);
  box(scene,w,0.13,d,'#cfb99e',x,.26,z);
  wall(x-w/2,z,1,d);
  wall(x+w/2,z,1,d);
  wall(x,z+d/2,w,1);
  // Front entrance: a real passable opening between two wall sections.
  wall(x-12,z-d/2,16,1);
  wall(x+12,z-d/2,16,1);
  box(scene,8,.75,1,'#e0e5dd',x,6.6,z-d/2);
  box(scene,8,.14,2,'#a5b4bb',x,.13,z-d/2-1.4);
  // Windows and lighting.
  for(const xx of [x-13,x+13]){
    box(scene,5.2,3.2,.15,'#75aabc',xx,3.8,z-d/2-.64);
    box(scene,5.5,.15,.55,'#fff5dd',xx,2.15,z-d/2-.78);
  }
  box(scene,1.3,5.6,.2,'#714d37',x-4.6,3,z-d/2-.66);
  box(scene,1.3,5.6,.2,'#714d37',x+4.6,3,z-d/2-.66);
  home.roof=box(scene,w+2,1.1,d+2,'#465b63',x,7.65,z);
  frontSign('🏠 MEIN ZUHAUSE',x,8.6,z-d/2-1.35,28,'#fff9dd','#285e55');
  // Living room: sofa and TV.
  box(scene,10,1.1,3.3,'#5b8277',x-10,.74,z-5);
  box(scene,10,1.8,.9,'#5b8277',x-10,1.75,z-3.7);
  box(scene,7,.7,2.8,'#986e52',x-8,.49,z-10);
  box(scene,8,3.8,.27,'#2d3f47',x-13,2.5,z+5);
  // Functional kitchen: countertop, cabinets, sink, oven.
  box(scene,15,2,3.2,'#d8d8cf',x-10,1,z+11.2);
  box(scene,15,.25,3.4,'#8e9b9e',x-10,2.08,z+11.2);
  box(scene,3.2,2.7,2.8,'#e3ebe8',x-16,1.35,z+8);
  box(scene,2.5,.12,2.5,'#232a2e',x-8,2.29,z+11.0);
  for(const xx of [x-8.85,x-7.25]){
    for(const zz of [z+10.4,z+11.8]){
      const burner=cyl(scene,.36,.04,'#777f84',xx,2.38,zz);
    }
  }
  sign('KÜCHE',x-10,5.6,z+15.9,12,'#f7e7c7','#405e60');
  // Bathroom with real partition and doorway (south opening for the player).
  wall(x+5,z+6.5,1,21,6,'#d1dedf');
  wall(x+12.5,z+16.5,15,1,6,'#d1dedf');
  wall(x+12.5,z-3.5,15,1,6,'#d1dedf');
  // Inward bathroom access has a doorway in the partition gap z = -8 ... -4.
  // Clear that doorway by replacing its lower middle wall section via passage collision below.
  const bathPartition=solids.find(o=>o.x===x+5&&o.z===z+6.5);
  if(bathPartition){const idx=solids.indexOf(bathPartition);solids.splice(idx,1);}
  // Split partition around passage.
  wall(x+5,z+13,1,8,6,'#d1dedf');
  wall(x+5,z+2,1,8,6,'#d1dedf');
  box(scene,4,2.5,4,'#edf1f0',x+13,1.25,z+11);
  box(scene,2,1.4,1.9,'#f9fcfb',x+13,.75,z+3);
  cyl(scene,.63,.23,'#f4f8fa',x+13,1.55,z+3);
  box(scene,3.2,1.6,1.1,'#dceaf0',x+9,.83,z+14);
  sign('WC + BAD',x+12,5.8,z+15.9,11,'#eefaff','#4d707e');
  // Sleeping corner.
  box(scene,8,.78,9,'#806e57',x+11,.44,z-10.5);
  box(scene,7.4,.45,8,'#92aaa3',x+11,1.08,z-10.5);
  box(scene,6,.35,1.8,'#e9e8e1',x+11,1.45,z-13.5);
  sign('SCHLAFEN',x+11,5.7,z-15,9,'#f7eed5','#617780');
  state.built=true;
}
function createTargetHome(x,z){
  box(scene,52,.15,54,'#719275',x,.08,z);
  const centerZ=z+2,front=z-14;
  // Hollow residence: the front doorway can be opened by in-game burglary,
  // and the visitor can actually enter a modeled room.
  wall(x-18.5,centerZ,1,32,10,'#c1b398');
  wall(x+18.5,centerZ,1,32,10,'#c1b398');
  wall(x,centerZ+15.5,38,1,10,'#c1b398');
  wall(x-12,front,14,1,10,'#c1b398');
  wall(x+12,front,14,1,10,'#c1b398');
  box(scene,40,1,34,'#855c50',x,10.5,centerZ);
  const roof=scene.children[scene.children.length-1];
  for(const dx of [-12,12])box(scene,5,4,.2,'#51849e',x+dx,5,front-.55);
  const door=box(scene,7.6,6,.25,'#674c38',x,3,front-.55);
  const lock={x,z:front,w:7.6,d:.6};
  solids.push(lock);
  frontSign('WOHNHAUS',x,12,front-.6,20,'#fff8dd','#4f625b');
  // Interior furniture is visible when the roof hides.
  box(scene,8,1.1,3,'#7b968c',x-8,.65,centerZ+4);
  box(scene,8,2,.8,'#72918b',x-8,1.6,centerZ+5);
  box(scene,7,.7,3,'#936c4e',x+8,.5,centerZ+4);
  box(scene,7,.9,9,'#907c68',x-8,.58,centerZ-6);
  box(scene,3,2.5,2.5,'#f0eee9',x+12,1.3,centerZ+12);
  box(scene,3,1.9,8,'#c4c9c0',x+14,.95,centerZ-4);
  const loot=box(scene,2.4,1.8,2.2,'#d6bd66',x,1.05,centerZ+10);
  sign('WERTSACHEN',x,4,centerZ+10,12,'#ffefa1','#645b30');
  const id=burglarHomes.length,looted=state.burgled.includes(id);
  burglarHomes.push({id,x,z:front,centerZ,open:looted,looted,door,lock,roof,loot});
  if(looted){door.visible=false;loot.visible=false;const idx=solids.indexOf(lock);if(idx>=0)solids.splice(idx,1);}
}
function rawMountainHeight(x,z){
  let h=0;
  for(const p of mountainPeaks){
    const dist=Math.hypot(x-p.x,z-p.z)/(p.r*1.65);
    const shape=Math.max(0,1-dist);
    h=Math.max(h,p.h*Math.pow(shape,1.58));
  }
  return h;
}
function mountainHeight(x,z){
  if(swWorld&&x<2200)return swWorld.elevation(x,z);
  let height=rawMountainHeight(x,z);
  for(const hut of hiking.huts){
    const d=Math.hypot(x-hut.x,z-hut.z);
    if(d<19){
      const blend=THREE.MathUtils.smoothstep(d,9,19);
      height=hut.base*(1-blend)+height*blend;
    }
  }
  return height;
}
function createBlackForestHut(hut){
  const {x,z,base:ground,id}=hut;
  const wallColor=id%2?'#9a805e':'#8a745e',trim='#5b4639';
  box(scene,17,.24,16,'#a39888',x,ground+.13,z);
  // Four real walls with an open door (south side).
  box(scene,1,6.6,16,wallColor,x-8,ground+3.3,z);
  box(scene,1,6.6,16,wallColor,x+8,ground+3.3,z);
  box(scene,17,6.6,1,wallColor,x,ground+3.3,z+7.6);
  for(const side of [-1,1])box(scene,5.6,6.6,1,wallColor,x+side*5.7,ground+3.3,z-7.6);
  solids.push({x:x-8,z,w:1,d:16},{x:x+8,z,w:1,d:16},
    {x,z:z+7.6,w:17,d:1},
    {x:x-5.7,z:z-7.6,w:5.6,d:1},{x:x+5.7,z:z-7.6,w:5.6,d:1});
  box(scene,6,3,.18,'#8dc1bf',x-3,ground+3.5,z+8.13);
  box(scene,4.0,4,.2,'#9ccbc5',x+8.17,ground+3.7,z+1);
  // Sloped roof panels, hidden when player is actually in the hut.
  const roof=new THREE.Group();scene.add(roof);
  const a=box(roof,10,.70,18,'#5a5348',x-4,ground+8.0,z);
  const b=box(roof,10,.70,18,'#5a5348',x+4,ground+8.0,z);
  a.rotation.z=-.42;b.rotation.z=.42;
  hut.roof=roof;
  // Real bed and blanket, stool and wooden table inside the hut.
  box(scene,5.4,.75,7.0,'#805d42',x+4.3,ground+.49,z+2);
  box(scene,5,.44,6.4,'#aebcb1',x+4.3,ground+1.05,z+2);
  box(scene,4,.34,1.6,'#efeee5',x+4.3,ground+1.4,z-0.1);
  box(scene,4.1,.30,4.1,'#886748',x-3.1,ground+2.25,z+2);
  for(const side of [-1,1])box(scene,.35,1.85,.35,'#684a38',x-3.1+side*1.6,ground+1,z+2);
  box(scene,2.0,.62,2.0,'#8a6847',x-3,ground+.35,z-2.1);
  frontSign('SCHWARZWALD HÜTTE '+id,x,ground+9.4,z-8.6,22,'#fff2dc','#42634a');
  hut.bed={x:x+4.3,z:z+2};
  const fire={x:x+21,z:z-3,lit:false,id};
  fire.y=mountainHeight(fire.x,fire.z);
  for(let n=0;n<10;n++){
    const a=2*Math.PI*n/10;
    const px=fire.x+Math.cos(a)*2.1,pz=fire.z+Math.sin(a)*2.1;
    const stone=sphere(scene,.53,'#77746b',px,fire.y+.37,pz);
    stone.scale.set(1,.58,.75);
  }
  for(const angle of [0,Math.PI/2]){
    const log=cyl(scene,.43,4.4,'#7a5137',fire.x,fire.y+.42,fire.z);
    log.rotation.z=Math.PI/2;log.rotation.y=angle;
  }
  const flame=sphere(scene,1.03,'#ffb25d',fire.x,fire.y+1.75,fire.z);
  flame.scale.set(.72,1.6,.72);flame.visible=false;
  fire.flame=flame;
  hiking.fires.push(fire);
  frontSign('🔥 FEUERSTELLE',fire.x,fire.y+5.5,fire.z-4,12,'#fff2ce','#526b52');
}
function createHikingTrail(points,width=3.0){
  for(let j=0;j<points.length-1;j++){
    const aa=points[j],bb=points[j+1];
    const distance=Math.hypot(bb[0]-aa[0],bb[1]-aa[1]);
    const n=Math.max(2,Math.ceil(distance/5));
    for(let i=0;i<n;i++){
      const t0=i/n,t1=(i+1)/n;
      const x0=aa[0]+(bb[0]-aa[0])*t0,z0=aa[1]+(bb[1]-aa[1])*t0;
      const x1=aa[0]+(bb[0]-aa[0])*t1,z1=aa[1]+(bb[1]-aa[1])*t1;
      const h0=mountainHeight(x0,z0),h1=mountainHeight(x1,z1);
      const len=Math.hypot(x1-x0,z1-z0);
      const segment=box(scene,width,.19,len+.32,'#b1a184',(x0+x1)/2,(h0+h1)/2+.12,(z0+z1)/2);
      segment.rotation.y=-Math.atan2(x1-x0,z1-z0);
      segment.rotation.x=-Math.atan2(h1-h0,len);
    }
  }
}
// An Atlantic-inspired, fully fictional sea and rolling surf at CITY's
// southern border. Only virtual surfboards and in-game currency are involved.
function atlanticWaveHeight(x,z,t=elapsed){
  const depth=THREE.MathUtils.clamp((z-520)/56,0,1);
  const primary=Math.sin(z*.077-t*2.8+x*.006)*1.26;
  const secondary=Math.sin(z*.127-t*3.7-x*.018)*.55;
  const swell=Math.sin(z*.035-t*1.3+x*.027)*.35;
  return .34+depth*(primary+secondary+swell);
}
function makeSurfBoard(color='#e2bf6e'){
  const group=new THREE.Group();
  const deck=new THREE.Mesh(new THREE.SphereGeometry(1,18,14),
    new THREE.MeshStandardMaterial({color,roughness:.36,metalness:.08}));
  deck.scale.set(.73,.17,2.65);
  deck.position.y=.23;group.add(deck);
  const stripe=box(group,.23,.04,3.8,'#f3e5cc',0,.405,.16);
  stripe.rotation.y=0;
  box(group,.09,.38,.42,'#2d6376',0,-.06,1.8);
  const tip=sphere(group,.44,'#e9dfc3',0,.28,-2.14);
  tip.scale.set(1,.27,1.55);
  group.userData.surfBoard=true;
  return group;
}
function createAtlanticCoast(){
  // Sandy beach from z≈447 to the waterline at z≈535.
  box(scene,2540,.16,89,'#dfc99a',620,.12,490);
  for(const z of [453,469,482,499]){
    box(scene,1300,.035,.28,'#ebdfbf',430,.21,z);
  }
  // From the extended eastern city grid a genuine driveable path runs
  // all the way to a surfshop and public beach parking area.
  box(scene,17,.14,90,'#6b7b76',735,.22,453);
  box(scene,114,.15,34,'#7e877e',714,.22,462);
  for(const xx of [680,704,728,752,776]){
    box(scene,12,.06,.24,'#f3ecd5',xx,.33,460);
  }
  for(const x of [560,600,820,860]){
    for(const z of [476,508]){
      cyl(scene,.35,1.6,'#a49e8c',x,.8,z);
      const dune=sphere(scene,4.0,'#c7bd87',x,.45,z);
      dune.scale.set(1,.19,1.3);
      for(const dx of [-2,1.5]){
        cyl(scene,.10,2.2,'#63865a',x+dx,1.3,z+1);
      }
    }
  }
  // Clear beach shop with boards on a display rack.
  const shop=atlantic.shop;
  box(scene,18,5.1,10,'#b5a68e',shop.x,2.57,shop.z);
  box(scene,20,.62,12,'#517b85',shop.x,5.44,shop.z);
  box(scene,4,4,.21,'#d0e7dc',shop.x,2.1,shop.z-5.3);
  frontSign('ATLANTIK SURF SHOP',shop.x,7.3,shop.z-6.2,29,'#fff2d6','#225c70');
  frontSign('🏄 SURFBRETTER',shop.x,4.9,shop.z-6.3,23,'#fdf7df','#4c7480');
  for(const [i,x] of [shop.x-10,shop.x+9,shop.x+14].entries()){
    const display=makeSurfBoard(['#f5bb68','#86c7cb','#d88f91'][i]);
    display.scale.set(.64,.64,.64);
    display.rotation.x=.25;
    display.position.set(x,1.65,shop.z-8);scene.add(display);
  }
  // Shore foam and a real deforming polygon surface instead of flat blue boxes.
  const geometry=new THREE.PlaneGeometry(2590,734,60,28);
  const positions=geometry.attributes.position;
  const colors=new Float32Array(positions.count*3);
  geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));
  geometry.rotateX(-Math.PI/2);
  const water=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({
    vertexColors:true,roughness:.38,metalness:.13,
    side:THREE.DoubleSide,transparent:true,opacity:.97
  }));
  water.position.set(620,.04,879);scene.add(water);
  atlantic.seaMesh=water;
  // Linear white-foam crests animate independently of the blue swells.
  for(let i=0;i<8;i++){
    const bg=new THREE.BufferGeometry();
    bg.setAttribute('position',new THREE.BufferAttribute(new Float32Array(76*3),3));
    const foam=new THREE.Line(bg,new THREE.LineBasicMaterial({
      color:'#e4ffff',transparent:true,opacity:.69
    }));
    foam.frustumCulled=false; // dynamic crest positions must not use a stale zero-size bounding sphere
    scene.add(foam);atlantic.foam.push({line:foam,index:i});
  }
  const board=makeSurfBoard('#f2bb5b');
  board.position.set(atlantic.x,.5,atlantic.z);scene.add(board);
  board.visible=state.inventory.includes('Surfbrett');
  atlantic.board=board;
  const surfMarker=marker(shop.x,shop.z-11,'#8fe6fb');
  atlantic.markers.push(surfMarker);
  frontSign('ATLANTIKSTRAND · WELLLENREITEN',735,9,465,43,'#fff4d5','#326e82');
  frontSign('SURFEN · WASSER · STRAND',735,5.5,462,33,'#f9edce','#4b7f90');
  updateAtlanticWaves();
}
function updateAtlanticWaves(){
  if(!atlantic.seaMesh)return;
  const geometry=atlantic.seaMesh.geometry,p=geometry.attributes.position,c=geometry.attributes.color;
  const t=elapsed;
  // World axes after geometry.rotateX(-PI/2): Y is vertical, Z points into ocean.
  for(let i=0;i<p.count;i++){
    const x=atlantic.seaMesh.position.x+p.getX(i);
    const z=atlantic.seaMesh.position.z+p.getZ(i);
    const h=atlanticWaveHeight(x,z,t);
    p.setY(i,h);
    const crest=Math.sin(z*.077-t*2.8+x*.006);
    const foam=crest>.68?Math.pow((crest-.68)/.32,2):0;
    c.setXYZ(i,
      .16+foam*.47+Math.max(0,h)*.029,
      .40+foam*.46+Math.max(0,h)*.02,
      .54+foam*.35);
  }
  p.needsUpdate=true;c.needsUpdate=true;
  if(Math.floor(t*5)%4===0)geometry.computeVertexNormals();
  for(const f of atlantic.foam){
    const attr=f.line.geometry.attributes.position;
    for(let i=0;i<attr.count;i++){
      const x=-650+i/75*2550,z=563+f.index*72+
        Math.sin(x*.015+t*.55+f.index)*5;
      const h=atlanticWaveHeight(x,z,t);
      attr.setXYZ(i,x,h+.58,z);
    }
    attr.needsUpdate=true;
  }
}
function surfShopAction(){
  if(!atlantic.seaMesh||swWorld)return false;
  if(player.car||rail.onboard||flight.onboard||busRide.bus)return false;
  if(!near(player,atlantic.shop,19))return false;
  const owned=state.inventory.includes('Surfbrett');
  openModal('🏄 ATLANTIK SURF SHOP',
    'Hier am Atlantikstrand findest du echte animierte Wellen. Kaufe ein Surfbrett mit virtuellem Spielgeld und steuere es anschließend selbst.',
    [{label:owned?'✅ Dein Surfbrett gehört dir':'🏄 Surfbrett kaufen · 210 €',
      disabled:owned,primary:!owned,run:()=>spend(210,()=>{
        state.inventory.push('Surfbrett');atlantic.board.visible=true;
        toast('🏄 Surfbrett gekauft! Am Strand kannst du es benutzen.',4);
      })},
     {label:'🌊 Aufs Surfbrett steigen und lospaddeln',disabled:!owned,
      primary:owned,run:()=>trySurfboard()},
     {label:'Schließen',run:()=>{}}]);
  return true;
}
function trySurfboard(){
  if(swWorld||!atlantic.seaMesh)return false;
  if(atlantic.onboard)return false;
  if(!playing||player.car||busRide.bus||rail.onboard||flight.onboard||
    !state.inventory.includes('Surfbrett')||player.x< -600||player.x>1810||
    player.z<425||player.z>atlantic.seaMin)return false;
  atlantic.onboard=true;atlantic.speed=0;
  atlantic.x=THREE.MathUtils.clamp(player.x,-590,1800);
  atlantic.z=567;atlantic.heading=Math.PI;
  player.x=atlantic.x;player.z=atlantic.z;
  player.heading=atlantic.heading;player.vertical=0;
  player.cameraYaw=atlantic.heading;player.y=atlanticWaveHeight(player.x,player.z)+.68;
  atlantic.board.visible=true;
  const climb=$('btnCar').querySelector('small');
  if(climb)climb.textContent='STRAND';
  const paddle=$('btnGas').querySelector('small');
  if(paddle)paddle.textContent='PADDELN';
  document.body.classList.add('surfing');
  renderHUD();
  toast('🏄 Auf dem Atlantik! Gas/paddeln, lenken mit Joystick. Dreh um und reite die Wellen Richtung Strand!',5);
  return true;
}
function stopSurf(){
  if(!atlantic.onboard)return false;
  if(atlantic.z>570){
    toast('🏄 Fahre erst zurück zum Strand (nahe z=555), dann kannst du absteigen.',3);
    return false;
  }
  atlantic.onboard=false;atlantic.speed=0;
  player.x=THREE.MathUtils.clamp(atlantic.x,-590,1800);
  player.z=529;player.y=0;player.vertical=0;
  avatar.group.position.set(player.x,0,player.z);
  atlantic.board.position.set(player.x,atlanticWaveHeight(player.x,555),555);
  document.body.classList.remove('surfing');
  const carLabel=$('btnCar').querySelector('small');
  if(carLabel)carLabel.textContent='AUTO';
  const gasLabel=$('btnGas').querySelector('small');
  if(gasLabel)gasLabel.textContent='GAS';
  renderHUD();toast('🏖️ Zurück am Atlantikstrand. Das Surfbrett bleibt dir!',3);
  return true;
}
function surfAction(){
  if(atlantic.onboard){
    const close=atlantic.z<=570;
    openModal('🏄 Atlantik – Surfen',
      'Lenke mit dem Joystick / WASD. Gas oder W paddelt, Bremse hält an. Fahre in die Brandung zurück, um am Strand abzusteigen.',
      [{label:'🏖️ Am Strand vom Brett steigen',primary:true,disabled:!close,run:stopSurf},
       {label:'Weitersurfen',run:()=>{}}]);
    return true;
  }
  if(surfShopAction())return true;
  if(player.car||player.z<435||player.z>535)return false;
  if(state.inventory.includes('Surfbrett')){
    toast('🏄 Du hast ein Surfbrett – öffne 🎒 Inventar und wähle Surfbrett benutzen.',3);
    return true;
  }
  return false;
}
function updateSurf(dt){
  if(!atlantic.onboard)return;
  const throttle=Math.max(0,input.forward)+(input.gas?1:0);
  const brake=Math.max(0,-input.forward)+(input.brake?1:0);
  const steer=THREE.MathUtils.clamp(input.side,-1,1);
  const turn=steer*dt*(1.15+atlantic.speed*.045);
  atlantic.heading+=turn;player.cameraYaw+=turn;
  // Atlantic waves travel toward the beach; catching a crest supplies a boost.
  const directionToBeach=Math.max(0,Math.cos(atlantic.heading));
  const boost=atlantic.z>600?2.3*directionToBeach*Math.max(0,
    Math.sin(atlantic.z*.077-elapsed*2.8+atlantic.x*.006)) : 0;
  atlantic.speed+=dt*(throttle*7.9+boost*2.2-brake*11.8-atlantic.speed*.42);
  atlantic.speed=THREE.MathUtils.clamp(atlantic.speed,0,22);
  const nx=atlantic.x+Math.sin(atlantic.heading)*atlantic.speed*dt;
  const nz=atlantic.z-Math.cos(atlantic.heading)*atlantic.speed*dt;
  atlantic.x=THREE.MathUtils.clamp(nx,-620,1850);
  atlantic.z=THREE.MathUtils.clamp(nz,552,atlantic.seaMax-9);
  if(nx!==atlantic.x||nz!==atlantic.z)atlantic.speed*=.42;
  const height=atlanticWaveHeight(atlantic.x,atlantic.z);
  atlantic.board.position.set(atlantic.x,height+.12,atlantic.z);
  atlantic.board.rotation.set(.07*Math.sin(elapsed*3),-atlantic.heading,
    .08*Math.sin(atlantic.z*.077-elapsed*2.8));
  player.x=atlantic.x;player.z=atlantic.z;player.y=height+.62;
  player.heading=atlantic.heading;
  avatar.group.position.set(player.x,player.y,player.z);
  avatar.group.rotation.y=-atlantic.heading;
  avatar.group.visible=!firstPerson;
}

function createMountains(){
  // Walkable green mountain heightfield: hills now have physical height,
  // not impassable cones that trap the character at ground level.
  hiking.huts=[
    {id:1,x:38,z:-474},{id:2,x:225,z:-473},
    {id:3,x:455,z:-486},{id:4,x:605,z:-467}
  ];
  for(const hut of hiking.huts)hut.base=rawMountainHeight(hut.x,hut.z);
  const geometry=new THREE.PlaneGeometry(1110,345,70,30);
  const positions=geometry.attributes.position;
  const rgb=new Float32Array(positions.count*3);
  const color=new THREE.Color();
  for(let i=0;i<positions.count;i++){
    const x=268+positions.getX(i),z=-478-positions.getY(i);
    const y=mountainHeight(x,z);
    positions.setZ(i,y);
    color.set(y>105?'#bac2b0':y>68?'#829188':y>27?'#4b785d':'#548b60');
    rgb[i*3]=color.r;rgb[i*3+1]=color.g;rgb[i*3+2]=color.b;
  }
  geometry.setAttribute('color',new THREE.BufferAttribute(rgb,3));
  geometry.computeVertexNormals();
  const terrain=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({
    vertexColors:true,roughness:.96,flatShading:false,side:THREE.DoubleSide
  }));
  terrain.rotation.x=-Math.PI/2;
  terrain.position.set(268,.08,-478);scene.add(terrain);
  hiking.terrain=terrain;
  for(const p of mountainPeaks){
    mountainBases.push({x:p.x,z:p.z,r:p.r*.9});
    // Dense pine tree groups in safe, lower-altitude spots.
    for(let i=0;i<8;i++){
      const angle=(i/8)*Math.PI*2+.4;
      const xx=p.x+Math.cos(angle)*p.r*1.17,zz=p.z+Math.sin(angle)*p.r*1.17;
      if(zz> -356||zz< -611)continue;
      const y=mountainHeight(xx,zz);
      cyl(scene,.35,3.8,'#5d4d37',xx,y+1.9,zz);
      for(const [dy,r] of [[3,2.1],[4.4,1.55],[5.7,1.02]]){
        const leaves=new THREE.Mesh(new THREE.ConeGeometry(r,3.9,9),material('#315e46'));
        leaves.position.set(xx,y+dy,zz);scene.add(leaves);
      }
    }
  }
  const routes=[
    [[0,-327],[-23,-370],[-72,-405],[-50,-440],[12,-452],[38,-474]],
    [[38,-474],[85,-444],[140,-433],[185,-455],[225,-473]],
    [[225,-473],[270,-440],[322,-427],[375,-455],[455,-486]],
    [[455,-486],[493,-439],[550,-423],[605,-467]]
  ];
  for(const route of routes){hiking.trails.push(route);createHikingTrail(route);}
  for(const hut of hiking.huts)createBlackForestHut(hut);
  frontSign('🥾 SCHWARZWALD WANDERWEG',0,8,-356,32,'#f9edce','#385e48');
  frontSign('4 HÜTTEN · SCHLAFEN · FEUERSTELLEN',0,5,-361,36,'#fcf2d5','#425e55');
}
function campfireAction(){
  if(!playing||player.car||atlantic.onboard||rail.onboard||flight.onboard||busRide.bus)return false;
  const fire=hiking.fires.find(fire=>near(player,fire,5.9));if(!fire)return false;
  if(fire.lit){
    openModal('🔥 Lagerfeuer an der Schwarzwald-Hütte',
      'Das kleine Lagerfeuer brennt in der markierten Stein-Feuerstelle. Du kannst es löschen.',
      [{label:'💧 Feuer löschen',primary:true,run:()=>{fire.lit=false;fire.flame.visible=false;toast('💧 Lagerfeuer gelöscht.',3)}},
       {label:'Schließen',run:()=>{}}]);
    return true;
  }
  if(!state.inventory.includes('Feuerzeug')){
    toast('🔥 Für das Lagerfeuer brauchst du ein Feuerzeug aus dem CITY MARKT (35 € Spielgeld).',4);
    return true;
  }
  openModal('🔥 Feuerstelle '+fire.id,
    'Feuerzeug vorhanden. Das Lagerfeuer kann nur hier am dafür vorgesehenen Spielplatz angezündet werden.',
    [{label:'🔥 Lagerfeuer anzünden',primary:true,run:()=>{fire.lit=true;fire.flame.visible=true;toast('🔥 Lagerfeuer brennt! Feuerzeug bleibt im Inventar.',4)}},
     {label:'Schließen',run:()=>{}}]);
  return true;
}
function hikingAction(){
  if(!playing||player.car||atlantic.onboard||busRide.bus)return false;
  if(campfireAction())return true;
  for(const hut of hiking.huts){
    if(near(player,hut,12)){
      openModal('🛖 Schwarzwald-Hütte '+hut.id,
        'In dieser Hütte gibt es ein Bett und einen sicheren Schlafplatz. Du kannst eintreten und übernachten.',
        [{label:'🚪 Hütte betreten',run:()=>{
          player.x=hut.x;player.z=hut.z-3.0;player.y=mountainHeight(player.x,player.z);
          avatar.group.position.set(player.x,player.y,player.z);
          toast('🛖 Du bist in der Schwarzwald-Hütte.',3);
        }},{label:'🛏️ Bis zum Morgen schlafen',primary:true,run:()=>{
          day=.25;player.vertical=0;
          player.y=mountainHeight(player.x,player.z);
          avatar.group.position.set(player.x,player.y,player.z);
          toast('🌄 Gut geschlafen! Ein neuer Morgen im Schwarzwald.',4);
        }},{label:'Schließen',run:()=>{}}]);return true;
    }
  }
  return false;
}
function updateHikingFires(){
  for(const fire of hiking.fires){
    if(!fire.flame||!fire.lit)continue;
    const v=Math.sin(elapsed*9+fire.id*2.7);
    fire.flame.scale.set(.67+v*.12,1.45+v*.35,.7+v*.09);
    fire.flame.position.y=fire.y+1.7+Math.sin(elapsed*7+fire.id)*.22;
  }
}

// Real German map world: buildings, streets and terrain from Schutterwald GP.
// The fictional CITY block grid and imaginary Atlantic/Schwarzwald peaks are
// no longer created in the German world; France remains a separate game map.
function buildSchutterwaldGermany(){
  ground.visible=false;
  swWorld=buildSchutterwaldWorld(THREE,scene,swMapData);
  // Align each transport stop with the nearest real street node. The
  // original coordinates in busStops are landmarks, not bus lane centers.
  for(const stop of busStops){
    const node=swWorld.nearestRoadNode(stop.x,stop.z);
    const p=swMapData.points[node];stop.x=p[0];stop.z=p[1];
  }
  for(const def of shopDefs)if(def.id!=='service')createShop(def);
  createEdeka();
  createGasStation();
  // France travel is a game portal outside Schutterwald's settlement,
  // NOT a claim that the real village has an international airport.
  const gate=airports[0].gate;
  const h=swWorld.elevation(gate.x,gate.z);
  // A short explicitly fictional access path connects this gameplay portal
  // to the nearest actual Schutterwald GP street.
  const node=swWorld.nearestRoadNode(gate.x,gate.z),road=swMapData.points[node];
  const dx=gate.x-road[0],dz=gate.z-road[1],distance=Math.hypot(dx,dz);
  const passage=box(scene,7,.16,distance+.5,'#9b9383',(gate.x+road[0])/2,
    (h+swWorld.elevation(road[0],road[1]))/2+.12,(gate.z+road[1])/2);
  passage.rotation.y=-Math.atan2(dx,dz);
  box(scene,11,4,8,'#567b87',gate.x,h+2,gate.z);
  frontSign('SPIEL-REISEPORTAL NACH FRANKREICH',gate.x,h+7,gate.z-5,35,'#f9f4dc','#2d6277');
  createAirliner();
  // Signs denote in-game points of interest while their positions match the
  // imported Schutterwald GP coordinates.
  const highlights=swMapData.landmarks.filter(row=>[
    'Rathaus','St. Jakobus','Mörburgschule','EDEKA Oberle',
    'Freiwillige Feuerwehr Schutterwald','Marienkirche',
    'Mobilitätsstation Langhurst','FV Schutterwald · Vereinsheim',
    'Kapelle Höfen','Gasthaus Pflug','Autohaus Stahl',
    'Spielerhaus (nur im Spiel)'
  ].includes(row[0]));
  for(const [name,x,z] of highlights){
    if(['EDEKA Oberle','Autohaus Stahl','Spielerhaus (nur im Spiel)'].includes(name))continue;
    const h=swWorld.elevation(x,z);
    frontSign(name,x,h+5,z-5,Math.min(29,9+name.length*.8),'#f9f1d4','#2e5966');
  }
  frontSign('SCHUTTERWALD · ORIGINAL GP-KARTE',50.6,8,148,34,'#fff6dc','#325a55');
}
function initialise(){
  buildSchutterwaldGermany();createCityBuses();
  if(flight.side===1)createFranceRegion();createNPCs();createTraffic();createBicycles();collectiblesCreate();createPoliceAndHeli();createRobberyEvent();addMotorbike();
  buildHouse();
  player.y=swWorld.elevation(player.x,player.z);
  avatar.group.position.set(player.x,player.y,player.z);
  for(const c of cars){if(c.x<2200)c.group.position.y=swWorld.elevation(c.x,c.z);}
  camera.position.set(player.x,player.y+8,player.z+15);
  renderHUD();
}
function renderHUD(){
  $('cash').textContent=state.cash.toLocaleString('de-DE')+' €';
  $('vehicle').textContent=atlantic.onboard?'🏄 Auf dem Surfbrett':flight.onboard?'✈️ Im Flugzeug':busRide.bus?'🚌 Im Stadtbus':rail.onboard?'🚆 Im Zug':player.car?(player.car.bike?'🏍️ ':'🚗 ')+player.car.name:'🚶 Zu Fuß';
  $('speed').textContent=atlantic.onboard?'🏄 '+Math.round(atlantic.speed*3.6)+' km/h':player.car?Math.round(Math.abs(player.car.speed)*3.6)+' km/h · ⛽ '+Math.round(player.car.fuel)+'%'+(player.car.elevation>1?' · P'+Math.round(player.car.elevation/5):''):'0 km/h';
  $('progress').textContent='🏁 '+state.wins+' Siege';
  $('wanted').textContent=crimeState.wanted?'🚓 Fahndung '+crimeState.wanted+'/3':'🟢 Keine Fahndung';
  const goal=airports[flight.side].gate;
  const distance=Math.hypot(goal.x-player.x,goal.z-player.z);
  const bearing=(goal.x>player.x+20?'→ Osten':goal.x<player.x-20?'← Westen':goal.z<player.z?'↑ Norden':'↓ Süden');
  $('navigation').textContent=flight.onboard?'✈️ '+airports[1-flight.stop].country+' · im Flug':
    flight.side===1?'🇫🇷 RIVIÈRE · Landschaft: '+france.w+' × '+france.d+' m · Flughafen '+Math.round(distance)+' m '+bearing:
    '🇩🇪 SCHUTTERWALD GP · Kartengrundlage: 3D-Ortsmodell · Spielportal '+Math.round(distance)+' m '+bearing;
  document.body.classList.toggle('driving',!!player.car||atlantic.onboard);
  document.body.classList.toggle('surfing',atlantic.onboard);
  document.body.classList.toggle('wanted',crimeState.wanted>0);
  if(atlantic.onboard){$('mission').textContent='🏄 ATLANTIK: Joystick zum Lenken, Gas/W zum Paddeln, Bremse zum Anhalten. Reite die Wellen und fahre ans Ufer zurück.';}
  else if(busRide.bus){$('mission').textContent='🚌 Linie '+busRide.bus.routeId+' · Nächster Halt: '+busStops[(busRide.bus.stopIndex+1)%busStops.length].name+' · E / AKTION zum Aussteigen am Halt.';}
  else if(flight.onboard){$('mission').textContent='✈️ Flug nach '+airports[1-flight.stop].country+' · '+Math.round(flight.progress*100)+' % Strecke';}
  else if(flight.side===1&&france.activeJob){$('mission').textContent='🇫🇷 Französischer Lieferjob: Folge dem grünen Marker zum Markt in Rivière. +200 € Spielgeld.';}
  else if(flight.side===1){$('mission').textContent='🇫🇷 Bonjour! Auch in Frankreich fahren Autos! Bei Autos Rivière kannst du Renault, Peugeot und Citroën kaufen. Fluss, Château, Dörfer und Mietwagen bleiben.';}
  else if(rail.onboard){$('mission').textContent='🚆 Zugreise nach '+rail.stations[1-rail.stop].name+' · Ticket eingelöst';}
  else if(race){
    $('mission').textContent='🏁 Rennen! Checkpoint '+(race.index+1)+'/'+race.points.length+
      ' · '+Math.round(race.elapsed)+'s · Gegner: '+Math.round(race.aiProgress*100)+'%';
  }else if(state.job){
    $('mission').textContent='📦 Lieferung läuft! Folge dem grünen Zielmarker. Belohnung: 350 € Spielgeld.';
  }else if(!state.owned){
    $('mission').textContent='💰 '+state.cash+' € · Gelber Marker = Job · Blauer Marker = Rennen. Der goldene Wagen ist kostenlos ausleihbar!';
  }else{
    $('mission').textContent='🏆 Freies Spiel: Neue Jobs, Rennen, Läden und Fahrzeug-Tuning. Du besitzt den Veloce GT!';
  }
}
function save(){
  try{localStorage.setItem(savedKey,JSON.stringify({
    cash:state.cash,wins:state.wins,owned:state.owned,purchasedModels:state.purchasedModels,deliveries:state.deliveries,
    inventory:state.inventory,built:state.built,burgled:state.burgled,trainTickets:rail.tickets,
    flightTickets:flight.tickets,flightSide:flight.side
  }));}catch(e){}
}
function toast(text,seconds=3){
  const el=$('toast');el.textContent=text;el.classList.add('show');toastUntil=performance.now()+seconds*1000;
}
function near(a,b,r){return Math.hypot(a.x-b.x,a.z-b.z)<r;}
function nearestCar(){
  return cars.filter(c=>c.group.visible).sort((a,b)=>Math.hypot(a.x-player.x,a.z-player.z)-Math.hypot(b.x-player.x,b.z-player.z))[0];
}
function openModal(title,desc,options){
  showModal=true;$('modalTitle').textContent=title;$('modalText').textContent=desc;
  const area=$('modalOptions');area.replaceChildren();
  options.forEach(o=>{
    const b=document.createElement('button');b.textContent=o.label;b.className=o.primary?'primary':'';
    b.disabled=!!o.disabled;b.addEventListener('click',()=>{closeModal();o.run();});area.appendChild(b);
  });
  $('modal').classList.remove('hidden');
}
function closeModal(){showModal=false;$('modal').classList.add('hidden');}
function phoneIsOpen(){return !!window.DMPCityPhone?.isOpen();}
function closePhone(){window.DMPCityPhone?.close();}
function openPhone(){
  if(!state.inventory.includes('Smartphone')){
    toast('📱 Du brauchst zuerst ein Smartphone aus dem CITY MARKT (270 € Spielgeld).',4);
    return;
  }
  if(!playing||showModal)return;
  if(!window.DMPCityPhone?.open()){
    toast('📵 Smartphone-App konnte nicht geladen werden.',3);
  }
}
function gameEmergency(number){
  // Fictional in-game response ONLY. There is deliberately no tel: link,
  // call API or outside service call (especially for 110 and 112).
  const isPolice=number==='110',target={x:player.x+4,z:player.z+4};
  for(const [dx,dz] of [[4,4],[-4,3],[3,-5],[-5,-4],[7,0]]){
    if(!wallCollision(player.x+dx,player.z+dz)){
      target.x=player.x+dx;target.z=player.z+dz;break;
    }
  }
  const responder=makeHuman(isPolice?'#274d8c':'#d9ece7',isPolice?'#c29779':'#caa18e');
  responder.group.position.set(target.x,0,target.z);
  scene.add(responder.group);
  phoneResponders.push({g:responder.group,ttl:20,kind:number});
  toast(isPolice?'🚓 Spiel-Polizei kommt zu dir!':'🚑 Spiel-Rettungsdienst ist unterwegs!',4);
}
function updatePhoneResponders(dt){
  for(let i=phoneResponders.length-1;i>=0;i--){
    const entry=phoneResponders[i];entry.ttl-=dt;
    entry.g.rotation.y+=dt*.15;
    if(entry.ttl<=0){scene.remove(entry.g);phoneResponders.splice(i,1);}
  }
}
function initPhone(){
  const phone=window.DMPCityPhone;
  if(!phone){console.warn('CITY PHONE not available');return;}
  phone.init({
    onOpen:()=>{
      avatarPhone.visible=true;
      input.forward=0;input.side=0;input.gas=false;input.brake=false;
      stickValue.x=0;stickValue.y=0;centerStick();
      for(const key of Object.keys(keys))keys[key]=false;
      toast('📱 Dein Smartphone – Tippe auf eine App!',2);
    },
    onClose:()=>{avatarPhone.visible=false;},
    onCall:gameEmergency,
    getLocation:()=>{
      const country=flight.side===1?'Frankreich':'Deutschland';
      const here=airports[flight.side];
      return {country,x:player.x,z:player.z,
        airport:Math.hypot(player.x-here.gate.x,player.z-here.gate.z)};
    }
  });
}
function showInventory(){
  if(!playing)return;
  if(phoneIsOpen()){closePhone();return;}
  const counts=new Map();
  for(const item of state.inventory)counts.set(item,(counts.get(item)||0)+1);
  const items=counts.size?[...counts].map(([item,count])=>item+' × '+count).join(' · '):
    'Du hast noch keine Sachen. Schau im EDEKA, CITY MARKT oder Surfshop vorbei.';
  const foodNames=['Getränk','Sandwich','Kuchen','Toast',...groceryCatalog.map(p=>p.name)];
  const food=[...new Set(foodNames)].filter(name=>state.inventory.includes(name));
  const options=food.map(name=>({
    label:'🍎 '+name+' verwenden ('+counts.get(name)+' vorhanden)',
    run:()=>useItem(name)
  }));
  options.push({
    label:state.inventory.includes('Smartphone')?'📱 Smartphone herausholen':'📱 Smartphone · CITY MARKT',
    disabled:!state.inventory.includes('Smartphone'),run:openPhone
  });
  options.push({
    label:swWorld?'🏄 Surfbrett (nur in der früheren Fantasie-Karte)':state.inventory.includes('Surfbrett')?'🏄 Surfbrett benutzen':'🏄 Surfbrett · beim Atlantikstrand kaufen',
    disabled:!!swWorld||!state.inventory.includes('Surfbrett'),
    run:()=>{if(!trySurfboard())toast('🏄 Gehe zum Atlantikstrand, um zu surfen.',3);}
  });
  options.push({
    label:swWorld?'🔥 Feuerzeug (nur in der früheren Fantasie-Karte)':state.inventory.includes('Feuerzeug')?'🔥 Feuerzeug – am Lagerfeuer benutzen':'🔥 Feuerzeug · im SPIELMARKT kaufen',
    disabled:!!swWorld||!state.inventory.includes('Feuerzeug'),
    run:()=>{if(!campfireAction())toast('🔥 Gehe zu einer markierten Feuerstelle in den Schwarzwald-Bergen.',3);}
  });
  options.push({label:'Schließen',run:()=>{}});
  openModal('🎒 Dein Inventar',items+'\n\n🚘 Fahrzeuge: '+(state.owned?'Veloce GT':'keine')+
    '\n💰 Guthaben: '+state.cash+' €',options);
}
function useItem(name){
  const at=state.inventory.indexOf(name);
  if(at<0)return false;
  const edible=new Set(['Getränk','Sandwich','Kuchen','Toast',...groceryCatalog.map(p=>p.name)]);
  if(!edible.has(name))return false;
  state.inventory.splice(at,1);
  // Eaten/drunk groceries genuinely help in the game for 45 seconds.
  player.foodBoostUntil=Math.max(elapsed,player.foodBoostUntil||0)+45;
  save();toast('🍎 '+name+' verwendet! Du hast 45 Sekunden extra Energie.',3);
  return true;
}
function spend(cost,success){if(state.cash<cost){toast('Nicht genug Spielgeld! Du brauchst '+cost+' €.');return;}state.cash-=cost;success();save();renderHUD();}
function showShop(s){
  if(s.id==='markt'){
    openModal('🛒 Spielmarkt Schutterwald','Du bist im Laden. Wähle eine Ware. Alles kostet nur virtuelles Spielgeld.',[
      {label:'🥤 Getränk · 15 €',run:()=>spend(15,()=>{state.inventory.push('Getränk');toast('Getränk gekauft!')})},
      {label:'🎒 Rucksack · 80 €',run:()=>spend(80,()=>{state.inventory.push('Rucksack');toast('Rucksack im Inventar!')})},
      {label:state.inventory.includes('Feuerzeug')?'✅ Feuerzeug bereits im Rucksack':'🔥 Feuerzeug kaufen · 35 €',
       disabled:state.inventory.includes('Feuerzeug'),run:()=>spend(35,()=>{
         state.inventory.push('Feuerzeug');toast('🔥 Feuerzeug gekauft! An den markierten Lagerfeuern in den Schwarzwald-Bergen benutzen.',4);
       })},
      {label:state.inventory.includes('Smartphone')?'✅ Smartphone bereits gekauft':'📱 Smartphone kaufen · 270 €',
       disabled:state.inventory.includes('Smartphone'),
       run:()=>spend(270,()=>{state.inventory.push('Smartphone');toast('📱 Smartphone gekauft! Öffne 🎒 Inventar, um es herauszuholen.');})}
    ]);
  }else if(s.id==='cars'){
    const premiumOptions=premiumCars.map(car=>({
      label:car.owned?'✅ '+car.name+' gehört dir':('🚗 '+car.name+' kaufen · '+car.price+' €'),
      disabled:car.owned,
      run:()=>spend(car.price,()=>{
        car.owned=true;car.group.visible=true;
        if(!state.purchasedModels.includes(car.name))state.purchasedModels.push(car.name);
        toast('🚗 '+car.name+' gekauft! Dein Wagen steht auf dem Kundenparkplatz vor dem Autohaus.',4);
      })
    }));
    openModal('🏎️ Autohaus Stahl – Spielangebote',
      'Dies sind fiktive City-Racer-Fahrzeugangebote und Spielpreise, keine echten Angebote des Autohauses Stahl. Gekaufte Wagen stehen auf dem Spielparkplatz. Der Veloce fährt durch das Tor.',
      [{label:state.owned?'✅ Veloce GT bereits gekauft':'🚘 Veloce GT kaufen · 950 €',
        disabled:state.owned,primary:true,run:()=>spend(950,()=>{
          state.owned=true;personal.owned=true;personal.group.visible=true;
          toast('🚘 Veloce gekauft! Steig ein und fahre durch die breite Ausfahrt!',4);
        })},...premiumOptions]);
  }else if(s.id==='cafe'){
    openModal('☕ City Café','Bestelle etwas zu essen. Bezahlen geht mit deinem verdienten Spielgeld.',[
      {label:'🥪 Sandwich · 25 €',run:()=>spend(25,()=>{state.inventory.push('Sandwich');toast('Sandwich gekauft!')})},
      {label:'🍰 Kuchen · 18 €',run:()=>spend(18,()=>{state.inventory.push('Kuchen');toast('Lecker!')})}
    ]);
  }else if(s.id==='service'){
    openModal('🔧 Werkstatt & Tankstelle','Hier kannst du dein Fahrzeug mit Spielgeld tanken, reparieren und verbessern.',[
      {label:'⛽ Leihwagen tanken · 20 €',run:()=>spend(20,()=>{vehicleLoan.fuel=100;toast('Tank wieder voll!')})},
      {label:'🧰 Fahrzeug reparieren · 80 €',run:()=>spend(80,()=>{(player.car||vehicleLoan).health=100;toast('Fahrzeug repariert!')})},
      {label:'🚀 Veloce Motor-Tuning · 300 €',disabled:!state.owned,run:()=>spend(300,()=>{personal.max=49;toast('Motor aufgerüstet!')})}
    ]);
  }else if(s.id==='job'){startJob();}
}
const targets=[{x:93,z:236},{x:334,z:140},{x:237,z:341}];
function startJob(){
  if(state.job){toast('Liefere zuerst dein Paket aus!');return;}
  state.job=true;
  state.jobTarget=state.deliveries%targets.length;
  deliveryMarkers.forEach((m,i)=>m.visible=i===state.jobTarget);
  toast('📦 Paket übernommen! Folge der grünen Markierung.');
  renderHUD();
}
function finishJob(){
  const i=state.jobTarget;
  if(i<0)return;
  deliveryMarkers[i].visible=false;
  state.job=false;state.jobTarget=-1;state.deliveries++;state.cash+=350;
  toast('📦 Zugestellt! +350 € Spielgeld!',4);save();renderHUD();
}
function setCar(car){
  if(player.car){const old=player.car;player.x=old.x+2.8;player.z=old.z+2.5;avatar.group.visible=true;player.car=null;toast('Ausgestiegen');}
  else if(car){
    player.car=car;avatar.group.visible=false;player.x=car.x;player.z=car.z;player.cameraYaw=car.heading;
    toast(car.loaner?'Leihwagen: kostenlos!':'Gute Fahrt, dein '+car.name+'!');
  }
  renderHUD();
}
function tryVehicle(){
  if(showModal||!playing||busRide.bus||rail.onboard||flight.onboard)return;
  if(atlantic.onboard){stopSurf();return;}
  if(edeka.carrying&&!player.car){toast('🛒 Stelle den Einkaufswagen ab, bevor du Auto fährst.',3);return;}
  if(player.car){setCar(null);return;}
  const car=nearestCar();
  if(car&&near(player,car,7)){
    if(!car.owned&&!car.loaner){toast('Dieses Fahrzeug ist noch nicht gekauft!');return;}
    setCar(car);
  }else toast('Gehe zu einem Auto oder Motorrad! Goldener Leihwagen und rotes Motorrad sind kostenlos.');
}
const track=[{x:93,z:236},{x:237,z:341},{x:334,z:140},{x:50.6,z:181.7},{x:53,z:155}];
const start={x:53,z:155};
const raceSegments=[];
let raceTotal=0,prevPoint=start;
for(const p of track){const len=Math.hypot(p.x-prevPoint.x,p.z-prevPoint.z);raceSegments.push({a:prevPoint,b:p,start:raceTotal,len});raceTotal+=len;prevPoint=p;}
function placeRaceAI(distance){
  let left=Math.min(distance,raceTotal);
  let pt=track[track.length-1],yaw=0;
  for(const s of raceSegments){
    if(left<=s.len){
      const t=s.len?left/s.len:0;
      pt={x:s.a.x+(s.b.x-s.a.x)*t,z:s.a.z+(s.b.z-s.a.z)*t};
      yaw=Math.atan2(s.b.x-s.a.x,s.a.z-s.b.z);
      break;
    }left-=s.len;
  }
  npcRace.group.position.set(pt.x+2.6,0,pt.z+2.6);
  npcRace.group.rotation.y=-yaw;
}
function startRace(){
  if(!player.car){toast('Steig zuerst in den goldenen Leihwagen!');return;}
  if(race){toast('Rennen läuft bereits!');return;}
  const car=player.car;car.x=0;car.z=-30;car.heading=0;car.speed=0;
  car.group.position.set(car.x,0,car.z);car.group.rotation.y=0;
  player.x=car.x;player.z=car.z;player.cameraYaw=0;
  race={elapsed:0,index:0,points:track,aiProgress:0};
  checkpoint.visible=true;checkpoint.position.set(track[0].x,0,track[0].z);
  npcRace.group.visible=true;
  placeRaceAI(0);
  toast('🏁 Rennen gestartet! Folge den türkisen Ringen!',4);renderHUD();
}
function finishRace(){
  const raceTime=race.elapsed;
  const won=race.aiProgress<1;
  npcRace.group.visible=false;checkpoint.visible=false;
  race=null;
  if(won){state.cash+=650;state.wins++;toast('🏆 GEWONNEN! '+raceTime.toFixed(1)+'s · +650 €',5);}
  else{state.cash+=180;toast('🏁 Ziel erreicht! +180 € Teilnahmegeld',4);}
  save();renderHUD();
}
function nearPump(){return station.pumps.some(p=>Math.hypot(player.x-p.x,player.z-p.z)<10);}
function openFuelMenu(car){
  if(!car){toast('⛽ Fahre mit einem Auto zur Zapfsäule.');return;}
  if(Math.abs(car.speed)>1.5){toast('⛽ Bitte zum Tanken anhalten!');return;}
  const missing=Math.max(0,100-car.fuel),price=Math.ceil(missing*.45);
  openModal('⛽ CITY TANK',car.name+' · Tank: '+Math.round(car.fuel)+' % · Volltanken: '+price+' € Spielgeld',[
    {label:'⛽ Volltanken · '+price+' €',disabled:missing<.1,primary:true,run:()=>spend(price,()=>{car.fuel=100;toast('⛽ Vollgetankt!');renderHUD();})},
    {label:'⛽ 20 % nachtanken · 9 €',disabled:missing<1,run:()=>spend(9,()=>{car.fuel=Math.min(100,car.fuel+20);toast('⛽ Getankt!');renderHUD();})},
    {label:'Schließen',run:()=>{}}
  ]);
}
function showHomeWelcome(){
  openModal('🏠 Mein Wohnhaus','Das Haus gehört dir! Gehe durch die offene Haustür. Drinnen gibt es Küche, Badezimmer mit WC, Wohnzimmer und ein Bett.',[
    {label:'🏠 Haus betreten',primary:true,run:()=>{player.x=home.x;player.z=home.z-10;player.y=0;avatar.group.position.set(player.x,0,player.z);toast('🏠 Willkommen zu Hause!',3)}},
    {label:'Schließen',run:()=>{}}
  ]);
}
function insideHome(){return Math.abs(player.x-home.x)<home.w/2-1&&Math.abs(player.z-home.z)<home.d/2-1;}
function homeAction(){
  if(insideHome()){
    if(near(player,{x:home.x-8,z:home.z+11},5)){
      openModal('🍳 Deine Küche','Du kannst etwas kochen oder Wasser trinken.',[
        {label:'🥪 Toast zubereiten (kostenlos)',primary:true,run:()=>{state.inventory.push('Toast');save();toast('🍳 Toast in deinem Inventar!')}},
        {label:'🚰 Wasser trinken',run:()=>toast('💧 Erfrischt!',2)}
      ]);return true;
    }
    if(near(player,{x:home.x+13,z:home.z+3},5)){
      openModal('🚽 Dein Badezimmer','Das ist dein eigenes WC mit Waschbecken und Badewanne.',[
        {label:'🚽 Toilette benutzen',primary:true,run:()=>toast('✅ Badezimmer benutzt.',2)},
        {label:'🧼 Hände waschen',run:()=>toast('🫧 Hände gewaschen.',2)}
      ]);return true;
    }
    if(near(player,{x:home.x+11,z:home.z-10.5},5)){
      openModal('🛏️ Dein Schlafzimmer','Du kannst im Bett schlafen und den Tagesablauf weiterschalten.',[
        {label:'🌙 Schlafen',primary:true,run:()=>{day=(day+.18)%1;toast('😴 Ausgeschlafen!',3)}}
      ]);return true;
    }
  }
  if(near(player,{x:home.x,z:home.z-18},7)){showHomeWelcome();return true;}
  return false;
}
function closestNPC(dist=5){
  let best=null,d=dist;
  for(const n of npcs){
    const distance=Math.hypot(player.x-n.g.position.x,player.z-n.g.position.z);
    if(distance<d){d=distance;best=n;}
  }
  return best;
}
function markWanted(level){
  crimeState.wanted=Math.max(crimeState.wanted,level);
  crimeState.seconds=Math.max(crimeState.seconds,25+level*12);
  renderHUD();
}
function punchAction(){
  if(!playing||showModal||player.car||rail.onboard||flight.onboard||crimeState.arrestTime>0)return;
  if(crimeState.punchWait>0)return;
  crimeState.punchWait=.7;crimeState.attackTime=.5;
  const target=closestNPC(4.3);
  if(target){
    target.stunned=4;target.dir*=-1;
    markWanted(1);toast('🥊 Treffer! Die Person flieht und die Polizei wird informiert.',3);
  }else toast('🥊 Schlag ins Leere. Gehe näher zu einer Spielfigur.',2);
}
function burglaryAction(){
  for(const b of burglarHomes){
    if(!b.open&&near(player,{x:b.x,z:b.z-2},7)){
      b.open=true;b.door.visible=false;
      const idx=solids.indexOf(b.lock);if(idx>=0)solids.splice(idx,1);
      markWanted(2);toast('🚨 Einbruch im Spiel! Die Haustür ist offen – Polizei alarmiert!',4);
      return true;
    }
    if(b.open&&near(player,{x:b.x,z:b.centerZ+10},5)){
      if(b.looted){toast('📦 Hier sind keine Wertsachen mehr.',2);return true;}
      b.looted=true;b.loot.visible=false;state.burgled.push(b.id);
      state.cash+=180;markWanted(3);save();renderHUD();
      toast('💰 Wertsachen eingesammelt: +180 € Spielgeld · Polizei sucht dich!',4);
      return true;
    }
  }
  return false;
}
function robAction(){
  if(!playing||showModal||player.car||rail.onboard||flight.onboard||crimeState.arrestTime>0)return;
  // Fictional game-only robbery, with police consequences and no gore.
  const n=closestNPC(5.3);
  if(n){
    if(n.robbed){toast('Die Spielfigur hat kein Spielgeld mehr.',2);return;}
    n.robbed=true;n.stunned=5;n.dir*=-1;
    const money=40+Math.floor(rng()*75);
    state.cash+=money;markWanted(2);save();renderHUD();
    toast('💰 '+money+' € Spielgeld erbeutet – Polizei verständigt!',4);
    return;
  }
  if(burglaryAction())return;
  toast('🔎 Keine Person in Reichweite. Vor einem fremden Haus kannst du einen Einbruch versuchen.',3);
}
function updateWanted(dt){
  crimeState.punchWait=Math.max(0,crimeState.punchWait-dt);
  crimeState.attackTime=Math.max(0,crimeState.attackTime-dt);
  if(avatar.group.children.length>0){
    avatar.group.rotation.z=crimeState.attackTime>0?Math.sin((.5-crimeState.attackTime)*18)*.16:0;
  }
  if(crimeState.arrestTime>0){
    crimeState.arrestTime=Math.max(0,crimeState.arrestTime-dt);
    if(crimeState.arrestTime===0){
      player.x=prison.x;player.z=prison.z-42;player.y=0;player.vertical=0;
      avatar.group.position.set(player.x,0,player.z);
      toast('🚔 Entlassen. Fahndung beendet.',4);renderHUD();
    }
    return;
  }
  if(!crimeState.wanted||rail.onboard||flight.onboard)return;
  crimeState.seconds-=dt;
  if(crimeState.seconds<=0){crimeState.wanted=0;crimeState.seconds=0;toast('🟢 Fahndung beendet.',2);renderHUD();return;}
  // An active police patrol visibly follows the culprit through the street grid.
  if(patrolCar){
    const g=patrolCar.group,x=g.position.x,z=g.position.z,dx=player.x-x,dz=player.z-z;
    const distance=Math.hypot(dx,dz);
    if(distance>2&&distance<1000){
      const step=dt*24, nx=x+dx/distance*step,nz=z+dz/distance*step;
      if(!wallCollision(nx,nz,2,true))g.position.set(nx,0,nz);
      else if(!wallCollision(nx,z,2,true))g.position.x=nx;
      else if(!wallCollision(x,nz,2,true))g.position.z=nz;
      g.rotation.y=-Math.atan2(dx,-dz);
    }
    if(distance<6&&crimeState.wanted>=2&&!player.car){
      const fine=Math.min(state.cash,60+crimeState.wanted*20);
      state.cash-=fine;crimeState.wanted=0;crimeState.seconds=0;
      crimeState.arrestTime=7;
      player.x=prison.x;player.z=prison.z-42;
      player.y=0;player.vertical=0;
      avatar.group.position.set(player.x,0,player.z);
      save();renderHUD();toast('🚔 Festgenommen! 7 Sekunden Arrest, '+fine+' € Spielgeld Strafe.',5);
    }
  }
}

function interact(){
  if(!playing||showModal||crimeState.arrestTime>0)return;
  if(flight.onboard)return;
  if(atlantic.onboard){surfAction();return;}
  if(!player.car&&surfShopAction())return;
  if(busRide.bus){busAction();return;}
  if(rail.onboard){trainSeatMenu();return;}
  if(!player.car&&busAction())return;
  if(airportAction())return;
  if(!player.car&&franceAction())return;
  if(!player.car&&trainAction())return;
  if(nearPump()){openFuelMenu(player.car);return;}
  if(!player.car&&edekaAction())return;
  if(!player.car&&hikingAction())return;
  if(!player.car&&homeAction())return;
  if(!player.car&&burglaryAction())return;
  if(state.job&&near(player,targets[state.jobTarget],9)){finishJob();return;}
  const pick=collectibles.find(c=>!c.taken&&near(player,c,5.5));
  if(pick){pick.taken=true;pick.obj.visible=false;state.cash+=20;state.inventory.push('Fundmünze');toast('🪙 Münze eingesammelt · +20 €!');save();renderHUD();return;}
  if(!player.car){
    const s=shops.find(s=>Math.abs(player.x-s.x)<s.w/2+6&&player.z>s.front-8&&player.z<s.z+s.d/2+7);
    if(s){showShop(s);return;}
    if(near(player,{x:-20,z:126},13)){startJob();return;}
    if(near(player,{x:home.x,z:home.z-18},8)){showHomeWelcome();return;}
  }else if(near(player,start,19)){startRace();return;}
  toast(player.car?'🏁 Fahre zum blauen Rennmarker oder steige aus!':'Betritt einen Laden oder folge dem gelben Jobmarker.');
}
function wallCollision(x,z,radius=.65,isVehicle=false){
  // Enlarged vehicle bounds: cars MUST stay outside every building including shop doors.
  const surfing=atlantic.onboard&&!isVehicle&&x<2200;
  if(swWorld&&x<2200){
    const bounds=swMapData.bounds;
    if(x<bounds[0]+radius||x>bounds[2]-radius||
       z<bounds[1]+radius||z>bounds[3]-radius)return true;
    if(swWorld.collides(x,z,radius))return true;
  }else if(x<2200){
    if(x< -680+radius||z< -620+radius)return true;
  }
  if(x>4800-radius)return true;
  if(x<2200&&!swWorld){
    if(surfing){if(z>atlantic.seaMax-radius||x< -625||x>1870)return true;}
    else if(z>atlantic.shoreZ-radius)return true;
  }else if(x>=2200&&z>620-radius)return true;
  if(x>1920-radius&&x<2200+radius)return true;
  if(france.built&&x>=2200&&x<=4800&&riverCollision(x,z,radius))return true;
  if(isVehicle&&crossingCollision(x,z,radius))return true;
  // Shopping inside EDEKA is for pedestrians and carts, not road vehicles.
  if(isVehicle&&Math.abs(x-edeka.x)<edeka.w/2+radius&&
    z>edeka.front-radius&&z<edeka.z+edeka.d/2+radius)return true;
  if(isVehicle)for(const o of obstacles){if(Math.hypot(x-o.x,z-o.z)<o.r+radius)return true;}
  if(isVehicle&&garageRailingCollision(x,z,radius,player.car))return true;
  if(isVehicle)for(const hill of mountainBases){if(Math.hypot(x-hill.x,z-hill.z)<hill.r+radius)return true;}
  for(const b of solids){
    if(Math.abs(x-b.x)<b.w/2+radius&&Math.abs(z-b.z)<b.d/2+radius)return true;
  }
  for(const s of shops){
    const dx=Math.abs(x-s.x),front=s.front,back=s.z+s.d/2, half=s.w/2;
    if(dx<half+radius && z>front-radius && z<back+radius){
      if(isVehicle){
        // Only cars in the Autohaus may use its large open showroom doorway.
        // Narrow central exit corridor remains open until the road is reached.
        // All side walls, other shops and the back of the showroom stay solid.
        const usableHalfWidth=s.door/2-radius-.35;
        const insideDriveout=s.id==='cars'&&
          dx<usableHalfWidth&&z<front+24-radius;
        if(!insideDriveout)return true;
        continue;
      }
      const sidewall=dx>half-0.3-radius;
      const rearwall=z>back-0.3-radius;
      const frontwall=z<front+0.5+radius && dx>s.door/2-radius;
      if(sidewall||rearwall||frontwall)return true;
    }
  }
  return false;
}
function updateFoot(dt){
  const f=Math.max(-1,Math.min(1,input.forward)),r=Math.max(-1,Math.min(1,input.side));
  const norm=Math.max(1,Math.hypot(f,r));const moving=Math.hypot(f,r)>.1;
  const energy=elapsed<(player.foodBoostUntil||0)?1.17:1;
  const speed=(input.sprint?11:6.8)*dt*energy/norm;
  const yaw=player.cameraYaw,dirX=Math.sin(yaw)*f+Math.cos(yaw)*r;
  const dirZ=-Math.cos(yaw)*f+Math.sin(yaw)*r;
  const oldGround=mountainHeight(player.x,player.z);
  const nx=player.x+dirX*speed,nz=player.z+dirZ*speed;
  if(!wallCollision(nx,player.z)&&Math.abs(mountainHeight(nx,player.z)-oldGround)<2.6)
    player.x=nx;
  if(!wallCollision(player.x,nz)&&Math.abs(mountainHeight(player.x,nz)-mountainHeight(player.x,player.z))<2.6)
    player.z=nz;
  if(moving)player.heading=Math.atan2(dirX,-dirZ);
  const floor=mountainHeight(player.x,player.z);
  if(player.y>floor+.01||player.vertical!==0){
    player.vertical-=22*dt;player.y+=player.vertical*dt;
    if(player.y<=floor){player.y=floor;player.vertical=0;}
  }else{player.y=floor;player.vertical=0;}
  avatar.group.position.set(player.x,player.y,player.z);
  avatar.group.rotation.y=-player.heading;
  const walk=Math.sin(elapsed*(input.sprint?19:13))*(moving?.33:0);
  avatar.legs[0].rotation.x=walk;avatar.legs[1].rotation.x=-walk;
}
function jump(){if(player.car||busRide.bus||rail.onboard||flight.onboard||atlantic.onboard||!playing||showModal)return;if(Math.abs(player.y-mountainHeight(player.x,player.z))<.2){player.vertical=9;toast('⬆ Spring! ',.8);}}
function updateCar(dt){
  const c=player.car;
  if(!c)return;
  let pedal=Math.max(0,input.forward);
  let brake=Math.max(0,-input.forward);
  if(input.gas)pedal=1;
  if(input.brake)brake=1;
  if(c.fuel<=0){pedal=0;if(Math.abs(c.speed)<.3)toast('⛽ Tank leer! Werkstatt aufsuchen.',1);}
  if(rail.gateClosed&&Math.abs(c.z)<9&&Math.abs(c.x-rail.x)<33&&Math.abs(c.speed)>2)c.speed*=Math.exp(-1.6*dt);
  const accel=c.accel*(c.health/100*.65+.35);
  if(pedal)c.speed+=accel*pedal*dt;
  if(brake)c.speed-=24*brake*dt;
  if(!pedal&&!brake)c.speed*=Math.exp(-1.85*dt);
  if(Math.abs(c.speed)<.03)c.speed=0;
  c.speed=THREE.MathUtils.clamp(c.speed,-11,c.max*(c.health/100*.65+.35));
  const steer=input.side;
  if(Math.abs(c.speed)>.25){
    c.heading+=steer*dt*(1.35+Math.min(Math.abs(c.speed)/27,.9))*Math.sign(c.speed);
  }
  // Continuous collision sweep avoids tunnelling through walls at high speed.
  if(mustStopAtRed(c.x,c.z,c.heading,c.speed)){c.speed=Math.max(0,c.speed-45*dt);if(c.speed<1)c.speed=0;}
  const dx=Math.sin(c.heading)*c.speed*dt,dz=-Math.cos(c.heading)*c.speed*dt;
  const steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.65));
  let hit=false;
  for(let j=0;j<steps;j++){
    const nx=c.x+dx/steps,nz=c.z+dz/steps;
    if(wallCollision(nx,nz,c.bike?1.05:2.35,true)){hit=true;break;}
    c.elevation=swWorld&&nx<2200?swWorld.elevation(nx,nz):parkingGarageHeight(c,nx,nz);
    c.x=nx;c.z=nz;
  }
  if(hit){
    if(collisionCooldown<=0 && Math.abs(c.speed)>3){
      c.health=Math.max(8,c.health-Math.min(24,Math.abs(c.speed)*.8));
      collisionCooldown=.65;toast('💥 Unfall! Fahrzeugzustand: '+Math.round(c.health)+'%',2);
    }
    c.speed=0;
  }
  c.fuel=Math.max(0,c.fuel-Math.abs(c.speed)*dt*.008);
  c.group.position.set(c.x,c.elevation||0,c.z);c.group.rotation.y=-c.heading;
  player.x=c.x;player.z=c.z;
  // The fixed chase camera follows vehicle direction; touch-drag adjusts only look offset.
  player.cameraYaw=THREE.MathUtils.lerp(player.cameraYaw,c.heading,Math.min(1,dt*(firstPerson?7:3)));
}
function updateTraffic(dt){
  for(const t of traffic){
    if(t.gp){
      let left=t.parked?0:t.speed*dt,guard=0;
      while(left>0&&guard++<10){
        const pt=swWorld.map.points[t.to],dx=pt[0]-t.x,dz=pt[1]-t.z,dist=Math.hypot(dx,dz);
        if(dist>.05){
          const moved=Math.min(left,dist);
          t.x+=dx/dist*moved;t.z+=dz/dist*moved;
          t.g.rotation.y=-Math.atan2(dx,-dz);
          left-=moved;
          if(moved<dist-.001)break;
        }
        const next=swWorld.nextTrafficRoad(t,t.to,t.from);
        if(!next){left=0;break;}
        t.from=t.to;t.to=next.next;
      }
      t.g.position.set(t.x,swWorld.elevation(t.x,t.z),t.z);
      updateTrafficDriver(t,dt);
    }else{
      const isFrance=!!t.french;
      const nearSignal=!isFrance&&trafficLights.some(s=>s.axis===t.axis&&
        (t.axis==='z'?Math.abs(t.x-s.x)<8&&Math.abs(t.z-s.z)<18:Math.abs(t.z-s.z)<8&&Math.abs(t.x-s.x)<18));
      const nearClosedGate=!isFrance&&rail.gateClosed&&t.axis==='x'&&Math.abs(t.z)<9&&
        ((t.dir<0&&t.x>rail.x+14&&t.x<rail.x+34)||
        (t.dir>0&&t.x<rail.x-14&&t.x>rail.x-34));
      const move=((nearSignal&&!signalGreen(t.axis))||nearClosedGate||t.parked)?0:t.speed*dt;
      if(t.axis==='z')t.z+=move*t.dir;
      else t.x+=move*t.dir;
      if(isFrance){
        if(t.x>4750)t.x=2350;if(t.x<2350)t.x=4750;
        if(t.z>460)t.z=-460;if(t.z< -460)t.z=460;
      }else{
        if(t.x>364)t.x=-364;if(t.x< -364)t.x=364;
        if(t.z>364)t.z=-364;if(t.z< -364)t.z=364;
      }
      t.g.position.set(t.x,0,t.z);
      t.g.rotation.y=t.axis==='z'?(t.dir>0?Math.PI:0):(t.dir>0?-Math.PI/2:Math.PI/2);
      updateTrafficDriver(t,dt);
    }
    if(player.car&&Math.hypot(t.x-player.car.x,t.z-player.car.z)<3.9
        &&Math.abs(player.car.speed)>2&&collisionCooldown<=0){
      player.car.health=Math.max(8,player.car.health-Math.min(20,Math.abs(player.car.speed)*.7));
      player.car.speed=0;collisionCooldown=.85;
      toast('💥 Zusammenstoß mit dem Verkehr!',2);
    }
  }
}

function updateNPCs(dt){
  for(const n of npcs){
    if(n.stunned>0)n.stunned=Math.max(0,n.stunned-dt);
    if(n.gp){
      const dx=n.b[0]-n.a[0],dz=n.b[1]-n.a[1],length=Math.max(1,Math.hypot(dx,dz));
      n.progress+=n.dir*n.speed*(n.stunned>0?2.5:1)*dt/length;
      if(n.progress>1){n.progress=1;n.dir=-1;}
      if(n.progress<0){n.progress=0;n.dir=1;}
      const x=n.a[0]+dx*n.progress,z=n.a[1]+dz*n.progress;
      n.g.position.set(x,swWorld.elevation(x,z),z);
      n.g.rotation.y=-Math.atan2(dx*n.dir,-dz*n.dir);
    }else{
      n.t+=n.dir*n.speed*(n.stunned>0?2.5:1)*dt;
      if(n.t>338){n.t=338;n.dir=-1;}
      if(n.t< -338){n.t=-338;n.dir=1;}
      n.g.position.set(n.axis==='z'?n.fixed:n.t,0,n.axis==='z'?n.t:n.fixed);
      n.g.rotation.y=n.axis==='z'?(n.dir>0?Math.PI:0):(n.dir>0?-Math.PI/2:Math.PI/2);
    }
    n.legs[0].rotation.x=Math.sin(elapsed*9+n.phase)*.27;
    n.legs[1].rotation.x=-n.legs[0].rotation.x;
  }
}

function updateMission(dt){
  for(const [i,c] of collectibles.entries()){
    if(c.taken)continue;
    c.obj.position.y=1.3+Math.sin(elapsed*2+i)*.3;
    c.obj.rotation.y+=dt*1.7;
    // Pickups are intentionally collected with the interaction button, not merely by walking over them.
  }
  if(!rail.onboard&&!flight.onboard&&state.job&&near(player,targets[state.jobTarget],7.5))finishJob();
  if(france.activeJob&&!player.car&&near(player,{x:4100,z:150},18))finishFrenchDelivery();
  if(race){
    race.elapsed+=dt;
    const aiDist=Math.min(raceTotal,race.elapsed*11.1);
    race.aiProgress=aiDist/raceTotal;
    placeRaceAI(aiDist);
    const target=race.points[race.index];
    if(target&&player.car&&near(player,target,14)){
      race.index++;
      if(race.index===race.points.length){finishRace();}
      else{
        checkpoint.position.set(race.points[race.index].x,0,race.points[race.index].z);
        toast('✅ Checkpoint '+race.index+'/'+race.points.length,1.25);
      }
    }
  }
}
function updateShopsRoof(){
  if(home.roof)home.roof.visible=!(Math.abs(player.x-home.x)<home.w/2-1&&Math.abs(player.z-home.z)<home.d/2-1);
  for(const b of burglarHomes){
    b.roof.visible=!(b.open&&Math.abs(player.x-b.x)<18&&player.z>b.z&&player.z<b.centerZ+16);
  }
  if(edeka.roof){
    const show=!isInEdeka();
    edeka.roof.visible=show;
    edeka.roofBase.visible=show;
  }
  for(const g of garages){
    if(!g.rooftop)continue;
    const inside=player.car&&parkingGarageAt(player.x,player.z)===g;
    g.rooftop.visible=!inside;
    for(const deck of g.decks||[]){
      const deckHeight=deck.position.y;
      deck.visible=!inside||(deckHeight<(player.car.elevation||0)+.10);
    }
  }
  for(const hut of hiking.huts){
    if(hut.roof)hut.roof.visible=!(Math.abs(player.x-hut.x)<7.5&&Math.abs(player.z-hut.z)<7.0&&!player.car);
  }
  for(const s of shops){
    const showCeiling=!(Math.abs(player.x-s.x)<s.w/2-1&&player.z>s.front&&player.z<s.z+s.d/2);
    s.roof.visible=showCeiling;
    if(s.roofBase)s.roofBase.visible=showCeiling;
  }
}
function updateCamera(dt){
  if(atlantic.onboard){
    const yaw=player.cameraYaw,eye=new THREE.Vector3(player.x,player.y+1.35,player.z);
    if(firstPerson){
      camera.position.lerp(eye,Math.min(1,dt*12));
      camera.lookAt(eye.x+Math.sin(yaw)*19,eye.y+.3+player.camPitch*10,eye.z-Math.cos(yaw)*19);
      avatar.group.visible=false;
    }else{
      const desired=new THREE.Vector3(player.x-Math.sin(yaw)*12,player.y+6.6,player.z+Math.cos(yaw)*12);
      camera.position.lerp(desired,Math.min(1,dt*6));
      camera.lookAt(player.x,player.y+1,player.z);avatar.group.visible=true;
    }
    return;
  }
  if(busRide.bus&&firstPerson){
    const bus=busRide.bus,h=bus.heading;
    const eye=new THREE.Vector3(bus.x+1.6*Math.sin(h),2.65,bus.z-1.6*Math.cos(h));
    camera.position.copy(eye);
    const yaw=player.cameraYaw;
    camera.lookAt(eye.x+Math.sin(yaw)*17,eye.y+player.camPitch*9,
      eye.z-Math.cos(yaw)*17);
    avatar.group.visible=false;return;
  }
  if(rail.onboard&&firstPerson&&rail.train&&rail.interior){
    const interior=rail.interior;
    const seated=interior.seat!==0;
    const eye=new THREE.Vector3(rail.x+(seated?interior.seat*1.12:(interior.walkX||0)),
      seated?2.84:interior.cameraY,
      rail.train.position.z+(interior.walkZ||0));
    camera.position.copy(eye);
    const yaw=player.cameraYaw;
    camera.lookAt(eye.x+Math.sin(yaw)*17,eye.y+player.camPitch*12,
      eye.z-Math.cos(yaw)*17);
    avatar.group.visible=false;
    return;
  }
  const tgt=flight.onboard?{x:flight.plane.position.x,y:flight.plane.position.y+5,z:flight.plane.position.z,yaw:flight.stop===0?Math.PI/2:-Math.PI/2}:busRide.bus?{x:busRide.bus.x,y:2.1,z:busRide.bus.z,yaw:busRide.bus.heading}:rail.onboard?{x:rail.x,y:5,z:rail.train.position.z,yaw:Math.PI}:player.car?{x:player.car.x,y:1.4+(player.car.elevation||0),z:player.car.z,yaw:player.cameraYaw}:
    {x:player.x,y:player.y+1.6,z:player.z,yaw:player.cameraYaw};
  const angle=tgt.yaw;
  if(firstPerson){
    const shift=player.car?1.0:0;
    const eye=new THREE.Vector3(tgt.x,tgt.y+shift,tgt.z);
    const ahead=new THREE.Vector3(tgt.x+Math.sin(angle)*20,tgt.y+shift-1+player.camPitch*13,tgt.z-Math.cos(angle)*20);
    camera.position.lerp(eye,Math.min(1,dt*16));
    camera.lookAt(ahead);
    avatar.group.visible=false;
  }else{
    avatar.group.visible=!(player.car||busRide.bus||rail.onboard||flight.onboard);
    const distance=flight.onboard?33:(busRide.bus?20:(rail.onboard?21:(player.car?13:10)));
    const desired=new THREE.Vector3(
      tgt.x-Math.sin(angle)*distance,tgt.y+(player.car?6.8:5.4)+player.camPitch*5,tgt.z+Math.cos(angle)*distance);
    desired.y=Math.max(2.3,desired.y);
    camera.position.lerp(desired,Math.min(1,dt*5));
    camera.lookAt(tgt.x,tgt.y+1.15,tgt.z);
  }
}
function drawMap(){
  const c=$('minimap').getContext('2d'),W=176,scale=.32;
  const onFrance=player.x>=2200 || (flight.side===1&&!flight.onboard);
  c.clearRect(0,0,W,W);c.save();c.beginPath();c.arc(88,88,86,0,Math.PI*2);c.clip();
  c.fillStyle=onFrance?'#91a879':'#789276';c.fillRect(0,0,W,W);
  c.translate(88,88);
  if(!onFrance&&!swWorld&&player.z>380){
    c.fillStyle='#4b9eb6';
    c.fillRect(-88,(atlantic.shoreZ-player.z)*scale,176,176);
    c.fillStyle='#dec68e';
    c.fillRect(-88,(447-player.z)*scale,176,Math.max(1,(atlantic.shoreZ-447)*scale));
  }
  if(onFrance){
    c.fillStyle='#497f9a';
    for(let z=-600;z<=600;z+=10)
      c.fillRect((riverX(z)-player.x)*scale-6,(z-player.z)*scale-2,12,4);
    c.fillStyle='#5c666a';
    for(const r of france.roadsX)c.fillRect((r-player.x)*scale-3,-88,6,176);
    for(const r of france.roadsZ)c.fillRect(-88,(r-player.z)*scale-3,176,6);
    c.fillStyle='#d6c5a2';
    for(const bridge of france.bridges)c.fillRect((riverX(bridge)-player.x)*scale-14,(bridge-player.z)*scale-3,28,6);
  }else if(swWorld){
    const paths=swWorld.nearbyRoads(player.x,player.z,370);
    c.lineCap='round';
    for(const road of paths){
      c.strokeStyle=road.kind===0?'#384f57':'#7a806d';
      c.lineWidth=Math.max(1.0,Math.min(5,road.width*scale));
      c.beginPath();
      c.moveTo((road.a[0]-player.x)*scale,(road.a[1]-player.z)*scale);
      c.lineTo((road.b[0]-player.x)*scale,(road.b[1]-player.z)*scale);
      c.stroke();
    }
    const lake=swMapData.lake;
    if(lake?.length){
      c.fillStyle='#398fb1';c.beginPath();
      for(const [i,p] of lake.entries()){
        const xx=(p[0]-player.x)*scale,zz=(p[1]-player.z)*scale;
        if(!i)c.moveTo(xx,zz);else c.lineTo(xx,zz);
      }
      c.closePath();c.fill();
    }
  }else for(const r of roads){
    c.fillStyle='#3b4c56';
    c.fillRect((r-player.x)*scale-3,-88,6,176);
    c.fillRect(-88,(r-player.z)*scale-3,176,6);
  }
  const dots=[
    ...(onFrance?[]:swWorld?
      swMapData.landmarks.map(l=>({x:l[1],z:l[2],color:'#dec68f'})):
      [{x:atlantic.shop.x,z:atlantic.shop.z,color:'#67dfff'},
       ...hiking.huts.map(h=>({x:h.x,z:h.z,color:'#f8d999'}))]),
    ...busStops.map(stop=>({x:stop.x,z:stop.z,color:'#f7da82'})),
    {x:home.x,z:home.z,color:'#a8ed9b'},
    {x:edeka.x,z:edeka.z,color:'#f9e55a'},
    ...garages.map(g=>({x:g.x,z:g.z,color:'#a9eaff'})),
    {x:93,z:236,color:'#e6e6eb'},
    ...rail.stations.map(st=>({x:rail.x+14,z:st.z,color:'#fce7a1'})),
    {x:rail.x,z:0,color:rail.gateClosed?'#fa4141':'#e8e4ad'},
    ...airports.map(a=>({x:a.gate.x,z:a.gate.z,color:'#9bdcfb'})),
    ...(onFrance?france.landmarks.map(l=>({x:l.x,z:l.z,color:'#ffec9c'})):[]),
    ...(onFrance&&france.carMarket?[{x:france.carMarket.x,z:france.carMarket.front,color:'#ffb77a'}]:[]),
    ...(onFrance&&france.activeJob?[{x:4100,z:150,color:'#64ff99'}]:[]),
    {x:station.x,z:station.z,color:'#36eea9'},
    {x:-20,z:126,color:'#fce277'},
    {x:53,z:155,color:'#63dcff'},
    {x:225,z:251,color:'#ef9e5d'},
    {x:900,z:128,color:'#ee876d'},
    {x:93,z:236,color:'#cdddf3'}
  ];
  if(state.job)dots.push({...targets[state.jobTarget],color:'#57ff98'});
  if(race)dots.push({...race.points[race.index],color:'#44fcff'});
  dots.forEach(p=>{const x=(p.x-player.x)*scale,z=(p.z-player.z)*scale;if(Math.hypot(x,z)>82)return;
    c.beginPath();c.fillStyle=p.color;c.arc(x,z,3.8,0,Math.PI*2);c.fill();});
  c.save();c.rotate(-player.cameraYaw);
  c.beginPath();c.moveTo(0,-9);c.lineTo(-6,7);c.lineTo(6,7);c.closePath();c.fillStyle='#fff';c.fill();c.strokeStyle='#11364e';c.lineWidth=2;c.stroke();c.restore();
  c.restore();
}
function hint(){
  let text='';
  if(atlantic.onboard){
    text='🏄 ATLANTIK: Joystick lenken · Gas/W paddeln · E/AKTION: am Strand absteigen';
  }
  else if(atlantic.seaMesh&&!player.car&&!busRide.bus&&!rail.onboard&&!flight.onboard&&near(player,atlantic.shop,22)){
    text='🏄 E / AKTION: Atlantik Surf Shop · Surfbrett kaufen & surfen';
  }
  else if(!player.car&&hiking.fires.some(f=>near(player,f,7))){
    text='🔥 E / AKTION: Lagerfeuer mit Feuerzeug anzünden oder löschen';
  }
  else if(!player.car&&hiking.huts.some(h=>near(player,h,14))){
    text='🛖 E / AKTION: Schwarzwald-Hütte betreten & schlafen';
  }
  else if(!swWorld&&!player.car&&player.z< -352&&player.z> -620&&player.x>-270&&player.x<780){
    text='🥾 Schwarzwald-Wanderweg: Berge hinaufwandern und Hütten besuchen';
  }
  else if(busRide.bus){text='🚌 Im Bus: E / AKTION an der Haltestelle aussteigen · V / 👁 Kamera';}
  else if(rail.onboard){text=rail.interior.seat===0?'🚆 Wischen + Joystick/WASD: im Gang laufen · E / AKTION: Sitz wählen':'🚆 Du sitzt · E / AKTION: Aufstehen oder Platz wechseln';}
  else if(france.carMarket&&!player.car&&near(player,{x:france.carMarket.x,z:france.carMarket.front-4},21)){
    text='🇫🇷 E / AKTION: Renault, Peugeot oder Citroën kaufen';
  }
  else if(!player.car&&nearestBusStop()>=0){
    const i=nearestBusStop();
    text=busAtStop(i)?'🚌 E / AKTION: In Bus einsteigen':'🚏 E / AKTION: Haltestelle '+busStops[i].name;
  }
  else if(!player.car&&near(player,edeka.cartStation,6)){
    text=edeka.carrying?'🛒 E / AKTION: Einkaufswagen zurückstellen':'🛒 E / AKTION: Einkaufswagen nehmen';
  }
  else if(!player.car&&isInEdeka()){
    const closeGood=edeka.products.some(p=>near(player,p,4.6));
    if(near(player,edeka.register,6))text='🧾 E / AKTION: Kasse · '+edekaTotal()+' € bezahlen';
    else text=closeGood?'🛒 E / AKTION: Ware aus dem Regal nehmen':'🛒 Suche Regale, nimm Sachen heraus und gehe zur Kasse';
  }
  else if(player.car&&parkingGarageAt(player.x,player.z)){
    text='🅿️ Parkhaus: rechts Rampe hoch zu P1, hinten links zu P2 · Fahrzeughöhe '+Math.round(player.car.elevation||0)+' m';
  }
  else if(france.built&&flight.side===1&&!player.car&&near(player,{x:2884,z:-80},13)){
    text='📦 E / AKTION: Französischen Lieferjob starten';
  }
  else if(france.activeJob&&near(player,{x:4100,z:150},22)){
    text='🇫🇷 E / AKTION: Paket am französischen Markt abgeben';
  }
  else if(!player.car&&insideHome()){
    if(near(player,{x:home.x-8,z:home.z+11},6))text='🍳 E / AKTION: Küche benutzen';
    else if(near(player,{x:home.x+13,z:home.z+3},6))text='🚽 E / AKTION: WC benutzen';
    else if(near(player,{x:home.x+11,z:home.z-10.5},6))text='🛏️ E / AKTION: Schlafen';
    else text='🏠 Dein Wohnhaus: Küche, WC, Schlafzimmer, Wohnzimmer';
  }
  else if(!player.car&&burglarHomes.some(b=>!b.open&&near(player,{x:b.x,z:b.z-2},9)))text='🚪 E / AKTION: In fremdes Haus einbrechen';
  else if(!player.car&&burglarHomes.some(b=>b.open&&near(player,{x:b.x,z:b.centerZ+10},6)))text='💰 E / AKTION: Wertsachen einsammeln';
  else if(!player.car&&closestNPC(4.5))text='🥊 G / SCHLAG oder H / RAUB (Polizei!)';
  else if(flight.onboard)text='✈️ Flug nach '+airports[1-flight.stop].country;
  else if(!player.car&&airportIndexNearby()>=0)text='✈️ E / AKTION: Flugtickets / Boarding';
  else if(rail.onboard)text='🚆 Innenraum · E: Sitzplatz · V/👁: Kamera · Wischen: Umsehen';
  else if(!player.car&&nearestRailStop()>=0)text='🎫 E / AKTION: Fahrkartenautomat und Zug';
  else if(nearPump())text=player.car?'⛽ ANHALTEN · E / AKTION: Tanken':'⛽ Tanken nur mit einem Fahrzeug';
  else if(state.job&&near(player,targets[state.jobTarget],13))text='📦 Ziel erreicht – Paket wird zugestellt';
  else if(player.car){
    if(rail.gateClosed&&Math.abs(player.x-rail.x)<48&&Math.abs(player.z)<25)text='🚧 Schranken geschlossen – Zug hat Vorrang!';
    else if(near(player,start,22))text='🏁 E / Aktion: Rennen starten';
    else text='🚗 F / AUTO: Aussteigen · Lenken + Gas + Bremse';
  }else{
    const s=shops.find(s=>Math.abs(player.x-s.x)<s.w/2+6&&player.z>s.front-8&&player.z<s.z+s.d/2+7);
    const c=nearestCar();
    if(s)text='🚪 Durch die offene Tür gehen · E / Aktion: '+s.name;
    else if(near(player,prison,54))text='🚔 Stadtgefängnis: Hier werden festgenommene Räuber untergebracht';
    else if(collectibles.some(c=>!c.taken&&near(player,c,5.5)))text='🪙 E / AKTION: Gegenstand einsammeln';
    else if(near(player,{x:-20,z:126},14))text='📦 E / Aktion: Lieferjob annehmen';
    else if(c&&near(player,c,7))text=(c.bike?'🏍️ F / MOTORRAD: ':'🚗 F / AUTO: ')+(c.loaner?(c.bike?'Motorrad fahren':'Leihwagen fahren'):'Einsteigen');
    else if(near(player,{x:-157,z:-157},25)&&!state.built)text='🏠 E / Aktion: Haus bauen';
  }
  $('prompt').textContent=text;$('prompt').classList.toggle('show',!!text);
}
function updateDay(dt){
  day=(day+dt*.00055)%1;
  const daylight=.65+.35*Math.max(0,Math.sin(day*Math.PI*2));
  ambient.intensity=1.25+daylight*.85;
  sun.intensity=1.3+daylight*.85;
  const french=player.x>=2200||(flight.onboard&&flight.stop===0&&flight.progress>.68);
  const oceanNear=!swWorld&&(atlantic.onboard||player.z>420&&player.x<2200);
  const sky=new THREE.Color(oceanNear?'#9ed0e6':french?'#b4cad4':'#8aafc8').lerp(new THREE.Color(oceanNear?'#ebd3b9':french?'#e0d4ca':'#cbd5d7'),Math.max(0,1-daylight)*.55);
  scene.fog.near=oceanNear?380:(french?245:200);
  scene.fog.far=oceanNear?1120:(french?800:570);
  scene.background.copy(sky);scene.fog.color.copy(sky);
}
function tick(t){
  requestAnimationFrame(tick);
  const rawDt=Math.max(0,(t-lastFrame)/1000);
  const dt=Math.min(.05,rawDt);lastFrame=t;
  if(playing&&!showModal){
    elapsed+=dt;collisionCooldown=Math.max(0,collisionCooldown-dt);updateDay(dt);
    input.forward=Number(!!keys.KeyW||!!keys.ArrowUp)-Number(!!keys.KeyS||!!keys.ArrowDown)+stickValue.y;
    input.side=Number(!!keys.KeyD||!!keys.ArrowRight)-Number(!!keys.KeyA||!!keys.ArrowLeft)+stickValue.x;
    input.forward=THREE.MathUtils.clamp(input.forward,-1,1);input.side=THREE.MathUtils.clamp(input.side,-1,1);
    input.sprint=!!keys.ShiftLeft||!!keys.ShiftRight||touchSprint;
    if(crimeState.arrestTime>0||busRide.bus||rail.onboard||flight.onboard||phoneIsOpen()){}
    else if(atlantic.onboard)updateSurf(dt);
    else if(player.car)updateCar(dt);else updateFoot(dt);
    updateTrainWalk(dt);
    updateEdekaCart();
    updateHikingFires();
    updateAtlanticWaves();
    updateRail(dt);
    updateCityBuses(dt);
    updateFlight(dt);
    updateAIFlights();
    updateLevelCrossing(dt);
    updateNPCs(dt);updateWanted(dt);updatePhoneResponders(dt);updateTrafficLights(dt);updateTraffic(dt);updateBicycles(dt);updatePoliceAndHeli(dt);updateCrime(dt);updateMission(dt);updateShopsRoof();
  }
  updateCamera(dt);
  if(playing){
    drawMap();hint();
    if(Math.floor(t/190)!==Math.floor((t-dt*1000)/190))renderHUD();
  }
  if(t>toastUntil)$('toast').classList.remove('show');
  renderer.render(scene,camera);
  if(playing && !qualityReduced && rawDt>0 && rawDt<.3){
    qualityTime+=rawDt;qualitySamples++;
    if(qualityTime>12){
      const fps=qualitySamples/qualityTime;
      if(fps<29 && renderer.getPixelRatio()>1.01){
        renderer.setPixelRatio(1);renderer.setSize(innerWidth,innerHeight);
        qualityReduced=true;toast('⚙️ Grafik automatisch optimiert für flüssigeres Spielen.',3);
      }
      qualityTime=0;qualitySamples=0;
    }
  }
}
const stickValue={x:0,y:0};let touchSprint=false;
function setupControls(){
  window.addEventListener('keydown',e=>{
    if(phoneIsOpen()){
      if(e.code==='Escape'||e.code==='KeyI'){e.preventDefault();closePhone();}
      return;
    }
    if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code))e.preventDefault();
    keys[e.code]=true;
    if(e.repeat)return;
    if(e.code==='KeyE')interact();
    if(e.code==='KeyF')tryVehicle();
    if(e.code==='KeyV')changeCamera();
    if(e.code==='KeyI')showInventory();
    if(e.code==='KeyG')punchAction();
    if(e.code==='KeyH')robAction();
    if(e.code==='Space')jump();
    if(e.code==='KeyR'&&player.car&&near(player,start,35))startRace();
    if(e.code==='Escape')closeModal();
  });
  window.addEventListener('keyup',e=>{keys[e.code]=false;});
  window.addEventListener('blur',()=>{for(const k in keys)keys[k]=false;input.gas=false;input.brake=false;touchSprint=false;stickValue.x=0;stickValue.y=0;centerStick();save();});
  $('camera').addEventListener('click',changeCamera);
  $('inventory').addEventListener('click',showInventory);
  $('btnCar').addEventListener('click',tryVehicle);
  $('btnUse').addEventListener('click',interact);
  $('btnJump').addEventListener('click',jump);
  $('btnHit').addEventListener('click',punchAction);
  $('btnRob').addEventListener('click',robAction);
  $('btnSprint').addEventListener('pointerdown',e=>{e.preventDefault();touchSprint=true;});
  for(const event of ['pointerup','pointercancel','pointerleave'])$('btnSprint').addEventListener(event,()=>{touchSprint=false;});
  for(const [id,key] of [['btnGas','gas'],['btnBrake','brake']]){
    const el=$(id);el.addEventListener('pointerdown',e=>{e.preventDefault();el.setPointerCapture(e.pointerId);input[key]=true;});
    for(const evt of ['pointerup','pointercancel','lostpointercapture'])el.addEventListener(evt,()=>{input[key]=false;});
  }
  $('closeModal').addEventListener('click',closeModal);
  $('modal').addEventListener('click',e=>{if(e.target===$('modal'))closeModal();});
  $('help').addEventListener('click',()=>openModal('🎮 Schutterwald GP 3D – Bedienung',
    'NEU VERSION 2.0: In Deutschland spielst du jetzt in Schutterwald – mit den Original-Straßenachsen, vereinfachten Gebäudegrundrissen, Baggersee und Geländehöhen aus Schutterwald GP 0.2.67. Rathaus, St. Jakobus, EDEKA Oberle, Autohaus Stahl, die Ortsteile Langhurst und Höfen stehen an den Schutterwald-GP-Koordinaten. Hausfassaden und Dächer sind vereinfacht, keine exakte Vermessung. Die alte Fantasie-CITY mit Atlantik, Bergen, Parkhäusern und fiktiver Bahnlinie wurde in diesem Kartenmodus nicht aufgebaut. Frankreich bleibt eine eigene Fantasiewelt, erreichbar über das ausdrücklich als Spiel-Reiseportal markierte Terminal am Ostrand. iPad: Joystick bewegen/lenken, AKTION am Laden, Bus oder Reiseportal, AUTO zum Fahren; Kamera zum Umsehen. Computer: WASD, E Aktion, F Fahrzeug, V Kamera, I Inventar. Beide Schutterwald-Buslinien fahren auf den originalen Straßen; Ein- und Aussteigen mit E/AKTION am Halt. Im EDEKA kannst du Waren aus Regalen in den Einkaufswagen legen und an der Kasse zahlen; Gekauftes liegt später im Inventar. Autohaus Stahl hat die breite Ausfahrt. Alle Käufe sind Spielgeld. Smartphone im Spiel ist privat und wählt niemals echte Notrufe. Die vorherige Fantasie-Karte bleibt als älterer Spielstand im GitHub-Verlauf erhalten.',
    [{label:'Alles klar!',primary:true,run:()=>{}}]));
  $('fullscreen').addEventListener('click',()=>{const e=document.documentElement;if(document.fullscreenElement)document.exitFullscreen();else if(e.requestFullscreen)e.requestFullscreen().catch(()=>toast('Vollbild nicht verfügbar'));});
  $('start').addEventListener('click',()=>{$('veil').style.display='none';playing=true;lastFrame=performance.now();toast('Willkommen in Schutterwald 3D! Die Straßen stammen aus Schutterwald GP.',4);});
  const area=$('stick');let pointer=null;
  area.addEventListener('pointerdown',e=>{e.preventDefault();pointer=e.pointerId;area.setPointerCapture(pointer);moveStick(e);});
  area.addEventListener('pointermove',e=>{if(e.pointerId===pointer)moveStick(e);});
  const release=e=>{if(pointer!==null&&(e.pointerId===pointer||e.type==='lostpointercapture')){pointer=null;stickValue.x=0;stickValue.y=0;centerStick();}};
  area.addEventListener('pointerup',release);area.addEventListener('pointercancel',release);area.addEventListener('lostpointercapture',release);
  let dragId=null,lastX=0,lastY=0;
  renderer.domElement.addEventListener('pointerdown',e=>{dragId=e.pointerId;lastX=e.clientX;lastY=e.clientY;renderer.domElement.setPointerCapture(dragId);});
  renderer.domElement.addEventListener('pointermove',e=>{if(dragId!==e.pointerId||!playing||showModal)return;
    const dx=e.clientX-lastX,dy=e.clientY-lastY;lastX=e.clientX;lastY=e.clientY;
    player.cameraYaw-=dx*.005;
    player.camPitch=THREE.MathUtils.clamp(player.camPitch+dy*.002,-.45,.7);
  });
  for(const ev of ['pointerup','pointercancel','lostpointercapture'])renderer.domElement.addEventListener(ev,()=>{dragId=null;});
  window.addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);});
  window.addEventListener('pagehide',save);
  setInterval(()=>{if(playing)save();},14000);
}
function centerStick(){$('stickknob').style.left='50%';$('stickknob').style.top='50%';}
function moveStick(e){
  const r=$('stick').getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;
  let dx=(e.clientX-cx)/(r.width*.34),dy=(e.clientY-cy)/(r.height*.34);
  const n=Math.max(1,Math.hypot(dx,dy));dx/=n;dy/=n;
  stickValue.x=dx;stickValue.y=-dy;
  $('stickknob').style.left=(50+dx*34)+'%';$('stickknob').style.top=(50+dy*34)+'%';
}
function changeCamera(){
  firstPerson=!firstPerson;
  document.body.classList.toggle('first',firstPerson);
  $('camera').textContent=firstPerson?'👁 Ich':'👁 Außen';
  toast(firstPerson?'Ich-Perspektive':'Außenkamera',1.2);
}
initialise();setupControls();initPhone();
loadMessage.textContent='✅ Schutterwald-GP-Ortsmodell in 3D geladen. Viel Spaß!';
$('start').disabled=false;
requestAnimationFrame(tick);
