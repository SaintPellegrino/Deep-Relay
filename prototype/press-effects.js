/* The wall manifold is a repeater for the Crusher's hydraulic circuit. The
   floor and relief valve respond to a recorded ram impact, never to a timer. */
(function(root){
  'use strict';
  const hits=new WeakMap(),motion=root.matchMedia?.('(prefers-reduced-motion: reduce)');
  const turn=Math.PI*2,clamp=value=>Math.max(0,Math.min(1,value));
  const gaugeX=54;
  let manifold;

  function line(c,x,y,ex,ey,color,width=1){
    c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(x,y);c.lineTo(ex,ey);c.stroke();
  }
  function plate(c,x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h);}
  function disc(c,x,y,r,color){c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,turn);c.fill();}
  function arc(c,x,y,r,from,to,color,width){
    c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.arc(x,y,r,from,to);c.stroke();
  }
  function mix(c,x,y,ex,ey,stops){
    const g=c.createLinearGradient(x,y,ex,ey);for(const [n,color]of stops)g.addColorStop(n,color);return g;
  }
  function screw(c,x,y){
    disc(c,x,y+.45,1.05,'#1e2b2b');disc(c,x,y,.9,'#a29c7e');
    line(c,x-.45,y+.3,x+.45,y-.3,'#54594f',.4);
  }
  function pipe(c,x,y,w,h){
    plate(c,x,y,w,h,mix(c,x,0,x+w,0,[[0,'#253536'],[.17,'#636e61'],[.36,'#a19e7e'],[.58,'#6f7566'],[1,'#364542']]));
  }
  function body(c){
    // Body dimensions use world pixels. The floor flange, impulse pipe, and
    // bolted lugs explain how the gauge sits in front of the distant press.
    pipe(c,14,24,3,46);pipe(c,20,34,2.8,36);
    for(const y of [37,52,62]){
      plate(c,13.6,y,4,.95,'#b0a88a');plate(c,13.3,y+1,4.5,1,'#525f54');
    }
    plate(c,11,68.8,14,2.4,'#374541');plate(c,12,68.5,12,.8,'#9b947d');
    plate(c,9,10,19,15,'#303d3b');plate(c,10,10,17,1.2,'#757d6a');
    for(const x of [9.3,26.5])for(const y of [11.7,23.2])screw(c,x,y);
    const x=18,y=14;
    disc(c,x+.7,y+.8,11.5,'#202e2d');
    disc(c,x,y,11,mix(c,8,2,27,26,[[0,'#d3c09a'],[.22,'#a18b68'],[.43,'#4b534b'],[.72,'#8a785e'],[1,'#555644']]));
    disc(c,x,y,9.6,'#263936');
    disc(c,x,y,8.85,mix(c,12,4,24,24,[[0,'#c6bb96'],[.44,'#d6ceb1'],[1,'#858b78']]));
    arc(c,x,y,7.4,Math.PI*1.68,Math.PI*1.88,'#aa6049',1.65);
    for(let i=0;i<=12;i++){
      const a=(.64+i*1.23/12)*Math.PI,cs=Math.cos(a),sn=Math.sin(a),inner=i%3===0?5.6:6.35;
      line(c,x+cs*inner,y+sn*inner,x+cs*7.55,y+sn*7.55,'#444e45',i%3===0?.75:.48);
    }
    for(let i=0;i<42;i++){
      const angle=(i*2.4)%turn,radius=2+(i*11%32)/5;
      plate(c,x+Math.cos(angle)*radius,y+Math.sin(angle)*radius,.5,.45,i%3?'#837d6440':'#f1dfb24a');
    }
    // Enamel maker's lozenge, a worn gasket and a glass reflection kept away
    // from the end of the needle at full pressure.
    plate(c,x-2.3,y+4.4,4.6,.55,'#717a68');plate(c,x-1.5,y+5.5,3,.45,'#8e947d');
    arc(c,x,y,9.1,Math.PI*.98,Math.PI*1.45,'#e6dfbb',.5);
    arc(c,x,y,8.15,Math.PI*.84,Math.PI*1.15,'#ebebce88',.65);
    // Exhaust cock, bronze body and gland nut. The polished spindle below
    // slides through this actual seal.
    plate(c,12,26,12,4.5,mix(c,11,25,26,31,[[0,'#b39b72'],[.32,'#8b795c'],[.6,'#61685a'],[1,'#3b4b43']]));
    plate(c,13.4,30,8.2,1.4,'#aea383');plate(c,16,31.4,5,1.1,'#394c47');
    pipe(c,21,24,2,3);plate(c,23,26.5,5,2,'#807f69');plate(c,26.5,24.5,2,3.4,'#8d8e77');
    plate(c,26,23.8,3.1,1.3,'#505e53');plate(c,26.5,23.5,2.1,.6,'#bbb399');
  }
  function housing(c,floor){
    if(!manifold){
      manifold=root.document.createElement('canvas');manifold.width=68;manifold.height=144;
      const paint=manifold.getContext('2d');paint.scale(2,2);body(paint);
    }
    c.drawImage(manifold,gaugeX-18,floor-71,34,72);
  }
  function impact(s,event){
    if(s.room!==9||event.type!=='impact'||!event.ram)return;
    const crusher=s.enemies?.find(e=>e.kind==='crusher'&&e.hp>0);
    if(crusher)hits.set(crusher,{time:s.t,x:event.x,direction:event.dx<0?1:-1});
  }
  function pressure(crusher,elapsed,reduced){
    if(!crusher)return .05;
    if(crusher.phase==='tell'){
      // The gauge fills only during the core's committed 0.7 s pre-charge.
      return reduced ? .84 : .37+.56*clamp((crusher.t%7.8-2.3)/.7);
    }
    if(crusher.phase==='attack')return .98;
    if(crusher.phase==='stunned')return .12+(reduced?0:.69*(1-clamp(elapsed/.53))**2);
    return .22;
  }
  function readout(c,crusher,elapsed,reduced,floor){
    const p=pressure(crusher,elapsed,reduced),cy=floor-57;
    const a=(.64+1.23*p)*Math.PI,cs=Math.cos(a),sn=Math.sin(a);
    line(c,gaugeX-cs*2.7,cy-sn*2.7,gaugeX+cs*6.75,cy+sn*6.75,'#303a35',1.15);
    disc(c,gaugeX,cy,1.45,'#8b6650');disc(c,gaugeX-.2,cy-.2,.6,'#c4af82');
    // The plate beneath the gland descends on charge and returns when pressure
    // vents. It remains well above the rover and the floor warning chevrons.
    const stroke=crusher?.phase==='attack'?5.6:crusher?.phase==='tell'?1.3:crusher?.phase==='stunned'?2.6*(1-clamp(elapsed/.35)):2;
    pipe(c,gaugeX-.75,cy+18.3,2,1.7+stroke);
    plate(c,gaugeX-2.5,cy+20+stroke,5.5,1.35,'#9fa48c');plate(c,gaugeX-2,cy+21.35+stroke,4.6,1.1,'#656e5e');
    line(c,gaugeX+1.25,cy+20.6+stroke,gaugeX+7.6,cy+20.3,'#4b5a50',1.45);
    line(c,gaugeX+1,cy+20.3+stroke,gaugeX+7.6,cy+20,'#a4a18a',.6);
    screw(c,gaugeX+7.6,cy+20.2);
    const lamp=crusher?.phase==='tell'?'#e8ba73':crusher?.phase==='attack'?'#e5996e':crusher?.phase==='stunned'?'#91bca2':crusher?'#a8ac88':'#5f7065';
    plate(c,gaugeX+5,cy+12.7,2.8,1.6,'#3a4941');plate(c,gaugeX+5.5,cy+12.9,1.8,.9,lamp);
    // A compact sight glass on the far buffer repeats the same pressure for
    // players who approach from the freight landing, outside the dial's view.
    const sx=372,sy=floor-48;
    plate(c,sx-.4,sy+1,3.7,14,'#687162');
    plate(c,sx-1.4,sy,5.4,13.8,'#34433d');plate(c,sx-.7,sy+.7,1,12,'#928e72');
    plate(c,sx+.7,sy+1.5,1.9,10.4,'#202f2d');plate(c,sx+.7,sy+11.8-p*9,1.9,p*9,lamp);
    for(const y of [sy+.6,sy+12.6])plate(c,sx-1.5,y,5.5,.9,'#a49c7e');
    plate(c,sx+.9,sy+2,.45,6,'#b0ba9a88');
  }
  function exhaust(c,floor,age){
    c.save();c.lineCap='round';
    for(let i=0;i<6;i++){
      const u=(age-i*.042)/.46;
      if(u<=0||u>=1)continue;
      const x=gaugeX+9.6+(1+i*.35)*u+2.4*u*u,y=floor-48-u*(9+i*.65);
      c.globalAlpha=(1-u)*.35;
      c.strokeStyle=i%2?'#b7c6b8':'#9eada5';c.lineWidth=.55+u*1.6;
      c.beginPath();c.moveTo(x,y);c.bezierCurveTo(x-1.2,y-1.1,x+1+u*1.2,y-2.1,x+.7+u*1.6,y-3.1-u);c.stroke();
    }
    c.restore();
  }
  function footing(c,hit,age,floor,reduced){
    if(age<0||age>.62||!Number.isFinite(hit.x))return;
    const inward=hit.direction;
    c.save();
    if(reduced){
      if(age<.14)line(c,hit.x,floor+1,hit.x+inward*6,floor+1,'#a1977e',.7);
    }else{
      // Only the contacted rail joint reacts. The pulse stays on the lower
      // face of the bed, so it can never be confused with a damaging shot.
      const t=age/.62,radius=3+33*(1-(1-t)**2);
      const left=inward>0?hit.x:0,width=inward>0?384-hit.x:hit.x;
      c.beginPath();c.rect(left,floor+.6,width,5.6);c.clip();
      c.globalAlpha=(1-t)*.54;c.strokeStyle='#bfb79c';c.lineWidth=.75;
      c.beginPath();c.ellipse(hit.x,floor+.1,radius,1.1+2.7*t,0,0,Math.PI);c.stroke();
    }
    c.restore();
    if(reduced)return;
    for(let i=0;i<10;i++){
      const t=(age-(i%3)*.025)/(.24+.05*(i%4));
      if(t<=0||t>=1)continue;
      const x=hit.x+inward*(1.2+(2+i%6)*t),y=floor-3.7-(2+i%4)*4*t*(1-t)+t*3.7;
      c.save();c.globalAlpha=(1-t)*.6;
      line(c,x,y,x+inward*(.4+i%3*.3),y+.2,i%3?'#b2a48b':'#809087',.5+i%2*.25);c.restore();
    }
  }
  function draw(c,s,floor,active){
    if(s.room!==9)return;
    const crusher=s.flags.depotClear?null:s.enemies?.find(e=>e.kind==='crusher'&&e.hp>0);
    // Neighbor previews use their own resident enemy for a static dial. A hit
    // in another room or in the preceding campaign can never replay here.
    const hit=active&&crusher?hits.get(crusher):null,age=hit?s.t-hit.time:Infinity,reduced=!!motion?.matches;
    c.save();housing(c,floor);readout(c,crusher,age,reduced,floor);
    if(hit&&age>=0&&age<=.71){
      if(!reduced)exhaust(c,floor,age);
      footing(c,hit,age,floor,reduced);
    }
    c.restore();
  }
  root.DeepRelayPress={draw,impact};
})(typeof window==='object'?window:globalThis);
