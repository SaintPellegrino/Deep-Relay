(function (root) {
  'use strict';

  const decks = new Map();
  const fullTurn = Math.PI * 2;
  const reducedMotion=root.matchMedia?.('(prefers-reduced-motion: reduce)');
  const steel = {
    6: {shadow:'#182b30',paint:'#394c48',light:'#657568',edge:'#566961'},
    7: {shadow:'#172e35',paint:'#3b5358',light:'#708887',edge:'#597775'},
    10:{shadow:'#262936',paint:'#413f4a',light:'#776b6d',edge:'#635b65'},
    21:{shadow:'#202d32',paint:'#414e4b',light:'#7b8170',edge:'#646e62'}
  };

  function fill(c,x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h);}
  function path(c,points){
    c.beginPath();c.moveTo(points[0][0],points[0][1]);
    for(let i=1;i<points.length;i++)c.lineTo(points[i][0],points[i][1]);
  }
  function stroke(c,points,color,width){
    path(c,points);c.strokeStyle=color;c.lineWidth=width;c.stroke();
  }
  function poly(c,points,color){path(c,points);c.closePath();c.fillStyle=color;c.fill();}
  function bevel(c,x,y,w,h,chamfer,color){
    const k=Math.min(chamfer,w/2,h/2);
    poly(c,[[x+k,y],[x+w-k,y],[x+w,y+k],[x+w,y+h-k],[x+w-k,y+h],[x+k,y+h],[x,y+h-k],[x,y+k]],color);
  }
  function oval(c,x,y,rx,ry,color){
    c.beginPath();c.ellipse(x,y,rx,ry,0,0,fullTurn);c.fillStyle=color;c.fill();
  }
  function arc(c,x,y,r,from,to,color,width){
    c.beginPath();c.arc(x,y,r,from,to);c.strokeStyle=color;c.lineWidth=width;c.stroke();
  }
  function alloy(c,x,y,w,h,light,middle,dark){
    const g=c.createLinearGradient(x,y,x+w,y+h);
    g.addColorStop(0,light);g.addColorStop(.25,middle);g.addColorStop(.68,middle);g.addColorStop(1,dark);return g;
  }
  function bolt(c,x,y,r=.85){
    oval(c,x,y+.3,r,r,'#16292d');oval(c,x-.15,y-.18,r*.75,r*.7,'#8d9180');
    stroke(c,[[x-r*.43,y+.1],[x+r*.3,y-.25]],'#374348',.4);
  }
  function grille(c,x,y,w,h,step=2){
    bevel(c,x,y,w,h,1,'#768077');bevel(c,x+.55,y+.55,w-1,h-1,1,'#1a2a30');
    for(let ix=x+2;ix<x+w-1.5;ix+=step){
      stroke(c,[[ix,y+1.1],[ix-.65,y+h-1.3]],'#536360',.9);
      stroke(c,[[ix+.4,y+1.5],[ix-.25,y+h-1.3]],'#374847',.5);
    }
  }
  function falloff(c,x,y,rx,ry,color){
    c.save();c.translate(x,y);c.scale(rx,ry);
    const g=c.createRadialGradient(0,0,0,0,0,1);g.addColorStop(0,color);g.addColorStop(1,'rgba(0,0,0,0)');
    fill(c,-1,-1,2,2,g);c.restore();
  }
  function drawPlating(c,room,material){
    const m=steel[room];
    fill(c,0,24,384,192,m.shadow);
    const sizes=room===6?[68,30]:room===7?[54,26]:room===10?[72,36]:[49,23];
    const [w,h]=sizes;
    let seed=room;
    const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
    for(let row=0,y=32;y<216;y+=h,row++){
      for(let x=-w+(row%2)*w*.5;x<384;x+=w){
        bevel(c,x+.55,y+.55,w-.8,h-.8,1.15,m.paint);
        const finish=c.createLinearGradient(x,y,x+w*.32,y+h);
        finish.addColorStop(0,'#c9c4a01a');finish.addColorStop(.34,'#c9c4a004');finish.addColorStop(1,'#1426301c');
        bevel(c,x+.55,y+.55,w-.8,h-.8,1.15,finish);
        stroke(c,[[x+1.5,y+h-2],[x+1.5,y+2.5],[x+3,y+1.15],[x+w-3,y+1.15]],'#a5aa8e36',.45);
        fill(c,x+1,y+1,w-2,h-2,'rgba(8,21,27,'+(rand()*.11)+')');
        // Brushed wear and pitting stay faint enough that projectiles read over the deck.
        for(let n=0;n<26;n++){
          const px=x+2+rand()*(w-5),py=y+2+rand()*(h-4);
          fill(c,px,py,.3+rand()*2,.28,rand()>.5?'#c7b8a326':'#0d222830');
        }
        if(rand()>.6){
          const cx=x+w*.55,cy=y+h*.62;
          stroke(c,[[cx-4,cy+1.5],[cx-1,cy+.4],[cx+2,cy+.5],[cx+4,cy-.4]],'#acaaa044',.35);
        }
        bolt(c,x+3.7,y+3,.58);bolt(c,x+w-3,y+h-3,.55);
      }
    }
    if(material){
      const cw=Math.floor(material.naturalWidth/2),ch=Math.floor(material.naturalHeight/2);
      const rust=room===10,sw=cw-8,sh=Math.min(ch-8,sw*160/352);
      const sx=(rust?cw:0)+4,sy=ch+(ch-sh)*({6:.14,7:.77,10:.45,21:.38}[room]);
      c.save();c.imageSmoothingEnabled=true;c.globalCompositeOperation='soft-light';c.globalAlpha=rust ? .46 : .54;
      c.drawImage(material,sx,sy,sw,sh,16,40,352,160);
      c.globalCompositeOperation='source-over';c.globalAlpha=rust ? .065 : .095;
      c.drawImage(material,sx,sy,sw,sh,16,40,352,160);c.restore();
    }
  }
  function rim(c,room){
    const m=steel[room];
    // A continuous cast curb follows the collision hull, with the lamps set in its face.
    fill(c,0,24,384,16,alloy(c,0,24,0,16,m.light,m.paint,m.shadow));
    fill(c,0,200,384,16,alloy(c,0,200,0,16,m.light,m.paint,m.shadow));
    for(const y of [24,200]){
      fill(c,0,y+1,384,.8,'#a6a18a');fill(c,0,y+3,384,2.2,m.shadow);
      for(let x=16;x<368;x+=40){
        bevel(c,x+1,y+5,37,7,1.6,alloy(c,x,y+5,0,7,m.edge,m.paint,m.shadow));
        fill(c,x+5,y+6,23,.55,'#a8a79165');bolt(c,x+3,y+8);bolt(c,x+35,y+8);
        if((x-16)%120===0){
          bevel(c,x+9,y+7,16,3,1,'#15232c');
          fill(c,x+10,y+7.6,14,.95,room===10?'#d9ac90':'#9cc4b6');
        }
      }
      fill(c,0,y+13,384,1,m.shadow);fill(c,0,y+14,384,.7,m.edge);
    }
    for(const x of [0,368]){
      fill(c,x,24,16,192,alloy(c,x,40,16,0,m.shadow,m.paint,m.edge));
      const inner=x?x:x+15;fill(c,inner,26,1,176,m.light);
      for(let y=38;y<207;y+=32){
        bevel(c,x+2,y,11,27,2.5,m.shadow);bevel(c,x+2.6,y+.5,9.8,25.6,1.8,m.paint);
        fill(c,x+4,y+2,1,20,m.edge);bolt(c,x+7,y+4);bolt(c,x+7,y+21);
      }
    }
    const shade=c.createLinearGradient(0,40,0,53);shade.addColorStop(0,'#0b19268a');shade.addColorStop(1,'#0b192600');
    fill(c,16,40,352,13,shade);
  }
  function duct(c,points,w){
    c.save();c.lineJoin='round';c.lineCap='butt';
    stroke(c,points,'#13252c',w+2);stroke(c,points,'#849087',w+.5);
    stroke(c,points,'#25383a',w-1);stroke(c,points,'#192e34',w-3);c.restore();
  }
  function drawService(c,C){
    // Below-grade cable chase. Cross-straps and crossing plates keep both aisles passable.
    const run=[[15,162],[156,162],[184,134],[184,109],[211,82],[302,82],[330,54],[368,54]];
    duct(c,run,12);
    for(const [offset,color] of [[-3,'#927662'],[-1.3,'#9c8968'],[1,'#739387'],[3,'#526f72']]){
      const cable=run.map(([x,y],i)=>[x+(i===3?offset:0),y+offset]);
      stroke(c,cable,'#182c31',1.7);stroke(c,cable,color,.9);
    }
    for(const [x,y,rotation] of [[71,162,0],[110,162,0],[154,162,0],[173,145,-.79],[184,121,Math.PI/2],[204,89,-.79],[231,82,0],[267,82,0],[293,82,0],[316,68,-.79]]){
      c.save();c.translate(x,y);c.rotate(rotation);
      bevel(c,-1.3,-6.5,2.6,13,1,'#788680');fill(c,-.6,-5.6,.5,11,'#c1b59b');c.restore();
    }
    for(const [x,y] of [[68,154],[235,74]]){
      bevel(c,x,y,25,16,1,'#23353a');grille(c,x+1,y+.6,23,14.8,1.8);
    }
    grille(c,42,117,15,5,1.55);grille(c,292,150,19,5,1.7);
    // Cable terminations and two switchboard islands share housings with the solid cover.
    bevel(c,48,44,83,20,3,'#172a31');bevel(c,49,44,81,16,2,'#758278');
    bevel(c,50,45,79,14,1.5,alloy(c,50,45,0,14,'#acac90','#617168','#3b5051'));
    for(let i=0;i<4;i++){
      const x=56+i*16;
      bevel(c,x,48,13,9,1,'#293a3d');grille(c,x+1.2,49,10,4.5,1.5);fill(c,x+2,55,4,.85,'#c9a274');
      c.beginPath();c.moveTo(x+5,58);c.bezierCurveTo(x+5,69,x-1,68,x-1,77);c.bezierCurveTo(x-1,83,x+8,85,x+8,89);
      c.lineWidth=2.6;c.strokeStyle='#203439';c.stroke();c.lineWidth=.9;c.strokeStyle=i%2?'#9b8069':'#7b9088';c.stroke();
      oval(c,x+8,90,2.4,1.45,'#708078');oval(c,x+8,90,1.6,.8,'#2d4747');
    }
    for(const b of C.VAULT_WALLS){
      const {x,y,w,h}=b;
      falloff(c,x+w*.65,y+h*.55,w*1.35,h*.7,'#081e25bd');fill(c,x+2,y+2,w,h,'#17282e9c');
      bevel(c,x,y,w,h,2.2,'#97a08b');bevel(c,x+.7,y+.75,w-1.4,h-1.5,1.6,alloy(c,x,y,w,0,'#a1a587','#53676a','#253b43'));
      for(let dy=4;dy<h-6;dy+=18){
        bevel(c,x+2.1,y+dy,w-4.2,14.8,1,'#34494b');grille(c,x+3.5,y+dy+2,w-7,8,1.55);
        fill(c,x+4,y+dy+11,3.6,.9,'#ac9674');bolt(c,x+11,y+dy+12,.55);
      }
    }
  }
  function drawPump(c,C,drained){
    // The north viewing gallery is a cutaway into the wet well behind the pump skids.
    const x=70,y=46,w=195,h=34;
    bevel(c,x+1,y+1,w,h,3,'#102731');bevel(c,x,y,w,h,3,'#859791');
    bevel(c,x+1,y+1,w-2,h-2,2,alloy(c,x,y,0,h,'#b1b2a0','#536c71','#344c53'));
    c.save();c.beginPath();c.rect(x+4,y+3,w-8,h-7);c.clip();
    fill(c,x+3,y+3,w-6,h-6,alloy(c,x,y,0,h,'#102c37','#365558','#647a70'));
    for(let row=0;row<4;row++){
      const py=49+row*7;
      fill(c,x+3,py,w-6,.55,'#1b3540');
      for(let px=78+(row%2)*11;px<265;px+=23)fill(c,px,py,.5,7,'#29414a');
    }
    for(const px of [116,187,245]){
      const arch=[[px-7,77],[px-7,59],[px-4,55],[px+3,55],[px+6,59],[px+6,77]];
      stroke(c,arch,'#122a31',6);stroke(c,arch,'#596b66',1.4);
      fill(c,px-4,49,8,2,'#8e9b83');falloff(c,px,52,12,8,'#edc48e33');
    }
    for(let i=0;i<6;i++){
      const px=82+i*33;
      // Each throat disappears beneath the water, anchored by a clamped saddle.
      const pipe=alloy(c,px-3,49,7,0,'#485a5f','#9d9d84','#34484e');
      fill(c,px-3,49,7,31,pipe);fill(c,px-5,53,11,2.3,'#596c69');fill(c,px-4.5,53,10,.5,'#c5bc96');
      oval(c,px,72,7,2,'#1d373c');fill(c,px-6,69,12,2.3,'#72827b');
    }
    const level=drained?73:61.5;
    const water=alloy(c,x,level,0,19,'#70a5a5c0','#3d727bc4','#244b5ddc');
    fill(c,x+3,level,w-6,82-level,water);fill(c,x+3,level,w-6,.6,'#beded1bb');
    for(let n=0;n<23;n++)fill(c,75+(n*47)%177,level+.8+n%3,2+n%4,.35,'#d0dabc70');
    for(const px of [104,145,186,227]){
      poly(c,[[px+3,49],[px+12,49],[px-1,76],[px-6,76]],'#bdd7ca13');
      fill(c,px,49,2.6,27,'#344b51');fill(c,px,49,.6,27,'#a7aca1');
    }
    c.restore();
    for(const ix of [73,126,175,226,262]){bolt(c,ix,47.8,.7);bolt(c,ix,77.9,.7);}
    for(const [i,b] of C.PUMP_HOUSINGS.entries()){
      const cy=b.y+b.h*.5,turn=i?278:68,end=i?368:16;
      duct(c,[[b.x+(i?b.w:0),cy],[turn,cy],[turn,cy+20],[end,cy+20]],7);
      c.save();c.lineJoin='round';stroke(c,[[b.x+(i?b.w:0),cy],[turn,cy],[turn,cy+20],[end,cy+20]],'#82938a',3);c.restore();
      for(const ix of i?[285,307,331,354]:[31,47,61])fill(c,ix,cy+16.5,2.1,7,'#556b6b');
      const gland=i?364:16;
      bevel(c,gland,cy+13.5,4,13,1,'#263b41');fill(c,gland+.8,cy+14,1.6,12,'#89988a');
      falloff(c,b.x+b.w*.55,b.y+b.h*.72,b.w*.73,b.h*.67,'#0a222ac9');
      bevel(c,b.x+2,b.y+2,b.w,b.h,3,'#122b339c');bevel(c,b.x,b.y,b.w,b.h,2,'#84948a');
      bevel(c,b.x+.75,b.y+.75,b.w-1.5,b.h-1.5,2,alloy(c,b.x,b.y,0,b.h,'#9aa694','#566d6c','#263e46'));
      for(const ix of [b.x+2,b.x+b.w-2])for(const iy of [b.y+3,b.y+b.h-3])bolt(c,ix,iy,.7);
    }
    for(const ix of [103,147,191,235])grille(c,ix,179,33,4.5,2.25);
    const b=C.CONSOLE,feed=[[b.x+b.w/2,40],[b.x+b.w/2,b.y+2]];
    duct(c,feed,3.3);stroke(c,feed,'#939b88',.8);
    // The broad glazed trough carries the dim water reflection across its service apron.
    falloff(c,165,81,97,14,drained?'#9dc6af14':'#83d8d333');
  }
  function drawInduction(c,C){
    const hub=C.COIL_CONSOLE,cx=hub.x+hub.w/2,cy=hub.y+hub.h/2;
    const metal=alloy(c,cx-58,cy-51,115,96,'#938c81','#60595f','#403e4b');
    for(const [r,w,color] of [[56,1,'#787277'],[53.5,4,'#252b37'],[50.6,2.2,metal],[44,11,'#302f3a'],[38.5,1.5,'#7d726c'],[34,1,'#696468']])arc(c,cx,cy,r,0,fullTurn,color,w);
    for(let i=0;i<16;i++){
      const a=i*fullTurn/16,from=a+.028,to=a+fullTurn/16-.041;
      arc(c,cx,cy,45,from,to,'#745c55',8.6);arc(c,cx,cy,48.3,from,to,'#ba9276',.85);
      for(let j=0;j<8;j++){
        const t=from+(to-from)*j/8;
        stroke(c,[[cx+Math.cos(t)*41.45,cy+Math.sin(t)*41.45],[cx+Math.cos(t+.025)*48.8,cy+Math.sin(t+.025)*48.8]],j%3?'#967161':'#b18d74',.62);
      }
      bolt(c,cx+Math.cos(a)*52,cy+Math.sin(a)*52,.75);
    }
    const full=fullTurn-.001;
    for(const n of C.COIL_NODES){
      const x=n.x+n.w*.5,y=n.y+n.h*.5;
      arc(c,x,y,15.2,.45,full,'#252b35',2.2);arc(c,x,y,16.8,3.2,5.25,'#b18e71',.65);
      for(const side of [-1,1]){bolt(c,x+side*12,y+8,.75);bolt(c,x+side*11,y-9,.65);}
    }
    for(const side of [-1,1]){
      const x=side<0?16:368;
      const points=[[x,87],[cx+side*93,87],[cx+side*69,110],[cx+side*58,110]];
      duct(c,points,4);stroke(c,points,'#907b6a',1.25);
    }
    for(const x of [50,282])grille(c,x,179,40,5.3,2.1);
    falloff(c,cx,cy,40,40,'#d29a701a');
  }
  function drawDispatch(c,C){
    // A mechanical signal diagram occupies the bay above the operator's three desks.
    bevel(c,18,25,348,28,2,'#152830');bevel(c,19,25,346,26,1.5,alloy(c,18,25,0,26,'#a3a593','#65756b','#414d4b'));
    bevel(c,21,27,342,21,1,'#273e43');
    for(const x of [23,91,160,230,297]){
      fill(c,x,28,64,19,alloy(c,x,28,0,17,'#576660','#3b504d','#293e42'));
      for(let i=x+4;i<x+58;i+=9)fill(c,i,44,3.3,.5,'#849288');
    }
    const routes=[[[24,38],[75,38],[84,32],[123,32],[132,38],[199,38]],[[44,42],[92,42],[104,35],[159,35],[171,41],[234,41],[245,34],[358,34]],[[195,38],[247,38],[253,42],[312,42],[321,36],[357,36]]];
    for(const [i,route] of routes.entries())stroke(c,route,i===1?'#b5aa79':'#87a298',.85);
    for(const [x,y] of [[37,38],[72,38],[116,32],[152,35],[195,38],[217,41],[259,34],[288,42],[337,36]]){
      oval(c,x,y,1.65,1.65,'#152a2d');oval(c,x,y,1.05,1.05,x%2?'#cda970':'#aad5b5');
    }
    for(const x of [87,154,225,292])fill(c,x,27,1.4,20,'#2a383c');
    for(const b of C.YARD.cabinets){
      const {x,y,w,h}=b;
      falloff(c,x+w*.55,y+h*.85,w*.66,h*.85,'#0a222bd4');
      bevel(c,x+2,y+2,w,h,2,'#1d2d32bc');bevel(c,x,y,w,h,2,'#a1a28f');
      bevel(c,x+.7,y+.8,w-1.4,h-1.4,1.6,alloy(c,x,y,1,h,'#a3a68f','#677570','#3a4d4d'));
      bevel(c,x+2,y+2,w-4,h-5,1,'#344b4d');
      for(let j=x+4;j<x+w-12;j+=15.3){
        const amber=(j|0)%3===0;
        bevel(c,j,y+3,13,h-8,1,'#202f34');
        fill(c,j+1,y+4,11,6.6,alloy(c,j,y+4,0,7,amber?'#ada17e':'#88a798',amber?'#706f5f':'#55736c','#3c4e4e'));
        for(let k=0;k<5;k++){
          const ang=(k-2)*.38;
          stroke(c,[[j+6.5+Math.sin(ang)*4,y+10-Math.cos(ang)*4.3],[j+6.5+Math.sin(ang)*4.7,y+10-Math.cos(ang)*5]],'#405956',.45);
        }
        stroke(c,[[j+6.5,y+10],[j+(amber?4:8),y+5.5]],'#303f44',.68);
        for(let k=0;k<3;k++)fill(c,j+2+k*3.4,y+h-9,2.1,1.2,k===1?'#c7ac83':'#768b7e');
      }
      fill(c,x+3,y+h-4,w-6,1,'#91a090');fill(c,x+6,y+h-2,w-12,1,'#283d41');
      bolt(c,x+2,y+3,.58);bolt(c,x+w-2,y+h-3,.58);
    }
    const rack=C.YARD.rack,cx=rack.x+rack.w*.5;
    const run=[[39,183],[cx-9,183],[cx,174],[cx,rack.y+rack.h]];
    duct(c,run,3.2);stroke(c,run,'#a69370',.75);
    for(const x of [66,113,161,207,256,294])fill(c,x,181.1,1.1,3.8,'#79887b');
    const {x,y,w,h}=rack;
    bevel(c,x-1,y-1,w+5,h+5,3,'#1f3033');bevel(c,x-3,y-2,w+6,h+4,2.5,alloy(c,x,y,w,h,'#bcbaa0','#829186','#475a59'));
    bevel(c,x-1.4,y-.4,w+2.8,h+.8,1.8,'#354b4b');
    bevel(c,x+1.6,y+2,w-3.2,h-4,2,alloy(c,x,y,0,h,'#1a3036','#38504e','#67796b'));
    for(const dx of [3.5,w-5]){fill(c,x+dx,y+7,1.5,h-13,'#a9a587');bolt(c,x+dx+.5,y+h-5,.7);}
    for(let i=0;i<4;i++)fill(c,x+7+i*2.5,y+h-5,1.5,1,'#b1a17e');
  }
  let deckMaterial=null;
  function drawDeck(ctx,s,C){
    const material=root.DeepRelayEnvironment?.getMaterialPainting?.()||null;
    if(material!==deckMaterial){decks.clear();deckMaterial=material;}
    const room=s.room,drained=room===7&&Boolean(s.flags.drained),key=room+(drained?':dry':'');
    let deck=decks.get(key);
    if(!deck){
      deck=document.createElement('canvas');deck.width=768;deck.height=432;
      const c=deck.getContext('2d');c.scale(2,2);
      drawPlating(c,room,material);rim(c,room);
      if(room===6)drawService(c,C);
      if(room===7)drawPump(c,C,drained);
      if(room===10)drawInduction(c,C);
      if(room===21)drawDispatch(c,C);
      for(const x of [38,180,322])falloff(c,x,41,33,18,room===10?'#dfab7b19':'#ccddd019');
      decks.set(key,deck);
    }
    ctx.drawImage(deck,0,0,384,216);
    drawActivity(ctx,s);
  }
  let vapor;
  function exhaust(c,x,y,time,side){
    if(!vapor){
      vapor=document.createElement('canvas');vapor.width=vapor.height=32;
      falloff(vapor.getContext('2d'),16,16,16,16,'#bdd8c6ba');
    }
    for(let i=0;i<4;i++){
      const age=(time*.31+i*.25)%1,extent=2+age*4;
      c.globalAlpha=.25*Math.sin(age*Math.PI);
      const px=x+(Math.sin(i*8+age*5)*2+age*6)*side,py=y-age*12;
      c.drawImage(vapor,px-extent,py-extent,extent*2,extent*1.7);
    }
  }
  function drawActivity(c,s){
    const still=reducedMotion?.matches,time=still?0:s.t||0;
    c.save();
    if(s.room===6&&!still){
      exhaust(c,48,119,time,1);exhaust(c,301,152,time+1.8,-1);
    }else if(s.room===7){
      const level=s.flags.drained?73:61.5;
      c.strokeStyle='#b6e2d1a1';c.lineWidth=.38;
      for(let i=0;i<7;i++){
        const x=80+i*26+Math.sin(time*.74+i)*2,y=level+1+(i%2)*1.2;
        c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x+2.6,y+.5*Math.sin(time+i),x+5,y);c.stroke();
      }
    }else if(s.room===10){
      const charge=s.flags.pulseCoil?3:s.coilSequence;
      for(let i=0;i<charge;i++){
        const from=i*fullTurn/3-Math.PI/2+.065;
        arc(c,196,116,37,from,from+fullTurn/3-.13,'#8eaf9f',.9);
      }
    }else if(s.room===21){
      const points=[[37,38],[116,32],[217,41],[288,42],[337,36]];
      for(let i=0;i<points.length;i++){
        const [x,y]=points[i],amp=(1+Math.sin(time*1.3-i*1.15))*.5;
        c.globalAlpha=s.flags.repeater ? .77 : .28+.42*amp;
        oval(c,x,y,.92,.92,s.flags.repeater?'#b5e1c2':'#ffe4a6');
      }
    }
    c.restore();
  }
  // Small machines and hatches share the same cast-metal treatment as the deck.
  // Cache each mechanical state. Only the lamps and the game's pulse trace change during play.
  const fittings=new Map();
  function stamp(ctx,key,x,y,w,h,paint){
    let stamp=fittings.get(key);
    if(!stamp){
      stamp=document.createElement('canvas');stamp.width=Math.ceil(w*2);stamp.height=Math.ceil(h*2);
      const c=stamp.getContext('2d');c.scale(2,2);paint(c);fittings.set(key,stamp);
    }
    ctx.drawImage(stamp,x,y,w,h);
  }
  function drawDoor(ctx,b,open){
    const {x,y,w,h}=b,right=x>192;
    stamp(ctx,'door'+w+'x'+h+open+right,x-1,y-1,w+3,h+4,c=>{
      c.translate(1,1);
      bevel(c,1.5,2,w,h,3.7,'#19272bba');
      bevel(c,0,0,w,h,3.5,alloy(c,0,0,w,h,'#c3c1a7','#818f86','#344b4f'));
      bevel(c,.8,.9,w-1.6,h-1.8,3,'#34494d');
      bevel(c,2.1,2,w-4.2,h-4,2.5,alloy(c,2,2,0,h,'#92a29a','#617269','#41565b'));
      bevel(c,3.9,4,w-7.8,h-8,2,'#152832');
      if(open){
        const well=alloy(c,4,5,0,h-10,'#0c1a21','#1e343c','#53706c');
        bevel(c,4.7,5,w-9.4,h-10,1.5,well);
        for(let step=0;step<4;step++){
          const inset=5.8+step*.65,sy=h-6-step*1.9;
          fill(c,inset,sy,w-2*inset,.6,step%2?'#82938a':'#657c76');
        }
        // Chevrons sit on the open sill. The upper-right door leads further into the works.
        const mid=w/2,dir=right?-1:1,base=h-12;
        stroke(c,[[mid-2.6,base-dir],[mid,base+dir],[mid+2.6,base-dir]],'#b2d8bf',.95);
      }else{
        bevel(c,4.7,5,w-9.4,h-10,1.5,alloy(c,5,6,1,h-9,'#828982','#596862','#36494d'));
        for(let step=8;step<h-6;step+=3.5){
          fill(c,5.5,step,w-11,.6,'#283c41');fill(c,5.5,step+.7,w-11,.45,'#949b89');
        }
        bevel(c,4.3,h*.51,w-8.6,3.4,.7,'#303e3e');
        for(let k=6;k<w-7;k+=4.5)poly(c,[[k,h*.51+.6],[k+2,h*.51+.6],[k+3.2,h*.51+2.6],[k+1.2,h*.51+2.6]],'#c3a073');
      }
      for(const ix of [2.4,w-2.4]){
        for(const iy of [5.5,h-5.5])bolt(c,ix,iy,.6);
        fill(c,ix-.5,h*.38,1,h*.24,open?'#a2d9c5':'#ceab82');
      }
      bevel(c,w/2-4.8,.8,9.6,2.5,.6,'#233338');
      fill(c,w/2-3.6,1.4,7.2,.85,open?'#b7ebd5':'#f1c189');
    });
  }
  function drawPumpDesk(ctx,b,online){
    const {x,y,w,h}=b;
    stamp(ctx,'pumpdesk'+online,x-2,y-3,w+5,h+6,c=>{
      bevel(c,1.4,2.4,w+3,h+3,2.6,'#1d3034b8');
      bevel(c,0,0,w+3,h+3,2,alloy(c,0,0,w,h,'#c4c5aa','#829286','#384d53'));
      bevel(c,1.2,1.2,w+.6,h+.6,1.5,'#415b5d');
      bevel(c,2.2,2.2,w-1.4,12.5,1.3,'#1b3037');
      bevel(c,3.4,3.4,w-4,9.8,.85,alloy(c,3,3,0,10,online?'#83a998':'#a49d78',online?'#496c67':'#7d795e','#405555'));
      for(let j=0;j<3;j++)fill(c,5,5+j*2,10,.28,'#c6c4a13d');
      stroke(c,[[4.4,10],[7.2,10],[8.5,online?7:9],[10.2,online?10.5:9],[12.4,7],[15.7,7]],online?'#c3e4c0':'#d8c595',.75);
      for(let i=0;i<3;i++){oval(c,5+i*4.9,18.6,1.35,1.5,'#263e44');oval(c,5+i*4.9,18.25,.91,.93,i===0?(online?'#9ee4bf':'#e0b070'):'#8d9c8f');}
      grille(c,3.9,22,w-6,2.7,1.7);bolt(c,w+.8,h,.55);
    });
  }
  function drawCoilNode(ctx,b,done,lit){
    const {x,y,w,h}=b;
    stamp(ctx,'node'+done+lit,x-2,y-2,w+4,h+4,c=>{
      bevel(c,.4,.8,w+3.2,h+3.1,3.3,'#273137');
      bevel(c,1,.8,w+2,h+2,3.1,alloy(c,1,1,w,h,'#b6b3a0','#737f78','#46575a'));
      bevel(c,2.4,2.4,w-.8,h-.8,2.2,'#34484c');
      const cx=(w+4)/2,cy=(h+4)/2;
      oval(c,cx,cy,6.2,6.2,'#223c40');arc(c,cx,cy,5.4,-1.45,3.78,lit?'#f1c58a':done?'#9ad1b8':'#8c9383',1);
      for(const dx of [-2.6,2.6])fill(c,cx+dx-.65,cy-3.25,1.3,6.5,lit?'#f4deaa':done?'#a1cfb3':'#849385');
      fill(c,cx-3.2,cy-.75,6.4,1.45,lit?'#f9e8c0':done?'#b1d8c1':'#9ba08b');
      bolt(c,3.3,3.7,.62);bolt(c,w+.5,h+.2,.62);
    });
  }
  function drawCoilHub(ctx,b,ready,fitted){
    const {x,y,w,h}=b;
    stamp(ctx,'coilhub'+ready+fitted,x-3,y-3,w+7,h+7,c=>{
      const cx=3+w/2,cy=3+h/2;
      bevel(c,1,2,w+5,h+5,5.6,'#252d32bf');
      bevel(c,0,0,w+6,h+6,5,alloy(c,0,0,w,h,'#b6b39c','#758785','#3b4c51'));
      bevel(c,1.8,1.8,w+2.4,h+2.4,4.2,'#33484d');
      oval(c,cx,cy,9.8,9.8,'#192e36');arc(c,cx,cy,8.8,0,fullTurn,'#aaa38a',1.25);
      for(let n=0;n<8;n++)arc(c,cx,cy,6.5,n*fullTurn/8+.03,(n+1)*fullTurn/8-.1,ready?'#b28d65':'#6c7871',1.9);
      oval(c,cx,cy,4.1,4.1,alloy(c,cx-3,cy-3,6,6,fitted?'#beead8':ready?'#f2d79e':'#8b9c8d',fitted?'#6eaa92':ready?'#b78f66':'#5b7773','#435a5e'));
      for(const dx of [-1,1])for(const dy of [-1,1])bolt(c,cx+dx*9.9,cy+dy*9.9,.7);
    });
  }
  root.DeepRelayInteriorArt={drawDeck,drawDoor,drawPumpDesk,drawCoilNode,drawCoilHub};
})(typeof globalThis==='undefined'?this:globalThis);
