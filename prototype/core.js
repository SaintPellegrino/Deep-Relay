/* Deterministic game simulation. Browser input, rendering and storage live in game.js. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.DeepRelayCore = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const W=384, H=216, FLOOR=184, VERSION=2, ROVER_W=36, ROVER_H=22, GROUND_Y=FLOOR-ROVER_H, ROVER_MUZZLE_X=26, ROVER_MUZZLE_HEIGHT=16;
  const SIDEARM={standard:{w:3,h:2,damage:1},charged:{w:5,h:4,damage:2},cycle:.23};
  const CANNON={standard:{w:4,h:4,damage:2},charged:{w:8,h:6,damage:3},cycle:.4,cooledCycle:.32};
  const NAMES=[
    'SERVICE DOCK','FLOODED APPROACH','DRAIN CHANNEL','MAGNETIC RISE','UPPER GANTRY','RELAY CROWN',
    'SERVICE ACCESS','PUMP CONTROL','CONVEYOR GALLERY','RUSTLUNG DEPOT','COIL CHAMBER',
    'MOSSWORKS BYPASS','CONDENSER BRIDGE','COOLANT HEART','CANOPY LANDING','LANTERN SHAFT',
    'BRAMBLE RISER','GLASSROOT SPAN','THORNWATCH GALLERY','SIGNAL ORCHARD',
    'SWITCHYARD THROAT','DISPATCH BOOTH','SHUNT VIADUCT','ARC KILN','COUNTERWEIGHT RUN','NIGHT EXCHANGE',
    'LISTENING CUT','BELL FOUNDRY','SOUNDING WELL','SLUICE MOUTH','BELLMOUTH ARCADE','FREIGHT LANDING'
  ];
  const ROOM_COUNT=NAMES.length;
  const ZONES={
    dock:{name:'Service Dock',color:'#e5bc89'}, crown:{name:'Upper Relay',color:'#bacbea'},
    pumps:{name:'Pumpworks',color:'#77ccda'}, depot:{name:'Rustlung Depot',color:'#ed9c73'},
    moss:{name:'Mossworks',color:'#acc780'}, canopy:{name:'High Canopy',color:'#82c8a5'},
    yard:{name:'Switchyard',color:'#c1a0d5'}, foundry:{name:'Sound Works',color:'#d4ad67'}
  };
  // IDs double as save keys. Cartography is independent of their original construction order.
  const station=(x,y,zone,label)=>({x,y,zone,label});
  const interior=(interiorOf,label)=>({interiorOf,label});
  const WORLD_ROOMS=[
    station(0,1,'dock','DOCK'), station(0,2,'pumps','APPROACH'), station(1,2,'pumps','DRAIN'),
    station(1,1,'crown','RISE'), station(2,1,'crown','GANTRY'), station(3,1,'crown','CROWN'),
    interior(1,'ACCESS'), interior(1,'PUMPS'),
    station(3,2,'depot','CONVEYOR'), station(4,2,'depot','DEPOT'), interior(9,'COILS'),
    station(6,2,'moss','BYPASS'), station(7,2,'moss','BRIDGE'), station(8,2,'moss','HEART'),
    station(2,0,'canopy','LANDING'), station(3,0,'canopy','LANTERN'), station(4,0,'canopy','BRAMBLE'),
    station(5,0,'canopy','GLASS'), station(6,0,'canopy','WATCH'), station(7,0,'canopy','ORCHARD'),
    station(1,3,'yard','THROAT'), interior(20,'DISPATCH'),
    station(2,3,'yard','VIADUCT'), station(3,3,'yard','KILN'), station(4,3,'yard','WEIGHTS'), station(5,3,'yard','EXCHANGE'),
    station(-2,1,'foundry','CUT'), station(-3,1,'foundry','FOUNDRY'), station(-4,1,'foundry','WELL'),
    station(2,2,'pumps','SLUICE'), station(-1,1,'foundry','ARCADE'), station(5,2,'depot','FREIGHT')
  ];
  for(const room of WORLD_ROOMS){
    if(room.interiorOf===undefined)continue;
    const {x,y,zone}=WORLD_ROOMS[room.interiorOf];
    Object.assign(room,{x,y,zone});
  }
  const ROUTE_STRIPS=[[28,27,26,30,0],[1,2,29,8,9,31,11],[12,13],[14,15,16],[17,18,19],[20,22,23,24,25]];
  const roadRules={
    1:['gate',s=>s.flags.drained],12:['jump'],15:['combat',s=>s.defeated.includes('lantern-turret')],
    17:['jump'],18:['combat',s=>CANOPY_RELAY_REQUIRED.slice(1).every(id=>s.defeated.includes(id))],
    23:['coupler',s=>s.flags.yardCoupler],24:['jump'],28:['bell-wall',s=>s.flags.bellWall]
  };
  const magnetReady=s=>s.flags.magnet&&s.flags.drained;
  function link(a,b,kind,style,dx,dy,open,oneWay=false){return {a,b,kind,style,dx,dy,open,oneWay};}
  const ROOM_LINKS=[
    link(0,1,'drop','lift',0,1,null,true), link(2,3,'return','lift',0,-1,magnetReady),
    link(0,3,'magnet','ledge',1,0,magnetReady), link(3,4,'magnet','ledge',1,0,magnetReady),
    link(4,5,'magnet','ledge',1,0,magnetReady), link(1,6,'hatch','hatch',0,1),
    link(6,7,'hatch','hatch',1,0,s=>s.flags.accessClear||s.flags.drained),
    link(9,10,'hatch','hatch',0,1,s=>s.flags.depotClear), link(11,12,'magnet','ledge',1,0,magnetReady),
    link(4,14,'gate','lift',0,-1,magnetReady), link(16,17,'magnet','ledge',1,0,magnetReady),
    link(19,12,'relay','lift',0,1,s=>s.flags.canopyRelay), link(2,20,'yard','lift',0,1,magnetReady),
    link(20,21,'hatch','hatch',0,1), link(25,31,'yard-power','lift',0,-1,s=>s.flags.yardPower),
    link(29,22,'spillway','gate',0,1,magnetReady)
  ];
  const westRoom=[],eastRoom=[],passages=new Map();
  for(const strip of ROUTE_STRIPS)for(let i=1;i<strip.length;i++){
    const a=strip[i-1],b=strip[i],[kind,open]=roadRules[a]||['road'];
    eastRoom[a]=b;westRoom[b]=a;
    ROOM_LINKS.push(link(a,b,kind,'scroll',1,0,open));
  }
  for(const edge of ROOM_LINKS){
    passages.set(edge.a*ROOM_COUNT+edge.b,{...edge,from:edge.a,to:edge.b});
    if(!edge.oneWay)passages.set(edge.b*ROOM_COUNT+edge.a,{
      ...edge,from:edge.b,to:edge.a,dx:-edge.dx||0,dy:-edge.dy||0
    });
  }
  function passage(from,to){return passages.get(from*ROOM_COUNT+to)||null;}
  function passageOpen(s,from,to){
    const route=passage(from,to);
    return !!route&&(!route.open||route.open(s));
  }
  const isInterior=room=>WORLD_ROOMS[room]?.interiorOf!==undefined;
  const HATCH={x:166,y:160,w:24,h:24};
  // Both mouths of the spillway sit on a landing. Between them the rover
  // crosses the bulkhead; below it the Viaduct's maintenance rail is playable.
  const SPILLWAY={
    29:{x:343,y:151,w:26,h:33},
    22:{x:313,y:-100,w:26,h:33}
  };
  const APPROACH_PUDDLE={left:226,right:318,warning:0.45,afterglow:0.25};
  const CONSOLE={x:318,y:58,w:20,h:24};
  const DOOR={x:24,y:156,w:24,h:28};
  const INNER_DOOR={x:336,y:44,w:28,h:28};
  const CHASSIS={x:300,y:48,w:12,h:12};
  const DRAIN_CACHE={x:100,y:68,w:12,h:12};
  const DEPOT_GATE={x:110,y:158,w:28,h:26};
  const DRAIN_LIFT={x:286,y:158,w:26,h:26};
  const RISE_LIFT={x:82,y:158,w:26,h:26};
  const DEPOT_HATCH={x:318,y:160,w:24,h:24};
  const FREIGHT_DOCK={x:286,y:96,w:92,h:9,structure:'deck'};
  const FREIGHT_SERVICE={x:333,y:FREIGHT_DOCK.y-21,w:14,h:21};
  // The sling lifts clear of the loading bay before the trolley rolls along its rail.
  function freightHoist(time){
    const dwell=1.6,lift=1.7,roll=2.6,halfCycle=dwell+lift+roll;
    const t=time%(2*halfCycle);
    const travel=t<halfCycle?Math.max(0,t-dwell):Math.min(lift+roll,2*halfCycle-t);
    function ease(value){const f=Math.max(0,Math.min(1,value));return f*f*(3-2*f);}
    const x=48+(FREIGHT_DOCK.x-76-48)*ease((travel-lift)/roll);
    const y=154+(FREIGHT_DOCK.y-154)*ease(travel/lift);
    return {x,y,w:76,h:6,stopped:travel===0||travel===lift+roll};
  }
  function onFreightDeck(body,deck){
    return body&&Math.abs(body.y+body.h-deck.y)<0.001&&body.x+body.w>deck.x&&body.x<deck.x+deck.w;
  }
  function carryFreight(s,previous,current){
    for(const body of [s.p,s.parked]){
      if(!onFreightDeck(body,previous)||onFreightDeck(body,FREIGHT_DOCK))continue;
      body.x+=current.x-previous.x;
      body.y+=current.y-previous.y;
    }
  }
  const COIL_NODES=[{id:'west',x:68,y:142,w:18,h:18},{id:'north',x:170,y:58,w:18,h:18},{id:'east',x:300,y:142,w:18,h:18}];
  const COIL_CONSOLE={x:184,y:104,w:24,h:24};
  // One cable lights at a time. The quiet gap separates the end from the next cycle.
  function coilPulse(s){
    if(s.room!==10||s.coilSequence===3)return null;
    const elapsed=(s.t-s.coilTraceStartedAt)%4.6;
    const node=Math.floor(elapsed/1.15);
    return node<3?{node,travel:Math.min(1,(elapsed-node*1.15)/.8)}:null;
  }
  const MOSS_GATE={x:86,y:158,w:26,h:26};
  const COOLING_CONSOLE={x:326,y:154,w:22,h:30};
  const CONDENSER_GAP={x:168,y:FLOOR,w:64,h:32};
  const CANOPY_GATE={x:250,y:70,w:26,h:26};
  const CANOPY_MOSS_GATE={x:84,y:158,w:24,h:26};
  const CANOPY_RELAY={x:278,y:152,w:24,h:32};
  const CANOPY_GAP={x:160,y:FLOOR,w:72,h:32};
  const SOUNDING={
    track:{x:104,y:122,w:166,h:9,metal:true},
    bell:{x:86,y:149,w:16,h:20},wall:{x:41,y:84,w:20,h:100},
    lens:{x:107,y:149,w:26,h:35},abutment:{x:0,y:72,w:20,h:FLOOR-72}
  };
  const YARD={
    entry:{x:78,y:158,w:24,h:26}, hatch:{x:180,y:160,w:24,h:24},
    rack:{x:299,y:58,w:22,h:24}, emitter:{x:104,y:76}, coupler:{x:244,y:143,w:16,h:24},
    exchange:{x:288,y:153,w:22,h:31}, returnGate:{x:172,y:158,w:24,h:26}, gap:{x:170,y:FLOOR,w:54,h:32},
    cabinets:[{x:100,y:64,w:74,h:22},{x:112,y:135,w:88,h:20},{x:233,y:112,w:74,h:20}]
  };
  const CANOPY_RELAY_REQUIRED=['lantern-turret','thornwatch-left-turret','thornwatch-right-turret','thornwatch-beetle'];
  const DOCK_RECEIVER={x:277,y:137,w:12,h:16};
  const DOCK_GRATE={x:316,y:162,w:8,h:22};
  const DOCK_RECORDER={x:356,y:157,w:16,h:27};
  const DEFAULT_SIGNAL_RHYTHM=Object.freeze([0,0.28,0.76]);
  const RECEIVER_QUIET=0.85;
  function newReceiver(){return {shots:[],lastShot:0,playAt:null,nextPulse:0,dockFlash:0,grateFlash:0,wakeIn:2.4};}
  function listenToShot(s){
    if(s.room!==0||!s.flags.drained||s.mode!=='rover'||s.receiver.playAt!==null)return;
    const rx=s.receiver;
    if(rx.shots.length<3)rx.shots.push(s.t);
    rx.lastShot=s.t;
  }
  function updateReceiver(s,dt){
    if(s.room!==0||!s.flags.drained)return;
    const rx=s.receiver;
    rx.dockFlash=Math.max(0,rx.dockFlash-dt);
    rx.grateFlash=Math.max(0,rx.grateFlash-dt);
    if(!s.flags.dockAnswered&&!rx.shots.length){
      rx.wakeIn-=dt;
      if(rx.wakeIn<=0){rx.dockFlash=0.22;rx.wakeIn=2.4;}
    }
    if(rx.playAt===null){
      if(!rx.shots.length||s.t-rx.lastShot+1e-8<RECEIVER_QUIET)return;
      rx.playAt=s.t;
    }
    const count=rx.shots.length;
    const index=rx.nextPulse%count;
    const atGrate=rx.nextPulse>=count;
    const duration=rx.shots[count-1]-rx.shots[0];
    const offset=rx.shots[index]-rx.shots[0]+(atGrate?duration+0.48:0);
    if(s.t-rx.playAt+1e-8<offset)return;
    const source=atGrate?'grate':'dock';
    const box=atGrate?DOCK_GRATE:DOCK_RECEIVER;
    rx[source+'Flash']=0.14;
    s.events.push({type:'receiver-pulse',source,index,x:box.x+box.w/2,y:box.y+box.h/2});
    rx.nextPulse++;
    if(rx.nextPulse===count*2){
      if(count>=2&&!s.flags.dockRecorder){
        const first=!s.flags.dockAnswered;
        const rhythm=rx.shots.map(t=>Math.round((t-rx.shots[0])*1000)/1000);
        if(first||rhythm.length!==s.signalRhythm.length||rhythm.some((v,i)=>v!==s.signalRhythm[i])){
          s.flags.dockAnswered=true;s.signalRhythm=rhythm;s.events.push({type:'receiver-recorded'});
        }
        if(first)say(s,'Your shots came back from behind the grate.',5);
      }else if(!s.flags.dockAnswered)say(s,'One flash for one shot. Try two or three.',4);
      rx.shots=[];rx.playAt=null;rx.nextPulse=0;
    }
  }
  const SIGNALS=[
    {id:'dock-signal',room:0,x:14,y:168,w:10,h:10,text:'The pumps are keeping something asleep.'},
    {id:'drain-signal',room:2,x:268,y:50,w:10,h:10,text:'We sealed the upper relay. It learned our signal.'},
    {id:'gantry-signal',room:4,x:48,y:154,w:10,h:10,text:'If you hear us, bring the beacon home.'}
  ];
  const VAULT_WALLS=[{x:144,y:68,w:16,h:68},{x:224,y:120,w:16,h:64}];
  const PUMP_HOUSINGS=[{x:86,y:83,w:68,h:48},{x:194,y:108,w:68,h:48}];
  const CHECKPOINTS={0:{x:48,y:GROUND_Y},1:{x:110,y:GROUND_Y},4:{x:266,y:96-ROVER_H},9:{x:100,y:GROUND_Y},11:{x:44,y:GROUND_Y},14:{x:44,y:GROUND_Y},17:{x:44,y:GROUND_Y}};
  const BEACONS={0:{x:33,y:144,w:12,h:40},1:{x:106,y:146,w:10,h:38},4:{x:318,y:60,w:6,h:36},9:{x:100,y:146,w:10,h:38},11:{x:44,y:146,w:10,h:38},14:{x:44,y:146,w:10,h:38},17:{x:44,y:146,w:10,h:38}};
  CHECKPOINTS[8]={x:34,y:GROUND_Y};
  BEACONS[8]={x:34,y:146,w:9,h:38};
  for(const room of [20,24,26]){
    const x=room===26?W-ROVER_W-42:42;
    CHECKPOINTS[room]={x,y:GROUND_Y};
    BEACONS[room]={x,y:146,w:10,h:38};
  }
  const overlap=(a,b)=>a.x<b.x+b.w && a.x+a.w>b.x && a.y<b.y+b.h && a.y+a.h>b.y;
  const near=(a,b,d=34)=>Math.hypot(a.x+a.w/2-b.x-b.w/2,a.y+a.h/2-b.y-b.h/2)<d;
  function actor(mode,x=48,y=GROUND_Y){return{x,y,w:mode==='rover'?ROVER_W:10,h:mode==='rover'?ROVER_H:16,vx:0,vy:0,face:1,aimX:1,aimY:0,grounded:false,coyote:0,jumpBuffer:0,climbing:false,wallSide:0,inv:0};}
  function maxHealth(s){return s.flags.chassis?8:6;}
  function chargeTime(s){return s.mode==='rover'&&s.flags.cooling?0.4:0.6;}
  const canopyReady=s=>CANOPY_RELAY_REQUIRED.every(id=>s.defeated.includes(id));
  function cancelCharge(s){
    // Input loss is cancellation, never the release gesture that fires a shot.
    s.charge=0;s.charging=false;
  }
  function say(s,message,time=5){s.message=message;s.messageTime=time;s.events.push({type:'message',message});}
  function roomEnemies(room,s){
    let list=[];
    if(room===0)list=[{id:'dock-beetle',kind:'beetle',x:151,y:142,w:16,h:18,hp:2,vx:-20,min:138,max:166,t:0}];
    if(room===1)list=[{id:'approach-beetle',kind:'beetle',x:268,y:166,w:16,h:18,hp:2,vx:26,min:220,max:302,t:0},{id:'approach-jelly',kind:'jelly',x:302,y:104,baseY:104,w:14,h:17,hp:2,vx:0,t:0}];
    if(room===4)list=[{id:'gantry-beetle',kind:'beetle',x:92,y:166,w:16,h:18,hp:2,vx:22,min:70,max:140,t:0},{id:'gantry-jelly',kind:'jelly',x:296,y:84,baseY:84,w:14,h:17,hp:2,vx:0,t:0}];
    // The base cannon should reach the alternating relay and return sweep before winning.
    if(room===5&&!s.flags.boss)list=[{id:'guardian',kind:'boss',x:278,y:144,w:48,h:40,hp:26,maxHp:26,t:0,cycle:0,phase:'idle',relay:{x:140,y:52,w:32,h:16},relayOpen:false,sweep:null,enraged:false}];
    if(room===6&&!s.flags.accessClear&&!s.flags.drained)list=[{id:'access-beetle',kind:'drone',x:186,y:158,w:14,h:14,hp:2,vx:0,t:0},{id:'access-turret',kind:'turret',x:288,y:72,w:18,h:18,hp:3,t:0,phase:'idle'}];
    if(room===8)list=[{id:'gallery-skimmer',kind:'skimmer',x:321,y:130,baseX:321,baseY:130,w:24,h:14,hp:4,t:0,phase:'float'}];
    if(room===9&&!s.flags.depotClear)list=[{id:'depot-crusher',kind:'crusher',x:250,y:140,w:52,h:44,hp:18,maxHp:18,t:0,face:-1,phase:'idle'}];
    if(room===11)list=[{id:'bypass-beetle',kind:'beetle',x:90,y:166,w:16,h:18,hp:2,vx:14,min:84,max:110,t:0},{id:'bypass-jelly',kind:'jelly',x:276,y:82,baseY:82,w:14,h:17,hp:2,t:0}];
    if(room===12)list=[{id:'bridge-skimmer',kind:'skimmer',x:278,y:100,baseX:278,baseY:100,w:24,h:14,hp:4,t:0,phase:'float'}];
    if(room===13&&!s.flags.wardenClear)list=[{id:'coolant-warden',kind:'warden',visualKind:'boss',x:278,y:144,w:48,h:40,hp:20,maxHp:20,t:0,phase:'idle',volley:'low'}];
    if(room===14)list=[{id:'canopy-beetle',kind:'beetle',x:316,y:166,w:16,h:18,hp:2,vx:18,min:300,max:334,t:0}];
    if(room===15)list=[{id:'lantern-turret',kind:'ceiling-turret',visualKind:'turret',mount:'ceiling',x:174,y:78,w:22,h:18,hp:3,t:0,phase:'idle',fireTell:false}];
    if(room===18)list=[{id:'thornwatch-left-turret',kind:'ceiling-turret',visualKind:'turret',mount:'ceiling',x:138,y:78,w:22,h:18,hp:3,t:0,phase:'idle',fireTell:false},{id:'thornwatch-right-turret',kind:'ceiling-turret',visualKind:'turret',mount:'ceiling',x:278,y:96,w:22,h:18,hp:3,t:0,phase:'idle',fireTell:false},{id:'thornwatch-beetle',kind:'beetle',x:86,y:166,w:16,h:18,hp:2,vx:16,min:76,max:106,t:0}];
    if(room===22)list=[{id:'viaduct-beetle',kind:'beetle',x:223,y:166,w:16,h:18,hp:3,vx:33,min:170,max:306,t:0}];
    if(room===29)list=[{id:'sluice-beetle',kind:'beetle',x:192,y:182,w:16,h:18,hp:2,vx:-29,min:141,max:237,t:0}];
    if(room===24)list=[{id:'counterweight-skimmer',kind:'skimmer',x:288,y:97,baseX:288,baseY:97,w:24,h:14,hp:4,t:0,phase:'float'}];
    if(room===26||room===27&&!s.flags.bellWall){
      const elevated=room===26,feet=elevated?SOUNDING.track.y:FLOOR;
      list=[{id:elevated?'cut-bellback':'foundry-bellback',kind:'bellback',x:elevated?168:185,y:feet-13,
        w:32,h:13,hp:1,feet,face:1,phase:'listen',phaseTime:0,targetX:null,alarm:false,t:0}];
    }
    return list.filter(e=>!s.defeated.includes(e.id));
  }
  function createGame(){
    const s={version:VERSION,mode:'rover',room:0,p:actor('rover'),parked:null,outside:null,flags:{magnet:false,drained:false,boss:false,chassis:false,accessClear:false,depotClear:false,pulseCoil:false,wardenClear:false,cooling:false,canopyRelay:false},coilSequence:0,hp:{rover:6,pilot:4},enemies:[],shots:[],pickups:[],signals:[],charge:0,charging:false,events:[],t:0,shootCooldown:0,paused:false,map:false,won:false,deaths:0,message:'The open shaft to the right drops to the pumps. The bell line runs west through the arcade.',messageTime:8,checkpoint:0,visited:[0],defeated:[]};
    s.flags.dockAnswered=false;s.flags.dockRecorder=false;s.flags.drainCache=false;
    s.flags.repeater=false;s.flags.yardCoupler=false;s.flags.yardPower=false;s.repeater=null;s.arc=null;
    s.flags.bellWall=false;s.flags.echoLens=false;s.bellFlash=0;
    s.flags.oreDispatched=false;s.oreElapsed=0;
    s.signalRhythm=DEFAULT_SIGNAL_RHYTHM.slice();s.receiver=newReceiver();s.puddle=null;
    s.enemies=roomEnemies(0,s);return s;
  }
  // The rover clears about 33 pixels vertically. The transfer line and dry
  // walkways climb in shorter rises, and leave space to jump onto either end.
  function structure(kind,x,y,w,h){
    return {structure:kind,x,y,w,h};
  }
  function roof(x,w,underside,kind='roof'){
    return {...structure(kind,x,-24,w,underside+24),ceiling:true};
  }
  const DOCK_GANGWAY={...structure('deck',190,131,65,5),suspended:true};
  const SPAN_ROOTS=[
    structure('root',157,200,20,7),structure('root',177,209,38,9),structure('root',215,200,20,7)
  ].map(root=>({...root,suspended:true}));
  // The perforated treads admit a jumping pilot from below. The rover cannot
  // fit in the dispatch gallery's nineteen pixels of clearance.
  const oreGrate=(x,y,w)=>({...structure('deck',x,y,w,5),pilotGrate:true,suspended:true});
  const ORE_GALLERY={
    gap:{x:114,y:FLOOR,w:156,h:32},catwalk:oreGrate(84,126,216),
    roof:roof(84,216,107),steps:[oreGrate(42,154,33),oreGrate(309,154,33)],
    switch:{x:174,y:109,w:12,h:17},travelTime:3,
    belts:[structure('belt',17,FLOOR,63,6),structure('belt',304,FLOOR,63,6)]
  };
  function oreCart(s){
    const progress=s.flags.oreDispatched?Math.min(1,s.oreElapsed/ORE_GALLERY.travelTime):0;
    const eased=progress*progress*(3-2*progress),gap=ORE_GALLERY.gap;
    return {x:gap.x+35*(1-eased),y:gap.y+18*(1-eased),w:gap.w,h:11,
      progress,moving:s.flags.oreDispatched&&progress<1,docked:progress===1};
  }
  function updateOreTransfer(s,dt){
    if(!s.flags.oreDispatched||s.oreElapsed>=ORE_GALLERY.travelTime)return;
    s.oreElapsed=Math.min(ORE_GALLERY.travelTime,s.oreElapsed+dt);
    if(s.oreElapsed<ORE_GALLERY.travelTime)return;
    const cart=oreCart(s);
    if(s.room===8&&overlap(s.p,cart)&&s.p.y<cart.y){
      s.p.y=cart.y-s.p.h;s.p.vy=0;s.p.grounded=true;
    }
    s.events.push({type:'ore-dock',room:8,x:cart.x+cart.w/2,y:cart.y});
  }
  const builtTerrain={
    // The covered loading bay ends before the crate, the drop and the open crane.
    0:[roof(0,74,106),roof(74,33,88),roof(107,35,65),DOCK_GANGWAY],
    // A 22-pixel rover on the catch deck (y82) needs headroom at both
    // lips until its rear wheels have cleared the deck and it can drop.
    1:[roof(0,106,102),roof(106,52,86),roof(158,40,50),
      roof(302,40,50),roof(342,42,86)],
    2:[roof(0,54,86),roof(54,35,62)],
    8:[ORE_GALLERY.roof,ORE_GALLERY.catwalk,...ORE_GALLERY.steps,...ORE_GALLERY.belts],
    // The root arch shelters the low trail. A jump from the exposed root
    // shoulder also reaches the crown of the arch, above the beetle patrol.
    14:[roof(0,56,66,'root'),structure('root',95,160,46,24),
      structure('root',181,135,85,11),structure('root',286,155,44,6)],
    // Turret mounts meet the overhead boughs and leave their firing lanes open.
    15:[roof(34,57,49,'root'),roof(91,63,62,'root'),roof(154,62,78,'root')],
    17:SPAN_ROOTS,
    18:[roof(50,68,57,'root'),roof(118,62,78,'root'),roof(180,78,49,'root'),
      roof(258,62,96,'root'),roof(320,39,66,'root'),structure('root',208,160,32,24)],
    20:[roof(0,41,97),roof(41,66,143),roof(107,36,99),roof(143,46,69)],
    24:[roof(0,72,77),roof(72,48,58),roof(270,50,58),roof(320,64,77)],
    26:[structure('deck',48,153,48,6),structure('deck',293,153,50,6)],
    27:[roof(0,76,75),roof(76,52,60),roof(282,46,70),roof(328,56,94)],
    28:[roof(0,111,91),roof(111,44,81),roof(155,42,56)],
    // Sluice inspection bridge. Going down into the spillway is safe; the
    // retaining walls at both ends are low enough to jump out from a standstill.
    29:[roof(0,42,88),roof(42,43,65),structure('deck',39,154,62,6),
      structure('deck',119,129,145,10),structure('deck',282,154,55,6)],
    // The trolley's swinging bell occupies the break in the upper gallery.
    // Miss the jump and land in the loading aisle, which also leads to the Cut.
    30:[roof(0,67,98),roof(67,42,76),roof(262,48,65),roof(310,74,106),
      structure('deck',41,154,49,6),structure('deck',105,129,38,12),
      structure('deck',193,129,87,12),structure('deck',296,154,42,6)]
  };
  function roomFloor(room){
    if(room===0)return [{x:0,y:FLOOR,w:228,h:32},{x:276,y:FLOOR,w:108,h:32}];
    if(room===29)return [
      structure('bank',0,FLOOR,104,40),structure('bank',104,200,178,24),structure('bank',282,FLOOR,102,40)
    ];
    const gap=room===8?ORE_GALLERY.gap:room===12?CONDENSER_GAP:room===17?CANOPY_GAP:room===24?YARD.gap:null;
    if(gap)return [{x:0,y:FLOOR,w:gap.x,h:32},{x:gap.x+gap.w,y:FLOOR,w:W-gap.x-gap.w,h:32}];
    return [{x:0,y:FLOOR,w:W,h:32}];
  }
  function solids(s){
    if(isInterior(s.room)){
      const walls=[{x:0,y:24,w:384,h:16},{x:0,y:200,w:384,h:16},{x:0,y:24,w:16,h:192},{x:368,y:24,w:16,h:192}];
      if(s.room===21)return walls.concat(YARD.cabinets);
      if(s.room===7)return walls.concat(PUMP_HOUSINGS);
      return s.room===6?walls.concat(VAULT_WALLS):walls;
    }
    const blocks=roomFloor(s.room);
    if(builtTerrain[s.room])blocks.push(...builtTerrain[s.room]);
    if(s.room===8&&oreCart(s).docked)blocks.push({...ORE_GALLERY.gap,h:11,structure:'ore-cart'});
    if(s.room===0)blocks.push({x:136,y:160,w:48,h:24},{x:320,y:56,w:16,h:128,metal:true},{x:336,y:56,w:48,h:12,metal:true});
    if(s.room===1){
      blocks.push({x:212,y:82,w:80,h:7,metal:true});
      if(!s.flags.drained)blocks.push({x:334,y:32,w:16,h:FLOOR-32});
    }
    if(s.room===2)blocks.push({x:236,y:64,w:16,h:88,metal:true},{x:252,y:64,w:80,h:10,metal:true},{x:91,y:80,w:42,h:7,metal:true});
    if(s.room===3)blocks.push({x:216,y:104,w:16,h:80,metal:true},{x:232,y:104,w:152,h:12,metal:true});
    if(s.room===4)blocks.push({x:184,y:96,w:16,h:88,metal:true},{x:200,y:96,w:184,h:12,metal:true});
    if(s.room===5)blocks.push({x:112,y:112,w:16,h:72,metal:true},{x:128,y:112,w:112,h:10,metal:true});
    if(s.room===11)blocks.push({x:144,y:112,w:16,h:72,metal:true},{x:160,y:112,w:224,h:12,metal:true});
    if(s.room===15&&!s.defeated.includes('lantern-turret'))blocks.push({x:336,y:96,w:16,h:88});
    if(s.room===16)blocks.push({x:156,y:108,w:16,h:76,metal:true},{x:172,y:108,w:212,h:12,metal:true});
    if(s.room===18&&CANOPY_RELAY_REQUIRED.slice(1).some(id=>!s.defeated.includes(id)))blocks.push({x:336,y:96,w:16,h:88});
    if(s.room===19&&!s.flags.canopyRelay)blocks.push({x:356,y:96,w:16,h:88});
    if(s.room===22)blocks.push(
      {x:148,y:102,w:16,h:54,metal:true},{x:164,y:102,w:146,h:10,structure:'deck'},
      {x:276,y:-67,w:16,h:169,metal:true},{x:292,y:-67,w:73,h:10,structure:'deck'},
      {x:365,y:-162,w:19,h:144,structure:'bank'},
      {x:244,y:-163,w:140,h:16,structure:'roof',ceiling:true}
    );
    if(s.room===23&&!s.flags.yardCoupler)blocks.push({x:342,y:92,w:16,h:92});
    if(s.room===25&&!s.flags.yardPower)blocks.push({x:350,y:92,w:16,h:92});
    if(s.room===26)blocks.push(SOUNDING.track);
    if(s.room===31)blocks.push(FREIGHT_DOCK);
    if(s.room===27&&!s.flags.bellWall)blocks.push(SOUNDING.wall);
    if(s.room===28)blocks.push(SOUNDING.abutment);
    return blocks;
  }
  function shift(s,axis,delta,blocks){
    if(delta===0)return;
    const p=s.p;p[axis]+=delta;
    for(const b of blocks)if(overlap(p,b)){
      if(b.pilotGrate&&s.mode==='pilot'&&(axis==='x'||delta<0||p.y+p.h-delta>b.y+.001))continue;
      if(axis==='x'){p.x=delta>0?b.x-p.w:b.x+b.w;p.vx=0;}
      else if(delta>0){p.y=b.y-p.h;p.vy=0;p.grounded=true;}
      else{p.y=b.y+b.h;p.vy=0;}
    }
  }
  function activateBeacon(s,room){
    if(room===9&&!s.flags.depotClear)return;
    if(s.checkpoint===room)return;
    s.checkpoint=room;s.hp.rover=maxHealth(s);s.hp.pilot=4;
    s.events.push({type:'checkpoint'});say(s,'Service beacon active. Progress and upgrades secured.',4);
  }
  function freshRoom(s,room,x){
    return {
      enemies:roomEnemies(room,s),pickups:[],shots:[],puddle:null,repeater:null,bellFlash:0,
      arc:room===23&&!s.flags.yardCoupler?{phase:'idle',t:0,targetX:x,targetY:FLOOR-13,lured:false,locked:false}:null
    };
  }
  function stripRoom(s,room){
    if(room===s.room)return s;
    const rooms=s.stripRooms||(s.stripRooms={});
    return rooms[room]||(rooms[room]=freshRoom(s,room,W/2));
  }
  function previewRoom(s,room){
    if(room===s.room)return s;
    const local=s.stripRooms?.[room]||freshRoom(s,room,W/2);
    const p={...s.p,x:westRoom[s.room]===room?s.p.x+W:eastRoom[s.room]===room?s.p.x-W:-W};
    return {...s,...local,room,p,mode:isInterior(room)?'vault':'rover',parked:s.outside?.room===room?s.parked:null,
      outside:null,receiver:room===0?newReceiver():s.receiver,events:[]};
  }
  function crossStrip(s,room,dir){
    const p=s.p,charge=s.charge,charging=s.charging;
    const rooms=s.stripRooms||(s.stripRooms={});
    rooms[s.room]={enemies:s.enemies,pickups:s.pickups,shots:s.shots,puddle:s.puddle,
      repeater:s.repeater,bellFlash:s.bellFlash,arc:s.arc};
    p.x-=dir*W;
    enterRoom(s,room,p.x,p.y,'rover',rooms);
    s.p=p;s.charge=charge;s.charging=charging;
  }
  function enterRoom(s,room,x=48,y=isInterior(room)?160:GROUND_Y,mode,stripRooms=null){
    if(!Number.isInteger(room)||room<0||room>=NAMES.length)throw new Error('Unknown room');
    const from=s.room,face=s.p.face;
    s.room=room;s.mode=mode||(isInterior(room)?'vault':'rover');s.p=actor(s.mode,x,y);
    if(s.mode==='rover'&&passage(from,room))s.p.face=s.p.aimX=face;
    s.stripRooms=stripRooms;
    Object.assign(s,stripRooms?.[room]||freshRoom(s,room,x));
    if(stripRooms)delete stripRooms[room];
    s.charge=0;s.charging=false;
    s.receiver=newReceiver();
    if(!s.visited.includes(room))s.visited.push(room);
    s.events.push({type:'room',from,room});
    if(room===1){activateBeacon(s,1);say(s,s.flags.drained?'The sump is drained. Drive east into Drain Channel.':'Park beside the Service Access hatch on the channel floor. It opens on foot.',7);}
    if(room===2)say(s,'Drain junction. West lift descends to the yard. East lift climbs to Magnetic Rise. The sluice is straight ahead.',7);
    if(room===0&&s.flags.magnet){
      s.receiver.dockFlash=0.5;
      say(s,s.flags.dockAnswered?'The grate glows beside the striped wall.':'The receiver wakes. Try a short burst.',6);
    }
    if(room===3)say(s,'Dock to the west. The lift drops to the drain. Climb the striped wall [UP] for Upper Gantry.',7);
    if(room===4)say(s,'Upper Gantry. The Canopy lift is on the beacon ledge.',7);
    if(room===5&&!s.flags.boss)say(s,'The Crown answers. Climb the striped steel. Watch the overhead relay.',7);
    if(room===6)say(s,s.flags.accessClear?'Service passage clear. Upper-right door leads to Pump Control.':'Face a target. Hold Fire to strafe. Clear the room to open the upper-right door.',8);
    if(room===7)say(s,'The aisle between the two pumps leads north. Their control desk is in the upper-right corner.',6);
    if(room===8){
      s.oreWest=x+ROVER_W/2<W/2;
      say(s,oreCart(s).docked?'The ore carriage is locked across the pit. The depot lies east.':
        s.flags.oreDispatched?'The carriage is on its way. Watch the rail.':
        'The ore carriage is down in the pit. Park on either bank and climb the steps to dispatch on foot.',8);
    }
    if(room===9)say(s,s.flags.depotClear?'Depot secure. The Coil Chamber hatch is open to pilots.':'The ram locks its direction. Jump past it, then turn on the exposed rear.',7);
    if(room===10){
      s.coilTraceStartedAt=s.t;s.coilFaultUntil=0;
      say(s,s.flags.pulseCoil?'Pulse Coil installed. Lower-left hatch returns to the depot.':'Follow the pulse through the floor cables to find the relay order.',8);
    }
    if(room===11){activateBeacon(s,11);say(s,'Freight line to the west. Hold UP at the striped wall and follow its ledge east to the bridge.',7);}
    if(room===12)say(s,'The Orchard lift stands on the west bank. Jump the broken span [SPACE] for Coolant Heart.',7);
    if(room===13)say(s,s.flags.cooling?'Cooling Jacket online. Return left across the broken span.':s.flags.wardenClear?'Warden silent. The Cooling Jacket is ready at the right console.':'Jump low pulses. Release a charged shot into the open vent to interrupt the high volley.',8);
    if(room===14){activateBeacon(s,14);say(s,'Canopy beacon secured. Jump the low root [SPACE]. Lantern Shaft is right; Gantry is left.',8);}
    if(room===15)say(s,s.defeated.includes('lantern-turret')?'Lantern shutter open. Bramble Riser is right.':'Hold UP and fire to silence the ceiling clamp. Its downward flash warns a shot.',8);
    if(room===16)say(s,'Bramble Riser. Hold UP at the striped trunk; crest right onto Glassroot Span.',8);
    if(room===17){activateBeacon(s,17);say(s,'A live root holds below the broken span. Jump from its shoulder to regain either bank.',7);}
    if(room===18)say(s,'Thornwatch: clear the ground patrol, aim UP beneath both clamps, then cross the root.',8);
    if(room===19)say(s,s.flags.canopyRelay?'The east lift descends to Condenser Bridge.':'Signal Orchard. The Lantern and Thornwatch interlocks control the relay.',8);
    if(room===20){activateBeacon(s,20);say(s,s.flags.repeater?'Dispatch closed your ticket. Shunt Viaduct is right.':'Dispatch left a repeater in the booth. Park by the hatch and enter on foot.',7);}
    if(room===21)say(s,s.flags.repeater?'Repeater fitted. Lower-left hatch returns to your rover.':'A handset is blinking on the northeast rack.',7);
    if(room===22)say(s,from===29?'The yard is below. Drop off the service deck, or use the bulkhead to return.':'Kiln track ahead. Jump to the striped viaduct pier and climb to the spillway above.',7);
    if(room===23)say(s,s.flags.yardCoupler?'Coupler blown. The right shutter is open.':s.flags.repeater?'Plant the repeater [Q] under the striped coupler. Drive clear before the clamp fires.':'The clamp listens for a repeater. Check the Dispatch Booth two rooms west.',8);
    if(room===24){activateBeacon(s,24);say(s,'Counterweight span is out. Drop a decoy to draw the skimmer, then jump the gap.',7);}
    if(room===25)say(s,s.flags.yardPower?'East lift online. Freight Landing is one level up.':'The Arc Kiln coupler feeds the exchange lever.',7);
    if(room===26){activateBeacon(s,26);say(s,'A bellback sleeps on the rail. Fire beneath it and watch which way it runs. The foundry lies west.',8);}
    if(room===27)say(s,s.flags.bellWall?'The breach opens west into Sounding Well.':'Shoot the bronze gong west of the sleeping bellback.',7);
    if(room===28)say(s,s.flags.echoLens?'Follow the bell line east to return to the dock.':'A survey lens hangs in the well. Bring the rover alongside it.',7);
    if(room===29)say(s,'Pumpworks west, conveyor east. The bulkhead on the east bank opens above the Shunt Viaduct.',7);
    if(room===30)say(s,'The trolley gallery breaks at the bell. The loading aisle runs underneath. Listening Cut is west.',7);
    if(room===31)say(s,'Jump onto the sling at the west loading bay. It carries freight to the repair balcony.',7);
    return s;
  }
  function leaveVault(s){
    const outside=s.outside;
    if(!outside){recover(s);return;}
    // A rover parked at the hatch can be boarded immediately. A pilot who
    // walked here from elsewhere comes back to the same entrance on foot.
    const adjacent=s.parked&&near(s.parked,pilotHatches[outside.room].box,44);
    const x=adjacent?s.parked.x+s.parked.w/2-5:outside.x;
    const y=adjacent?s.parked.y+s.parked.h-16:outside.y;
    enterRoom(s,outside.room,x,y,'pilot');s.outside=null;
    say(s,adjacent?'Back at your rover.':'Back at the hatch.',4);
  }
  function liftAt(s){
    if(Math.abs(s.p.y+s.p.h-(s.room===4?96:FLOOR))>1)return null;
    for(const edge of ROOM_LINKS){
      if(edge.style!=='lift'||edge.kind==='drop'||(edge.a!==s.room&&edge.b!==s.room))continue;
      const to=edge.a===s.room?edge.b:edge.a;
      const landing=exitPoint(s.room,to);
      // At the two shuttered termini the rover's bumper reaches the shutter
      // before its center reaches the lift plate.
      const reach=s.room===19||s.room===25?35:27;
      if(landing&&Math.hypot(s.p.x+s.p.w/2-landing.x,s.p.y+s.p.h/2-landing.y)<reach)return passage(s.room,to);
    }
    return null;
  }
  function boardLift(s,to){
    const arrival=exitPoint(to,s.room);
    const x=Math.max(4,Math.min(W-ROVER_W-4,arrival.x-ROVER_W/2));
    const y=to===4?CANOPY_GATE.y+CANOPY_GATE.h-ROVER_H:GROUND_Y;
    enterRoom(s,to,x,y);
    return true;
  }
  const pilotHatches={
    1:{box:HATCH,to:6}, 9:{box:DEPOT_HATCH,to:10}, 20:{box:YARD.hatch,to:21}
  };
  function hatchDismount(p,hatch,terrain){
    // Start on the side facing the door, whichever way the rover approached.
    const target=hatch.x+hatch.w/2;
    const options=[p.x+p.w+4,p.x-14].map(x=>actor('pilot',x,p.y+p.h-16));
    options.sort((a,b)=>Math.abs(a.x+5-target)-Math.abs(b.x+5-target));
    return options.find(c=>c.x>=2&&c.x+c.w<=W-2&&near(c,hatch,32)&&!terrain.some(b=>overlap(c,b)));
  }
  function entranceAt(s){
    if(s.map||s.paused||s.won)return null;
    const p=s.p,room=s.room,center=p.x+p.w/2;
    const target=(action,to,label)=>({action,to,label});
    if(s.mode==='vault'){
      if(near(p,DOOR,29)){
        if(room!==7&&!s.outside)return target('exit',s.checkpoint,'Return to beacon');
        const to=room===7?6:s.outside.room;
        return target('exit',to,'Return to '+NAMES[to]);
      }
      if(room===6&&near(p,INNER_DOOR,35))return passageOpen(s,6,7)?
        target('enter',7,'Enter Pump Control'):target('locked',7,'Clear Service Access');
      return null;
    }
    if(s.mode==='pilot'&&room===0&&s.flags.dockAnswered&&p.y+p.h>160){
      if(p.x>=336)return center<352?target('exit',0,'Exit grate'):null;
      if(center>=307&&p.x+p.w<=320)return target('enter',0,'Enter grate');
    }
    if(room===0&&s.mode==='rover'&&s.flags.dockAnswered&&p.grounded&&
        p.x>=276&&p.x+p.w<=320&&p.y===GROUND_Y){
      return {...target('dismount',0,'Dismount for receiver grate'),spawn:actor('pilot',304,FLOOR-16)};
    }
    if(room===8&&s.mode==='rover'&&p.grounded&&p.y===GROUND_Y&&!s.flags.oreDispatched){
      const tread=ORE_GALLERY.steps.find(b=>p.x+p.w>b.x&&p.x<b.x+b.w);
      if(tread){
        // Open the roof hatch onto the boarding tread just above the vehicle.
        const x=Math.max(tread.x,Math.min(tread.x+tread.w-10,center-5));
        return {...target('dismount',8,'Dismount for dispatch'),spawn:actor('pilot',x,tread.y-16)};
      }
    }
    const parked=s.mode==='pilot'&&s.parked&&near(p,s.parked,46);
    if(room===8&&s.mode==='pilot'&&p.grounded&&!s.flags.oreDispatched&&
        p.y+p.h===ORE_GALLERY.catwalk.y&&near(p,ORE_GALLERY.switch,17))
      return target('ore-dispatch',8,'Dispatch ore carriage');
    const board=()=>target('board',room,'Board rover');
    // Interior exits put the pilot at the cockpit. The outer hatch remains
    // selectable from either side even if the rover is parked across its center.
    if(parked&&Math.abs(center-s.parked.x-s.parked.w/2)<7)return board();
    const hatch=pilotHatches[room];
    if(hatch&&Math.abs(p.y+p.h-FLOOR)<=1&&p.grounded&&near(p,hatch.box,s.mode==='pilot'?32:44)){
      if(!passageOpen(s,room,hatch.to))return parked?board():target('locked',hatch.to,'Defeat the Rustlung Crusher');
      if(s.mode==='pilot')return target('enter',hatch.to,'Enter '+NAMES[hatch.to]);
      const spawn=hatchDismount(p,hatch.box,solids(s));
      if(spawn)return {...target('dismount',hatch.to,'Dismount for '+NAMES[hatch.to]),spawn};
    }
    if(parked)return board();
    if(!p.grounded)return null;
    const door=SPILLWAY[room];
    if(door&&Math.abs(p.y+p.h-door.y-door.h)<=1&&near(p,door,26)){
      const to=room===29?22:29;
      if(!passageOpen(s,room,to))return target('locked',to,'Restore the pumps');
      return s.mode==='rover'?target('spillway',to,'Cross to '+NAMES[to]):target('locked',to,'Bring the rover');
    }
    const lift=liftAt(s);
    if(!lift)return null;
    if(!passageOpen(s,room,lift.to)){
      const reason=lift.kind==='yard-power'?'Power Night Exchange':lift.kind==='relay'?'Restore the Canopy relay':'Restore the pumps';
      return target('locked',lift.to,reason);
    }
    return s.mode==='rover'?target('lift',lift.to,'Ride to '+NAMES[lift.to]):target('locked',lift.to,'Bring the rover');
  }
  function useEntrance(s,e){
    const p=s.p;
    switch(e.action){
      case 'locked': say(s,e.label+'.',4);return;
      case 'ore-dispatch': {
        s.flags.oreDispatched=true;s.oreElapsed=0;
        const lever=ORE_GALLERY.switch;
        s.events.push({type:'ore-dispatch',room:8,x:lever.x+lever.w/2,y:lever.y+lever.h/2});
        say(s,'Carriage dispatched. Return to the rover while it docks.',5);return;
      }
      case 'lift': boardLift(s,e.to);return;
      case 'spillway': {
        const b=SPILLWAY[e.to];
        enterRoom(s,e.to,b.x+(b.w-ROVER_W)/2,b.y+b.h-ROVER_H);
        return;
      }
      case 'dismount':
        s.parked={x:p.x,y:p.y,w:p.w,h:p.h,face:p.face};
        s.mode='pilot';s.p=e.spawn;s.p.grounded=true;
        s.events.push({type:'board'});say(s,e.to===8?'Climb the grating to the dispatch lever.':
          e.to===0?'On foot at the receiver grate.':'On foot at the '+NAMES[e.to]+' hatch.',4);
        return;
      case 'board': {
        const rover=s.parked;
        s.parked=null;s.mode='rover';s.p=actor('rover',rover.x,rover.y);
        s.p.face=s.p.aimX=rover.face||1;
        s.events.push({type:'board'});say(s,'Rover online.',4);return;
      }
      case 'enter':
        if(s.room===0){s.p=actor('pilot',337,FLOOR-16);say(s,'The tape deck is on the right.',5);return;}
        if(s.mode==='pilot')s.outside={room:s.room,x:p.x,y:p.y};
        enterRoom(s,e.to,44,160,'vault');return;
      case 'exit':
        if(s.room===0){s.p=actor('pilot',297,FLOOR-16);say(s,'Back outside.',4);return;}
        if(s.room===7)enterRoom(s,6,INNER_DOOR.x+(INNER_DOOR.w-10)/2,INNER_DOOR.y+(INNER_DOOR.h-16)/2,'vault');
        else leaveVault(s);
    }
  }
  function interact(s){
    const p=s.p;
    s.charge=0;s.charging=false;
    const entrance=entranceAt(s);
    if(entrance){useEntrance(s,entrance);return;}
    if(s.mode==='vault'){
      if(s.room===7&&near(p,CONSOLE,35)){
        if(!s.flags.magnet||!s.flags.drained){
          s.flags.magnet=true;s.flags.drained=true;s.flags.accessClear=true;s.hp.pilot=4;
          s.events.push({type:'upgrade'});say(s,'MAGNETIC WHEELS installed. Sump drained. Return through both rooms.',8);
        }else say(s,'Pumps online. Lower-left door returns to Service Access.');
      }
      if(s.room===21&&near(p,YARD.rack,30)){
        if(!s.flags.repeater){
          s.flags.repeater=true;
          s.events.push({type:'upgrade',id:'repeater',x:YARD.rack.x+11,y:YARD.rack.y+12});
          say(s,'SIGNAL REPEATER fitted. Tap [Q] to leave a six-second decoy. The kiln clamp follows its call.',9);
        }else say(s,'Handset paired. Try the repeater [Q]. Lower-left hatch returns to the rover.');
        return;
      }
      if(s.room===10){
        const node=COIL_NODES.find(n=>near(p,n,29));
        if(node){
          if(s.coilSequence===3){say(s,'Relays aligned. The central console is ready.');return;}
          if(node.id===COIL_NODES[s.coilSequence].id){
            s.coilSequence++;s.events.push({type:'relay',x:node.x+node.w/2,y:node.y+node.h/2,index:s.coilSequence});
            s.coilFaultUntil=0;
            say(s,s.coilSequence===3?'All three relays aligned. The central console is ready.':'Relay latched. '+s.coilSequence+'/3 holding.');
          }else{
            s.coilFaultUntil=s.t+.8;s.coilFaultNode=COIL_NODES.indexOf(node);s.coilTraceStartedAt=s.t;
            say(s,'Open circuit. Follow the pulse from the socket. Latched relays hold.');
          }
          return;
        }
        if(near(p,COIL_CONSOLE,32)){
          if(s.coilSequence<3){s.coilTraceStartedAt=s.t;s.coilFaultUntil=0;say(s,'Test cycle restarted. Follow the current to each relay.');return;}
          if(!s.flags.pulseCoil){s.flags.pulseCoil=true;s.events.push({type:'upgrade'});say(s,'PULSE COIL installed. Charged rover shells deal four damage and burst on impact.',8);}
          else say(s,'Pulse Coil installed. Return through the lower-left hatch.');
        }
      }
      return;
    }
    if(s.mode==='pilot'){
      if(s.room===0&&s.flags.dockAnswered&&p.y+p.h>160){
        const center=p.x+p.w/2;
        if(p.x>=336){
          if(center>=352){
            if(!s.flags.dockRecorder){
              s.flags.dockRecorder=true;s.hp.rover=maxHealth(s);s.hp.pilot=4;
              s.events.push({type:'upgrade',id:'dock-recorder',x:DOCK_RECORDER.x+8,y:DOCK_RECORDER.y+8});
              say(s,'Hull repaired. Tape: "The Crown warns in your rhythm."',8);
            }else say(s,'Tape recovered. Return through the left grate.',5);
          }
        }
      }
      return;
    }
    if(!p.grounded){say(s,'Park on solid ground before exiting.');return;}
    if(s.room===31&&near(p,FREIGHT_SERVICE,28)){
      const missing=maxHealth(s)-s.hp.rover;
      if(missing){
        s.hp.rover=maxHealth(s);
        s.events.push({type:'repair',x:FREIGHT_SERVICE.x,y:FREIGHT_SERVICE.y,amount:missing});
      }
      say(s,missing?'Freight service complete. Hull repaired.':'Hull at full integrity.',4);
      return;
    }
    if(s.room===27&&near(p,SOUNDING.bell,34)){ringBell(s);return;}
    if(s.room===28&&near(p,SOUNDING.lens,32)){
      if(!s.flags.echoLens&&s.flags.bellWall){
        s.flags.echoLens=true;s.hp.rover=maxHealth(s);
        const lens=SOUNDING.lens;
        s.events.push({type:'upgrade',id:'echo-lens',x:lens.x+lens.w/2,y:lens.y+8});
        say(s,'ECHO LENS fitted. Watch for echoes at unexplored exits and caches. The Dock is back east.',9);
      }else say(s,'Follow the bell rail east to Service Dock.',5);
      return;
    }
    if(s.room===25&&near(p,YARD.exchange,35)){
      if(!s.flags.yardCoupler){say(s,'Break the Arc Kiln coupler to power the exchange.');return;}
      if(!s.flags.yardPower){
        s.flags.yardPower=true;s.hp.rover=maxHealth(s);s.hp.pilot=4;
        s.events.push({type:'upgrade',id:'yard-power',x:YARD.exchange.x+11,y:YARD.exchange.y+15});
        say(s,'NIGHT EXCHANGE online. Decoy boosted to ten seconds. The east lift now serves Freight Landing.',9);
      }else say(s,'Exchange online. Take the east lift to Freight Landing.');
      return;
    }
    if(s.room===19&&near(p,CANOPY_RELAY,35)){
      if(!canopyReady(s)){say(s,'Relay interlock: silence the Lantern clamp and the Thornwatch patrol first.');return;}
      if(!s.flags.canopyRelay){s.flags.canopyRelay=true;s.hp.rover=maxHealth(s);s.hp.pilot=4;s.events.push({type:'upgrade',id:'canopy-relay',x:CANOPY_RELAY.x+CANOPY_RELAY.w/2,y:CANOPY_RELAY.y+CANOPY_RELAY.h/2});say(s,'CANOPY RELAY online. Hull repaired. The east lift now descends to Condenser Bridge.',9);}
      else say(s,'Take the east lift down to Condenser Bridge, or follow the canopy west.');
      return;
    }
    if(s.room===13&&near(p,COOLING_CONSOLE,34)){
      if(!s.flags.wardenClear){say(s,'Cooling console sealed. Silence the Condenser Warden first.');return;}
      if(!s.flags.cooling){s.flags.cooling=true;s.hp.rover=maxHealth(s);s.events.push({type:'upgrade'});say(s,'COOLING JACKET installed. Charge in 0.4 seconds; rover cannon cycles faster.',8);}
      else say(s,'Cooling Jacket online. Return left across the broken span.');
      return;
    }
    const parked={x:p.x,y:p.y,w:p.w,h:p.h,face:p.face};
    if(s.room===0&&s.flags.drained&&p.x>=276&&p.x+p.w<=320&&p.y===GROUND_Y){
      s.parked=parked;s.mode='pilot';s.p=actor('pilot',304,FLOOR-16);
      s.events.push({type:'board'});say(s,s.flags.dockAnswered?'The grate is just wide enough. Enter on foot.':'The grate is quiet. Try your rover cannon.',5);
      return;
    }
    const candidates=[p.x+p.w+4,p.x-14].map(x=>actor('pilot',x,p.y+p.h-16));
    const terrain=solids(s);
    const spawn=candidates.find(c=>c.x>=2&&c.x+c.w<=W-2&&!terrain.some(b=>overlap(c,b))&&
      (s.room!==8||terrain.some(b=>Math.abs(c.y+c.h-b.y)<.01&&c.x+c.w>b.x&&c.x<b.x+b.w)));
    if(!spawn){say(s,'Not enough room to exit here.');return;}
    s.parked=parked;s.mode='pilot';s.p=spawn;s.events.push({type:'board'});say(s,'On foot. Walk back to the cockpit to board.');
  }
  function recover(s){
    if(s.checkpoint===24&&!s.flags.yardCoupler)s.checkpoint=20;
    if((s.checkpoint===20||s.checkpoint===24)&&(!s.flags.magnet||!s.flags.drained))s.checkpoint=1;
    if((s.checkpoint===14||s.checkpoint===17)&&(!s.flags.magnet||!s.flags.drained))s.checkpoint=1;
    if(s.checkpoint===17&&!s.defeated.includes('lantern-turret'))s.checkpoint=14;
    if(s.checkpoint===11&&(!s.flags.magnet||!s.flags.drained))s.checkpoint=1;
    if(s.checkpoint===9&&!s.flags.depotClear)s.checkpoint=s.flags.magnet&&s.flags.drained?4:1;
    if(s.checkpoint===4&&(!s.flags.magnet||!s.flags.drained))s.checkpoint=1;
    const position=CHECKPOINTS[s.checkpoint]||CHECKPOINTS[0];
    s.parked=null;s.outside=null;s.hp={rover:maxHealth(s),pilot:4};s.won=false;s.paused=false;s.map=false;s.shootCooldown=0;
    enterRoom(s,CHECKPOINTS[s.checkpoint]?s.checkpoint:0,position.x,position.y,'rover');s.p.inv=1.2;
    s.events.push({type:'recovery'});
    say(s,'Recovered at service beacon. Installed upgrades retained.',5);return s;
  }
  function damage(s,amount=1){
    if(s.p.inv>0||s.won)return false;
    const key=s.mode==='rover'?'rover':'pilot';s.hp[key]-=amount;s.p.inv=1.1;s.charge=0;s.charging=false;s.events.push({type:'hurt',x:s.p.x+s.p.w/2,y:s.p.y+s.p.h/2,amount});
    if(s.hp[key]<=0){s.deaths++;recover(s);s.events.push({type:'death'});return true;}
    return false;
  }
  function muzzle(s){
    const p=s.p;
    if(s.mode==='rover'&&p.climbing){
      const right=p.wallSide>0;
      return{x:p.x+(right?p.w-ROVER_MUZZLE_HEIGHT:ROVER_MUZZLE_HEIGHT),y:p.y+p.h/2-ROVER_MUZZLE_X,dx:0,dy:-1};
    }
    if(s.mode==='rover'&&p.aimY<0)return{x:p.x+17,y:p.y-21,dx:0,dy:-1};
    if(s.mode==='rover')return{x:p.x+p.w/2+p.face*ROVER_MUZZLE_X,y:p.y+p.h-ROVER_MUZZLE_HEIGHT,dx:p.face,dy:0};
    const dx=s.mode==='vault'?p.aimX:p.face,dy=s.mode==='vault'?p.aimY:0;
    // The side-view Warped Caves weapon sits fourteen pixels above the feet.
    // Overhead firing retains its four-direction center/edge origins.
    return{x:p.x+p.w/2+dx*p.w/2,y:s.mode==='pilot'?p.y+p.h-14:p.y+p.h/2+dy*p.h/2,dx,dy};
  }
  function fire(s,charged=false){
    listenToShot(s);
    const origin=muzzle(s),{dx,dy}=origin;
    const pilot=s.mode!=='rover';
    const weapon=pilot?SIDEARM:CANNON;
    const round=charged?weapon.charged:weapon.standard;
    const {w,h}=round;
    const speed=charged?260:225;
    const shockwave=!pilot&&charged&&s.flags.pulseCoil;
    const damage=shockwave?4:round.damage;
    const x=origin.x-w/2,y=origin.y-h/2;
    s.shots.push({x,y,w,h,vx:dx*speed,vy:dy*speed,life:1.7,enemy:false,pilot,charged,damage,shockwave});
    const cooled=!pilot&&s.flags.cooling;
    s.shootCooldown=charged?(cooled ? 0.32 : 0.42):(cooled ? CANNON.cooledCycle : weapon.cycle);
    s.events.push({type:charged?'charge-shot':'shot',x:origin.x,y:origin.y,dx,dy,pilot});
  }
  function enemyShot(s,e,dx,dy,speed=90,conductive=false){
    const x=e.x+e.w/2,y=e.y+e.h/2;
    s.shots.push({x,y,w:5,h:5,vx:dx*speed,vy:dy*speed,life:4,enemy:true,conductive,kind:e.kind});
    s.events.push({type:'enemy-shot',x,y,dx,dy,kind:e.kind,conductive});
  }
  function updateRepeater(s,dt,deploy){
    if(deploy&&s.flags.repeater){
      const p=s.p;
      if(s.mode==='vault'||p.grounded){
        s.repeater={x:p.x+p.w/2,y:p.y+p.h-4,life:s.flags.yardPower?10:6,flash:0,next:0,cycleAt:s.t};
      }else say(s,'Place the repeater on solid ground.',2);
    }
    const unit=s.repeater;
    if(!unit)return;
    unit.life-=dt;
    if(unit.life<=0){s.repeater=null;return;}
    unit.flash=Math.max(0,unit.flash-dt);
    const rhythm=s.signalRhythm;
    if(s.t-unit.cycleAt+1e-8<rhythm[unit.next])return;
    unit.flash=.16;
    s.events.push({type:'repeater-pulse',x:unit.x,y:unit.y,index:unit.next});
    if(++unit.next===rhythm.length){
      unit.next=0;unit.cycleAt+=rhythm[rhythm.length-1]+1.12;
    }
  }
  function updateKiln(s,dt){
    const arc=s.arc;
    if(!arc)return;
    arc.t+=dt;
    if(arc.phase!=='tell'){
      if(arc.t<(arc.phase==='idle'?.75:1.35))return;
      arc.phase='tell';arc.t=0;arc.locked=false;
    }
    if(!arc.locked){
      arc.lured=!!s.repeater;
      arc.targetX=s.repeater?s.repeater.x:s.p.x+s.p.w/2;
      arc.targetY=s.repeater?s.repeater.y-18:s.p.y+s.p.h/2;
      if(arc.t>=.55){
        arc.locked=true;
        s.events.push({type:'arc-lock',x:arc.targetX,y:arc.targetY,lured:arc.lured});
      }
    }
    if(arc.t<1.1)return;
    const {x,y}=YARD.emitter,dx=arc.targetX-x,dy=arc.targetY-y,length=Math.hypot(dx,dy)||1;
    s.shots.push({x:x-2.5,y:y-2.5,w:5,h:5,vx:205*dx/length,vy:205*dy/length,life:3,enemy:true,arc:true,lured:arc.lured});
    s.events.push({type:'arc-fire',x,y,dx:dx/length,dy:dy/length,lured:arc.lured});
    arc.phase='cooldown';arc.t=0;
  }
  function fireJellyBolt(s,e){
    const conductive=s.room===1&&!s.flags.drained;
    let dx=s.p.x-e.x,dy=s.p.y-e.y;
    if(s.repeater){
      dx=s.repeater.x-(e.x+e.w/2+2.5);
      dy=s.repeater.y-(e.y+e.h/2+2.5);
    }else if(conductive){
      // When the pilot hangs back by the hatch, the jelly feeds into the water.
      // In range it aims at the player's feet. A dodge lets the bolt reach the water.
      const feet=s.p.x+s.p.w/2;
      const target=feet<APPROACH_PUDDLE.left?(APPROACH_PUDDLE.left+APPROACH_PUDDLE.right)/2:feet;
      dx=target-(e.x+e.w/2+2.5);
      dy=(feet<APPROACH_PUDDLE.left?FLOOR:s.p.y+s.p.h)-(e.y+e.h/2+2.5);
    }
    const length=Math.hypot(dx,dy)||1;
    enemyShot(s,e,dx/length,dy/length,68,conductive);
  }
  function inPuddle(actor){
    const feet=actor.x+actor.w/2;
    return actor.y+actor.h>=FLOOR-1&&feet>=APPROACH_PUDDLE.left&&feet<=APPROACH_PUDDLE.right;
  }
  function updatePuddle(s,dt){
    if(!s.puddle)return;
    if(s.flags.drained){s.puddle=null;return;}
    const pool=s.puddle,previous=pool.age;
    pool.age+=dt;
    if(previous<APPROACH_PUDDLE.warning&&pool.age>=APPROACH_PUDDLE.warning){
      for(const e of s.enemies){
        if(e.kind==='beetle'&&inPuddle(e))e.stunUntil=s.t+1.35;
      }
      if(inPuddle(s.p)&&s.p.grounded){
        s.p.stunUntil=s.t+0.38;s.p.vx=0;s.p.jumpBuffer=0;cancelCharge(s);
      }
      s.events.push({type:'puddle-surge',x:(APPROACH_PUDDLE.left+APPROACH_PUDDLE.right)/2,y:FLOOR});
    }
    if(pool.age>=APPROACH_PUDDLE.warning+APPROACH_PUDDLE.afterglow)s.puddle=null;
  }
  function ringBell(s,charged=false){
    // A struck bell rings across the room. Automatic fire can't retrigger its attack every frame.
    if(s.bellFlash>.96)return;
    s.bellFlash=1.25;
    s.events.push({type:'bell-ring',x:SOUNDING.bell.x+8,y:SOUNDING.bell.y+10,charged});
  }
  function updateBellback(s,e,dt){
    e.phaseTime+=dt;
    if(e.phase==='listen'){
      const gong=s.room===27&&s.bellFlash>0;
      const noise=s.events.find(v=>v.type==='repeater-pulse')||
        s.events.find(v=>(v.type==='shot'||v.type==='charge-shot')&&Math.abs(v.x-e.x-e.w/2)<106);
      if(!gong&&!noise||s.room===27&&s.flags.bellWall)return;
      e.targetX=gong?SOUNDING.bell.x+8:noise.x;
      e.face=Math.sign(e.targetX-e.x-e.w/2)||e.face;
      e.phase='tell';e.phaseTime=0;e.alarm=true;e.h=24;e.y=e.feet-e.h;
      s.events.push({type:'bell-lock',x:e.x+e.w/2,y:e.y+5,dir:e.face,targetX:e.targetX});
      return;
    }
    if(e.phase==='tell'){
      if(e.phaseTime<.70)return;
      e.phase='rush';e.phaseTime=0;
    }
    if(e.phase==='rush'){
      const raised=s.room===26;
      const min=raised?SOUNDING.track.x+2:12,max=raised?SOUNDING.track.x+SOUNDING.track.w-e.w-2:W-e.w-12;
      const stop=Math.max(min,Math.min(max,e.targetX-e.w/2+e.face*55));
      const next=e.x+e.face*218*dt;
      e.x=e.face>0?Math.min(stop,next):Math.max(stop,next);
      const wallFace=SOUNDING.wall.x+SOUNDING.wall.w;
      const smash=!raised&&!s.flags.bellWall&&e.face<0&&e.x<=wallFace;
      if(smash){
        e.x=wallFace;s.flags.bellWall=true;
        s.events.push({type:'bell-break',x:wallFace-4,y:FLOOR-16});
        say(s,'The bellback broke the casting. Sounding Well is through the breach.',6);
      }
      if(smash||e.x===stop){e.phase='stun';e.phaseTime=0;e.alarm=false;e.h=13;e.y=e.feet-e.h;}
      return;
    }
    if(e.phaseTime>=1.25){e.phase='listen';e.phaseTime=0;e.targetX=null;}
  }
  function hitOptionalBoss(s,e,shot){
    // A shot travelling in the ram's direction reaches its rear first.
    const rear=e.kind==='crusher'&&e.phase==='stunned'&&Math.sign(shot.vx)===e.face&&shot.y+shot.h>=e.y+21&&shot.y<e.y+36;
    if(rear){shot.damage=(shot.damage||1)*2;return true;}
    if(e.kind==='warden'&&e.venting&&shot.charged&&shot.vx>0&&shot.y+shot.h>=e.y+18&&shot.y<e.y+32){
      shot.damage*=2;e.interrupted=true;e.venting=false;
      s.events.push({type:'relay',x:e.x,y:e.y+24,interrupted:'warden'});return true;
    }
    impact(s,shot,'metal',true);
    return false;
  }
  function impact(s,shot,material,armor=false){
    s.events.push({type:'impact',x:shot.x+shot.w/2,y:shot.y+shot.h/2,
      dx:Math.sign(shot.vx),dy:Math.sign(shot.vy),material,armor,charged:!!shot.charged,
      pilot:!!shot.pilot,enemy:!!shot.enemy,arc:!!shot.arc,conductive:!!shot.conductive});
  }
  function updateGuardian(s,e,dt){
    const rhythm=s.signalRhythm;
    const warningStart=0.65;
    const sweepStart=warningStart+rhythm[rhythm.length-1]+0.72;
    const openStart=sweepStart+1.6,closeTime=openStart+1.7;
    const period=closeTime+0.7;
    const cycle=Math.floor(e.t/period),time=e.t-cycle*period,previous=time-dt;
    if(cycle!==e.cycle){
      e.cycle=cycle;
      e.relay.x=cycle%2===0?140:198;
      // A mid-window hit cannot introduce a second attack without its warning.
      e.enraged=e.hp<=e.maxHp/2;
    }
    e.relayOpen=time>=openStart&&time<closeTime;
    e.phase=e.relayOpen?'exposed':time>=sweepStart&&time<openStart?'attack':time>=warningStart&&time<sweepStart?'tell':'idle';
    e.fireTell=false;
    for(const offset of rhythm){
      const onset=warningStart+offset;
      if(time>=onset&&time<onset+0.14)e.fireTell=true;
      if(previous<onset&&time>=onset)s.events.push({type:'guardian-pulse',x:e.relay.x+e.relay.w/2,y:e.relay.y+e.relay.h/2});
    }
    if(previous<openStart&&time>=openStart)s.events.push({type:'guardian-open',x:e.relay.x+e.relay.w/2,y:e.relay.y+e.relay.h/2});
    if(previous<sweepStart&&time>=sweepStart)s.events.push({type:'guardian-sweep',x:W,y:FLOOR-12,high:false});
    if(e.enraged&&previous<openStart&&time>=openStart)s.events.push({type:'guardian-sweep',x:0,y:104,high:true});
    e.returnTell=e.enraged&&time>=openStart-0.85&&time<openStart;
    e.sweep=null;
    if(time>=sweepStart&&time<openStart){
      e.sweep={x:W-(W+20)*(time-sweepStart)/1.6,y:FLOOR-22,w:20,h:22,high:false};
    }else if(e.enraged&&time>=openStart&&time<openStart+1.6){
      e.sweep={x:-20+(W+20)*(time-openStart)/1.6,y:100,w:20,h:12,high:true};
    }
    return e.sweep&&overlap(e.sweep,s.p)&&damage(s);
  }
  function movePatrol(e,dt){
    if(e.kind==='beetle'){
      e.phase=e.t%2.8>2.3?'tell':'patrol';
      e.x+=e.vx*dt;
      if(e.x<e.min||e.x>e.max){e.x=Math.max(e.min,Math.min(e.max,e.x));e.vx*=-1;}
    }else if(e.kind==='jelly'){
      e.phase=e.t%2.8>2.25?'tell':'float';
      e.y=(e.baseY||104)+Math.sin(e.t*2)*13;
    }
  }
  function moveSkimmer(e,dt,room,targetX,decoy){
    const cycle=e.t%3.6,previous=(e.t-dt)%3.6;
    e.phase=cycle<1.8?'float':cycle<2.45?'tell':'attack';
    if(cycle<1.8){
      e.x+=(e.baseX-e.x)*Math.min(1,dt*3);
      e.y=e.baseY+Math.sin(e.t*2.5)*8;
    }else if(cycle<2.45){
      e.y=e.baseY;
      if(previous<1.8){
        const leftLimit=room===8?ORE_GALLERY.gap.x+ORE_GALLERY.gap.w+4:room===24&&!decoy?YARD.gap.x:35;
        e.targetX=Math.max(leftLimit,Math.min(330,decoy?decoy.x-e.w/2:targetX));
      }
    }else if(cycle<3.05){
      e.x+=(e.targetX-e.x)*Math.min(1,dt*4);
      let surface=FLOOR;
      if(room===8){
        for(const ledge of ORE_GALLERY.steps)if(e.x+e.w>ledge.x&&e.x<ledge.x+ledge.w)surface=Math.min(surface,ledge.y);
      }
      e.y=Math.min(surface-e.h,e.y+125*dt);
    }else e.y=Math.max(e.baseY,e.y-145*dt);
  }
  function updateNearbyPatrols(s,dt){
    // At most one adjoining chunk is visible in a one-screen viewport.
    const room=s.p.x+s.p.w/2<W/2?westRoom[s.room]:eastRoom[s.room];
    if(room===undefined)return;
    const local=stripRoom(s,room);
    for(const e of local.enemies){
      if(e.kind!=='beetle'&&e.kind!=='jelly'&&e.kind!=='skimmer')continue;
      e.t+=dt;e.hitTimer=Math.max(0,(e.hitTimer||0)-dt);
      if(e.stunUntil>s.t){e.phase='stunned';continue;}
      if(e.kind==='skimmer')moveSkimmer(e,dt,room,e.baseX,local.repeater);
      else movePatrol(e,dt);
    }
  }
  function updateEnemies(s,dt){
    updateNearbyPatrols(s,dt);
    for(const e of s.enemies){
      e.t+=dt;e.hitTimer=Math.max(0,(e.hitTimer||0)-dt);
      if(e.kind==='bellback'){
        updateBellback(s,e,dt);
        if(e.phase==='rush'&&overlap(s.p,e)&&damage(s))return true;
        continue;
      }
      if(e.stunUntil>s.t){e.phase='stunned';continue;}
      movePatrol(e,dt);
      if(e.kind==='jelly'&&Math.floor((e.t-dt)/2.8)!==Math.floor(e.t/2.8))fireJellyBolt(s,e);
      if(e.kind==='skimmer')moveSkimmer(e,dt,s.room,s.p.x,s.repeater);
      if(e.kind==='drone'){
        e.phase='chase';
        const target=s.repeater||s.p;
        const dx=target.x-e.x,dy=target.y-e.y,n=Math.hypot(dx,dy)||1,ox=e.x,oy=e.y;
        e.x+=dx/n*21*dt;if(solids(s).some(b=>overlap(e,b)))e.x=ox;
        e.y+=dy/n*21*dt;if(solids(s).some(b=>overlap(e,b)))e.y=oy;
      }
      if(e.kind==='turret'){
        const cycle=e.t%2.4;e.phase=cycle>1.7?'tell':'idle';
        if(Math.floor((e.t-dt)/2.4)!==Math.floor(e.t/2.4))enemyShot(s,e,-1,0,85);
      }
      if(e.kind==='ceiling-turret'){
        const cycle=e.t%2.8;e.fireTell=cycle>=2.1;e.phase=e.fireTell?'tell':'idle';
        if(Math.floor((e.t-dt)/2.8)!==Math.floor(e.t/2.8))enemyShot(s,{x:e.x+e.w/2-2.5,y:e.y+e.h,w:0,h:0},0,1,92);
      }
      if(e.kind==='boss'&&updateGuardian(s,e,dt))return true;
      if(e.kind==='crusher'){
        const cycle=e.t%7.8,previous=(e.t-dt)%7.8;
        e.fireTell=cycle>=1.3&&cycle<1.9;
        if(cycle<2.3||cycle>=6.5){
          e.phase='idle';e.x+=Math.max(-70*dt,Math.min(70*dt,232-e.x));
          e.face=s.p.x+s.p.w/2<e.x+e.w/2?-1:1;
        }else if(cycle<3){
          // Commit the direction before the ram drops its nose.
          e.phase='tell';
        }else{
          const stop=e.face<0?12:W-e.w-12,atWall=e.x===stop;
          e.x+=Math.max(-315*dt,Math.min(315*dt,stop-e.x));
          e.phase=e.x===stop?'stunned':'attack';
          if(!atWall&&e.phase==='stunned')s.events.push({type:'impact',material:'metal',x:e.face<0?e.x:e.x+e.w,y:FLOOR-10,dx:e.face,dy:0,ram:true});
        }
        e.h=e.phase==='attack'?16:44;e.y=FLOOR-e.h;
        if(previous<1.9&&cycle>=1.9)enemyShot(s,{...e,y:158,h:20},e.face,0,100);
      }
      if(e.kind==='warden'){
        const cycle=e.t%4.8,previous=(e.t-dt)%4.8;
        e.enraged=e.hp<=10;e.volley=cycle<3.2?'low':'high';
        if(cycle<previous)e.interrupted=false;
        e.fireTell=cycle>=1.2&&cycle<1.9||!e.interrupted&&cycle>=3.2&&cycle<3.8;
        e.phase=e.fireTell?'tell':cycle>=1.9&&cycle<2.25||cycle>=3.8&&cycle<4.15?'attack':'idle';
        e.venting=!e.interrupted&&cycle>=2.25&&cycle<3.2;
        if(previous<1.9&&cycle>=1.9)enemyShot(s,{...e,y:160,h:20},-1,0,112);
        if(!e.interrupted&&previous<3.8&&cycle>=3.8)enemyShot(s,{...e,y:134,h:20},-1,0,100);
        if(e.enraged&&!e.interrupted&&previous<4.0&&cycle>=4.0)enemyShot(s,{...e,y:134,h:20},-1,0,112);
      }
      if(overlap(s.p,e)&&damage(s))return true;
    }
    return false;
  }
  function resolveShots(s,playerState){
    const blocks=solids(s);
    function burst(shot,target){
      if(!shot.shockwave)return;
      const x=shot.x+shot.w/2,y=shot.y+shot.h/2,radius=26;
      s.events.push({type:'shockwave',x,y,radius,pilot:false});
      for(const e of s.enemies)if(e!==target&&e.kind!=='boss'&&e.kind!=='crusher'&&e.kind!=='warden'&&e.kind!=='bellback'&&e.hp>0&&Math.hypot(e.x+e.w/2-x,e.y+e.h/2-y)<=radius){
        e.hp-=2;e.hitTimer=0.12;s.events.push({type:'hit',x:e.x+e.w/2,y:e.y+e.h/2,damage:2,kind:e.kind,material:e.kind==='jelly'?'organic':'metal',charged:true,splash:true,pilot:false});
      }
    }
    for(const shot of s.shots){
      if(s.room===27&&!shot.enemy&&overlap(shot,SOUNDING.bell)){shot.life=0;ringBell(s,!!shot.charged);continue;}
      if(s.arc&&overlap(shot,YARD.coupler)){
        shot.life=0;
        if(shot.arc&&shot.lured){
          s.flags.yardCoupler=true;s.arc=null;
          const x=YARD.coupler.x+8,y=YARD.coupler.y+12;
          s.events.push({type:'yard-break',x,y},{type:'upgrade',id:'yard-coupler',x,y});
          say(s,'Coupler blown. The right shutter just lifted.',6);
        }else impact(s,shot,'metal');
        continue;
      }
      const surface=shot.life>0?blocks.find(b=>overlap(shot,b)):null;
      if(surface){
        shot.life=0;
        const strikeX=shot.x+shot.w/2;
        if(shot.conductive&&s.room===1&&!s.flags.drained&&surface.y===FLOOR&&strikeX>=APPROACH_PUDDLE.left&&strikeX<=APPROACH_PUDDLE.right){
          if(!s.puddle){s.puddle={x:strikeX,age:0};s.events.push({type:'puddle-charge',x:strikeX,y:FLOOR});}
          continue;
        }
        impact(s,shot,surface.metal||isInterior(s.room)?'metal':'masonry');
        burst(shot);
      }
      if(shot.life<=0)continue;
      if(shot.enemy){if(overlap(shot,s.p)){shot.life=0;if(damage(playerState))return true;}}
      else for(const e of s.enemies){
        const relayContact=e.kind==='boss'&&overlap(shot,e.relay);
        if(e.hp<=0||!relayContact&&!overlap(shot,e))continue;
        shot.life=0;
        const x=shot.x+shot.w/2,y=shot.y+shot.h/2,dx=Math.sign(shot.vx),dy=Math.sign(shot.vy);
        if(e.kind==='bellback'||e.kind==='boss'&&!(relayContact&&e.relayOpen)){
          impact(s,shot,'metal',true);
          burst(shot,e);break;
        }
        if((e.kind==='crusher'||e.kind==='warden')&&!hitOptionalBoss(s,e,shot)){burst(shot,e);break;}
        e.hp-=shot.damage||1;e.hitTimer=0.12;
        s.events.push({type:'hit',x,y,dx,dy,damage:shot.damage||1,kind:e.kind,material:e.kind==='jelly'?'organic':'metal',charged:!!shot.charged,pilot:!!shot.pilot});
        burst(shot,e);break;
      }
    }
    for(const e of s.enemies)if(e.hp<=0){
      if(e.id&&!s.defeated.includes(e.id))s.defeated.push(e.id);
      s.events.push({type:'destroy',x:e.x+e.w/2,y:e.y+e.h/2,kind:e.kind,material:e.kind==='jelly'?'organic':'metal',size:Math.max(e.w,e.h)});
      if(e.kind!=='boss')s.pickups.push({id:'repair-'+(e.id||s.t),kind:'repair',room:s.room,x:e.x+e.w/2-4,y:e.kind==='ceiling-turret'?FLOOR-8:e.y+e.h/2-4,w:8,h:8,amount:1,life:14});
      if(e.kind==='boss'){s.flags.boss=true;s.won=true;say(s,'RELAY RESTORED. Press E to keep exploring.',12);s.events.push({type:'win'});}
      if(e.kind==='crusher'){
        s.flags.depotClear=true;s.events.push({type:'upgrade'});
        if(s===playerState){activateBeacon(s,9);say(s,'CRUSHER SILENCED. Depot beacon secured. The Coil Chamber hatch is open.',9);}
        else say(s,'CRUSHER SILENCED. The depot beacon and cyan hatch are open.',8);
      }
      if(e.kind==='warden'){s.flags.wardenClear=true;s.events.push({type:'upgrade'});say(s,'CONDENSER WARDEN silent. Cooling Jacket console unlocked on the right.',8);}
    }
    // Upward aiming can put a real muzzle above the original fixed HUD line.
    // Retain that shot through the camera's upper margin, then cull it off-world.
    const upperBound=s.room===22?-200:-96;
    s.enemies=s.enemies.filter(e=>e.hp>0);s.shots=s.shots.filter(q=>q.life>0&&q.x>-20&&q.x<404&&q.y>upperBound&&q.y<216);
    if(s.room===6&&!s.flags.accessClear&&s.enemies.length===0){s.flags.accessClear=true;s.events.push({type:'upgrade'});say(s,'Service Access clear. The upper-right door leads to Pump Control.',7);}
  }
  function advanceShot(shot,dt){
    shot.x+=shot.vx*dt;shot.y+=shot.vy*dt;shot.life-=dt;
  }
  function updateShots(s,dt){
    const strip=ROUTE_STRIPS.find(rooms=>rooms.includes(s.room));
    if(!strip){
      for(const shot of s.shots)advanceShot(shot,dt);
      resolveShots(s,s);return;
    }
    // Group after moving every shot exactly once, even when the rover changes
    // chunks or a new muzzle starts on the far side of a seam.
    const batches=new Map([[s.room,[]]]);
    const shotsFor=room=>{
      if(!batches.has(room))batches.set(room,[]);
      return batches.get(room);
    };
    for(const room of strip){
      const resident=room===s.room?s:s.stripRooms?.[room];
      if(!resident?.shots.length)continue;
      shotsFor(room);
      for(const shot of resident.shots){
        advanceShot(shot,dt);
        if(shot.life<=0)continue;
        const center=shot.x+shot.w/2;
        const dir=center<0?-1:center>=W?1:0;
        const next=dir<0?westRoom[room]:dir>0?eastRoom[room]:undefined;
        if(next!==undefined){
          if(!passageOpen(s,room,next))continue;
          shot.x-=dir*W;
          shotsFor(next).push(shot);
        }else shotsFor(room).push(shot);
      }
    }
    const activeIndex=strip.indexOf(s.room);
    for(const [room,shots] of batches){
      const resident=stripRoom(s,room);
      resident.shots=shots;
      const offset=(strip.indexOf(room)-activeIndex)*W;
      // Collision uses the projectile's room, including its live targets and
      // machinery. Damage always acts on the actual pilot/rover and checkpoint.
      const view=room===s.room?s:{...s,...resident,room,p:{...s.p,x:s.p.x-offset},events:[]};
      if(resolveShots(view,s))return;
      if(view===s)continue;
      resident.enemies=view.enemies;resident.shots=view.shots;
      resident.bellFlash=view.bellFlash;resident.arc=view.arc;resident.puddle=view.puddle;
      for(const event of view.events){
        if(Number.isFinite(event.x))event.x+=offset;
        s.events.push(event);
        if(event.type==='message'){s.message=view.message;s.messageTime=view.messageTime;}
      }
    }
  }
  function updateCollectibles(s,dt){
    if(s.mode==='rover')for(const signal of SIGNALS)if(signal.room===s.room&&!s.signals.includes(signal.id)&&overlap(s.p,signal)){
      s.signals.push(signal.id);s.events.push({type:'signal',x:signal.x+signal.w/2,y:signal.y+signal.h/2,id:signal.id,count:s.signals.length});
      say(s,'SIGNAL '+s.signals.length+'/3: '+signal.text,7);
    }
    const key=s.mode==='rover'?'rover':'pilot',max=key==='rover'?maxHealth(s):4;
    for(const item of s.pickups){
      item.life-=dt;
      if(item.room===s.room&&s.hp[key]<max&&overlap(s.p,item)){
        const restored=Math.min(item.amount,max-s.hp[key]);s.hp[key]+=restored;item.life=0;
        s.events.push({type:'repair',x:item.x+item.w/2,y:item.y+item.h/2,amount:restored});
      }
    }
    s.pickups=s.pickups.filter(item=>item.life>0);
  }
  // Return to the actual branch mouth. The climbing exits also enforce the
  // wheel height at the lip, including when approaching from below a ledge.
  const westExits={
    3:{to:0,x:W-ROVER_W-4,y:56-ROVER_H},4:{to:3,x:W-ROVER_W-4,y:104-ROVER_H},
    5:{to:4,x:W-ROVER_W-4,y:96-ROVER_H},
    12:{to:11,x:W-ROVER_W-4,y:112-ROVER_H},14:{to:4},
    17:{to:16,x:W-ROVER_W-4,y:108-ROVER_H},20:{to:2}
  };
  const eastExits={
    0:{to:3,height:60,hint:'The upper route needs magnetic wheels. Explore the lower works.'},
    3:{to:4,height:108},4:{to:5,height:100},
    11:{to:12,height:116,hint:'Climb the striped wall to the upper condenser exit.'},
    16:{to:17,height:112,hint:'Use magnetic wheels on the striped trunk to reach Glassroot Span.'},
    19:{to:12,hint:'Restore the Canopy relay to power the bridge lift.'},
    25:{to:31,hint:'Power the freight lift at Night Exchange.'}
  };
  function useEdgeExit(s,dir){
    const west=dir<0,p=s.p,exit=(west?westExits:eastExits)[s.room];
    p.x=west?0:W-p.w;
    if(s.mode!=='rover'){
      if(!west)say(s,'Bring your rover to cross into the next room.');
      return false;
    }
    if(!exit)return false;
    if(!passageOpen(s,s.room,exit.to)||(exit.height!==undefined&&p.y+p.h>exit.height)){
      if(exit.hint&&(s.message!==exit.hint||s.messageTime<=0))say(s,exit.hint,3);
      return false;
    }
    if(passage(s.room,exit.to).style==='lift'){
      const entrance=entranceAt(s);
      return entrance?.action==='lift'&&entrance.to===exit.to&&boardLift(s,entrance.to);
    }
    enterRoom(s,exit.to,exit.x??8,exit.y??GROUND_Y);
    return true;
  }
  function sideTransitions(s,dx){
    const p=s.p;
    if(p.y>202){
      if(s.room===8){
        // A missed jump returns to the bank of departure. The pilot's rover
        // stays parked, and the carriage keeps any travel already completed.
        const west=s.parked?s.parked.x+s.parked.w/2<W/2:s.oreWest;
        s.p=actor(s.mode,west?49:W-49-p.w,FLOOR-p.h);
        s.p.face=s.p.aimX=west?1:-1;s.p.inv=.8;
        say(s,'Pit winch recovered you at the loading rail.',3);return true;
      }
      if(s.mode==='rover'&&s.room===0){
        const x=Math.max(212,Math.min(292-p.w,p.x)),fall=p.vy,heading=p.face;
        enterRoom(s,1,x,0);s.p.vy=fall;s.p.face=s.p.aimX=heading;return true;
      }
      if(s.room===12||s.room===17||s.room===24){s.deaths++;recover(s);s.events.push({type:'death'});return true;}
      recover(s);return true;
    }
    if(s.room===8&&p.grounded){
      if(p.x+p.w<=ORE_GALLERY.gap.x)s.oreWest=true;
      else if(p.x>=ORE_GALLERY.gap.x+ORE_GALLERY.gap.w)s.oreWest=false;
    }
    const cx=p.x+p.w/2;
    const west=westRoom[s.room],east=eastRoom[s.room];
    if(s.mode==='rover'&&west!==undefined&&cx<0){
      if(passageOpen(s,s.room,west)){crossStrip(s,west,-1);return false;}
      p.x=0;
    }
    if(s.mode==='rover'&&east!==undefined&&cx>W){
      if(passageOpen(s,s.room,east)){crossStrip(s,east,1);return false;}
      p.x=W-p.w;
    }
    // The rover straddles both chunks at a continuous edge. Other exits use
    // the near bumper so gates and ledges are usable from solid ground.
    if(p.x<0&&(west===undefined||s.mode!=='rover'))return useEdgeExit(s,-1);
    if(p.x+p.w>W&&(east===undefined||s.mode!=='rover'))return useEdgeExit(s,1);
    if(s.room===1&&!s.flags.drained&&p.x+p.w>=333&&dx>0)say(s,'Pump gate locked. Restore power through the cyan hatch.',2);
    return false;
  }
  function step(s,input={},dt=1/60){
    dt=Math.max(0,Math.min(dt,1/30));s.events=[];
    if(input.pausePressed)s.paused=!s.paused;
    if(input.mapPressed)s.map=!s.map;
    if(input.recoverPressed){recover(s);return s;}
    if(s.won){
      if(input.interactPressed){s.won=false;say(s,'Relay restored. The depot, switchyard and bell line are open for exploration.',8);}
      return s;
    }
    if(s.paused||s.map)return s;
    s.t+=dt;s.messageTime=Math.max(0,s.messageTime-dt);
    s.shootCooldown=s.shootCooldown<=dt+1e-9?0:s.shootCooldown-dt;
    s.bellFlash=Math.max(0,s.bellFlash-dt);
    updateOreTransfer(s,dt);
    updateReceiver(s,dt);
    const p=s.p;p.inv=Math.max(0,p.inv-dt);
    if(p.stunUntil>s.t)input={};
    const dx=(input.right?1:0)-(input.left?1:0),dy=(input.down?1:0)-(input.up?1:0);
    if(s.mode==='vault'){
      const n=Math.hypot(dx,dy)||1;p.vx=dx/n*75;p.vy=dy/n*75;
      if(!input.fire&&(dx||dy)){
        p.aimX=dx;p.aimY=dx?0:dy;
        if(dx)p.face=dx;
      }
      shift(s,'x',p.vx*dt,solids(s));shift(s,'y',p.vy*dt,solids(s));
    }else{
      let hoist,previousHoist;
      if(s.room===31){
        previousHoist=freightHoist(s.t-dt);
        hoist=freightHoist(s.t);
        carryFreight(s,previousHoist,hoist);
      }
      const feetBeforeMove=p.y+p.h;
      if(dx)p.face=dx;
      if(s.mode==='rover'){p.aimX=input.up?0:p.face;p.aimY=input.up?-1:0;}
      const speed=s.mode==='rover'?105:69,accel=s.mode==='rover'?650:900,target=dx*speed;
      p.kickTime=Math.max(0,(p.kickTime||0)-dt);
      if(p.kickTime===0)p.vx+=Math.max(-accel*dt,Math.min(accel*dt,target-p.vx));
      p.coyote=p.grounded?0.09:Math.max(0,p.coyote-dt);p.jumpBuffer=input.jumpPressed?0.11:Math.max(0,p.jumpBuffer-dt);
      const terrain=solids(s);
      const wall=terrain.find(b=>b.metal&&b.h>50&&p.y+p.h>b.y&&p.y<b.y+b.h&&(Math.abs(p.x+p.w-b.x)<4||Math.abs(p.x-b.x-b.w)<4));
      const onBelt=s.room===8&&p.grounded&&ORE_GALLERY.belts.some(b=>
        Math.abs(feetBeforeMove-b.y)<.01&&p.x+p.w>b.x&&p.x<b.x+b.w);
      const wasClimbing=p.climbing;
      p.climbing=s.mode==='rover'&&s.flags.magnet&&!!input.up&&!!wall&&p.kickTime===0;
      p.wallSide=wall?(wall.x+wall.w/2>p.x+p.w/2?1:-1):0;
      if(wasClimbing&&wall&&input.jumpPressed&&s.mode==='rover'&&s.flags.magnet){
        // Preserve the launch even when the player is still holding into the wall.
        p.climbing=false;p.face=-p.wallSide;p.vx=p.face*200;p.vy=-255;p.kickTime=.28;
        p.jumpBuffer=0;p.coyote=0;p.grounded=false;
        s.events.push({type:'jump',magnetic:true,x:p.wallSide>0?p.x+p.w:p.x,y:p.y+p.h/2});
      }else if(p.jumpBuffer>0&&p.coyote>0){
        p.vy=-245;p.jumpBuffer=0;p.coyote=0;p.grounded=false;s.events.push({type:'jump',x:p.x+p.w/2,y:p.y+p.h});
      }
      p.vy=p.climbing?-78:Math.min(360,p.vy+850*dt);
      p.grounded=false;
      shift(s,'x',(p.vx+(onBelt&&p.vy>=0?16:0))*dt,terrain);
      shift(s,'y',p.vy*dt,terrain);
      // The open sling can be boarded from below. Catch descending wheels or boots,
      // including when the hoist rises to meet an actor already in the air.
      if(hoist&&p.vy>=0&&p.x+p.w>hoist.x&&p.x<hoist.x+hoist.w&&
          feetBeforeMove<=Math.max(hoist.y,previousHoist.y)+0.001&&p.y+p.h>=hoist.y){
        p.y=hoist.y-p.h;p.vy=0;p.grounded=true;
      }
      if(sideTransitions(s,dx))return s;
      if(s.mode==='rover'&&BEACONS[s.room]&&near(p,BEACONS[s.room],35))activateBeacon(s,s.room);
      if(s.mode==='rover'&&s.room===2&&!s.flags.chassis&&overlap(p,CHASSIS)){
        s.flags.chassis=true;s.hp.rover=maxHealth(s);s.events.push({type:'health-upgrade'});say(s,'CHASSIS EXPANSION. Rover integrity increased to eight.',6);
      }
      if(s.mode==='rover'&&s.room===2&&s.flags.magnet&&!s.flags.drainCache&&overlap(p,DRAIN_CACHE)){
        s.flags.drainCache=true;s.hp.rover=maxHealth(s);
        s.events.push({type:'upgrade',id:'drain-cache',x:DRAIN_CACHE.x+6,y:DRAIN_CACHE.y+6});
        say(s,'SHIFT CACHE / hull repaired. Last entry: “It counted our test pulses.”',8);
      }
    }
    if(input.interactPressed){interact(s);return s;}
    updateRepeater(s,dt,input.repeaterPressed);
    updateKiln(s,dt);
    let chargeReleased=false;
    if(input.charge){s.charging=true;s.charge=Math.min(1,s.charge+dt);}
    else if(s.charging){
      chargeReleased=true;
      if(s.charge>=chargeTime(s)-1e-9)fire(s,true);else if(s.shootCooldown<=0)fire(s);
      s.charging=false;s.charge=0;
    }
    if(input.fire&&!input.charge&&!chargeReleased&&s.shootCooldown<=0)fire(s);
    updatePuddle(s,dt);
    if(updateEnemies(s,dt))return s;
    updateShots(s,dt);updateCollectibles(s,dt);return s;
  }
  function objective(s){
    if(s.won)return 'Relay restored. Main route complete.';
    if(s.room===8){
      if(oreCart(s).docked)return s.mode==='pilot'?'Carriage locked. Return to the rover':'Cross the carriage. Sluice Mouth west / Rustlung Depot east';
      if(s.flags.oreDispatched)return 'Carriage in transit. Wait for the deck to lock';
      return s.mode==='pilot'?'Climb the grated steps to the dispatch lever':'Park on either bank. The pilot operates the overhead dispatch booth';
    }
    if(s.mode==='vault'){
      if(s.room===21)return s.flags.repeater?'Return to your rover through the lower-left hatch':'Take the signal repeater from the northeast rack';
      if(s.room===10)return s.flags.pulseCoil?'Return through lower-left hatch':s.coilSequence===3?'Collect Pulse Coil at central console':'Trace the cables | '+s.coilSequence+'/3 latched | Replay at the central console';
      if(s.room===7)return s.flags.drained?'Return through lower-left door':'Use the upper-right pump console';
      return s.flags.drained?'Return to lower-left hatch':s.flags.accessClear?'Use upper-right door':'Clear Service Access, then use upper-right door';
    }
    if(s.mode==='pilot'){
      if(s.room===0&&s.flags.dockAnswered&&s.p.x>=336&&s.p.y+s.p.h>160)return s.flags.dockRecorder?'Return through the left grate':'Check the tape deck on the right';
      const hatch=pilotHatches[s.room];
      if(hatch&&passageOpen(s,s.room,hatch.to))return 'The hatch leads to '+NAMES[hatch.to]+'. Your rover is parked outside';
      return 'Return to your parked rover';
    }
    if(s.room===30)return 'Bell line west to Listening Cut. Service Dock east';
    if(s.room===26)return 'Test a shot under the overhead rail. Bell Foundry is west';
    if(s.room===27)return s.flags.bellWall?'Follow the breach into Sounding Well':'Ring the bronze gong. A bellback runs past the sound';
    if(s.room===28)return s.flags.echoLens?'Follow the bell line east to Service Dock':'Fit the Echo Lens at the well';
    if(s.room===20)return s.flags.repeater?'Take the right track to Shunt Viaduct':'Park beside the Dispatch hatch and enter on foot';
    if(s.room===22)return 'Arc Kiln east along the track. Climb the magnetic pier to the sluice above';
    if(s.room===23)return s.flags.yardCoupler?'Coupler blown. Take the right shutter':s.flags.repeater?'Drop repeater [Q] under the striped coupler, then drive clear':'Recover the repeater from Dispatch Booth to the west';
    if(s.room===24)return 'Draw the skimmer with [Q] and jump the broken span';
    if(s.room===25)return s.flags.yardPower?'Take the east lift up to Freight Landing':'Throw the Night Exchange lever';
    if(s.room===29)return 'Cross the inspection bridge or take the lower basin. The east bank has a bulkhead to the yard';
    if(s.room===9)return s.flags.depotClear?'Coil Chamber through the pilot hatch. Freight Landing east':'Pass through to Freight Landing, or silence the Crusher to open the pilot hatch';
    if(s.room===31)return 'Hull service on the balcony / Night Exchange below / Mossworks east';
    if(s.room===11)return 'Freight Landing west. Climb striped steel [UP] for the condenser ledge';
    if(s.room===12)return 'Orchard lift on the west bank. Coolant Heart across the gap [SPACE]';
    if(s.room===13)return s.flags.cooling?'Cooling Jacket fitted. Return left across the broken span':s.flags.wardenClear?'Install Cooling Jacket at the right console':'Silence the Condenser Warden; read low and high volley tells';
    if(s.room===4)return 'Canopy lift on the ledge. Relay Crown is east';
    if(s.room===14)return 'Jump the low root [SPACE]; Lantern Shaft right, Upper Gantry left';
    if(s.room===15)return s.defeated.includes('lantern-turret')?'Lantern shutter open. Bramble Riser right':'Aim UP beneath the ceiling clamp and fire; watch its downward tell';
    if(s.room===16)return 'Climb striped steel [UP] and crest right to Glassroot Span';
    if(s.room===17)return 'Jump the break or drop to the root below. Thornwatch east, Bramble Riser west';
    if(s.room===18)return 'Clear the ground patrol and both ceiling clamps to open the orchard shutter';
    if(s.room===19)return s.flags.canopyRelay?'East lift descends to Condenser Bridge':'Use the Canopy relay after clearing its combat interlocks';
    if(s.room===2)return 'Switchyard below / Magnetic Rise above / Sluice Mouth east';
    if(s.room===3)return 'Dock west / Drain Channel below / Upper Gantry east';
    if(s.room===1)return s.flags.drained?'Follow the water main east to Drain Channel':'Park at the Service Access hatch and enter on foot to reach the pumps';
    if(s.room===0)return s.flags.magnet?'West to the bell line. East across the shaft and up to Magnetic Rise':'West to the bell line. The open shaft east of the loading block drops to the pumps';
    if(s.flags.boss)return 'Relay restored. Explore for signal caches and chassis upgrades';
    if(s.room===5)return 'Climb the steel; fire UP into the open Crown relay';
    return 'Climb striped steel [UP] and follow the upper route';
  }
  function serialize(s){return{version:VERSION,flags:{...s.flags},oreElapsed:s.oreElapsed,coilSequence:s.coilSequence,checkpoint:s.checkpoint,visited:s.visited.slice(),defeated:s.defeated.slice(),signals:s.signals.slice(),signalRhythm:s.signalRhythm.slice(),deaths:s.deaths};}
  // Most linked rooms meet at the east and west edges. Special mounts use the
  // actual door, gap or high ledge instead. Gravity drops have no return door.
  const echoDoors={
    '29:22':SPILLWAY[29],'22:29':SPILLWAY[22],
    '0:1':{x:252,y:179},'2:3':DRAIN_LIFT,'3:2':RISE_LIFT,'0:3':{x:365,y:51},
    '1:6':HATCH,'6:1':DOOR,'6:7':INNER_DOOR,'7:6':DOOR,
    '9:10':DEPOT_HATCH,'10:9':DOOR,
    '4:14':CANOPY_GATE,'14:4':{x:21,y:171},'19:12':{x:363,y:171},'12:19':CANOPY_MOSS_GATE,
    '2:20':YARD.entry,'20:2':{x:21,y:171},'20:21':YARD.hatch,'21:20':DOOR,
    '25:31':{x:363,y:171},'31:25':YARD.returnGate,
    '3:4':{x:366,y:97},'4:5':{x:366,y:89},'11:12':{x:366,y:105},'16:17':{x:366,y:101}
  };
  function exitPoint(from,to){
    const route=passage(from,to);
    if(!route)return null;
    const door=echoDoors[from+':'+to];
    if(door)return {x:door.x+(door.w||0)/2,y:door.y+(door.h||0)/2};
    return {x:route.a===from?W-6:6,y:FLOOR-12};
  }
  function echoTargets(s){
    if(!s.flags.echoLens)return [];
    const targets=[];
    const mark=(box,kind,to)=>{
      const point={kind,x:box.x+(box.w||0)/2,y:box.y+(box.h||0)/2};
      if(to!==undefined)point.to=to;
      targets.push(point);
    };
    for(const {a,b} of ROOM_LINKS){
      if(s.room!==a&&s.room!==b)continue;
      const to=s.room===a?b:a;
      if(s.visited.includes(to))continue;
      const door=exitPoint(s.room,to);
      if(door)mark(door,'gate',to);
    }
    for(const item of SIGNALS)if(item.room===s.room&&!s.signals.includes(item.id))mark(item,'cache');
    if(s.room===0&&!s.flags.dockRecorder)mark(DOCK_RECORDER,'cache');
    if(s.room===2){
      if(!s.flags.chassis)mark(CHASSIS,'cache');
      if(!s.flags.drainCache)mark(DRAIN_CACHE,'cache');
    }
    if(s.room===21&&!s.flags.repeater)mark(YARD.rack,'cache');
    return targets;
  }
  function restore(data){
    if(!data||data.version!==VERSION||!data.flags||typeof data.flags!=='object')return null;
    const names=['magnet','drained','boss','chassis','accessClear'];
    if(names.some(k=>typeof data.flags[k]!=='boolean')||!Object.hasOwn(CHECKPOINTS,data.checkpoint))return null;
    const optional=['depotClear','pulseCoil','wardenClear','cooling','canopyRelay','dockAnswered','dockRecorder','drainCache','repeater','yardCoupler','yardPower','bellWall','echoLens','oreDispatched'];
    if(optional.some(k=>data.flags[k]!==undefined&&typeof data.flags[k]!=='boolean'))return null;
    if(data.flags.magnet!==data.flags.drained||data.flags.boss&&!data.flags.magnet)return null;
    const s=createGame();for(const name of names)s.flags[name]=data.flags[name];
    for(const name of optional)s.flags[name]=data.flags[name]===true;
    if(s.flags.oreDispatched)s.oreElapsed=Number.isFinite(data.oreElapsed)?Math.max(0,Math.min(ORE_GALLERY.travelTime,data.oreElapsed)):ORE_GALLERY.travelTime;
    if(s.flags.repeater&&!s.flags.drained||s.flags.yardCoupler&&!s.flags.repeater||s.flags.yardPower&&!s.flags.yardCoupler)return null;
    if(s.flags.echoLens&&!s.flags.bellWall)return null;
    if(s.flags.dockRecorder&&!s.flags.dockAnswered||s.flags.dockAnswered&&!s.flags.drained)return null;
    const rhythm=data.signalRhythm;
    if(s.flags.dockAnswered&&Array.isArray(rhythm)&&rhythm.length>=2&&rhythm.length<=3&&rhythm[0]===0&&
      rhythm.slice(1).every((v,i)=>Number.isFinite(v)&&v-rhythm[i]>=0.12&&v-rhythm[i]<=RECEIVER_QUIET+0.001))s.signalRhythm=rhythm.slice();
    s.coilSequence=Number.isInteger(data.coilSequence)&&data.coilSequence>=0&&data.coilSequence<=3?data.coilSequence:0;
    if(s.flags.pulseCoil)s.coilSequence=3;
    s.checkpoint=data.checkpoint;
    s.visited=Array.isArray(data.visited)?[...new Set(data.visited.filter(n=>Number.isInteger(n)&&n>=0&&n<ROOM_COUNT))]:[0];
    if(!s.visited.includes(0))s.visited.unshift(0);
    const enemyIds=['dock-beetle','approach-beetle','approach-jelly','gantry-beetle','gantry-jelly','guardian','access-beetle','access-turret','gallery-skimmer','depot-crusher','bypass-beetle','bypass-jelly','bridge-skimmer','coolant-warden','canopy-beetle','viaduct-beetle','counterweight-skimmer','sluice-beetle',...CANOPY_RELAY_REQUIRED];
    s.defeated=Array.isArray(data.defeated)?[...new Set(data.defeated.filter(id=>enemyIds.includes(id)))]:[];
    if(s.flags.canopyRelay&&(!s.flags.magnet||!s.flags.drained||!canopyReady(s)))return null;
    s.signals=Array.isArray(data.signals)?[...new Set(data.signals.filter(id=>SIGNALS.some(signal=>signal.id===id)))]:[];
    s.deaths=Number.isInteger(data.deaths)&&data.deaths>=0?data.deaths:0;
    recover(s);s.events=[];return s;
  }
  return{WORLD_ROOMS,ZONES,ROUTE_STRIPS,passage,passageOpen,entranceAt,exitPoint,previewRoom,DRAIN_LIFT,RISE_LIFT,SOUNDING,echoTargets,YARD,FREIGHT_DOCK,FREIGHT_SERVICE,freightHoist,DOCK_RECEIVER,DOCK_GRATE,DOCK_RECORDER,DEFAULT_SIGNAL_RHYTHM,APPROACH_PUDDLE,
    DOCK_GANGWAY,SPAN_ROOTS,PUMP_HOUSINGS,ORE_GALLERY,oreCart,
    DRAIN_CACHE,coilPulse,W,H,FLOOR,VERSION,ROVER_W,ROVER_H,GROUND_Y,ROVER_MUZZLE_X,ROVER_MUZZLE_HEIGHT,NAMES,ROOM_COUNT,ROOM_LINKS,isInterior,HATCH,CONSOLE,DOOR,INNER_DOOR,CHASSIS,DEPOT_GATE,DEPOT_HATCH,COIL_NODES,COIL_CONSOLE,MOSS_GATE,COOLING_CONSOLE,CONDENSER_GAP,CANOPY_GATE,CANOPY_MOSS_GATE,CANOPY_RELAY,CANOPY_GAP,CANOPY_RELAY_REQUIRED,canopyReady,SIGNALS,BEACONS,VAULT_WALLS,overlap,near,muzzle,chargeTime,cancelCharge,createGame,step,solids,interact,recover,damage,objective,enterRoom,maxHealth,serialize,restore};
});
