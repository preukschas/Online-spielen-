/* CITY PHONE 1.5 — simulated in-game phone. No real telephone or emergency API. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const W=8, H=8, BLOCK_KEY='dmp_city_racer_phone_blocks_v1', SNAKE_BEST_KEY='dmp_city_racer_phone_snake_best';
  const kinds={
    grass:{name:'Gras',top:'#79b96a',left:'#638e50',right:'#477d46'},
    wood:{name:'Holz',top:'#d8a56c',left:'#a77c51',right:'#8e6748'},
    stone:{name:'Stein',top:'#c6cbd0',left:'#8a949e',right:'#73808b'},
    sand:{name:'Sand',top:'#f2d89a',left:'#d2b778',right:'#b9a36e'},
    water:{name:'Wasser',top:'#7accf7',left:'#4686b4',right:'#3270a5'},
    lava:{name:'Lava',top:'#f89b55',left:'#d95c33',right:'#ac392b'}
  };
  let root,screen,options={},active=false,app='home',lastApp='home',snakeTimer=null;
  let blocks=[],mode='build',kind='grass',snake=null,best=0,phoneNumber='',calls=0;
  let blockHit=[];
  function stored(key,fallback){
    try{const s=localStorage.getItem(key);return s===null?fallback:JSON.parse(s);}catch(_){return fallback;}
  }
  function persist(key,value){try{localStorage.setItem(key,JSON.stringify(value));}catch(_){}}
  function resetBlocks(){
    blocks=Array.from({length:W*H},(_,i)=>({h:1+((i*3+Math.floor(i/W)*7)%3===0?1:0),type:i%12===0?'stone':'grass'}));
    persist(BLOCK_KEY,blocks);
  }
  function loadBlocks(){
    const old=stored(BLOCK_KEY,null);
    if(!Array.isArray(old)||old.length!==W*H){resetBlocks();return;}
    blocks=old.map(c=>({h:Math.max(0,Math.min(5,Math.round(Number(c?.h)||0))),type:kinds[c?.type]?c.type:'grass'}));
  }
  function node(tag,className,text){
    const e=document.createElement(tag);if(className)e.className=className;
    if(text!==undefined)e.textContent=text;return e;
  }
  function safeMessage(text){const e=$('phoneMessage');if(e)e.textContent=text;}
  function stopSnake(){if(snakeTimer!==null){clearInterval(snakeTimer);snakeTimer=null;}}
  function open(){
    if(!root)return false;
    active=true;app='home';root.classList.remove('hidden');
    root.setAttribute('aria-hidden','false');
    document.body.classList.add('phone-open');
    renderHome();options.onOpen?.();
    $('phoneClose')?.focus();return true;
  }
  function close(){
    if(!active)return;
    stopSnake();active=false;root.classList.add('hidden');
    root.setAttribute('aria-hidden','true');
    document.body.classList.remove('phone-open');
    options.onClose?.();
    $('inventory')?.focus();
  }
  function home(){stopSnake();app='home';renderHome();}
  function back(){
    if(app==='home'){close();return;}
    if(app==='dial'){phoneNumber='';}
    home();
  }
  function show(name){
    stopSnake();lastApp=app;app=name;
    const methods={blocks:renderBlocks,snake:renderSnake,dial:renderDial,map:renderMap,info:renderInfo};
    (methods[name]||renderHome)();
    $('phoneContent')?.scrollTo?.(0,0);
  }
  function header(title,desc=''){
    screen.replaceChildren(node('h3','phone-app-title',title));
    if(desc)screen.appendChild(node('p','phone-description',desc));
  }
  function renderHome(){
    app='home';screen.innerHTML=
      '<div class="phone-greeting"><span>CITY OS</span><strong>Dein Smartphone</strong><small>Spielen, bauen, erkunden & anrufen</small></div>'+
      '<div class="phone-app-grid">'+
      '<button data-phone-app="blocks" class="phone-app-tile"><span>🧱</span><b>Blockwelt</b></button>'+
      '<button data-phone-app="snake" class="phone-app-tile"><span>🐍</span><b>Snake</b></button>'+
      '<button data-phone-app="map" class="phone-app-tile"><span>🗺️</span><b>Stadtplan</b></button>'+
      '<button data-phone-app="dial" class="phone-app-tile"><span>📞</span><b>Anrufen</b></button>'+
      '<button data-phone-app="info" class="phone-app-tile"><span>💬</span><b>Nachrichten</b></button>'+
      '</div>'+
      '<div class="phone-home-note">🎮 Alle Spiele funktionieren direkt auf dem iPad. Kein echtes Telefon.</div>';
    updateClock();
  }
  function updateClock(){
    const e=$('phoneClock');if(e)e.textContent=new Date().toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'});
  }
  function renderBlocks(){
    screen.innerHTML=
      '<h3 class="phone-app-title">🧱 Blockwelt</h3>'+
      '<p class="phone-description">Dein eigenes Block-Bauspiel, inspiriert von Klötzchenwelten (nicht das Original Minecraft). Tippe auf einen Block!</p>'+
      '<canvas id="phoneBlockCanvas" width="320" height="265" aria-label="Bauwelt mit 64 anklickbaren 3D-Blöcken"></canvas>'+
      '<div class="phone-tools" id="phoneBlockTools">'+
      '<button data-phone-mode="build" class="selected">➕ Bauen</button>'+
      '<button data-phone-mode="dig">⛏️ Abbauen</button></div>'+
      '<div class="phone-palette" id="phonePalette">'+
      Object.entries(kinds).map(([id,k])=>'<button data-phone-kind="'+id+'" class="'+(id===kind?'selected':'')+'" title="'+k.name+'"><span style="background:'+k.top+'"></span>'+k.name+'</button>').join('')+
      '</div><div id="phoneMessage" class="phone-game-msg" role="status">Baue bis zu fünf Blöcke hoch. Die Welt wird gespeichert.</div>'+
      '<button class="phone-secondary" data-phone-reset="blocks">🌱 Neue Blockwelt</button>';
    updateBlockMode();drawBlocks();
    const canvas=$('phoneBlockCanvas');
    canvas.addEventListener('pointerdown',blockTouch,{passive:false});
  }
  function updateBlockMode(){
    const tools=$('phoneBlockTools');
    if(tools)tools.querySelectorAll('button').forEach(b=>b.classList.toggle('selected',b.dataset.phoneMode===mode));
    const palette=$('phonePalette');
    if(palette)palette.querySelectorAll('button').forEach(b=>b.classList.toggle('selected',b.dataset.phoneKind===kind));
  }
  function drawBlocks(){
    const canvas=$('phoneBlockCanvas');if(!canvas)return;
    const ctx=canvas.getContext('2d');if(!ctx)return;
    const ww=canvas.width,hh=canvas.height,fw=18,fh=9,depth=12;
    ctx.clearRect(0,0,ww,hh);
    const sky=ctx.createLinearGradient(0,0,0,hh);
    sky.addColorStop(0,'#bfe5ee');sky.addColorStop(1,'#e1ead5');
    ctx.fillStyle=sky;ctx.fillRect(0,0,ww,hh);
    ctx.fillStyle='#779b7e';ctx.beginPath();ctx.ellipse(ww/2,172,156,62,0,0,Math.PI*2);ctx.fill();
    blockHit=[];
    const quad=(pts,color)=>{
      ctx.beginPath();ctx.moveTo(pts[0][0],pts[0][1]);
      for(let j=1;j<pts.length;j++)ctx.lineTo(pts[j][0],pts[j][1]);
      ctx.closePath();ctx.fillStyle=color;ctx.fill();
      ctx.strokeStyle='#233b4328';ctx.lineWidth=.8;ctx.stroke();
    };
    for(let d=0;d<2*W-1;d++)for(let row=0;row<W;row++){
      const col=d-row;if(col<0||col>=W)continue;
      const i=row*W+col,c=blocks[i],cy=82+(row+col)*fh-c.h*depth,cx=ww/2+(col-row)*fw;
      const top=kinds[c.type]||kinds.grass;
      quad([[cx,cy-fh],[cx+fw,cy],[cx,cy+fh],[cx-fw,cy]],c.h?top.top:'#9bc398');
      if(c.h){
        const low=cy+c.h*depth;
        quad([[cx-fw,cy],[cx,cy+fh],[cx,low+fh],[cx-fw,low]],top.left);
        quad([[cx,cy+fh],[cx+fw,cy],[cx+fw,low],[cx,low+fh]],top.right);
      }
      blockHit.push({i,cx,cy,fw,fh,bottom:cy+c.h*depth+fh});
    }
    ctx.font='bold 11px system-ui';ctx.textAlign='center';ctx.fillStyle='#28525c';
    ctx.fillText('Tippen = Block '+(mode==='build'?'bauen':'abbauen'),ww/2,251);
  }
  function blockTouch(e){
    if(app!=='blocks')return;
    e.preventDefault();e.stopPropagation();
    const rect=e.currentTarget.getBoundingClientRect();
    const px=(e.clientX-rect.left)*e.currentTarget.width/rect.width;
    const py=(e.clientY-rect.top)*e.currentTarget.height/rect.height;
    const hit=blockHit.slice().reverse().find(p=>
      Math.abs(px-p.cx)/p.fw+Math.abs(py-p.cy)/p.fh<=1.05 ||
      (Math.abs(px-p.cx)<p.fw*.78 && py>=p.cy && py<=p.bottom));
    if(!hit){safeMessage('Tippe auf die Oberseite eines Blocks.');return;}
    const block=blocks[hit.i];
    if(mode==='dig'){if(block.h>0)block.h--;else{safeMessage('Hier ist bereits alles abgebaut.');return;}}
    else{if(block.h>=5){safeMessage('Maximal fünf Blöcke hoch.');return;}block.h++;block.type=kind;}
    persist(BLOCK_KEY,blocks);drawBlocks();
    safeMessage(mode==='build'?'✅ '+kinds[kind].name+' gebaut!':'⛏️ Block abgebaut!');
  }
  function resetSnake(){
    stopSnake();snake={segments:[{x:6,y:6},{x:5,y:6},{x:4,y:6}],dir:{x:1,y:0},
      next:{x:1,y:0},food:{x:8,y:5},score:0,playing:false,over:false};
  }
  function renderSnake(){
    if(!snake||snake.over)resetSnake();
    screen.innerHTML=
      '<h3 class="phone-app-title">🐍 Snake</h3><p class="phone-description">Sammle die Äpfel. Tippe auf die Pfeile, damit die Schlange abbiegt.</p>'+
      '<div id="snakeScores" class="phone-game-msg">Punkte: 0 · Rekord: '+best+'</div>'+
      '<canvas id="phoneSnakeCanvas" width="288" height="288" aria-label="Snake-Spielfeld"></canvas>'+
      '<div class="phone-snake-controls"><button data-snake-dir="up" aria-label="Nach oben">▲</button>'+
      '<div><button data-snake-dir="left" aria-label="Nach links">◀</button>'+
      '<button data-snake-dir="down" aria-label="Nach unten">▼</button>'+
      '<button data-snake-dir="right" aria-label="Nach rechts">▶</button></div></div>'+
      '<div class="phone-tools"><button data-snake-start="1">▶ Start / Pause</button>'+
      '<button data-snake-reset="1">↺ Neu</button></div>'+
      '<div id="phoneMessage" class="phone-game-msg" role="status">Start drücken und mit den Pfeilen steuern.</div>';
    drawSnake();
  }
  function drawSnake(){
    if(!snake)return;
    const c=$('phoneSnakeCanvas'),ctx=c?.getContext('2d');if(!ctx)return;
    const cell=24;
    ctx.fillStyle='#0f2730';ctx.fillRect(0,0,288,288);
    for(let y=0;y<12;y++)for(let x=0;x<12;x++){
      ctx.fillStyle=(x+y)%2?'#1e4040':'#204c48';
      ctx.fillRect(x*cell,y*cell,cell-1,cell-1);
    }
    ctx.fillStyle='#ff7776';ctx.beginPath();
    ctx.arc(snake.food.x*cell+12,snake.food.y*cell+12,9,0,Math.PI*2);ctx.fill();
    snake.segments.forEach((s,i)=>{
      ctx.fillStyle=i===0?'#d8fb99':'#8fdc86';
      ctx.fillRect(s.x*cell+2,s.y*cell+2,20,20);
    });
    if(snake.over){ctx.fillStyle='#08202bc9';ctx.fillRect(0,100,288,79);
      ctx.fillStyle='white';ctx.font='bold 21px system-ui';ctx.textAlign='center';
      ctx.fillText('GAME OVER',144,130);ctx.font='14px system-ui';ctx.fillText('Tippe auf NEU',144,155);}
    const label=$('snakeScores');if(label)label.textContent='Punkte: '+snake.score+' · Rekord: '+best;
  }
  function snakeTurn(direction){
    if(!snake||snake.over)return;
    const dirs={up:{x:0,y:-1},down:{x:0,y:1},left:{x:-1,y:0},right:{x:1,y:0}};
    const next=dirs[direction];if(!next)return;
    if(next.x===-snake.dir.x&&next.y===-snake.dir.y)return;
    snake.next=next;
    if(!snake.playing)safeMessage('Richtung gewählt. Mit Start losspielen.');
  }
  function snakeStart(){
    if(!snake||snake.over)resetSnake();
    snake.playing=!snake.playing;
    if(snake.playing){
      snakeTimer=setInterval(snakeStep,195);
      safeMessage('🐍 Los geht’s!');drawSnake();
    }else{
      stopSnake();safeMessage('⏸️ Pausiert.');drawSnake();
    }
  }
  function snakeStep(){
    if(!active||app!=='snake'||!snake?.playing){stopSnake();return;}
    const next={x:snake.segments[0].x+snake.next.x,y:snake.segments[0].y+snake.next.y};
    snake.dir=snake.next;
    const eats=next.x===snake.food.x&&next.y===snake.food.y;
    const body=eats?snake.segments:snake.segments.slice(0,-1);
    const hit=next.x<0||next.y<0||next.x>=12||next.y>=12||body.some(t=>t.x===next.x&&t.y===next.y);
    if(hit){snake.over=true;snake.playing=false;stopSnake();safeMessage('Game over. Für einen neuen Versuch NEU tippen.');drawSnake();return;}
    snake.segments.unshift(next);
    if(!eats)snake.segments.pop();
    else{
      snake.score++;if(snake.score>best){best=snake.score;persist(SNAKE_BEST_KEY,best);}
      const occupied=new Set(snake.segments.map(p=>p.x+':'+p.y));
      const free=[];for(let y=0;y<12;y++)for(let x=0;x<12;x++)if(!occupied.has(x+':'+y))free.push({x,y});
      if(!free.length){snake.over=true;snake.playing=false;stopSnake();safeMessage('🏆 Gewonnen!');drawSnake();return;}
      snake.food=free[Math.floor(Math.random()*free.length)];
    }
    drawSnake();
  }
  function renderDial(){
    const full=''+phoneNumber;
    screen.innerHTML=
      '<h3 class="phone-app-title">📞 Telefon</h3>'+
      '<p class="phone-description"><b>Nur im Spiel!</b> Das ist keine echte Telefon-App. 110 und 112 lösen ausschließlich simulierte Spiel-Einsätze aus.</p>'+
      '<div id="phoneNumber" class="phone-dial-number">'+(full||'Nummer wählen')+'</div>'+
      '<div class="phone-dial-pad">'+Array.from({length:9},(_,i)=>'<button data-phone-digit="'+(i+1)+'">'+(i+1)+'</button>').join('')+
      '<button data-phone-clear="1" aria-label="Löschen">⌫</button><button data-phone-digit="0">0</button><button data-phone-dial="1" class="phone-call-btn">📞</button></div>'+
      '<div class="phone-tools"><button data-phone-number="110">🚓 Polizei 110</button><button data-phone-number="112">🚑 Notruf 112</button></div>'+
      '<div id="phoneMessage" class="phone-game-msg" role="status">⚠️ Ein echter Notruf wird NIEMALS ausgelöst.</div>';
  }
  function dial(number){
    phoneNumber=number;
    const label=$('phoneNumber');if(label)label.textContent=phoneNumber||'Nummer wählen';
  }
  function connect(){
    const number=phoneNumber;
    if(number!=='110'&&number!=='112'){
      safeMessage('📵 Diese Nummer ist im Spiel nicht erreichbar. Probiere 110 oder 112.');return;
    }
    calls++;
    const response=number==='110'?'🚓 CITY POLIZEI':'🚑 CITY RETTUNGSDIENST';
    safeMessage(response+': Spiel-Einsatz angenommen! Eine Spielfigur kommt zu deiner Position. Kein echter Anruf.');
    options.onCall?.(number);
  }
  function renderMap(){
    const location=options.getLocation?.()||{country:'Deutschland',x:0,z:0,airport:0};
    screen.innerHTML='<h3 class="phone-app-title">🗺️ CITY Maps</h3>'+
      '<p class="phone-description">Du schaust auf deinen Standort <b>im Spiel</b>, nicht auf deinen echten Standort.</p>'+
      '<div class="phone-map-scene"><span>🗺️</span><b id="phoneMapCountry"></b><small id="phoneMapPosition"></small></div>'+
      '<div class="phone-facts"><span>✈️ Nächster Flughafen</span><b id="phoneMapAirport"></b></div>'+
      '<button data-phone-map-refresh="1" class="phone-secondary">🔄 Standort im Spiel aktualisieren</button>';
    $('phoneMapCountry').textContent=location.country;
    $('phoneMapPosition').textContent='Koordinaten: '+Math.round(location.x)+' / '+Math.round(location.z);
    $('phoneMapAirport').textContent=Math.round(location.airport)+' Spieleinheiten entfernt';
  }
  function renderInfo(){
    const location=options.getLocation?.()||{country:'Deutschland'};
    screen.innerHTML='<h3 class="phone-app-title">💬 CITY Nachrichten</h3>'+
      '<div class="phone-chat"><b>🏙️ Stadtverwaltung</b><p>Willkommen in City Racer! Das Smartphone kannst du jederzeit über 🎒 INVENTAR öffnen.</p></div>'+
      '<div class="phone-chat"><b>🏁 DMP Games</b><p>Deine Blockwelt bleibt gespeichert. Snake hat einen eigenen Highscore.</p></div>'+
      '<div class="phone-chat"><b>✈️ Regional Air</b><p>Dein Flug nach Frankreich startet am CITY Airport. Tickets gibt es am Flughafen.</p></div>'+
      '<div class="phone-home-note">📍 Spielregion: <strong id="phoneNewsRegion"></strong></div>';
    $('phoneNewsRegion').textContent=location.country;
  }
  function handleClick(e){
    const button=e.target.closest('button');
    if(!button||!screen.contains(button))return;
    const d=button.dataset;
    if(d.phoneApp){show(d.phoneApp);return;}
    if(d.phoneKind){kind=d.phoneKind;updateBlockMode();return;}
    if(d.phoneMode){mode=d.phoneMode;updateBlockMode();return;}
    if(d.phoneReset){
      if(window.confirm('Neue Blockwelt starten? Deine gebauten Blöcke werden zurückgesetzt.')){resetBlocks();drawBlocks();safeMessage('🌱 Neue Blockwelt erstellt.');}
      return;
    }
    if(d.snakeDir){snakeTurn(d.snakeDir);return;}
    if(d.snakeStart){if(snake?.playing){snake.playing=false;stopSnake();safeMessage('⏸️ Pausiert.');}else snakeStart();return;}
    if(d.snakeReset){resetSnake();drawSnake();safeMessage('Neues Spiel bereit. ▶ Start drücken.');return;}
    if(d.phoneDigit){dial((phoneNumber+d.phoneDigit).slice(0,9));return;}
    if(d.phoneClear){dial(phoneNumber.slice(0,-1));return;}
    if(d.phoneNumber){dial(d.phoneNumber);return;}
    if(d.phoneDial){connect();return;}
    if(d.phoneMapRefresh){renderMap();return;}
  }
  function init(config={}){
    options=config;root=$('phoneOverlay');screen=$('phoneContent');
    if(!root||!screen)return false;
    best=Number(stored(SNAKE_BEST_KEY,0))||0;loadBlocks();
    root.addEventListener('pointerdown',e=>e.stopPropagation());
    screen.addEventListener('click',handleClick);
    $('phoneHome').addEventListener('click',home);
    $('phoneBack').addEventListener('click',back);
    $('phoneClose').addEventListener('click',close);
    $('phoneOverlay').addEventListener('keydown',e=>{
      if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();}
    });
    renderHome();return true;
  }
  window.DMPCityPhone={init,open,close,isOpen:()=>active,show};
})();
