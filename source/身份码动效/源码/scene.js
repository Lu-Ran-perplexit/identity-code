const TAU = Math.PI * 2;
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const slots = [-2.27, .042, 2.27];
const supportAngles = [-2.565, -.284, 2.665];
const names = {pdd:'拼多多',cn:'菜鸟',tb:'淘宝'};
const originalOrder = ['pdd','cn','tb'];

// The wheel, its overhead suspension and its three mounting positions rotate
// as one assembly. Rings never have to pass through a fixed support socket.
function railAt(angle) {
  const depth=Math.cos(angle), lateral=Math.sin(angle);
  return {x:511+437*lateral, y:363-88*depth-5*lateral,
    s:.802+.198*depth, depth, lateral};
}

class Rack {
  constructor(angle, order) {
    this.angle=angle;
    this.order=order.slice();
    this.speed=0;
    this.target=null;
    this.pendants=slots.map(()=>({roll:0,rate:0,twist:0,twistRate:0}));
    this.nextWind=Infinity;
    this.gust=null;
  }
  calm() {
    this.speed=0;
    this.target=null;
    for(const p of this.pendants) {p.roll=0;p.rate=0;p.twist=0;p.twistRate=0;}
    this.gust=null;
  }
  scheduleWind(now, first=false) {
    this.gust=null;
    this.nextWind=now+(first?2.5:5.8)+Math.random()*(first?2:5.5);
  }
  weather(now, reduced) {
    if(reduced || this.target!==null) return;
    if(!this.gust && now>=this.nextWind) {
      this.gust={start:now, duration:1.25+Math.random()*.7,
        force:(Math.random()<.5?-1:1)*(1.35+Math.random()*.6)};
    }
    if(this.gust && now>this.gust.start+this.gust.duration+.24) this.scheduleWind(now);
  }
  step(dt,now,reduced) {
    if(reduced) {
      if(this.target!==null) this.angle=this.target;
      this.speed=0;
      return;
    }
    const accel=this.target===null ? -3.8*this.speed :
      clamp(310*(this.target-this.angle)-32*this.speed,-47,47);
    this.speed=clamp(this.speed+accel*dt,-5.2,5.2);
    if(this.target===null && Math.abs(this.speed)<.002) this.speed=0;
    this.angle+=this.speed*dt;
    this.pendants.forEach((p,i)=>{
      const pos=railAt(this.angle+slots[i]);
      // A moving pivot accelerates the load in the opposite screen direction.
      // Gravity pulls it back; the swivel damps roll and twist separately.
      const pivotAccel=437*(pos.depth*accel-pos.lateral*this.speed*this.speed);
      let wind=0;
      if(this.gust) {
        const phase=(now-this.gust.start-(pos.x/1024)*.2)/this.gust.duration;
        if(phase>0 && phase<1) wind=this.gust.force*Math.sin(Math.PI*phase)**2;
      }
      const drive=clamp(.78*pivotAccel/(500*pos.s),-18,18);
      p.rate+=dt*(drive+wind-(45+i*1.5)*Math.sin(p.roll)-5.15*p.rate);
      p.roll=clamp(p.roll+dt*p.rate,-.285,.285);
      if(Math.abs(p.roll)>.284) p.rate*=.76;
      p.twistRate+=dt*(-.19*accel+wind*.52-29*p.twist-4.55*p.twistRate);
      p.twist=clamp(p.twist+dt*p.twistRate,-.21,.21);
      if(!wind && this.speed===0 && this.target===null) {
        if(Math.abs(p.roll)<.00035 && Math.abs(p.rate)<.0018) p.roll=p.rate=0;
        if(Math.abs(p.twist)<.00035 && Math.abs(p.twistRate)<.0018) p.twist=p.twistRate=0;
      }
    });
  }
  moving() {
    return Math.abs(this.speed)>.001 || this.target!==null || !!this.gust ||
      this.pendants.some(p=>p.roll!==0 || p.rate!==0 || p.twist!==0 || p.twistRate!==0);
  }
}

function inPolygon(x,y,points) {
  let inside=false;
  for(let i=0,j=points.length-1;i<points.length;j=i++) {
    const a=points[i], b=points[j];
    if((a.y>y)!==(b.y>y) && x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x) inside=!inside;
  }
  return inside;
}

