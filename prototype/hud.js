/* Instruments display actual game state. No cosmetic energy resource or invented weapons. */
(function(root){
  'use strict';
  const ink='#09131f',edge='#7897b1',white='#e6eef2';
  const face='Consolas, "Courier New", monospace';
  // Cartographic positions and abbreviated names. Core owns the connections and directions.
  const rows=[
    [20,22,23,24,25,14,15,16,17,18,19],
    [null,21,null,0,3,4,5],
    [26,27,28,1,2],
    [null,null,6,7,null,8,9],
    [null,null,null,null,null,null,10,null,11,12,13]
  ];
  const shortNames=['DOCK','APPROACH','DRAIN','RISE','GANTRY','CROWN','ACCESS','PUMPS',
    'CONVEYOR','DEPOT','COILS','MOSS','BRIDGE','HEART','CANOPY','LANTERN','BRAMBLE',
    'GLASSROOT','WATCH','ORCHARD','YARD','DISPATCH','VIADUCT','KILN','WEIGHTS','EXCHANGE','CUT','FOUNDRY','WELL'];
  const nodes=rows.flatMap((row,y)=>row.flatMap((id,x)=>id===null?[]:[{id,x,y,label:shortNames[id]}]));
  const nodeById=new Map(nodes.map(node=>[node.id,node]));
  function model(s,C){
    const rover=s.mode==='rover',max=rover?(s.flags.chassis?8:6):4;
    return{health:Math.max(0,Math.min(max,s.hp[rover?'rover':'pilot'])),max,
      charge:Math.max(0,Math.min(1,(s.charge||0)/(C.chargeTime?C.chargeTime(s):.6))),
      ready:(s.charge||0)>=(C.chargeTime?C.chargeTime(s):.6),rover,room:s.room,
      visited:new Set(s.visited||[s.room]),count:C.ROOM_COUNT||C.NAMES.length,
      equipment:[true,!!s.flags.magnet,!!s.flags.chassis,!!s.flags.pulseCoil]};
  }
  function helpers(c){return{
    r(x,y,w,h,color){c.fillStyle=color;c.fillRect(Math.round(x),Math.round(y),w,h);},
    t(str,x,y,color=white,size=6){c.fillStyle=color;c.font=size+'px '+face;c.textBaseline='top';c.fillText(str,Math.round(x),Math.round(y));},
    line(x,y,x2,y2,color){c.strokeStyle=color;c.lineWidth=1;c.beginPath();c.moveTo(x+.5,y+.5);c.lineTo(x2+.5,y2+.5);c.stroke();}
  };}
  function frame(h,x,y,w,height){h.r(x,y,w,height,edge);h.r(x+1,y+1,w-2,height-2,ink);h.r(x+2,y+2,w-4,1,'#23364a');}
  function icon(h,id,x,y,active){
    const color=active?['#a9e5ff','#c5d6df','#efb953','#dca2fc'][id]:'#394b5d';
    frame(h,x,y,19,20);
    if(id===0){h.r(x+4,y+9,11,4,color);h.r(x+13,y+8,2,6,color);h.r(x+3,y+10,2,2,'#fff3c9');}
    if(id===1){h.r(x+4,y+6,3,9,color);h.r(x+12,y+6,3,9,color);h.r(x+7,y+12,5,4,color);h.r(x+4,y+5,3,3,active?'#d65c5d':color);h.r(x+12,y+5,3,3,active?'#63a8dd':color);}
    if(id===2){h.r(x+5,y+5,9,9,color);h.r(x+7,y+14,5,3,color);h.r(x+8,y+7,3,7,ink);h.r(x+6,y+9,7,3,ink);}
    if(id===3){h.r(x+7,y+4,5,2,color);h.r(x+4,y+7,3,7,color);h.r(x+12,y+7,3,7,color);h.r(x+7,y+15,5,2,color);h.r(x+8,y+8,3,6,active?'#f4d7ff':color);}
    if(!active){h.r(x+2,y+17,15,1,'#26384a');}else h.r(x+6,y+18,7,1,color);
  }
  function roomExits(C,room){
    const exits=[];
    for(const {a,b} of C.ROOM_LINKS){
      if(a!==room&&b!==room)continue;
      const to=a===room?b:a,passage=C.passage(room,to);
      if(passage)exits.push({to,passage,point:C.exitPoint(room,to)});
    }
    return exits.sort((a,b)=>a.point.x-b.point.x);
  }
  function roomFraction(s,C){
    return Math.max(0,Math.min(1,(s.p.x+s.p.w/2)/C.W));
  }
  function miniRoute(h,s,C){
    const strip=C.ROUTE_STRIPS.find(rooms=>rooms.includes(s.room))||[s.room];
    const x=315,width=62,step=width/strip.length,base=13;
    strip.forEach((room,index)=>{
      const left=x+index*step,current=room===s.room,seen=s.visited.includes(room);
      h.r(left,base-1,Math.max(1,Math.floor(step)-1),3,current?'#c99560':seen?'#6899ac':'#384e5b');
      for(const exit of roomExits(C,room)){
        if(strip.includes(exit.to))continue;
        const at=Math.round(left+Math.max(0,Math.min(1,exit.point.x/C.W))*(step-2));
        const sign=Math.sign(exit.passage.dy)||(exit.point.y<C.H/2?-1:1);
        h.line(at,base,at,base+sign*5,current?'#b3d6cd':'#506774');
        h.r(at-1,base+sign*5,3,2,current?'#b3d6cd':'#506774');
      }
      if(current){
        const at=left+1+roomFraction(s,C)*(step-3);
        h.r(at-2,base-2,5,5,'#382d24');h.r(at-1,base-1,3,3,'#ffe2a3');
      }
    });
  }
  function chartPoint(room){
    const n=nodeById.get(room);
    return [19+n.x*34.5,58+n.y*21];
  }
  function chartPath(a,b){
    const [ax,ay]=chartPoint(a),[bx,by]=chartPoint(b);
    // Long shortcuts use separate lanes around station names.
    if(a===2&&b===20)return [[ax,ay],[ax,ay-7],[3,ay-7],[3,by],[bx,by]];
    if(a===0&&b===26)return [[ax,ay],[ax-18,ay],[ax-18,ay+6],[bx,ay+6],[bx,by]];
    if(a===28&&b===0)return [[ax,ay],[ax,ay-9],[bx-7,ay-9],[bx-7,by]];
    if(a===19&&b===11)return [[ax,ay],[381,ay],[381,by+9],[bx,by+9],[bx,by]];
    if(ax===bx||ay===by)return [[ax,ay],[bx,by]];
    const mid=Math.round((ay+by)/2);
    return [[ax,ay],[ax,mid],[bx,mid],[bx,by]];
  }
  function arrow(h,x,y,dx,dy,color){
    h.line(x-3*dx-2*dy,y-3*dy+2*dx,x,y,color);
    h.line(x-3*dx+2*dy,y-3*dy-2*dx,x,y,color);
  }
  function oneWayMark(h,path,color){
    let length=0,segment;
    for(let i=1;i<path.length;i++){
      const [x,y]=path[i-1],[nx,ny]=path[i],span=Math.abs(nx-x)+Math.abs(ny-y);
      if(span>length){length=span;segment=[x,y,nx,ny];}
    }
    if(!segment)return;
    const [x,y,nx,ny]=segment;
    arrow(h,Math.round((x+nx)/2),Math.round((y+ny)/2),Math.sign(nx-x),Math.sign(ny-y),color);
  }
  function stationMark(h,x,y,foot,color){
    h.r(x,y,1,4,color);h.r(x+1,y,3,1,color);
    if(foot)h.r(x+3,y+1,1,3,color);
    else h.r(x+1,y+1,2,1,color);
  }
  function survey(h,s,C){
    const visited=new Set(s.visited),echoes=new Set(C.echoTargets(s).filter(t=>t.kind==='gate').map(t=>t.to));
    const links=C.ROOM_LINKS.slice().sort((l,r)=>Number(l.a===s.room||l.b===s.room)-Number(r.a===s.room||r.b===s.room));
    for(const {a,b} of links){
      if(!C.passage(a,b)||!nodeById.has(a)||!nodeById.has(b))continue;
      const active=(s.room===a||s.room===b)&&C.passage(s.room,s.room===a?b:a);
      const open=active&&C.passageOpen(s,s.room,active.to);
      const color=active?(open?'#dcad74':'#a76560'):visited.has(a)||visited.has(b)?'#547a88':'#2d424e';
      const path=chartPath(a,b);
      for(let i=1;i<path.length;i++)h.line(...path[i-1],...path[i],color);
      if(!C.passage(b,a))oneWayMark(h,path,active?'#ffce85':'#829293');
    }
    for(const n of nodes){
      const [x,y]=chartPoint(n.id),current=n.id===s.room,seen=visited.has(n.id),echo=echoes.has(n.id);
      const rim=current?'#ffd18d':seen?'#82b4c3':echo?'#a4e4cc':'#415967';
      h.r(x-14,y-5,29,11,rim);
      h.r(x-13,y-4,27,9,current?'#513e2d':seen?'#1b3541':'#13232e');
      const size=n.label.length>8?4.75:5.5;
      h.t(n.label,x-n.label.length*size*.3,y-3,current?'#ffe6b4':seen?'#d4e8e5':'#91a9b4',size);
      if(current)h.r(x-12+Math.round(24*roomFraction(s,C)),y+4,2,2,'#fff1bd');
      if(seen&&(C.isInterior(n.id)||C.BEACONS[n.id])){
        stationMark(h,x-12,y-8,C.isInterior(n.id),n.id===s.checkpoint?'#ffe0a4':'#9fc6be');
      }
    }
  }
  function exitLabel(exit){
    const p=exit.passage,side=p.dx<0?'WEST':'EAST';
    if(p.style==='scroll'||p.style==='ledge')return side+(p.style==='ledge'?' LEDGE':' TRACK');
    if(p.kind==='drop')return 'DROP SHAFT';
    if(p.style==='hatch')return p.dy?'HATCH '+(p.dy>0?'DOWN':'UP'):side+' DOOR';
    if(p.style==='lift')return p.dy>0?'DESCEND':p.dy<0?'ASCEND':'LIFT';
    return p.dy>0?'LOWER GATE':p.dy<0?'UPPER GATE':side+' GATE';
  }
  function controlText(value,controller){return controller?value.replace(/\[E\]/g,'[B]').replace(/\[Q\]/g,'[LB]').replace(/\[SPACE\]/g,'[A]').replace(/\bPress E\b/gi,'Press B').replace(/Hold Up/gi,'Hold D-pad Up'):value;}
  function draw(c,s,C,S,{controller=false,touch=false}={}){
    c.save();c.imageSmoothingEnabled=false;const h=helpers(c),m=model(s,C);

    h.r(0,0,384,25,'#101e26');h.r(0,24,384,1,'#67807e');
    h.r(0,0,2,24,'#d78363');
    h.r(4,2,29,20,'#192e36');
    if(S){
      c.save();c.beginPath();c.rect(5,3,27,18);c.clip();c.translate(18,20);c.scale(.49,.49);
      if(m.rover)S.drawRover(c,{x:-18,y:-22,w:36,h:22,face:1,vx:0,grounded:true},{parked:true});
      else S.drawPilot(c,{x:-5,y:-18,w:10,h:16,face:1,aimX:0,aimY:1},{vault:true,time:0});
      c.restore();
    }
    const lowHealth=m.health<=Math.ceil(m.max/3),takingHit=(s.p.inv||0)>.88;
    h.t(m.rover?'HULL':'SUIT',38,4,lowHealth?'#ffd29d':'#ede7d3',6);
    h.t('CHG',38,15,m.ready?'#b8f4df':'#8dafa9',5.5);
    const barX=59,barW=73;
    for(let i=0;i<m.max;i++){
      const x=Math.floor(barX+i*barW/m.max),w=Math.floor(barX+(i+1)*barW/m.max)-x-1;
      const filled=i<m.health;
      h.r(x,5,w,7,filled?(takingHit?'#ffe3ba':lowHealth?'#e47654':'#ad6855'):'#26353d');
      h.r(x,5,w,1,filled?(lowHealth?'#ffbe82':'#e4b88c'):'#47555d');
      if(filled)h.r(x+1,10,Math.max(1,w-2),1,lowHealth?'#a53e35':'#7f473e');
    }
    h.r(barX,16,barW-1,3,'#31494e');
    if(m.charge>0){
      const width=Math.max(1,Math.floor((barW-1)*m.charge));
      h.r(barX,16,width,3,m.ready?'#b7e7bc':'#71c9ba');
      h.r(barX+width-1,15,1,5,m.ready?'#fff5be':'#d2ffed');
    }
    h.r(140,4,1,16,'#38515a');
    h.t(C.NAMES[s.room],149,4,'#ede8d6',6.5);
    const action=m.ready?(touch?'RELEASE':controller?'RELEASE Y':'RELEASE K'):m.charge>0?'CHARGING':m.rover?'ROVER':'PILOT';
    h.t(action+'  /  '+m.visited.size+' OF '+m.count,149,15,m.ready?'#ade9d5':'#96aea8',5.5);
    // Show earned equipment only. A fired or collected upgrade has the same icon on the map.
    const fitted=[1,2,3].filter(i=>m.equipment[i]);
    fitted.forEach((id,i)=>icon(h,id,305-(fitted.length-i)*21,2,true));
    if(s.flags.repeater){const x=294-fitted.length*21;h.t(touch?'RPT':controller?'LB':'Q',x,9,s.repeater?'#f1bb7e':'#97cbb6',6);}
    h.r(311,2,70,21,'#0b1922');miniRoute(h,s,C);
    const boss=s.enemies.find(e=>e.kind==='boss'||e.kind==='crusher'||e.kind==='warden');
    if(boss){
      const exposed=boss.relayOpen||boss.venting||boss.phase==='stunned';
      const label=boss.kind==='boss'?'GUARDIAN':boss.kind==='crusher'?'CRUSHER':'WARDEN';
      const color=exposed?'#ffcb7e':'#d57879';
      frame(h,131,27,122,9);h.t(label,135,29,color,5.5);
      h.r(167,30,82,3,'#3e404a');h.r(167,30,Math.round(82*boss.hp/boss.maxHp),3,color);
      for(let i=1;i<4;i++)h.r(167+Math.round(i*82/4),30,1,3,ink);
    }
    h.r(0,201,384,15,'#0a1620');h.r(0,201,384,1,'#405765');
    c.font='6px '+face;
    const labelWidth=31;
    h.r(0,202,labelWidth-3,14,'#142833');h.r(3,205,1,7,'#dfae71');
    h.t('COMMS',7,205,'#c5d9cc',5.8);
    c.save();c.beginPath();c.rect(labelWidth,201,384-labelWidth,15);c.clip();
    const msg=s.messageTime>0?s.message:C.objective(s);const message=touch?root.DeepRelayTouch.prompts(msg):controlText(msg,controller),words=message.split(' '),rows=[''];
    c.font='6px '+face;
    for(const word of words){const last=rows.length-1,next=rows[last]?rows[last]+' '+word:word;
      if(c.measureText(next).width>377-labelWidth&&rows[last])rows.push(word);else rows[last]=next;
    }
    const firstY=rows.length===1?205:202;
    rows.slice(0,2).forEach((row,i)=>h.t(row,labelWidth,firstY+i*7,white,6));c.restore();
    c.restore();
  }
  function drawMap(c,s,C,{controller=false,touch=false}={}){
    c.save();const h=helpers(c),m=model(s,C);
    h.r(0,25,384,176,'#08121cf9');h.r(0,25,384,24,'#10212c');
    h.r(0,48,384,1,'#375260');h.r(9,32,2,11,'#ffc879');
    h.t('COLONY SURVEY',15,28,'#91afba',5.5);h.t(C.NAMES[s.room],15,36,'#ffdfab',8);
    h.t(m.visited.size+' / '+m.count+' ROOMS',263,30,'#c1d7db',6.5);
    h.t('YARD '+(s.flags.yardPower?'ON':'OFF')+' / CANOPY RELAY '+(s.flags.canopyRelay?'ON':'OFF'),144,29,'#9cb8bc',5.5);
    stationMark(h,144,40,false,'#b3ccbd');h.t('BEACON',151,39,'#b3ccbd',5.5);
    stationMark(h,180,40,true,'#b3ccbd');h.t('ON FOOT',187,39,'#b3ccbd',5.5);
    if(s.flags.echoLens){h.r(215,40,4,3,'#a4e4cc');h.t('ECHO',222,39,'#a4e4cc',5.5);}
    const progressWidth=106;
    h.r(263,41,progressWidth,2,'#354950');h.r(263,41,Math.round(progressWidth*m.visited.size/m.count),2,'#90c9bd');
    survey(h,s,C);
    h.r(0,154,384,1,'#324954');
    h.r(9,159,5,4,'#ffd18d');h.t('YOU',18,158,'#efd3a2',5.7);
    h.r(42,159,5,4,'#82b4c3');h.t('SURVEYED',51,158,'#bbd8dd',5.7);
    arrow(h,99,161,1,0,'#a0b3b9');h.t('ONE WAY',104,158,'#a0b3b9',5.7);
    h.t('SIGNALS '+s.signals.length+'/'+C.SIGNALS.length,155,158,'#a1c4bd',5.7);
    h.t('PUMPS '+(s.flags.drained?'ON':'OFF')+' / COIL '+(s.flags.pulseCoil?'ON':'--')+' / COOLING '+(s.flags.cooling?'ON':'--'),220,158,'#93aebd',5.7);
    h.r(0,168,384,33,'#11212c');h.r(0,168,384,1,'#405764');
    h.t('EXITS FROM '+C.NAMES[s.room],9,172,'#b0c9c9',6);
    h.t(touch?'TAP MAP TO CLOSE':controller?'VIEW TO CLOSE':'M TO CLOSE',touch?310:controller?322:332,172,'#ffc879',6);
    const exits=roomExits(C,s.room),column=(384-14)/Math.max(1,exits.length);
    exits.forEach((exit,index)=>{
      const x=9+index*column;
      if(index)h.r(x-4,182,1,15,'#35505b');
      const open=C.passageOpen(s,s.room,exit.to);
      h.t((open?'':'SEALED / ')+exitLabel(exit),x,182,open?'#92acb7':'#dfa399',5.4);
      h.t(C.NAMES[exit.to],x,189,'#f2dfba',6);
    });
    c.restore();
  }
  const api={version:22,model,nodes,draw,drawMap};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.DeepRelayHUD=api;
})(typeof window!=='undefined'?window:globalThis);
