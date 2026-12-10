(function () {
  'use strict';
  const C=window.DeepRelayCore, S=window.DeepRelaySprites, E=window.DeepRelayEnvironment, WFX=window.DeepRelayWeaponFX, HUD=window.DeepRelayHUD, canvas=document.getElementById('game'),ctx=canvas.getContext('2d');
  // World and HUD coordinates stay at 384×216. Size the bitmap to the visible
  // letterboxed picture, including device pixels, without changing the CSS box.
  let backingScale=0;
  function sizeCanvas(){
    const box=canvas.getBoundingClientRect?.();
    if(box&&(!box.width||!box.height)&&backingScale)return;
    const density=window.devicePixelRatio||1;
    const physicalScale=box?.width&&box.height ? Math.min(box.width/C.W,box.height/C.H)*density : 2;
    // Use the most expensive tier only when the visible device pixels can show it.
    const next=physicalScale>=3.999?4:Math.max(2,Math.min(3,Math.round(physicalScale)));
    if(next!==backingScale){
      const w=C.W*next,h=C.H*next;
      if(canvas.width!==w)canvas.width=w;
      if(canvas.height!==h)canvas.height=h;
      ctx.setTransform(next,0,0,next,0,0);
      ctx.imageSmoothingEnabled=false;
      backingScale=next;
    }
    if(canvas.style){
      const outputScale=physicalScale/next,whole=Math.round(outputScale);
      const sampling=whole>0&&Math.abs(outputScale-whole)<.001?'pixelated':'auto';
      if(canvas.style.imageRendering!==sampling)canvas.style.imageRendering=sampling;
    }
  }
  sizeCanvas();
  if(typeof ResizeObserver==='function')new ResizeObserver(sizeCanvas).observe(canvas);
  window.addEventListener('resize',sizeCanvas);
  // A running page can move between standard and Retina monitors without a CSS resize.
  function watchDensity(){
    const query=window.matchMedia?.('(resolution: '+(window.devicePixelRatio||1)+'dppx)');
    query?.addEventListener?.('change',()=>{sizeCanvas();watchDensity();},{once:true});
  }
  watchDensity();
  const audioEngine=window.DeepRelayAudio?window.DeepRelayAudio.create():null;
  const weaponFX=WFX?WFX.create({chargeTime:s=>C.chargeTime?C.chargeTime(s):.6}):null;
  const music=window.DeepRelayMusic?window.DeepRelayMusic.create(audioEngine?{context:()=>audioEngine.getContext(),destination:()=>audioEngine.musicInput}:{}):null;
  const titleArt=new Image();titleArt.src='art/runtime/dock21-title.png';
  const motionPreference=window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const background=new Image();background.src='art/runtime/sump-background.png';
  const SAVE_KEY='deep-relay-save-v2';
  const AUDIO_SETTINGS_KEY='deep-relay-audio-settings';
  const preferences={music:true,effects:true,volume:30};
  try{
    const saved=JSON.parse(localStorage.getItem(AUDIO_SETTINGS_KEY));
    if(saved){
      preferences.music=saved.music===true;
      preferences.effects=saved.effects===true;
      if(Number.isInteger(saved.volume)&&saved.volume>=0&&saved.volume<=100)preferences.volume=saved.volume;
    }
  }catch(_){}
  function savePreferences(){try{localStorage.setItem(AUDIO_SETTINGS_KEY,JSON.stringify(preferences));}catch(_){}}
  const rehearsalKey=new URLSearchParams(location.search).get('trial');
  const rehearsal=rehearsalKey==='ore'?8:rehearsalKey==='glass'?17:null;
  function newRun(){
    const s=C.createGame();
    if(rehearsal!==null){
      Object.assign(s.flags,{magnet:true,drained:true,accessClear:true});
      s.visited=[0,1,6,7,2];
      if(rehearsal===17){
        s.visited.push(3,4,14,15,16);
        s.defeated.push('lantern-turret');
      }else s.visited.push(29);
      s.checkpoint=rehearsal;
      C.enterRoom(s,rehearsal,C.BEACONS[rehearsal].x,C.GROUND_Y);
      s.events.length=0;
    }
    return s;
  }
  let state=newRun(),last=0,accumulator=0,focused=false,started=false,loadedSave=false,storageAvailable=true;
  try{const raw=rehearsal!==null?null:localStorage.getItem(SAVE_KEY);if(raw&&typeof C.restore==='function'){const restored=C.restore(JSON.parse(raw));if(restored){state=restored;loadedSave=true;}}}catch(_){storageAvailable=false;}
  state.paused=true;
  function saveProgress(){if(rehearsal!==null||typeof C.serialize!=='function')return;try{localStorage.setItem(SAVE_KEY,JSON.stringify(C.serialize(state)));storageAvailable=true;}catch(_){storageAvailable=false;}}
  const keys=new Set(),pressed=new Set();
  const gamepad=window.DeepRelayInput?window.DeepRelayInput.createGamepad():null;

  const touchDevice=(navigator.maxTouchPoints||0)>0||!!window.matchMedia?.('(any-pointer: coarse)').matches;
  if(touchDevice)document.documentElement.classList.add('touch-device');
  let lastInput=touchDevice?'touch':'keyboard',chargeBlocked=false,padStatus={connected:false,armed:false,reason:'unavailable'};
  const touchPanel=document.getElementById('touch-controls');
  const repeaterButton=touchPanel?.querySelector('[data-action="repeater"]');
  const touch=touchPanel&&window.DeepRelayTouch?window.DeepRelayTouch.create(touchPanel,{
    activate(actions){
      if(!started||state.paused||(state.map&&!actions.includes('map')))return false;
      lastInput='touch';canvas.focus({preventScroll:true});return true;
    },
    cancelCharge:()=>C.cancelCharge(state)
  }):null;

  function cancelInputCharge(){C.cancelCharge(state);chargeBlocked=true;if(audioEngine)audioEngine.setCharge(0,false);}
  function clearInput(){cancelInputCharge();touch?.clear();keys.clear();pressed.clear();if(gamepad)gamepad.invalidate();}
  function controlText(value){if(lastInput==='touch')return window.DeepRelayTouch.prompts(value);return lastInput==='gamepad'?value.replace(/\[E\]/g,'[B]').replace(/\[Q\]/g,'[LB]').replace(/\[SPACE\]/g,'[A]').replace(/CHARGE K/g,'CHARGE Y').replace(/HOLD K/g,'HOLD Y').replace(/PRESS E/g,'PRESS B'):value;}
  const navigation=window.DeepRelayNavigation;
  const viewport=navigation.viewport;
  let crossing=null;
  let recoil=0,landing=0,shake=0,lastMusicScene=null,lastMusicPaused=null,emission=0,viewY=40;
  const palette={navy:'#101923',deep:'#102b34',teal:'#173d42',green:'#4f7764',mint:'#8fd8c5',ochre:'#e5ad55',rust:'#a95048',pink:'#d56491',white:'#e8e4d0'};
  const r=(x,y,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(Math.round(x),Math.round(y),w,h);};
  function text(str,x,y,color=palette.white,size=7) {
    const label=controlText(str),px=Math.round(x),py=Math.round(y);
    ctx.font=size+'px Consolas, "Courier New", monospace';ctx.textBaseline='top';
    ctx.fillStyle='#09161ee8';ctx.fillText(label,px+.5,py+1);
    ctx.fillStyle=color;ctx.fillText(label,px,py);
  }
  const line=(x,y,x2,y2,color)=>{ctx.strokeStyle=color;ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(Math.round(x)+.5,Math.round(y)+.5);ctx.lineTo(Math.round(x2)+.5,Math.round(y2)+.5);ctx.stroke();};
  function circle(x,y,rad,color){ctx.fillStyle=color;ctx.beginPath();ctx.arc(Math.round(x),Math.round(y),rad,0,Math.PI*2);ctx.fill();}
  function input(){
    const held=(...k)=>k.some(x=>keys.has(x)),edge=(...k)=>k.some(x=>pressed.has(x));
    if((state.paused||state.map||!started)&&held('k'))chargeBlocked=true;
    const actions={left:held('arrowleft','a'),right:held('arrowright','d'),up:held('arrowup','w'),down:held('arrowdown','s'),fire:held('j','z'),charge:held('k')&&!chargeBlocked,jumpPressed:edge(' '),interactPressed:edge('e'),repeaterPressed:edge('q')&&started&&!state.map&&!state.paused,pausePressed:edge('p','escape'),mapPressed:edge('m'),recoverPressed:edge('r')};
    if(gamepad){
      padStatus=gamepad.poll({enabled:started,focused:!document.hidden&&document.activeElement===canvas,paused:state.paused,map:state.map});
      if(padStatus.cancelCharge){cancelInputCharge();actions.charge=false;}
      if(padStatus.inputLost&&lastInput==='gamepad'&&!padStatus.connected&&!state.paused){state.paused=true;cancelInputCharge();lastInput='keyboard';}
      if(padStatus.activity)lastInput='gamepad';
      for(const key of Object.keys(actions))actions[key]=actions[key]||!!padStatus.actions[key];
    }
    if(touch){const finger=touch.sample();for(const k of Object.keys(actions))actions[k]=actions[k]||!!finger[k];}
    return actions;
  }
  const gameKeys=new Set(['arrowleft','arrowright','arrowup','arrowdown','a','d','w','s','j','z','k',' ','e','q','p','escape','m','r']);
  canvas.addEventListener('keydown',e=>{
    const k=e.key.toLowerCase();
    if(state.paused&&!state.won&&(k==='enter'||k==='p'||k==='escape')){
      e.preventDefault();lastInput='keyboard';
      if(!e.repeat)resumeGame();
      return;
    }
    if(gameKeys.has(k)){
      e.preventDefault();lastInput='keyboard';
      if(k==='k'&&chargeBlocked){if(e.repeat)return;chargeBlocked=false;}
      if(!e.repeat&&!keys.has(k))pressed.add(k);keys.add(k);
    }
  });
  window.addEventListener('keyup',e=>{const k=e.key.toLowerCase();keys.delete(k);if(k==='k')chargeBlocked=false;});
  let soundtrackPreview=null;
  function stopSoundtrackPreview(){
    const player=soundtrackPreview;
    soundtrackPreview=null;
    if(player&&!player.paused)player.pause();
  }
  // Media play events do not bubble. Capture them to give the soundtrack and game one turn each.
  document.addEventListener('play',event=>{
    const player=event.target;
    if(!player?.matches?.('#soundtrack audio')||player.paused)return;
    if(player!==soundtrackPreview)stopSoundtrackPreview();
    soundtrackPreview=player;
    if(!state.paused){clearInput();state.paused=true;}
    syncMusic();
  },true);
  function releaseSoundtrackPreview(event){
    if(event.target===soundtrackPreview&&event.target.paused)soundtrackPreview=null;
  }
  document.addEventListener('pause',releaseSoundtrackPreview,true);
  document.addEventListener('ended',releaseSoundtrackPreview,true);
  function resumeGame(){
    stopSoundtrackPreview();
    const firstPlay=!started;
    cancelInputCharge();touch?.clear();if(gamepad)gamepad.invalidate();
    started=true;state.paused=false;state.map=false;focused=true;
    canvas.focus({preventScroll:true});canvas.closest('.game-shell').scrollIntoView({block:'center',behavior:'instant'});syncMusic();
    if(firstPlay){
      if(preferences.music&&!music?.enabled)applyAudioSetting('music',true);
      if(preferences.effects&&!audioEngine?.effectsEnabled)applyAudioSetting('effects',true);
    }
  }
  document.addEventListener('keydown',event=>{
    // Enter starts the title screen even before the canvas has received focus.
    if(started || !state.paused || event.defaultPrevented || event.repeat || event.key!=='Enter')return;
    if(event.target!==document.body && event.target!==document.documentElement)return;
    event.preventDefault();lastInput='keyboard';resumeGame();
  });
  canvas.addEventListener('pointerdown',event=>{if(event.pointerType==='touch')lastInput='touch';if(!started||state.paused||state.map)resumeGame();});
  canvas.addEventListener('blur',e=>{clearInput();const toolbarTarget=e.relatedTarget instanceof HTMLElement && e.relatedTarget.closest('.game-shell') && e.relatedTarget.matches('button,input,select');if(focused&&!state.won&&!toolbarTarget)state.paused=true;syncMusic();});
  window.addEventListener('blur',()=>{if(started){state.paused=true;clearInput();syncMusic();}});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){state.paused=true;clearInput();syncMusic();}});
  document.getElementById('pause').onclick=()=>{if(state.paused)resumeGame();else {clearInput();state.paused=true;canvas.focus({preventScroll:true});syncMusic();}};
  document.getElementById('restart').onclick=()=>{state=newRun();loadedSave=false;if(weaponFX)weaponFX.clear();if(audioEngine)audioEngine.clear();clearWorldFeedback();crossing=null;viewY=40;recoil=landing=shake=0;keys.clear();pressed.clear();saveProgress();resumeGame();};
  if(rehearsal!==null){
    document.getElementById('restart').textContent=rehearsal===8?'Restart gallery':'Restart span';
    document.getElementById('reset-info').textContent='Restarts this rehearsal at the west bank.';
  }

  const fullButton=document.getElementById('fullscreen'),shell=canvas.closest('.game-shell');
  function fullLabel(){fullButton.textContent=document.fullscreenElement===shell||shell.classList.contains('expanded-player')?'Exit fullscreen':'Fullscreen';}
  function expandShell(enabled){shell.classList.toggle('expanded-player',enabled);document.body.classList.toggle('player-expanded',enabled);fullLabel();}
  fullButton.onclick=async()=>{
    if(shell.classList.contains('expanded-player'))expandShell(false);
    else if(document.fullscreenElement)await document.exitFullscreen().catch(()=>{});
    else if(shell.requestFullscreen){try{await shell.requestFullscreen();}catch(_){expandShell(true);}}
    else expandShell(true);
    fullLabel();canvas.focus({preventScroll:true});
  };
  document.addEventListener('fullscreenchange',fullLabel);

  const recoverButton=document.getElementById('touch-recover');
  if(recoverButton)recoverButton.onclick=()=>{if(!started)return;clearInput();pressed.add('r');canvas.focus({preventScroll:true});};
  const interior=room=>typeof C.isInterior==='function'?C.isInterior(room):room===6||room===7||room===10;
  const renderViewY=room=>interior(room)?0:Math.round(viewY*2)/2;
  const roomCount=C.ROOM_COUNT||C.NAMES.length;
  function sceneFor(s){
    if(s.won)return 'victory';
    if(s.room===1&&!s.flags.drained)return 'flood';
    if(s.room===0)return 'harbor';
    if((s.room===5&&!s.flags.boss)||(s.room===9&&!s.flags.depotClear)||(s.room===13&&!s.flags.wardenClear))return 'boss';
    if(interior(s.room))return 'interior';
    if(s.room===17||s.room===18)return 'glasshouse';
    const zone=C.WORLD_ROOMS[s.room].zone;
    if(zone==='pumps')return 'pumpworks';
    if(zone==='depot')return 'depot';
    if(zone==='foundry')return 'foundry';
    if(zone==='yard')return 'switchyard';
    return zone==='canopy'?'canopy':'explore';
  }
  function syncMusic(){
    const scene=sceneFor(state),paused=!!(state.paused||state.map||document.hidden);
    if(!paused&&soundtrackPreview)stopSoundtrackPreview();
    if(scene!==lastMusicScene){if(music)music.setScene(scene);lastMusicScene=scene;}
    if(music?.setAlert)music.setAlert(scene==='foundry'&&state.enemies.some(e=>e.kind==='bellback'&&(e.phase==='tell'||e.phase==='rush')));
    if(paused!==lastMusicPaused){if(music)music.setPaused(paused);if(audioEngine)audioEngine.setPaused(paused);lastMusicPaused=paused;}
  }
  const audioButtons={music:document.getElementById('music'),effects:document.getElementById('sound')};
  const audioLabels={music:'Music',effects:'Effects'};
  function showAudioSetting(kind,enabled){
    const button=audioButtons[kind];if(!button)return;
    button.textContent=audioLabels[kind]+(enabled?' on':' off');button.setAttribute('aria-pressed',String(enabled));
  }
  async function applyAudioSetting(kind,enabled){
    const button=audioButtons[kind];if(!button||button.disabled)return;
    button.disabled=true;
    try{
      syncMusic();
      if(kind==='music'){
        if(!music)throw new Error('Music unavailable');
        if(enabled){if(audioEngine)await audioEngine.ensureContext();await music.start(sceneFor(state));}else music.stop();
      }else{
        if(!audioEngine)throw new Error('Effects unavailable');
        if(enabled)await audioEngine.enableEffects();else audioEngine.setEffectsEnabled(false);
      }
      preferences[kind]=kind==='music'?music.enabled:audioEngine.effectsEnabled;
      showAudioSetting(kind,preferences[kind]);savePreferences();
    }catch(_){
      preferences[kind]=false;showAudioSetting(kind,false);button.textContent=audioLabels[kind]+' unavailable';
    }finally{button.disabled=false;syncMusic();}
  }
  for(const [kind,button] of Object.entries(audioButtons)){
    if(!button)continue;
    showAudioSetting(kind,preferences[kind]);
    button.onclick=()=>{canvas.focus({preventScroll:true});return applyAudioSetting(kind,!preferences[kind]);};
  }
  const volumeSlider=document.getElementById('music-volume');
  if(volumeSlider){
    volumeSlider.value=String(preferences.volume);if(music)music.setVolume(preferences.volume/100);
    volumeSlider.oninput=()=>{preferences.volume=Number(volumeSlider.value);if(music)music.setVolume(preferences.volume/100);};
    volumeSlider.onchange=()=>{savePreferences();canvas.focus({preventScroll:true});};
  }
  function backdrop(s){
    if(E){E.drawBackground(ctx,s,{cameraY:renderViewY(s.room)});return;}
    const colors=({0:['#101f2a','#142f39'],1:['#102b32','#173e43'],2:['#142a30','#234148'],3:['#171f30','#263449'],4:['#20232d','#343f47'],5:['#171e31','#26344c'],8:['#1e2629','#333c39'],9:['#25272b','#423c37']})[s.room]||['#101f2a','#142f39'];
    r(0,24,384,192,colors[0]);
    if(background.complete&&background.naturalWidth>0){ctx.save();ctx.globalAlpha=s.room===1||s.room===2?.32:s.room>=8?.1:.2;ctx.drawImage(background,0,24,384,176);ctx.restore();r(0,24,384,176,'#10243133');}
    for(let i=0;i<9;i++){const x=(i*59+s.room*21)%410-15,h=44+(i*37)%70;r(x,184-h,25,h,colors[1]);r(x+4,180-h,17,6,'#1b3c43');for(let j=0;j<3;j++)r(x+8,190-h+j*23,3,9,'#1a4148');}
    const pumpX=s.room===1?256:245;
    if(s.room===1||s.room===2){circle(pumpX,115,62,'#1b3a43');circle(pumpX,115,52,'#102a34');circle(pumpX,115,39,'#21444b');circle(pumpX,115,32,'#142d36');for(let i=0;i<8;i++){const angle=i*Math.PI/4+s.t*(s.flags.drained?.12:.015);line(pumpX,115,pumpX+Math.cos(angle)*50,115+Math.sin(angle)*50,'#28515a');}}
    r(0,134,384,4,'#1c3c43');for(let x=0;x<384;x+=32){r(x,123,2,15,'#294952');line(x,124,x+32,124,'#294952');}
    for(let i=0;i<7;i++){const x=(i*71+s.room*17)%384;r(x,30,5,42+(i*19)%28,'#294148');r(x+1,30,1,40+(i*19)%28,'#3d5654');const y=75+(i*19)%28;r(x-2,y,10,3,'#a36c46');}
    for(let i=0;i<4&&s.room<8;i++){const x=18+i*96,len=16+(i*17)%40;for(let y=28;y<len+28;y+=4){r(x+Math.sin(y)*2,y,2,4,'#2a4d45');if(y%8===4)r(x-2,y,3,2,'#406553');}}
    for(let x=0;x<384;x+=16){r(x,24,16,5+(x*7)%13,'#0c1923');}
    for(let i=0;i<8;i++){const x=(i*47+s.t*(i%2?2:-1)+s.room*19)%384,y=44+(i*31)%126+Math.sin(s.t*.8+i)*3;r(x,y,1,1,s.room>=8?'#75664d':'#416b62');}
    r(0,184,384,32,'#0b1820');
  }
  function tile(b,s){
    if(E){E.drawSolid(ctx,b,s);return;}
    const metal=!!b.metal;
    // Continuous pale material edges identify collision surfaces against the quiet background.
    r(b.x,b.y,b.w,b.h,metal?'#3b4d49':'#263e40');r(b.x,b.y,b.w,2,metal?'#b0b29a':'#87a18a');
    if(b.h>3)r(b.x,b.y+2,b.w,2,metal?'#68796a':'#47675b');
    r(b.x,b.y+Math.max(4,b.h-2),b.w,2,'#0c2029');
    for(let x=b.x+24;x<b.x+b.w-1;x+=32){r(x,b.y+5,1,Math.max(1,b.h-7),'#172c32');if(b.h>12)r(x-2,b.y+7,1,2,'#62786a');}
    if(metal&&b.h>30){r(b.x+2,b.y+4,2,b.h-8,'#759386');for(let y=b.y+8;y<b.y+b.h-5;y+=24){r(b.x+5,y,Math.min(7,b.w-6),3,'#b57c48');r(b.x+5,y+3,3,3,'#1c3135');}}
  }
  function rover(p,magnet,parked=false){
    if(S)S.drawRover(ctx,p,{time:state.t,magnet,parked,wheelTravel,recoil:parked?0:recoil,landing:parked?0:landing,charge:parked?0:(state.charge||0)/(C.chargeTime?C.chargeTime(state):.6)*.6});
    else {r(p.x,p.y+5,p.w,11,palette.ochre);r(p.x+4,p.y+1,15,8,palette.teal);}
  }
  function pilot(p,vault){if(S)S.drawPilot(ctx,p,{time:state.t,vault,recoil,strideTravel});else r(p.x,p.y,p.w,p.h,palette.mint);}
  // The Bellback carries a cracked bronze bell as a carapace. Cache the inked
  // shell once; legs, listening vanes and head move independently underneath.
  let bellShell;
  function shellSprite(){
    if(bellShell)return bellShell;
    bellShell=document.createElement('canvas');bellShell.width=48;bellShell.height=32;
    const d=bellShell.getContext('2d');
    const paint=(x,y,w,h,color)=>{d.fillStyle=color;d.fillRect(x,y,w,h);};
    const bronze=['#302d38','#504044','#705044','#946046','#b5794f','#ce955f','#e3b47c','#f0d2a3'];
    // Scan lines follow the cast dome. Its stepped highlights and engraved rim are drawn at display resolution.
    for(let y=2;y<=24;y++){
      const section=Math.sqrt(Math.max(0,1-((24-y)/23)**2));
      const left=Math.round(23-21*section),right=Math.round(23+20*section);
      for(let x=left;x<=right;x++){
        const u=(x-left)/Math.max(1,right-left),crown=(24-y)/22;
        let tone=Math.round(2.8+2.35*Math.cos((u-.34)*Math.PI*1.65)+crown*.6);
        if(x===left||x===right)tone=x===left?3:0;
        if(y===22||y===23)tone-=1;
        paint(x,y,1,1,bronze[Math.max(0,Math.min(7,tone))]);
      }
    }
    paint(19,1,8,2,'#59473e');paint(20,1,5,1,'#e6c897');paint(22,0,3,1,'#9c8371');
    // Fluting catches a narrow edge light on either side of each duller rib.
    for(let y=5;y<21;y++){
      const v=(y-5)/16;
      for(const rib of [-1.15,-.55,.68,1.25]){
        const x=Math.round(23+rib*(6+8*Math.sqrt(v)));
        paint(x,y,1,1,rib<0?'#c39161':'#8d634f');paint(x+1,y,1,1,rib<0?'#d7a46f':'#ac7d57');
      }
    }
    for(const [x,y] of [[23,5],[22,6],[22,7],[21,8],[22,9],[22,10],[23,11],[22,12],[21,13],[21,14],[20,15],[20,16],[21,17],[21,18],[22,19],[22,20],[23,21],[23,22]]){
      paint(x,y,1,1,'#3f4e4d');paint(x+1,y,1,1,'#7a9781');
    }
    for(const [x,y,w,h,color] of [[2,23,42,2,'#66483b'],[1,24,44,2,'#a87551'],[2,24,29,1,'#e7bb81'],[0,26,46,2,'#674a42'],[2,28,42,1,'#a07b59'],[4,29,37,1,'#46383b'],[6,30,30,1,'#26353b']])paint(x,y,w,h,color);
    for(let x=5;x<42;x+=7){paint(x,26,2,1,'#b29365');paint(x+1,27,1,1,'#334e51');}
    return bellShell;
  }
  function bellback(e){
    const face=e.face<0?-1:1,tell=e.phase==='tell',rush=e.phase==='rush',stun=e.phase==='stun';
    const tick=Math.floor(state.t*(rush?17:4)),load=tell||stun?2:0;
    const swing=rush?1+(tick%2):0;
    ctx.save();ctx.translate(Math.round(e.x)+(face<0?e.w:0),Math.round(e.y));ctx.scale(face,e.h/24);
    if(rush){
      for(let i=0;i<3;i++)r(-4-i*3-(tick+i)%3,19+(i%2)*2,4-i,1,'#b49673');
    }
    for(let i=0;i<3;i++){
      const x=5+i*8,dx=rush?((tick+i)%3-1)*3:stun?-2:0;
      line(x,15,x-2,19+load,'#263037');line(x+1,15,x-1,19+load,'#809289');
      line(x-2,19+load,x+dx-3,22,'#bd9f7b');
      r(x+dx-4,22,5,2,'#26373a');r(x+dx-4,22,2,1,'#a9ae97');
    }
    r(6,12+load,20,6,'#222829');r(9,17+load,14,2,'#678079');
    ctx.drawImage(shellSprite(),1,1+load+(rush?tick%2:0),24,16);
    // A visor and tapered hammer snout point along the locked charge.
    const headX=stun?19:tell?21:23+swing,headY=rush?15:tell?14:12+load;
    r(headX-3,headY+2,11,7,'#232a30');r(headX-1,headY,6,7,'#80918b');
    r(headX,headY+1,5,4,'#437576');r(headX+3,headY+3,5,3,'#907956');
    r(headX+2,headY+1,3,2,stun?'#456567':tell?'#ffec9b':'#adfff0');
    r(headX+7,headY+3,3,1,'#e9c58d');r(headX+7,headY+6,2,1,'#ae9780');
    for(let i=0;i<3;i++)r(9+i*3,15+load+(rush?tick%2:0),1,2,stun?'#547670':'#8eb5a2');
    const vaneY=stun?12:tell?0:4+Math.floor(tick/2)%2;
    line(18,11+load,20,vaneY+1,'#b08e69');r(18,vaneY,3,2,'#7da097');
    line(20,12+load,24,vaneY+3,'#745741');line(21,10+load,25,vaneY+2,'#d9b481');
    r(23,vaneY+1,5,2,'#6a8c83');r(24,vaneY,3,2,tell?'#ffde86':'#a9c2aa');
    if(tell){
      const offset=Math.floor(e.phaseTime*9)%4;
      for(let i=0;i<2;i++){const x=28+i*4+offset;line(x,-2+i,x+2,0+i,'#ffd993');line(x+2,0+i,x,2+i,'#ffd993');}
    }
    if(stun){
      r(8+(tick%3)*3,-1,2,1,'#eed8a5');r(18-(tick%3)*2,-3,1,2,'#a8d4bd');
    }
    ctx.restore();
  }
  function enemy(e){
    if(e.kind==='bellback'){bellback(e);return;}
    if(e.kind==='skimmer'&&e.phase==='tell'){
      const x=(e.targetX??e.x)+e.w/2, progress=Math.min(1,Math.max(0,(e.t%3.6-1.8)/.65));
      const gap=motionPreference?.matches?6:12-7*progress;
      for(let y=e.y+e.h+4;y<C.FLOOR-8;y+=9)r(x,y,1,2,'#aa8567');
      for(const side of [-1,1]){
        const tip=x+side*gap;
        line(tip+side*4,C.FLOOR-7,tip,C.FLOOR-4,'#f1bf81');
        r(tip-1,C.FLOOR-4,3,1,'#ffe2a1');
      }
    }
    if(e.kind==='crusher'&&e.phase==='tell'){
      const nose=e.face>0?e.x+e.w:e.x;
      for(let i=0;i<3;i++){
        const x=nose+e.face*(8+i*7);
        line(x-e.face*3,C.FLOOR-7,x,C.FLOOR-5,'#e1a471');
        line(x,C.FLOOR-5,x-e.face*3,C.FLOOR-3,'#d69165');
      }
    }
    if(S)S.drawEnemy(ctx,e,{time:state.t});else r(e.x,e.y,e.w,e.h,palette.pink);
    if(e.stunUntil>state.t)stunSparks(e,state.t);
    if(e.kind==='boss'&&e.relay)receiverLamp(e.x+e.w/2,e.y+4,e.fireTell,true);
  }

  function beacon(x, y, active) {
    const lamp = active ? '#a4ead3' : '#e1a76b';
    r(x-6,y+35,15,3,'#162328');r(x-4,y+33,12,2,'#737d73');
    r(x-1,y+6,6,27,'#23353e');r(x,y+7,2,26,'#879489');
    for(let v=12;v<32;v+=7)r(x,y+v,4,1,'#445457');
    r(x-6,y-5,17,13,'#14232c');r(x-4,y-6,13,1,'#aeb6a2');
    r(x-6,y-4,17,2,'#78847b');r(x-5,y+5,15,2,'#394c51');
    r(x-4,y-1,12,5,'#26444a');r(x-3,y,7,2,lamp);r(x+6,y,1,3,lamp);
    if(active) {
      const sweep = Math.floor(state.t*4)%9;
      r(x-3+sweep,y-1,2,2,'#e0f7d9');
    }
    text('BEACON',x-11,y-14,active?palette.mint:'#c6ab87',6);
  }
  // Signal chips broadcast from their aerial. A repair cell carries a cross that
  // loses one lit bar at a time during its final three seconds on the ground.
  function drawCollectibles(s){
    if(!S)return;
    for(const signal of C.SIGNALS){
      if(signal.room!==s.room||s.signals.includes(signal.id))continue;
      const x=signal.x+signal.w/2,y=signal.y+1;
      const phase=motionPreference?.matches ? .28 : (s.t*.7+signal.x*.03)%1;
      ctx.save();ctx.globalAlpha=.65*(1-phase);
      for(const side of [-1,1]){
        const offset=side*(5+phase*5);
        line(x+offset-side*2,y-3,x+offset,y-1,'#a4dfd7');
        line(x+offset,y-1,x+offset-side,y+2,'#86c4c2');
      }
      ctx.restore();S.drawSignal(ctx,signal,s.t);
    }
    for(const item of s.pickups){
      if(item.room!==undefined&&item.room!==s.room)continue;
      const x=item.x+item.w/2,y=item.y-6;
      r(x-2,y,5,1,'#bbdbae');r(x,y-2,1,5,'#d2edc5');
      if(item.life<3){
        for(let i=0;i<3;i++)r(x-4+i*3,item.y+item.h+1,2,1,i<Math.ceil(item.life)?'#e5be81':'#4c5654');
      }
      S.drawPickup(ctx,item,s.t);
    }
  }
  const routeSigns=new Map();
  function arrow(s,label,x,y,color=palette.mint){
    const key=label+color;
    let sign=routeSigns.get(key);
    if(!sign){
      const west=label.startsWith('<'),name=label.replace(/[<>]/g,'').trim();
      const plate=document.createElement('canvas'),d=plate.getContext('2d');
      d.font='600 11px Consolas, "Courier New", monospace';
      plate.width=Math.ceil(d.measureText(name).width)+26;plate.height=20;
      const w=plate.width,h=plate.height;
      const enamel=d.createLinearGradient(0,2,0,h);
      enamel.addColorStop(0,'#304b50');enamel.addColorStop(.52,'#233a40');enamel.addColorStop(1,'#192e35');
      d.fillStyle='#142329';d.fillRect(1,2,w-2,h-2);
      d.fillStyle=enamel;d.fillRect(1,2,w-3,h-4);
      d.fillStyle='#72837e';d.fillRect(2,1,w-5,1);
      d.fillStyle='#4e6465';d.fillRect(1,3,1,h-7);d.fillRect(3,h-3,w-7,1);
      d.fillStyle=color;d.font='600 11px Consolas, "Courier New", monospace';d.textBaseline='middle';
      d.fillText(name,west?16:6,h/2+.5);
      const a=west?8:w-9,dir=west?-1:1;
      d.beginPath();d.moveTo(a+dir*4,10);d.lineTo(a-dir,6);d.lineTo(a-dir,9);
      d.lineTo(a-dir*5,9);d.lineTo(a-dir*5,11);d.lineTo(a-dir,11);d.lineTo(a-dir,14);d.closePath();d.fill();
      d.fillStyle='#a2a48d';d.fillRect(3,3,1,1);d.fillRect(w-5,h-6,1,1);
      sign=plate;routeSigns.set(key,sign);
    }
    const w=sign.width/2,left=Math.max(2,Math.min(C.W-w-2,x-2));
    const post=left+w/2,top=y-2,bottom=top+sign.height/2;
    const ground=C.solids(s).filter(b=>post>=b.x&&post<=b.x+b.w&&b.y>=bottom-1).reduce((v,b)=>Math.min(v,b.y),C.FLOOR);
    if(ground>=bottom){
      ctx.fillStyle='#293c40';ctx.fillRect(post-1,bottom,2.5,ground-bottom);
      ctx.fillStyle='#707970';ctx.fillRect(post-1,bottom,.65,ground-bottom);
      if(ground-bottom>3){ctx.fillStyle='#56625d';ctx.fillRect(post-2.5,ground-1.5,5,1.5);}
    }
    ctx.drawImage(sign,left,top,w,sign.height/2);
  }
  function showingActions(s){
    return s===state&&started&&!crossing&&!s.paused&&!s.map&&!s.won;
  }
  function canUseDevice(s,mode,box,radius){
    return showingActions(s)&&s.mode===mode&&(mode!=='rover'||s.p.grounded)&&
      C.near(s.p,box,radius)&&!C.entranceAt(s);
  }
  function instrumentPanel(b,label,online){
    // A meter and lever on a pedestal distinguish controls from a traversable hatch.
    const x=b.x+Math.round(b.w/2)-9,y=b.y+b.h-26,light=online?palette.mint:palette.ochre;
    r(x+7,y+13,5,12,'#52625f');r(x+4,y+24,11,2,'#738079');
    r(x,y,18,15,'#374a4e');r(x,y,18,2,'#92a39b');r(x+2,y+3,10,6,'#152d34');
    for(let i=0;i<3;i++)r(x+3+i*3,y+7-i,2,1+i,light);
    r(x+13,y+5,3,7,'#1d3035');r(x+13,online?y+5:y+9,4,2,light);
    text(label,x-4,y-8,light,6);
  }
  function serviceHatch(b,label,open=true){
    const x=b.x,y=b.y,w=b.w,h=b.h;
    // A recessed watertight door: its handle, sill and work light belong to the usable opening.
    r(x,y+h-3,w,3,'#162a31');
    r(x+1,y+3,w-2,h-4,'#819089');r(x+4,y+1,w-8,3,'#657b78');
    r(x+3,y+5,w-6,h-7,'#192f35');r(x+5,y+7,w-10,h-11,'#355155');
    r(x+6,y+8,w-12,1,'#627977');r(x+5,y+h-7,w-10,2,'#243b41');
    r(x+7,y+3,w-14,2,open?'#a3d9c4':'#c08b5b');r(x+8,y+3,w-16,1,open?'#e2f3ce':'#efba7c');
    r(x+7,y+10,3,5,'#18363e');r(x+7,y+10,3,1,'#769da0');
    r(x+w-9,y+12,4,2,'#daaa63');r(x+w-7,y+13,2,3,'#a37f53');
    for(const side of [2,w-4]){r(x+side,y+6,2,1,'#adbaab');r(x+side,y+h-5,2,1,'#536967');}
    r(x+2,y+h-2,w-4,1,'#9ca895');
    if(!open)r(x+4,y+12,w-8,3,'#b48663');
    text(label,x-1,y-8,open?palette.mint:palette.ochre,6);
  }
  function receiverLamp(x,y,lit,awake){
    r(x-4,y-3,9,7,'#101b27');
    r(x-3,y-2,7,5,awake?'#477872':'#364950');
    r(x-2,y-1,5,3,lit?'#ffefad':awake?palette.mint:'#607075');
    if(lit){
      r(x-1,y-1,3,2,'#fffbea');
      r(x-7,y-1,2,2,palette.ochre);r(x+6,y-1,2,2,palette.ochre);
    }
  }
  function dockReceiver(s){
    const radio=C.DOCK_RECEIVER,grate=C.DOCK_GRATE,cabinet=C.DOCK_RECORDER;
    const online=s.flags.drained,answered=s.flags.dockAnswered;
    const first=s.receiver.dockFlash>0,second=s.receiver.grateFlash>0;
    // Both ends sit on the same conduit. Each illuminates only on its own reply.
    const wire=answered?'#66958c':'#465958';
    line(radio.x+6,radio.y+6,grate.x+3,radio.y+6,wire);
    line(grate.x+3,radio.y+6,grate.x+3,grate.y,wire);
    r(radio.x,radio.y,radio.w,radio.h,'#0d2028');
    r(radio.x+1,radio.y+1,radio.w-2,radio.h-2,'#586c69');
    receiverLamp(radio.x+6,radio.y+5,first,online);
    for(let i=0;i<3;i++)r(radio.x+3,radio.y+10+i*2,6,1,'#263d40');
    r(grate.x-2,grate.y-2,grate.w+4,grate.h+2,'#697e75');
    r(grate.x,grate.y,grate.w,grate.h,'#10282d');
    for(let y=grate.y+4;y<grate.y+grate.h;y+=4)r(grate.x,y,grate.w,1,answered?'#78988b':'#485e60');
    receiverLamp(grate.x+3,grate.y-3,second,answered);
    if(answered||s.flags.dockRecorder){
      r(cabinet.x,cabinet.y,cabinet.w,cabinet.h,'#293b40');
      r(cabinet.x+1,cabinet.y+1,cabinet.w-2,8,'#546e68');
      for(const offset of [4,10])circle(cabinet.x+offset,cabinet.y+5,2,s.flags.dockRecorder?'#687b75':'#edce89');
      if(s===state&&s.mode==='pilot'&&s.p.x>=336&&s.p.y+s.p.h>160){
        const atTape=showingActions(s)&&answered&&!s.flags.dockRecorder&&s.p.x+s.p.w/2>=352;
        text(s.flags.dockRecorder?'TAPE TAKEN':atTape?'TAPE [E]':'TAPE',cabinet.x-5,cabinet.y-9,palette.mint,6);
      }
    }
  }
  function crownRelay(e){
    const relay=e.relay,cx=relay.x+relay.w/2,cy=relay.y+relay.h/2;
    const lamp=e.fireTell||e.relayOpen,wire=lamp?'#82b8a4':'#506d70';
    // The moving contact carries the Guardian's answering signal over the deck.
    r(136,relay.y-8,99,4,'#273e48');r(136,relay.y-8,99,1,'#74968b');
    for(let x=137;x<235;x+=12)r(x,relay.y-7,2,2,'#8b9274');
    line(235,relay.y-7,e.x+e.w/2,relay.y-7,wire);
    line(e.x+e.w/2,relay.y-7,e.x+e.w/2,e.y+4,wire);
    r(cx-4,relay.y-6,8,7,wire);
    r(relay.x-1,relay.y+1,relay.w+2,relay.h-2,'#0b1925');
    r(relay.x+1,relay.y-1,relay.w-2,relay.h+2,'#0b1925');
    r(relay.x,relay.y+1,relay.w,relay.h-2,'#3f5658');
    r(relay.x+2,relay.y,relay.w-4,2,'#87988c');
    if(e.relayOpen){
      r(relay.x+3,relay.y+2,relay.w-6,relay.h-4,'#173a42');
      const bright=Math.floor(e.t*8)%2?'#e6fff1':'#b6f6df';
      for(let i=-2;i<=2;i++){
        const height=10-Math.abs(i)*2;
        r(cx+3*i-1,cy-height/2,2,height,i%2?palette.mint:bright);
      }
      for(const side of [-1,1]){
        const edge=cx+side*(relay.w/2+2);
        r(edge-2,relay.y+1,4,relay.h-2,'#8b6f4b');
        r(edge-1,relay.y+2,1,relay.h-5,'#ebc085');
      }
    }else{
      for(const side of [-1,1]){
        const x=cx+side*9-3;
        r(x,relay.y+2,6,relay.h-4,'#78877b');
        for(let y=relay.y+4;y<relay.y+relay.h-3;y+=4)r(x+1,y,4,1,'#455b58');
      }
      receiverLamp(cx,cy,e.fireTell,true);
    }
    if(e.returnTell){
      for(let x=8;x<78;x+=11){
        r(x,105,5,1,palette.ochre);r(x+3,104,1,3,palette.ochre);
      }
    }
    if(e.sweep){
      const b=e.sweep,high=!!b.high,dir=high?1:-1;
      const front=dir>0?b.x+b.w-1:b.x+1,mid=b.y+b.h/2;
      const color=high?'#8cd8ea':'#ec9b52',bright=high?'#cef5f4':'#ffe2a0';
      const phase=motionPreference?.matches?0:e.t*13;
      // The advancing edge and both tails span the collision height. The
      // open fork leaves the scene visible through this travelling discharge.
      ctx.save();ctx.translate(front,mid);ctx.scale(dir,1);
      for(const side of [-1,1]){
        const edge=side*(b.h/2-1),kink=side*Math.sin(phase+side)*2;
        ctx.strokeStyle=color;ctx.lineWidth=2;ctx.beginPath();
        ctx.moveTo(0,0);ctx.lineTo(-3,edge*.55);ctx.lineTo(-8,edge*.65);
        ctx.lineTo(-6,edge);ctx.lineTo(-13,edge*.84+kink);ctx.lineTo(-b.w+1,edge*.96);ctx.stroke();
        line(0,0,-3,edge*.55,bright);line(-3,edge*.55,-8,edge*.65,bright);
        line(-10,edge*.81,-14,edge*.34+kink,color);
      }
      const tail=Math.sin(phase)*b.h*.16;
      line(-2,0,-9,tail,color);line(-9,tail,-12,tail-2,color);line(-12,tail-2,-18,tail+1,color);
      circle(-1,0,1.5,bright);ctx.restore();
    }
  }
  function stunSparks(actor,time){
    const x=actor.x+actor.w/2,y=actor.y-4;
    const offset=Math.floor(time*8)%2;
    for(const sign of [-1,1]){
      const px=x+sign*(actor.w/2+2+offset);
      line(px,y,px+sign*2,y+2,'#e5f9ae');
      line(px+sign*2,y+2,px,y+4,'#9bf1e4');
    }
  }
  function approachPuddle(s){
    const {left,right,warning}=C.APPROACH_PUDDLE,y=C.FLOOR;
    // The ribbed drain remains on the return trip after the water has receded.
    r(left-2,y, right-left+4,5,'#1d363d');
    for(let x=left+3;x<right-1;x+=8)r(x,y+1,2,3,'#738279');
    if(s.flags.drained)return;

    // This shallow pool is conductive only inside these two grated ends.
    // Reflections stay inside that same interval as the electrical warning.
    ctx.save();
    ctx.beginPath();ctx.rect(left,y-5,right-left,12);ctx.clip();
    ctx.beginPath();ctx.ellipse((left+right)/2,y+1,(right-left)/2,5,0,0,Math.PI*2);
    ctx.fillStyle='#174551';ctx.fill();ctx.clip();
    for(let i=0;i<13;i++){
      const x=left+(i*19)%(right-left),level=y+1+(i%3);
      const sway=Math.round(Math.sin(s.t*1.9+i)*2);
      r(x+sway,level,3+(i%5),1,i%4===0?'#bc946a':'#518d92');
    }
    for(let x=left;x<right;x+=13){
      const crest=y-3+Math.round(Math.sin(s.t*2.2+x*.065));
      r(x,crest,13,1,'#8ecac4');
      r(x+2,crest+1,5,1,'#407b87');
    }
    ctx.restore();
    for(const lip of [left-2,right]) {
      r(lip,y-3,2,7,'#172c31');r(lip,y-3,2,1,'#b3ad8b');
    }
    if(!s.puddle)return;
    const pool=s.puddle;
    if(pool.age<warning){
      const spread=pool.age/warning*Math.max(pool.x-left,right-pool.x);
      const edgeL=Math.max(left,pool.x-spread),edgeR=Math.min(right,pool.x+spread);
      for(const edge of [edgeL,edgeR]){
        const sign=edge===edgeL?-1:1;
        line(edge-sign*4,y-1,edge-sign*2,y-3,'#91d6c4');
        line(edge-sign*2,y-3,edge,y-2,'#ceebc3');line(edge,y-2,edge+sign,y-5,'#e3e9b5');
      }
    }else{
      const phase=motionPreference?.matches?0:pool.age*15;
      let px=left,py=y-1;
      for(let x=left+4;x<=right+3;x+=4){
        const nx=Math.min(x,right),ny=y-2+Math.round(Math.sin(x*1.3+phase)*2);
        line(px,py,nx,ny,'#c8f2d6');
        if((x-left)%16===8){
          const peak=ny-4-Math.round(2*Math.sin(x+phase));
          line(nx,ny,nx-2,peak+2,'#9ce9dc');line(nx-2,peak+2,nx+1,peak,'#edf7c1');
        }
        px=nx;py=ny;
      }
    }
  }
  // Railway equipment uses the same amber tally lamp in the booth and out on the line.
  function dispatchDoor(b,label,open){
    const x=b.x,y=b.y,w=b.w,h=b.h;
    r(x+1,y,w-2,h,'#15262c');r(x,y+3,3,h-3,'#61685f');r(x+w-3,y+3,3,h-3,'#808172');
    r(x+2,y+1,w-4,3,'#99917a');r(x+4,y+4,w-8,h-4,open?'#24383c':'#48464a');
    for(let i=8;i<h-3;i+=5)r(x+5,y+i,w-10,1,open?'#465454':'#826f59');
    r(x+4,y-4,10,4,'#272d30');r(x+5,y-3,8,2,open?'#87d6c2':'#db9b62');
    text(label,x-3,y-13,open?palette.mint:palette.ochre,6);
  }
  const liftStops=new Map();
  for(const link of C.ROOM_LINKS){
    if(link.style!=='lift'||link.kind==='drop')continue;
    for(const [from,to] of [[link.a,link.b],[link.b,link.a]]){
      const stops=liftStops.get(from)||[];
      stops.push({to,color:C.ZONES[C.WORLD_ROOMS[link.b].zone].color});
      liftStops.set(from,stops);
    }
  }
  function drawLiftStops(s){
    for(const {to,color} of liftStops.get(s.room)||[]){
      const point=C.exitPoint(s.room,to),cx=Math.round(point.x),deck=Math.round(point.y)+13;
      const open=C.passageOpen(s,s.room,to),down=C.passage(s.room,to).dy>0;
      const label=(down?'DOWN ':'UP ')+C.NAMES[to]+(open?'':' / OFFLINE');
      const paint=open?color:'#c08c72';
      // Matching guide rails and a directional lamp remain visible behind the rover.
      r(cx-15,deck-38,30,3,'#33494d');r(cx-12,deck-39,24,2,'#7c8e87');
      for(const dx of [-12,10]){
        r(cx+dx,deck-36,3,35,'#485b5c');r(cx+dx,deck-35,1,34,'#8b9a8d');
        for(let y=deck-28;y<deck;y+=9)r(cx+dx-1,y,5,2,'#5d7470');
      }
      r(cx-16,deck-3,32,3,'#6e8079');r(cx-14,deck-2,28,1,color);
      r(cx-5,deck-35,10,9,'#183139');
      for(let i=0;i<3;i++)r(cx-1-i,deck-33+(down?2-i:i),2+i*2,1,paint);
      const width=Math.ceil(controlText(label).length*3.6)+6;
      const x=Math.max(2,Math.min(C.W-width-2,cx-Math.round(width/2)));
      r(x,deck-50,width,9,'#182b2ee8');r(x,deck-50,2,8,paint);
      text(label,x+4,deck-49,paint,6);
    }
  }
  function crossingSign(s,cx){
    const strip=C.ROUTE_STRIPS.find(rooms=>rooms.includes(s.room)),index=strip.indexOf(s.room);
    if(index<1||index+1>=strip.length)return;
    const y=C.FLOOR-37;
    r(cx-1,y+6,3,31,'#485957');r(cx,y+6,1,31,'#8d9989');
    for(const [row,dir] of [-1,1].entries()){
      const zone=C.ZONES[C.WORLD_ROOMS[strip[index+dir]].zone];
      const name=zone.name.toUpperCase();
      const label=dir<0?'< '+name:name+' >';
      const width=Math.ceil(label.length*3.6)+8;
      const left=Math.round(cx-width/2),top=y+row*10;
      r(left,top,width,9,'#203639');r(left,top,width,1,'#75847b');
      r(dir<0?left:left+width-2,top+1,2,7,zone.color);
      text(label,left+4,top+2,zone.color,6);
    }
  }
  function radioBox(x,y,lit,raised=false){
    const tipY=y-(raised?18:8);
    line(x+3,y-2,x,tipY,'#b4c6bd');r(x-1,tipY-1,3,2,lit?'#fff1b2':'#ceb485');
    r(x-5,y-3,11,7,'#101d28');r(x-4,y-2,9,4,'#a08866');
    r(x-2,y-2,5,4,'#334a4b');r(x-1,y-1,3,2,lit?'#fff1b2':'#9ab9a6');
    r(x-4,y+3,2,1,'#788981');r(x+3,y+3,2,1,'#788981');
  }
  function repeaterDevice(s){
    const device=s.repeater;
    if(!device)return;
    const x=device.x,y=device.y;
    radioBox(x,y,device.flash>0,true);
    if(device.flash>0){
      const spread=8+Math.round(7*(1-Math.min(1,device.flash/.16)));
      for(const side of [-1,1]){
        line(x+side*(spread-2),y-22,x+side*spread,y-20,'#f0d286');
        r(x+side*spread,y-19,1,4,'#f0d286');
        line(x+side*spread,y-15,x+side*(spread-2),y-13,'#f0d286');
      }
    }
  }
  function dispatchBooth(s){
    interiorFloor(s);
    const b=C.YARD.rack,cx=b.x+b.w/2;
    if(!s.flags.repeater)radioBox(cx,b.y+b.h/2-3,true);
    const rackLabel=s.flags.repeater?'CRADLE EMPTY':canUseDevice(s,'vault',b,30)?'TAKE REPEATER [E]':'REPEATER';
    text(rackLabel,b.x-13,b.y-11,s.flags.repeater?'#acb6a6':palette.ochre,6);
    interiorDoor(C.DOOR,'THROAT',true);
  }
  function kilnEquipment(s){
    const a=C.YARD.emitter,c=C.YARD.coupler,arc=s.arc;
    const x=a.x,y=a.y;
    const aiming=arc&&arc.phase==='tell';
    const tx=arc&&Number.isFinite(arc.targetX)?arc.targetX:c.x+c.w+13;
    const ty=arc&&Number.isFinite(arc.targetY)?arc.targetY:C.FLOOR-8;
    const angle=Math.atan2(ty-y,tx-x),vx=Math.cos(angle),vy=Math.sin(angle);
    const broken=s.flags.yardCoupler;
    // Segmented ceramic insulators, with their arm fixed to the bolt origin.
    line(x,y-18,x,y,'#617477');r(x-7,y-20,14,3,'#747c74');
    for(let i=0;i<3;i++)r(x-5+i,y-15+i*4,11-2*i,2,'#c6b69a');
    const bx=x-7*vx,by=y-7*vy;
    circle(bx,by,6,'#192c35');circle(bx,by,4,'#766c5e');
    line(bx,by,x,y,aiming?'#ffe1a6':'#b59570');
    r(x-2,y-1,4,3,broken?'#536665':aiming?'#ffeac1':'#c38760');
    if(aiming&&!broken){
      // The reticle contracts when the clamp commits to a direction.
      const spread=arc.locked?4:8,ink=arc.lured?'#b0f0dc':'#ffd5a3';
      ctx.save();ctx.setLineDash(arc.locked?[4,3]:[2,5]);ctx.lineDashOffset=-Math.floor(s.t*13)%7;
      line(x+2*vx,y+2*vy,tx,ty,arc.lured?'#75c8b9':'#d49269');ctx.restore();
      for(const side of [-1,1]){
        line(tx+side*spread,ty-3,tx+side*spread,ty+3,ink);
        line(tx+side*spread,ty-3,tx+side*(spread-2),ty-(arc.lured?5:3),ink);
        line(tx+side*spread,ty+3,tx+side*(spread-2),ty+(arc.lured?5:3),ink);
      }
    }
    for(const shot of s.shots){
      if(!shot.arc)continue;
      const sx=shot.x+shot.w/2,sy=shot.y+shot.h/2;
      const speed=Math.hypot(shot.vx,shot.vy),ux=shot.vx/speed,uy=shot.vy/speed;
      const length=Math.min(15,Math.hypot(sx-x,sy-y));
      line(sx,sy,sx-ux*length,sy-uy*length,shot.lured?'#76d5c7':'#f9b86e');
      line(sx,sy+1,sx-ux*length*.6,sy-uy*length*.6+1,'#fff1b6');
    }
    // The built-in test bay is floor paint. Its silhouette matches the portable receiver.
    const bayX=c.x+c.w+12;
    for(let i=0;i<3;i++)r(bayX-12+i*9,C.FLOOR-2,5,1,'#bda570');
    r(c.x-2,c.y-2,c.w+4,c.h+4,'#273439');
    r(c.x,c.y,c.w,3,'#a18d6c');r(c.x,c.y+c.h-3,c.w,3,'#a18d6c');
    const mid=c.x+c.w/2;
    if(!broken){
      r(mid-3,c.y+3,6,c.h-6,'#a7bac0');r(mid-1,c.y+4,2,c.h-8,'#fae19b');
      for(let i=0;i<3;i++)r(mid-4,c.y+5+3*i,8,1,'#b77d49');
    }else{
      line(mid-1,c.y+3,mid+2,c.y+6,'#cdc79c');
      line(mid+2,c.y+c.h-4,mid-2,c.y+c.h-8,'#685958');
    }
    line(c.x+c.w,c.y+1,344,c.y+1,broken?'#699b8f':'#756454');
    receiverLamp(344,c.y,broken,broken);
  }
  function switchyard(s){
    const yard=C.YARD;
    if(s.room===20){
      beacon(42,146,s.checkpoint===20);
      dispatchDoor(yard.hatch,'DISPATCH',true);
      arrow(s,'VIADUCT >',322,170);
    }else if(s.room===22){
      arrow(s,'< THROAT',6,171);arrow(s,'KILN >',339,171);
    }else if(s.room===23){
      kilnEquipment(s);
    }else if(s.room===24){
      beacon(42,146,s.checkpoint===24);
      for(const x of [yard.gap.x-5,yard.gap.x+yard.gap.w+3]){
        r(x,172,2,12,'#6d7167');r(x-1,171,4,2,'#dcc080');
      }
    }else if(s.room===25){
      const b=yard.exchange,live=s.flags.yardPower;
      r(b.x,b.y,b.w,b.h,'#25353b');r(b.x+2,b.y+2,b.w-4,b.h-3,'#63706b');
      r(b.x+4,b.y+4,b.w-8,8,'#263d40');
      receiverLamp(b.x+b.w/2,b.y+8,false,live);
      const pivotX=b.x+b.w/2,pivotY=b.y+b.h-7,endX=pivotX+(live?6:-6);
      line(pivotX,pivotY,endX,pivotY-6,'#cdbf93');r(endX-2,pivotY-7,5,3,live?palette.mint:palette.ochre);
      const label=live?'LINE LIVE':!s.flags.yardCoupler?'LINE OFFLINE':canUseDevice(s,'rover',b,35)?'POWER [E]':'POWER LEVER';
      text(label,b.x-5,b.y-10,live?palette.mint:palette.ochre,6);
    }
  }
  function foundryGong(s){
    const b=C.SOUNDING.bell,ring=Math.max(0,s.bellFlash||0),cx=Math.round(b.x+b.w/2),cy=Math.round(b.y+b.h/2);
    const sway=Math.round(3*ring*Math.sin((1.25-ring)*21));
    for(const side of [-1,1]){
      const post=cx+side*13;
      r(post-1,cy-19,3,C.FLOOR-cy+19,'#4c595a');r(post-1,cy-18,1,C.FLOOR-cy+18,'#9a856c');
      line(post,cy-19,cx+side*3+sway,cy-8,'#948c74');r(post-3,C.FLOOR-2,6,2,'#697472');
    }
    r(cx-15,cy-20,31,3,'#69533f');r(cx-14,cy-20,29,1,'#c3a177');
    const nearGong=canUseDevice(s,'rover',b,34)&&s.bellFlash<=.96;
    text(nearGong?'RING [E]':'GONG',cx-(nearGong?14:8),cy-29,'#eed6a0',6);
    ctx.save();ctx.translate(cx+sway,cy);
    const widths=[3,5,6,7,7,8,8,8,8,8,7,7,6,5,3];
    widths.forEach((w,i)=>{
      const y=i-7;r(-w,y,2*w+1,1,'#453630');r(-w+1,y,2*w-1,1,i<7?'#bb8854':'#97623f');
      if(w>4){r(-w+1,y,2,1,i<8?'#e4b779':'#d49a5c');r(w-3,y,2,1,'#80573e');}
    });
    circle(0,0,5,'#68534b');circle(0,-1,4,'#bb895c');circle(-1,-1,2,ring>0?'#f8dfa2':'#deb27b');
    if(ring>0){
      const radius=11+Math.round((1.25-ring)*16)%16;
      for(const side of [-1,1]){
        line(side*(radius-2),-5,side*radius,-2,'#c7c5a1');r(side*radius,-2,1,5,'#e1c89c');
        line(side*radius,2,side*(radius-2),5,'#c7c5a1');
      }
    }
    ctx.restore();
  }
  function foundryWall(s){
    const b=C.SOUNDING.wall;
    if(s.flags.bellWall){
      for(const [dx,w,h] of [[0,6,3],[9,7,5],[19,4,2],[-5,3,2]]){r(b.x+dx,C.FLOOR-h,w,h,'#756961');r(b.x+dx+1,C.FLOOR-h,w-2,1,'#ab9582');}
      return;
    }
    // Hairline fractures cross a single casting; the two dark hoops keep the
    // broken material distinct from the striped climbable steel elsewhere.
    r(b.x+1,b.y+1,b.w-2,b.h-2,'#6c6159');r(b.x+2,b.y+1,3,b.h-2,'#8b7967');
    r(b.x+b.w-4,b.y+2,2,b.h-2,'#4d4946');
    for(let i=0;i<49;i++){
      const px=b.x+3+(i*11)%14,py=b.y+2+(i*19)%94;
      r(px,py,1+i%2,1,i%3===0?'#9c8874':'#574f4b');
    }
    const gap=[3,10,7,13,8,14,10,9];
    for(let i=0;i<gap.length-1;i++){
      const x=b.x+gap[i],y=b.y+7+12*i,x2=b.x+gap[i+1],y2=y+12;
      line(x-1,y,x2-1,y2,'#c7a988');line(x,y,x2,y2,'#2f3233');line(x+1,y,x2+1,y2,'#342f2f');
      if(i===2||i===5){line(x,y+1,b.x+b.w-3,y-5,'#312c2b');line(x,y+2,b.x+b.w-4,y-4,'#af8870');}
    }
    for(const yy of [b.y+4,C.FLOOR-10]){
      r(b.x-2,yy,b.w+4,3,'#655951');r(b.x-1,yy,b.w+2,1,'#bba181');
      r(b.x+2,yy+1,2,2,'#433c3a');r(b.x+b.w-4,yy+1,2,2,'#433c3a');
    }
  }
  function lensStand(s){
    const b=C.SOUNDING.lens,cx=b.x+b.w/2,y=b.y;
    r(cx-11,y+30,22,5,'#3e4c50');r(cx-9,y+29,18,2,'#b08e65');
    r(cx-4,y+18,8,11,'#425454');r(cx-2,y+18,2,11,'#859789');
    for(const side of [-1,1]){
      line(cx+side*2,y+22,cx+side*10,y+15,'#bc9870');line(cx+side*10,y+15,cx+side*10,y+8,'#716455');
      r(cx+side*10-1,y+7,3,4,'#bba77e');
    }
    if(!s.flags.echoLens){
      const cy=y+11+Math.round(Math.sin(s.t*3));
      for(const [dy,w,ink] of [[-6,2,'#ddefcc'],[-5,5,'#91d2bd'],[-3,7,'#8dd0bb'],[-1,8,'#527e82'],[1,8,'#578f94'],[3,6,'#537777'],[5,3,'#baab81']]){
        r(cx-w,cy+dy,w*2,2,ink);
      }
      r(cx-4,cy-4,3,3,'#e9ffe4');r(cx+3,cy-1,2,2,'#afd7c2');
      text(s.flags.bellWall&&canUseDevice(s,'rover',b,32)?'FIT LENS [E]':'ECHO LENS',b.x-9,y-7,'#ccead0',6);
    }
  }
  function soundingRooms(s){
    if(s.room===26){
      const marker=C.BEACONS[26];
      beacon(marker.x,marker.y,s.checkpoint===26);
      const b=C.SOUNDING.track;
      for(const x of [b.x,b.x+b.w-2]){
        r(x,b.y-9,2,9,'#766558');r(x-1,b.y-10,4,3,'#c5a97c');r(x-1,b.y-9,1,2,'#6d665e');
      }
      arrow(s,'< FOUNDRY',6,161);arrow(s,'ARCADE >',340,161);
    }else if(s.room===27){
      foundryGong(s);foundryWall(s);
      if(s.flags.bellWall)arrow(s,'< WELL',8,166);
    }else if(s.room===28){
      lensStand(s);arrow(s,'FOUNDRY >',329,162);
    }
  }
  function echoSurvey(s){
    if(!s.flags.echoLens)return;
    const opening=7+Math.round((1+Math.sin(s.t*3))*2);
    for(const {x,y,kind} of C.echoTargets(s)){
      const d=opening,ink=kind==='cache'?'#f4c97e':'#a6dfcb';
      if(kind==='cache'){
        for(const side of [-1,1]){line(x+side*d,y,x+side*(d-3),y-3,ink);line(x+side*d,y,x+side*(d-3),y+3,ink);}
      }else{
        for(const side of [-1,1]){r(x+side*d,y-d,1,5,ink);r(x+side*d-(side>0?3:0),y-d,4,1,ink);r(x+side*d,y+d-2,1,3,ink);}
      }
    }
  }
  function freightCrane(s){
    const car=C.freightHoist(s.t),x=Math.round(car.x),y=Math.round(car.y),cx=x+car.w/2;
    // A twin-rope gantry above the open ground road. The trolley wheels roll along
    // the fixed rail and the cable drum turns only as the sling changes height.
    const rail=57;
    r(77,rail-5,182,4,'#37484b');line(77,rail-6,258,rail-6,'#b6a786');
    for(const hang of [79,138,197,254]){
      line(hang,rail-6,hang,rail-20,'#695e50');
      line(hang+2,rail-6,hang+15,rail-20,'#736d5b');
    }
    r(cx-14,rail+1,28,6,'#765f47');r(cx-10,rail+7,20,3,'#3b4345');
    for(const off of [-9,9]){
      circle(cx+off,rail-1,4,'#252f34');circle(cx+off,rail-1,3,'#ad9472');
      const angle=car.x/3;
      line(cx+off,rail-1,cx+off+Math.cos(angle)*2,rail-1+Math.sin(angle)*2,'#494645');
      line(cx+off,rail+5,cx+off,y-16,'#333e42');
      line(cx+off+1,rail+6,cx+off+1,y-16,'#c6b59a');
      line(cx+off,y-16,off<0?x+3:x+car.w-4,y,'#b9a489');
    }
    const drum=cx-1;
    circle(drum,rail+4,4,'#393b39');circle(drum,rail+4,3,'#a79778');
    line(drum,rail+4,drum+Math.cos(y/4)*2,rail+4+Math.sin(y/4)*2,'#66503e');
    r(x,y,car.w,car.h,'#2e3b3d');r(x,y,car.w,2,'#e1bd79');
    for(let i=2;i<car.w-3;i+=8){r(x+i,y+2,4,2,'#ac8151');r(x+i+1,y+4,4,1,'#826548');}
    for(const lamp of [x+2,x+car.w-5]){
      r(lamp,y-2,3,2,car.stopped?'#a1dfb7':'#edad5d');
    }
    const panel=C.FREIGHT_SERVICE;
    r(panel.x,panel.y,panel.w,panel.h,'#304649');r(panel.x,panel.y,panel.w,2,'#83aaa1');
    r(panel.x+3,panel.y+5,8,3,'#1b2f36');r(panel.x+4,panel.y+6,6,1,'#9edbb5');
    r(panel.x+6,panel.y+10,2,7,'#d5d9ac');r(panel.x+3,panel.y+12,8,3,'#d5d9ac');
    line(panel.x+13,panel.y+8,panel.x+17,panel.y+12,'#969983');
    line(panel.x+17,panel.y+12,panel.x+15,panel.y+18,'#969983');
    const repair=s.hp.rover<C.maxHealth(s)&&canUseDevice(s,'rover',panel,28);
    text(repair?'REPAIR [E]':'HULL SERVICE',301,panel.y-9,'#bad4ba',6);
    crossingSign(s,304);
  }
  function viaductHeadworks(){
    // Fixed to the viaduct masonry, so passing each brace measures the climb.
    r(222,-169,162,262,'#1b2e34');
    for(let y=-164;y<94;y+=27){
      r(223,y,160,2,'#33484a');
      const stagger=((y+164)/27)%2*21;
      for(let x=230+stagger;x<382;x+=44){
        r(x,y+2,1,24,'#15272f');r(x+1,y+3,1,22,'#35484a');
        r(x+4,y+5,4,1,'#425253');
      }
    }
    for(const x of [226,358]){
      r(x,-164,6,260,'#394f51');line(x,-164,x,94,'#70807c');
      for(let y=-143;y<91;y+=42){r(x-2,y,10,4,'#283f45');r(x-1,y,8,1,'#879081');}
    }
    for(let y=-142;y<86;y+=53){
      line(233,y,274,y+40,'#46595a');line(234,y,275,y+40,'#586761');
      r(246,y+32,13,5,'#132c32');r(247,y+33,9,1,'#ba9c63');
    }
    r(276,94,109,5,'#455b5d');
  }
  function spillwayDoor(s){
    const other=s.room===29?22:29,pt=C.exitPoint(s.room,other);
    const x=Math.round(pt.x),foot=Math.round(pt.y+16);
    r(x-15,foot-31,30,31,'#162b32');r(x-14,foot-31,28,3,'#7d918d');
    for(const dx of [-14,10]){
      r(x+dx,foot-28,4,27,'#596e70');r(x+dx,foot-26,1,23,'#899d98');
    }
    r(x-10,foot-27,20,26,'#294248');line(x-8,foot-23,x+7,foot-9,'#4f6869');
    r(x-9,foot-25,10,5,'#192d33');r(x-8,foot-24,8,2,'#81bbbe');
    const open=C.passageOpen(s,s.room,other);
    r(x+4,foot-12,3,3,open?'#bbddae':'#da9c77');
    if(!open)r(x-9,foot-16,18,3,'#b38a67');
    const label=s.room===22?'TO SLUICE':'TO VIADUCT';
    r(x-22,foot-42,44,9,'#17323a');text(label,x-18,foot-41,open?'#b0ded9':palette.ochre,6);
  }
  let shaftLining;
  function dockShaft(){
    if(!shaftLining){
      const panel=document.createElement('canvas');
      panel.width=112;panel.height=146;
      const d=panel.getContext('2d'),w=panel.width;
      const shadow=d.createLinearGradient(7,0,105,0);
      shadow.addColorStop(0,'#263a40');shadow.addColorStop(.12,'#111f27');shadow.addColorStop(.42,'#08171f');
      shadow.addColorStop(.72,'#0d2029');shadow.addColorStop(1,'#2b4147');
      d.fillStyle=shadow;d.fillRect(8,0,96,146);
      for(let y=7;y<146;y+=27){
        d.fillStyle='#25343b';d.fillRect(19,y,73,1);
        d.fillStyle='#091a23';d.fillRect(20,y+1,73,2);
        for(const x of [26,85]){d.fillStyle='#384348';d.fillRect(x,y+3,2,1);}
      }
      for(const x of [11,89,98]){
        const copper=x===89,pipe=d.createLinearGradient(x,0,x+5,0);
        pipe.addColorStop(0,'#172a32');pipe.addColorStop(.35,copper?'#6f6956':'#5c7579');
        pipe.addColorStop(.6,copper?'#564e41':'#354e55');pipe.addColorStop(1,'#162831');
        d.fillStyle=pipe;d.fillRect(x,0,5,146);
        for(let y=12+(x%8);y<146;y+=31){
          d.fillStyle='#26383e';d.fillRect(x-1,y,7,5);
          d.fillStyle=copper?'#85785a':'#6b7e7d';d.fillRect(x-1,y,7,1);
        }
      }
      for(const x of [5,101]){
        d.fillStyle='#172831';d.fillRect(x,0,6,146);
        for(let y=0;y<146;y+=17){
          d.fillStyle='#45585a';d.fillRect(x,y,6,14);
          d.fillStyle='#788780';d.fillRect(x,y,2,13);d.fillRect(x,y,6,1);
          d.fillStyle='#28393f';d.fillRect(x+3,y+6,2,3);
        }
      }
      // Recessed route chevrons descend on the inner wall of the well.
      for(let y=13;y<93;y+=26){
        const glow=d.createRadialGradient(77,y,1,77,y,9);
        glow.addColorStop(0,'#df8d4942');glow.addColorStop(1,'#d57e3d00');
        d.fillStyle=glow;d.fillRect(68,y-9,18,18);
        d.strokeStyle='#b78a60';d.lineWidth=1.5;d.beginPath();
        d.moveTo(74,y-1);d.lineTo(77,y+2);d.lineTo(80,y-1);d.stroke();
      }
      const dark=d.createLinearGradient(0,6,0,146);
      dark.addColorStop(0,'#06151e00');dark.addColorStop(1,'#06151ec9');
      d.fillStyle=dark;d.fillRect(8,0,96,146);
      shaftLining=panel;
    }
    ctx.drawImage(shaftLining,224,184,56,73);
  }
  function sideScene(s,blocks){
    backdrop(s);
    if(s.room===8)window.DeepRelayOreGallery?.drawBack(ctx,s,C);
    if(s.room===22)viaductHeadworks();
    if(E)E.drawSupports(ctx,blocks,s);
    for(const b of blocks)if(b.structure!=='ore-cart')tile(b,s);
    window.DeepRelayLandmarks?.draw(ctx,s,C);
    if(s.room===0){
      dockShaft();beacon(37,146,s.checkpoint===0);
      // The sign stands on the bank, leaving the open shaft visible from the gangway.
      arrow(s,'PUMPS >',189,163,palette.ochre);
      if(s.room===state.room&&s.p.x>255)
        text(s.flags.magnet?'HOLD UP TO CLIMB':'MAGNETIC WHEELS REQUIRED',s.flags.magnet?250:222,63,s.flags.magnet?palette.mint:'#c39057',6);
      arrow(s,'UPPER ROUTE >',325,29);
      if(s.p.climbing)text('JUMP TO KICK',267,80,palette.mint,6);
      dockReceiver(s);
      arrow(s,'< BELLMOUTH',5,165);
    }
    if(s.room===1){
      approachPuddle(s);
      serviceHatch(C.HATCH,'SERVICE ACCESS');beacon(106,146,s.checkpoint===1);
      if(!s.flags.drained){text('PUMP GATE',307,93,'#ffd19b',6);}else{arrow(s,'DRAIN CHANNEL >',280,171);text('PUMPS ONLINE',226,156,palette.mint,6);}
    }
    if(s.room===2){
      arrow(s,'< APPROACH',5,158);
      if(!s.flags.chassis){const item=C.CHASSIS||{x:300,y:48,w:12,h:12};r(item.x,item.y,item.w,item.h,'#694e38');r(item.x+2,item.y+2,item.w-4,item.h-4,palette.ochre);r(item.x+5,item.y+3,2,6,palette.white);r(item.x+3,item.y+5,6,2,palette.white);}
      else text('CHASSIS FITTED',267,48,palette.mint,6);
      if(!s.flags.drainCache){
        const b=C.DRAIN_CACHE;
        r(b.x,b.y+3,b.w,b.h-3,'#2b383b');r(b.x+1,b.y+4,b.w-2,3,palette.ochre);
        r(b.x+4,b.y+7,4,3,palette.white);
        if(s.p.climbing&&s.p.wallSide===1)text('< KICK [SPACE]',157,89,palette.ochre,6);
      }
    }
    if(s.room===3){
      if (!s.p.climbing && s.p.x>145 && s.p.x<245) text('HOLD UP TO CLIMB',156,106,palette.ochre,6);
      arrow(s,'< BACK TO DOCK',8,170);arrow(s,'UPPER GANTRY >',313,91);
    }
    if(s.room===4){
      beacon(318,62,s.checkpoint===4);arrow(s,'RELAY CROWN >',315,39);text('UP + RIGHT',149,115,palette.mint,6);
    }
    if(s.room===5){
      if(s.flags.boss)text('SIGNAL RESTORED',255,91,palette.mint,6);
      const guardian=s.enemies.find(e=>e.kind==='boss');
      if(guardian&&guardian.relay)crownRelay(guardian);
    }
    if(s.room===8){
      window.DeepRelayOreGallery?.draw(ctx,s,C);
      const marker=C.BEACONS[8];
      if(marker)beacon(marker.x,marker.y,s.checkpoint===8);
    }
    if(s.room===9){
      window.DeepRelayPress?.draw(ctx,s,C.FLOOR,s===state);
      arrow(s,'< CONVEYORS',7,170,palette.ochre);
      if(s.flags.depotClear)beacon(100,146,s.checkpoint===9);
      serviceHatch(C.DEPOT_HATCH,s.flags.depotClear?'COIL CHAMBER':'COIL / SEALED',s.flags.depotClear);
      for(const x of [9,372]){
        r(x,150,3,34,'#3e4848');
        for(let y=152;y<182;y+=7)r(x,y,3,3,'#d5a361');
      }
      arrow(s,'FREIGHT >',340,128,palette.ochre);
    }
    if(s.room===11){
      beacon(44,146,s.checkpoint===11);
      if(s===state&&Math.abs(s.p.x-130)<42&&!s.p.climbing)text('HOLD UP TO CLIMB',164,88,'#c9d7b2',6);
      arrow(s,'< FREIGHT',6,175,'#b4cfa3');arrow(s,'CONDENSER >',302,101,'#b4cfa3');
    }
    if(s.room===12){
      arrow(s,'< MOSSWORKS',6,172);arrow(s,'COOLANT HEART >',287,172);
      // End markers flank the physical gap. No cosmetic beam crosses the missing floor.
      for(const x of[157,238]){r(x,169,4,15,'#566b79');r(x-1,168,6,2,'#ddb973');}
      text('JUMP THE BREAK',166,159,'#ddca9e',6);
    }
    if(s.room===13){
      arrow(s,'< CONDENSER',7,172);
      const b=C.COOLING_CONSOLE,ready=s.flags.wardenClear&&!s.flags.cooling;
      const label=s.flags.cooling?'COOLING ONLINE':!ready?'WARDEN LOCK':canUseDevice(s,'rover',b,34)?'FIT JACKET [E]':'COOLING';
      instrumentPanel(b,label,ready||s.flags.cooling);
    }
    if(s.room>=14&&s.room<=19){
      if(s.room===14){beacon(44,146,s.checkpoint===14);arrow(s,'LANTERN >',313,169);}
      if(s.room===15){arrow(s,'< CANOPY',6,169);arrow(s,'BRAMBLE >',309,169);}
      if(s.room===16){arrow(s,'< LANTERN',6,169);arrow(s,'GLASSROOT >',297,91);}
      if(s.room===17){beacon(44,146,s.checkpoint===17);text('JUMP THE BREAK',155,159,palette.ochre,6);arrow(s,'< BRAMBLE',6,169);arrow(s,'THORNWATCH >',292,169);}
      if(s.room===18){arrow(s,'< GLASSROOT',6,169);arrow(s,'ORCHARD >',310,169);}
      if(s.room===19){
        const b=C.CANOPY_RELAY,ready=C.canopyReady(s);
        const label=s.flags.canopyRelay?'RELAY ONLINE':!ready?'RELAY OFFLINE':canUseDevice(s,'rover',b,35)?'RESTORE [E]':'RELAY';
        instrumentPanel(b,label,ready||s.flags.canopyRelay);arrow(s,'< THORNWATCH',6,169);
      }
    }
    if(s.room>=20&&s.room<=25)switchyard(s);
    if(s.room>=26&&s.room<=28)soundingRooms(s);
    if(s.room===22||s.room===29)spillwayDoor(s);
    if(s.room===29)crossingSign(s,41);
    if(s.room===30)crossingSign(s,60);
    if(s.room===31)freightCrane(s);
    drawLiftStops(s);
  }
  function interiorFloor(s){
    window.DeepRelayInteriorArt.drawDeck(ctx,s,C);
  }
  function interiorDoor(b,label,open){
    window.DeepRelayInteriorArt.drawDoor(ctx,b,open);
    text(label,b.x-5,b.y-9,open?palette.mint:palette.ochre,6);
  }
  function vaultScene(s){
    if(s.room===21){dispatchBooth(s);return;}
    interiorFloor(s);
    window.DeepRelayLandmarks?.draw(ctx,s,C);
    interiorDoor(C.DOOR,s.room===7?'ACCESS':s.room===10?'DEPOT':'OUTSIDE',true);
    if(s.room===6){
      // The panel pilot lamp shares the interlock state with the pressure door.
      const open=C.passageOpen(s,6,7);
      r(116,55,3,1,open?palette.mint:palette.ochre);
      interiorDoor(C.INNER_DOOR,open?'PUMP CONTROL':'INTERLOCK',open);
      text(open?'INTERLOCK OPEN':'CLEAR THE MAINTENANCE ENCOUNTER',open?250:135,34,open?palette.mint:palette.ochre,6);
    }else if(s.room===7){
      const b=C.CONSOLE,online=s.flags.magnet&&s.flags.drained;
      window.DeepRelayInteriorArt.drawPumpDesk(ctx,b,online);
      text(online?'PUMPS ONLINE':canUseDevice(s,'vault',b,35)?'START PUMPS [E]':'PUMP CONTROL',b.x-16,b.y-13,palette.mint,6);
    }else if(s.room===10){
      const nodes=C.COIL_NODES,sequence=s.coilSequence,b=C.COIL_CONSOLE,pulse=C.coilPulse(s);
      const cx=b.x+b.w/2,cy=b.y+b.h/2,showFault=s.t<s.coilFaultUntil;
      for(let i=0;i<nodes.length;i++){
        const n=nodes[i],nx=n.x+n.w/2,ny=n.y+n.h/2;
        // The socket has three separate leads. North rises first; the sides run outward.
        const bendX=i===1?cx:nx,bendY=i===1?ny:cy,active=sequence>i;
        const wire=active?'#5b8c81':'#526a65';
        line(cx,cy,bendX,bendY,wire);line(bendX,bendY,nx,ny,wire);
        if(pulse&&pulse.node===i){
          const first=Math.abs(bendX-cx)+Math.abs(bendY-cy);
          const second=Math.abs(nx-bendX)+Math.abs(ny-bendY);
          const distance=pulse.travel*(first+second);
          const x=cx+Math.sign(bendX-cx)*Math.min(first,distance)+Math.sign(nx-bendX)*Math.max(0,distance-first);
          const y=cy+Math.sign(bendY-cy)*Math.min(first,distance)+Math.sign(ny-bendY)*Math.max(0,distance-first);
          r(x-2,y-2,5,5,'#856948');r(x-1,y-1,3,3,palette.white);
        }
      }
      for(let i=0;i<nodes.length;i++){const n=nodes[i],done=sequence>i,lit=pulse&&pulse.node===i&&pulse.travel>=.9;
        window.DeepRelayInteriorArt.drawCoilNode(ctx,n,done,lit);
        if(lit||showFault&&sequence>0&&i===sequence-1){r(n.x-3,n.y-3,n.w+6,2,lit?palette.ochre:palette.mint);r(n.x-3,n.y-2,2,n.h+4,lit?palette.ochre:palette.mint);}
        if(showFault&&s.coilFaultNode===i){line(n.x+3,n.y+3,n.x+15,n.y+15,palette.rust);line(n.x+15,n.y+3,n.x+3,n.y+15,palette.rust);}
        const label=n.id.toUpperCase()+(sequence<3&&!done&&canUseDevice(s,'vault',n,29)?' [E]':'');
        text(label,n.x-1,n.y+n.h+4,done?palette.mint:'#aabbb0',6);
      }
      window.DeepRelayInteriorArt.drawCoilHub(ctx,b,sequence===3,s.flags.pulseCoil);
      const atConsole=canUseDevice(s,'vault',b,32);
      const label=s.flags.pulseCoil?'PULSE COIL FITTED':atConsole?(sequence===3?'INSTALL [E]':'REPLAY [E]'):'COIL CONSOLE';
      text(label,b.x+b.w+5,b.y-2,s.flags.pulseCoil?palette.mint:palette.ochre,6);
    }
  }
  function hud(s){if(HUD)HUD.draw(ctx,s,C,S,{controller:lastInput==='gamepad',touch:lastInput==='touch'});}
  // Hand-letter the opening wordmark on the logical pixel grid so it stays crisp at game scale.
  const titleGlyphs={
    D:[30,17,17,17,17,17,30],E:[31,16,16,30,16,16,31],
    P:[30,17,17,30,16,16,16],R:[30,17,17,30,20,18,17],
    L:[16,16,16,16,16,16,31],A:[14,17,17,31,17,17,17],
    Y:[17,17,10,4,4,4,4]
  };

  function titleWord(word, x, y, ink) {
    const size = 4;
    for (const letter of word) {
      const rows = titleGlyphs[letter];
      for (let row = 0; row < rows.length; row++) {
        for (let col = 0; col < 5; col++) {
          const bit = 16 >> col;
          if (!(rows[row] & bit)) continue;
          const px = x + col * size, py = y + row * size;
          r(px, py, size, size, ink);
          if (row === 0 || !(rows[row - 1] & bit)) r(px, py, size, .5, '#fff1d4');
          if (row === 6 || !(rows[row + 1] & bit)) r(px, py + size - .5, size, .5, '#634f48');
        }
      }
      x += 6 * size;
    }
  }
  function launchCard(s) {
    ctx.save();
    r(0, 0, C.W, C.H, '#081320');
    if(rehearsal!==null)drawLandscape(s);
    else if (titleArt.complete && titleArt.naturalWidth) ctx.drawImage(titleArt, 0, 0, C.W, C.H);
    else if (background.complete && background.naturalWidth) {
      ctx.drawImage(background, 0, 0, C.W, C.H);
      r(0, 0, C.W, C.H, '#07132096');
    }
    const shade = ctx.createLinearGradient(0, 0, 190, 0);
    shade.addColorStop(0, '#06101ac9');
    shade.addColorStop(.65, '#07131b83');
    shade.addColorStop(1, '#06101a00');
    r(0, 0, 190, C.H, shade);
    titleWord('DEEP', 18, 44, '#e8e4ce');
    titleWord('RELAY', 18, 78, '#ef985e');
    r(19, 115, 117, 1, '#799892');
    r(19, 115, 21, 1, '#ffbd72');
    for (let i=0; i<3; i++) r(20+i*4,131+i,2,6-i*2,'#9fe9ce');
    text(rehearsal!==null?C.NAMES[rehearsal].toUpperCase():loadedSave?'CONTINUE':'START ENGINE',37,130,'#f2edda',9);
    text(touchDevice?'Tap to play':'Enter or click', 37, 144, '#b6d2cc', 7);
    if (loadedSave) text(C.NAMES[s.room], 37, 160, '#edba83', 7);
    ctx.restore();
  }

  function overlay(title, subtitle, detail='') {
    const complete=title==='RELAY RESTORED';
    const width=complete?210:162, x=(C.W-width)/2, y=79, h=detail?67:53;
    ctx.save();
    r(0,25,C.W,176,'#07131d80');
    r(x+3,y+4,width,h,'#06101bd4');
    r(x,y,width,h,'#11252f');
    r(x+1,y+1,width-2,h-2,'#0c1c27');
    const accent=complete?'#9de3c9':'#f0ae73';
    r(x,y,width,1,'#7a8f88');r(x,y,3,h,accent);
    r(x+7,y+h-4,width-14,.5,'#38515a');
    ctx.textBaseline='top';ctx.textAlign='left';ctx.fillStyle=accent;
    ctx.font='bold 11px Consolas, monospace';ctx.fillText(title,x+12,y+9);
    text(subtitle,x+12,y+28,'#e3e8da',7);
    if(detail)text(detail,x+12,y+44,'#9ec5be',6);
    ctx.restore();
  }
  function mapScene(s){if(HUD)HUD.drawMap(ctx,s,C,{controller:lastInput==='gamepad',touch:lastInput==='touch'});}
  function drawFootprint(cx,y,radius,strength,lo,hi){
    // Clip each ink band at the supporting ledge so a shadow cannot bridge a shaft.
    const band=(inset,dy,height,alpha)=>{
      const x=Math.max(lo,Math.round(cx-radius+inset));
      const end=Math.min(hi,Math.round(cx+radius-inset));
      if(end>x){ctx.globalAlpha=strength*alpha;ctx.fillRect(x,y+dy,end-x,height);}
    };
    band(0,1,1,.47);band(radius*.16,0,2,.53);band(radius*.38,0,1,.67);
  }
  function contactShadow(p,blocks,overhead,roverSize=false){
    if(p.climbing||p.mount==='ceiling')return;
    const cx=p.x+p.w/2,feet=p.y+p.h;
    if(overhead){drawFootprint(cx,Math.round(feet)-1,p.w*.58,.76,0,C.W);return;}
    const radius=roverSize?22:Math.max(4,p.w*.52);
    let top=Infinity;
    for(const b of blocks){
      if(b.y>=feet-.75&&b.x<cx+radius&&b.x+b.w>cx-radius)top=Math.min(top,b.y);
    }
    const distance=Math.max(0,top-feet);
    if(distance>=48)return;
    const strength=1-distance/48,spread=radius*(.68+.32*strength);
    for(const b of blocks)if(b.y===top){
      drawFootprint(cx,top,spread,strength,b.x,b.x+b.w);
      if(roverSize&&distance<2){
        const facing=p.face||1;
        for(const hub of [-15,13])drawFootprint(cx+hub*facing,top,4,.88,b.x,b.x+b.w);
      }
    }
  }
  function shallowWater(s,y){
    return s.room===1&&!s.flags.drained&&Math.abs(y-C.FLOOR)<2?C.APPROACH_PUDDLE:null;
  }

  const contactMarks=[], interactionCues=[];
  let nextBoot=1;
  function clearWorldFeedback(){
    contactMarks.length=interactionCues.length=0;
    contactDistance=0;nextBoot=1;
  }
  function rememberEffect(list,effect,time,duration){
    for(let i=list.length-1;i>=0;i--)if(list[i].until<=time)list.splice(i,1);
    if(list.length>=24)list.shift();
    list.push({...effect,start:time,until:time+duration});
  }
  function drawContacts(s){
    ctx.save();
    for(const mark of contactMarks){
      const progress=(s.t-mark.start)/(mark.until-mark.start);
      if(progress<0||progress>=1)continue;
      ctx.globalAlpha=(1-progress)*.8;
      if(mark.wall){
        // Short curved filings peel off the magnet wheel and fall back to the rail.
        const t=motionPreference?.matches?0:progress;
        for(let i=0;i<3;i++){
          const reach=4+i*2,offset=(i-1)*3;
          const x=mark.x-mark.wall*reach*Math.sin(t*Math.PI),y=mark.y+offset-9*t+18*t*t;
          line(x,y,x+mark.wall*(2-i*.4),y+1-2*t,i===1?'#dbf4d3':'#80babd');
        }
      }else if(mark.overhead){
        ctx.save();ctx.translate(mark.x,mark.y);ctx.rotate(mark.angle);
        ctx.fillStyle='#91a395';ctx.fillRect(-2,-1,2,1.5);ctx.fillRect(1,-1,1,1.5);ctx.restore();
      }else{
        ctx.fillStyle=mark.wet?'#91c8c5':mark.metal?'#a4a597':'#887f67';
        for(let i=0;i<(mark.pilot?1:3);i++){
          const x=Math.round(mark.x)+i*2;
          if(x>=mark.left&&x+2<=mark.right)ctx.fillRect(x,Math.round(mark.y)+(mark.wet?0:1),2,1);
        }
        if(mark.leaves&&!motionPreference?.matches){
          // Read the ground through the treads: foliage rolls over and settles behind the wheel.
          for(let i=0;i<2;i++){
            const t=Math.min(1,progress*(1.35+i*.3));
            const x=mark.x-mark.direction*(5+6*i)*t,y=mark.y-1-(6+3*i)*4*t*(1-t);
            if(x<mark.left+2||x>mark.right-2)continue;
            ctx.save();ctx.translate(x,y);ctx.rotate(mark.direction*(mark.phase+i+2.7*t));
            ctx.fillStyle=i?'#aa9c61':'#86945d';ctx.beginPath();ctx.moveTo(-2,0);
            ctx.quadraticCurveTo(0,-2.5,2,0);ctx.quadraticCurveTo(0,1.5,-2,0);ctx.fill();ctx.restore();
          }
        }
      }
    }
    ctx.restore();
  }
  const cueDurations={checkpoint:.9,signal:.75,repair:.65,upgrade:.8,'health-upgrade':.8,
    relay:.45,'receiver-pulse':.35,'repeater-pulse':.35,board:.36};
  function recordCue(effect,s){
    if(effect.type==='room'||effect.type==='death'){clearWorldFeedback();return;}
    const duration=cueDurations[effect.type];
    if(!duration)return;
    let {x,y}=effect;
    if(effect.type==='checkpoint'&&C.BEACONS[s.checkpoint]){
      const mast=C.BEACONS[s.checkpoint];x=mast.x+3;y=mast.y+1;
    }
    rememberEffect(interactionCues,{type:effect.type,x,y},s.t,duration);
  }
  function drawCues(s){
    ctx.save();
    for(const cue of interactionCues){
      const progress=(s.t-cue.start)/(cue.until-cue.start);
      if(progress<0||progress>=1)continue;
      const t=motionPreference?.matches ? .3 : progress;
      const x=cue.x,y=cue.y;
      ctx.globalAlpha=Math.min(1,(1-progress)*2)*.9;
      if(cue.type==='repair'||cue.type==='health-upgrade'){
        // The two crosses rise at different heights and leave the collected cell visible.
        for(const offset of [-1,1]){
          const px=x+offset*(6+2*t),py=y-4-12*t-(offset>0?4:0);
          r(px-2,py,5,1,'#c5f3b9');r(px,py-2,1,5,'#dcf6c8');
        }
      }else if(cue.type==='upgrade'||cue.type==='board'){
        const reach=(cue.type==='board'?12:17)*(1-t)+5;
        for(const side of [-1,1]){
          const edge=x+side*reach;
          line(edge,y-4,edge,y+4,'#c0ddc6');line(edge,y-4,edge-side*3,y-4,'#98d4ce');
          line(edge,y+4,edge-side*3,y+4,'#98d4ce');
        }
      }else{
        const mast=cue.type==='checkpoint';
        const radius=4+t*(mast?21:cue.type==='signal'?16:10);
        ctx.lineWidth=1;ctx.strokeStyle=mast?'#a2e7ba':'#9bdbdd';
        for(const angle of [0,Math.PI]){
          ctx.beginPath();ctx.arc(x,y,radius,angle-.64,angle+.64);ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  let reflectionBand=null;
  function waterReflections(s,screenX) {
    if (s.room !== 1 || s.flags.drained) return;
    const {left, right} = C.APPROACH_PUDDLE;
    const surface = C.FLOOR - 2, view = renderViewY(s.room);
    ctx.save();
    ctx.beginPath();ctx.rect(left, surface, right-left, 6);ctx.clip();
    // Copy the visible band once. Self-blitting the full display for each
    // wheel/ripple can force a separate whole-frame snapshot on canvas backends.
    let sampled=false;
    function reflect(actor) {
      if (!actor || Math.abs(actor.y + actor.h - C.FLOOR) > 2) return;
      const x = Math.max(left, Math.floor(actor.x)-1);
      const w = Math.min(right, Math.ceil(actor.x+actor.w)+1) - x;
      if (w <= 0) return;
      if(!sampled){
        if(!reflectionBand)reflectionBand=document.createElement('canvas');
        const width=(right-left)*backingScale,height=3*backingScale;
        if(reflectionBand.width!==width)reflectionBand.width=width;
        if(reflectionBand.height!==height)reflectionBand.height=height;
        const band=reflectionBand.getContext('2d');
        band.clearRect(0,0,width,height);
        band.drawImage(canvas,(left+screenX)*backingScale,(surface-view-4)*backingScale,width,height,0,0,width,height);
        sampled=true;
      }
      for (let row=0; row<3; row++) {
        const drift=Math.round(Math.sin(s.t*3+row*.9));
        ctx.globalAlpha=.44-row*.1;
        ctx.drawImage(reflectionBand,(x-left)*backingScale,(2-row)*backingScale,w*backingScale,backingScale,x+drift,surface+row,w,1);
      }
      ctx.globalAlpha=.85;
      r(x+1,surface+1,Math.min(4,w),.5,'#a6d4c4');
    }
    reflect(s.parked);for(const actor of s.enemies)reflect(actor);reflect(s.p);
    ctx.restore();
  }
  function drawProjectile(shot,s){
    if(weaponFX)weaponFX.drawShot(ctx,shot,s);else r(shot.x,shot.y,shot.w,shot.h,shot.enemy?palette.pink:palette.ochre);
    if(shot.conductive){r(shot.x,shot.y+2,5,1,'#b4f0d8');r(shot.x+2,shot.y,1,5,'#eff9bc');}
  }
  // Tint just the nearby masonry and steel. The projectile keeps its own silhouette in open air.
  const shellLightMaps=new Map();
  function lightTerrain(terrain,shots){
    for(const shot of shots){
      if(shot.enemy||shot.pilot)continue;
      const x=shot.x+shot.w/2,y=shot.y+shot.h/2,charged=!!shot.charged,radius=charged?39:26;
      let clipped=false;
      for(const b of terrain){
        if(b.x>x+radius||b.x+b.w<x-radius||b.y>y+radius||b.y+b.h<y-radius)continue;
        if(!clipped){ctx.save();ctx.beginPath();clipped=true;}
        ctx.rect(b.x,b.y,b.w,b.h);
      }
      if(!clipped)continue;
      ctx.clip();
      let map=shellLightMaps.get(charged);
      if(!map){
        map=document.createElement('canvas');map.width=map.height=96;
        const d=map.getContext('2d'),g=d.createRadialGradient(48,48,0,48,48,48);
        const rgb=charged?'102,225,228':'255,168,74';
        g.addColorStop(0,'rgba('+rgb+',0.64)');g.addColorStop(.48,'rgba('+rgb+',0.28)');g.addColorStop(1,'rgba('+rgb+',0)');
        d.fillStyle=g;d.fillRect(0,0,96,96);shellLightMaps.set(charged,map);
      }
      ctx.globalCompositeOperation='screen';ctx.imageSmoothingEnabled=true;
      ctx.drawImage(map,x-radius,y-radius,2*radius,2*radius);ctx.restore();
    }
  }
  function drawLandscape(s,showPlayer=true){
    const view=navigation.cameraFrame(C,s);
    const overhead=s.mode==='vault';
    ctx.save();ctx.beginPath();ctx.rect(0,viewport.top,C.W,viewport.height);ctx.clip();
    if(shake>0&&!motionPreference?.matches){
      // Half-pixel offsets are whole pixels on the 2x canvas. HUD and menus stay still.
      const strength=Math.min(1.5,shake*10);
      ctx.translate(Math.round(Math.sin(s.t*67)*strength*2)/2,Math.round(Math.cos(s.t*82)*strength)/2);
    }
    ctx.translate(0,-renderViewY(s.room));
    const lightBlocks=[];
    // Paint both pieces of terrain first. The player and projectiles can straddle their seam.
    for(const layer of view.rooms){
      const here=layer.room===s.room;
      const region=here?s:C.previewRoom(s,layer.room);
      const terrain=C.solids(region);
      if(showPlayer){
        const offset=layer.x+view.x;
        for(const b of terrain)lightBlocks.push(here?b:{x:b.x+offset,y:b.y,w:b.w,h:b.h});
      }
      ctx.save();ctx.translate(layer.x,0);
      ctx.beginPath();ctx.rect(0,-C.H,C.W,3*C.H);ctx.clip();
      // The illustrations and material faces have continuous tones. Filter their
      // 2x caches on larger displays; the actor sheets keep their pixel sampling.
      ctx.imageSmoothingEnabled=backingScale>2;
      if(overhead)vaultScene(region);else sideScene(region,terrain);
      ctx.imageSmoothingEnabled=false;
      if(!motionPreference?.matches)lightTerrain(terrain,region.shots);
      if(!here){
        ctx.fillStyle='#051822';
        for(const e of region.enemies)contactShadow(e,terrain,false);
        drawCollectibles(region);
        for(const e of region.enemies)enemy(e);
        for(const shot of region.shots)drawProjectile(shot,region);
        repeaterDevice(region);
      }
      ctx.restore();
    }
    ctx.translate(-view.x,0);
    const blocks=C.solids(s);
    if(showPlayer)window.DeepRelayWorklights?.draw(ctx,s,lightBlocks);
    drawContacts(s);
    ctx.save();ctx.fillStyle='#051822';
    if(s.parked&&!overhead)contactShadow(s.parked,blocks,false,true);
    for(const e of s.enemies)contactShadow(e,blocks,overhead);
    if(showPlayer)contactShadow(s.p,blocks,overhead,s.mode==='rover');ctx.restore();
    if(s.parked&&!overhead)rover({...s.parked,face:s.parked.face||1},s.flags.magnet,true);
    echoSurvey(s);
    ctx.save();
    drawCollectibles(s);
    if(weaponFX)weaponFX.drawTrails(ctx);
    for(const e of s.enemies)enemy(e);
    for(const shot of s.shots)drawProjectile(shot,s);
    const steadyRecovery=motionPreference?.matches&&s.p.inv>0;
    if(showPlayer&&(s.paused||s.p.inv<=0||steadyRecovery||Math.floor(s.t*14)%2===0)){
      ctx.save();if(steadyRecovery)ctx.globalAlpha=.75;
      if(s.mode==='rover')rover(s.p,s.flags.magnet);else pilot(s.p,s.mode==='vault');
      ctx.restore();
    }
    repeaterDevice(s);
    if(s.p.stunUntil>s.t)stunSparks(s.p,s.t);
    drawCues(s);
    if(weaponFX)weaponFX.draw(ctx,s,C.muzzle(s));ctx.restore();
    waterReflections(s,-view.x);ctx.restore();
  }

  function captureLandscape(){
    const frame=document.createElement('canvas');
    frame.width=canvas.width;frame.height=viewport.height*backingScale;
    frame.getContext('2d').drawImage(canvas,0,viewport.top*backingScale,frame.width,frame.height,0,0,frame.width,frame.height);
    return frame;
  }

  function screenOccluders(s){
    const view=navigation.cameraFrame(C,s),dy=renderViewY(s.room);
    const blocks=[];
    for(const layer of view.rooms){
      const region=layer.room===s.room?s:C.previewRoom(s,layer.room);
      for(const b of C.solids(region)){
        const left=Math.max(0,layer.x+b.x),right=Math.min(C.W,layer.x+b.x+b.w);
        const top=Math.max(viewport.top,b.y-dy),bottom=Math.min(viewport.top+viewport.height,b.y+b.h-dy);
        if(left<right&&top<bottom)blocks.push({x:left,y:top,w:right-left,h:bottom-top});
      }
    }
    return blocks;
  }

  function drawIncline(fromX,fromY,toX,toY,car,progress){
    // These stations are offset horizontally. The carriage follows the same
    // sloping rails in either direction as the camera rises or descends.
    ctx.save();ctx.globalAlpha=Math.min(1,progress*9,(1-progress)*9);
    for(const side of [-13,13]){
      line(fromX+side,fromY,toX+side,toY,'#17272d');
      line(fromX+side+1,fromY,toX+side+1,toY,'#a79a78');
    }
    for(let tie=0;tie<=12;tie++){
      const t=tie/12,x=fromX+(toX-fromX)*t,y=fromY+(toY-fromY)*t;
      line(x-15,y,x+15,y,'#55656a');
    }
    const floor=car.y+car.h;
    r(car.x-5,floor,car.w+10,4,'#34464a');
    line(car.x-5,floor,car.x+car.w+4,floor,'#ddbd7b');
    for(let i=0;i<car.w;i+=8)r(car.x+i,floor+1,4,2,'#b78651');
    ctx.restore();
  }

  function drawEntrancePrompt(s,prompt,locked){
    const p=s.p,view=navigation.cameraFrame(C,s);
    const center=p.x+p.w/2-view.x,top=p.y-renderViewY(s.room);
    ctx.save();ctx.font='7px Consolas, "Courier New", monospace';
    const width=Math.ceil(ctx.measureText(controlText(prompt)).width)+12;
    const x=Math.max(3,Math.min(C.W-width-3,Math.round(center-width/2)));
    const y=Math.max(viewport.top+12,Math.min(viewport.top+viewport.height-13,Math.round(top<viewport.top+49?top+p.h+7:top-36)));
    const color=locked?palette.ochre:palette.mint;
    r(x,y,width,12,'#12292f');r(x,y,2,12,color);r(x+2,y+11,width-2,1,'#507371');
    text(prompt,x+6,y+2,color,7);ctx.restore();
  }
  function drawWorld(s,prompt,locked){
    if(!crossing){
      drawLandscape(s);
      if(prompt)drawEntrancePrompt(s,prompt,locked);
    }else{
      if(!crossing.arrival){
        drawLandscape(s,!crossing.traveller);
        crossing.arrival=captureLandscape();
        if(crossing.traveller)crossing.arrivalBlocks=screenOccluders(s);
      }
      const frame=navigation.transitionFrame(crossing.route,crossing.time/crossing.duration,crossing.reduced);
      ctx.save();ctx.beginPath();ctx.rect(0,viewport.top,C.W,viewport.height);ctx.clip();
      r(0,viewport.top,C.W,viewport.height,palette.deep);
      ctx.drawImage(crossing.arrival,frame.arriving.x,viewport.top+frame.arriving.y,C.W,viewport.height);
      ctx.globalAlpha=frame.departing.opacity;
      ctx.drawImage(crossing.departure,frame.departing.x,viewport.top+frame.departing.y,C.W,viewport.height);
      if(crossing.traveller){
        // One vehicle crosses the threshold, even when both rooms are on screen.
        const p=crossing.traveller,progress=crossing.time/crossing.duration;
        const ease=progress*progress*(3-2*progress);
        const toX=s.p.x-navigation.cameraFrame(C,s).x,toY=s.p.y-renderViewY(s.room);
        ctx.globalAlpha=1;
        const car={...s.p,x:p.x+(toX-p.x)*ease,y:p.y+(toY-p.y)*ease,face:p.face};
        if(crossing.route.style==='lift'&&crossing.route.kind!=='drop'){
          const half=car.w/2;
          drawIncline(p.x+half+frame.departing.x,p.y+car.h+frame.departing.y,
            toX+half+frame.arriving.x,toY+car.h+frame.arriving.y,car,progress);
        }
        const beamBlocks=[];
        for(const [blocks,shift] of [[crossing.departureBlocks,frame.departing],[crossing.arrivalBlocks,frame.arriving]]){
          for(const b of blocks)beamBlocks.push({x:b.x+shift.x,y:b.y+shift.y,w:b.w,h:b.h});
        }
        window.DeepRelayWorklights?.draw(ctx,{mode:'rover',p:car},beamBlocks);
        rover(car,s.flags.magnet);
      }
      ctx.restore();
    }
    hud(s);
  }
  function draw(s){
    ctx.imageSmoothingEnabled=false;ctx.clearRect(0,0,C.W,C.H);
    const entrance=showingActions(s)?C.entranceAt(s):null;
    const locked=entrance?.action==='locked';
    const prompt=entrance?(locked?'':'[E] ')+entrance.label:'';
    if(!started && s.paused && !s.won)launchCard(s);
    else drawWorld(s,prompt,locked);
    if(started&&s.paused&&!s.won){
      overlay('PAUSED',lastInput==='touch'?'Tap Resume to continue':lastInput==='gamepad'?'Press Start or click to resume':'Press Enter or click to resume');
    }
    if(s.map)mapScene(s);
    if(s.won)overlay('RELAY RESTORED','Press '+(lastInput==='touch'?'Use':lastInput==='gamepad'?'B':'E')+' to keep exploring',(s.visited||[]).length+'/'+roomCount+' rooms · '+(s.signals||[]).length+'/3 signals');
    document.getElementById('pause').textContent=s.paused?(started?'Resume':loadedSave?'Continue':'Play'):'Pause';
    if(repeaterButton)repeaterButton.hidden=!s.flags.repeater;
    const controller=lastInput==='gamepad';
    let status=controlText(prompt||(s.messageTime>0?s.message:C.objective(s)));
    if(s.map)status=lastInput==='touch'?'Map open. Tap Map to close.':controller?'Map open. Press View or click the game to close.':'Map open. Press M or click the game to close.';
    if(s.paused)status=started?'Paused. Choose Resume to continue.':rehearsal!==null?'Choose Play to start at the '+C.NAMES[rehearsal]+' beacon.':loadedSave?'Saved checkpoint ready. Choose Continue.':'Choose Play to start the rover at Service Dock.';
    if(s.won)status='Relay restored. Press '+(lastInput==='touch'?'Use':controller?'B':'E')+' to keep exploring.';
    const caption=document.getElementById('status');if(caption.textContent!==status)caption.textContent=status;
    const saveLabel=document.getElementById('save-status');if(saveLabel){const label=rehearsal!==null?C.NAMES[rehearsal]+' rehearsal. Progress lasts for this session.':storageAvailable?'Progress saves at beacons and upgrades.':'Storage unavailable. Progress lasts for this session.';if(saveLabel.textContent!==label)saveLabel.textContent=label;}
    const padLabel=document.getElementById('controller-status');if(padLabel){const label=lastInput==='touch'?'Touch controls active. Slide the direction pad while holding an action.':padStatus.connected?(!started?'Controller connected · Click Play or Continue first':document.activeElement!==canvas?'Controller connected · Click the game to control':padStatus.armed?'Controller ready · A jump · X fire · Y charge · B interact':'Controller connected · release controls to continue'):'Keyboard ready · Press a controller button to connect';if(padLabel.textContent!==label)padLabel.textContent=label;}
  }
  function targetViewY(s){
    if(interior(s.room))return 0;
    let target=Math.max(-20,Math.min(40,(s.p.y-90)/72*40));
    if(s.room===22)target=Math.min(target,Math.max(-212,s.p.y-85));
    if(s.room===5)target=Math.min(target,9);
    if(s.mode==='rover'){
      const muzzle=C.muzzle(s);
      if(muzzle.dy<0)target=Math.min(target,muzzle.y-30);
    }
    return target;
  }

  function events(s,from,before){
    let save=false;
    const recovery=s.events.some(e=>e.type==='recovery'||e.type==='death');
    for(const e of s.events){
      if(['checkpoint','upgrade','health-upgrade','win','room','destroy','signal','relay','receiver-recorded','bell-break','ore-dispatch','ore-dock'].includes(e.type))save=true;
      if(e.type==='ore-dock'&&s.room!==8)continue;
      const x=Number.isFinite(e.x)?e.x:s.p.x+s.p.w/2,y=Number.isFinite(e.y)?e.y:s.p.y+8;
      const effect={...e,x,y,coil:!!s.flags.pulseCoil,pilot:e.pilot??(s.mode!=='rover')};
      if(e.type==='jump')effect.pool=shallowWater(s,y);
      if(e.type==='room'){
        const route=recovery?null:C.passage(from,s.room);
        if(route?.style!=='scroll'){
          shake=0;
          if(audioEngine)audioEngine.clear();
          if(route&&started){
            const reduced=!!motionPreference?.matches;
            let traveller=null;
            if(!reduced&&before?.mode==='rover'&&s.mode==='rover'&&route.style!=='hatch'){
              traveller={x:before.p.x-navigation.cameraFrame(C,before).x,y:before.p.y-renderViewY(from),face:before.p.face};
            }
            if(before)drawLandscape(before,!traveller);
            crossing={route,reduced,time:0,duration:navigation.transitionDuration(route,reduced),departure:captureLandscape(),arrival:null,
              departureBlocks:traveller?screenOccluders(before):null,traveller};
          }else crossing=null;
          viewY=targetViewY(s);
        }
      }
      recordCue(effect,s);
      if(e.type==='impact'&&e.ram)window.DeepRelayPress?.impact(s,e);
      if(weaponFX)weaponFX.emit(effect,s);
      const heard=audioEngine&&audioEngine.play(effect);
      if(heard&&music&&(e.type==='receiver-pulse'||e.type==='guardian-pulse'||e.type==='puddle-charge')){
        // Briefly clear room for the warning, then restore the groove between pulses.
        music.duck(.53,.15);
      }
      if(heard&&music&&e.type==='arc-lock')music.duck(.44,.28);
      if(heard&&music&&e.type==='bell-lock')music.duck(.52,.22);
      if(heard&&music&&e.type==='ore-dock')music.duck(.68,.23);
      if(e.type==='shot'||e.type==='charge-shot'){
        const charged=e.type==='charge-shot';
        recoil=effect.pilot?(charged?.0825:.044):(charged?.175:.135);
      }
      if(e.type==='hurt')shake=.14;
      if((e.type==='charge-shot'&&!effect.pilot)||e.type==='bell-break')shake=Math.max(shake,.08);
      if(e.type==='charge-shot'||e.type==='destroy'||e.type==='hurt'){if(music&&music.duck)music.duck(e.type==='destroy'?.55:.72,e.type==='destroy'?.24:.14);}
    }
    if(save)saveProgress();
  }

  let contactDistance=0,wheelTravel=0,strideTravel=0;
  function movementContact(s, previous, x0, y0, room) {
    const p=s.p, overhead=s.mode==='vault';
    if(previous===p&&!s.won){
      // The collision simulation wraps a room's local X at a scrolling seam.
      // Transfers reposition a fresh actor and must not roll the tires on a lift.
      const dx=p.x-x0+(room===s.room?0:(C.passage(room,s.room)?.dx||0)*C.W),dy=p.y-y0;
      if(s.mode==='rover')wheelTravel+=p.climbing?-dy*p.wallSide:dx;
      else if(overhead||p.grounded){
        const along=overhead?dx*p.aimX+dy*p.aimY:dx*p.face;
        strideTravel+=(along<0?-1:1)*Math.hypot(dx,dy);
      }
    }else if(s.mode!=='rover')strideTravel=0;
    if(s.won || room!==s.room || previous!==p ||
       (!overhead && !p.grounded && !p.climbing)) {
      contactDistance=0;
      return;
    }
    const travel=Math.hypot(p.x-x0,p.y-y0);
    if(travel>5){contactDistance=0;return;}
    contactDistance+=travel;
    const pilot=s.mode!=='rover', interval=pilot?19:29;
    if(contactDistance<interval)return;
    contactDistance%=interval;
    const x=p.x+p.w/2,y=p.y+p.h,pool=shallowWater(s,y);
    const trackX=pilot?x:x-Math.sign(p.vx)*13;
    const support=overhead||p.climbing?null:C.solids(s).find(b=>Math.abs(b.y-y)<1 && trackX>=b.x && trackX<b.x+b.w);
    const metal=overhead||p.climbing||!!support?.metal;
    const wet=!!pool&&trackX>=pool.left&&trackX<pool.right;
    if(audioEngine?.effectsEnabled)audioEngine.play({type:pilot?'step':'tread',x,y,metal,pilot,wet,magnetic:!!p.climbing});
    if(p.climbing){
      rememberEffect(contactMarks,{x:p.wallSide>0?p.x+p.w:p.x,y:p.y+p.h/2+12,wall:p.wallSide},s.t,.27);
    }else if(overhead){
      const angle=Math.atan2(p.y-y0,p.x-x0);
      const bootX=x-Math.sin(angle)*nextBoot*2,bootY=y+Math.cos(angle)*nextBoot*2;
      nextBoot*=-1;
      rememberEffect(contactMarks,{x:bootX,y:bootY,overhead,angle},s.t,1.15);
    }else if(support){
      const zone=C.WORLD_ROOMS[s.room].zone;
      const leaves=!wet&&!metal&&(support.structure==='root'||(zone==='canopy'||zone==='moss')&&y===C.FLOOR);
      rememberEffect(contactMarks,{x:trackX-2,y,metal,wet,pilot,leaves,direction:Math.sign(p.vx),phase:trackX*.2,
        left:Math.max(support.x,wet?pool.left:support.x),right:Math.min(support.x+support.w,wet?pool.right:support.x+support.w)},s.t,wet?.45:.95);
    }
  }
  function tick(time){
    const elapsed=last?Math.min((time-last)/1000,.1):0;last=time;accumulator+=elapsed;
    while(accumulator>=1/60){
      const previous=state.p,x0=previous.x,y0=previous.y;
      const grounded=previous.grounded,fallSpeed=previous.vy,room=state.room,actions=input();
      if(actions.pausePressed&&!state.paused||actions.mapPressed&&!state.map){cancelInputCharge();touch?.clear();actions.charge=false;}
      if(crossing&&!actions.recoverPressed){
        if(actions.pausePressed)state.paused=!state.paused;
        if(actions.mapPressed)state.map=!state.map;
        if(!state.paused&&!state.map){
          crossing.time+=1/60;
          if(crossing.time>=crossing.duration)crossing=null;
        }
        pressed.clear();syncMusic();accumulator-=1/60;continue;
      }
      const atThreshold=actions.interactPressed||previous.x<6||previous.x+previous.w>C.W-6||previous.y>194;
      const before=atThreshold?{...state,p:{...previous}}:null;
      C.step(state,actions,1/60);if(!state.paused)started=true;events(state,room,before);pressed.clear();
      if(!state.paused&&!state.map){
        movementContact(state,previous,x0,y0,room);
        const target=targetViewY(state);viewY+=(target-viewY)*.12;if(Math.abs(target-viewY)<.02)viewY=target;
        if(state.mode==='rover'){const aimMuzzle=C.muzzle(state);if(aimMuzzle.dy<0)viewY=Math.min(viewY,aimMuzzle.y-30);}
        if(state.mode!=='vault'&&!grounded&&state.p.grounded&&fallSpeed>30&&room===state.room){
          landing=.12;
          const x=state.p.x+state.p.w/2,y=state.p.y+state.p.h;
          const metal=C.solids(state).some(b=>b.metal&&b.y===y&&b.x<state.p.x+state.p.w&&b.x+b.w>state.p.x);
          const pool=shallowWater(state,y);
          const effect={type:'land',x,y,pool,wet:!!pool&&x>=pool.left&&x<=pool.right,metal,pilot:state.mode==='pilot'};
          if(state.room===17){
            const root=C.SPAN_ROOTS.find(b=>Math.abs(b.y-y)<1&&b.x<state.p.x+state.p.w&&b.x+b.w>state.p.x);
            if(root){
              const contact=Math.max(root.x,Math.min(root.x+root.w,x));
              window.DeepRelayLandmarks?.touchGlass(state,contact,fallSpeed);
              effect.glass=true;
            }
          }
          if(weaponFX)weaponFX.emit(effect,state);if(audioEngine)audioEngine.play(effect);
        }
        recoil=Math.max(0,recoil-1/60);landing=Math.max(0,landing-1/60);shake=Math.max(0,shake-1/60);
        emission+=1/60;if(emission>.12&&state.mode==='rover'&&!state.won){
          emission=0;
          if(weaponFX&&Math.abs(state.p.vx)>30&&state.p.grounded){
            const face=Math.sign(state.p.vx),x=state.p.x+state.p.w/2-face*14,y=state.p.y+state.p.h;
            const pool=shallowWater(state,y);
            if(pool&&x>=pool.left&&x<=pool.right)weaponFX.emit({type:'tire-spray',x,y,dx:-face,pool},state);
            else weaponFX.emit({type:'exhaust',x,y:y-2},state);
          }
        }
        if(weaponFX)weaponFX.update(1/60,false,state.shots);if(audioEngine)audioEngine.setCharge((state.charge||0)/(C.chargeTime?C.chargeTime(state):.6),!!state.charging);
      }
      syncMusic();accumulator-=1/60;
    }
    draw(state);requestAnimationFrame(tick);
  }
  if(new URLSearchParams(location.search).has('test')) window.__deepRelay={get state(){return state;},get controls(){return{source:lastInput,chargeBlocked,...padStatus};},get viewY(){return renderViewY(state.room);},get camera(){return{...navigation.cameraFrame(C,state),y:renderViewY(state.room),zoom:2,viewport:{top:25,bottom:201}};},get crossing(){return crossing&&{style:crossing.route.style,progress:crossing.time/crossing.duration};},environment:E,hud:HUD,core:C,music,audio:audioEngine,weaponFX,weaponAssets:WFX,sprites:S,step:(i,dt)=>C.step(state,i,dt),draw:()=>draw(state),worldToScreen:(x,y)=>({x:x-navigation.cameraFrame(C,state).x,y:y-renderViewY(state.room)})};
  requestAnimationFrame(tick);
})();
