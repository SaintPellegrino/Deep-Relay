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
  function loadingCrane(c,deck){
    const mast=150,top=76,end=deck.x+deck.w+4;
    // Braced to the loading block. The two wire falls carry the real gangway.
    plate(c,mast-5,top,9,160-top,'#313e40');
    for(let y=top+5;y<152;y+=12){
      line(c,mast-3,y,mast+3,y+8,'#786d59',1.3);
      plate(c,mast-4,y,8,1,'#98907d');
    }
    plate(c,mast-5,top,1.5,160-top,'#978877');
    plate(c,mast+2,top,1,160-top,'#67685f');
    plate(c,mast-8,156,16,4,'#695e51');
    for(let x=mast;x<end-8;x+=13){
      line(c,x,top+8,x+7,top+1,'#92826c',1.5);
      line(c,x+7,top+1,x+13,top+8,'#685e50',1.5);
    }
    line(c,mast-8,top,end,top,'#796f5e',2);
    line(c,mast-8,top+.5,end,top+.5,'#aba38c',.65);
    line(c,mast-8,top+8,end,top+8,'#525856',3);
    line(c,mast-4,top+37,mast+34,top+9,'#535a54',3);
    line(c,mast-4,top+35,mast+33,top+8,'#8c8e7b');
    for(const x of [deck.x+6,deck.x+deck.w-6]){
      plate(c,x-3,top+9,6,4,'#4c4f48');
      ring(c,x,top+13,3,'#322f2c');ring(c,x,top+13,1.7,'#a18a6b');
      line(c,x-1.5,top+13,x-1,deck.y-3,'#777d72',.85);
      line(c,x+1.5,top+13,x+1,deck.y-3,'#535a53',.85);
      plate(c,x-3,deck.y-3,6,3,'#ad8c65');
    }
  }
  function hangingRoot(c,roots){
    const left=roots[0].x,mid=roots[1].x+roots[1].w/2,right=roots[2].x+roots[2].w;
    // Exposed strands continue the stepped footing into the soil on both banks.
    c.lineCap='round';
    for(const [offset,color,width] of [[0,'#363e39',8],[2,'#605c46',4],[-1,'#858060',1.5]]){
      c.lineWidth=width;c.strokeStyle=color;c.beginPath();c.moveTo(left-18,184+offset);
      c.bezierCurveTo(left+6,184+offset,left+3,214+offset,mid,214+offset);
      c.bezierCurveTo(right-3,214+offset,right-2,188+offset,right+18,184+offset);
      c.stroke();
    }
    for(const [x,y,lean] of [[left+9,205,-4],[mid-6,215,5],[right-9,206,-3]]){
      c.beginPath();c.moveTo(x,y);c.bezierCurveTo(x+lean,y+3,x-lean,y+8,x+1,y+12);
      c.strokeStyle='#596445';c.lineWidth=1.2;c.stroke();
      line(c,x+1,y+9,x+4,y+6,'#8c946b',1.2);
    }
    for(const [i,root] of roots.entries()){
      c.strokeStyle='#84936a';c.lineWidth=1.3;c.beginPath();
      c.moveTo(root.x,root.y+3);c.quadraticCurveTo(root.x+root.w*.45,root.y-.7,root.x+root.w-1,root.y+2);c.stroke();
      const bud=root.x+root.w*(i===1?.62:.33);
      c.fillStyle='#6d8656';c.beginPath();c.moveTo(bud,root.y+1);
      c.quadraticCurveTo(bud-6,root.y-2,bud-4,root.y-6);c.quadraticCurveTo(bud,root.y-5,bud,root.y+1);c.fill();
      c.fillStyle='#96a271';c.beginPath();c.moveTo(bud,root.y);
      c.quadraticCurveTo(bud+1,root.y-5,bud+6,root.y-4);c.quadraticCurveTo(bud+4,root.y-1,bud,root.y);c.fill();
    }
  }
  function pump(c,body,online,angle){
    const cx=body.x+22,cy=body.y+body.h/2;
    // The volute, coupling and finned motor all sit within the collision plinth.
    const coat=c.createLinearGradient(0,body.y+4,0,body.y+body.h-4);
    coat.addColorStop(0,'#56706b');coat.addColorStop(.3,'#354c4d');coat.addColorStop(1,'#213537');
    plate(c,body.x+3,body.y+4,body.w-6,body.h-8,coat);
    plate(c,body.x+7,body.y+body.h-8,body.w-14,2,'#182d31');
    for(const dy of [-11,10]){
      plate(c,cx-15,cy+dy,55,3,'#64716b');plate(c,cx-15,cy+dy,55,.7,'#97a69a');
    }
    plate(c,cx-13,cy-20,11,16,'#71837a');plate(c,cx-15,cy-20,15,3,'#9cac9c');
    plate(c,cx+10,cy-4,18,8,'#9e8d70');
    plate(c,cx+18,cy-9,22,18,'#455d5c');
    for(let x=cx+20;x<cx+39;x+=3)plate(c,x,cy-8,1.1,16,'#85938a');
    ring(c,cx,cy+1,17.6,'#152c30');
    const casing=c.createLinearGradient(cx-12,cy-13,cx+11,cy+15);
    casing.addColorStop(0,'#cad4b8');casing.addColorStop(.27,'#8d9e91');
    casing.addColorStop(.55,'#677e78');casing.addColorStop(1,'#324f52');
    ring(c,cx,cy,15.8,casing);ring(c,cx,cy,13.1,'#46615e');ring(c,cx,cy,10.5,'#203e41');
    c.save();c.translate(cx,cy);c.rotate(angle);
    for(let i=0;i<6;i++){
      c.rotate(fullTurn/6);c.fillStyle=online?'#9fbfaa':'#698982';c.beginPath();
      c.moveTo(1,-1);c.quadraticCurveTo(6,-5,9,-2);c.quadraticCurveTo(4,-2,2,2);c.closePath();c.fill();
    }
    c.restore();
    ring(c,cx,cy,3.2,'#aaac8f');
    for(let i=0;i<8;i++){
      const t=fullTurn*i/8;
      ring(c,cx+Math.cos(t)*12.2,cy+Math.sin(t)*12.2,.8,'#cad2bd');
    }
    const lamp=online?'#a1d0b2':'#b08e64';
    plate(c,body.x+body.w-12,body.y+3,7,3,'#172d31');
    plate(c,body.x+body.w-11,body.y+4,5,1,lamp);
  }
  function draw(c,s,C){
    if(s.room!==0&&s.room!==7&&s.room!==17)return;
    c.save();
    if(s.room===0)loadingCrane(c,C.DOCK_GANGWAY);
    if(s.room===17)hangingRoot(c,C.SPAN_ROOTS);
    if(s.room===7){
      const online=s.flags.drained,phase=online&&!reduced?.matches?s.t*2.6:0;
      for(const [i,body] of C.PUMP_HOUSINGS.entries())pump(c,body,online,phase+i*.3);
    }
    c.restore();
  }
  root.DeepRelayLandmarks={draw};
})(typeof globalThis!=='undefined'?globalThis:this);
