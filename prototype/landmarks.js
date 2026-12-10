/* Hardware and roots fixed to playable surfaces in the colony. */
(function(root){
  'use strict';
  const fullTurn=Math.PI*2;
  const reduced=root.matchMedia?.('(prefers-reduced-motion: reduce)');
  function line(c,x,y,endX,endY,color,width=1){
    c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(x,y);c.lineTo(endX,endY);c.stroke();
  }
  function plate(c,x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h);}
  function ring(c,x,y,r,color){
    c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,fullTurn);c.fill();
  }
  function shape(c,color,points){
    c.fillStyle=color;c.beginPath();c.moveTo(points[0],points[1]);
    for(let i=2;i<points.length;i+=2)c.lineTo(points[i],points[i+1]);
    c.closePath();c.fill();
  }
  function curve(c,color,width,start,control1,control2,end){
    c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(...start);
    c.bezierCurveTo(...control1,...control2,...end);c.stroke();
  }
  function gradient(c,x,y,x2,y2,stops){
    const paint=c.createLinearGradient(x,y,x2,y2);
    for(const [offset,color] of stops)paint.addColorStop(offset,color);
    return paint;
  }
  function axle(c,x,y,r){
    ring(c,x,y,r+.55,'#263638');ring(c,x,y,r,'#817c66');
    ring(c,x,y,r*.67,'#424d4c');ring(c,x,y,r*.31,'#aea184');
    line(c,x-r*.45,y-r*.7,x+r*.08,y-r*.85,'#b5ab8b',.55);
  }
  function flange(c,x1,y1,x2,y2,width){
    line(c,x1,y1,x2,y2,'#283737',width+1.15);
    line(c,x1,y1,x2,y2,'#58615a',width);
    line(c,x1-.45,y1-.55,x2-.45,y2-.55,'#9b9880',.62);
  }
  const plates=new WeakMap();
  function staticDetail(c,geometry,bounds,paint,world){
    let surface=plates.get(geometry);
    if(!surface){
      surface=root.document.createElement('canvas');
      surface.width=bounds.w*2;surface.height=bounds.h*2;
      const ink=surface.getContext('2d');
      ink.setTransform(2,0,0,2,-bounds.x*2,-bounds.y*2);
      paint(ink,geometry,world);plates.set(geometry,surface);
    }
    c.drawImage(surface,bounds.x,bounds.y,bounds.w,bounds.h);
  }
  function receiverPost(c,radio,world){
    const stem=radio.x+radio.w*.55,under=radio.y+radio.h,foot=world.FLOOR;
    const metal=gradient(c,stem-2.8,0,stem+3.1,0,[[0,'#394d4c'],[.22,'#919886'],[.47,'#667c72'],[.59,'#506962'],[1,'#344b4d']]);
    plate(c,stem-2.25,under-1,4.65,foot-under-.25,metal);
    plate(c,stem-3.45,under-1,7.1,2.45,'#52655e');
    line(c,stem-3.45,under+.1,stem+2.75,under+.1,'#a39c82',.55);
    curve(c,'#3c5351',1.1,[stem+3.9,under-.55],[stem+5.1,under+7],[stem+4.9,under+16],[stem+2.4,foot-3.2]);
    for(const dy of [6.1,18.2]){
      plate(c,stem-2.6,under+dy,6.8,1.3,'#61766b');
      line(c,stem-2.4,under+dy,stem+3.5,under+dy,'#a1a18a',.55);
    }
    shape(c,'#465b54',[stem-4.4,foot-1,stem-2.5,foot-6.1,stem+2.6,foot-6.1,stem+4.1,foot-1]);
    plate(c,stem-5.8,foot-1.6,11.4,1.6,'#666e63');
    line(c,stem-5,foot-1.75,stem+4.8,foot-1.75,'#a19d80',.6);
    for(const dx of [-4,4])plate(c,stem+dx-.55,foot-2.3,1.05,.7,'#b7ad8e');
  }
  function loadingCrane(c,deck){
    const mast=150,foot=160,jib=86,end=deck.x+deck.w+3;
    const capY=x=>69+(x-mast)/(end-mast)*12;
    const machinery=gradient(c,0,76,0,100,[[0,'#82918a'],[.16,'#596e69'],[.48,'#425a58'],[.82,'#384948'],[1,'#252e32']]);
    // Twin-legged trestle on the loading block. Light passes through the bays.
    flange(c,mast-1,80,mast-8,foot-2,2.7);flange(c,mast+1,80,mast+8,foot-2,2.7);
    for(let bay=0;bay<5;bay++){
      const y=86+bay*14,spread=(y-74)*.085;
      flange(c,mast-spread,y,mast+spread+1,y+13,1);
      line(c,mast+spread,y,mast-spread-1,y+13,'#465354',1.25);
      flange(c,mast-spread-.6,y+13,mast+spread+.6,y+13,1);
    }
    for(const x of [mast-7.9,mast+7.9]){
      shape(c,'#4a5550',[x-2.2,foot-1,x-.85,foot-7,x+1.35,foot-7,x+3.4,foot-1]);
      plate(c,x-3.7,foot-1.6,7.8,1.6,'#7e7c68');
      plate(c,x-3.5,foot-1.75,7,.55,'#b6a48a');
    }
    // The jib tapers toward its sheaves. Each web sits between the chords.
    const bays=7,span=(end-mast)/bays;
    for(let i=0;i<bays;i++){
      const a=mast+i*span,b=a+span*.5,d=a+span;
      flange(c,a,jib-1,b,capY(b)+1,1.4);flange(c,b,capY(b)+1,d,jib-1,1.45);
      if(i%2===0)line(c,b,capY(b)+1,b,jib-1,'#70766a',.7);
      shape(c,'#586760',[a-2,jib-1.4,a,jib-4.2,a+2.6,jib-1.4]);
    }
    shape(c,'#414e49',[mast-4,78,mast-3,68.5,mast+1,67.8,mast+6,78,mast+2,82]);
    line(c,mast-2.5,69.1,mast+.6,68.9,'#b1a58a',.75);
    axle(c,mast+.2,71.6,1.15);
    flange(c,mast-2,capY(mast),end+1,capY(end),2.4);
    flange(c,mast-3,jib,end+1,jib,3.2);
    // Spliced lower rail, transverse ribs and abraded red primer.
    for(let x=mast+9;x<end;x+=16){
      plate(c,x,jib-1.4,3.4,2.1,'#6e7368');
      line(c,x+.2,jib-1.1,x+2,jib-1.1,'#b1a084',.45);
      ring(c,x+.65,jib+.22,.46,'#303f3f');ring(c,x+2.75,jib+.22,.46,'#303f3f');
    }
    line(c,mast+16,jib+.8,mast+25,jib+.8,'#a16c50',.7);
    line(c,end-29,capY(end-29)-.55,end-23,capY(end-23)-.55,'#b89673',.7);
    // Boxed knee beam, joint cover and slewing ring transfer the load to the mast.
    flange(c,mast+2,113,mast+35,jib+1,3);
    flange(c,mast+1,106,mast+27,jib+1,1.2);
    shape(c,'#5e6b61',[mast-4,110,mast+4,103,mast+5,115,mast-3,118]);
    axle(c,mast+1,111,2.35);
    shape(c,machinery,[130,77,139,73,152,75,158,84,156,93,136,94,128,89]);
    shape(c,'#263b3e',[131,79,137,76,145,76,145,85,131,85]);
    shape(c,'#769c99',[132,79.6,137.5,77.1,137.5,83.7,132,83.7]);
    shape(c,'#577f80',[139,77,143.7,77.1,143.7,83.6,139,83.6]);
    line(c,132.2,80,136.6,77.8,'#bcc0a0',.65);
    line(c,139.6,78,141.7,77.6,'#99aba0',.45);
    line(c,129.8,82,129.8,86.3,'#8c9b87',.65);
    shape(c,'#a29c82',[128,78,138,72.4,152.2,74,153.4,76.3,139.2,74.3]);
    plate(c,129,85.8,17,1,'#2c4142');
    for(let x=132;x<=143;x+=2.6)line(c,x,88,x-.8,90.5,'#899083',.68);
    plate(c,147.3,88.5,8.5,1.25,'#374a49');
    for(let x=148;x<156;x+=2.1)line(c,x,88.2,x,89.7,'#a0997b',.52);
    plate(c,135.5,94,19,1.7,'#343e3e');
    line(c,136,94,154,94,'#aba28a',.55);
    axle(c,151.3,83.9,3.6);axle(c,end,84,1.75);
    curve(c,'#485756',.85,[147,79],[155,85],[159,86],[169,85.5]);
    // Each pair of falls reeves through a travelling block, then a clevis bolted
    // to the actual gantry deck. Keep the deck top exposed between lifting eyes.
    for(const x of [deck.x+6,deck.x+deck.w-6]){
      const shoulder=deck.y-4.2;
      shape(c,'#394b4a',[x-4.5,jib-.7,x+4,jib-.7,x+3.4,jib+3.8,x,jib+5.2,x-3,jib+3.5]);
      axle(c,x,jib+2.9,2.3);
      line(c,x-1.35,jib+4.2,x-1.35,shoulder,'#474e48',.95);
      line(c,x+.98,jib+4.2,x+.98,shoulder,'#988e75',.7);
      for(let y=jib+7;y<shoulder-1;y+=5.4)line(c,x-1.5,y,x-1.08,y+1.2,'#9d9681',.45);
      axle(c,x,shoulder,1.6);
      shape(c,'#777668',[x-3,deck.y,x-1.6,shoulder,x+1.3,shoulder,x+3,deck.y]);
      line(c,x-3.1,deck.y-.45,x+3,deck.y-.45,'#bcb497',.65);
      ring(c,x,deck.y-2,.64,'#263c3c');
    }
  }
  const innerBark=['#303c37','#504d3d','#766a4e','#998262'];
  const wetBark=['#263d3c','#455547','#717958','#99a078'];
  // Sample a tapered limb in its local normal direction, so wood grain follows
  // the bend and the climbing roots fan out into the cracks in both abutments.
  function limb(c,knots,colors){
    const samples=[];
    for(let i=0;i<knots.length-1;i++){
      const a=knots[Math.max(0,i-1)],b=knots[i],d=knots[i+1],e=knots[Math.min(i+2,knots.length-1)];
      for(let j=0;j<8;j++){
        const u=j/8,u2=u*u,u3=u2*u;
        const axis=k=>.5*(2*b[k]+(-a[k]+d[k])*u+(2*a[k]-5*b[k]+4*d[k]-e[k])*u2+(-a[k]+3*b[k]-3*d[k]+e[k])*u3);
        samples.push([axis(0),axis(1),Math.max(.05,axis(2))]);
      }
    }
    samples.push(knots[knots.length-1]);
    const rims=samples.map(([x,y,r],i)=>{
      const prev=samples[Math.max(i-1,0)],next=samples[Math.min(i+1,samples.length-1)];
      const dx=next[0]-prev[0],dy=next[1]-prev[1],len=Math.hypot(dx,dy)||1;
      return{x,y,nx:-dy*r/len,ny:dx*r/len};
    });
    const edge=(i,off)=>{
      const p=rims[i];return[p.x+p.nx*off,p.y+p.ny*off];
    };
    function ribbon(top,bottom,color){
      c.fillStyle=color;c.beginPath();c.moveTo(...edge(0,top));
      for(let i=1;i<rims.length;i++)c.lineTo(...edge(i,top+Math.sin(i*.66)*.055));
      for(let i=rims.length-1;i>=0;i--)c.lineTo(...edge(i,bottom));
      c.closePath();c.fill();
    }
    ribbon(-1,1,colors[0]);ribbon(-.97,.62,colors[1]);ribbon(-.92,-.26,colors[2]);
    for(let i=3;i<rims.length-3;i+=6){
      const p=edge(i,-.75),q=edge(i+3,-.65),r=edge(i-1,.12),s=edge(i+2,.26);
      line(c,...p,...q,colors[3],.48);line(c,...r,...s,colors[0],.52);
    }
  }
  function leaf(c,x,y,dx,dy,w,bright){
    const length=Math.hypot(dx,dy),nx=-dy/length*w,ny=dx/length*w;
    const midX=x+dx*.51,midY=y+dy*.51;
    c.fillStyle=bright?'#7d976c':'#597557';c.beginPath();c.moveTo(x,y);
    c.quadraticCurveTo(midX+nx,midY+ny,x+dx,y+dy);
    c.quadraticCurveTo(midX-nx,midY-ny,x,y);c.fill();
    line(c,x+dx*.19,y+dy*.19,x+dx*.82,y+dy*.82,bright?'#b4b286':'#8da379',.45);
  }
  function leafSpray(c,x,y,lean,height){
    const tip=[x+lean,y-height];
    curve(c,'#687d5d',.65,[x,y],[x+lean*.42,y-1],[tip[0]+.5,tip[1]+2],tip);
    for(let i=1;i<5;i++){
      const t=i/5,bx=x+lean*t,by=y-height*t,spread=3.6*(1-t*.55);
      leaf(c,bx,by,-spread,-1.2-i*.2,1.3,i%3===0);
      leaf(c,bx,by,spread*.82,-1.9-i*.16,1.05,i%2===0);
    }
    leaf(c,tip[0],tip[1],lean*.28,-2.4,.85,true);
  }
  function hangingRoot(c,roots){
    const left=roots[0].x,mid=roots[1].x+roots[1].w/2,right=roots[2].x+roots[2].w;
    const floor=184,step=roots[0].y,low=roots[1].y;
    c.lineJoin='round';c.lineCap='round';
    // Hair roots lace into the masonry. Several strands pass just under the
    // load-bearing shoulders; their negative spaces keep the sling legible.
    limb(c,[[left-25,191,.2],[left-14,188,1.65],[left-4,191,2.2],[left+5,200,2.1],[left+19,207,.25]],wetBark);
    limb(c,[[mid-25,209,.25],[mid-14,214,2.3],[mid+7,223,2.6],[mid+17,219,1.7],[right-7,204,.3]],innerBark);
    limb(c,[[right-11,204,.25],[right-4,196,2.2],[right+10,190,2.75],[right+17,187,1.6],[right+27,188,.2]],wetBark);
    limb(c,[[left-30,floor+1,.2],[left-17,floor+.2,2.4],[left-7,floor+5,3.8],[left+2,step+1,3.8],[left+12,step+3,3.35],[left+23,low+4,3.3],[mid+1,low+5,3.6],[mid+13,low+5,3.05],[right-12,step+5,3.45],[right+1,step+1,3.8],[right+10,floor+5,3.3],[right+18,floor+.6,1.8],[right+29,floor+.3,.2]],innerBark);
    limb(c,[[left-22,floor-.1,.15],[left-13,floor+1.4,1.35],[left-4,floor+8,1.65],[left+6,step+4,1.75],[left+15,step+5,2.05],[mid-10,low+6,1.8],[mid+3,low+5,1.8],[mid+13,low+2,1.75],[right-18,step+5,1.7],[right-8,step+3,1.6],[right+1,step+3,1.85],[right+9,floor+6,1.4],[right+19,floor+2,.2]],wetBark);
    limb(c,[[left-26,199,.15],[left-18,195,.7],[left-12,187,1.2],[left-6,189,1.3],[left+2,step+1,.2]],innerBark);
    limb(c,[[right-2,step,.2],[right+5,192,.9],[right+12,189,1.2],[right+17,193,.7],[right+24,196,.15]],innerBark);
    for(const [i,wood] of roots.entries()){
      const x=wood.x,y=wood.y,w=wood.w;
      limb(c,[[x-.65,y+1.5,.18],[x+w*.12,y+1.25,1.3],[x+w*.43,y+.95,1],[x+w*.73,y+1.1,1.2],[x+w+.3,y+1.8,.18]],wetBark);
      for(let n=1;n<Math.floor(w*.7);n++){
        const px=x+((n*17)%w),py=y+1.8+(n*11%5)*.65;
        line(c,px,py,px+.75+(n%3)*.45,py-.25,n%3===0?'#91a180':'#637955',.58);
      }
      leafSpray(c,x+w*(i===1?.71:.26),y+.5,i===1?2.3:-1.8,i===1?4.2:5.8);
    }
    // Small veins of translucent green silica lie in the cambium itself.
    for(const [x,y,scale] of [[left+3,step+3,.8],[mid-11,low+4,1],[mid+13,low+4,.65],[right-7,step+4,.85]]){
      shape(c,'#467c70',[x-2*scale,y,x+3*scale,y-.9,x+1.4*scale,y+2.8*scale]);
      shape(c,'#85aa94',[x-2*scale,y,x+.9*scale,y+.3,x+1.4*scale,y+2.8*scale]);
    }
    leafSpray(c,left-14,floor+.5,-2.6,6.5);
    leafSpray(c,right+14,floor+.2,3.8,7.3);
  }
  function rootTendrils(c,roots,time){
    c.lineCap='round';
    const ends=[[roots[0].x+11,roots[0].y+5,5.5,8.5],[roots[1].x+6,roots[1].y+5,-4,11],[roots[2].x+6,roots[2].y+5,-4.5,9]];
    ends.forEach(([x,y,bend,drop],i)=>{
      const drift=Math.sin(time*.94+i*2)*.9;
      curve(c,'#596f51',.72,[x,y],[x+bend,y+3],[x+bend-1.2+drift,y+drop*.7],[x+bend*.3+drift,y+drop]);
      leaf(c,x+bend*.75+drift*.4,y+drop*.57,2.25,-.65,.78,false);
      leaf(c,x+bend*.3+drift,y+drop,-1.6,1.2,.7,true);
    });
  }
  function pumpBody(c,body){
    const cx=body.x+22,cy=body.y+body.h/2;
    const bx=body.x,by=body.y,w=body.w,h=body.h;
    const coat=gradient(c,bx,by,bx+w,by+h,[[0,'#718880'],[.22,'#4a6562'],[.58,'#354c50'],[1,'#243e43']]);
    const iron=gradient(c,0,cy-11,0,cy+12,[[0,'#c3bf9e'],[.2,'#82928a'],[.53,'#526967'],[.84,'#324c50'],[1,'#657b72']]);
    const pipe=gradient(c,cx-14,0,cx-4,0,[[0,'#526865'],[.27,'#97a196'],[.43,'#b4b4a0'],[.72,'#829487'],[1,'#526768']]);
    // Distinct service plinth, motor skid, cast volute and return manifold.
    plate(c,bx+2.1,by+3,w-4.2,h-6,'#20383b');plate(c,bx+2.8,by+3.6,w-5.6,h-8.2,coat);
    for(const dx of [5,w-5])for(const dy of [6,h-7])axle(c,bx+dx,by+dy,.86);
    line(c,bx+5,by+h-4.6,bx+w-4,by+h-4.6,'#8c9688',.65);
    for(let i=0;i<25;i++){
      const x=bx+5+(i*19)%(w-10),y=by+6+(i*13)%(h-12);
      line(c,x,y,x+1.35+(i%2),y-.6,i%3===0?'#819085':'#455c5b',.45);
    }
    plate(c,cx-15,cy+12,56,3.6,'#20373b');plate(c,cx-15,cy+11.7,55,1,'#9b9a86');
    for(const x of [cx-11,cx+24,cx+35]){
      shape(c,'#586a63',[x-2.8,cy+12,x-1.4,cy+6.6,x+1.6,cy+6.6,x+3.1,cy+12]);
      ring(c,x,cy+11,.65,'#bbb59a');
    }
    plate(c,cx-13.4,cy-20.4,9.5,16,pipe);
    for(const dy of [-19.7,-16.3]){
      plate(c,cx-15.6,cy+dy,14.2,2,'#64746d');plate(c,cx-15.6,cy+dy,13.8,.65,'#b5b4a0');
      for(const dx of [-14.3,-2.7])plate(c,cx+dx,cy+dy-.6,1.1,2.9,'#90978b');
    }
    for(const [dy,color,width] of [[0,'#233b3d',2.5],[-.5,'#9a8770',1.35]]){
      curve(c,color,width,[cx+10,cy+7+dy],[cx+22,cy+20+dy],[cx+39,cy+23+dy],[cx+40,cy+8+dy]);
    }
    plate(c,cx+11,cy-3.5,12,7,iron);
    for(const dx of [13.8,17.5]){plate(c,cx+dx,cy-4.75,1.8,9.5,'#9f8d6f');plate(c,cx+dx+.3,cy-3.5,.55,5.3,'#d2bb8e');}
    shape(c,iron,[cx+21,cy-8.8,cx+35,cy-8.8,cx+40,cy-5.5,cx+40,cy+5.9,cx+35,cy+8.7,cx+21,cy+8.7,cx+18.3,cy+5,cx+18.3,cy-5]);
    for(let x=cx+22;x<cx+36;x+=2.35){
      line(c,x,cy-7.3,x,cy+7.2,'#425858',1.25);
      line(c,x-.55,cy-6.6,x-.55,cy+3,'#a1ab99',.57);
    }
    plate(c,cx+23,cy-10,7.5,2.4,'#4d655f');plate(c,cx+23.4,cy-10.5,6.5,.65,'#a5b0a0');
    curve(c,'#bf9a72',.85,[cx+27,cy-10],[cx+26,cy-17],[cx+35,cy-14],[cx+40,cy-13.5]);
    ring(c,cx,cy+1,17.6,'#152c30');
    const casing=c.createLinearGradient(cx-12,cy-13,cx+11,cy+15);
    casing.addColorStop(0,'#cad4b8');casing.addColorStop(.27,'#8d9e91');
    casing.addColorStop(.55,'#677e78');casing.addColorStop(1,'#324f52');
    ring(c,cx,cy,15.8,casing);ring(c,cx,cy,13.5,'#324c4b');ring(c,cx,cy,12.6,'#738b7d');ring(c,cx,cy,10.7,'#273f42');
    const inlet=c.createRadialGradient(cx-2.6,cy-3.5,1,cx,cy,10.5);
    inlet.addColorStop(0,'#44605a');inlet.addColorStop(.7,'#334f4d');inlet.addColorStop(1,'#1d373b');
    ring(c,cx,cy,10.15,inlet);
    for(let i=0;i<8;i++){
      const t=fullTurn*i/8+.16;
      const x=cx+Math.cos(t)*14.3,y=cy+Math.sin(t)*14.3;
      ring(c,x+.3,y+.36,.94,'#536b68');ring(c,x,y,.72,'#c0c3a8');
    }
    c.strokeStyle='#9dad99';c.lineWidth=.55;c.beginPath();c.arc(cx,cy,11.45,3.2,5.8);c.stroke();
    const gaugeX=cx+39,gaugeY=cy-13.5;
    ring(c,gaugeX,gaugeY,2.9,'#2a4041');ring(c,gaugeX,gaugeY,2.2,'#b6b89d');
    line(c,gaugeX,gaugeY+.5,gaugeX+1.04,gaugeY-1.05,'#624f46',.52);
    plate(c,bx+w-13,by+4,7,2.8,'#203537');
  }
  function pumpRotor(c,body,online,angle){
    const cx=body.x+22,cy=body.y+body.h/2;
    c.save();c.translate(cx,cy);c.rotate(angle);
    for(let i=0;i<6;i++){
      c.rotate(fullTurn/6);
      c.fillStyle='#253c3e';c.beginPath();
      c.moveTo(.6,.25);c.quadraticCurveTo(5.5,-4,9.8,-1.55);c.quadraticCurveTo(6,-.65,3,3);c.closePath();c.fill();
      c.fillStyle=online?'#799e8a':'#677f76';c.beginPath();
      c.moveTo(1,-1);c.quadraticCurveTo(6,-5.1,9.4,-2.4);c.quadraticCurveTo(5.4,-1.7,2.5,2);c.closePath();c.fill();
      c.strokeStyle=online?'#b3c5a6':'#95a897';c.lineWidth=.55;c.beginPath();
      c.moveTo(2.1,-1.2);c.quadraticCurveTo(5.85,-4.65,8.6,-2.64);c.stroke();
    }
    c.restore();
    ring(c,cx,cy,3.2,'#aaac8f');ring(c,cx,cy,1.8,'#526b65');ring(c,cx-.2,cy-.25,.78,'#bdbea4');
    const lamp=online?'#a1d0b2':'#b08e64';
    plate(c,body.x+body.w-12.15,body.y+4.7,5.25,1.1,lamp);
  }
  const landings=new WeakMap();
  function touchGlass(s,x,speed){
    landings.set(s,{x,time:s.t,strength:Math.min(1,Math.max(.42,speed/225))});
  }
  function glassWake(c,s,roots){
    const step=landings.get(s);
    if(!step)return;
    const age=s.t-step.time;
    if(age<0||age>1.45)return;
    const left=roots[0].x-18,right=roots[2].x+roots[2].w+18;
    const rootY=x=>{
      // Follow the bowed mineral vein between both banks and the loaded center.
      const u=Math.max(0,Math.min(1,(x-left)/(right-left)));
      return 186+28*Math.sin(Math.PI*u)**1.43;
    };
    const steady=!!reduced?.matches;
    const decay=Math.max(0,1-age/1.45)*step.strength;
    c.save();c.globalCompositeOperation='screen';c.lineCap='round';
    for(const direction of [-1,1]){
      const front=steady?6:age*95;
      for(let dist=Math.max(0,front-27);dist<=front;dist+=2){
        const x=step.x+direction*dist,nx=x+direction*2;
        if(x<left||x>right||nx<left||nx>right)continue;
        const energy=Math.max(0,1-(front-dist)/27)*decay;
        c.globalAlpha=energy*.50;
        line(c,x,rootY(x),nx,rootY(nx),'#71c98a',2.8);
        c.globalAlpha=energy*.88;
        line(c,x,rootY(x)-.6,nx,rootY(nx)-.6,'#c3efb0',.8);
      }
    }
    if(!steady)for(let i=0;i<10;i++){
      const drift=Math.sin((i+1)*12.91),t=Math.max(0,age-(i%3)*.05);
      const px=step.x+drift*(3+14*t),py=rootY(step.x)-3-t*(9+i%4*4)-Math.sin(t*2+i)*2;
      c.globalAlpha=decay*Math.min(1,t*12)*(.75-.28*(i%2));
      ring(c,px,py,i%3===0?.9:.55,i%3===0?'#c4eab8':'#94d4ab');
    }
    c.restore();
  }
  const craneBounds={x:125,y:64,w:138,h:97},spanBounds={x:124,y:173,w:146,h:56},receiverBounds={x:275,y:136,w:18,h:49};
  function draw(c,s,C){
    if(s.room!==0&&s.room!==7&&s.room!==17)return;
    c.save();
    const t=reduced?.matches?0:(s.t||0);
    if(s.room===0){
      staticDetail(c,C.DOCK_GANGWAY,craneBounds,loadingCrane);
      staticDetail(c,C.DOCK_RECEIVER,receiverBounds,receiverPost,C);
      // A recessed extractor turns inside the cab's service hatch.
      c.save();c.translate(151.3,83.9);c.rotate(t*.72);
      for(let i=0;i<3;i++){
        c.rotate(fullTurn/3);shape(c,'#bab096',[-.2,-.7,.55,-1.98,1.4,-1.48,.7,-.35]);
      }
      c.restore();
    }
    if(s.room===17){
      staticDetail(c,C.SPAN_ROOTS,spanBounds,hangingRoot);
      rootTendrils(c,C.SPAN_ROOTS,t);
      glassWake(c,s,C.SPAN_ROOTS);
    }
    if(s.room===7){
      const online=s.flags.drained,phase=online?t*2.6:0;
      for(const [i,body] of C.PUMP_HOUSINGS.entries()){
        staticDetail(c,body,body,pumpBody);pumpRotor(c,body,online,phase+i*.3);
      }
    }
    c.restore();
  }
  root.DeepRelayLandmarks={draw,touchGlass};
})(typeof globalThis!=='undefined'?globalThis:this);
