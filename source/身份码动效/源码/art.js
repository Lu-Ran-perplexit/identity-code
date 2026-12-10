/* The two selected screens supply the print and metal textures. All geometry
   below is in the reference artwork's 1024 × 1536 coordinate system. */
function makeCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function cutout(image, bounds, path, rule = 'nonzero') {
  const [x, y, width, height] = bounds;
  const canvas = makeCanvas(width, height);
  const c = canvas.getContext('2d');
  c.translate(-x, -y);
  c.clip(new Path2D(path), rule);
  c.drawImage(image, 0, 0);
  return canvas;
}

const stickerCuts = {
  cn: {
    box: [24, 274, 509, 555],
    path: 'M39 561 Q48 530 73 497 Q58 472 55 445 Q54 416 70 398 Q86 380 118 375 Q130 338 157 322 Q175 310 193 299 Q215 279 241 280 Q282 277 310 308 Q338 336 358 349 Q391 361 413 375 Q444 386 459 414 Q463 426 481 436 Q497 445 501 463 Q524 475 520 506 Q520 537 507 557 Q493 578 482 604 Q471 635 474 673 Q479 706 459 743 Q444 773 421 784 Q385 798 350 802 Q297 810 261 817 Q218 826 185 817 Q159 810 135 794 Q111 785 91 771 Q68 756 59 733 Q47 701 43 666 Q41 640 36 620 Q30 597 39 561 Z'
  },
  tb: {
    box: [454, 442, 542, 563],
    path: 'M578 501 Q602 480 638 465 Q688 444 726 454 Q767 466 799 483 Q830 491 858 502 Q896 507 913 530 Q931 550 938 581 Q945 619 962 642 Q982 669 981 702 Q979 732 973 761 Q968 797 974 819 Q978 850 962 889 Q949 926 912 950 Q877 971 839 978 Q789 992 760 994 Q728 994 695 978 Q650 970 618 950 Q588 928 553 915 Q510 898 488 867 Q464 839 469 805 Q473 769 486 735 Q497 697 511 663 Q530 626 536 588 Q542 535 578 501 Z'
  },
  pdd: {
    box: [90, 893, 620, 580],
    path: 'M144 1120 Q151 1084 175 1044 Q193 1007 216 979 Q239 950 276 934 Q309 913 355 905 Q396 896 433 902 Q474 905 501 927 Q533 946 551 978 Q576 1016 604 1034 Q624 1053 649 1068 Q680 1090 690 1124 Q706 1158 697 1196 Q688 1230 683 1251 Q685 1286 675 1320 Q670 1358 645 1384 Q620 1412 591 1424 Q554 1442 513 1446 Q471 1453 423 1460 Q385 1469 345 1465 Q310 1462 281 1452 Q243 1442 212 1429 Q168 1413 146 1384 Q119 1349 109 1310 Q96 1277 99 1243 Q103 1212 113 1183 Q125 1151 144 1120 Z'
  }
};

const sheetSpecs = {
  cn:  {corners:[[306,489],[716,505],[728,1241],[293,1259]], hole:.533},
  pdd: {corners:[[55,530],[291,563],[296,1056],[26,1083]], hole:.525},
  tb:  {corners:[[743,548],[980,519],[994,1104],[733,1069]], hole:.447}
};

// Inverse-map each photographed sheet to an upright print. Sampling just
// once preserves the type as a tag travels from the far side to the front.
function rectifySheet(pixels, spec) {
  const w = 424, h = 752, lip = 24;
  const canvas = makeCanvas(w, h + lip);
  const c = canvas.getContext('2d');
  const out = c.createImageData(w, h + lip);
  const [[x0,y0],[x1,y1],[x2,y2],[x3,y3]] = spec.corners;
  const dx1=x1-x2, dx2=x3-x2, dx3=x0-x1+x2-x3;
  const dy1=y1-y2, dy2=y3-y2, dy3=y0-y1+y2-y3;
  const det=dx1*dy2-dx2*dy1;
  const g=(dx3*dy2-dx2*dy3)/det, k=(dx1*dy3-dx3*dy1)/det;
  const ax=x1-x0+g*x1, bx=x3-x0+k*x3;
  const ay=y1-y0+g*y1, by=y3-y0+k*y3;
  const data=pixels.data, stride=pixels.width*4;
  for(let py=0;py<canvas.height;py++) {
    const y=py-lip, v=(y+.5)/h;
    for(let x=0;x<w;x++) {
      const u=(x+.5)/w, z=1+g*u+k*v;
      const sx=(x0+ax*u+bx*v)/z, sy=(y0+ay*u+by*v)/z;
      const ix=Math.floor(sx), iy=Math.floor(sy), fx=sx-ix, fy=sy-iy;
      const i=iy*stride+ix*4, j=(py*w+x)*4;
      for(let ch=0;ch<3;ch++) {
        const t=data[i+ch]*(1-fx)+data[i+4+ch]*fx;
        const b=data[i+stride+ch]*(1-fx)+data[i+stride+4+ch]*fx;
        out.data[j+ch]=t+(b-t)*fy;
      }
      // Only the small silver bail projects beyond the sleeve's rolled edge.
      const r=21;
      const rx=Math.max(0, r-x, x-(w-r)), ry=Math.max(0,r-y,y-(h-r));
      const cover=y<0 ? 10.6-Math.hypot(x-w*spec.hole,Math.max(0,-y-14)) :
        r-Math.hypot(rx,ry);
      out.data[j+3]=255*Math.max(0,Math.min(1,cover+.5));
    }
  }
  c.putImageData(out,0,0);
  return canvas;
}

