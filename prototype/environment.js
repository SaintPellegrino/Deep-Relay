/* Visual world materials and atmosphere. Collision remains entirely in core.js. */
(function(root){
  'use strict';
  const W=384,HUD=24,VIEW_BOTTOM=201;
  const BACKDROP_ZOOM=1.125, BACKING_SCALE=2;
  const assets={dock:'art/runtime/service-dock21.png',sump:'art/runtime/pump-house28.png',induction:'art/runtime/induction21.png',background:'art/runtime/world05-backdrop.png',mossworks:'art/runtime/mossworks08-backdrop.png',canopy:'art/runtime/canopy12-backdrop.png'};
  // Each room borrows a different architectural view from the same source world.
  // Crops maintain source aspect; no room repeats the complete backdrop by default.
  const roomFrames={
    0:{x:0,y:.08,w:1,mirror:false},
    1:{x:.32,y:.08,w:.56,mirror:true},
    2:{x:.16,y:.26,w:.84,mirror:true},
    3:{x:.45,y:.05,w:.5,mirror:false},
    4:{x:.44,y:.03,w:.56,mirror:false},
    5:{x:.5,y:.19,w:.5,mirror:true},
    8:{x:0,y:.4,w:.62,mirror:false},
    9:{x:.5,y:.43,w:.5,mirror:false},
    11:{x:0,y:.08,w:.82,mirror:false},
    12:{x:.12,y:.15,w:.88,mirror:false},
    13:{x:.48,y:.1,w:.52,mirror:false},
    14:{x:0,y:.22,w:.88,mirror:false,source:'canopy',grade:'#243e2916'},
    15:{x:.27,y:.12,w:.7,mirror:false,source:'canopy',grade:'#1d39351d'},
    16:{x:.48,y:.03,w:.5,mirror:false,source:'canopy',grade:'#28443818'},
    17:{x:.05,y:.3,w:.63,mirror:true,source:'canopy',grade:'#253b2a18'},
    18:{x:.3,y:.05,w:.68,mirror:true,source:'canopy',grade:'#233b461b'},
    19:{x:.53,y:.23,w:.47,mirror:false,source:'canopy',grade:'#36482b18'},
    20:{source:'switchyard',panel:0},21:{source:'switchyard',panel:1},22:{source:'switchyard',panel:2},
    23:{source:'switchyard',panel:3},24:{source:'switchyard',panel:4},25:{source:'switchyard',panel:5},
    26:{source:'sounding',panel:0},27:{source:'sounding',panel:1},28:{source:'sounding',panel:2},
    29:{source:'crossing',west:2,east:8},30:{source:'crossing',west:26,east:0},31:{source:'crossing',west:9,east:11}
  };
  const images={},status={loaded:[],failed:[]},surfaceCache=new Map();
  // Distant illustrations have their own sampling and line work. Actors and
  // collision faces retain the game's integer-pixel palette on the main canvas.
  const illustrationContexts=new WeakSet();
  function illustration(width,height){
    const canvas=document.createElement('canvas');
    canvas.width=width*BACKING_SCALE;canvas.height=height*BACKING_SCALE;
    const c=canvas.getContext('2d');
    c.scale(BACKING_SCALE,BACKING_SCALE);c.imageSmoothingEnabled=true;
    illustrationContexts.add(c);
    return c;
  }
  // Crop the original painting before sampling it at the canvas's backing resolution.
  // The dock crane and induction coils keep the same focal point as the camera rises.
  function backdropCrop(image,x,y,width,height){
    const left=Math.max(0,Math.min(image.naturalWidth-width,x));
    const top=Math.max(0,Math.min(image.naturalHeight-height,y));
    const w=width/BACKDROP_ZOOM,h=height/BACKDROP_ZOOM;
    return {x:left+(width-w)/2,y:top+(height-h)/2,w,h};
  }
  const pumpBayWidth=W-14;
  function districtCrop(room,image,cameraY){
    if(room===1||room===2){
      // The complete intake occupies one bay. The adjoining arcade shares its water level.
      const scale=image.naturalWidth/pumpBayWidth,waterY=image.naturalHeight*.72;
      const bayY=Math.max(0,Math.min(image.naturalHeight-178*scale,8+cameraY*.12));
      if(room===1)return {x:0,y:bayY,w:image.naturalWidth,h:178*scale};
      const w=image.naturalWidth*.54,channelScale=w/W;
      return {x:image.naturalWidth*.04,y:waterY-(waterY-bayY)*channelScale/scale,w,h:178*channelScale};
    }
    const w=image.naturalWidth;
    return backdropCrop(image,0,16*image.naturalHeight/432+cameraY*.18*w/768,w,w*178/W);
  }
  function zoomDistrict(c,top){
    c.translate(W/2,top+89);c.scale(BACKDROP_ZOOM,BACKDROP_ZOOM);c.translate(-W/2,-top-89);
  }
  function rect(c,x,y,w,h,color){
    if(w<=0||h<=0)return;
    c.fillStyle=color;c.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));
  }
  function noise(n){let x=(n|0)^0x45d9f3b;x=Math.imul(x^(x>>>16),0x45d9f3b);x=Math.imul(x^(x>>>16),0x45d9f3b);return((x^(x>>>16))>>>0)/4294967296;}
  function sampler(seed){let n=seed;return(max)=>Math.floor(noise(n++)*max);}
  const ready=Promise.allSettled(Object.entries(assets).map(([name,src])=>new Promise(resolve=>{
    const image=new Image();images[name]=image;image.onload=()=>{status.loaded.push(name);resolve(true);};image.onerror=()=>{status.failed.push(name);resolve(false);};image.src=src;
  })));
  function distantArchitecture(c,s,cameraY){
    const warm=s.room>=8,baseY=VIEW_BOTTOM+cameraY;
    c.save();c.globalAlpha=.68;
    for(let i=0;i<7;i++){
      const x=i*67-13+(s.room%3)*9,height=105+Math.floor(noise(i*41+s.room*11)*48),top=baseY-height;
      rect(c,x,top,22,height,warm?'#263938':'#183943');rect(c,x+3,top+5,3,height-5,warm?'#34453e':'#24434b');
      for(let y=top+16;y<baseY;y+=25){rect(c,x+8,y,8,12,'#102b35');rect(c,x+9,y+1,6,2,'#345059');}
      for(let y=top+10;y<baseY;y+=47)rect(c,x-3,y,28,3,'#2b494d');
    }
    // An offset aqueduct lives far above the active floor, with open arches beneath.
    const bridgeY=95+cameraY*.65;
    rect(c,0,bridgeY,384,3,'#26464d');for(let x=7;x<384;x+=48){rect(c,x,bridgeY+3,5,62,'#1d3e47');rect(c,x+6,bridgeY+7,8,5,'#1d3e47');rect(c,x+12,bridgeY+3,20,3,'#1d3e47');}
    c.restore();
  }
  const yardPlates=new Map();
  const yardPigment={
    black:'#13232f',deep:'#1b3240',under:'#243d48',steel:'#3a555c',edge:'#566e6c',
    copper:'#986e53',bronze:'#6e5548',light:'#c79a68',blue:'#87babb'
  };
  function stroke(c,x0,y0,x1,y1,color){
    if(illustrationContexts.has(c)){
      c.lineWidth=.78;c.strokeStyle=color;c.beginPath();
      c.moveTo(x0+.25,y0+.25);c.lineTo(x1+.25,y1+.25);c.stroke();return;
    }
    x0=Math.round(x0);y0=Math.round(y0);x1=Math.round(x1);y1=Math.round(y1);
    const dx=Math.abs(x1-x0),dy=-Math.abs(y1-y0),sx=x0<x1?1:-1,sy=y0<y1?1:-1;
    let error=dx+dy;c.fillStyle=color;
    for(;;){
      c.fillRect(x0,y0,1,1);
      if(x0===x1&&y0===y1)break;
      const step=2*error;
      if(step>=dy){error+=dy;x0+=sx;}
      if(step<=dx){error+=dx;y0+=sy;}
    }
  }
  function polygon(c,points,color){
    if(illustrationContexts.has(c)){
      c.fillStyle=color;c.beginPath();c.moveTo(...points[0]);
      for(let i=1;i<points.length;i++)c.lineTo(...points[i]);
      c.closePath();c.fill();return;
    }
    const ys=points.map(p=>p[1]),low=Math.floor(Math.min(...ys)),high=Math.ceil(Math.max(...ys));
    c.fillStyle=color;
    for(let y=low;y<high;y++){
      const line=y+.5,crossings=[];
      for(let i=0;i<points.length;i++){
        const a=points[i],b=points[(i+1)%points.length];
        if((a[1]>line)===(b[1]>line))continue;
        crossings.push(a[0]+(line-a[1])*(b[0]-a[0])/(b[1]-a[1]));
      }
      crossings.sort((a,b)=>a-b);
      for(let i=0;i+1<crossings.length;i+=2){
        const x=Math.round(crossings[i]);c.fillRect(x,y,Math.round(crossings[i+1])-x,1);
      }
    }
  }
  function oval(c,x,y,rx,ry,color){
    if(illustrationContexts.has(c)){
      c.fillStyle=color;c.beginPath();c.ellipse(x,y,rx+.25,ry+.25,0,0,Math.PI*2);
      c.fill();return;
    }
    for(let v=-ry;v<=ry;v++){
      const half=Math.round(rx*Math.sqrt(Math.max(0,1-v*v/(ry*ry))));
      rect(c,x-half,y+v,half*2+1,1,color);
    }
  }
  function cable(c,x1,y1,x2,y2,sag,color){
    if(illustrationContexts.has(c)){
      c.strokeStyle=color;c.lineWidth=.8;c.beginPath();c.moveTo(x1,y1);
      c.quadraticCurveTo((x1+x2)/2,(y1+y2)/2+sag*2,x2,y2);c.stroke();return;
    }
    const span=x2-x1;
    for(let i=0;i<=Math.abs(span);i++){
      const f=i/Math.abs(span);
      rect(c,x1+span*f,y1+(y2-y1)*f+4*sag*f*(1-f),1,1,color);
    }
  }
  // A shared translucent grain layer avoids reading every full-resolution
  // painting back from the GPU when the scrolling camera first reveals it.
  let illustrationGrain;
  function grainIllustration(c,w,h,seed,strength){
    if(!illustrationGrain){
      illustrationGrain=document.createElement('canvas');illustrationGrain.width=256;illustrationGrain.height=128;
      const d=illustrationGrain.getContext('2d'),pixels=d.createImageData(256,128);
      for(let y=0;y<128;y++)for(let x=0;x<256;x++){
        const at=4*(y*256+x),sample=noise(at+43)-.5+.28*Math.sin(x*Math.PI/16+Math.cos(y*Math.PI/16));
        const tone=sample>0?255:0;
        pixels.data[at]=tone;pixels.data[at+1]=tone;pixels.data[at+2]=tone;
        pixels.data[at+3]=Math.round(Math.abs(sample)*110);
      }
      d.putImageData(pixels,0,0);
    }
    c.save();c.setTransform(1,0,0,1,0,0);c.globalCompositeOperation='source-atop';
    c.globalAlpha=strength/64;
    const x=seed%256,y=seed%128;
    c.translate(-x,-y);c.fillStyle=c.createPattern(illustrationGrain,'repeat');
    c.fillRect(x,y,w*BACKING_SCALE,h*BACKING_SCALE);c.restore();
  }
  // Terrain uses correlated pigment tied to its own seed and physical width.
  function patina(c,w,h,seed,strength){
    if(illustrationContexts.has(c)){grainIllustration(c,w,h,seed,strength);return;}
    const pixels=c.getImageData(0,0,w,h),rgba=pixels.data;
    function field(step){
      const cols=Math.ceil(w/step)+1,rows=Math.ceil(h/step)+1;
      const knots=Array.from({length:cols*rows},(_,i)=>noise(seed+i*13+step*641)-.5);
      return(x,y)=>{
        const a=Math.floor(y/step)*cols+Math.floor(x/step),u=(x%step)/step,v=(y%step)/step;
        return (knots[a]*(1-u)+knots[a+1]*u)*(1-v)+(knots[a+cols]*(1-u)+knots[a+cols+1]*u)*v;
      };
    }
    const bloom=field(9),grain=field(3);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const i=(y*w+x)*4;
      if(!rgba[i+3])continue;
      const lift=(bloom(x,y)*1.25+grain(x,y)*.9+(noise(seed+i)-.5)*.7)*strength;
      rgba[i]+=lift;rgba[i+1]+=lift*.92;rgba[i+2]+=lift*.78;
    }
    c.putImageData(pixels,0,0);
  }
  function works(c,x,y,size,rand){
    const tone='#344e56',dark='#293f49',light='#486064',roof='#5b6e6c';
    // Brick engine room with dusty clerestories and a corrugated sawtooth roof.
    rect(c,x,y,size,46,dark);
    for(let dx=0;dx<size;dx+=12){
      const span=Math.min(12,size-dx);
      polygon(c,[[x+dx,y],[x+dx+span-2,y-6],[x+dx+span,y],[x+dx+span,y+4],[x+dx,y+4]],tone);
      stroke(c,x+dx,y,x+dx+span-2,y-6,light);
      rect(c,x+dx+span-3,y-4,2,4,'#867e64');
    }
    rect(c,x,y+5,size,1,tone);
    for(let dx=4;dx<size-3;dx+=8){
      rect(c,x+dx,y+8,4,8,tone);rect(c,x+dx+1,y+9,2,3,rand(6)===0?'#b08a5e':light);
      rect(c,x+dx+4,y+7,1,25,tone);
    }
    for(let yy=21;yy<36;yy+=4){
      rect(c,x,y+yy,size,1,tone);
      for(let xx=4+yy%7;xx<size;xx+=12)rect(c,x+xx,y+yy+1,1,3,tone);
    }
    for(const stack of [8,size-11]){
      const chimney=x+stack,height=19+rand(26);
      polygon(c,[[chimney,y-height],[chimney+3,y-height],[chimney+5,y],[chimney-1,y]],dark);
      rect(c,chimney,y-height,1,height,light);
      for(let yy=3;yy<height;yy+=7)rect(c,chimney-1,y-height+yy,5,1,roof);
      rect(c,chimney-1,y-height,5,2,tone);
      for(let n=0;n<4;n++){
        const dx=chimney-n*4,dy=y-height-3-n*2;
        oval(c,dx,dy,3+n,1+Math.floor(n/2),'#94b0a71a');
      }
    }
  }
  // These six camera windows look through the yard into machinery from the Sump.
  // Color and distance change by room, with the painted gantries in front.
  const industrialViews=[
    [.34,.02,.51], [.04,.05,.43], [.36,.01,.54],
    [.53,.21,.44], [.35,.13,.37], [.29,.01,.49]
  ];
  function sourceReady(){return images.background.complete&&images.background.naturalWidth>0;}
  function sky(c,panel){
    const colors=[
      ['#142836','#36585f'],['#152831','#33494c'],['#173747','#507277'],
      ['#302d36','#62504b'],['#192b40','#446173'],['#142738','#42566b']
    ][panel],rand=sampler(688+217*panel);
    const gradient=c.createLinearGradient(0,0,0,166);
    gradient.addColorStop(0,colors[0]);gradient.addColorStop(1,colors[1]);
    c.fillStyle=gradient;c.fillRect(0,0,W,186);
    patina(c,W,186,813+panel*17,5);
    if(sourceReady()){
      const img=images.background,[left,upper,scale]=industrialViews[panel];
      const width=img.naturalWidth*scale,height=width*186/W;
      c.save();c.globalAlpha=[.35,.24,.30,.26,.26,.31][panel];
      if(panel===2||panel===5){c.translate(W,0);c.scale(-1,1);}
      c.drawImage(img,img.naturalWidth*left,img.naturalHeight*upper,width,height,0,0,W,186);
      c.restore();
    }
    // Fog banks sit behind the power pylons and the horizon. Several small
    // drifting layers keep the upper half airy when a room has a low skyline.
    for(let i=0;i<26;i++){
      const x=rand(W),y=8+rand(82),radius=9+rand(39);
      oval(c,x,y,radius,2+rand(4),'#95a8ab0a');
      rect(c,x-radius+2,y+2,radius+5,1,'#a5b7b30a');
    }
    for(let i=0;i<32;i++){
      const x=rand(W),y=72+rand(67),w=3+rand(12);
      rect(c,x,y,w,1,'#91aba119');
    }
    // The far buildings belong to the skyline. Every roof edge shares its facade tone.
    for(let x=-8;x<W;){
      const w=6+rand(23),h=9+rand(24),base=123+rand(9);
      rect(c,x,base-h,w,185-base+h,'#29444c');
      rect(c,x+1,base-h+1,2,h,'#36545a');
      if(rand(3)===0){rect(c,x+3,base-h-9,2,9,'#29434e');rect(c,x+2,base-h-9,4,1,'#455b5d');}
      for(let j=3;j<w-1;j+=5)if(rand(3)===0)rect(c,x+j,base-h+5,2,2,'#897e65');
      x+=w+2+rand(7);
    }
    works(c,4+rand(18),114+rand(6),54+rand(22),rand);
    works(c,137+rand(24),104+rand(12),62+rand(22),rand);
    works(c,288+rand(24),114+rand(7),56+rand(24),rand);
    // Raised pipes run behind the foreground machinery. Dark footings pin
    // them to the engine house; only the playable steel has bright edge caps.
    for(let x=0;x<384;x+=33){rect(c,x,139,2,37,'#2b414a');stroke(c,x+1,143,x+12,132,'#324a50');}
    for(let y=131;y<=135;y+=4){rect(c,0,y,W,2,'#3c555a');rect(c,0,y+1,W,1,'#253b46');}
    for(let i=0;i<3;i++)cable(c,-10,15+i*4,393,30+7*i,12+7*i,'#213b46');
  }
  function insulator(c,x,y,size){
    const p=yardPigment,step=Math.max(2,Math.round(size/3));
    rect(c,x-1,y-size,3,size*2,p.under);
    for(let i=0;i<4;i++){
      const width=Math.max(3,size-i);
      rect(c,x-width,y+i*step,2*width,2,p.deep);
      rect(c,x-width+1,y+i*step,2*width-3,1,i<2?'#769095':'#597277');
    }
  }
  function throat(c){
    const p=yardPigment;
    // Converging bed and long feeds read as a receding railway, away from the player.
    const vanishing=[216,106];
    for(const x of [-112,-23,44,115,246,295,365,448]){
      stroke(c,...vanishing,x,185,'#3c5155');stroke(c,216,107,x+6,185,'#2c454b');
    }
    const poles=[[6,6,20],[76,28,13],[128,56,8],[163,73,5],[187,88,3]];
    for(let i=poles.length-1;i>=0;i--){
      const [x,y,d]=poles[i],head=y+8;
      polygon(c,[[x,head],[x+d,head+2],[x+d-3,147],[x+1,151]],p.deep);
      rect(c,x+2,head+5,2,132-head,p.steel);
      for(let j=-1;j<=1;j++){
        const xx=x+d/2+j*d;
        rect(c,xx-1,head+5,3,10,p.steel);insulator(c,Math.round(xx),head-d/2,Math.max(3,Math.floor(d/2)));
        if(i<poles.length-1){
          const next=poles[i+1];
          cable(c,xx,head-d/2,next[0]+next[2]/2+j*next[2],next[1]+8-next[2]/2,4+d/4,'#31464d');
        }
      }
      rect(c,x-d,head+10,d*3,3,p.under);rect(c,x-d+1,head+10,d*3-2,1,p.edge);
    }
    for(const [x,h] of [[306,69],[335,42],[358,25]]){
      rect(c,x,148-h,8,h,p.under);rect(c,x+1,148-h,1,h,p.edge);insulator(c,x+4,147-h,5);
    }
  }
  function instrument(c,x,y,w,h,rand){
    const p=yardPigment;
    rect(c,x,y,w,h,p.deep);rect(c,x+1,y+1,w-3,h-3,'#425456');
    rect(c,x+2,y+3,w-5,h-7,'#34464b');
    if(w>23){
      const cx=x+Math.round(w*.51),cy=y+Math.round(h*.39);
      oval(c,cx,cy,7,6,p.under);oval(c,cx,cy,5,4,'#938571');
      stroke(c,cx,cy+1,cx+rand(8)-4,cy-3,p.deep);rect(c,cx-1,cy,2,2,p.deep);
    }
    for(let i=3;i<w-4;i+=4)rect(c,x+i,y+h-6,2,2,rand(5)===0?'#a08669':p.steel);
  }
  function dispatch(c){
    const p=yardPigment,rand=sampler(803);
    rect(c,0,9,W,110,'#293a40');
    for(let x=5;x<W;x+=46){
      rect(c,x,11,43,82,'#374a4b');rect(c,x+1,12,41,1,'#56625d');
      instrument(c,x+4,19,33,23,rand);instrument(c,x+5,47,15,31,rand);instrument(c,x+22,47,15,31,rand);
      rect(c,x+2,84,38,3,'#4c534e');rect(c,x+3,87,36,1,'#6b6758');
    }
    for(let x=0;x<W;x+=32){
      rect(c,x,104,27,31,'#273b41');
      for(let y=108;y<125;y+=3)rect(c,x+3,y,20,1,'#425359');
    }
    for(const y of [2,6,94,98]){rect(c,0,y,W,2,p.bronze);rect(c,0,y,W,1,p.copper);}
  }
  function viaduct(c){
    const rand=sampler(3129),p=yardPigment;
    // Mask the arch openings by building voussoirs as a ring, so the fog shows through.
    rect(c,0,35,W,16,'#43585a');
    for(let x=-22;x<410;x+=63){
      const cx=x+28;
      for(let xx=x;xx<x+63;xx++){
        const dx=(xx-cx)/28,underside=Math.abs(dx)<1?86-36*Math.sqrt(1-dx*dx):139;
        rect(c,xx,49,1,Math.round(underside)-49,'#3a5154');
        if(Math.abs(dx)<1)rect(c,xx,Math.round(underside)-3,1,3,'#58706d');
      }
      for(let k=0;k<9;k++){
        const a=(k+.5)*Math.PI/9;
        stroke(c,cx+28*Math.cos(a),86-36*Math.sin(a),cx+32*Math.cos(a),86-40*Math.sin(a),'#34494d');
      }
      for(let y=57;y<133;y+=7)rect(c,x+56,y,4+rand(3),1,'#293f46');
      for(let j=0;j<4;j++)rect(c,x+2+j*14,32,1,5,p.steel);
    }
    for(let i=0;i<48;i++){
      const x=rand(W),y=37+rand(12);rect(c,x,y,3+rand(8),1,'#4b6262');
    }
    stroke(c,0,31,383,31,'#486161');
    cable(c,-18,0,117,34,14,p.deep);cable(c,117,34,393,2,18,p.deep);
  }
  function kiln(c){
    const p=yardPigment;
    for(let i=0;i<5;i++){
      const x=2+58*i;polygon(c,[[x,0],[x+7,0],[x+15,76],[x+8,94]],'#323741');
      stroke(c,x+8,2,x+14,76,'#625655');
      for(let y=12;y<78;y+=16)rect(c,x+Math.floor(y/11),y,7,2,'#514a49');
    }
    const cx=306,cy=75;
    oval(c,cx,cy,62,54,'#2b2f37');oval(c,cx,cy,57,50,'#5f514a');oval(c,cx,cy,51,45,'#76604f');
    oval(c,cx,cy,44,39,'#403c3e');oval(c,cx,cy,36,32,'#9b6c4e');
    oval(c,cx,cy,28,25,'#b87f52');oval(c,cx,cy,19,19,'#c58e5d');
    for(let n=0;n<16;n++){
      const a=n*Math.PI/8,cs=Math.cos(a),sn=Math.sin(a);
      stroke(c,cx+cs*42,cy+sn*38,cx+cs*51,cy+sn*45,'#443f40');
    }
    for(let i=0;i<7;i++){
      const y=48+i*9,fit=Math.sqrt(Math.max(0,1-((y-cy)/35)**2))*33;
      rect(c,cx-fit,y,fit*2,3,'#614b42');rect(c,cx-fit,y,fit*2,1,'#88624a');
    }
    for(const x of [235,239,369,375]){rect(c,x,48,3,96,'#4c4645');rect(c,x,49,1,91,p.copper);}
  }
  const weightBanks=[[69,97,31,5],[110,49,18,4],[303,51,38,6],[347,91,22,5]];
  function counterweights(c){
    // Static uprights flank four sliding stacks. Load and counterload move in pairs.
    for(const [cx,top,width,blocks] of weightBanks){
      for(const side of [-1,1]){
        const x=cx+side*(width/2+2),end=top+blocks*5+23;
        rect(c,x,0,2,end,'#30454d');stroke(c,x+.5,1,x+.5,end,'#627171');
      }
    }
    for(const [x,r] of [[72,12],[112,6],[307,14]]){
      oval(c,x,4,r,r,yardPigment.deep);oval(c,x,4,r-4,r-4,yardPigment.steel);oval(c,x,4,3,3,yardPigment.deep);
    }
  }
  function travellingWeights(c,s,origin){
    const p=yardPigment;
    const travel=s.flags?.yardCoupler||s.flags?.yardPower?12*Math.sin(atmosphereTime(s)*.34):0;
    for(const [index,[cx,rest,width,blocks]] of weightBanks.entries()){
      const top=rest+(index%2?-travel:travel);
      for(const side of [-1,1]){
        const x=cx+side*Math.floor(width*.25);
        c.fillStyle=p.deep;c.fillRect(x,origin,1.5,top);
        c.fillStyle='#71817e';c.fillRect(x,origin,.5,top);
      }
      const x=cx-width/2,head=origin+top;
      c.fillStyle=p.steel;c.beginPath();c.moveTo(x,head+4);c.lineTo(x+6,head);
      c.lineTo(x+width-4,head);c.lineTo(x+width,head+4);c.closePath();c.fill();
      for(let k=0;k<blocks;k++){
        const y=head+4+k*5;
        c.fillStyle=p.under;c.fillRect(x,y,width,5);
        c.fillStyle=p.edge;c.fillRect(x,y,width-.75,.75);
        c.fillStyle=p.steel;c.fillRect(x+3,y+1,width-7,1);
        c.fillStyle=p.bronze;c.fillRect(x+width-5,y+1,3,2);
      }
    }
  }
  function exchange(c){
    const p=yardPigment;
    for(const [x,y,size] of [[47,61,30],[129,81,18],[212,68,35],[324,47,48]]){
      const reach=Math.round(size*.6),dishY=y+size*.3;
      polygon(c,[[x-2,dishY],[x+2,dishY],[x+7,139],[x-8,139]],p.under);
      for(let yy=y+18;yy<136;yy+=10){stroke(c,x-3,yy,x+4,yy+6,p.edge);}
      polygon(c,[[x-size,y-size*.32],[x-reach,y+size*.1],[x,y+size*.37],[x+reach,y+size*.31],[x+size,y+size*.1],[x+reach,y+size*.43],[x+4,y+size*.55],[x-reach,y+size*.29]],'#54676c');
      stroke(c,x-size,y-size*.32,x+size,y+size*.1,'#768283');
      stroke(c,x-size,y-size*.32,x-3,y+2,'#65777b');
      stroke(c,x-1,y+size*.3,x+8,y-size*.35,p.edge);rect(c,x+6,y-size*.35,4,2,p.copper);
    }
    cable(c,42,113,323,118,14,p.deep);cable(c,129,111,394,99,15,p.deep);
  }
  const scenes=[throat,dispatch,viaduct,kiln,counterweights,exchange];
  const pilotLamps=[[[14,56],[84,55],[133,78]],[[24,44],[70,44],[116,44]],
    [[48,34],[174,34],[300,34]],[[255,120],[261,120],[267,120]],
    [[61,92],[101,45],[302,46]],[[47,65],[129,85],[212,72],[324,51]]];
  function drawYard(c,s,screenTop,panel){
    const loaded=sourceReady();
    let cached=yardPlates.get(panel);
    if(!cached||cached.loaded!==loaded){
      const d=illustration(W,186),detail=illustration(W,186);
      sky(d,panel);scenes[panel](detail);
      patina(detail,W,186,449+panel*713,12);
      d.drawImage(detail.canvas,0,0,W,186);
      const shade=d.createLinearGradient(0,125,0,185);
      shade.addColorStop(0,'#14253200');shade.addColorStop(1,'#11212ecc');
      d.fillStyle=shade;d.fillRect(0,125,W,61);
      cached={loaded,plate:d.canvas};yardPlates.set(panel,cached);
    }
    const top=screenTop-3;c.drawImage(cached.plate,0,top,W,186);
    if(panel===4)travellingWeights(c,s,top);
    pilotLamps[panel].forEach(([x,y],i)=>{
      const active=!!s.flags?.yardPower;
      const answering=active&&(Math.floor(atmosphereTime(s)*2)+i)%7===0;
      if(active)rect(c,x-1,top+y-1,4,3,answering?'#93b9aa66':'#b98d5866');
      rect(c,x,top+y,2,1,active?(answering?'#afd1bd':'#c9a576'):'#786951');
    });
  }
  // Copper acoustic horns, seen from the side. A recessed elliptical mouth makes
  // each receiver distinct from the upright ducts elsewhere in the Sump.
  function listeningHorn(c,x,y,length,side){
    const radius=Math.round(length*.27);
    for(let d=length;d>=0;d--){
      const u=d/length,cx=x+side*d,cy=y-length*(.3*u+.38*u*u);
      const flare=Math.max(2,Math.round(2+(radius-2)*u*u*u));
      const shades=['#594841','#88674f','#a6805f','#7c6856','#455a55','#3b4a47'];
      for(let i=0;i<shades.length;i++){
        const start=Math.round(i*2*flare/shades.length),end=Math.round((i+1)*2*flare/shades.length);
        rect(c,cx,cy-flare+start,1,end-start+1,shades[i]);
      }
      if(d>5&&d<length-3&&d%12===0)rect(c,cx,cy-flare-1,1,2*flare+2,'#5c6358');
    }
    const mx=x+side*length,my=Math.round(y-.68*length);
    oval(c,mx,my,Math.max(2,Math.round(radius*.47)),radius+2,'#b49370');
    oval(c,mx+side,my,Math.max(1,Math.round(radius*.42)),radius,'#253e42');
    oval(c,mx+side,my+1,Math.max(1,Math.round(radius*.27)),Math.max(1,radius-3),'#182c36');
    rect(c,x-4,y-2,8,48,'#354c49');rect(c,x-3,y,2,47,'#8a775a');
    for(let yy=y+5;yy<y+47;yy+=13){rect(c,x-5,yy,10,3,'#44594f');rect(c,x-4,yy,8,1,'#9e8064');}
  }
  function listeningCut(c){
    const rand=sampler(2618);
    // Wind baffles disappear into mist and give the speaking tubes a sense of scale.
    for(let i=0;i<28;i++){
      const x=5+i*14+rand(5),h=18+rand(34),y=113-h;
      polygon(c,[[x+2,y],[x+4,y+3],[x+5,117],[x,117]],'#324e50');
      stroke(c,x+2,y+1,x+1,105,'#637671');
      rect(c,x+1,y+7,4,1,'#87917a');rect(c,x-1,108,7,2,'#455e59');
    }
    cable(c,-16,92,178,85,17,'#324a48');cable(c,178,85,402,95,16,'#324a48');
    listeningHorn(c,24,105,71,1);listeningHorn(c,12,86,45,1);
    listeningHorn(c,348,81,58,-1);listeningHorn(c,374,101,33,-1);
    for(let i=0;i<62;i++){
      const x=rand(W),y=16+rand(80);
      if(x>110&&x<249){rect(c,x,y,2+rand(9),1,'#a2b3a51a');}
    }
  }
  function foundryBell(c,x,y,scale){
    // Cast a curved profile a scanline at a time. The strong highlight stops at
    // the mould bands, while the underside has a separate dark elliptical lip.
    const body=50*scale,mouth=28*scale;
    const shell=['#303940','#3b3d40','#484341','#574a42','#665348','#775d4c','#84664e',
      '#937153','#a8805b','#b18a63','#bb966e','#c4a17b','#ceac83'];
    for(let yy=0;yy<Math.ceil(body);yy++){
      const t=yy/body;
      const radius=mouth*(.32+.35*Math.min(1,t*5)+.19*t*t+.21*Math.pow(t,6));
      const half=Math.ceil(radius);
      for(let xx=-half;xx<=half;xx++){
        const u=xx/half;
        const key=Math.max(0,1-Math.abs(u+.39)*1.32);
        const edge=Math.max(0,1-Math.abs(u));
        const mould=(t>.16&&t<.20)||(t>.72&&t<.75)||(t>.81&&t<.85);
        const groove=(t>.20&&t<.23)||(t>.75&&t<.775)||(t>.85&&t<.88);
        const narrow=Math.max(0,1-Math.abs(u+.47)*9)*.17;
        const patinated=(Math.sin(xx*.34+t*8)*.45+Math.sin(t*29+u*9)*.25+noise((xx+x)*197+yy*11)*.6)*.05;
        const bounced=Math.max(0,1-Math.abs(u-.68)*4)*.13;
        const lighting=key*.61+edge*.13+narrow+bounced+(mould?.20:0)-(groove?.24:0)+.05*Math.sin(t*4)+patinated;
        const index=Math.max(0,Math.min(12,Math.floor(lighting*12.5)));
        rect(c,x+xx,y+yy,1,1,shell[index]);
      }
    }
    const bottom=Math.round(y+body);
    oval(c,x,bottom,Math.ceil(mouth*1.08),Math.max(2,Math.round(4*scale)),'#a17c58');
    oval(c,x+1,bottom+1,Math.ceil(mouth),Math.max(1,Math.round(3*scale)),'#363738');
    rect(c,x-1,bottom-2,3,6*scale,'#534a40');
    oval(c,x+1,bottom+Math.round(5*scale),Math.max(2,Math.round(3*scale)),Math.max(2,Math.round(3*scale)),'#73624b');
    const markY=Math.round(y+body*.48),m=Math.max(2,Math.round(4*scale));
    for(const side of [-1,1]){
      stroke(c,x,markY-m,x+side*m,markY,'#715740');
      stroke(c,x+side*m,markY,x,markY+m,'#9c7853');
      for(let k=1;k<=3;k++){
        const dx=side*(m+3*k*scale);
        rect(c,x+dx,markY+Math.abs(k-2),1,Math.max(1,scale*2),'#8d7459');
      }
      for(let k=1;k<4;k++){
        const xx=x+side*mouth*.20*k,yy=y+body*.85;
        stroke(c,xx,yy-3*scale,xx+side*2,yy,'#756047');stroke(c,xx+side*2,yy,xx+side*4,yy-2*scale,'#ae8962');
      }
    }
    oval(c,x,y,Math.max(2,Math.ceil(mouth*.35)),Math.max(1,Math.round(2*scale)),'#675643');
    rect(c,x-3*scale,y-5*scale,6*scale,6*scale,'#74614e');
    rect(c,x-scale,y-4*scale,2*scale,4*scale,'#252e33');
    for(let yy=0;yy<y-5*scale;yy+=6){
      rect(c,x-2,yy,4,5,'#5b5248');rect(c,x-1,yy+1,2,2,'#2a363a');
      rect(c,x-2,yy+1,1,2,'#93816b');
    }
  }
  function bellFoundry(c){
    for(const [x,tilt] of [[5,40],[81,22],[165,2],[255,-19],[357,-43]]){
      polygon(c,[[x,0],[x+8,0],[x+tilt+7,38],[x+tilt,38]],'#423e40');
      stroke(c,x+7,0,x+tilt+7,38,'#7b6455');
    }
    for(let i=0;i<14;i++){
      const x=6+i*28,y=3+i%3;
      rect(c,x,y,20,5,'#675b51');rect(c,x+2,y+1,16,1,'#958276');
      stroke(c,x+2,y+6,x+16,y+15,'#68594e');
    }
    for(const x of [61,238,263]){
      polygon(c,[[x,10],[x+9,9],[x-7,81],[x-27,98]],'#c6ac7220');
      rect(c,x+1,9,7,2,'#ab9373');
    }
    foundryBell(c,61,25,.62);foundryBell(c,252,29,.72);foundryBell(c,152,19,1.27);
    cable(c,-12,15,113,7,15,'#4f4541');cable(c,198,8,370,16,18,'#4f4541');
  }
  function soundingWell(c){
    // The shafts cross the far chamber above the waterline. Its reflected image
    // is built before the playable floor is drawn, so it never mirrors the rover.
    const cx=157,horizon=87;
    rect(c,0,0,W,186,'#142c4b78');
    for(const [x,w] of [[12,11],[69,7],[234,8],[319,12],[366,14]]){
      rect(c,x,0,w,horizon,'#273c4e');rect(c,x+w-2,0,2,horizon,'#4c6571');
      for(let yy=10;yy<horizon;yy+=17){rect(c,x-2,yy,w+4,3,'#3c5260');rect(c,x-1,yy,w+2,1,'#637a7f');}
    }
    for(let k=0;k<4;k++){
      const rx=36+k*16,ry=37+k*12;
      for(let x=-rx;x<=rx;x++){
        const y=Math.round(horizon-ry*Math.sqrt(Math.max(0,1-(x/rx)**2)));
        const rib=k===3?7:4;
        rect(c,cx+x,y,1,rib,'#344e62');rect(c,cx+x,y,1,2,'#607a87');
        if((x+rx)%11===0)rect(c,cx+x,y+2,1,rib-2,'#293f55');
      }
    }
    polygon(c,[[143,0],[168,0],[191,87],[124,87]],'#8dcac01a');
    polygon(c,[[151,0],[159,0],[171,87],[140,87]],'#c6d2b91f');
    const reflection=illustration(W,horizon).canvas;
    reflection.getContext('2d').drawImage(c.canvas,0,0,reflection.width,reflection.height,0,0,W,horizon);
    rect(c,0,horizon,W,186-horizon,'#233a4b');
    const rand=sampler(2818);
    c.save();c.globalAlpha=.49;
    for(let row=0;row<72;row++){
      const sy=horizon-1-Math.floor(row*1.08),sway=Math.round(Math.sin(row*.63)*row*.065);
      if(sy>=0)c.drawImage(reflection,0,sy*BACKING_SCALE,reflection.width,BACKING_SCALE,sway,horizon+row,W,1);
    }
    c.restore();
    for(let i=0;i<135;i++){
      const y=horizon+rand(63),x=rand(W);
      rect(c,x,y,3+rand(11),1,Math.abs(cx-x)<46?'#93c4b339':'#97b5b41d');
    }
    // The sunken rim is mostly underwater. Broken glints at its far edge
    // describe a circular cistern without drawing another walkable platform.
    for(let x=-55;x<=55;x++){
      const distance=Math.sqrt(Math.max(0,1-(x/55)**2));
      const far=96-Math.round(4*distance),near=96+Math.round(8*distance);
      if((x+57)%9<6)rect(c,cx+x,far,1,1,'#6e9396');
      if((x+33)%13<8)rect(c,cx+x,near,1,1,'#91b5ad65');
    }
  }
  const soundingViews=[
    {paint:listeningCut,source:'mossworks',crop:[.31,.10,.55],tint:'#476760',light:'#9c9b77'},
    {paint:bellFoundry,source:'background',crop:[.08,.04,.48],tint:'#574748',light:'#b08960'},
    {paint:soundingWell,source:'canopy',crop:[.48,.05,.41],tint:'#183346',light:'#5a858e'}
  ];
  function drawSounding(c,s,screenTop,panel){
    const view=soundingViews[panel],source=images[view.source],loaded=!!(source.complete&&source.naturalWidth);
    const key=26+panel;
    let cached=yardPlates.get(key);
    if(!cached||cached.loaded!==loaded){
      const d=illustration(W,186),mist=d.createLinearGradient(0,0,0,148);
      mist.addColorStop(0,view.tint);mist.addColorStop(.58,view.light);mist.addColorStop(1,'#253841');
      d.fillStyle=mist;d.fillRect(0,0,W,186);patina(d,W,186,9261+panel,6);
      if(loaded){
        const [x,y,scale]=view.crop,width=source.naturalWidth*scale,height=width*186/W;
        d.save();d.globalAlpha=panel===1?.46:.54;
        d.drawImage(source,source.naturalWidth*x,source.naturalHeight*y,width,height,0,0,W,186);d.restore();
      }
      if(panel===2)view.paint(d);
      else{
        const m=illustration(W,186);view.paint(m);
        patina(m,W,186,344+panel*499,15);d.drawImage(m.canvas,0,0,W,186);
      }
      const depth=d.createLinearGradient(0,79,0,149);
      depth.addColorStop(0,'#13263200');depth.addColorStop(1,'#111e2cc7');
      d.fillStyle=depth;d.fillRect(0,79,W,107);
      cached={loaded,plate:d.canvas};yardPlates.set(key,cached);
    }
    const top=screenTop-3;c.drawImage(cached.plate,0,top,W,186);
    if(panel===2){
      const phase=(atmosphereTime(s)*.39)%1,radius=3+Math.floor(phase*29);
      c.save();c.globalAlpha=(1-phase)*.56;
      for(const side of [-1,1])for(let x=0;x<radius;x++){
        const y=Math.round(3*Math.sqrt(Math.max(0,1-(x/radius)**2)));
        rect(c,157+side*x,top+98+y,1,1,'#a2c7ba');
      }
      c.restore();
    }
  }
  // The recessed canopy frames the Dock's beacon and rover.
  const stationLayers=new Map();
  function mineralWear(c,w,h,sourceX,sourceY){
    if(!sourceReady())return;
    const im=images.background;
    // Break up the flat concrete with real mineral and oxidation detail from
    // the old works. Mask it to the masonry, leaving open air transparent.
    c.save();c.globalCompositeOperation='source-atop';c.globalAlpha=.16;
    c.drawImage(im,im.naturalWidth*sourceX,im.naturalHeight*sourceY,w*1.8,h*1.8,0,0,w,h);
    c.restore();
  }
  function berth(c){
    const rand=sampler(19001);
    polygon(c,[[0,91],[24,82],[44,85],[61,96],[61,185],[0,185]],'#293b3c');
    polygon(c,[[0,92],[25,80],[45,83],[63,95],[59,97],[43,86],[25,84],[0,96]],'#485356');
    for(let y=100;y<184;y+=6){
      rect(c,0,y,58,1,'#1f3034');
      for(let x=rand(9);x<56;x+=11+rand(5))rect(c,x,y+1,1,5,'#213337');
    }
    for(const wx of [3,22,41]){
      rect(c,wx-1,102,15,23,'#1c292c');
      for(let row=0;row<2;row++)for(let col=0;col<3;col++){
        const x=wx+col*4,y=104+row*8;
        rect(c,x,y,3,7,['#855f40','#ae8251','#997347','#b9905e'][rand(4)]);
        rect(c,x,y,3,2,'#d3a86a7f');
      }
      rect(c,wx-2,121,16,2,'#5e6256');
    }
    mineralWear(c,63,185,.10,.32);
    // The overhead beam ends in an angled cantilever; it has no platform lip.
    c.save();c.translate(0,12);
    polygon(c,[[0,53],[119,55],[145,65],[128,70],[0,70]],'#2f393b');
    stroke(c,0,53,119,55,'#69706a');stroke(c,119,55,144,65,'#72786c');
    stroke(c,0,68,128,68,'#53534a');
    for(let x=1;x<123;x+=15){
      stroke(c,x,57,x+12,66,'#6b6656');
      stroke(c,x+12,66,x+14,58,'#4e5551');rect(c,x,67,2,1,'#9a8766');
    }
    for(const x of [7,58]){
      rect(c,x,69,4,101,'#263638');rect(c,x,70,1,97,'#616450');
      polygon(c,[[x+3,69],[x+25,69],[x+3,90]],'#354346');
      stroke(c,x+4,87,x+20,72,'#737463');
      rect(c,x-2,167,8,5,'#394843');
    }
    cable(c,-9,77,140,70,9,'#253637');
    for(const x of [36,103]){
      const y=x===36?79:83;
      rect(c,x-1,68,2,y-68,'#3d4040');
      polygon(c,[[x-2,y-3],[x+2,y-3],[x+5,y],[x-5,y]],'#554e40');
      rect(c,x-5,y,10,1,'#8a7856');rect(c,x-3,y+1,6,2,'#f4c989');
      const glow=c.createRadialGradient(x,y+3,1,x,y+3,24);
      glow.addColorStop(0,'#ffb35c65');glow.addColorStop(.48,'#e7a54e21');glow.addColorStop(1,'#e7a54e00');
      c.fillStyle=glow;c.fillRect(x-24,y-20,48,52);
      polygon(c,[[x-3,y+3],[x+3,y+3],[x+18,y+62],[x-11,y+62]],'#f2bd7610');
    }
    c.restore();
    patina(c,W,205,1934,12);
  }
  function outfall(c){
    const rand=sampler(19002),cx=239,cy=121;
    // A barrel-vaulted outfall cuts into a buttressed concrete bank. The
    // rectangular banks descend into the reservoir and can never be stood on.
    polygon(c,[[182,186],[186,140],[194,110],[207,95],[229,86],[248,87],[270,99],[278,116],[285,186]],'#445958');
    for(let row=0;row<7;row++){
      const y=149+row*6;
      stroke(c,189,y,273,y+1,'#293f42');
      stroke(c,189,y+1,273,y+2,'#65736b');
      for(let x=191+row%2*7;x<272;x+=13+rand(5)){
        stroke(c,x,y+1,x-1,y+5,'#2c4444');rect(c,x+2,y+2,2+rand(4),1,'#718075');
      }
    }
    for(let i=0;i<5;i++){
      const rx=31-i*2,ry=30-i*2;
      oval(c,cx,cy,rx,ry,['#253a40','#6c7971','#535e59','#374c52','#1e333b'][i]);
    }
    for(let index=0;index<16;index++){
      const angle=index*Math.PI/8;
      stroke(c,cx+29*Math.cos(angle),cy+28*Math.sin(angle),cx+24*Math.cos(angle),cy+23*Math.sin(angle),'#344b4e');
      const x=cx+32*Math.cos(angle),y=cy+31*Math.sin(angle);
      rect(c,x-1,y,3,2,'#37484a');rect(c,x-1,y,2,1,'#86908a');
    }
    oval(c,cx,cy,20,20,'#192f38');
    for(let x=-15;x<=15;x+=5){
      const extent=Math.floor(Math.sqrt(19*19-x*x));
      rect(c,cx+x-1,cy-extent,2,2*extent,'#344b4c');
      rect(c,cx+x-1,cy-extent,1,extent,'#506562');
    }
    for(const x of [186,278]){
      polygon(c,[[x,107],[x+5,102],[x+10,118],[x+11,185],[x-2,185]],'#3b4d50');
      stroke(c,x,109,x-2,177,'#6c7366');
      for(let y=123;y<179;y+=13)rect(c,x,y,8,2,'#293e43');
    }
    for(let i=0;i<75;i++){
      const x=(rand(2)?195:264)+rand(9),y=118+rand(47);
      rect(c,x,y,2,1+rand(3),'#8a918223');
    }
    // Old flood marks and leaching run vertically across the block joints.
    for(const x of [189,199,208,251,269,279]){
      const y=118+rand(25);
      rect(c,x,y,2,16+rand(27),'#a99c6b48');rect(c,x+2,y+5,1,21+rand(12),'#a99c6b31');
    }
    for(let x=193;x<280;x+=3+rand(4)){
      const y=153+rand(2);
      rect(c,x,y,2+rand(3),1,'#8a967252');rect(c,x,y-1,1,2+rand(3),'#8b95652f');
    }
    mineralWear(c,W,185,.0,.36);
    patina(c,W,205,1987,16);
  }
  function stationLayer(room){
    const key=room+':'+sourceReady();let layer=stationLayers.get(key);
    if(layer)return layer;
    layer=document.createElement('canvas');layer.width=W;layer.height=205;
    const ctx=layer.getContext('2d');
    if(room===0)berth(ctx);else outfall(ctx);
    stationLayers.set(key,layer);return layer;
  }
  function reservoir(c,s,cameraY){
    const low=!!s.flags?.drained,level=low?175:153,depth=185-level,t=atmosphereTime(s);
    if(sourceReady()){
      const im=images.background,frame=roomFrames[1];
      const sw=im.naturalWidth*frame.w,sh=sw*190/W;
      const sx=Math.min(im.naturalWidth-sw,im.naturalWidth*frame.x);
      const sy=Math.min(im.naturalHeight-sh,im.naturalHeight*frame.y);
      const top=HUD+cameraY-4-cameraY*.12;
      c.save();c.globalAlpha=.87;c.translate(W,level);c.scale(-1,-1);
      for(let i=0;i<depth;i+=2){
        const shift=Math.round(Math.sin(i*.58+t*1.7)*(1+i*.075));
        const sourceY=sy+(level-top-i*1.5)*sh/190;
        c.drawImage(im,sx,sourceY,sw,Math.max(1,sh*2/190),shift,-i-2,W,2);
      }
      c.restore();
      // Reflect the retaining wall into the exact same surface as the distant world.
      c.save();c.globalAlpha=.56;c.translate(0,level);c.scale(1,-.62);
      c.drawImage(stationLayer(1),0,level-depth/.62,W,depth/.62,0,-depth/.62,W,depth/.62);c.restore();
    }
    const wash=c.createLinearGradient(0,level,0,185);
    wash.addColorStop(0,'#163a459e');wash.addColorStop(1,'#0a273acc');
    c.fillStyle=wash;c.fillRect(0,level,W,depth);
    const rand=sampler(19200);
    for(let i=0;i<48;i++){
      const y=level+rand(depth),x=rand(W)+Math.round(2*Math.sin(t*.85+i));
      rect(c,x,y,2+rand(12),1,i%4===0?'#90bcb345':'#5d929337');
    }
    if(!low){
      for(let i=0;i<7;i++){
        const y=138+(Math.floor(11*t)+i*7)%15;
        rect(c,231+i*2,y,1,Math.min(4,153-y),'#9bbdb160');
      }
      for(let x=218;x<261;x+=6)rect(c,x+Math.round(Math.sin(x+t*2)),153+(x%3),4,1,'#a8c2b383');
    }
  }
  function stationAtmosphere(c,s,cameraY){
    if(s.room===0){
      const warm=c.createLinearGradient(0,75,270,140);
      warm.addColorStop(0,'#a25c2842');warm.addColorStop(.65,'#8b5e2921');warm.addColorStop(1,'#8b5e2900');
      c.fillStyle=warm;c.fillRect(0,0,300,184);c.drawImage(stationLayer(0),0,0);
      if(s.checkpoint===0){
        const halo=c.createRadialGradient(39,147,1,39,147,17);
        halo.addColorStop(0,'#8bd8ba43');halo.addColorStop(1,'#8bd8ba00');
        c.fillStyle=halo;c.fillRect(22,130,34,34);
      }
    }else{
      rect(c,0,0,W,185,'#123c4a32');c.drawImage(stationLayer(1),0,0);
      reservoir(c,s,cameraY);
    }
  }
  let risePlate=null,etchedRise=false;
  function riseIron(c,x,y,w,h){
    rect(c,x,y,w,h,'#243941');rect(c,x+1,y+1,w-3,h-3,'#47585d');
    rect(c,x+2,y+1,w-4,2,'#7c8580');rect(c,x+2,y+3,2,h-5,'#5d7071');
    rect(c,x+2,y+h-6,w-4,4,'#34484e');
  }
  function winding(c,cx,top,radius,turns){
    // A cylindrical spool has the same lateral highlight on every copper turn.
    const pole=['#293944','#455966','#6b8187','#8b9892','#647c84','#415662','#2a3e49'];
    const rib=['#403a3c','#695044','#956344','#b17750','#c79768','#d8ad7f','#be8c65','#9c7157','#775b50','#53494a'];
    const width=radius*2+1,stem=Math.round(radius*.69),bottom=top+turns*5+9;
    for(let x=-stem;x<=stem;x++){
      const f=(x+stem)/(2*stem);
      rect(c,cx+x,top-24,1,bottom-top+35,pole[Math.min(pole.length-1,Math.floor(f*pole.length))]);
    }
    for(let y=top-18;y<top;y+=6){
      rect(c,cx-stem-2,y,2*stem+4,2,'#344750');rect(c,cx-stem+4,y,stem,1,'#94a29d');
    }
    for(let n=0;n<turns;n++){
      const y=top+5*n;
      for(let x=-radius;x<=radius;x++){
        const f=(x+radius)/(width-1),bow=Math.round(Math.sqrt(Math.max(0,1-(x/radius)**2))*4);
        const value=rib[Math.min(rib.length-1,Math.floor(f*rib.length))];
        rect(c,cx+x,y+bow,1,4,value);
        rect(c,cx+x,y+bow+3,1,1,'#594645');
        if(n%4===0&&f>.35&&f<.56)rect(c,cx+x,y+bow,1,1,'#d7b58b');
      }
    }
    for(const y of [top-3,bottom-3]){
      oval(c,cx,y,radius+5,6,'#24353e');oval(c,cx,y-3,radius+5,5,'#657578');
      rect(c,cx-radius-5,y-3,width+9,4,'#42565f');
      rect(c,cx-radius+4,y+1,Math.floor(radius*1.14),1,'#86938c');
      for(const dx of [-radius+2,radius-6])bolt(c,cx+dx,y-2);
    }
    for(const dx of [-radius+4,radius-8]){
      rect(c,cx+dx,top+4,4,turns*5-3,'#3d5157');rect(c,cx+dx,top+4,1,turns*5-4,'#82908b');
    }
    return bottom;
  }
  function magneticRise(c,s,cameraY){
    const loaded=sourceReady();
    if(!risePlate||etchedRise!==loaded){
      risePlate=document.createElement('canvas');risePlate.width=768;risePlate.height=394;
      const d=risePlate.getContext('2d');
      // Deeper shaft posts and two traveling conductors recede behind the casting.
      for(const x of [36,76,324,355,583,624]){
        rect(d,x,0,2,359,'#243c4dcc');rect(d,x+3,0,1,355,'#67828b88');
      }
      for(const x of [108,293]){
        riseIron(d,x,0,11,350);
        for(let y=16;y<340;y+=32){rect(d,x+3,y,5,9,'#283d47');rect(d,x+4,y,3,1,'#86948c');}
      }
      for(const y of [20,64,254]){
        riseIron(d,104,y,207,7);
        for(let x=111;x<301;x+=47){
          stroke(d,x,y+8,x+30,y+28,'#455c66');stroke(d,x,y+9,x+30,y+29,'#566a6f');
          stroke(d,x+30,y+28,x+43,y+8,'#3a505b');bolt(d,x+2,y+2);
        }
      }
      // Two insulator banks support the lifting magnet. They live behind the real magnetic wall.
      for(const [x,r,t,n] of [[169,24,99,22],[246,29,77,29]]){
        const bottom=winding(d,x,t,r,n);
        riseIron(d,x-r-5,bottom+12,r*2+10,12);riseIron(d,x-12,bottom+23,24,93);
        for(let y=bottom+30;y<bottom+105;y+=15){rect(d,x-9,y,16,3,'#283e49');rect(d,x-7,y+3,11,1,'#687976');}
        rect(d,x-3,51,6,t-52,'#4e5e65');rect(d,x-2,52,2,t-53,'#84938f');
      }
      // Porcelain bushings interrupt the overhead bus; their highlights run away from the copper coils.
      for(const x of [169,246]){
        for(let k=0;k<4;k++){oval(d,x,51-k*5,9-k,3,'#354a53');rect(d,x-8+k,49-k*5,12-2*k,2,'#a6ad95');}
        rect(d,x-2,25,4,9,'#826a50');
      }
      cable(d,32,11,169,26,11,'#333f4b');cable(d,169,26,246,26,8,'#8a7155');
      cable(d,246,26,499,6,17,'#364653');cable(d,246,24,499,4,17,'#717974');
      riseIron(d,103,312,209,13);
      for(const x of [122,279]){riseIron(d,x,326,16,61);bolt(d,x+4,329);}
      if(loaded){
        d.save();d.globalCompositeOperation='source-atop';d.globalAlpha=.14;
        const im=images.background;
        d.drawImage(im,im.naturalWidth*.15,im.naturalHeight*.21,588,394,0,0,768,394);
        d.restore();
      }
      etchedRise=loaded;
    }
    const y=HUD+cameraY-6-cameraY*.16;
    c.save();c.globalAlpha=.96;c.drawImage(risePlate,0,y,384,197);c.restore();
    if(s.flags?.magnet){
      // One moving pilot light along the crane rail, separate from the bright foreground climb stripes.
      const tick=Math.floor(atmosphereTime(s)*2)%5;
      rect(c,150,y+107-tick*7,2,1,'#9ba797');
    }
  }

  const paintedRooms={0:'dock',1:'sump',2:'sump',3:'induction'};
  const reducedMotion=root.matchMedia?.('(prefers-reduced-motion: reduce)');
  function atmosphereTime(s){return reducedMotion?.matches?0:s.t||0;}
  const lightTiles=new Map();
  const tones={sun:'249,211,150',fog:'166,197,194',coil:'245,162,89',blue:'124,201,224'};

  // Small reusable light textures keep live effects soft at the 2x backing resolution.
  function lightTile(tone,shaft=false){
    const key=tone+(shaft?' shaft':' bloom');
    if(lightTiles.has(key))return lightTiles.get(key);
    const tile=document.createElement('canvas');tile.width=64;tile.height=64;
    const d=tile.getContext('2d');
    if(shaft){
      const fade=d.createLinearGradient(0,0,0,64);
      fade.addColorStop(0,'rgba('+tone+',.9)');fade.addColorStop(1,'rgba('+tone+',0)');
      d.fillStyle=fade;d.globalAlpha=.12;
      for(let i=0;i<8;i++){
        d.beginPath();d.moveTo(40+i*.7,0);d.lineTo(56-i*.7,0);
        d.lineTo(42-i*1.6,64);d.lineTo(i*1.7,64);d.closePath();d.fill();
      }
    }else{
      const glow=d.createRadialGradient(32,32,0,32,32,32);
      glow.addColorStop(0,'rgba('+tone+',1)');glow.addColorStop(.43,'rgba('+tone+',.55)');
      glow.addColorStop(1,'rgba('+tone+',0)');d.fillStyle=glow;d.fillRect(0,0,64,64);
    }
    lightTiles.set(key,tile);return tile;
  }
  function haze(c,tone,x,y,rx,ry,alpha){
    c.globalAlpha=alpha;
    c.drawImage(lightTile(tone),x-rx,y-ry,rx*2,ry*2);
  }
  function lightShaft(c,tone,x,y,w,h,alpha){
    c.globalAlpha=alpha;c.drawImage(lightTile(tone,true),x,y,w,h);
  }
  function ventPlume(c,x,y,t,tone,drift,height,strength){
    for(let i=0;i<5;i++){
      const age=(t*.19+i/5)%1;
      const center=x+age*drift+Math.sin(age*5+i)*2;
      haze(c,tone,center,y-age*height,2+age*13,2+age*6,
        Math.sin(age*Math.PI)*strength);
    }
  }
  let harbourMist;
  function harbourAir(c,t){
    if(!harbourMist){
      const band=illustration(192,24);
      for(let i=0;i<15;i++){
        const x=noise(55+i*3)*192,y=9+noise(111+i)*7,rx=13+noise(241+i)*24;
        for(const wrap of [-192,0,192])haze(band,tones.fog,x+wrap,y,rx,4+noise(i+33)*5,.19);
      }
      harbourMist=band.canvas;
    }
    // Slow sheets move at different depths across the distant loading quays.
    for(let i=0;i<2;i++){
      const scale=i===0?1:.74,span=192*scale,offset=(t*(i===0?2.5:4.1)+71*i)%span;
      c.globalAlpha=i===0?.63:.38;
      for(let x=offset-span;x<W;x+=span)c.drawImage(harbourMist,x,77+i*18,span,24*scale);
    }
    // Small silhouettes cross the open sky east of the crane, then leave the frame.
    const phase=(t+4)%27;
    for(let i=0;i<3;i++){
      const x=405-phase*8+i*7;
      if(x<241||x>W+4)continue;
      const y=29+Math.sin(phase*.48+i*.35)*2+i*2.4;
      const wing=Math.sin(t*5+i)*1.2-.6;
      c.globalAlpha=Math.min(.7,(x-241)*.055);c.strokeStyle='#46575b';c.lineWidth=.67;
      c.beginPath();c.moveTo(x-2.5,y+wing);c.quadraticCurveTo(x-1,y-.5,x,y+.6);
      c.quadraticCurveTo(x+1,y-.5,x+2.1,y+wing*.8);c.stroke();
    }
  }
  function floatingDust(c,room,t,leaves){
    // Stable phases avoid both per-frame allocation and a burst when entering a room.
    for(let i=0;i<(leaves?13:8);i++){
      const seed=room*71+i*43,phase=(noise(seed)*12+t*(.07+noise(seed+1)*.04))%1;
      const x=noise(seed+2)*W+Math.sin(phase*6.28+i)*(leaves?9:3)+phase*8;
      const y=11+noise(seed+3)*92+phase*(leaves?36:13);
      c.globalAlpha=Math.sin(phase*Math.PI)*(leaves?.65:.36);
      if(leaves&&i%4===0){
        const turn=Math.cos(phase*10+i);
        rect(c,x,y,1+Math.abs(turn)*2,1,'#b4a068');
        rect(c,x+(turn>0?1:-1),y+1,1,1,'#727e52');
      }else rect(c,x,y,1,1,leaves?'#d6d9a1':'#d2d5bd');
    }
  }
  function dripRing(c,x,y,t,delay){
    const phase=(t*.33+delay)%1;
    if(phase<.38){
      const fall=phase/.38;c.globalAlpha=.46*fall;
      rect(c,x,y-24*(1-fall*fall),1,1+fall*2,'#b7d7c5');
      return;
    }
    const age=(phase-.38)/.62,reach=2+age*12;
    c.globalAlpha=.52*(1-age);
    for(const side of [-1,1]){
      rect(c,x+side*reach,y,2,1,'#bbd9c9');
      rect(c,x+side*reach*.55,y+age*2,3,1,'#92b9b5');
    }
  }
  function seedLantern(c,x,y,t){
    const sway=Math.round(Math.sin(t*.63+x)*2);
    const tip=x+sway,bend=x+Math.round(sway*.4),mid=Math.floor(y*.5);
    c.globalAlpha=.89;
    stroke(c,x,0,bend,mid,'#455648');stroke(c,bend,mid,tip,y-4,'#667256');
    stroke(c,bend,mid,bend-5,mid-3,'#889064');rect(c,bend-6,mid-3,3,1,'#949968');
    const strength=.54+.16*Math.sin(t*.81+x);
    haze(c,tones.sun,tip,y,11,13,strength*.75);
    c.globalAlpha=.92;
    rect(c,tip-2,y-4,5,8,'#57624d');rect(c,tip-3,y-2,7,4,'#747a50');
    rect(c,tip-1,y-3,3,6,'#d1b26a');rect(c,tip,y-2,2,3,'#edcc7c');
    rect(c,tip,y+4,1,2,'#82794b');
  }
  let greenhouseFrond;
  function canopyBreeze(c,room,t){
    if(!greenhouseFrond){
      const leaf=illustration(37,48);
      leaf.strokeStyle='#475b50';leaf.lineWidth=1.1;leaf.beginPath();leaf.moveTo(5,0);
      leaf.bezierCurveTo(15,7,9,29,24,43);leaf.stroke();
      for(let i=0;i<9;i++){
        const v=i/9,x=8+6*v+6*v*v,y=4+i*4,spread=12*(1-v*.62);
        for(const side of [-1,1]){
          const dx=side*spread,endX=x+dx,endY=y+5+v*3;
          leaf.beginPath();leaf.moveTo(x,y);
          leaf.quadraticCurveTo(x+dx*.76,y-.8,endX,endY);
          leaf.quadraticCurveTo(x+dx*.55,y+3.9,x,y+.6);leaf.closePath();
          leaf.fillStyle=side<0?'#526c57':'#83916c';leaf.fill();
          leaf.strokeStyle=side<0?'#708267':'#a2a27a';leaf.lineWidth=.35;
          leaf.beginPath();leaf.moveTo(x,y+.25);leaf.quadraticCurveTo(x+dx*.67,y+1.2,endX,endY);leaf.stroke();
        }
      }
      greenhouseFrond=leaf.canvas;
    }
    const wind=Math.sin(.49*t+room*.7)+.38*Math.sin(1.02*t);
    for(let i=0;i<3;i++){
      const seed=room*31+i*14,anchor=33+i*141+noise(seed)*23,size=.50+.36*noise(seed+4);
      c.save();c.translate(anchor,-2);c.rotate((i-1)*.18+wind*.058);
      c.scale((i%2?-1:1)*size,size);c.globalAlpha=.73;
      c.drawImage(greenhouseFrond,-5,0,37,48);c.restore();
    }
  }
  function viaductFreight(c,t,power){
    // Wheels sit on the viaduct's painted rails, a full depth layer behind the player.
    const nose=power?(t*17+95)%620-60:71,rail=27;
    c.globalAlpha=.92;
    for(let i=0;i<3;i++){
      const x=Math.floor(nose-i*19);
      if(x<-19||x>W)continue;
      rect(c,x-1,rail-7,17,5,'#394c51');
      rect(c,x,rail-8,14,1,'#778380');
      rect(c,x,rail-3,17,2,'#263e49');
      rect(c,x+2,rail-1,3,2,'#20343d');rect(c,x+11,rail-1,3,2,'#20343d');
      if(i===0){
        rect(c,x+7,rail-10,7,5,'#41585c');rect(c,x+8,rail-9,4,2,'#9aa79b');
        rect(c,x+15,rail-5,2,1,'#dbbb88');
        if(power)haze(c,tones.sun,x+17,rail-5,7,3,.33);
        c.globalAlpha=.92;
      }else{
        for(let rib=2;rib<15;rib+=4)rect(c,x+rib,rail-7,1,4,'#607173');
        rect(c,x+16,rail-3,3,1,'#52656b');
      }
    }
  }
  function inductionArcs(c,s,t,cameraY){
    const image=images.induction;
    if(!image.complete||!image.naturalWidth)return;
    const crop=districtCrop(3,image,cameraY);
    // Terminals on the three copper windings in induction21, in source pixels.
    for(const [index,ends] of [[151,130,190,106],[271,111,307,145]].entries()){
      const cycle=(t*.43+index*.47+.16)%1;
      const power=s.flags?.magnet?1:.55;
      const envelope=cycle<.42?Math.sin(Math.PI*cycle/.42)*power:0;
      if(envelope<.04)continue;
      const [ax,ay,bx,by]=ends;
      const x=(ax-crop.x)*W/crop.w,y=(ay-crop.y)*178/crop.h;
      const dx=(bx-ax)*W/crop.w,dy=(by-ay)*178/crop.h;
      const frame=Math.floor(t*9)+index*37;
      haze(c,tones.blue,x+dx/2,y+dy/2,18,10,envelope*.19);
      c.globalAlpha=envelope*.78;
      let px=x,py=y;
      for(let i=1;i<=6;i++){
        const f=i/6,spread=Math.sin(f*Math.PI);
        const nx=x+dx*f+(noise(frame*17+i*3)-.5)*5*spread;
        const ny=y+dy*f+(noise(frame*29+i*7)-.5)*8*spread;
        stroke(c,px,py,nx,ny,i===1||i===6?'#d2e7e3':'#93c9de');
        if(i===3)stroke(c,nx,ny,nx-1,ny+4,'#76a4bf');
        px=nx;py=ny;
      }
    }
  }
  function districtAir(c,s,top){
    const room=s.room,t=atmosphereTime(s);
    c.save();c.translate(0,top);
    if(room>=20&&room<=28)zoomDistrict(c,0);
    if(room===0){
      harbourAir(c,t);
      lightShaft(c,tones.sun,204,0,112,138,.23);
      lightShaft(c,tones.sun,252,0,75,100,.13);
      ventPlume(c,100,84,t,tones.fog,29,28,.19);
      floatingDust(c,room,t,false);
    }else if(room===1||room===2){
      if(!s.flags?.drained){
        dripRing(c,room===1?91:50,143,t,.11);
        dripRing(c,room===1?216:194,151,t,.56);
        ventPlume(c,room===1?43:18,128,t,tones.fog,13,10,.14);
      }
    }else if(room===3){
      lightShaft(c,tones.blue,190,0,132,135,.16);
      inductionArcs(c,s,t,top-HUD);
    }else if((room>=11&&room<=19)||room===26){
      // Warm glasshouse skylights give way to cooler condenser vapour underground.
      const canopy=room>=14&&room<=19,shaftX=32+noise(room*8)*208;
      const wind=canopy?Math.sin(.49*t+room*.7):0;
      lightShaft(c,canopy?tones.sun:tones.fog,shaftX+wind*2,0,91,132,canopy?.24+wind*.035:.14);
      if(!canopy)ventPlume(c,74+noise(room)*212,122,t,tones.fog,22,15,.13);
      floatingDust(c,room,t,canopy);
      if(canopy)canopyBreeze(c,room,t);
      if(room===15||room===19){
        seedLantern(c,room===15?36:88,room===15?39:27,t);
        seedLantern(c,room===15?281:318,room===15?25:51,t);
      }
    }else if(room===22){
      viaductFreight(c,t,s.flags?.yardPower);
    }else if(room===23){
      haze(c,tones.coil,306,72,44,37,.19+.04*Math.sin(t*1.7));
      for(let i=0;i<7;i++){
        const age=(t*.25+i/7)%1;
        c.globalAlpha=.72*Math.sin(age*Math.PI);
        rect(c,300+11*Math.sin(i*6.9+age*2)+age*7,71-age*49,1,1,'#e4ab70');
      }
    }else if(room===28){
      lightShaft(c,tones.blue,124,0,63,101,.19);
      dripRing(c,159,100,t,.65);
    }else{
      const foundry=room===27,dusty=foundry||room===8||room===9;
      lightShaft(c,dusty?tones.sun:tones.blue,foundry?221:35+noise(room)*242,
        0,foundry?58:78,112,dusty?.17:.11);
      floatingDust(c,room,t,false);
    }
    c.restore();
  }
  function paintedWater(c,image,inset,sy,sw,sh,top,t){
    // Refract only the water in the original painting, under its fixed waterline.
    const line=Math.max(0,Math.ceil((image.naturalHeight*.72-sy)*178/sh));
    for(let row=line;row<178;row+=3){
      const depth=(row-line)/Math.max(1,178-line),h=Math.min(3,178-row);
      const wave=Math.sin(row*.45+t*2.1)+.55*Math.sin(row*.91-t*1.2);
      const offset=wave*depth*sw/W*.85,pad=depth*sw/W*1.5;
      c.drawImage(image,inset+pad+offset,sy+row*sh/178,sw-2*pad,h*sh/178,0,top+row,W,h);
    }
  }
  let intakeRotor;
  function runningIntake(c,image,crop,top,t){
    // Only the blades turn. The riveted hub and masonry keep their painted light.
    const cx=image.naturalWidth*.838,cy=image.naturalHeight*.386;
    const rx=image.naturalWidth*.134,ry=image.naturalHeight*.268;
    if(!intakeRotor){
      intakeRotor=document.createElement('canvas');
      intakeRotor.width=intakeRotor.height=Math.ceil(2*Math.max(rx,ry));
      const d=intakeRotor.getContext('2d'),side=intakeRotor.width,mid=side/2;
      d.drawImage(image,cx-rx,cy-ry,rx*2,ry*2,0,0,side,side);
      const rim=d.createRadialGradient(mid,mid,0,mid,mid,mid);
      rim.addColorStop(0,'transparent');rim.addColorStop(.19,'transparent');rim.addColorStop(.255,'black');
      rim.addColorStop(.974,'black');rim.addColorStop(1,'transparent');
      d.globalCompositeOperation='destination-in';d.fillStyle=rim;d.fillRect(0,0,side,side);
    }
    c.save();c.translate((cx-crop.x)*W/crop.w,top+(cy-crop.y)*178/crop.h);
    c.scale(rx*W/crop.w,ry*178/crop.h);c.rotate(t*.24);
    c.drawImage(intakeRotor,-1,-1,2,2);c.restore();
  }
  function drawDistrict(c,s,cameraY) {
    const image=images[paintedRooms[s.room]];
    if(!image?.complete||!image.naturalWidth)return false;
    const top=HUD+cameraY;
    const crop=districtCrop(s.room,image,cameraY),{x:inset,y:sy,w:sw,h:sh}=crop;
    c.save();
    if(s.room===1)c.scale(pumpBayWidth/W,1);
    c.drawImage(image,inset,sy,sw,sh,0,top,W,178);
    if(s.room===1&&s.flags?.drained&&!reducedMotion?.matches)runningIntake(c,image,crop,top,s.t||0);
    if((s.room===1||s.room===2)&&!s.flags?.drained&&!reducedMotion?.matches){
      paintedWater(c,image,inset,sy,sw,sh,top,s.t||0);
    }
    c.restore();
    rect(c,0,top,W,178,s.room===0?'#14223548':s.room===3?'#09132a32':'#0a22272c');
    if(s.room===1&&!s.flags.drained){
      for(let n=0;n<9;n++){
        const x=19+n*43+Math.round(Math.sin(atmosphereTime(s)*.86+n)*2);
        rect(c,x,top+131+(n*13)%23,3+n%4,1,'#9cc4ae46');
      }
    }
    if(s.room===0)rect(c,228,184,48,60,'#071a24');
    return true;
  }
  function drawInteriorDetail(c,s) {
    const t=atmosphereTime(s);
    c.save();
    function grille(x,y){
      rect(c,x,y,27,9,'#213239');rect(c,x+1,y,25,1,'#626f69');
      for(let i=0;i<8;i++)rect(c,x+3+i*3,y+2,1,5,'#13282d');
    }
    if(s.room===6){
      grille(41,73);grille(286,153);
      // A maintenance lane bends around the two solid bulkheads.
      for(const [x,y] of [[65,145],[71,145],[78,145],[109,145],[115,145],[122,145],
                             [259,98],[265,98],[272,98],[307,98],[313,98],[320,98]]){
        rect(c,x,y,3,1,'#758078');rect(c,x+1,y-1,2,1,'#69746c');
      }
      rect(c,83,177,53,1,'#24363b');rect(c,83,178,53,1,'#4c5955');
      for(let x=87;x<135;x+=12)rect(c,x,176,2,3,'#606a60');
      ventPlume(c,51,76,t,tones.fog,13,-12,.16);
      ventPlume(c,304,158,t+.8,tones.fog,-11,7,.13);
    }else if(s.room===7){
      rect(c,23,46,5,99,'#1a3036');rect(c,24,46,1,99,'#536968');
      for(let y=50;y<145;y+=21)rect(c,22,y,7,2,'#627371');
      for(const [x,y] of [[46,57],[286,163]]){
        grille(x,y);rect(c,x-1,y+10,30,1,'#375457');
        rect(c,x+2+Math.floor(t*4+x)%22,y+11,3,1,'#537670');
      }
      if(s.flags?.drained){
        ventPlume(c,58,60,t,tones.fog,15,-13,.19);
        ventPlume(c,298,167,t+1.4,tones.fog,-16,11,.16);
      }
    }else if(s.room===10||s.room===21){
      const coil=s.room===10;
      for(const x of [54,189,323]){
        const strength=.14+.03*Math.sin(t*1.8+x);
        haze(c,coil?tones.coil:tones.fog,x,51,22,13,strength);
      }
    }
    c.restore();
  }
  function railGlints(c,b,t) {
    const track=b.h-8,phase=Math.floor(t*14)%32;
    for(let offset=(32-phase)%32;offset<track;offset+=32){
      const y=b.y+3+offset;
      rect(c,b.x+2,y,1,Math.min(3,track-offset),'#8ec7bd');
      rect(c,b.x+3,y,1,1,'#d4e4bd');
    }
  }
  const passageEdges=new Map(),edgePaintings=new Map(),passageStructures=new Map();
  for(const strip of root.DeepRelayCore?.ROUTE_STRIPS||[]){
    strip.forEach((room,index)=>{
      const edges=[];
      if(index>0)edges.push({neighbor:strip[index-1],westRoom:strip[index-1],atWestEdge:true});
      if(index+1<strip.length)edges.push({neighbor:strip[index+1],westRoom:room,atWestEdge:false});
      passageEdges.set(room,edges);
    });
  }
  const BLEND_WIDTH=36;
  // The intake wall and the arcade meet at the waterline. Only the water
  // crosses the join; the pier's reflection softens with depth.
  function pierWater(image){
    const d=illustration(48,48),east=illustration(48,48);
    const w=image.naturalWidth,h=image.naturalHeight,water=h*.72;
    const bayScale=w/pumpBayWidth,channel=districtCrop(2,image,0),scale=channel.w/W;
    const lip=24-(W-pumpBayWidth);
    d.drawImage(image,w-lip*bayScale,water,lip*bayScale,48*bayScale,0,0,lip,48);
    d.save();d.translate(lip,0);d.scale(-1,1);
    d.drawImage(image,w-(48-lip)*bayScale,water,(48-lip)*bayScale,48*bayScale,-(48-lip),0,48-lip,48);d.restore();
    east.drawImage(image,channel.x-24*scale,water,48*scale,48*scale,0,0,48,48);
    const mix=east.createLinearGradient(4,0,42,0);
    mix.addColorStop(0,'transparent');mix.addColorStop(1,'black');
    east.globalCompositeOperation='destination-in';east.fillStyle=mix;east.fillRect(0,0,48,48);
    d.drawImage(east.canvas,0,0,48,48);
    const reflection=illustration(40,48);
    reflection.drawImage(image,w*.565,water,w*.035,h*.25,4,0,31,48);
    const sides=reflection.createLinearGradient(4,0,35,0);
    sides.addColorStop(0,'transparent');sides.addColorStop(.25,'black');
    sides.addColorStop(.73,'black');sides.addColorStop(1,'transparent');
    reflection.globalCompositeOperation='destination-in';reflection.fillStyle=sides;reflection.fillRect(0,0,40,48);
    const depth=reflection.createLinearGradient(0,0,0,48);
    depth.addColorStop(0,'#000');depth.addColorStop(1,'transparent');
    reflection.fillStyle=depth;reflection.fillRect(0,0,40,48);
    d.drawImage(reflection.canvas,6,0,40,48);
    d.fillStyle='#0a22272c';d.fillRect(0,0,48,48);
    const edges=d.createLinearGradient(0,0,48,0);
    edges.addColorStop(0,'transparent');edges.addColorStop(lip/48,'black');
    edges.addColorStop(.77,'black');edges.addColorStop(1,'transparent');
    d.globalCompositeOperation='destination-in';d.fillStyle=edges;d.fillRect(0,0,48,48);
    return d.canvas;
  }
  let pumpPier,pumpReflection;
  function drawPumpPier(c,room,cameraY){
    const image=images.sump;
    if(!image.complete||!image.naturalWidth)return;
    // One opaque pier spans both rooms. Its fluted cap, masonry shaft and plinth
    // come from the iron column in the painting. Both faces share the same raster.
    if(!pumpPier){
      const d=illustration(40,133),w=image.naturalWidth,h=image.naturalHeight;
      d.drawImage(image,w*.565,0,w*.035,h*.72,4,0,31,133);
      const shade=d.createLinearGradient(4,0,35,0);
      shade.addColorStop(0,'#1b23245c');shade.addColorStop(.16,'#89907735');
      shade.addColorStop(.57,'#172c2b0a');shade.addColorStop(.74,'#2739376a');shade.addColorStop(1,'#0f2026ac');
      d.fillStyle=shade;d.fillRect(4,0,31,133);
      for(const [y,height] of [[30,4],[34,3],[88,3],[126,4],[130,2]]){
        d.drawImage(image,w*.565,h*.315,w*.064,h*.014,1,y,37,height);
        d.fillStyle='#293e3b';d.fillRect(1,y+height-1,37,1);
      }
      d.fillStyle='#9e9c783b';d.fillRect(5,38,1,49);
      pumpPier=d.canvas;pumpReflection=pierWater(image);
    }
    const origin=room===1?W:0;
    // Register the water and reflection at the same height as the far wall, on jumps as well.
    const crop=districtCrop(1,image,cameraY);
    const waterY=(image.naturalHeight*.72-crop.y)*178/crop.h;
    const dstX=origin-18,top=HUD+cameraY;
    c.drawImage(pumpPier,dstX,top,40,waterY+.5);
    c.drawImage(pumpReflection,origin-24,top+waterY,48,178-waterY);
  }
  function featherMargin(canvas,atWestEdge){
    const d=canvas.getContext('2d'),mask=d.createLinearGradient(0,0,canvas.width,0);
    mask.addColorStop(0,atWestEdge?'rgba(0,0,0,.5)':'transparent');
    mask.addColorStop(1,atWestEdge?'transparent':'rgba(0,0,0,.5)');
    d.globalCompositeOperation='destination-in';d.fillStyle=mask;
    d.fillRect(0,0,canvas.width,canvas.height);
  }
  // Reflect the adjoining painting into this margin. At the join, both sides
  // contain the same 50/50 mixture. Keep the live atmosphere and terrain on top.
  function blendPassage(c,s,edge,cameraY){
    const key=s.room+':'+edge.neighbor;
    const revision=status.loaded.length+':'+!!s.flags.drained+':'+!!s.flags.yardPower;
    let cached=edgePaintings.get(key);
    if(!cached||cached.revision!==revision){
      const strip=document.createElement('canvas');
      strip.width=BLEND_WIDTH*BACKING_SCALE;strip.height=(VIEW_BOTTOM-HUD)*BACKING_SCALE;
      const d=strip.getContext('2d');
      d.save();d.scale(BACKING_SCALE,BACKING_SCALE);d.translate(edge.atWestEdge?W:BLEND_WIDTH,-HUD);d.scale(-1,1);
      drawBackdropArt(d,{...s,room:edge.neighbor,t:0},0);
      d.restore();
      featherMargin(strip,edge.atWestEdge);
      cached={revision,strip};edgePaintings.set(key,cached);
    }
    c.drawImage(cached.strip,edge.atWestEdge?0:W-BLEND_WIDTH,HUD+cameraY,BLEND_WIDTH,VIEW_BOTTOM-HUD);
  }
  function trestlePost(c,x,y){
    rect(c,x-1,y,4,184-y,'#273d46');rect(c,x,y,1,184-y,'#516469');
    stroke(c,x+1,y+15,x+(x<0?12:-12),y+3,'#5c6b6b');
    rect(c,x-3,180,8,4,'#374c52');
  }
  function pipeCrossing(c,y,condenser){
    const pipe=condenser?'#687866':'#526b70',rim=condenser?'#a2a584':'#9aaca1';
    trestlePost(c,-27,y+4);trestlePost(c,25,y+4);
    rect(c,-36,y,72,7,'#253b42');rect(c,-36,y+1,72,4,pipe);
    for(const x of [-29,-4,22]){
      rect(c,x,y-2,5,10,'#354b50');rect(c,x+1,y-2,2,9,rim);
    }
    if(condenser){
      for(const x of [-14,12]){rect(c,x,y+6,2,6,'#6e7755');rect(c,x+2,y+7,3,2,'#86915e');}
    }
  }
  function canopyCrossing(c,y,west){
    for(const x of [-38,38]){
      stroke(c,x-2,-64,x,y-4,'#3b5044');
      stroke(c,x,y-6,x+7,38,'#546650');
    }
    cable(c,-39,y-7,38,y-3,9,'#283f39');
    cable(c,-39,y-8,38,y-4,9,'#748264');
    for(const x of [-23,-13,14,29]){
      stroke(c,x-1,y-2,x+3,y+4,'#677854');
      rect(c,x+2,y+2,4,2,'#83905d');rect(c,x+4,y,2,2,'#a1a073');
    }
    const length=west%2?9:15;
    rect(c,1,y+2,1,length,'#606c50');
    oval(c,1,y+length+4,4,5,'#637353');oval(c,1,y+length+4,2,3,'#d3b771');
    rect(c,1,y+length+2,1,3,'#ecd390');
  }
  function overheadSpan(c,y,foundry){
    // The steel chord and cross-braces continue through both camera panels.
    const edge=foundry?'#9c806a':'#87908b',web=foundry?'#655e55':'#4b6268';
    trestlePost(c,-32,y+6);trestlePost(c,31,y+6);
    rect(c,-37,y,74,2,edge);rect(c,-37,y+2,74,2,'#354850');
    for(let x=-36;x<36;x+=12){
      stroke(c,x,y+3,x+6,y+8,web);stroke(c,x+6,y+8,x+12,y+3,web);
    }
    rect(c,-37,y+9,74,2,web);
    if(foundry){
      for(const x of [-6,5]){
        rect(c,x,y+11,1,8,'#8e836e');rect(c,x-2,y+17,5,4,'#9b7c5d');
        rect(c,x-3,y+21,7,2,'#b49a70');rect(c,x,y+23,1,2,'#665e53');
      }
    }else{
      cable(c,-36,y+11,36,y+11,7,'#3f565b');
      rect(c,-4,y+13,8,6,'#344b52');rect(c,-2,y+15,4,2,'#c5a471');
    }
  }
  function passageStructure(west){
    let plate=passageStructures.get(west);
    if(!plate){
      plate=document.createElement('canvas');plate.width=92;plate.height=248;
      const d=plate.getContext('2d'),y=88+west%4*7;
      d.translate(46,64);
      if(west>=14&&west<=18)canopyCrossing(d,y,west);
      else if(west===31)canopyCrossing(d,y,west);
      else if(west>=20||west===8||west===9)overheadSpan(d,y,[26,27,28,30].includes(west));
      else pipeCrossing(d,y,west===12);
      passageStructures.set(west,plate);
    }
    return plate;
  }
  function passageScenery(c,s,cameraY){
    for(const edge of passageEdges.get(s.room)||[]){
      if(edge.westRoom===1){
        drawPumpPier(c,s.room,cameraY);
        continue;
      }
      blendPassage(c,s,edge,cameraY);
      const plate=passageStructure(edge.westRoom),half=plate.width/2;
      c.drawImage(plate,edge.atWestEdge?half:0,0,half,plate.height,
        edge.atWestEdge?0:W-half,-64,half,plate.height);
    }
    // The amber shaft guides identify the same opening above the flooded landing.
    if(s.room===0||s.room===1){
      const top=s.room===0?169:HUD+cameraY-5,bottom=s.room===0?234:82;
      for(const x of [231,272]){
        rect(c,x,top,3,bottom-top,'#38494c');rect(c,x,top,1,bottom-top,'#8b7960');
        for(let y=bottom-8;y>=top;y-=13){
          rect(c,x-1,y,5,2,'#62685e');rect(c,x,y,2,1,'#ca9d64');
        }
      }
    }
  }
  function sluiceWheelhouse(c){
    const cx=118,cy=80;
    c.translate(0,-18);
    // The travelling mesh screen lifts wet aggregate onto the belt.
    polygon(c,[[0,104],[90,104],[126,120],[130,131],[0,121]],'#283e43');
    stroke(c,0,104,90,104,'#66807b');
    for(let i=0;i<4;i++){
      const x=12+i*22;
      rect(c,x,103,3,18,'#526968');rect(c,x,104,1,16,'#83928a');
    }
    oval(c,cx+3,cy+1,42,40,'#324448');oval(c,cx,cy,41,39,'#718278');
    oval(c,cx,cy,39,37,'#525d58');oval(c,cx,cy,36,34,'#293e42');
    for(let i=0;i<16;i++){
      const a=i*Math.PI/8,dx=Math.cos(a),dy=Math.sin(a);
      rect(c,cx+dx*38,cy+dy*36,2,1,'#a09d87');
    }
    oval(c,cx,cy,13,12,'#56665f');oval(c,cx-1,cy-1,11,10,'#887f68');
    oval(c,cx-1,cy-1,8,7,'#455652');oval(c,cx-2,cy-2,5,4,'#a3997e');
    for(let x=0;x<4;x++)rect(c,cx-7+x*4,cy+6-x%2,1,1,'#b59d76');
    for(const x of [189,241,293,345]){
      const y=108-(x-164)*.21;
      rect(c,x,y,4,145-y,'#384c50');rect(c,x,y,1,145-y,'#65726a');
      stroke(c,x+2,y+29,x+37,y-6,'#51605e');
    }
    polygon(c,[[141,112],[384,59],[384,68],[142,122]],'#364648');
    stroke(c,141,112,384,59,'#899187');stroke(c,142,122,384,68,'#657774');
    for(let x=149;x<384;x+=11){
      const y=115-(x-141)*.217;
      oval(c,x,y,3,2,'#78786c');rect(c,x,y,1,1,'#43494b');
      stroke(c,x+3,y+3,x+9,y-3,'#586361');
    }
  }
  let impeller=null;
  function drawSluiceDrive(c,s,screenTop){
    if(!impeller){
      // Cast vanes curve back into the flow. The fixed axle cap and casing
      // are in the painting, while all sixteen blades turn as one casting.
      impeller=document.createElement('canvas');
      impeller.width=impeller.height=72*BACKING_SCALE;
      const g=impeller.getContext('2d');
      g.scale(BACKING_SCALE,BACKING_SCALE);g.translate(36,36);
      const copper=g.createLinearGradient(14,-2,34,5);
      copper.addColorStop(0,'#3f5353');copper.addColorStop(.45,'#748078');
      copper.addColorStop(.68,'#586a64');copper.addColorStop(1,'#465a59');
      for(let i=0;i<16;i++){
        g.save();g.rotate(i*Math.PI/8);
        g.beginPath();g.moveTo(12,4);g.quadraticCurveTo(19,0,33,-5);
        g.lineTo(35,1);g.quadraticCurveTo(23,1,13,8);g.closePath();
        g.fillStyle=copper;g.fill();
        g.beginPath();g.moveTo(13,4);g.quadraticCurveTo(22,-1,33,-4.5);
        g.lineWidth=.65;g.strokeStyle=i%4===0?'#c4ae8a':'#949b88';g.stroke();
        g.fillStyle='#716e5a';g.fillRect(28,-1,1.4,1.2);
        g.restore();
      }
    }
    const t=s.flags.drained?atmosphereTime(s):0;
    c.save();c.translate(118,screenTop+62);c.scale(1,34/36);
    c.rotate(t*.32);c.globalAlpha*=.9;c.imageSmoothingEnabled=true;
    c.drawImage(impeller,-36,-36,72,72);c.restore();
    // Wet aggregate rides the receding belt to the adjoining transfer mill.
    c.save();c.translate(0,screenTop);
    for(let i=0;i<5;i++){
      const phase=(i/5+t*.043)%1,x=145+phase*236,y=93-phase*51.5;
      c.globalAlpha=Math.min(1,phase*16,(1-phase)*16)*.78;
      rect(c,x,y-2,4,2,'#57685f');rect(c,x+1,y-3,2,1,'#959481');
    }
    c.restore();
  }
  function bellmouthTrolley(c){
    // The bronze casting hangs from the travelling crane on its way to the Dock.
    for(let x=-18;x<W;x+=91){
      polygon(c,[[x,153],[x+5,57],[x+19,26],[x+22,26],[x+11,60],[x+6,153]],'#3d4e50');
      stroke(c,x+7,57,x+20,28,'#757f78');
    }
    rect(c,0,23,W,7,'#3a484b');rect(c,0,22,W,2,'#7a8177');
    for(let x=3;x<W;x+=15)rect(c,x,26,2,1,'#929081');
    rect(c,128,25,47,7,'#26383d');
    for(const x of [134,167]){
      oval(c,x,28,4,4,'#929384');oval(c,x,28,2,2,'#424c4d');
    }
    // Clip the bell's chain to the trolley rail.
    c.save();c.beginPath();c.rect(118,32,70,99);c.clip();foundryBell(c,150,61,.79);c.restore();
    cable(c,174,33,296,30,14,'#475656');
    rect(c,295,28,23,14,'#34494f');rect(c,298,31,14,5,'#647b79');
    stroke(c,308,42,308,70,'#7e8a7e');
    stroke(c,309,71,314,75,'#809089');stroke(c,314,75,318,71,'#809089');
  }
  function freightGantry(c){
    // Empty chain drops into the central lift; the loaded sling is parked to its west.
    rect(c,0,28,W,10,'#354b4b');rect(c,0,27,W,2,'#78877a');
    for(let x=0;x<W;x+=17)stroke(c,x,36,x+13,30,'#617168');
    for(const x of [50,114,184]){
      oval(c,x,39,5,5,'#344745');oval(c,x,39,3,3,'#898b78');
      stroke(c,x,44,x,x===184?82:73,'#6a786c');
    }
    for(const x of [43,81]){
      rect(c,x,76,35,26,'#594f46');rect(c,x+1,77,33,2,'#957d60');
      polygon(c,[[x,76],[x+6,73],[x+39,73],[x+35,76]],'#92836d');
      polygon(c,[[x+35,76],[x+39,73],[x+39,97],[x+35,102]],'#4a5149');
      for(let y=81;y<100;y+=5){
        rect(c,x+2,y,31,1,'#716252');
        rect(c,x+7+(y%8),y+1,8+(y%5),1,'#85745e');
      }
      rect(c,x+5,78,3,22,'#354748');rect(c,x+26,78,3,22,'#354748');
      stroke(c,x+14,90,x+16,86,'#ad9b7e');stroke(c,x+16,86,x+18,90,'#ad9b7e');
      rect(c,x+16,89,1,4,'#ad9b7e');
    }
    rect(c,39,102,83,4,'#405357');
    stroke(c,50,72,39,102,'#8e927e');stroke(c,114,72,122,102,'#8e927e');
    const rand=sampler(4171);
    for(let x=234;x<W;x+=8+rand(10)){
      const length=7+rand(10)+Math.round((x-234)*.38),tail=x-4-rand(6);
      cable(c,x,26,tail,26+length,2,'#596a4f');
      for(let y=36;y<25+length;y+=5+rand(6)){
        const cx=x+(tail-x)*(y-26)/length;
        rect(c,cx-3,y,4,2,'#7d845b');rect(c,cx+1,y-1,3,1,'#92a074');
      }
    }
  }
  const crossingPlates=new Map();
  function drawCrossing(c,s,screenTop,frame){
    const height=VIEW_BOTTOM-HUD;
    const revision=status.loaded.length+':'+!!s.flags.drained;
    let cached=crossingPlates.get(s.room);
    if(!cached||cached.revision!==revision){
      const plate=document.createElement('canvas');plate.width=W*BACKING_SCALE;plate.height=height*BACKING_SCALE;
      const d=plate.getContext('2d');
      // Reflect the two adjoining vistas into the crossing. Their outer edges
      // line up with the original paintings while the architecture joins them.
      for(const [i,room] of [frame.west,frame.east].entries()){
        const side=document.createElement('canvas');side.width=plate.width;side.height=plate.height;
        const g=side.getContext('2d');
        g.scale(BACKING_SCALE,BACKING_SCALE);
        g.translate(W,-HUD);g.scale(-1,1);
        drawBackdropArt(g,{...s,room,t:0},0);
        if(i){
          g.setTransform(1,0,0,1,0,0);
          const fade=g.createLinearGradient(65*BACKING_SCALE,0,(W-65)*BACKING_SCALE,0);
          fade.addColorStop(0,'transparent');fade.addColorStop(1,'#000');
          g.globalCompositeOperation='destination-in';g.fillStyle=fade;g.fillRect(0,0,plate.width,plate.height);
        }
        d.drawImage(side,0,0);
      }
      rect(d,0,0,plate.width,plate.height,'#14282d38');
      const structure=illustration(W,height);
      if(s.room===29)sluiceWheelhouse(structure);
      if(s.room===30)bellmouthTrolley(structure);
      if(s.room===31)freightGantry(structure);
      patina(structure,W,height,852*s.room,18);
      d.globalAlpha=s.room===29?1:.84;d.drawImage(structure.canvas,0,0);
      cached={revision,plate};crossingPlates.set(s.room,cached);
    }
    c.drawImage(cached.plate,0,screenTop,W,height);
    if(s.room===29)drawSluiceDrive(c,s,screenTop);
  }
  function drawBackground(c,s,{cameraY=0}={}){
    c.save();c.imageSmoothingEnabled=true;
    drawBackdropArt(c,s,cameraY);
    passageScenery(c,s,cameraY);
    // Atmosphere belongs behind every platform, actor, collectible and weapon tell.
    districtAir(c,s,HUD+cameraY);
    c.restore();
  }
  function drawBackdropArt(c,s,cameraY){
    if(drawDistrict(c,s,cameraY))return;
    const warm=s.room>=8&&s.room<=9,screenTop=HUD+cameraY;
    rect(c,0,screenTop,W,VIEW_BOTTOM-HUD,warm?'#10252b':'#102832');
    const hasMoss=images.mossworks&&images.mossworks.complete&&images.mossworks.naturalWidth;
    const frame=roomFrames[s.room]||roomFrames[0];
    if(frame.source==='crossing'){
      drawCrossing(c,s,screenTop,frame);
      return;
    }
    if(frame.source==='sounding'||frame.source==='switchyard'){
      c.save();zoomDistrict(c,screenTop);
      if(frame.source==='sounding')drawSounding(c,s,screenTop,frame.panel);
      else drawYard(c,s,screenTop,frame.panel);
      c.restore();
      return;
    }
    const hasCanopy=images.canopy&&images.canopy.complete&&images.canopy.naturalWidth;
    const useMoss=frame.source==='mossworks'||(!frame.source&&s.room>=11);
    const image=frame.source==='canopy'&&hasCanopy?images.canopy:(useMoss||frame.source==='canopy')&&hasMoss?images.mossworks:images.background;
    if(image&&image.complete&&image.naturalWidth){
      c.save();c.globalAlpha=warm?.62:.92;
      const width=image.naturalWidth*frame.w;
      const crop=backdropCrop(image,image.naturalWidth*frame.x,image.naturalHeight*frame.y,width,width*190/W);
      if(frame.mirror){c.translate(384,0);c.scale(-1,1);}
      // The source already contains its machinery, roots, and lights. Keep that
      // composition intact instead of laying procedural industrial props on top.
      c.drawImage(image,crop.x,crop.y,crop.w,crop.h,0,screenTop-4-cameraY*.12,W,190);c.restore();
      rect(c,0,screenTop,384,177,frame.grade||(warm?'#172c2e35':'#102f3518'));
    }else distantArchitecture(c,s,cameraY);
    if(s.room===0||s.room===1)stationAtmosphere(c,s,cameraY);
    if(s.room===3)magneticRise(c,s,cameraY);
    // This dark shaft is gameplay depth under the real open dock drop.
    if(s.room===0)rect(c,228,184,48,60,'#071a24');
  }
  // Each texel is one backing pixel. World bounds and collision still use the 384-wide field.
  const TERRAIN_SCALE=2;
  const rockColors={
    sump:{cap:'#b5bcaa',lip:'#698578',joint:'#172a32',foot:'#22383e',faces:['#435b5b','#4a605b','#415556','#56685f'],facet:'#667973',vein:'#849084'},
    moss:{cap:'#c1bf99',lip:'#77875c',joint:'#1e3131',foot:'#2c413b',faces:['#51644c','#526a54','#405950','#57685a'],facet:'#718368',vein:'#97a282'},
    yard:{cap:'#b6c0b1',lip:'#75868c',joint:'#202c38',foot:'#303e47',faces:['#495e68','#4f6268','#455764','#58686a'],facet:'#70838a',vein:'#8b9998'},
    kiln:{cap:'#cab395',lip:'#8b7969',joint:'#302c32',foot:'#423c3f',faces:['#665850','#6b5d54','#625656','#715f53'],facet:'#877768',vein:'#ad9176'}
  };
  function wetStone(c,w,h,p,rand,ground){
    const moss=p===rockColors.moss;
    if(!moss&&p!==rockColors.sump)return;
    for(let x=rand(17)-8;x<w;x+=32+rand(52)){
      const length=9+rand(moss?33:16),depth=2+rand(moss?8:5);
      // A ledge catches moss in hairline seams. The clusters taper into mineral spalls.
      for(let xx=0;xx<length;xx++){
        const taper=Math.sin(Math.PI*(xx+.5)/length);
        const hang=Math.round(taper*depth*(.55+.42*Math.cos(xx*.47)));
        rect(c,x+xx,3,1,hang,moss?'#64714d':'#536b60');
        if(hang>2)rect(c,x+xx,3,1,1,moss?'#a3a372':'#8c9f89');
        if(hang>3)rect(c,x+xx,3+hang,1,1,moss?'#384b41':'#304c4c');
      }
    }
    if(!ground)return;
    for(let center=18+rand(45);center<w;center+=95+rand(116)){
      const run=Math.min(h-4,15+rand(24)),width=4+rand(6),kink=rand(5)-2;
      for(let i=-width;i<=width;i++){
        const lane=Math.abs(i)/width,taper=1-lane*lane;
        const length=Math.round(run*taper*(.45+.5*Math.cos(i*1.07)**2));
        for(let dy=2;dy<length;dy++){
          const shift=Math.round(kink*Math.min(1,(dy-2)/14));
          const color=i===-1&&dy<run*.7?'#92aea254':i<0?'#62827d61':'#203e4966';
          rect(c,center+i+shift,dy,1,1,color);
        }
      }
      rect(c,center-width+2,2,width+1,1,'#a8b8a79e');
      rect(c,center+kink-2,run-3,3,1,'#78948b72');
    }
  }
  function rockFace(c,w,h,rand,p,ground=false){
    rect(c,0,0,w,h,p.joint);
    const spacing=16,columns=Math.ceil(w/spacing)+1;
    let ceiling=Array(columns).fill(2),deepest=2;
    const edge=(row,x)=>{
      const k=Math.min(columns-2,Math.floor(x/spacing)),f=(x-k*spacing)/spacing;
      return Math.round(row[k]*(1-f)+row[k+1]*f);
    };
    while(deepest<h){
      const thickness=19+rand(16),phase=rand(96),wave=24+rand(43);
      const floor=ceiling.map((y,i)=>Math.max(y+11,
        Math.round(y*.36+deepest*.64+thickness+Math.sin((i*spacing+phase)/wave)*6+rand(10)-5)));
      for(let x=0;x<w;){
        const span=Math.min(w-x,19+rand(57)),end=x+span;
        const body=p.faces[rand(p.faces.length)],brow=2+rand(8),heel=2+rand(6),shelf=4+rand(9);
        const peak=.16+rand(43)/100,cut=.38+rand(39)/100,slant=4+rand(9);
        const lit=rand(4)===0?'#d6d3a23a':'#cad7ba29';
        for(let xx=x;xx<end;xx++){
          const dx=xx-x,f=dx/Math.max(1,span-1),top=edge(ceiling,xx),bottom=edge(floor,xx)-1;
          const shoulder=Math.max(0,brow-1.2*dx,heel-(end-1-xx)*.8);
          const yy=top+Math.round(shoulder)+1,height=bottom-yy;
          if(height<=0)continue;
          rect(c,xx,yy,1,height,body);
          const under=Math.max(1,Math.round(1+f*3+Math.max(0,f-cut)*slant));
          rect(c,xx,bottom-under,1,under,p.foot);
          const plane=Math.round(Math.max(0,shelf-Math.abs(f-peak)*span*.46+Math.sin(f*5)*1.8));
          if(plane){
            rect(c,xx,yy,1,Math.min(height,plane),lit);
            if(f<peak+.18)rect(c,xx,yy,1,1,p.facet);
          }
          const toe=Math.max(0,Math.round((f-cut)*26));
          if(toe>0)rect(c,xx,bottom-under-toe,1,toe,'#172d383b');
          if(f>.86&&f<.94)rect(c,xx,bottom-under-1,1,1,'#93a89b49');
        }
        if(span>22){
          const ox=x+6+rand(Math.max(1,span-20)),oy=edge(ceiling,ox)+6+rand(4);
          const reach=Math.min(end-ox-2,8+rand(11)),dip=2+rand(5),polarity=rand(2)?1:-1;
          stroke(c,ox,oy,ox+4,oy+polarity*2,p.facet);
          stroke(c,ox+4,oy+polarity*2,ox+reach,oy+polarity*2-1,p.facet);
          stroke(c,ox+5,oy+polarity*2+1,ox+reach,oy+polarity*2,p.foot);
          if(span>40){
            const fx=x+Math.floor(span*(.2+rand(40)/100)),fy=edge(ceiling,fx)+10;
            stroke(c,fx,fy,fx+5,fy+1,p.foot);
            stroke(c,fx+5,fy+1,fx+12,fy+dip,p.foot);
            rect(c,fx+7,fy+3,3,1,'#aab7a35e');
          }
          for(let j=0;j<Math.floor(span/8);j++){
            const xx=x+3+rand(span-8),upper=edge(ceiling,xx),bottom=edge(floor,xx);
            const yy=upper+4+rand(Math.max(1,bottom-upper-10)),run=2+rand(5);
            rect(c,xx,yy,run,1,'#24373d6b');
            if((j&1)===0)rect(c,xx+1,yy+1,Math.max(1,run-2),1,'#b6c1a25e');
          }
        }
        x=end;
      }
      ceiling=floor;deepest=Math.min(...floor);
    }
    if(sourceReady()){
      const im=images.background;
      c.save();c.globalCompositeOperation='soft-light';c.globalAlpha=.52;
      for(let x=0;x<w;){
        const span=Math.min(w-x,59+rand(69)),sw=span*1.25,sh=Math.min(im.naturalHeight*.19,h*1.1);
        const sx=im.naturalWidth*(.12+rand(17)/100),sy=im.naturalHeight*(.14+rand(47)/100);
        c.drawImage(im,sx,sy,sw,sh,x,0,span,h);x+=span;
      }
      c.restore();
    }
    if(h>32){
      const falloff=c.createLinearGradient(0,14,0,h);
      falloff.addColorStop(0,'#12212b00');falloff.addColorStop(1,'#101d2b73');
      c.fillStyle=falloff;c.fillRect(0,5,w,h-5);
    }
    rect(c,0,0,w,2,p.cap);rect(c,0,2,w,2,p.lip);
    for(let x=3+rand(10);x<w;x+=27+rand(35)){
      rect(c,x,4,7+rand(14),1,p.facet);rect(c,x+1,5,4+rand(6),1,p.lip);
    }
    wetStone(c,w,h,p,rand,ground);
  }
  function bolt(c,x,y){
    rect(c,x,y,4,3,'#1c2d34');rect(c,x+1,y-1,2,1,'#7f9090');
    rect(c,x,y,3,1,'#b2b6a1');rect(c,x+1,y+1,2,1,'#637577');
  }
  function magneticRail(c,w,h){
    rect(c,0,0,w,h,'#182831');
    rect(c,1,0,w-2,h,'#52636b');rect(c,2,0,2,h,'#8c9fa0');
    rect(c,4,0,2,h,'#647d7e');rect(c,w-5,0,3,h,'#293d46');
    rect(c,w-2,0,1,h,'#71867f');
    const inner=Math.max(1,w-13);
    rect(c,6,1,inner,h-2,'#2d434c');
    for(let y=6;y<h;y+=30){
      rect(c,6,y+1,inner,19,'#1c323b');rect(c,7,y+2,inner-2,13,'#3b5157');
      // Diagonal ferrite inlays signal a climbable face at any column width.
      c.save();c.beginPath();c.rect(7,y+3,inner-2,10);c.clip();
      for(let x=-2;x<w;x+=12){
        polygon(c,[[x,y+3],[x+5,y+3],[x+14,y+13],[x+9,y+13]],'#b0814d');
        stroke(c,x+4,y+3,x+13,y+12,'#dfb778');
      }
      c.restore();
      rect(c,7,y+15,inner-2,1,'#758783');rect(c,8,y+18,inner-4,3,'#2c3e46');
      rect(c,7,y+24,inner-2,2,'#4d6065');
      bolt(c,2,y+20);bolt(c,w-7,y+22);
    }
    rect(c,0,0,w,2,'#c1c2a9');rect(c,0,2,w,1,'#89978c');
  }
  function beam(c,w,h,rand){
    rect(c,0,0,w,h,'#192d37');rect(c,1,3,w-2,h-6,'#3d535e');
    for(let x=-rand(18);x<w;){
      const span=32+rand(24);
      rect(c,x+1,4,span-3,h-10,'#455b63');
      if(h>=14){
        rect(c,x+4,6,span-9,h-13,'#20343e');
        stroke(c,x+5,h-7,x+16,6,'#6f8182');stroke(c,x+6,h-6,x+17,7,'#4c656d');
        rect(c,x+span-14,7,6,2,'#586c6f');bolt(c,x+span-6,6);
      }
      rect(c,x+span-2,4,2,h-8,'#263c46');x+=span;
    }
    rect(c,0,0,w,2,'#bcc5b0');rect(c,0,2,w,1,'#819992');
    rect(c,0,h-5,w,1,'#728682');rect(c,0,h-4,w,2,'#495d61');rect(c,0,h-1,w,1,'#152831');
  }
  function shutter(c,w,h,rand){
    rect(c,0,0,w,h,'#26343a');
    for(let y=4;y<h;y+=12){
      rect(c,4,y,w-7,9,'#536162');rect(c,4,y,w-7,2,'#87908a');
      rect(c,5,y+2,w-10,3,'#65716c');rect(c,4,y+8,w-7,1,'#33484e');
      rect(c,6+rand(Math.max(1,w-14)),y+3,4,1,'#939a85');
    }
    rect(c,1,2,2,h-3,'#84918b');rect(c,w-4,2,3,h-3,'#192c35');rect(c,0,0,w,2,'#b2b4a1');
  }
  function pressurePanel(c,w,h,rand){
    // In the overhead rooms the same sealed bulkheads turn around all four sides.
    const upright=h>w;
    c.save();if(upright){c.translate(0,h);c.rotate(-Math.PI/2);}
    const length=upright?h:w,height=upright?w:h;
    rect(c,0,0,length,height,'#293c47');
    rect(c,0,2,length,height-5,'#465a62');
    for(let x=-rand(20);x<length;){
      const span=51+rand(25),lip=Math.min(6,Math.round(height/3));
      rect(c,x+2,lip,span-5,height-2*lip,'#374d59');
      rect(c,x+3,lip+1,span-7,1,'#668080');
      rect(c,x+6,lip+4,span-17,1,'#4c6972');
      rect(c,x+span-3,2,2,height-4,'#21343f');
      if(height>10){bolt(c,x+5,3);bolt(c,x+span-9,height-5);}
      x+=span;
    }
    rect(c,0,0,length,2,'#acb7a8');rect(c,0,height-3,length,1,'#657c7d');
    c.restore();
  }
  function railBed(c,w,h,rand,p){
    rockFace(c,w,h,rand,p);
    rect(c,0,0,w,9,'#464b49');rect(c,0,0,w,2,'#bbc0af');
    rect(c,0,3,w,2,'#798583');
    for(let x=-rand(16);x<w;x+=29){
      rect(c,x,5,14,5,'#685847');rect(c,x+1,5,11,1,'#a39275');bolt(c,x+4,6);
    }
  }
  function berthFloor(c,w,rand){
    rect(c,0,0,w,29,'#283a41');
    for(let x=0;x<w;){
      const span=Math.min(61+rand(39),w-x);
      rect(c,x,4,span-2,18,'#556360');rect(c,x,4,span-2,1,'#85928a');rect(c,x,21,span-2,1,'#798578');
      stroke(c,x+2,20,x+11,8,'#384c4e');
      if(span>24){
        rect(c,x+13,8,span-29,7,'#2e4449');
        for(let k=0;k<span-32;k+=7){
          rect(c,x+15+k,8,2,5,'#657774');rect(c,x+16+k,8,1,4,'#829186');
        }
        bolt(c,x+4,7);bolt(c,x+span-9,8);
      }
      x+=span;
    }
    rect(c,0,0,w,2,'#c6b896');rect(c,0,2,w,2,'#8b8e77');rect(c,0,26,w,1,'#73817a');
  }
  function crossingFloor(c,w,h,room,rand){
    const layer=document.createElement('canvas');layer.width=w;layer.height=h;
    const d=layer.getContext('2d');
    if(room===29)railBed(d,w,h,rand,rockColors.sump);
    if(room===30)berthFloor(d,w,rand);
    if(room===31)rockFace(d,w,h,rand,rockColors.moss,true);
    const change=d.createLinearGradient(w*.30,0,w*.72,0);
    change.addColorStop(0,'transparent');change.addColorStop(1,'#000');
    d.globalCompositeOperation='destination-in';d.fillStyle=change;d.fillRect(0,0,w,h);
    c.drawImage(layer,0,0);
  }
  function roofPanel(c,w,h,rand){
    // Recessed ducts above a continuous lower flange give the tunnel a readable soffit.
    rect(c,0,0,w,h,'#15282f');
    for(let y=h-16;y>-38;y-=34){
      rect(c,0,y,w,4,'#293b40');rect(c,0,y+4,w,1,'#394b4c');
      for(let x=-18;x<w;x+=48){
        stroke(c,x,y+2,x+26,y-25,'#2e4145');stroke(c,x+2,y+2,x+28,y-25,'#263c42');
      }
    }
    const ductY=h-25;
    rect(c,0,ductY,w,6,'#344a4c');rect(c,0,ductY+1,w,1,'#69736a');
    for(let x=6;x<w;x+=37){
      rect(c,x,ductY-2,4,10,'#455a59');rect(c,x+1,ductY-1,1,8,'#829084');
    }
    rect(c,0,h-12,w,10,'#435453');rect(c,0,h-12,w,1,'#66746b');
    for(let x=2;x<w;x+=45){bolt(c,x,h-7);rect(c,x+10,h-7,22+rand(8),1,'#35454a');}
    rect(c,0,h-3,w,3,'#202f35');rect(c,0,h-2,w,1,'#9d9c81');
    if(w>=64){rect(c,11,h-6,16,3,'#202e32');rect(c,13,h-5,12,2,'#d5b777');}
  }
  function rootFace(c,w,h,ceiling,rand){
    rect(c,0,0,w,h,'#30403a');
    for(let y=-8;y<h+12;y+=7){
      let last=y;
      for(let x=0;x<w;x+=14){
        const next=y+rand(6);
        stroke(c,x,last,x+14,next,'#4b5542');
        stroke(c,x,last+2,x+14,next+2,'#253d37');
        last=next;
      }
    }
    // Knots collect along the root's lower surface. Their irregular outlines
    // and split grain stay attached to the same branch as the camera pans.
    for(let x=12+rand(12);x<w;x+=29+rand(31)){
      const y=ceiling?h-8-rand(10):Math.min(h-5,5+rand(8));
      oval(c,x,y,7,3,'#243b34');oval(c,x,y-1,5,2,'#667457');
      oval(c,x+1,y-1,3,1,'#39483b');stroke(c,x+5,y-1,x+15,y-3,'#5d6c50');
    }
    const edge=ceiling?h-3:1;
    rect(c,0,edge,w,2,ceiling?'#788266':'#a4ae82');
    for(let x=2;x<w;x+=10+rand(10)){
      const length=4+rand(12);
      rect(c,x,edge+(ceiling?-2:2),length,2,'#758860');
      rect(c,x+1,edge+(ceiling?-4:4),Math.max(2,length-4),2,'#506f51');
    }
  }
  function beltFrame(c,w,h){
    rect(c,0,0,w,h,'#283b42');rect(c,2,10,w-4,h-12,'#4b5754');
    for(let x=5;x<w-5;x+=41){
      rect(c,x,17,Math.min(34,w-x-3),Math.max(3,h-25),'#344649');
      stroke(c,x,Math.max(20,h-10),Math.min(w-3,x+22),17,'#667168');
      if(x+35<w&&h>37){
        rect(c,x+7,h-22,16,8,'#283b3d');
        for(let slot=0;slot<4;slot++)rect(c,x+9+slot*3,h-21,1,5,'#79837a');
        bolt(c,x+27,h-12);
      }
    }
    rect(c,0,0,w,4,'#938d76');rect(c,0,4,w,11,'#28353b');
    for(let x=6;x<w;x+=16){oval(c,x,9,5,4,'#687673');oval(c,x,9,2,2,'#2a4045');}
    rect(c,0,15,w,2,'#987a59');
  }
  function catwalk(c,w,h){
    rect(c,0,0,w,h,'#24353c');rect(c,0,0,w,3,'#b7b29b');rect(c,0,3,w,2,'#72837d');
    for(let x=-6;x<w;x+=24){
      stroke(c,x,5,x+10,h-3,'#71817b');stroke(c,x+10,h-3,x+20,5,'#4f6567');
      rect(c,x+11,2,2,2,'#4c605f');
    }
    rect(c,0,h-2,w,1,'#859089');
  }
  function drawSupports(c,blocks,s){
    for(const b of blocks){
      if(b.suspended)continue;
      if(b.ceiling&&b.x>=0&&b.w>=42){
        // Recessed posts and trailing vine roots sit behind the playable edge.
        // Keep the silhouettes open underneath so the lower passage reads at speed.
        const x=b.x+Math.round(b.w*.22),y=b.y+b.h;
        if(b.structure==='root'){
          for(let j=0;j<3;j++){
            const vx=x+j*8,vy=y+7+(j%2)*6;
            stroke(c,vx,y-2,vx-3,vy,'#57694a');stroke(c,vx-3,vy,vx-1,vy+4,'#6b7a52');
            oval(c,vx-4,vy-2,3,1,'#748259');
          }
        }else if(y>82&&s.room!==22){
          rect(c,x,y,4,184-y,'#2b4046');rect(c,x,y,1,184-y,'#5d706f');
          stroke(c,x+2,y+18,x+18,y,'#4d6261');rect(c,x-3,180,10,4,'#394e51');
        }
      }
      if(b.ceiling||(b.structure!=='deck'&&b.structure!=='root')||b.h>16)continue;
      const bottom=b.y+b.h;
      if(s.room===22){
        // Cantilever brackets return to the adjacent magnetic pier.
        stroke(c,b.x,bottom+20,b.x+30,bottom,'#506063');stroke(c,b.x,bottom+17,b.x+23,bottom,'#76847a');
        continue;
      }
      for(const foot of [b.x+8,b.x+b.w-9]){
        const below=blocks.filter(other=>other!==b&&other.x<=foot&&foot<other.x+other.w&&other.y>=bottom);
        if(!below.length)continue;
        const floor=Math.min(...below.map(other=>other.y));
        if(b.structure==='root'){
          const bend=foot<b.x+b.w/2?-9:9;
          polygon(c,[[foot-3,bottom],[foot+5,bottom],[foot+bend+2,floor-4],[foot+bend+9,floor],[foot+bend-5,floor]],'#485746');
          stroke(c,foot,bottom,foot+bend,floor-2,'#778264');
        }else{
          rect(c,foot-1,bottom,3,floor-bottom,'#384e51');rect(c,foot-1,bottom,1,floor-bottom,'#6a7b74');
          const inward=foot<b.x+b.w/2?1:-1;
          stroke(c,foot,Math.min(bottom+15,floor),foot+inward*14,bottom,'#627576');
          rect(c,foot-4,floor-2,9,2,'#556760');
        }
      }
    }
  }
  function solidFace(b,s,w,h,interior,ground){
    const key=[s.room,b.x,b.y,w,h,b.structure,!!b.ceiling,!!b.metal,sourceReady()].join(',');
    let face=surfaceCache.get(key);
    if(!face){
      face=document.createElement('canvas');face.width=w*TERRAIN_SCALE;face.height=h*TERRAIN_SCALE;
      const ctx=face.getContext('2d'),width=face.width,height=face.height;
      const rand=sampler(199*s.room+b.x*13+b.y*7+w+h);
      const yard=s.room>=20&&s.room<=25,kiln=s.room===23||s.room===27,green=(s.room>=11&&s.room<20)||s.room===26||s.room===30;
      const p=rockColors[kiln?'kiln':yard?'yard':green?'moss':'sump'];
      if(b.structure==='roof')roofPanel(ctx,width,height,rand);
      else if(b.structure==='root')rootFace(ctx,width,height,b.ceiling,rand);
      else if(b.structure==='deck')catwalk(ctx,width,height);
      else if(b.structure==='belt')beltFrame(ctx,width,height);
      else if(b.structure==='bank')rockFace(ctx,width,height,rand,p,true);
      else if(interior)pressurePanel(ctx,width,height,rand);
      else if(b.metal&&b.h>30)magneticRail(ctx,width,height);
      else if(b.metal||!ground&&b.h<=12)beam(ctx,width,height,rand);
      else if(!ground&&w<=24&&h>=54)shutter(ctx,width,height,rand);
      else if(ground&&(yard||s.room===8||s.room===9||s.room===31))railBed(ctx,width,height,rand,p);
      else rockFace(ctx,width,height,rand,p,ground);
      if(['roof','root','belt','deck'].includes(b.structure)){
        patina(ctx,width,height,s.room*107+b.x+b.y,18);
        const material=ctx.createLinearGradient(0,0,0,height);
        material.addColorStop(0,b.ceiling?'#071a2338':'#cfbc8c09');
        material.addColorStop(.8,'#142c3408');material.addColorStop(1,b.ceiling?'#c6b47e0f':'#11232940');
        ctx.fillStyle=material;ctx.fillRect(0,0,width,height);
      }
      if(ground&&s.room===0)berthFloor(ctx,width,rand);
      if(ground&&roomFrames[s.room]?.source==='crossing')crossingFloor(ctx,width,height,s.room,rand);
      if(ground){
        // The collision lip keeps its high contrast. Deep masonry can recede behind actors.
        const shade=ctx.createLinearGradient(0,4,0,Math.max(26,height*.78));
        shade.addColorStop(0,'#0b1c2700');shade.addColorStop(.38,'#0b1c273b');shade.addColorStop(1,'#0b1c2770');
        ctx.fillStyle=shade;ctx.fillRect(0,4,width,height-4);
      }
      surfaceCache.set(key,face);
    }
    return face;
  }
  function blendGround(c,b,s){
    for(const edge of passageEdges.get(s.room)||[]){
      if(edge.atWestEdge?b.x!==0:b.x+b.w!==W)continue;
      if(!edge.ground||edge.groundRevision!==sourceReady()){
        const neighbor={...s,room:edge.neighbor};
        const floor=root.DeepRelayCore.solids(neighbor).find(box=>
          box.y===b.y&&(edge.atWestEdge?box.x+box.w===W:box.x===0));
        if(!floor)continue;
        const face=solidFace(floor,neighbor,Math.ceil(floor.w),Math.ceil(floor.h)+50,false,true);
        const strip=document.createElement('canvas');
        strip.width=BLEND_WIDTH*TERRAIN_SCALE;strip.height=face.height;
        const d=strip.getContext('2d');
        d.save();d.translate(strip.width,0);d.scale(-1,1);
        d.drawImage(face,edge.atWestEdge?face.width-strip.width:0,0,strip.width,strip.height,
          0,0,strip.width,strip.height);d.restore();
        featherMargin(strip,edge.atWestEdge);
        edge.ground=strip;edge.groundRevision=sourceReady();
      }
      c.drawImage(edge.ground,edge.atWestEdge?0:W-BLEND_WIDTH,b.y,BLEND_WIDTH,edge.ground.height/TERRAIN_SCALE);
    }
  }
  function drawSolid(c,b,s){
    const interior=[6,7,10,21].includes(s.room),ground=!interior&&b.y===184;
    const w=Math.ceil(b.w),h=Math.ceil(b.h)+(ground?50:0);
    if(w<=0||h<=0)return;
    const face=solidFace(b,s,w,h,interior,ground);
    if(interior&&b.x>16&&b.x<360&&b.y>40&&b.y<183){rect(c,b.x+2,b.y+2,w+1,h+2,'#071d2466');}
    c.drawImage(face,b.x,b.y,w,h);
    if(b.structure==='belt'){
      const travel=Math.floor(atmosphereTime(s)*16);
      for(let x=(travel%8+8)%8;x<b.w;x+=8)rect(c,b.x+x,b.y,Math.min(2,b.w-x),1,'#d0b785');
    }
    if(ground)blendGround(c,b,s);
    if(!interior&&b.metal&&b.h>50&&s.flags.magnet)railGlints(c,b,atmosphereTime(s));
  }
  // Compatibility hooks for older callers. Decorative machinery was removed
  // deliberately; actual gates, devices, actors, and collision remain elsewhere.
  function removedDecoration(){}
  root.DeepRelayEnvironment={version:29,ready,drawBackground,drawInteriorDetail,drawSolid,drawSupports,drawTerrain:drawSolid,drawCrane:removedDecoration,drawGantry:removedDecoration,drawSluice:removedDecoration,drawPumpDrive:removedDecoration,diagnostics:status,assets,roomFrames,viewport:{top:25,bottom:201}};
})(window);
