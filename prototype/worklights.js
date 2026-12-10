/* Maintenance lamps share the rover's hull mount and the pilot's aim. */
(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory();
  else root.DeepRelayWorklights=factory();
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const lamps=new Map(),halfTurn=Math.PI/2;
  function mount(s){
    const p=s.p,face=p.face||1;
    if(s.mode==='rover'){
      if(p.climbing&&p.wallSide){
        const side=Math.sign(p.wallSide);
        return {x:p.x+(side>0?p.w:0)-side*22,y:p.y+p.h/2-10,angle:-halfTurn+side*.09,reach:92,spread:.28,rover:true};
      }
      return {x:p.x+p.w/2+face*10,y:p.y+p.h-22,angle:face>0?.095:Math.PI-.095,reach:98,spread:.28,rover:true};
    }
    const overhead=s.mode==='vault',dx=overhead?p.aimX:face,dy=overhead?p.aimY:0;
    const direction=Math.atan2(dy,dx||(!dy?face:0));
    return {x:p.x+p.w/2+Math.cos(direction)*4,y:p.y+(overhead?5:1)+Math.sin(direction)*4,
      angle:direction,reach:overhead?63:54,spread:overhead?.40:.30,rover:false};
  }
  // Ray against an axis-aligned solid, including rays parallel to a wall.
  function hitDistance(x,y,dx,dy,b,limit){
    let near=0,far=limit;
    if(Math.abs(dx)<.00001){if(x<b.x||x>b.x+b.w)return limit;}
    else{
      const a=(b.x-x)/dx,z=(b.x+b.w-x)/dx;
      near=Math.max(near,Math.min(a,z));far=Math.min(far,Math.max(a,z));
    }
    if(Math.abs(dy)<.00001){if(y<b.y||y>b.y+b.h)return limit;}
    else{
      const a=(b.y-y)/dy,z=(b.y+b.h-y)/dy;
      near=Math.max(near,Math.min(a,z));far=Math.min(far,Math.max(a,z));
    }
    return near<=far?near:limit;
  }
  function beamTexture(rover){
    if(lamps.has(rover))return lamps.get(rover);
    const c=document.createElement('canvas');c.width=220;c.height=112;
    const d=c.getContext('2d'),pixels=d.createImageData(c.width,c.height);
    const rgb=rover?[255,224,161]:[177,230,231];
    for(let x=0;x<c.width;x++){
      const travel=x/(c.width-1),width=2.2+travel*(c.height/2-2.2);
      for(let y=0;y<c.height;y++){
        const side=(y+.5-c.height/2)/width;
        const softness=Math.max(0,1-side*side);
        if(!softness)continue;
        const brightness=(1-travel)**1.25*(.16+.22*Math.exp(-travel*13))*softness**2;
        const i=(y*c.width+x)*4;
        pixels.data[i]=rgb[0];pixels.data[i+1]=rgb[1];pixels.data[i+2]=rgb[2];pixels.data[i+3]=255*brightness;
      }
    }
    d.putImageData(pixels,0,0);lamps.set(rover,c);return c;
  }
  function draw(c,s,blocks){
    const lamp=mount(s),{x,y,angle,reach,spread,rover}=lamp;
    const nearby=blocks.filter(b=>b.x<=x+reach&&b.x+b.w>=x-reach&&b.y<=y+reach&&b.y+b.h>=y-reach);
    const angles=[];
    for(let i=0;i<=16;i++)angles.push(-spread+2*spread*i/16);
    // Sample either side of each corner, so even a thin girder casts its own shadow.
    for(const b of nearby)for(const ex of [b.x,b.x+b.w])for(const ey of [b.y,b.y+b.h]){
      const ray=Math.atan2(ey-y,ex-x)-angle;
      const offset=Math.atan2(Math.sin(ray),Math.cos(ray));
      if(Math.abs(offset)<spread-.001)angles.push(offset-.001,offset+.001);
    }
    angles.sort((a,b)=>a-b);
    const outline=angles.map(offset=>{
      const dx=Math.cos(angle+offset),dy=Math.sin(angle+offset);
      let distance=reach,wall=null;
      for(const b of nearby){
        const d=hitDistance(x,y,dx,dy,b,distance);
        if(d<distance){distance=d;wall=b;}
      }
      return {x:x+dx*distance,y:y+dy*distance,offset,distance,wall};
    });
    c.save();c.globalCompositeOperation='screen';
    c.save();c.beginPath();c.moveTo(x,y);
    for(const point of outline)c.lineTo(point.x,point.y);
    c.closePath();c.clip();c.translate(x,y);c.rotate(angle);c.imageSmoothingEnabled=true;
    const width=reach*Math.tan(spread);
    c.drawImage(beamTexture(rover),0,-width,reach,width*2);
    c.restore();
    // Grazing light picks out the leading edge without illuminating the far face.
    c.lineCap='round';c.lineWidth=1.35;c.strokeStyle=rover?'#ffe3a3':'#beecea';
    for(let i=1;i<outline.length;i++){
      const a=outline[i-1],b=outline[i];
      if(!b.wall||a.wall!==b.wall||b.distance<2)continue;
      c.globalAlpha=.52*(1-Math.abs((a.offset+b.offset)/(2*spread)))*(1-b.distance/reach);
      c.beginPath();c.moveTo(a.x,a.y);c.lineTo(b.x,b.y);c.stroke();
    }
    c.restore();
  }
  return {mount,hitDistance,draw};
});
