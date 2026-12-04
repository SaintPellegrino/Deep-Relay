/* Instruments display actual game state. No cosmetic energy resource or invented weapons. */
(function(root){
  'use strict';
  const ink='#09131f',edge='#7897b1',white='#e6eef2';
  const face='Consolas, "Courier New", monospace';
  const nodes=[
    {id:21,x:0,y:0,label:'DISPATCH'},{id:20,x:1,y:0,label:'SWITCHYARD'},{id:22,x:2,y:0,label:'VIADUCT'},
    {id:23,x:3,y:0,label:'ARC KILN'},{id:24,x:4,y:0,label:'WEIGHTS'},{id:25,x:5,y:0,label:'EXCHANGE'},
    {id:1,x:0,y:1,label:'APPROACH'},{id:2,x:1,y:1,label:'DRAIN'},{id:0,x:2,y:1,label:'DOCK'},
    {id:3,x:3,y:1,label:'RISE'},{id:4,x:4,y:1,label:'GANTRY'},{id:5,x:5,y:1,label:'CROWN'},
    {id:6,x:0,y:2,label:'ACCESS'},{id:7,x:1,y:2,label:'CONTROL'},{id:26,x:2,y:2,label:'LISTENING'},
    {id:27,x:3,y:2,label:'FOUNDRY'},{id:28,x:4,y:2,label:'WELL'},{id:14,x:5,y:2,label:'CANOPY'},
    {id:8,x:0,y:3,label:'CONVEYOR'},{id:9,x:1,y:3,label:'DEPOT'},{id:10,x:2,y:3,label:'COILS'},
    {id:16,x:3,y:3,label:'BRAMBLE'},{id:15,x:4,y:3,label:'LANTERN'},
    {id:11,x:0,y:4,label:'MOSS'},{id:12,x:1,y:4,label:'BRIDGE'},{id:13,x:2,y:4,label:'HEART'},
    {id:17,x:3,y:4,label:'GLASSROOT'},{id:18,x:4,y:4,label:'THORNWATCH'},{id:19,x:5,y:4,label:'ORCHARD'}
  ];
  const fallbackLinks=[[0,1],[1,2],[2,0],[0,3],[3,4],[4,5],[1,6],[6,7],[2,8],[8,9],[9,10]];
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
  function linksFor(C){return C.ROOM_LINKS||fallbackLinks;}
  function endpoints(link){return Array.isArray(link)?link:[link.a,link.b];}
  function mapRoute(a,b,ax,ay,bx,by){
    // Separate the long loops from the short tracks between adjacent stations.
    if(a===2&&b===8){const lane=(ax+bx)/2;return [[ax,ay],[lane,ay],[lane,by],[bx,by]];}
    if(ay===by&&Math.abs(bx-ax)>62){
      const lane=ay+(a===19?13:-13);
      return [[ax,ay],[ax,lane],[bx,lane],[bx,by]];
    }
    if(a===28&&b===0){
      const lane=by+12;
      return [[ax-7,ay],[ax-7,lane],[bx+8,lane],[bx+8,by]];
    }
    if(ax!==bx&&ay!==by){const lane=(ay+by)/2;return [[ax,ay],[ax,lane],[bx,lane],[bx,by]];}
    return [[ax,ay],[bx,by]];
  }
  function routeArrow(h,x,y,direction,color){
    h.line(x-2*direction,y-2,x,y,color);h.line(x-2*direction,y+2,x,y,color);
  }
  function stationMark(h,x,y,foot,active){
    if(foot){
      h.r(x,y,5,1,'#add7dc');h.r(x,y+1,1,5,'#add7dc');h.r(x+4,y+1,1,5,'#add7dc');
    }else{
      const color=active?'#ffd48f':'#9dbdbb';
      h.r(x,y,1,6,color);h.r(x+1,y,4,2,color);h.r(x+1,y+2,2,1,color);
    }
  }
  function navigation(c,s,C,{large=false}={}){
    const h=helpers(c),m=model(s,C),dx=large?61:10.6,dy=large?24:4;
    const ox=large?14:316,oy=large?54:4,w=large?50:8,height=large?16:2;
    const echoes=large&&s.flags.echoLens?new Set(C.echoTargets(s).filter(target=>target.kind==='gate').map(target=>target.to)):null;
    for(const link of linksFor(C)){
      const[a,b]=endpoints(link),n=nodeById.get(a),v=nodeById.get(b);if(!n||!v||a>=m.count||b>=m.count)continue;
      const discovered=m.visited.has(a)||m.visited.has(b);
      const oneWay=link.kind==='drop'||link.kind==='return'||link.kind==='echo-lift';
      const nearby=s.room===a||(!oneWay&&s.room===b);
      const open=link.kind==='echo-lift'?s.flags.echoLens:link.kind==='yard-power'?s.flags.yardPower:link.kind==='relay'&&s.flags.canopyRelay;
      const color=open?'#80c3aa':nearby?'#af9270':discovered?'#57778a':'#243543';
      const ax=ox+n.x*dx+w/2,ay=oy+n.y*dy+height/2,bx=ox+v.x*dx+w/2,by=oy+v.y*dy+height/2;
      if(!large){h.line(ax,ay,bx,by,color);continue;}
      const path=mapRoute(a,b,ax,ay,bx,by);
      for(let i=1;i<path.length;i++){
        const [x,y]=path[i-1],[nextX,nextY]=path[i];h.line(x,y,nextX,nextY,color);
        if(oneWay&&discovered&&y===nextY&&x!==nextX)routeArrow(h,Math.round((x+nextX)/2),y,Math.sign(nextX-x),color);
      }
    }
    for(const n of nodes){
      if(n.id>=m.count)continue;
      const x=ox+n.x*dx,y=oy+n.y*dy,current=n.id===s.room,seen=m.visited.has(n.id);
      const echo=echoes&&echoes.has(n.id)&&!seen;
      const rim=current?'#ffc879':seen?'#75b5df':echo?'#b6ead8':'#2f465b';
      h.r(x,y,w,height,rim);
      if(large){h.r(x+1,y+1,w-2,height-2,current?'#3c3931':seen?'#172e43':'#0d1b2b');
        h.t(n.label,x+4,y+5,current?'#ffdfab':seen?white:echo?'#c6f6e6':'#7991a3',6);
        if(current){h.r(x-1,y+4,3,8,rim);h.r(x+4,y+height-3,7,1,rim);}
        if(seen&&(C.isInterior(n.id)||C.BEACONS[n.id]))stationMark(h,x+w-8,y+5,C.isInterior(n.id),s.checkpoint===n.id);
      }else if(current){
        h.r(x+2,y-1,4,4,'#fff0bb');h.r(x+3,y,2,2,'#ad683d');
      }
    }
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
    h.r(311,2,70,21,'#0b1922');navigation(c,s,C);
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
    const progressWidth=106;
    h.r(263,41,progressWidth,2,'#354950');h.r(263,41,Math.round(progressWidth*m.visited.size/m.count),2,'#90c9bd');
    navigation(c,s,C,{large:true});
    h.r(0,174,384,1,'#293d49');
    stationMark(h,15,177,false,s.room===s.checkpoint);h.t('BEACON',24,177,'#b4c8cb',5.5);
    stationMark(h,52,177,true,false);h.t('ON FOOT',61,177,'#b4c8cb',5.5);
    routeArrow(h,95,180,1,'#b4c8cb');h.t('ONE WAY',100,177,'#b4c8cb',5.5);
    if(s.flags.echoLens){h.r(133,178,4,4,'#b6ead8');h.t('LOCAL ECHO',141,177,'#c6f6e6',5.5);}
    h.t(s.flags.yardPower?'YARD LINK ON':'YARD LINK OFF',221,177,s.flags.yardPower?'#80c3aa':'#647889',5);
    h.t(s.flags.canopyRelay?'RELAY LINK ON':'RELAY LINK OFF',303,177,s.flags.canopyRelay?'#80c3aa':'#647889',5);
    h.t(touch?'TAP MAP':controller?'VIEW: CLOSE':'M: CLOSE',touch?310:controller?310:321,191,'#ffc879',6);
    h.t('PUMPS '+(s.flags.drained?'ON':'OFF')+' / COIL '+(s.flags.pulseCoil?'ON':'--')+' / COOLING '+(s.flags.cooling?'ON':'--'),16,191,'#94b4cc',6);
    h.t('SIGNALS '+s.signals.length+'/'+C.SIGNALS.length,181,191,'#a1c4bd',6);
    c.restore();
  }
  const api={version:21,model,nodes,draw,drawMap};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.DeepRelayHUD=api;
})(typeof window!=='undefined'?window:globalThis);