class Stage {
  constructor(canvas,art) {
    this.canvas=canvas;
    this.c=canvas.getContext('2d',{alpha:false});
    this.art=art;
    this.boxes=[];
    this.paper=this.c.createPattern(art.paper,'repeat');
    this.hitContext=makeCanvas(1,1).getContext('2d');
    this.stickerPaths=Object.fromEntries(Object.entries(stickerCuts).map(([k,v])=>[k,new Path2D(v.path)]));
    this.resize();
  }
  resize() {
    const r=this.canvas.getBoundingClientRect();
    const dpr=Math.min(window.devicePixelRatio||1,2.75);
    this.canvas.width=Math.max(1,Math.round(r.width*dpr));
    this.canvas.height=Math.max(1,Math.round(r.height*dpr));
    this.unit=this.canvas.width/1024;
    this.height=this.canvas.height/this.unit;
    this.cssUnit=r.width/1024;
    this.c.imageSmoothingQuality='high';
  }
  begin() {
    this.boxes=[];
    this.c.setTransform(this.unit,0,0,this.unit,0,0);
  }
  screenPoint(event) {
    const r=this.canvas.getBoundingClientRect();
    return {x:(event.clientX-r.left)/this.cssUnit,y:(event.clientY-r.top)/this.cssUnit};
  }
  point(matrix,x,y) {
    return {x:(matrix.a*x+matrix.c*y+matrix.e)/this.unit,
      y:(matrix.b*x+matrix.d*y+matrix.f)/this.unit};
  }
  addBox(id,matrix,x,y,w,h) {
    const points=[[x,y],[x+w,y],[x+w,y+h],[x,y+h]].map(([a,b])=>this.point(matrix,a,b));
    this.boxes.push({id,points});
    return points;
  }
  hit(x,y) {
    for(let i=this.boxes.length-1;i>=0;i--){
      const box=this.boxes[i];
      if(!inPolygon(x,y,box.points)) continue;
      if(box.inverse) {
        const local=new DOMPoint(x*this.unit,y*this.unit).matrixTransform(box.inverse);
        if(!this.hitContext.isPointInPath(this.stickerPaths[box.id],local.x,local.y))continue;
      }
      return box.id;
    }
    return null;
  }
  drawA(bounces) {
    this.begin();
    const c=this.c;
    c.fillStyle=this.paper;c.fillRect(0,0,1024,this.height);
    const offset=(this.height-1536)*.48-18;
    for(const id of ['pdd','tb','cn']) {
      const [x,y,w,h]=stickerCuts[id].box, bounce=bounces[id];
      const cx=x+w*.5,cy=y+h*.58;
      c.save();c.translate(cx,cy+offset-(bounce.value-1)*48);
      c.scale(bounce.value,bounce.value);
      c.rotate((bounce.value-1)*(id==='tb'?-.19:.16));
      c.translate(-cx,-cy);
      c.drawImage(this.art.silhouettes[id],x-33,y-33);
      const m=c.getTransform();
      this.addBox(id,m,x,y,w,h);
      this.boxes[this.boxes.length-1].inverse=m.inverse();
      c.restore();
    }
  }
  tagState(rack,slot) {
    const a=rack.angle+slots[slot], pos=railAt(a), pend=rack.pendants[slot];
    const yaw=a-.42*Math.sin(2*a)+pend.twist;
    const face=Math.cos(yaw);
    // The same print is on both faces. A narrow edge appears naturally
    // when the sleeve turns sideways, without ever mirroring Chinese text.
    const widthRatio=Math.max(.043,Math.abs(face));
    const facing=Math.sin(yaw)*(face<0?-1:1);
    const slope=.215*facing, taper=-.23*facing;
    const cuffTop=pos.y-(29+8*pos.depth)*pos.s;
    const pivotY=pos.y+(90+23*pos.depth)*pos.s;
    return {...pos,id:rack.order[slot],slot,roll:pend.roll,widthRatio,slope,taper,cuffTop,pivotY};
  }
  sleeveTransform(t) {
    const m=new DOMMatrix();
    m.translateSelf(t.x,t.pivotY);
    m.scaleSelf(t.s,t.s);
    m.rotateSelf(t.roll*.70*180/Math.PI);
    m.translateSelf(0,110);
    m.rotateSelf(t.roll*.30*180/Math.PI);
    return m.multiply(new DOMMatrix([t.widthRatio,t.slope,-.01*t.lateral,1,0,-6]));
  }
  paperY(t,u,y) {
    const scale=1+t.taper*(u-sheetSpecs[t.id].hole);
    return 44+(y-44)*scale;
  }
  drawShadow(t) {
    const m=this.sleeveTransform(t), x=-424*sheetSpecs[t.id].hole;
    const left=new DOMPoint(x,this.paperY(t,0,752)).matrixTransform(m);
    const right=new DOMPoint(x+424,this.paperY(t,1,752)).matrixTransform(m);
    const c=this.c, clearance=t.s*(82+8*t.depth);
    c.save();c.translate((left.x+right.x)/2+t.s*35,(left.y+right.y)/2+clearance);
    c.rotate(Math.atan2(right.y-left.y,right.x-left.x)*.44-.038);
    const w=(Math.hypot(right.x-left.x,right.y-left.y)*.97+125*t.s);
    c.drawImage(this.art.shadow,-w*.5,-42*t.s,w,90*t.s);c.restore();
  }
  support(pos,offset) {
    const c=this.c, r=4.8*pos.s, foot=pos.y-(27+7*pos.depth)*pos.s;
    const top=-offset-2;
    const g=c.createLinearGradient(pos.x-r,0,pos.x+r,0);
    g.addColorStop(0,'#625b5c');g.addColorStop(.18,'#b2a7a7');
    g.addColorStop(.37,'#fff8f6');g.addColorStop(.50,'#d1c9c8');g.addColorStop(.78,'#8d8382');g.addColorStop(1,'#574e50');
    c.fillStyle=g;c.fillRect(pos.x-r,top,2*r,foot-top-4*pos.s);
    c.save();c.translate(pos.x,foot-5*pos.s);c.scale(pos.s,pos.s);
    const metal=c.createLinearGradient(0,-6,0,9);
    metal.addColorStop(0,'#fcf6f6');metal.addColorStop(.22,'#c5bbbc');metal.addColorStop(.67,'#afa7a6');metal.addColorStop(1,'#504b4c');
    c.fillStyle=metal;c.strokeStyle='#877e7e';c.lineWidth=1.3;
    c.beginPath();c.moveTo(-19,-6);c.lineTo(14,-8);c.lineTo(22,-2);
    c.lineTo(22,7);c.lineTo(-13,10);c.lineTo(-19,6);c.closePath();c.fill();c.stroke();
    c.restore();
  }
  tag(t,selection) {
    const c=this.c, s=t.s;
    const width=(58-5*Math.abs(t.lateral))*s;
    c.drawImage(this.art.cuff,t.x-width/2,t.cuffTop,width,t.pivotY-t.cuffTop+6*s);
    c.save();c.translate(t.x,t.pivotY);c.scale(s,s);
    c.rotate(t.roll*.70);
    const linkWidth=92*(.79+.21*t.widthRatio);
    c.drawImage(this.art.link,-linkWidth*.5,-7,linkWidth,125);
    c.restore();
    c.save();
    const m=this.sleeveTransform(t);
    c.transform(m.a,m.b,m.c,m.d,m.e,m.f);
    const left=-424*sheetSpecs[t.id].hole;
    const sheet=this.art.sheets[t.id];
    if(Math.abs(t.taper)<.015) c.drawImage(sheet,left,-24);
    else {
      // Small overlapping texture strips preserve the print perspective
      // on angled sleeves without stretching the attachment point.
      const step=16;
      for(let x=0;x<424;x+=step){
        const width=Math.min(step+1.5,424-x),u=(x+width*.5)/424;
        const y=this.paperY(t,u,-24),bottom=this.paperY(t,u,752);
        c.drawImage(sheet,x,0,width,sheet.height,left+x,y,width,bottom-y);
      }
    }
    const outline=[[left,this.paperY(t,0,0)],[left+424,this.paperY(t,1,0)],
      [left+424,this.paperY(t,1,752)],[left,this.paperY(t,0,752)]];
    if(selection===t.id) {
      c.lineWidth=5;c.strokeStyle='rgba(255,255,255,.96)';
      c.beginPath();outline.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.stroke();
    }
    const matrix=c.getTransform();
    this.boxes.push({id:t.id,points:outline.map(([x,y])=>this.point(matrix,x,y))});
    c.restore();
  }
  drawB(rack,selection) {
    this.begin();
    const c=this.c, bg=this.art.studio, offset=(this.height-1536)*.43;
    c.save();c.translate(0,offset);
    // Mirror a broad piece of the empty studio. Stretching a single scanline
    // into tall phone margins makes the original film grain look striped.
    if(offset>0) {
      c.save();c.scale(1,-1);
      c.drawImage(bg,0,0,1024,Math.min(offset+1,218),0,0,1024,offset+1);c.restore();
    }
    c.drawImage(bg,0,0);
    const rest=this.height-offset-1536;
    if(rest>0) {
      const sample=Math.min(rest+1,500);
      c.save();c.translate(0,1536);c.scale(1,-1);
      c.drawImage(bg,0,1536-sample,1024,sample,0,-rest-1,1024,rest+1);c.restore();
    }
    const tags=slots.map((_,i)=>this.tagState(rack,i));
    const supports=supportAngles.map(a=>railAt(a+rack.angle));
    for(const t of tags) this.drawShadow(t);
    const nodes=[
      ...tags.map(t=>({depth:t.depth,paint:()=>this.tag(t,selection)})),
      ...supports.map(p=>({depth:p.depth,paint:()=>this.support(p,offset)}))
    ].sort((a,b)=>a.depth-b.depth);
    for(const node of nodes) if(node.depth<0)node.paint();
    c.drawImage(this.art.front,45,240);
    for(const node of nodes) if(node.depth>=0)node.paint();
    c.restore();
  }
}
