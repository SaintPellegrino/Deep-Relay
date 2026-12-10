/* Conveyor Gallery. The pilot works inside the upper gallery. The ore tippler
   runs on a separate pair of inclined rails, beneath the vehicle crossing. */
(function(root){
  'use strict';
  const turn=Math.PI*2;
  const motion=root.matchMedia?.('(prefers-reduced-motion: reduce)');
  const stamps=new Map();
  let materialPainting;

  function plate(c,x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h);}
  function line(c,x,y,endX,endY,color,width=1){
    c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(x,y);c.lineTo(endX,endY);c.stroke();
  }
  function shape(c,points,color){
    c.fillStyle=color;c.beginPath();c.moveTo(points[0],points[1]);
    for(let i=2;i<points.length;i+=2)c.lineTo(points[i],points[i+1]);
    c.closePath();c.fill();
  }
  function ellipse(c,x,y,rx,ry,color){
    c.fillStyle=color;c.beginPath();c.ellipse(x,y,rx,ry,0,0,turn);c.fill();
  }
  function wash(c,x,y,endX,endY,stops){
    const g=c.createLinearGradient(x,y,endX,endY);
    stops.forEach(([n,color])=>g.addColorStop(n,color));return g;
  }
  function bearing(c,x,y,r){
    ellipse(c,x,y+.6,r+.4,r+.4,'#172629');ellipse(c,x,y,r,r,'#a79b79');
    ellipse(c,x+.15,y+.25,r*.7,r*.7,'#535751');ellipse(c,x,y,r*.3,r*.3,'#c9ba90');
  }
  function stamp(c,id,x,y,w,h,paint){
    let image=stamps.get(id);
    if(!image||image.width!==w*2||image.height!==h*2){
      image=root.document.createElement('canvas');image.width=w*2;image.height=h*2;
      const ink=image.getContext('2d');ink.scale(2,2);paint(ink);stamps.set(id,image);
    }
    c.drawImage(image,x,y,w,h);
  }
  function wear(c,x,y,w,h,count,seed,colors){
    // Pigment accumulates in short, irregular islands along the die-cast faces.
    let n=seed>>>0;
    function next(){n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;}
    for(let i=0;i<count;i++){
      const xx=x+next()*w,yy=y+next()*h,dx=.45+next()*2.2;
      plate(c,xx,yy,Math.min(dx,x+w-xx),.35+next()*.65,colors[Math.floor(next()*colors.length)]);
    }
  }
  function weatheredSteel(c,x,y,w,h,sample,warm=false,opacity=.26){
    if(!materialPainting||w<2||h<1)return;
    const col=materialPainting.naturalWidth/2,row=materialPainting.naturalHeight/2;
    const sw=Math.min(col-3,w*1.9),sh=Math.min(row-3,h*1.9);
    const sx=(warm?col:0)+1+((sample*71)%(Math.max(1,Math.floor(col-sw-2))));
    const sy=row+1+((sample*43)%(Math.max(1,Math.floor(row-sh-2))));
    c.save();c.imageSmoothingEnabled=true;c.globalCompositeOperation='soft-light';c.globalAlpha=opacity;
    c.drawImage(materialPainting,sx,sy,sw,sh,x,y,w,h);c.restore();
  }
  function girder(c,x,y,ex,ey,size){
    line(c,x,y+.7,ex,ey+.7,'#152b2f',size+1);
    line(c,x,y,ex,ey,'#445153',size);
    line(c,x,y-size*.37,ex,ey-size*.37,'#82908a',.65);
  }
  function rock(c,x,y,size,index){
    const q=index%3,tones=[['#503f37','#976f55','#c39c72'],['#3f4844','#6c766c','#a7ab89'],['#453c37','#796049','#b69669']][q];
    shape(c,[x-size,y,x-size*.65,y-size*.68,x+size*.22,y-size,x+size*.88,y-size*.49,x+size,y+.2],tones[0]);
    shape(c,[x-size*.75,y-size*.28,x-size*.62,y-size*.64,x+size*.2,y-size*.94,x+size*.12,y-size*.34],tones[1]);
    line(c,x-size*.5,y-size*.66,x+size*.18,y-size*.9,tones[2],.55);
  }
  function windingGear(c,x,y,r){
    plate(c,x-r*.65,y-r-3,r*1.3,2.9,'#283c3c');
    girder(c,x-r*.8,y+r+3,x-r*.34,y,.95*r);
    girder(c,x+r*.8,y+r+3,x+r*.38,y+1,.8*r);
    ellipse(c,x,y,r+1,r+1,'#273736');
    ellipse(c,x,y,r,r,wash(c,x-r,y-r,x+r,y+r,[[0,'#b0a07b'],[.21,'#7b806b'],[.38,'#485952'],[.72,'#7b7966'],[1,'#3a4440']]));
    ellipse(c,x,y,r*.81,r*.82,'#314441');
    for(let i=0;i<6;i++){
      const a=i*turn/6-.13,cs=Math.cos(a),sn=Math.sin(a);
      line(c,x+cs*r*.19,y+sn*r*.19,x+cs*r*.77,y+sn*r*.77,'#828675',r*.15);
      line(c,x+cs*r*.32,y+sn*r*.32-.4,x+cs*r*.75,y+sn*r*.75-.4,'#adb096',.65);
    }
    bearing(c,x,y,r*.26);
  }

  // Built at the game's 2x backing resolution so the narrow stamped flanges,
  // window reflections and worn panel edges survive the camera translation.
  function paintHouse(c,w,h){
    const glassY=12,bottom=h-9,sill=h-5;
    c.save();c.beginPath();c.rect(0,0,w,h);c.clip();
    plate(c,0,0,w,h,'#202e31');
    plate(c,2,1,w-4,h-3,wash(c,0,0,0,h,[[0,'#67716a'],[.12,'#3c4948'],[.62,'#29393b'],[1,'#46514b']]));
    plate(c,5,5,w-10,bottom-1,'#142428');
    plate(c,7,glassY,w-14,bottom-glassY,wash(c,0,glassY,w,bottom,[[0,'#29403f'],[.34,'#1a3235'],[.63,'#44615a'],[.81,'#343f3a'],[1,'#7c6a4d']]));
    // A long set of roof lights gives the sorting floor a single light source.
    for(const x of [15,48,81,114,147,180]){
      plate(c,x,7,24,4,'#192e31');plate(c,x+.5,7.5,23,2.2,'#a0ac96');
      plate(c,x+2,8,18,1,'#d9d7ad');plate(c,x+13,7,1,4,'#465653');
      shape(c,[x+2,11,x+19,11,x-6,bottom,x-18,bottom],'rgba(193,203,163,.06)');
    }
    // A recessed service floor, take-up wheel and hanging cables give the
    // control house an interior even when the camera is close to the ceiling.
    shape(c,[8,glassY+7,w-9,glassY+1,w-9,glassY+5,8,glassY+11],'#374b49');
    for(let i=0;i<5;i++){
      const x=19+i*27;
      line(c,x,glassY+8,x-2,bottom-6,'#314844',2.3);
      line(c,x-.6,glassY+8,x-2.6,bottom-6,'#68796b',.6);
    }
    windingGear(c,w*.25,h*.46,10);windingGear(c,w*.465,h*.38,5);
    line(c,w*.25, h*.46-10,w*.465,h*.38-5,'#95977a',.75);
    line(c,w*.25,h*.46+10,w*.465,h*.38+5,'#384c47',1);
    // Riveted bin, feed chute and cheek plates belong behind the glass.
    const bin=w-62;
    for(const x of [bin+7,bin+45]){
      girder(c,x,glassY+4,x+2,bottom,3.8);
      girder(c,x,glassY+13,x===bin+7?bin+42:bin+10,bottom,2.2);
    }
    shape(c,[bin,12,w-9,12,w-12,28,w-25,39,w-38,39,bin+3,25],wash(c,bin,12,w-10,38,[[0,'#83918a'],[.2,'#4b5d59'],[.52,'#777a64'],[1,'#342f2b']]));
    shape(c,[bin+4,16,w-13,16,w-16,24,bin+6,24],'#49554f');
    for(let i=0;i<4;i++)line(c,bin+9+i*10,16,bin+10+i*9,25,'#a49b7b',.8);
    line(c,bin+3,25,w-15,25,'#a59979',.8);plate(c,w-37,39,13,3,'#928367');
    weatheredSteel(c,bin+5,13,w-17-bin,12,11,true,.7);
    wear(c,bin+6,15,w-17-bin,9,50,727,['#84927b55','#bdaf874d','#333f3555']);
    for(const x of [bin+5,bin+23,bin+38,w-14])bearing(c,x,14.5,.85);
    // A chain conveyor comes up through the left-hand sorting windows.
    const beltEnd=w*.66,landing=h*.53;
    girder(c,4,bottom-2,beltEnd,landing,6.5);
    line(c,4,bottom-5,beltEnd,landing-3.3,'#a4a790',1);
    for(let i=0;i<13;i++){
      const t=(i+.3)/13,x=5+t*(beltEnd-7),y=bottom-5+t*(landing-bottom+1.7);
      if(i%4!==1)rock(c,x,y-.15,2+(i*7%5)*.48,i);
      if(i%2===0)bearing(c,x,y+3.8,1.25);
    }
    girder(c,beltEnd-1,landing,w-29,43,4);
    // The belt has roller hangers, an inspection cage, and a low counterweight.
    for(let i=0;i<5;i++){
      const x=14+i*25,y=bottom-1+(landing-bottom)*x/beltEnd;
      line(c,x,y+1,x-3,bottom,'#40504a',1.55);line(c,x-3,y+1,x-4,bottom,'#75816c',.65);
    }
    wear(c,8,glassY,w-16,bottom-glassY,480,317,['#a3b1991c','#182f351e','#6c8c791f']);
    // Damp glass. Keep most panes quiet enough to read the machinery beneath.
    for(let x=9,i=0;x<w-12;x+=23,i++){
      const right=Math.min(x+18,w-8),sheen=wash(c,x,glassY,right,bottom,[[0,'rgba(170,204,185,.14)'],[.45,'rgba(105,165,151,.03)'],[1,'rgba(8,25,28,.2)']]);
      plate(c,x,glassY,right-x,bottom-glassY,sheen);
      if(i===1||i===4||i===7){
        shape(c,[x+10,glassY,x+14,glassY,x+4,glassY+17,x+2,glassY+16],'rgba(206,215,185,.12)');
      }
      if(right<w-9){
        plate(c,x+19,glassY,3.2,bottom-glassY+1,'#233539');
        plate(c,x+19,glassY,1,bottom-glassY+1,'#89958a');
        plate(c,x+21,glassY+1,.7,bottom-glassY,'#526460');
      }
    }
    for(const edge of [2,w-6]){
      plate(c,edge,4,4,h-6,'#576660');line(c,edge,4,edge,h-3,'#abb09a',.7);
      weatheredSteel(c,edge,4,4,h-6,edge,false,.8);
      for(const cy of [9,h*.48,bottom])bearing(c,edge+2,cy,.85);
    }
    // Heavy lower sill is part of the solid roof over the pilot passage.
    plate(c,0,bottom,w,h-bottom,wash(c,0,bottom,0,h,[[0,'#8b9181'],[.18,'#4e5a55'],[.28,'#364641'],[.76,'#4b5348'],[1,'#273637']]));
    plate(c,0,sill,w,.65,'#929079');plate(c,0,h-1.25,w,1.25,'#232e2e');
    weatheredSteel(c,0,bottom,w,h-bottom,13,false,.7);
    wear(c,4,bottom+1.6,w-9,h-bottom-2.7,160,811,['#a79e7b50','#4c4f4144']);
    for(let x=12;x<w-5;x+=23){bearing(c,x,bottom+3,1);plate(c,x+4,bottom+1.6,6+(x%4),.5,'#9d9d83');}
    line(c,1,1,w-2,1,'#a1a48e',1);line(c,4,4,w-5,4,'#67796e',1);
    c.restore();
  }
  function sortingHouse(c,roof){
    const height=Math.min(66,roof.h),width=roof.w;
    stamp(c,'house',roof.x,roof.y+roof.h-height,width,height,paint=>paintHouse(paint,width,height));
  }

  function drawWell(c,g){
    const {x,y,w}=g.gap,depth=62;
    c.save();c.beginPath();c.rect(x,y,w,depth);c.clip();
    plate(c,x,y,w,depth,wash(c,x,y,x+w,y+depth,[[0,'#26383a'],[.25,'#142b31'],[.65,'#12262b'],[1,'#302c29']]));
    weatheredSteel(c,x,y,w,depth,5,false,.84);
    // Vertical weld lines and lagged pipes recede behind the inclined ways.
    for(let i=0;i<7;i++){
      const px=x+8+i*22;
      plate(c,px,y,1,depth,'#32403d');plate(c,px+1,y+.5,.5,depth,'#49605a');
      for(let j=0;j<3;j++)plate(c,px+2,y+4+j*14,1,.7,'#737b68');
    }
    for(const [dx,dy] of [[33,26],[99,30]]){
      const xx=x+dx,yy=y+dy;
      plate(c,xx,yy,3,depth-dy,wash(c,xx,0,xx+3,0,[[0,'#4b544b'],[.4,'#827f67'],[1,'#1d383a']]));
      for(let j=2;j<29;j+=11)plate(c,xx-.6,yy+j,4,1.3,'#718176');
    }
    wear(c,x,y,w,depth,560,128,['#89907719','#65756c2a','#0a202625']);
    // Tapered end walls and inclined rails reveal where the truck starts.
    for(const [side,sign] of [[x,1],[x+w,-1]]){
      shape(c,[side,y,side+sign*9,y+8,side+sign*15,y+depth,side,y+depth],'#394441');
      line(c,side+sign*7,y+9,side+sign*14,y+depth,'#66716a',1);
      for(let step=12;step<depth;step+=8){
        const dx=step*.17;line(c,side,y+step,side+sign*(6+dx),y+step+1,'#202f31',1);
      }
    }
    for(const offset of [13,48,84,119]){
      const rail=x+offset;
      line(c,rail,y+6,rail+42,y+43,'#122328',4.5);
      line(c,rail,y+5,rail+42,y+42,'#63706b',2.5);
      line(c,rail,y+4.5,rail+42,y+41.5,'#929382',.65);
      for(let i=0;i<3;i++){
        const ax=rail+8+i*10,ay=y+11+i*9;
        shape(c,[ax-2,ay+1,ax-.5,ay-1,ax+4,ay-1.5,ax+2,ay+1.4],'#53615b');
        plate(c,ax+1,ay-.8,1,.6,'#a3a08a');
      }
    }
    plate(c,x+13,y+45,w-22,5,'#15262a');line(c,x+13,y+45,x+w-9,y+45,'#52605a',.8);
    c.restore();
  }
  function hangers(c,g){
    const roofBottom=g.roof.y+g.roof.h,deck=g.catwalk;
    for(const x of [deck.x+4,deck.x+deck.w-4]){
      const sign=x<deck.x+deck.w/2?1:-1;
      line(c,x+sign*8,roofBottom,x,deck.y,'#223533',1.7);
      line(c,x+sign*8+.45,roofBottom,x+.45,deck.y,'#859083',.65);
    }
    for(const [i,b] of g.steps.entries()){
      const sign=i===0?1:-1,inner=sign===1?b.x+b.w-2:b.x+2;
      girder(c,inner-sign*(b.w-4),b.y+14,inner,b.y+3,2.2);
      plate(c,inner-sign*(b.w-4)-2,b.y+9,4,7,'#475953');
    }
  }
  function drawBack(c,s,core){
    if(s.room!==8||!core.ORE_GALLERY)return;
    const painting=root.DeepRelayEnvironment?.getMaterialPainting?.();
    if(painting&&painting!==materialPainting){materialPainting=painting;stamps.clear();}
    const g=core.ORE_GALLERY,{x,y,w}=g.gap;
    c.save();
    stamp(c,'well',x,y,w,62,paint=>{paint.translate(-x,-y);drawWell(paint,g);});
    hangers(c,g);c.restore();
  }

  function consoleAt(c,box,progress,docked){
    const x=box.x,y=box.y,w=box.w,h=box.h;
    const lamp=docked?'#abedbd':progress>0?'#f1b967':'#f2c97d';
    // The task lamp marks the pilot station from either bank. A narrow hood
    // and spill over the meter keep the route markers out of the playing lane.
    const lampX=x+w*.42;
    shape(c,[lampX-4,y-1,lampX+3,y-1,lampX+11,y+h,lampX-12,y+h],wash(c,0,y-1,0,y+h,[[0,'rgba(240,198,126,.24)'],[1,'rgba(240,198,126,.025)']]));
    plate(c,lampX-3.5,y-2.4,6.5,1.5,'#4b524a');plate(c,lampX-2.8,y-1.3,5.1,.7,'#ead6a2');
    plate(c,x-.8,y+h-2,w+1.6,2,'#788376');
    plate(c,x+2,y+7,w-4,h-8,'#3f4f49');line(c,x+3,y+8,x+3,y+h-2,'#a19b7a',.8);
    shape(c,[x-1,y+3,x+1.2,y+.5,x+w-1,y+.5,x+w+1,y+2.5,x+w,y+10,x-1,y+10],wash(c,x,y,x+w,y+9,[[0,'#c1b189'],[.22,'#746d55'],[.66,'#566059'],[1,'#333b37']]));
    plate(c,x+1,y+2,w-2,5,'#263734');plate(c,x+1.5,y+2.5,4.6,3.1,'#597569');
    plate(c,x+2.2,y+3.1,3.2,.6,lamp);plate(c,x+3.1,y+4.4,2,.55,'#9b9980');
    // Visible brass lever in either endpoint, with a different silhouette.
    const pivot=x+w-2,dx=-2+progress*3,dy=-2.5+progress*4.5;
    bearing(c,pivot,y+7.3,1.7);line(c,pivot,y+7,pivot+dx,y+4+dy,'#c0b491',1.1);
    ellipse(c,pivot+dx,y+4+dy,1.65,1.05,docked?'#76b89e':'#df9a59');
    plate(c,x+1.2,y+8.5,3.2,.7,'#c8b080');
  }
  function saddle(c,x,y,sign,progress){
    c.save();c.translate(x,y);c.scale(sign,1);
    shape(c,[-6,-.1,.1,-.1,.1,6,3.5,8,3,11,-4,11,-6,8],'#364740');
    shape(c,[-6,0,0,0,0,2,-5,2],'#c1ac80');
    bearing(c,-2.8,5.3,1.45);
    const extension=Math.max(0,(progress-.88)/.12)*3.8;
    plate(c,-2,7,2.8+extension,1.9,'#bcc2aa');
    plate(c,-5,1,1.6,1,progress===1?'#a1d9ad':'#dfac69');c.restore();
  }
  function wheel(c,x,y,angle){
    ellipse(c,x,y,3.9,3.9,'#1e2928');ellipse(c,x,y-.2,3.3,3.3,'#a4a18a');
    ellipse(c,x,y-.15,2.55,2.55,'#45514b');
    for(let i=0;i<3;i++){
      const a=angle+i*turn/3;
      line(c,x+Math.cos(a)*.8,y+Math.sin(a)*.8,x+Math.cos(a)*2.3,y+Math.sin(a)*2.3,'#879084',.65);
    }
    ellipse(c,x,y,1,1,'#c0b494');
  }
  function haulCable(c,gap,cart){
    const x=gap.x+4,y=gap.y+8.5,hook=cart.x+10,fairlead=cart.y+6;
    line(c,x,y+.8,hook,fairlead+.8,'#1e302f',1.8);
    line(c,x,y,hook,fairlead,'#9b9c87',.8);
    const links=Math.floor(Math.hypot(hook-x,fairlead-y)/3);
    for(let i=1;i<links;i++){
      const f=i/links;line(c,x+(hook-x)*f,y+(fairlead-y)*f-.4,x+(hook-x)*f+.4,y+(fairlead-y)*f+.4,'#4e615a',.65);
    }
    plate(c,x-3.5,y-2.2,7,5.6,'#555c50');wheel(c,x,y,cart.progress*12);
  }
  function tippler(c,cart){
    const {x,y,w,progress}=cart;
    const tipped=Math.max(0,Math.min(1,(progress-.15)/.68));
    const smooth=tipped*tipped*(3-2*tipped),height=10*(1-smooth);
    c.save();c.translate(x,y);
    // Main longitudinal truss on the far side of the open wheel frame.
    shape(c,[14,4,w-14,4,w-18,10,19,10],'#243735');
    for(let pitch=19;pitch<w-24;pitch+=14){
      line(c,pitch,9,pitch+6,4,'#8a8472',1);
      line(c,pitch+6,4,pitch+13,9,'#575d51',1.35);
    }
    line(c,18,10,w-18,10,'#7f806e',1);line(c,20,10.7,w-19,10.7,'#364640',.6);
    // Rail chassis and equalized wheel pairs. Wheels turn with travel, even on
    // reduced motion. Their orientation is a function of position, never time.
    for(const wx of [10,19,w-19,w-10]){
      wheel(c,wx,8.2,-progress*8.4);plate(c,wx-2.5,4.5,5,1.3,'#696c5d');
    }
    shape(c,[.5,2,4,.5,w-4,.5,w-.5,2,w-3,7,w-8,8,w-13,6,13,6,9,8,3,7],'#303c39');
    plate(c,3,2,w-6,3.5,wash(c,0,1,0,6,[[0,'#9c8a69'],[.25,'#9b8059'],[1,'#514d40']]));
    line(c,15,6,w-15,6,'#a49c80',.7);
    for(let p=16;p<w-13;p+=18){
      plate(c,p,5,4,1.4,'#4e544a');plate(c,p+.4,4.5,3,.55,'#c5b596');
    }
    // Three hinged skips on a common chassis. Their fluted backs rotate up
    // after discharge to become the pale, continuous running deck.
    const margin=4,span=(w-2*margin)/3;
    for(let i=0;i<3;i++){
      const left=margin+i*span,right=left+span-1;
      const lift=height*(i===1?1.12:.92),rim=-lift,paint=i===1?'#986449':'#98654a';
      if(height>.3){
        c.save();c.beginPath();c.rect(left,rim-6,right-left,lift+8);c.clip();
        for(let j=0;j<7;j++){
          const size=(2.6+((j*7+i*5)%6)*.52)*(1-smooth);
          rock(c,left+4+j*(span-9)/6,rim+.45+smooth*8,size,i+j);
        }
        c.restore();
      }
      shape(c,[left-1,rim,left+span-1,rim,right-3,3.1,left+5,3.1],wash(c,0,rim,0,4,[[0,'#c08e64'],[.12,paint],[.54,'#80513d'],[1,'#523e34']]));
      line(c,left+1,rim+.5,right-1,rim+.5,'#e3b988',.75);
      if(lift>1){
        // Lip, casting returns and ochre scale break up the repeated skip shape.
        shape(c,[left+1,rim+1,left+5,rim+1,left+7,2.5,left+4.7,2.5],'#9e7859');
        shape(c,[right-5,rim+1,right-1,rim+1,right-3.5,2.6,right-7,2.6],'#594535');
        for(let j=0;j<3;j++){
          const py=rim+1.6+(lift-1.1)*(.2+j*.21),px=left+8+(i*6+j*5)%16;
          line(c,px,py,px+3+j*2,py-.3,'#c49c7244',.6);
        }
        weatheredSteel(c,left+4,rim+1,span-11,lift,7+i,true,.86);
        if(!cart.moving)wear(c,left+5,rim+1,span-13,lift,45,945+i,['#c09d6e55','#483c343b','#8c847745']);
      }
      for(let j=1;j<=4;j++){
        const rib=left+j*span/5;
        line(c,rib,rim+1,rib+(j<3?.9:-.9),2.3,'#553d34',1.4);
        line(c,rib-.7,rim+.9,rib+(j<3?.24:-1.55),2.3,'#b78a66',.6);
      }
      if(lift>4){
        shape(c,[left+3,rim+2,left+5,rim+2,left+8,rim+4,left+5,rim+4],'#e2ab66');
        line(c,right-9,rim+3,right-5,rim+2.3,'#d0a780',.6);
      }
      bearing(c,left+4,2.5,1.2);bearing(c,right-3,2.5,1.2);
      if(smooth>.02){
        // At rest the bridge surface is exactly cart.y, the collision plane.
        c.save();c.globalAlpha=smooth;
        plate(c,left-1,0,span,2.7,'#a6aaa0');
        plate(c,left-1,.7,span,1.5,'#68766e');
        for(let j=1;j<span-2;j+=3)line(c,left+j,.2,left+j+1.4,1.7,'#46534e',.6);
        c.restore();
      }
    }
    for(const [stop,sign] of [[0,1],[w,-1]]){
      shape(c,[stop,1,stop+3*sign,0,stop+3*sign,5,stop,6],'#c9a16b');
      line(c,stop+sign,1,stop+2*sign,2,'#e8c490',.75);
    }
    c.restore();
  }
  function carriage(c,cart){
    if(cart.moving){tippler(c,cart);return;}
    const top=19,w=cart.w,h=32;
    stamp(c,cart.docked?'locked':'loaded',cart.x,cart.y-top,w,h,paint=>{
      tippler(paint,{...cart,x:0,y:top});
    });
  }
  function loadSpill(c,cart,reduced){
    if(reduced||cart.progress<=.2||cart.progress>=.83)return;
    c.save();
    for(let i=0;i<25;i++){
      const t=(cart.progress-.22-(i%6)*.037)*2.65;
      if(t<=0||t>=1)continue;
      const lane=i%3,x=cart.x+cart.w*(lane+.44)/3+Math.sin(i*9.8)*7+t*(3-i%7),y=cart.y+2+t*t*(12+i%15);
      c.globalAlpha=1-t*.65;rock(c,x,y,1+(i%4)*.27,i);
    }
    c.restore();
  }
  function draw(c,s,core){
    if(s.room!==8||!core.ORE_GALLERY||!core.oreCart)return;
    const g=core.ORE_GALLERY,cart=core.oreCart(s),gap=g.gap;
    c.save();sortingHouse(c,g.roof);
    consoleAt(c,g.switch,cart.progress,cart.docked);
    // The cart's east end is initially hidden by the far embankment.
    c.save();c.beginPath();c.rect(gap.x,gap.y-9,gap.w,72);c.clip();
    haulCable(c,gap,cart);loadSpill(c,cart,motion?.matches);carriage(c,cart);c.restore();
    saddle(c,gap.x,gap.y,1,cart.progress);saddle(c,gap.x+gap.w,gap.y,-1,cart.progress);
    c.restore();
  }
  root.DeepRelayOreGallery={drawBack,draw};
})(typeof window==='object'?window:globalThis);
