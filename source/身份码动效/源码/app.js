const taobaoPage='https://pages-fast.m.taobao.com/wow/z/uniapp/1011717/last-mile-fe/end-collect-platform/identity-code';
// These are the three page routes used by QuickPickupAndroid/PickupRoutes.java.
const routes={
  cn:'cainiao://router/station_code',
  tb:'taobao://m.taobao.com/tbopen/index.html?h5Url='+encodeURIComponent(taobaoPage),
  pdd:'pinduoduo://com.xunmeng.pinduoduo/mdkd/package?tab=ID_CODE&entry_source=11'
};
const preferenceKey='identity-code.motion.appearance.v1';
const defaultHint='拖动旋转 · 长按调整';
const timeNow=()=>performance.now()/1000;

function restore() {
  let raw={};
  try {raw=JSON.parse(localStorage.getItem(preferenceKey))||{};} catch {}
  const goodOrder=Array.isArray(raw.order) && raw.order.length===3 &&
    new Set(raw.order).size===3 && raw.order.every(id=>originalOrder.includes(id));
  return {
    theme:raw.theme==='B'?'B':'A',
    angle:Number.isFinite(raw.angle)?wrap(raw.angle):0,
    order:goodOrder?raw.order:originalOrder
  };
}

class MotionApp {
  constructor(art) {
    this.phone=document.querySelector('#phone');
    this.view=new Stage(document.querySelector('#art'),art);
    this.menu=document.querySelector('#menu');
    this.trigger=document.querySelector('#appearance');
    this.hint=document.querySelector('#hint');
    this.feedback=document.querySelector('#feedback');
    this.retry=document.querySelector('#retry');
    this.hits=Object.fromEntries(Array.from(document.querySelectorAll('.hit'),b=>[b.dataset.id,b]));
    const pref=restore();
    this.rack=new Rack(pref.angle,pref.order);
    this.theme=pref.theme;
    this.springs=Object.fromEntries(originalOrder.map(id=>[id,{value:1,speed:0}]));
    this.motionQuery=matchMedia('(prefers-reduced-motion: reduce)');
    this.mobile=/Android|HarmonyOS|OpenHarmony/i.test(navigator.userAgent);
    this.gesture=null;this.pending=null;this.raf=0;this.alarm=0;this.messageUntil=0;
    this.dirty=false;this.last=timeNow();
    this.tick=this.tick.bind(this);
    this.bind();
    this.setTheme(pref.theme,false);
    this.view.canvas.setAttribute('data-ready','true');
  }
  save() {
    try {localStorage.setItem(preferenceKey,JSON.stringify({
      theme:this.theme,angle:wrap(this.rack.angle),order:this.rack.order
    }));} catch {}
    this.dirty=false;
  }
  bind() {
    const cv=this.view.canvas;
    cv.addEventListener('pointerdown',e=>this.down(e));
    cv.addEventListener('pointermove',e=>this.move(e));
    cv.addEventListener('pointerup',e=>this.up(e));
    cv.addEventListener('pointercancel',e=>{if(e.pointerId===this.gesture?.pointer)this.cancelGesture();});
    cv.addEventListener('lostpointercapture',e=>{if(e.pointerId===this.gesture?.pointer)this.cancelGesture();});
    cv.addEventListener('contextmenu',e=>e.preventDefault());
    this.trigger.addEventListener('click',()=>this.toggleMenu(this.menu.hidden));
    this.menu.addEventListener('click',e=>{
      const choice=e.target.closest('button[data-theme]');if(choice)this.setTheme(choice.dataset.theme,true);
    });
    document.addEventListener('pointerdown',e=>{
      if(!this.menu.hidden && !this.menu.contains(e.target) && !this.trigger.contains(e.target) && e.target!==cv) this.toggleMenu(false);
    });
    document.addEventListener('keydown',e=>{
      if(e.key==='Escape') {this.toggleMenu(false);this.cancelGesture();return;}
      if(!this.menu.hidden && ['ArrowUp','ArrowDown'].includes(e.key)){
        const buttons=Array.from(this.menu.querySelectorAll('button'));
        const index=buttons.indexOf(document.activeElement);
        buttons[(index+1)%2].focus();e.preventDefault();return;
      }
      if(this.theme==='B' && this.menu.hidden && ['ArrowLeft','ArrowRight'].includes(e.key)) {
        const dir=e.key==='ArrowLeft'?-1:1, id=document.activeElement?.dataset.id;
        if(e.shiftKey && id) {
          const slot=this.rack.order.indexOf(id);
          this.swap(id,this.rack.order[(slot+dir+3)%3]);
        } else {
          this.rack.angle+=dir*Math.PI/5;this.rack.calm();this.dirty=true;
          this.rack.scheduleWind(timeNow());this.wake();
        }
        e.preventDefault();
      }
    });
    for(const [id,button] of Object.entries(this.hits))button.addEventListener('click',()=>this.tap(id));
    new ResizeObserver(()=>{this.view.resize();this.paint();}).observe(this.phone);
    const motionChanged=()=>{this.rack.calm();this.rack.scheduleWind(timeNow(),true);this.wake();};
    if(this.motionQuery.addEventListener)this.motionQuery.addEventListener('change',motionChanged);
    else this.motionQuery.addListener(motionChanged);
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden) this.suspend();
      else {this.last=timeNow();this.rack.scheduleWind(this.last,true);this.wake();}
    });
    window.addEventListener('pagehide',()=>this.suspend());
    window.addEventListener('pageshow',()=>{if(!document.hidden)this.wake();});
  }
  suspend() {
    this.pending=null;this.cancelGesture();
    this.rack.calm();this.save();this.hideFeedback();
    cancelAnimationFrame(this.raf);clearTimeout(this.alarm);this.alarm=this.raf=0;
  }
  toggleMenu(open) {
    this.menu.hidden=!open;
    this.trigger.setAttribute('aria-expanded',String(open));
    if(open) {
      this.pending=null;this.cancelGesture();this.hideFeedback();
      this.menu.querySelector('[aria-checked="true"]').focus({preventScroll:true});
    } else if(this.menu.contains(document.activeElement)) this.trigger.focus({preventScroll:true});
    this.wake();
  }
  setTheme(theme,remember) {
    this.cancelGesture();this.pending=null;this.hideFeedback();
    this.rack.calm();this.rack.scheduleWind(timeNow(),true);
    for(const s of Object.values(this.springs)){s.value=1;s.speed=0;}
    this.theme=theme;this.phone.dataset.theme=theme;
    document.querySelector('meta[name="theme-color"]').content=theme==='A'?'#f6ecdf':'#ded7dd';
    for(const b of this.menu.querySelectorAll('button'))b.setAttribute('aria-checked',String(b.dataset.theme===theme));
    this.hint.hidden=theme==='A';this.hint.textContent=defaultHint;
    this.toggleMenu(false);
    if(remember)this.save();
    this.paint();this.wake();
  }
  hideFeedback(){this.feedback.hidden=true;this.retry.hidden=true;this.retry.removeAttribute('href');this.messageUntil=0;}
  tell(text,seconds=1.5,route=null) {
    this.feedback.firstElementChild.textContent=text;
    this.feedback.hidden=false;this.retry.hidden=!route;
    if(route)this.retry.href=route;else this.retry.removeAttribute('href');
    this.messageUntil=timeNow()+seconds;this.wake();
  }
  down(e) {
    if(e.button!==0 || !e.isPrimary || this.gesture)return;
    if(!this.menu.hidden){this.toggleMenu(false);return;}
    const pt=this.view.screenPoint(e), id=this.view.hit(pt.x,pt.y);
    if(this.theme==='A' && !id)return;
    this.pending=null;this.hideFeedback();
    this.rack.gust=null;this.rack.nextWind=Infinity;
    const slot=this.rack.order.indexOf(id);
    const direction=this.theme==='B' && slot>=0 && Math.cos(slots[slot]+this.rack.angle)<0 ? -1 : 1;
    this.gesture={pointer:e.pointerId,x:pt.x,y:pt.y,turn:this.rack.angle,direction,
      id,mode:'press',start:timeNow(),peer:null};
    if(this.theme==='B')this.rack.target=this.rack.angle;
    this.view.canvas.setPointerCapture(e.pointerId);
    e.preventDefault();this.wake();
  }
  move(e) {
    const g=this.gesture;
    if(!g || g.pointer!==e.pointerId)return;
    const pt=this.view.screenPoint(e), dx=pt.x-g.x, dy=pt.y-g.y;
    if(g.mode==='press' && Math.hypot(dx,dy)*this.view.cssUnit>7) {
      g.mode=this.theme==='B'?'rotate':'cancel';
    }
    if(g.mode==='rotate') {this.rack.target=g.turn+g.direction*dx/365;this.dirty=true;}
    else if(g.mode==='arrange') {g.peer=this.view.hit(pt.x,pt.y);}
    e.preventDefault();this.wake();
  }
  cancelGesture() {
    const g=this.gesture;this.gesture=null;this.rack.target=null;
    if(g && this.view.canvas.hasPointerCapture(g.pointer))this.view.canvas.releasePointerCapture(g.pointer);
    this.hint.textContent=defaultHint;
    if(g){this.rack.scheduleWind(timeNow());this.wake();}
  }
  up(e) {
    const g=this.gesture;if(!g || g.pointer!==e.pointerId)return;
    this.move(e);
    const pt=this.view.screenPoint(e), dest=this.view.hit(pt.x,pt.y);
    // Capture the last bit of a fast swipe even between two display frames.
    if(g.mode==='rotate' && this.rack.target!==null) {
      const gap=this.rack.target-this.rack.angle;
      if(this.motionQuery.matches){this.rack.angle=this.rack.target;this.rack.speed=0;}
      else {this.rack.angle+=gap*.28;this.rack.speed=clamp(this.rack.speed+gap*2.1,-4.6,4.6);}
    }
    this.cancelGesture();
    if(g.mode==='press' && g.id && dest===g.id) this.tap(g.id);
    else if(g.mode==='arrange' && dest && dest!==g.id) this.swap(g.id,dest);
    if(g.mode==='rotate')this.save();
    if(g.mode==='rotate' && this.rack.speed!==0)this.dirty=true;
    this.wake();
  }
  swap(a,b) {
    const i=this.rack.order.indexOf(a), j=this.rack.order.indexOf(b);
    if(i<0 || j<0 || i===j)return;
    [this.rack.order[i],this.rack.order[j]]=[this.rack.order[j],this.rack.order[i]];
    if(!this.motionQuery.matches){this.rack.pendants[i].rate=-.23;this.rack.pendants[j].rate=.23;}
    this.save();this.tell('吊牌位置已保存',1.2);this.paint();
  }
  tap(id) {
    if(this.pending || !this.menu.hidden)return;
    const reduced=this.motionQuery.matches;
    if(!reduced && this.theme==='A') {
      this.springs[id].value=Math.min(this.springs[id].value,.947);
      this.springs[id].speed=2.6;
    } else if(!reduced) {
      this.rack.pendants[this.rack.order.indexOf(id)].rate+=.47;
    }
    const delay=reduced ? .025 : (this.theme==='A' ? .25 : .21);
    this.pending={id,at:timeNow()+delay};
    this.wake();
  }
  launch(id) {
    if(!this.mobile){this.tell('跳转预览 · '+names[id]+'身份码',1.65);return;}
    this.save();
    this.tell('若未打开'+names[id],6,routes[id]);
    try {window.location.assign(routes[id]);} catch {this.tell('请点此打开'+names[id],6,routes[id]);}
  }
  paint() {
    if(this.theme==='A')this.view.drawA(this.springs);
    else this.view.drawB(this.rack,this.gesture?.mode==='arrange'?(this.gesture.peer||this.gesture.id):null);
    // The visible artwork handles precise hit tests. These buttons provide
    // the same destinations and positions to keyboard and screen readers.
    for(const {id,points} of this.view.boxes) {
      const xs=points.map(p=>p.x), ys=points.map(p=>p.y);
      const left=Math.min(...xs),top=Math.min(...ys);
      const pct=(n,extent)=>(n/extent*100).toFixed(2)+'%';
      const style=this.hits[id].style;
      style.left=pct(left,1024);style.top=pct(top,this.view.height);
      style.width=pct(Math.max(...xs)-left,1024);style.height=pct(Math.max(...ys)-top,this.view.height);
    }
  }
  wake() {
    if(document.hidden)return;
    clearTimeout(this.alarm);this.alarm=0;
    if(!this.raf)this.raf=requestAnimationFrame(this.tick);
  }
  tick(stamp) {
    this.raf=0;
    const now=stamp/1000, elapsed=clamp(now-this.last,0,.075), reduced=this.motionQuery.matches;
    this.last=now;
    const g=this.gesture;
    if(this.theme==='B' && g?.mode==='press' && g.id && now-g.start>=.52) {
      g.mode='arrange';this.rack.target=null;this.rack.speed=0;
      this.hint.textContent='拖到另一张吊牌换位 · 松手保存';
    }
    if(this.theme==='B' && !g && this.menu.hidden)this.rack.weather(now,reduced);
    const steps=Math.max(1,Math.ceil(elapsed*120)), dt=elapsed/steps;
    for(let i=0;i<steps;i++){
      if(this.theme==='B')this.rack.step(dt,now-elapsed+(i+1)*dt,reduced);
      else for(const [id,s] of Object.entries(this.springs)){
        const target=!reduced && g?.mode==='press' && g.id===id ? .945 : 1;
        if(reduced){s.speed=0;s.value=1;continue;}
        s.speed+=dt*(370*(target-s.value)-17*s.speed);
        s.value+=dt*s.speed;
        if(Math.abs(s.value-target)<.00015 && Math.abs(s.speed)<.002){s.value=target;s.speed=0;}
      }
    }
    this.paint();
    if(this.pending && now>=this.pending.at) {const {id}=this.pending;this.pending=null;this.launch(id);}
    if(this.messageUntil && now>=this.messageUntil)this.hideFeedback();
    const active=this.theme==='B'?this.rack.moving():Object.values(this.springs).some(s=>s.speed!==0);
    if(g || active || this.pending){this.wake();return;}
    if(this.dirty)this.save();
    const wind=this.theme==='B' && !reduced && this.menu.hidden ? this.rack.nextWind : Infinity;
    const deadline=Math.min(wind,this.messageUntil||Infinity);
    if(Number.isFinite(deadline))this.alarm=setTimeout(()=>this.wake(),Math.max(16,(deadline-now)*1000));
  }
}

let motionApp;
prepareArt(artSources).then(art=>{motionApp=new MotionApp(art);}).catch(()=>{
  const message=document.querySelector('#feedback');
  message.firstElementChild.textContent='图像载入失败，请重新打开预览。';message.hidden=false;
});