function mirroredPaper(image) {
  const w=206,h=245, tile=makeCanvas(w*2,h*2);
  const c=tile.getContext('2d');
  for(let y=0;y<2;y++) for(let x=0;x<2;x++){
    c.save();c.translate(x?w*2:0,y?h*2:0);c.scale(x?-1:1,y?-1:1);
    c.drawImage(image,659,135,w,h,0,0,w,h);c.restore();
  }
  return tile;
}

function makeShadow() {
  const s=makeCanvas(460,108), c=s.getContext('2d');
  c.translate(230,52);c.scale(215,41);
  const g=c.createRadialGradient(0,0,.04,0,0,1);
  g.addColorStop(0,'rgba(54,47,77,.32)');
  g.addColorStop(.46,'rgba(66,60,84,.21)');
  g.addColorStop(.78,'rgba(66,60,84,.085)');
  g.addColorStop(1,'rgba(70,63,83,0)');
  c.fillStyle=g;c.fillRect(-1,-1,2,2);return s;
}

// The photographed hoop reflects the rail behind it. Reuse its proportions
// but render its round wire with a transparent opening, so that reflection
// never turns into an opaque piece of the old rail when the ring swings.
function makeMetalLink() {
  const w=196,h=260,canvas=makeCanvas(w,h);
  const c=canvas.getContext('2d'), pix=c.createImageData(w,h);
  const rx=80,ry=115,r=8;
  const bands=[[0,72],[.09,128],[.23,247],[.37,209],[.50,120],[.62,80],[.76,129],[.89,232],[1,89]];
  for(let iy=0;iy<h;iy++) for(let ix=0;ix<w;ix++) {
    const x=ix+.5-w/2,y=iy+.5-h/2;
    const f=Math.hypot(x/rx,y/ry), nx=x/(rx*rx), ny=y/(ry*ry);
    const length=Math.hypot(nx,ny);
    if(length===0)continue;
    const d=(f-1)*f/length;
    if(Math.abs(d)>r+.5)continue;
    const radial=clamp(d/r,-1,1);
    const position=clamp(.5+radial*.49+.055*(nx-ny)/length,0,1);
    let k=0;while(k<bands.length-2 && bands[k+1][0]<position)k++;
    const [lo,v0]=bands[k], [hi,v1]=bands[k+1];
    const tone=v0+(v1-v0)*(position-lo)/(hi-lo);
    const j=(iy*w+ix)*4;
    pix.data[j]=tone+4;pix.data[j+1]=tone;pix.data[j+2]=tone-2;
    pix.data[j+3]=255*clamp(r+.5-Math.abs(d),0,1);
  }
  c.putImageData(pix,0,0);return canvas;
}

async function prepareArt(sources) {
  const [paper,tags,studio]=await Promise.all(['paper','tags','studio'].map(key =>
    new Promise((resolve,reject) => {
      const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(new Error('读取动效素材失败'));
      im.src=sources[key];
    })));
  const sample=makeCanvas(tags.width,tags.height), sc=sample.getContext('2d',{willReadFrequently:true});
  sc.drawImage(tags,0,0);
  const pixels=sc.getImageData(0,0,tags.width,tags.height);
  const stickers={}, sheets={}, silhouettes={};
  for(const id of Object.keys(stickerCuts)){
    const part=stickerCuts[id];
    stickers[id]=cutout(paper,part.box,part.path);
    sheets[id]=rectifySheet(pixels,sheetSpecs[id]);
    const shadow=makeCanvas(part.box[2]+66,part.box[3]+66), c=shadow.getContext('2d');
    c.shadowBlur=17;c.shadowOffsetY=15;c.shadowOffsetX=3;c.shadowColor='rgba(78,49,27,.33)';
    c.drawImage(stickers[id],33,33);silhouettes[id]=shadow;
  }
  const cuff=cutout(tags,[496,236,67,166],
    'M501 240 Q503 237 514 238 L549 238 Q556 240 557 248 Q563 267 559 294 L553 342 L552 383 Q550 396 543 397 L513 397 Q501 393 502 382 L502 320 Q496 310 502 295 Q508 264 501 247Z');
  const link=makeMetalLink();
  // Occlusion matte of the near (higher, thicker) arc in this low-angle photo.
  const front=cutout(studio,[45,240,935,181],
    'M49 357 C50 291 239 247 469 244 C699 238 926 269 966 335 Q986 375 951 399 Q939 411 915 421 L897 408 Q930 389 924 369 C901 325 689 308 509 310 C305 309 112 337 97 369 Q88 387 115 405 L102 416 Q47 396 49 357Z');
  return {paper:mirroredPaper(paper),stickers,silhouettes,sheets,cuff,link,studio,front,shadow:makeShadow()};
}
