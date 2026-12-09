/* Cosmetic weapon sprites and bounded effects. Never changes shots or simulation time. */
(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory();
  else root.DeepRelayWeaponFX=factory();
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const assets={sheet:'art/runtime/weapon07-effects.png'},diagnostics={loaded:[],failed:[],status:'loading'};
  const FRAMES={bolt:[0,0],muzzle:[1,0],armor:[2,0],dust:[3,0],orb:[0,1],chargedMuzzle:[1,1],chargedImpact:[2,1],burst:[3,1],enemyBolt:[0,2],hit:[1,2],spark:[2,2],smoke:[3,2]};
  let sheet=null;const crops={};
  function prepare(){
    const sw=sheet.naturalWidth/4,sh=sheet.naturalHeight/3;
    for(const [name,[column,row]]of Object.entries(FRAMES))crops[name]={x:column*sw,y:row*sh,w:sw,h:sh};
    try{const c=document.createElement('canvas');c.width=sheet.naturalWidth;c.height=sheet.naturalHeight;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(sheet,0,0);const pixels=x.getImageData(0,0,c.width,c.height).data;
      for(const [name,[column,row]]of Object.entries(FRAMES)){let minX=sw,minY=sh,maxX=0,maxY=0;
        for(let y=0;y<sh;y++)for(let xx=0;xx<sw;xx++){const i=((row*sh+y)*c.width+column*sw+xx)*4;if(pixels[i+3]>=100){minX=Math.min(minX,xx);minY=Math.min(minY,y);maxX=Math.max(maxX,xx);maxY=Math.max(maxY,y);}}
        if(maxX>=minX&&maxY>=minY)crops[name]={x:column*sw+minX,y:row*sh+minY,w:maxX-minX+1,h:maxY-minY+1};
      }
    }catch(_){/* file: previews may disallow canvas pixel reads; whole cells remain usable. */}
    diagnostics.frames=Object.fromEntries(Object.entries(crops).map(([name,r])=>[name,{...r}]));
  }
  const ready=typeof Image==='undefined'?Promise.resolve():new Promise(resolve=>{sheet=new Image();sheet.onload=()=>{prepare();diagnostics.loaded.push('sheet');diagnostics.status='ready';resolve();};sheet.onerror=()=>{diagnostics.failed.push(assets.sheet);diagnostics.status='fallback';resolve();};sheet.src=assets.sheet;});
  if(typeof Image==='undefined')diagnostics.status='fallback';
  const LIMITS=Object.freeze({particles:144,trails:144,flashes:18,rings:6});
  const color={white:'#f3f5d6',amber:'#f2b25e',hot:'#fff7b5',cyan:'#99ecdf',blue:'#67bce9',pink:'#f18099',dust:'#99a28a',smoke:'#55716d',rust:'#d39461'};
  // Spacing and lifetime are in world pixels and seconds. Hostile wakes decay
  // quickly so the leading chevron remains the only part that reads as a threat.
  const wakes={
    pistol:{spacing:8,life:.078,spread:.4,width:1,ink:'#c6cea8',fade:'#929f88'},
    pistolCharge:{spacing:5,life:.095,spread:.9,width:1,ink:'#c2f4d9',fade:'#549f9d'},
    cannon:{spacing:4,life:.15,spread:1.5,width:3,ink:'#ffd58c',fade:'#996c60'},
    charge:{spacing:3,life:.18,spread:2.1,width:3,ink:'#b5faf0',fade:'#527eb7'},
    dart:{spacing:4,life:.11,spread:.6,width:1,ink:'#eeadab',fade:'#995772'},
    conductive:{spacing:3,life:.13,spread:1.35,width:1,ink:'#d5efaa',fade:'#679d82'},
    arc:{spacing:3,life:.13,spread:1.7,width:1,ink:'#f0bcf5',fade:'#a276c0'}
  };
  function wakeOf(shot){
    if(shot.enemy)return shot.arc?'arc':shot.conductive?'conductive':'dart';
    if(shot.pilot)return shot.charged?'pistolCharge':'pistol';
    return shot.charged?'charge':'cannon';
  }
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  function sprite(ctx,name,x,y,w,h,angle=0,alpha=1){
    if(!sheet||!sheet.complete||!sheet.naturalWidth)return false;const frame=FRAMES[name];if(!frame)return false;
    const source=crops[name]||{x:frame[0]*sheet.naturalWidth/4,y:frame[1]*sheet.naturalHeight/3,w:sheet.naturalWidth/4,h:sheet.naturalHeight/3},scale=Math.min(w/source.w,h/source.h),dw=source.w*scale,dh=source.h*scale;
    ctx.save();ctx.translate(Math.round(x*2)/2,Math.round(y*2)/2);ctx.rotate(angle);ctx.globalAlpha*=alpha;ctx.imageSmoothingEnabled=false;ctx.drawImage(sheet,source.x,source.y,source.w,source.h,-dw/2,-dh/2,dw,dh);ctx.restore();return true;
  }
  function create({chargeTime=()=>.6}={}){
    const particles=[],trails=[],flashes=[],rings=[];
    let tracks=new WeakMap(),time=0,serial=0;
    function trim(list,limit){if(list.length>limit)list.splice(0,list.length-limit);}
    function random(){serial=(Math.imul(serial+0x6d2b79f5,1664525)+1013904223)|0;return(serial>>>0)/4294967296;}
    function trace(shot,dt){
      const kind=wakeOf(shot),style=wakes[kind],x=shot.x+shot.w/2,y=shot.y+shot.h/2;
      let track=tracks.get(shot);
      if(!track){
        track={x:x-shot.vx*dt,y:y-shot.vy*dt,next:style.spacing*.5,mark:0};
        tracks.set(shot,track);
      }
      const dx=x-track.x,dy=y-track.y,distance=Math.hypot(dx,dy);
      if(distance===0)return;
      const ux=dx/distance,uy=dy/distance;
      // Deposit motes along the actual path, including diagonal and climbing shots.
      for(;track.next<=distance;track.next+=style.spacing){
        const phase=kind==='charge'?Math.sin(track.mark*1.05):track.mark%2?1:-1;
        const offset=phase*style.spread*(.35+random()*.65);
        track.mark++;
        const drift=offset*(kind==='charge'?15:9);
        const life=style.life*(.8+random()*.2);
        trails.push({kind,x:track.x+ux*track.next-uy*offset,y:track.y+uy*track.next+ux*offset,
          vx:-ux*8-uy*drift,vy:-uy*8+ux*drift,ux,uy,offset,life,total:life});
      }
      track.next-=distance;track.x=x;track.y=y;
    }
    function plume(x,y,count,kind,speed,dx=0,dy=0){
      const directional=kind==='spark'&&(dx!==0||dy!==0),heading=Math.atan2(dy,dx);
      for(let i=0;i<count;i++){
        const angle=directional?heading+(random()-.5)*2.6:random()*Math.PI*2;
        const v=speed*(.3+random()*.7),life=(kind==='dust'?.3:.14)+random()*.22;
        particles.push({x,y,vx:Math.cos(angle)*v+dx*speed*.5,vy:Math.sin(angle)*v+dy*speed*.5,life,total:life,kind,size:kind==='smoke'?3:kind==='dust'?1+random():1,gravity:kind==='dust'?50:kind==='smoke'?-14:30});
      }
      trim(particles,LIMITS.particles);
    }
    function debris(x,y,dx,dy,metal,count,force){
      const normal=Math.atan2(-dy,-dx);
      for(let i=0;i<count;i++){
        const direction=normal+(random()-.5)*2.3;
        const speed=(26+random()*54)*force,life=.2+random()*.23;
        particles.push({kind:metal?'shaving':'grit',x,y,
          vx:Math.cos(direction)*speed,vy:Math.sin(direction)*speed,gravity:metal?125:165,
          angle:random()*Math.PI,spin:(random()-.5)*19,size:1+random()*1.6,life,total:life});
      }
      trim(particles,LIMITS.particles);
    }
    function barrelSmoke(x,y,dx,dy,charged){
      // Gas spreads from both sides of the bore; the leading flash stays clear.
      for(const side of [-1,1]){
        const speed=15+random()*8+(charged?9:0),life=.19+random()*.09;
        particles.push({kind:'gas',x:x+dx*3-dy*side*2,y:y+dy*3+dx*side*2,
          vx:dx*13-dy*side*speed,vy:dy*13+dx*side*speed,gravity:-25,
          angle:Math.atan2(dy,dx),spin:side*3.2,size:1.6,life,total:life});
      }
      trim(particles,LIMITS.particles);
    }
    function flash(name,x,y,w,h,duration,angle=0){flashes.push({name,x,y,w,h,life:duration,total:duration,angle});trim(flashes,LIMITS.flashes);}
    function splash(x,y,count,side,reach,pool){
      // Each bead ends when it touches the same sheet of water it came from.
      for(let i=0;i<count;i++){
        const life=.46,vx=side*(10+random()*reach),vy=-(17+random()*reach);
        particles.push({x,y:y-1,vx,vy,gravity:210,waterline:y,life,total:life,kind:'water',size:1});
      }
      trim(particles,LIMITS.particles);
      rings.push({x,y:y-1,water:true,lo:pool.left,hi:pool.right,radius:reach*.36,life:.24,total:.24});trim(rings,LIMITS.rings);
    }
    function emit(e,state={}){
      const x=Number.isFinite(e.x)?e.x:0,y=Number.isFinite(e.y)?e.y:0,dx=e.dx===undefined?1:e.dx,dy=e.dy||0,angle=Math.atan2(dy,dx);
      switch(e.type){
        case'shot':case'charge-shot':{
          const charged=e.type==='charge-shot',size=e.pilot?.52:1.16,reach=(charged?7:4)*size;
          flash(charged?'chargedMuzzle':'muzzle',x+dx*reach,y+dy*reach,(charged?26:17)*size,(charged?18:11)*size,charged?.13:.065,angle);
          plume(x,y,Math.ceil((charged?9:3)*size),charged?'blue':'spark',(charged?55:35)*size,dx,dy);
          if(!e.pilot)barrelSmoke(x,y,dx,dy,charged);
          break;
        }
        case'enemy-shot':case'arc-fire':{
          const arc=e.type==='arc-fire';
          flash('enemyBolt',x,y,arc?11:7,arc?11:7,.065,angle);
          plume(x,y,arc?6:2,arc?'ion':e.conductive?'static':'hostile',arc?37:20);
          break;
        }
        case'impact':{
          const size=e.pilot&&!e.enemy?.64:1,metal=e.material==='metal';
          const spark=e.arc?'ion':e.conductive?'static':'spark';
          flash(metal?'armor':'dust',x,y,(metal?15:18)*size,15*size,metal?.12:.17,metal?angle:0);
          plume(x,y,Math.ceil((e.charged?13:7)*size),metal?spark:'dust',(metal?65:35)*size,-dx,-dy);
          if(!e.enemy&&!e.ram)debris(x,y,dx,dy,metal,e.pilot?2:e.charged?8:5,size);
          if(!metal){
            plume(x,y,e.pilot?1:2,'smoke',11);
            if(e.arc||e.conductive)plume(x,y,4,spark,42,-dx,-dy);
          }
          if(e.charged)flash('chargedImpact',x,y,23*size,23*size,.16);
          break;
        }
        case'hit':{
          const size=e.pilot?.64:1,heavy=e.damage>1,armor=e.armor||e.material==='metal';
          if(e.material==='organic'){
            plume(x,y,Math.ceil((heavy?10:6)*size),'droplet',(heavy?45:30)*size,-dx,-dy);
            flash('hit',x,y,8*size,8*size,.065,angle);
            break;
          }
          const diameter=(heavy?23:15)*size;
          flash(armor?'armor':'hit',x,y,diameter,diameter,.11,angle);
          if(armor)flash('hit',x,y,diameter*.58,diameter*.58,.07);
          plume(x,y,Math.ceil((heavy?10:5)*size),armor?'spark':'blue',(heavy?68:44)*size,-dx,-dy);
          if(armor&&!e.splash)debris(x,y,dx,dy,true,e.pilot?2:5,size);
          break;
        }
        case'destroy':{
          if(e.material==='organic'){
            flash('hit',x,y,13,13,.09);
            plume(x,y,15,'droplet',44,0,-.8);
            plume(x,y,5,'static',26);
          }else{
            const size=clamp(e.size||28,23,39);
            flash('burst',x,y,size,size,.23);
            plume(x,y,19,'spark',75);plume(x,y,8,'smoke',21);
            debris(x,y,0,1,true,6,1.15);
            rings.push({x,y,radius:size*.6,life:.22,total:.22});trim(rings,LIMITS.rings);
          }
          break;
        }
        case'bell-break':case'yard-break':plume(x,y,10,'spark',59);plume(x,y,7,'dust',37);flash('armor',x,y,20,17,.12);break;
        case'shockwave':rings.push({x,y,radius:e.radius||26,life:.32,total:.32,coil:true});trim(rings,LIMITS.rings);plume(x,y,9,'blue',58);break;
        case'jump':case'land':{
          const width=e.pilot?3:12,land=e.type==='land';
          for(const side of [-1,1]){
            const contact=x+side*width;
            if(e.pool&&contact>=e.pool.left&&contact<=e.pool.right)splash(contact,y,land?4:2,side,land?38:22,e.pool);
            else if(!e.metal)plume(contact,y-1,land?3:2,'dust',land?25:17,side,-.8);
          }
          break;
        }
        case'tire-spray':if(e.pool)splash(x,y,2,dx,24,e.pool);break;
        case'exhaust':plume(x,y,1,'smoke',7,0,-.4);break;
        case'hurt':flash('hit',x,y,22,22,.1);plume(x,y,7,'rust',46);break;
        case'upgrade':case'health-upgrade':case'win':case'signal':case'relay':case'repair':plume(x,y,e.type==='upgrade'?15:8,'blue',34);break;
        case'board':plume(x,y,4,'dust',15);break;
        case'room':case'death':clear();break;
      }
    }
    function clear(){particles.length=0;trails.length=0;flashes.length=0;rings.length=0;tracks=new WeakMap();}
    function update(dt,paused=false,shots=[]){
      if(paused)return;dt=clamp(Number(dt)||0,0,.1);time+=dt;
      for(let i=trails.length-1;i>=0;i--){
        const mote=trails[i];
        mote.life-=dt;
        if(mote.life<=0)trails.splice(i,1);
        else {mote.x+=mote.vx*dt;mote.y+=mote.vy*dt;}
      }
      for(const shot of shots)trace(shot,dt);
      trim(trails,LIMITS.trails);
      for(const p of particles){p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=p.gravity*dt;p.vx*=Math.exp(-dt*2);p.life-=dt;
        if(p.kind==='water'&&p.y>=p.waterline)p.life=0;
      }
      for(const list of [particles,flashes,rings]){for(let i=list.length-1;i>=0;i--){if(list!==particles)list[i].life-=dt;if(list[i].life<=0)list.splice(i,1);}}
    }
    function drawTrails(ctx){
      ctx.save();
      for(const mote of trails){
        const style=wakes[mote.kind],remaining=mote.life/mote.total;
        ctx.globalAlpha=remaining*.78;
        ctx.fillStyle=remaining>.58?style.ink:style.fade;
        const x=Math.round(mote.x),y=Math.round(mote.y);
        ctx.fillRect(x,y,1,1);
        if(style.width>1){
          const length=style.width*remaining;
          ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-mote.ux*length,y-mote.uy*length);
          ctx.lineWidth=remaining>.68?1.7:1;ctx.strokeStyle=ctx.fillStyle;ctx.stroke();
        }
        if(mote.kind==='charge'){
          // Two opposing glints wind around the charged tank round's axis.
          ctx.fillStyle='#7096d2';ctx.globalAlpha=remaining*.55;
          ctx.fillRect(Math.round(mote.x+2*mote.uy*mote.offset),Math.round(mote.y-2*mote.ux*mote.offset),1,1);
        }else if((mote.kind==='arc'||mote.kind==='conductive')&&remaining>.58){
          // A short crooked filament between alternate motes gives a bolt an
          // electrical afterimage without lengthening the hostile hitbox.
          ctx.globalAlpha=remaining*.48;ctx.beginPath();ctx.moveTo(x+.5,y+.5);
          ctx.lineTo(Math.round(mote.x-mote.ux+mote.uy*mote.offset)+.5,Math.round(mote.y-mote.uy-mote.ux*mote.offset)+.5);
          ctx.lineTo(Math.round(mote.x-2*mote.ux)+.5,Math.round(mote.y-2*mote.uy)+.5);
          ctx.strokeStyle=style.ink;ctx.lineWidth=1;ctx.stroke();
        }
      }
      ctx.restore();
    }
    function drawShot(ctx,shot){
      const x=shot.x+shot.w/2,y=shot.y+shot.h/2,angle=Math.atan2(shot.vy,shot.vx),charged=!!shot.charged,enemy=!!shot.enemy;
      ctx.save();ctx.translate(Math.round(x*2)/2,Math.round(y*2)/2);ctx.rotate(angle);
      // The short trail follows velocity; its length never resembles another projectile.
      const wake=wakes[wakeOf(shot)],pistol=!!shot.pilot&&!enemy;
      ctx.globalAlpha=.5;ctx.fillStyle=wake.ink;
      ctx.fillRect(pistol?-5:charged?-12:-7,-.5,pistol?4:charged?8:5,pistol?1:2);ctx.globalAlpha=1;
      if(enemy){
        // A split dart reads differently from the player's single straight tracer at any hue.
        ctx.fillStyle='#342743';ctx.fillRect(-6,-2,9,4);
        ctx.beginPath();
        for(const lead of [-3,2]){ctx.moveTo(lead-3,-3);ctx.lineTo(lead,0);ctx.lineTo(lead-3,3);}
        ctx.lineJoin='round';ctx.lineWidth=2.5;ctx.strokeStyle='#462a46';ctx.stroke();
        ctx.lineWidth=1;ctx.strokeStyle=shot.arc||shot.conductive?wake.ink:'#ffd49e';ctx.stroke();
        ctx.restore();return;
      }
      if(pistol){
        ctx.fillStyle=charged?'#467d83':'#797962';ctx.fillRect(-3,-1,6,2);
        ctx.fillStyle=charged?color.cyan:'#eee2b8';ctx.fillRect(-2,-.5,5,1);
        if(charged){ctx.fillStyle=color.white;ctx.fillRect(0,-1.5,2,3);}
        ctx.restore();return;
      }
      // A dark jacket stays legible in the lit pump hall. The nose, driving
      // band and hot base are drawn along the firing vector, including uphill.
      if(charged)ctx.scale(1.16,1.28);
      ctx.fillStyle=charged?'#243a54':'#43313a';
      ctx.beginPath();ctx.moveTo(-6,-3.5);ctx.lineTo(2.5,-3.5);ctx.lineTo(7,-1.5);
      ctx.lineTo(8,0);ctx.lineTo(6,2);ctx.lineTo(2.5,3.5);ctx.lineTo(-6,3.5);ctx.closePath();ctx.fill();
      ctx.fillStyle=charged?'#437e9b':'#aa674b';ctx.fillRect(-5,-2.5,8,5);
      ctx.fillStyle=charged?'#b2e7dc':'#f5c882';ctx.fillRect(-4,-2.5,2,5);
      ctx.fillStyle=charged?'#75c0ce':'#d69b6a';ctx.beginPath();
      ctx.moveTo(2,-2.5);ctx.lineTo(7,0);ctx.lineTo(2,2);ctx.closePath();ctx.fill();
      ctx.fillStyle=charged?'#dff7ef':'#ffedba';ctx.fillRect(-1,-2,4,1);ctx.fillRect(3,-1.5,2,1);
      ctx.fillStyle=charged?'#8fe6ec':'#ffc56a';ctx.fillRect(-7,-2,2,4);
      ctx.fillStyle=charged?'#eefdef':'#ffedb3';ctx.fillRect(-8,-1,2,2);
      if(charged){
        const radius=6+Math.sin(time*28)*.6;
        ctx.strokeStyle=shot.shockwave?color.blue:color.cyan;ctx.globalAlpha=.84;ctx.lineWidth=1;
        ctx.beginPath();ctx.ellipse(1,0,radius+1,radius*.82,0,-1.11,1.11);ctx.stroke();
      }
      ctx.restore();
    }
    function draw(ctx,state={},muzzle){
      ctx.save();
      for(const p of particles){const age=1-p.life/p.total;ctx.globalAlpha=Math.min(1,p.life/.1)*(p.kind==='smoke'?.38:.85);ctx.fillStyle=p.kind==='blue'?color.cyan:p.kind==='dust'?color.dust:p.kind==='smoke'?color.smoke:p.kind==='rust'?color.rust:age<.35?color.hot:color.amber;
        if(p.kind==='ion'||p.kind==='static'||p.kind==='hostile'){
          const style=wakes[p.kind==='ion'?'arc':p.kind==='static'?'conductive':'dart'];
          ctx.fillStyle=age<.45?style.ink:style.fade;ctx.fillRect(Math.round(p.x),Math.round(p.y),2,1);
        }else if(p.kind==='droplet'){
          ctx.fillStyle=age<.42?'#e8ae9f':'#ac7789';ctx.fillRect(Math.round(p.x),Math.round(p.y),age<.4?3:2,age<.4?2:1);
        }else if(p.kind==='water'){
          ctx.fillStyle=age<.45?'#94c9ca':'#629da7';
          ctx.fillRect(Math.round(p.x),Math.round(p.y),1,p.vy< -15?2:1);
        }else if(p.kind==='shaving'||p.kind==='grit'){
          const metal=p.kind==='shaving',length=p.size+(metal?1:0);
          ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.angle+(p.total-p.life)*p.spin);
          ctx.fillStyle=metal?'#815945':'#696962';ctx.fillRect(-length/2,-1,length,metal?1.6:2.1);
          ctx.fillStyle=metal?(age<.3?'#ffe3aa':'#b9a98a'):'#ada78c';
          ctx.fillRect(-length/2,-1,metal?length:1,.8);ctx.restore();
        }else if(p.kind==='gas'){
          const radius=p.size+age*4.5;
          ctx.strokeStyle=age<.35?'#dbccab':'#a4b1ac';ctx.globalAlpha=(1-age)*.48;
          ctx.beginPath();ctx.ellipse(p.x,p.y,radius*.65,radius,p.angle+age*p.spin,-1.9,.95);ctx.lineWidth=1;ctx.stroke();
        }else if(p.kind==='spark'){
          ctx.strokeStyle=ctx.fillStyle;ctx.lineWidth=1;
          ctx.beginPath();ctx.moveTo(p.x-p.vx*.045,p.y-p.vy*.045);ctx.lineTo(p.x,p.y);ctx.stroke();
          if(age<.48){ctx.fillStyle=color.hot;ctx.fillRect(Math.round(p.x),Math.round(p.y),1,1);}
        }else if(p.kind==='smoke'){
          const size=p.size+age*2;
          if(!sprite(ctx,'smoke',p.x,p.y,size,size,0,.6))ctx.fillRect(Math.round(p.x),Math.round(p.y),size,size);
        }else ctx.fillRect(Math.round(p.x),Math.round(p.y),p.size,p.size);
      }
      for(const f of flashes){const life=f.life/f.total;ctx.globalAlpha=1;if(!sprite(ctx,f.name,f.x,f.y,f.w*(.85+life*.15),f.h*(.85+life*.15),f.angle,Math.min(1,life*2))){ctx.save();ctx.translate(f.x,f.y);ctx.rotate(f.angle);ctx.globalAlpha=Math.min(1,life*2);ctx.fillStyle=f.name==='dust'?color.dust:f.name==='chargedMuzzle'||f.name==='chargedImpact'?color.cyan:color.hot;
          if(f.name==='muzzle'||f.name==='chargedMuzzle'){ctx.beginPath();ctx.moveTo(-f.w*.35,0);ctx.lineTo(f.w*.45,0);ctx.lineTo(-f.w*.1,-f.h*.35);ctx.lineTo(0,0);ctx.lineTo(-f.w*.1,f.h*.35);ctx.closePath();ctx.fill();}else{ctx.fillRect(-f.w*.18,-1,f.w*.36,2);ctx.fillRect(-1,-f.h*.18,2,f.h*.36);}ctx.restore();}}
      for(const wave of rings){const progress=1-wave.life/wave.total;ctx.globalAlpha=(1-progress)*.75;
        if(wave.water){
          ctx.fillStyle='#92c7c7';
          const spread=Math.round(wave.radius*progress);
          for(const side of [-1,1]){
            const start=Math.round(wave.x)+side*spread;
            const left=Math.max(start,wave.lo),right=Math.min(start+2,wave.hi);
            if(right>left)ctx.fillRect(left,Math.round(wave.y),right-left,1);
          }
        }else{ctx.strokeStyle=wave.coil?color.blue:color.amber;ctx.lineWidth=1;ctx.beginPath();ctx.arc(wave.x,wave.y,Math.max(1,wave.radius*progress),0,Math.PI*2);ctx.stroke();}
      }
      if(muzzle&&state.charging&&state.charge>0){const charge=clamp(state.charge/chargeTime(state),0,1),pulse=.55+Math.sin(time*32)*.2;ctx.globalAlpha=pulse;ctx.strokeStyle=charge>=1?color.white:color.cyan;ctx.lineWidth=1;ctx.beginPath();ctx.arc(muzzle.x,muzzle.y,2+charge*3,-time*12,-time*12+4.6);ctx.stroke();ctx.fillStyle=color.white;ctx.fillRect(muzzle.x-1,muzzle.y-1,2,2);}
      ctx.restore();
    }
    return{emit,update,clear,draw,drawShot,drawTrails,get diagnostics(){return{particles:particles.length,trails:trails.length,flashes:flashes.length,rings:rings.length,time,limits:LIMITS};},get snapshot(){return{particles:particles.map(p=>({...p})),trails:trails.map(p=>({...p})),flashes:flashes.map(f=>({...f})),rings:rings.map(r=>({...r}))};}};
  }
  return{version:28,create,ready,assets,frames:FRAMES,diagnostics,LIMITS};
});
