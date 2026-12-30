(() => {
  const tg = window.Telegram?.WebApp;
  try { tg?.ready(); tg?.expand(); tg?.setHeaderColor?.("#1b0b22"); tg?.setBackgroundColor?.("#1b0b22"); } catch (_) {}

  const $ = (id) => document.getElementById(id);
  const intro = $("intro"), heartScreen = $("heartScreen"), finalScreen = $("finalScreen");
  const heartCanvas = $("heartCanvas"), nameCanvas = $("nameCanvas"), scene = $("scene");
  const heartCtx = heartCanvas.getContext("2d", { alpha: true });
  const nameCtx = nameCanvas.getContext("2d", { alpha: true });
  const sceneCtx = scene.getContext("2d", { alpha: true });
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const DPR_LIMIT = 1.65;
  let dpr = 1, W = 0, H = 0, running = true, phase = "intro";
  let taps = 0, heartParticles = [], ambient = [], burst = [], nameParticles = [];
  let last = 0, elapsed = 0, pulse = 0, exploding = false, nameProgress = 0;
  let raf = 0;

  const rand = (a,b) => a + Math.random()*(b-a);
  const clamp = (v,a,b) => Math.max(a,Math.min(b,v));
  const palette = ["#ff6b9f","#ff3f73","#ff9a66","#f34caa","#b56cff","#ffb4d9"];

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, DPR_LIMIT);
    W = window.innerWidth; H = window.innerHeight;
    for (const c of [scene, heartCanvas, nameCanvas]) {
      const r = c.getBoundingClientRect();
      c.width = Math.max(1, Math.floor(r.width*dpr));
      c.height = Math.max(1, Math.floor(r.height*dpr));
    }
    sceneCtx.setTransform(dpr,0,0,dpr,0,0);
    heartCtx.setTransform(dpr,0,0,dpr,0,0);
    nameCtx.setTransform(dpr,0,0,dpr,0,0);
    seedHeart();
    seedAmbient();
    if (phase === "final") makeNameParticles();
  }
  function heartPoint(t) {
    const x = 16*Math.pow(Math.sin(t),3);
    const y = -(13*Math.cos(t)-5*Math.cos(2*t)-2*Math.cos(3*t)-Math.cos(4*t));
    return {x,y};
  }
  function insideHeart(x,y) {
    const xx=x/16, yy=y/16;
    const a=xx*xx+yy*yy-1;
    return a*a*a-xx*xx*yy*yy*yy <= 0;
  }
  function seedHeart() {
    heartParticles=[];
    const rect=heartCanvas.getBoundingClientRect();
    const scale=Math.min(rect.width/40,rect.height/39)*.88;
    const cx=rect.width/2, cy=rect.height/2-rect.height*.025;
    const step = Math.max(1.7, 2.25*(1.1/Math.max(.75,dpr)));
    for(let y=-15.2;y<=15.2;y+=step/scale){
      for(let x=-16;x<=16;x+=step/scale){
        if(insideHeart(x,y)){
          const edge = Math.random()>.82;
          const left = x < 0;
          const hue = left ? (Math.random()>.5?"#ff7b4f":"#ff4a45") : palette[Math.floor(rand(0,5))];
          heartParticles.push({x:cx+x*scale,y:cy+y*scale,ox:cx+x*scale,oy:cy+y*scale,
            size:rand(.7,1.65),color:hue,alpha:rand(.55,.98),phase:rand(0,Math.PI*2),edge});
        }
      }
    }
  }
  function seedAmbient(){
    ambient=[];
    const count=Math.round(clamp(W*H/9500,55,115));
    for(let i=0;i<count;i++) ambient.push({
      x:rand(0,W),y:rand(0,H),vx:rand(-.18,.18),vy:rand(-.32,-.06),
      s:rand(1,3),a:rand(.2,.7),c:palette[Math.floor(rand(0,palette.length))],heart:Math.random()<.17,
      rot:rand(0,Math.PI*2),spin:rand(-.008,.008)
    });
  }
  function drawTinyHeart(ctx,x,y,s,color,alpha=1,rot=0){
    ctx.save();ctx.translate(x,y);ctx.rotate(rot);ctx.globalAlpha=alpha;ctx.fillStyle=color;
    ctx.beginPath();ctx.moveTo(0,s*.35);ctx.bezierCurveTo(-s*1.3,-s*.45,-s*.75,-s*1.25,0,-s*.58);
    ctx.bezierCurveTo(s*.75,-s*1.25,s*1.3,-s*.45,0,s*.35);ctx.fill();ctx.restore();
  }
  function drawAmbient(dt){
    sceneCtx.clearRect(0,0,W,H);
    for(const p of ambient){
      p.x+=p.vx*dt;p.y+=p.vy*dt;p.rot+=p.spin*dt;
      if(p.y<-20){p.y=H+15;p.x=rand(0,W)}
      if(p.x<-15)p.x=W+10;if(p.x>W+15)p.x=-10;
      sceneCtx.save();sceneCtx.shadowBlur=p.s*5;sceneCtx.shadowColor=p.c;
      if(p.heart) drawTinyHeart(sceneCtx,p.x,p.y,p.s*2.1,p.c,p.a,p.rot);
      else {sceneCtx.globalAlpha=p.a;sceneCtx.fillStyle=p.c;sceneCtx.beginPath();sceneCtx.arc(p.x,p.y,p.s*.55,0,Math.PI*2);sceneCtx.fill();}
      sceneCtx.restore();
    }
    if(phase==="burst" || phase==="final"){
      for(const p of burst){
        p.x+=p.vx*dt;p.y+=p.vy*dt;p.vx*=Math.pow(.986,dt/16.7);p.vy*=Math.pow(.986,dt/16.7);p.life-=dt/1000;
        if(p.heart)drawTinyHeart(sceneCtx,p.x,p.y,p.s,p.c,clamp(p.life,0,1),p.rot);
        else {sceneCtx.save();sceneCtx.globalAlpha=clamp(p.life,0,1);sceneCtx.fillStyle=p.c;sceneCtx.shadowBlur=10;sceneCtx.shadowColor=p.c;sceneCtx.fillRect(p.x,p.y,p.s,p.s);sceneCtx.restore();}
      }
      burst=burst.filter(p=>p.life>0);
    }
  }
  function drawHeart(time){
    const r=heartCanvas.getBoundingClientRect(),w=r.width,h=r.height;
    heartCtx.clearRect(0,0,w,h);
    if(exploding || phase==="burst" || phase==="final") return;
    const centerX=w/2, centerY=h/2-h*.025;
    const scale=Math.min(w/40,h/39)*.88;
    const pFactor = 1 + Math.sin(time*.0038)*.012 + pulse*.12;
    heartCtx.save();heartCtx.translate(centerX,centerY);heartCtx.scale(pFactor,pFactor);heartCtx.translate(-centerX,-centerY);
    heartCtx.globalCompositeOperation="lighter";
    for(const p of heartParticles){
      const twinkle=.72+.28*Math.sin(time*.002+p.phase);
      const x=p.ox, y=p.oy;
      heartCtx.globalAlpha=p.alpha*twinkle;
      heartCtx.fillStyle=p.color;heartCtx.shadowColor=p.color;heartCtx.shadowBlur=p.edge?10:4;
      heartCtx.fillRect(x-p.size/2,y-p.size/2,p.size,p.size);
    }
    // a soft luminous silhouette behind the pixel heart
    heartCtx.globalAlpha=.13;heartCtx.shadowBlur=38;heartCtx.shadowColor="#ff4d9d";
    heartCtx.fillStyle="#ff4d9d";
    heartCtx.beginPath();
    for(let i=0;i<=100;i++){const pt=heartPoint(i/100*Math.PI*2);const x=centerX+pt.x*scale,y=centerY+pt.y*scale;if(i===0)heartCtx.moveTo(x,y);else heartCtx.lineTo(x,y)}
    heartCtx.closePath();heartCtx.fill();
    heartCtx.restore();
  }
  function makeBurst(){
    const r=heartCanvas.getBoundingClientRect(),cx=r.width/2,cy=r.height/2-r.height*.025;
    const scale=Math.min(r.width/40,r.height/39)*.88;
    burst=[];
    for(const p of heartParticles){
      const dx=p.ox-cx,dy=p.oy-cy,dist=Math.hypot(dx,dy)||1;
      const speed=rand(1.1,5.2);
      burst.push({x:p.ox,y:p.oy,vx:dx/dist*speed+rand(-1.1,1.1),vy:dy/dist*speed+rand(-1.1,1.1),
        s:rand(.8,2.3),c:p.color,life:rand(1.6,3.4),heart:Math.random()<.035,rot:rand(0,6)});
    }
    for(let i=0;i<95;i++)burst.push({x:cx,y:cy,vx:rand(-7,7),vy:rand(-7,7),s:rand(2,5),c:palette[Math.floor(rand(0,palette.length))],life:rand(1,2.2),heart:Math.random()<.35,rot:rand(0,6)});
  }
  function makeNameParticles(){
    const r=nameCanvas.getBoundingClientRect(),w=r.width,h=r.height;
    nameCanvas.width=Math.max(1,Math.floor(w*dpr));nameCanvas.height=Math.max(1,Math.floor(h*dpr));
    nameCtx.setTransform(dpr,0,0,dpr,0,0);
    const off=document.createElement("canvas");off.width=Math.floor(w*2);off.height=Math.floor(h*2);
    const c=off.getContext("2d");
    c.fillStyle="#fff";c.textAlign="center";c.textBaseline="middle";
    let fs=Math.min(h*1.02,w*.23);
    c.font=`800 ${fs*2}px Manrope, sans-serif`;
    while(c.measureText("Лерочка").width>w*1.86 && fs>18){fs-=2;c.font=`800 ${fs*2}px Manrope, sans-serif`}
    c.fillText("Лерочка",off.width/2,off.height/2+fs*.04);
    const data=c.getImageData(0,0,off.width,off.height).data;
    nameParticles=[];
    for(let y=0;y<off.height;y+=4){
      for(let x=0;x<off.width;x+=4){
        if(data[(y*off.width+x)*4+3]>100){
          nameParticles.push({tx:x/2,ty:y/2,x:rand(0,w),y:rand(-h,h*2),s:rand(.7,1.7),
            c:x<off.width*.43?"#ff985f":palette[Math.floor(rand(0,palette.length))],a:rand(.55,1),delay:rand(0,.48)});
        }
      }
    }
  }
  function drawName(dt){
    const r=nameCanvas.getBoundingClientRect(),w=r.width,h=r.height;
    nameCtx.clearRect(0,0,w,h);nameProgress=clamp(nameProgress+dt/2200,0,1);
    const ease=1-Math.pow(1-nameProgress,3);
    for(const p of nameParticles){
      const t=clamp((ease-p.delay)/(1-p.delay),0,1);
      const x=p.x+(p.tx-p.x)*t,y=p.y+(p.ty-p.y)*t;
      nameCtx.save();nameCtx.globalAlpha=p.a*(.8+.2*Math.sin(elapsed*.002+p.tx));nameCtx.fillStyle=p.c;
      nameCtx.shadowColor=p.c;nameCtx.shadowBlur=5;
      nameCtx.fillRect(x-p.s/2,y-p.s/2,p.s,p.s);nameCtx.restore();
    }
  }
  function show(el){[intro,heartScreen,finalScreen].forEach(s=>s.classList.remove("active"));el.classList.add("active")}
  function startGift(){
    taps=0;pulse=0;exploding=false;burst=[];nameProgress=0;phase="heart";
    seedHeart();show(heartScreen);
    $("tapNote").textContent="каждое нажатие — ещё одно «люблю»";
  }
  function tapHeart(){
    if(phase!=="heart"||exploding)return;
    taps++;pulse=1;
    const r=heartCanvas.getBoundingClientRect();
    for(let i=0;i<15;i++){
      const a=rand(0,Math.PI*2),d=rand(35,105);
      burst.push({x:r.width/2+Math.cos(a)*d,y:r.height/2+Math.sin(a)*d,vx:Math.cos(a)*rand(1,3),vy:Math.sin(a)*rand(1,3),s:rand(2,5),c:palette[Math.floor(rand(0,palette.length))],life:rand(.5,1.2),heart:Math.random()<.55,rot:rand(0,6)});
    }
    if(taps>=7)$("tapNote").textContent="ещё немного… ❤️";
    if(taps>=10){
      exploding=true;phase="burst";makeBurst();
      setTimeout(()=>{phase="final";show(finalScreen);makeNameParticles();nameProgress=0;},2500);
    }
  }
  function frame(now){
    if(!running)return;
    const dt=Math.min(34,now-(last||now));last=now;elapsed+=dt;
    drawAmbient(dt);
    if(phase==="heart"){
      pulse=Math.max(0,pulse-dt/360);
      drawHeart(now);
      if(taps>=7 && !exploding){heartCanvas.style.filter=`drop-shadow(0 0 ${25+Math.sin(now*.018)*12}px #ff3e9f)`;}
    } else if(phase==="final"){drawName(dt)}
    raf=requestAnimationFrame(frame);
  }
  $("openGift").addEventListener("click",startGift);
  $("heartHit").addEventListener("click",tapHeart);
  $("replay").addEventListener("click",()=>{show(intro);phase="intro";taps=0;burst=[];});
  window.addEventListener("resize",resize,{passive:true});
  document.addEventListener("visibilitychange",()=>{if(document.hidden){cancelAnimationFrame(raf)}else{last=0;raf=requestAnimationFrame(frame)}});
  resize();raf=requestAnimationFrame(frame);
})();