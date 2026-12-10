/* Instruments display actual game state. No cosmetic energy resource or invented weapons. */
(function(root){
  'use strict';
  const ink='#09131f',edge='#7897b1',white='#e6eef2';
  const face='Consolas, "Courier New", monospace';
  const core=root.DeepRelayCore||(typeof module==='object'&&module.exports?require('./core.js'):null);
  const nodes=core.WORLD_ROOMS.map((room,id)=>({...room,id}));
  const exterior=nodes.filter(n=>n.interiorOf==null);
  const west=Math.min(...exterior.map(n=>n.x)), east=Math.max(...exterior.map(n=>n.x));
  const top=Math.min(...exterior.map(n=>n.y)), bottom=Math.max(...exterior.map(n=>n.y));
  const doors=nodes.map(n=>nodes.filter(child=>child.interiorOf===n.id));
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
    t(str,x,y,color=white,size=6,width){c.fillStyle=color;c.font=size+'px '+face;c.textBaseline='top';if(width)c.fillText(str,Math.round(x),Math.round(y),width);else c.fillText(str,Math.round(x),Math.round(y));},
    center(str,x,y,color,size,width){c.save();c.textAlign='center';this.t(str,x,y,color,size,width);c.restore();},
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
      const track=C.ZONES[nodes[room].zone].color;
      h.r(left,base-1,Math.max(1,Math.floor(step)-1),3,current||seen?track:'#384e5b');
      for(const exit of roomExits(C,room)){
        if(strip.includes(exit.to))continue;
        if(!exit.passage.dy){
          const dir=Math.sign(exit.passage.dx),end=dir<0?left:left+step-2;
          if(dir)arrow(h,end,base,dir,0,track);
          continue;
        }
        const at=Math.round(left+Math.max(0,Math.min(1,exit.point.x/C.W))*(step-2));
        const sign=Math.sign(exit.passage.dy);
        h.line(at,base,at,base+sign*5,current?'#b3d6cd':'#506774');
        h.r(at-1,base+sign*5,3,2,current?'#b3d6cd':'#506774');
      }
      if(current){
        const at=left+1+roomFraction(s,C)*(step-3);
        h.r(at-2,base-2,5,5,'#382d24');h.r(at-1,base-1,3,3,'#ffe2a3');
      }
    });
  }
  function chartPoint(n){
    return [Math.round(18+348*(n.x-west)/Math.max(1,east-west)),
      Math.round(63+77*(n.y-top)/Math.max(1,bottom-top))];
  }
  function arrow(h,x,y,dx,dy,color){
    h.line(x-3*dx-2*dy,y-3*dy+2*dx,x,y,color);
    h.line(x-3*dx+2*dy,y-3*dy-2*dx,x,y,color);
  }
  function stationMark(h,x,y,foot,color){
    h.r(x,y,1,4,color);h.r(x+1,y,3,1,color);
    if(foot){h.r(x+3,y+1,1,3,color);h.r(x-1,y+4,6,1,color);}
    else h.r(x+1,y+1,2,1,color);
  }
  // Silhouettes are cutaways of each district. The surveyed track is
  // drawn separately, so decorative roof lines never read as a passage.
  const skylines={
    dock:[[0,6],[0,10],[5,10],[5,8],[9,8],[9,6],[12,6],[12,13],[16,13],[16,12],[13,12],[13,4],[20,4]],
    crown:[[0,2],[2,4],[7,4],[7,8],[8,8],[8,6],[12,6],[13,9],[14,7],[16,7],[16,9],[17,9],[17,13],[18,13],[18,8],[20,6]],
    pumps:[[0,6],[2,6],[2,3],[4,3],[4,5],[8,5],[8,9],[9,9],[9,7],[11,7],[11,9],[12,9],[12,5],[17,5],[17,9],[18,9],[18,6],[20,6]],
    depot:[[0,5],[3,9],[3,5],[6,9],[6,5],[9,8],[11,8],[11,12],[12,12],[12,6],[14,6],[14,10],[15,10],[15,5],[18,5],[18,8],[20,8]],
    moss:[[0,4],[2,4],[3,7],[5,7],[6,9],[8,8],[9,5],[12,5],[13,7],[16,7],[17,10],[19,9],[20,7]],
    canopy:[[0,5],[1,8],[3,9],[4,13],[6,13],[7,10],[9,11],[10,8],[12,9],[14,13],[16,12],[17,8],[19,10],[20,7]],
    yard:[[0,5],[2,5],[2,9],[3,9],[3,6],[8,6],[8,10],[10,13],[11,13],[9,10],[9,6],[13,6],[13,8],[16,8],[16,5],[20,5]],
    foundry:[[0,4],[2,7],[3,7],[3,11],[4,11],[4,5],[6,5],[8,9],[8,5],[10,8],[10,5],[13,5],[13,10],[14,10],[14,6],[17,6],[17,9],[20,5]]
  };
  const districtRows=Object.keys(skylines).map(zone=>{
    const rooms=exterior.filter(n=>n.zone===zone).sort((a,b)=>a.x-b.x);
    const [left,y]=chartPoint(rooms[0]),[right]=chartPoint(rooms[rooms.length-1]);
    return {zone,y,left:left-12,width:right-left+24};
  });
  function drawDistricts(c,h,C){
    for(const {zone,y,left,width} of districtRows){
      const color=C.ZONES[zone].color;
      c.beginPath();c.moveTo(left,y+3);
      for(const [step,height] of skylines[zone])c.lineTo(Math.round(left+step*width/20),y-height+1);
      c.lineTo(left+width,y+3);c.closePath();c.fillStyle=color+'22';c.fill();
      c.beginPath();
      for(const [index,[step,height]] of skylines[zone].entries()){
        const x=Math.round(left+step*width/20)+.5,top=y-height+1.5;
        if(index)c.lineTo(x,top);else c.moveTo(x,top);
      }
      c.strokeStyle=color+'55';c.lineWidth=.7;c.stroke();
      for(let x=left+4;x<left+width-2;x+=9)h.r(x,y-3,2,1,color+'35');
    }
  }
  function districtStamp(c,h,id,color){
    c.save();c.translate(8,28);
    const plate='#102029',shade=color+'63';
    h.r(0,0,31,18,plate);h.r(0,17,31,1,shade);
    if(id==='dock'){
      h.r(3,15,24,1,shade);h.r(5,3,2,12,color);h.r(5,2,21,2,color);
      h.line(7,10,15,4,shade);h.line(7,4,7,10,shade);
      h.r(22,4,1,7,color);h.r(21,10,2,2,color);h.r(17,13,10,3,shade);
    }else if(id==='pumps'){
      // Four impeller vanes and the pipe that carries water away.
      h.r(5,4,12,10,shade);h.r(7,2,8,14,shade);
      h.r(10,4,2,5,color);h.r(11,8,5,2,color);h.r(10,9,2,5,color);h.r(6,8,5,2,color);
      h.r(10,8,3,3,'#e6ede2');h.r(18,5,2,9,color);h.r(20,5,7,2,color);h.r(18,12,8,2,shade);
    }else if(id==='crown'){
      h.line(9,4,19,9,color);h.line(9,5,11,9,color);h.line(11,9,16,11,shade);
      h.line(14,10,11,15,color);h.r(7,15,13,1,shade);
      h.line(15,7,18,3,color);h.r(18,2,2,2,color);
      h.line(21,2,24,5,shade);h.r(24,5,1,3,shade);
    }else if(id==='depot'){
      h.r(4,3,23,2,color);h.r(5,5,3,10,shade);h.r(23,5,3,10,shade);
      h.r(13,5,5,3,shade);h.r(10,8,11,3,color);h.r(7,14,18,2,color);
      h.r(13,12,6,2,shade);
    }else if(id==='moss'){
      h.r(2,6,26,2,color);h.line(5,8,13,14,shade);h.line(13,14,21,8,shade);
      h.r(4,8,2,8,shade);h.r(24,8,2,8,shade);
      for(const [x,y] of [[4,3],[7,2],[17,4],[26,3]]){h.r(x,y,2,3,color);h.r(x-1,y+1,1,1,shade);}
    }else if(id==='canopy'){
      for(const [x,y] of [[8,4],[15,2],[22,5]]){
        h.r(x,y+4,2,10-y,shade);h.r(x-3,y+1,8,3,shade);h.r(x-1,y,4,2,color);
      }
      h.r(4,14,23,2,color);h.r(6,11,1,4,shade);h.r(24,9,1,6,shade);
    }else if(id==='yard'){
      h.r(3,3,25,2,color);h.r(6,5,2,10,shade);h.r(23,5,2,10,shade);
      h.line(8,12,15,5,shade);h.line(15,5,22,12,shade);
      h.r(3,14,25,1,color);for(let x=5;x<28;x+=5)h.r(x,15,2,1,shade);
    }else{
      h.r(8,2,15,1,shade);h.r(15,3,1,3,shade);h.r(12,5,7,2,color);
      h.r(11,7,9,4,shade);h.r(10,11,11,2,color);h.r(8,13,15,1,color);h.r(15,14,2,2,color);
    }
    c.restore();
  }
  function hatchPlan(h,s,C,outside){
    if(!doors[outside].length)return;
    const rooms=[nodes[outside],...doors[outside]];
    h.r(6,51,137,26,'#12242e');
    h.t('ON FOOT / '+C.NAMES[outside],11,53,'#a1c0c4',5.7,128);
    const step=132/rooms.length,center=i=>8+(i+.5)*step;
    const ids=rooms.map(n=>n.id);
    for(const {a,b} of C.ROOM_LINKS){
      const ai=ids.indexOf(a),bi=ids.indexOf(b);
      if(ai>=0&&bi>=0){
        const open=C.passageOpen(s,a,b)||C.passageOpen(s,b,a);
        h.line(center(ai),68,center(bi),68,open?'#75a2a0':'#b77971');
      }
    }
    rooms.forEach((n,i)=>{
      const x=Math.round(center(i)),current=n.id===s.room,seen=s.visited.includes(n.id);
      const width=Math.min(40,Math.floor(step)-6);
      h.r(x-width/2,63,width,11,current?'#e6ba76':'#405968');
      h.r(x-width/2+1,64,width-2,9,current?'#4c3929':'#142633');
      h.center(i===0?'HATCH':n.label,x,65,current?'#ffe7bc':seen?'#d9e7e5':'#a8bac2',6,width-3);
    });
  }
  function survey(c,h,s,C){
    const visited=new Set(s.visited),echoes=new Set(C.echoTargets(s).filter(t=>t.kind==='gate').map(t=>t.to));
    const outside=nodes[s.room].interiorOf??s.room;
    drawDistricts(c,h,C);
    for(const {a,b} of C.ROOM_LINKS){
      if(nodes[a].interiorOf!=null||nodes[b].interiorOf!=null)continue;
      const [x,y]=chartPoint(nodes[a]),[nx,ny]=chartPoint(nodes[b]);
      const adjacent=(s.room===a||s.room===b)&&C.passage(s.room,s.room===a?b:a);
      const sealed=adjacent&&!C.passageOpen(s,s.room,adjacent.to);
      const color=sealed?'#dc9184':adjacent?'#f1c88a':visited.has(a)||visited.has(b)?'#81a6ae':'#586d79';
      const route=C.passage(a,b);
      const midX=Math.round((x+nx)/2),midY=Math.round((y+ny)/2);
      if(route.style==='lift'&&route.kind!=='drop'){
        h.line(x-2,y,nx-2,ny,color);h.line(x+2,y,nx+2,ny,color);
        for(let stop=Math.min(y,ny)+5;stop<Math.max(y,ny);stop+=6)h.line(x-2,stop,x+2,stop,color);
      }else if(route.kind==='spillway'){
        for(let stop=y;stop<ny;stop+=4)h.line(x,stop,x,stop+2,color);
        h.line(midX-2,midY-2,midX,midY,color);h.line(midX,midY,midX+2,midY-2,color);
      }else if(route.style==='ledge'){
        h.line(x,y,midX-3,y,color);h.line(midX-3,y,midX-1,y-2,color);
        h.line(midX-1,y-2,midX+2,y-2,color);h.line(midX+2,y-2,midX+4,ny,color);h.line(midX+4,ny,nx,ny,color);
      }else h.line(x,y,nx,ny,color);
      if(!C.passage(b,a))arrow(h,midX,midY+2,Math.sign(nx-x),Math.sign(ny-y),color);
      if(sealed){
        h.r(midX-3,midY-3,7,7,'#17232a');
        h.line(midX-2,midY-2,midX+2,midY+2,color);h.line(midX+2,midY-2,midX-2,midY+2,color);
      }
    }
    for(const n of exterior){
      const [x,y]=chartPoint(n),current=n.id===outside,seen=visited.has(n.id);
      const zone=C.ZONES[n.zone],echo=echoes.has(n.id);
      const rim=current?'#ffdaa0':seen?zone.color:echo?'#ade8d3':'#8a9ca3';
      h.r(x-3,y-2,7,5,'#0c1921');
      h.r(x-2,y-2,5,5,rim);
      if(!seen&&!current)h.r(x-1,y-1,3,3,'#152731');
      if(echo&&!current){h.r(x-5,y-2,1,5,rim);h.r(x+5,y-2,1,5,rim);}
      h.r(x-13,y+4,27,8,current?'#473526':seen?'#172a32':'#0e1c25');
      h.center(n.label,x,y+4,current?'#ffedbc':seen?'#dceae6':'#acbbc2',6.1,26);
      if(current){
        h.r(x-4,y-3,9,1,rim);h.r(x-4,y+3,9,1,rim);
        const at=n.id===s.room?x-11+Math.round(22*roomFraction(s,C)):x;
        h.r(x-12,y+11,25,1,'#8b7751');h.r(at-1,y+11,3,2,'#fff3c0');
      }
      if(doors[n.id].length)stationMark(h,x+5,y-7,true,'#c2dcd7');
      if(seen&&C.BEACONS[n.id])stationMark(h,x-8,y-7,false,n.id===s.checkpoint?'#ffe0a4':'#9cb5b9');
    }
    // The facility has no rooms beneath the western Sound Works. Use the
    // open part of the chart for a key, clear of the shafts to the east.
    Object.entries(C.ZONES).forEach(([key,zone],i)=>{
      const x=8+(i%2)*57,y=105+Math.floor(i/2)*10;
      h.r(x,y+1,4,4,zone.color);
      h.t(zone.name.toUpperCase(),x+7,y,key===nodes[s.room].zone?'#ffdfa6':'#adc2c6',5.8,48);
    });
    hatchPlan(h,s,C,outside);
  }
  function exitLabel(exit){
    const p=exit.passage,side=p.dx<0?'WEST':'EAST';
    if(p.style==='scroll'||p.style==='ledge')return side+(p.style==='ledge'?' LEDGE':' TRACK');
    if(p.kind==='drop')return 'DROP SHAFT';
    if(p.kind==='spillway')return p.dy>0?'SPILLWAY DOWN':'SPILLWAY UP';
    if(p.style==='hatch')return p.dy?'HATCH '+(p.dy>0?'DOWN':'UP'):side+' DOOR';
    if(p.style==='lift')return p.dy>0?'DESCEND':p.dy<0?'ASCEND':'LIFT';
    return p.dy>0?'LOWER GATE':p.dy<0?'UPPER GATE':side+' GATE';
  }
  function controlText(value,controller){return controller?value.replace(/\[E\]/g,'[B]').replace(/\[Q\]/g,'[LB]').replace(/\[SPACE\]/g,'[A]').replace(/\bPress E\b/gi,'Press B').replace(/Hold Up/gi,'Hold D-pad Up'):value;}
  function housing(c,x,y,w,h,cut,color){
    c.fillStyle=color;c.beginPath();c.moveTo(x+cut,y);c.lineTo(x+w-cut,y);
    c.lineTo(x+w,y+cut);c.lineTo(x+w,y+h-cut);c.lineTo(x+w-cut,y+h);
    c.lineTo(x+cut,y+h);c.lineTo(x,y+h-cut);c.lineTo(x,y+cut);c.closePath();c.fill();
  }
  const healthy=['#c1e6cc','#76ba99','#356759'];
  const damaged=['#ffe5a8','#daa75d','#89622f'];
  const critical=['#ffccb0','#e4826c','#8a423a'];
  function drawInstruments(c,h,m,hit){
    const fraction=m.health/m.max,tone=fraction<=1/3?critical:fraction<=2/3?damaged:healthy;
    h.t(m.rover?'HULL':'SUIT',38,4,fraction<=1/3?tone[0]:'#ede7d3',6);
    h.t('CHG',38,15,m.ready?'#fbe8ac':'#a2b5b6',5.5);
    housing(c,56,2,81,20,2,'#475d63');
    housing(c,57,3,79,18,1.5,'#0a161d');
    h.r(60,2,71,1,'#7d8f8e');h.r(61,12,71,1,'#30444b');
    const start=59,span=73;
    for(let i=0;i<m.max;i++){
      const x=start+i*span/m.max,end=start+(i+1)*span/m.max-1,w=end-x;
      // Raked edge and divided contacts keep each segment countable without colour.
      c.beginPath();c.moveTo(x+1.5,5);c.lineTo(end,5);c.lineTo(end-1.5,11);c.lineTo(x,11);c.closePath();
      if(i<m.health){
        c.fillStyle=tone[1];c.fill();h.r(x+2,5,w-3.5,1,hit?'#fff4d8':tone[0]);
        h.r(x+1,10,w-3,1,tone[2]);
      }else{
        c.fillStyle='#25363e';c.fill();h.r(x+w/2-1.5,8,3,1,'#52646a');
      }
    }
    // The coil has fixed graduations. Its bright end contact closes at full charge.
    h.r(start,15,span,5,'#1b2d34');
    h.r(start,19,span,1,'#364a50');
    const charged=Math.round(span*m.charge);
    if(charged){
      h.r(start,15,charged,4,m.ready?'#e2c582':'#65b4b1');
      h.r(start,15,charged,1,m.ready?'#fff1bc':'#c1efdc');
      h.r(start+charged-1,15,1,5,m.ready?'#fff4cf':'#c1efdc');
    }
    for(let i=1;i<8;i++){
      const x=start+Math.round(span*i/8);
      h.r(x,17,1,2,x<start+charged?(m.ready?'#9c8158':'#3d797b'):'#445a61');
    }
    if(m.ready){h.r(133,16,1,2,'#fff1bc');h.r(134,15,1,4,'#e0c783');}
  }
  function draw(c,s,C,S,{controller=false,touch=false}={}){
    c.save();c.imageSmoothingEnabled=false;const h=helpers(c),m=model(s,C);

    h.r(0,0,384,25,'#101e26');h.r(0,24,384,1,'#67807e');
    const trim=m.rover?'#cc9a69':'#8fb8b9';
    h.r(0,0,2,24,trim);
    housing(c,4,2,29,20,2,'#53666c');housing(c,5,3,27,18,1.5,'#10212a');
    h.r(7,3,5,1,trim);h.r(29,17,1,2,'#617379');
    if(S){
      c.save();c.beginPath();c.rect(5,3,27,18);c.clip();c.translate(18,20);
      const scale=m.rover ? .49 : .82;c.scale(scale,scale);
      if(m.rover)S.drawRover(c,{x:-18,y:-22,w:36,h:22,face:1,vx:0,grounded:true},{parked:true});
      else S.drawPilot(c,{x:-5,y:-18,w:10,h:16,face:1,aimX:0,aimY:1},{vault:true,time:0});
      c.restore();
    }
    drawInstruments(c,h,m,(s.p.inv||0)>.88);
    h.r(140,4,1,16,'#38515a');
    h.t(C.NAMES[s.room],149,4,'#ede8d6',6.5,82);
    const zone=C.ZONES[nodes[s.room].zone];
    const action=m.ready?(touch?'RELEASE':controller?'RELEASE Y':'RELEASE K'):m.charge>0?'CHARGING':zone.name.toUpperCase();
    h.r(149,16,3,3,zone.color);h.t(action,155,15,m.ready?'#ade9d5':'#a1b7bb',5.8,78);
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
    const zone=C.ZONES[nodes[s.room].zone];
    h.r(0,48,384,1,'#375260');districtStamp(c,h,nodes[s.room].zone,zone.color);
    h.t('COLONY SURVEY / '+zone.name.toUpperCase(),45,28,zone.color,5.8,104);
    h.t(C.NAMES[s.room],45,36,'#ffdfab',8,105);
    h.t('ACTIVE BEACON',156,28,'#91afba',5.5);
    h.t(C.NAMES[s.checkpoint],156,37,'#d1e2df',6,100);
    h.t(m.visited.size+' / '+m.count+' ROOMS',263,30,'#c1d7db',6.5);
    const progressWidth=106;
    h.r(263,41,progressWidth,2,'#354950');h.r(263,41,Math.round(progressWidth*m.visited.size/m.count),2,'#90c9bd');
    survey(c,h,s,C);
    h.r(0,154,384,1,'#324954');
    h.r(8,159,5,4,'#ffd18d');h.t('YOU',16,158,'#efd3a2',5.7);
    h.r(39,159,5,5,'#82b4c3');h.t('SEEN',47,158,'#bbd8dd',5.7);
    h.r(73,159,5,5,'#8a9ca3');h.r(74,160,3,3,'#152731');h.t('UNSEEN',81,158,'#acc0c5',5.7);
    h.line(117,159,121,163,'#dc9184');h.line(121,159,117,163,'#dc9184');h.t('SEALED',125,158,'#dfafa5',5.7);
    arrow(h,162,161,1,0,'#a0b3b9');h.t('ONE WAY',167,158,'#b4c5c8',5.7);
    stationMark(h,207,159,true,'#a1c2c4');h.t('HATCH',215,158,'#b3ccbd',5.7);
    stationMark(h,245,159,false,'#ffe0a4');h.t('BEACON',253,158,'#b3ccbd',5.7);
    h.line(291,158,291,164,'#9bbbc2');h.line(295,158,295,164,'#9bbbc2');h.line(291,161,295,161,'#9bbbc2');h.t('LIFT',300,158,'#b3ccbd',5.7);
    if(s.flags.echoLens){h.r(334,159,1,5,'#a4e4cc');h.r(341,159,1,5,'#a4e4cc');h.t('ECHO',346,158,'#a4e4cc',5.7);}
    h.r(0,168,384,33,'#11212c');h.r(0,168,384,1,'#405764');
    h.t('EXITS FROM '+C.NAMES[s.room],9,172,'#b0c9c9',6);
    h.t(touch?'TAP MAP TO CLOSE':controller?'VIEW TO CLOSE':'M TO CLOSE',touch?310:controller?322:332,172,'#ffc879',6);
    const exits=roomExits(C,s.room),column=(384-14)/Math.max(1,exits.length);
    exits.forEach((exit,index)=>{
      const x=9+index*column;
      if(index)h.r(x-4,182,1,15,'#35505b');
      const open=C.passageOpen(s,s.room,exit.to);
      h.t((open?'':'SEALED / ')+exitLabel(exit),x,182,open?'#a7bdc5':'#dfa399',5.7,column-6);
      h.t(C.NAMES[exit.to],x,189,'#f2dfba',6.5,column-6);
    });
    c.restore();
  }
  const api={version:25,model,nodes,draw,drawMap};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.DeepRelayHUD=api;
})(typeof window!=='undefined'?window:globalThis);
