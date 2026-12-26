/* CITY RACER · SCHUTTERWALD-GP MAP ADAPTER v2.0
  Real project-coordinate street graph, simplified building rooftop footprints,
  GP DGM terrain and Baggersee shoreline from Schutterwald GP 0.2.67.
  All positions are in the GP project's existing metre coordinate system.
  E = 417500 + x, N = 5367500 - z (ETRS89 / UTM 32N).
  Rooftops are deliberately simplified into oriented 3D footprints.
*/
export function buildSchutterwaldWorld(THREE,scene,map){
  if(!map||map.points?.length<2000||map.buildings?.length<1000)
    throw new Error('Schutterwald-Kartendaten nicht vollständig');
  const group=new THREE.Group();
  group.name='Schutterwald GP 3D · georeferenziert';
  scene.add(group);
  const corners=map.bounds;
  const {origin,step,width,height,heightCmBase64}=map.terrain;
  const raw=atob(heightCmBase64);
  const dgm=new Int16Array(width*height);
  for(let i=0;i<dgm.length;i++){
    const u=raw.charCodeAt(2*i),v=raw.charCodeAt(2*i+1);
    dgm[i]=(u+(v<<8))<<16>>16;
  }
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const elevation=(x,z)=>{
    const gx=clamp((x-origin[0])/step,0,width-1.00001);
    const gz=clamp((z-origin[1])/step,0,height-1.00001);
    const i=Math.floor(gx),j=Math.floor(gz),tx=gx-i,tz=gz-j;
    const a=dgm[j*width+i]*.01,b=dgm[j*width+i+1]*.01;
    const c=dgm[(j+1)*width+i]*.01,d=dgm[(j+1)*width+i+1]*.01;
    return a*(1-tx)*(1-tz)+b*tx*(1-tz)+c*(1-tx)*tz+d*tx*tz;
  };
  const vert=[],col=[],indices=[];
  const lowColor=new THREE.Color('#799667'),highColor=new THREE.Color('#adab82');
  const color=new THREE.Color();
  for(let j=0;j<height;j++)for(let i=0;i<width;i++){
    const x=origin[0]+i*step,z=origin[1]+j*step;
    const y=dgm[j*width+i]*.01;
    vert.push(x,y-.07,z);
    color.copy(lowColor).lerp(highColor,clamp((y+1.5)/9,0,1)*.62);
    col.push(color.r,color.g,color.b);
    if(i<width-1&&j<height-1){
      const k=j*width+i;
      indices.push(k,k+width,k+1,k+1,k+width,k+width+1);
    }
  }
  const terrain=new THREE.BufferGeometry();
  terrain.setAttribute('position',new THREE.Float32BufferAttribute(vert,3));
  terrain.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
  terrain.setIndex(indices);terrain.computeVertexNormals();
  const floor=new THREE.Mesh(terrain,new THREE.MeshStandardMaterial({
    vertexColors:true,roughness:.99,side:THREE.DoubleSide
  }));
  floor.name='GP DGM1 · Geländehöhen';
  group.add(floor);
  const tmp=new THREE.Object3D();
  const roads=[];
  const asphaltGeo=new THREE.BoxGeometry(1,.12,1);
  const roadMaterials=[
    new THREE.MeshStandardMaterial({color:'#4c595c',roughness:.95}),
    new THREE.MeshStandardMaterial({color:'#8e8974',roughness:1}),
    new THREE.MeshStandardMaterial({color:'#ab9672',roughness:1})
  ];
  for(const kind of [0,1,2]){
    const edges=map.edges.filter(e=>e[3]===kind);
    const inst=new THREE.InstancedMesh(asphaltGeo,roadMaterials[kind],edges.length);
    inst.name='GP Straßen und Wege · '+kind;
    inst.frustumCulled=false;
    for(const [index,e] of edges.entries()){
      const a=map.points[e[0]],b=map.points[e[1]];
      const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
      if(!len)continue;
      const x=(a[0]+b[0])/2,z=(a[1]+b[1])/2;
      tmp.position.set(x,elevation(x,z)+.08,z);
      tmp.rotation.set(0,-Math.atan2(dx,dz),0);
      tmp.scale.set(Math.max(.8,e[2]/10),1,len+.45);
      tmp.updateMatrix();inst.setMatrixAt(index,tmp.matrix);
      roads.push({a,b,width:e[2]/10,kind,street:map.streetNames[e[4]]});
    }
    inst.instanceMatrix.needsUpdate=true;
    group.add(inst);
  }
  // Existing game properties remain accessible and are deliberately not
  // replaced by invented neighbouring-city blocks.
  const exclusions=[
    {x:799,z:30,r:48},       // EDEKA Oberle interactive market
    {x:900,z:128,r:47},      // Autohaus Stahl interactive dealer
    {x:-329,z:8,r:36},       // player residence · Schweizergasse
    {x:225,z:251,r:46},      // general market / inventory
    {x:-20,z:145,r:45},      // fictional jobs in the real town area
    {x:334,z:140,r:44},      // Gasthaus Pflug
    {x:390,z:-70,r:53}      // game service and fuel
  ];
  const byStyle=[[],[]];
  const buildings=[];
  const spatial=new Map();
  const key=(x,z)=>Math.floor(x/50)+':'+Math.floor(z/50);
  for(const b of map.buildings){
    const [x,z,w,d,top,yaw,family]=b;
    if(w<2||d<2||w>230||d>230)continue;
    if(exclusions.some(p=>Math.hypot(x-p.x,z-p.z)<p.r))continue;
    const ground=elevation(x,z),h=Math.max(2.45,Math.min(40,top-ground));
    const obj={x,z,w,d,h,ground,yaw,family};
    byStyle[family===1?1:0].push(obj);buildings.push(obj);
    const cellX=Math.floor(x/50),cellZ=Math.floor(z/50);
    const r=Math.ceil(Math.max(w,d)/100)+1;
    for(let i=-r;i<=r;i++)for(let j=-r;j<=r;j++){
      const index=(cellX+i)+':'+(cellZ+j);
      if(!spatial.has(index))spatial.set(index,[]);
      spatial.get(index).push(obj);
    }
  }
  const wallGeo=new THREE.BoxGeometry(1,1,1);
  const roofGeo=new THREE.BoxGeometry(1,1,1);
  const wallMats=['#d9cdb6','#e4d7c5'].map(c=>new THREE.MeshStandardMaterial({color:c,roughness:.92}));
  const roofMats=['#af705d','#6d7277'].map(c=>new THREE.MeshStandardMaterial({color:c,roughness:.84}));
  byStyle.forEach((items,style)=>{
    const walls=new THREE.InstancedMesh(wallGeo,wallMats[style],items.length);
    const roofs=new THREE.InstancedMesh(roofGeo,roofMats[style],items.length);
    walls.frustumCulled=false;roofs.frustumCulled=false;
    walls.name='GP Gebäude · Fassade '+style;
    roofs.name='GP Gebäude · Dach '+style;
    items.forEach((b,i)=>{
      tmp.rotation.set(0,b.yaw,0);
      tmp.position.set(b.x,b.ground+b.h*.5,b.z);
      tmp.scale.set(b.w,b.h,b.d);
      tmp.updateMatrix();walls.setMatrixAt(i,tmp.matrix);
      tmp.position.y=b.ground+b.h+.26;
      tmp.scale.set(b.w*1.05,.44,b.d*1.05);
      tmp.updateMatrix();roofs.setMatrixAt(i,tmp.matrix);
    });
    walls.instanceMatrix.needsUpdate=true;roofs.instanceMatrix.needsUpdate=true;
    group.add(walls,roofs);
  });
  const pointInPoly=(x,z,pts)=>{
    let inside=false;
    for(let i=0,j=pts.length-1;i<pts.length;j=i++){
      const a=pts[i],b=pts[j];
      if((a[1]>z)!==(b[1]>z) &&
         x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])
        inside=!inside;
    }
    return inside;
  };
  if(map.lake?.length>2){
    const shape=new THREE.Shape();
    map.lake.forEach(([x,z],i)=>{
      if(!i)shape.moveTo(x,-z);
      else shape.lineTo(x,-z);
    });
    shape.closePath();
    const water=new THREE.Mesh(new THREE.ShapeGeometry(shape),
      new THREE.MeshStandardMaterial({color:'#2d899c',roughness:.29,metalness:.1,
        transparent:true,opacity:.91,side:THREE.DoubleSide}));
    water.rotation.x=-Math.PI/2;
    const cx=map.lake.reduce((a,p)=>a+p[0],0)/map.lake.length;
    const cz=map.lake.reduce((a,p)=>a+p[1],0)/map.lake.length;
    water.position.y=elevation(cx,cz)+.30;
    water.name='Schutterwald GP · Baggersee Ufer';
    group.add(water);
  }
  function collides(x,z,radius=0.6){
    if(map.lake?.length&&pointInPoly(x,z,map.lake))return true;
    const found=spatial.get(key(x,z))||[];
    for(const b of found){
      const dx=x-b.x,dz=z-b.z,c=Math.cos(b.yaw),s=Math.sin(b.yaw);
      const localX=dx*c-dz*s,localZ=dx*s+dz*c;
      // Keep doors and street-margin narrow enough to allow walking.
      if(Math.abs(localX)<b.w/2+radius*.55&&Math.abs(localZ)<b.d/2+radius*.55)
        return true;
    }
    return false;
  }
  // Road network routing for buses and NPC traffic. All paths originate
  // from the original Schutterwald GP graph, not the fantasy CITY grid.
  const adjacency=Array.from({length:map.points.length},()=>[]);
  for(let i=0;i<map.edges.length;i++){
    const [a,b,w,kind]=map.edges[i];
    if(kind===2||w<30)continue;
    const dx=map.points[a][0]-map.points[b][0];
    const dz=map.points[a][1]-map.points[b][1];
    const dist=Math.hypot(dx,dz);
    adjacency[a].push({other:b,edge:i,dist});
    adjacency[b].push({other:a,edge:i,dist});
  }
  // Keep buses on the connected main village road network. A small,
  // isolated maintenance access at the lake does not connect to other roads.
  let startNode=0,minCenter=Infinity;
  for(let i=0;i<map.points.length;i++)if(adjacency[i].length){
    const p=map.points[i],d=(p[0]-50.6)**2+(p[1]-181.7)**2;
    if(d<minCenter){minCenter=d;startNode=i;}
  }
  const mainRoadNodes=new Uint8Array(map.points.length);
  const stack=[startNode];mainRoadNodes[startNode]=1;
  for(let q=0;q<stack.length;q++)
    for(const n of adjacency[stack[q]])if(!mainRoadNodes[n.other]){
      mainRoadNodes[n.other]=1;stack.push(n.other);
    }
  function nearestRoadNode(x,z){
    let idx=startNode,best=Infinity;
    for(let i=0;i<map.points.length;i++){
      if(!mainRoadNodes[i]||!adjacency[i].length)continue;
      const p=map.points[i],d=(p[0]-x)**2+(p[1]-z)**2;
      if(d<best){best=d;idx=i;}
    }
    return idx;
  }
  function shortestRoadPath(a,b){
    const from=nearestRoadNode(a.x,a.z),to=nearestRoadNode(b.x,b.z);
    const n=map.points.length,dist=new Float64Array(n),parent=new Int32Array(n);
    const seen=new Uint8Array(n);
    dist.fill(Infinity);parent.fill(-1);dist[from]=0;
    // The map graph has ~2600 vertices; a min heap avoids O(n^2) search.
    const heap=[[0,from]];
    const push=(d,node)=>{
      heap.push([d,node]);let k=heap.length-1;
      while(k>0){
        const p=(k-1)>>1;if(heap[p][0]<=d)break;
        heap[k]=heap[p];k=p;
      }
      heap[k]=[d,node];
    };
    const pop=()=>{
      const top=heap[0],last=heap.pop();
      if(heap.length){
        let k=0;
        while(true){
          let l=k*2+1;if(l>=heap.length)break;
          if(l+1<heap.length&&heap[l+1][0]<heap[l][0])l++;
          if(heap[l][0]>=last[0])break;
          heap[k]=heap[l];k=l;
        }
        heap[k]=last;
      }
      return top;
    };
    while(heap.length){
      const [d,node]=pop();
      if(seen[node])continue;seen[node]=1;
      if(node===to)break;
      for(const e of adjacency[node]){
        const v=e.other,nd=d+e.dist;
        if(nd<dist[v]){dist[v]=nd;parent[v]=node;push(nd,v);}
      }
    }
    if(!Number.isFinite(dist[to]))return [[a.x,a.z],[b.x,b.z]];
    const path=[];
    let node=to,guard=0;
    while(node>=0&&guard++<n){path.push(map.points[node]);node=parent[node];}
    path.reverse();
    return [[a.x,a.z],...path,[b.x,b.z]];
  }
  const routeCache=new Map();
  function route(a,b){
    const key=a.x+':'+a.z+'>'+b.x+':'+b.z;
    if(!routeCache.has(key))routeCache.set(key,shortestRoadPath(a,b));
    return routeCache.get(key);
  }
  function nextTrafficRoad(current,at,prior){
    const candidates=adjacency[at]||[];
    if(!candidates.length)return null;
    const from=map.points[prior],origin=map.points[at];
    const fx=origin[0]-from[0],fz=origin[1]-from[1];
    let best=null,score=-Infinity;
    for(const c of candidates){
      if(c.other===prior&&candidates.length>1)continue;
      const dest=map.points[c.other],dx=dest[0]-origin[0],dz=dest[1]-origin[1];
      const dot=(fx*dx+fz*dz)/(Math.max(.01,Math.hypot(fx,fz))*Math.max(.01,Math.hypot(dx,dz)));
      const s=dot+(.1*(1-2*(c.edge%3===0)));
      if(s>score){score=s;best={next:c.other,edge:c.edge};}
    }
    return best||{next:prior,edge:candidates[0].edge};
  }

  const nearbyRoads=(x,z,range=300)=>
    roads.filter(r=>Math.abs((r.a[0]+r.b[0])/2-x)<range&&
                     Math.abs((r.a[1]+r.b[1])/2-z)<range);
  return {elevation,collides,nearbyRoads,roads,buildings,group,route,adjacency,nearestRoadNode,nextTrafficRoad,
    map,source:map.source,landmarks:map.landmarks};
}
