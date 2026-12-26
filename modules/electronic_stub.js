(() => {
  'use strict';

  const name = 'electronic_stub';
  const W = 1080, H = 2314;
  const ink = '#192c29', vermilion = '#902d22', paper = '#f4e8ce';
  const serif = '"Songti SC", "STSong", "Noto Serif CJK SC", SimSun, serif';
  const mono = '"Courier New", monospace';
  const first = '第 1 场 · 仅此一席', second = '第 2 场 · 旁边我给你留了座';
  let ctx, root, image, save, print, generation=0;

  const css = `
    [data-ritual="electronic_stub"] .es-desk {
      position:absolute; inset:0; display:flex; align-items:center; justify-content:center;
      flex-direction:column; gap:14px; color:#ebe5d9; background:radial-gradient(ellipse at 50% 35%,#28241f,#0b0b0d 78%);
      padding:max(14px,env(safe-area-inset-top)) max(14px,env(safe-area-inset-right))
              max(10px,env(safe-area-inset-bottom)) max(14px,env(safe-area-inset-left));
      font:14px/1.5 var(--font-serif,"Songti SC",SimSun,serif); box-sizing:border-box;
      -webkit-touch-callout:default; touch-action:manipulation;
    }
    .es-desk .es-print { display:flex; min-height:0; max-width:100%; flex:1; justify-content:center; align-items:center;
      filter:drop-shadow(0 2px 1px #0007) drop-shadow(1px 13px 19px #0007); -webkit-touch-callout:default; }
    .es-desk img,.es-desk canvas { display:block; width:auto; height:auto; max-height:100%; max-width:min(100%,480px);
      -webkit-user-select:auto; user-select:auto; touch-action:auto; pointer-events:auto; -webkit-touch-callout:default; }
    .es-desk .es-print[aria-busy=true] img { display:none; }
    .es-desk .es-print[aria-busy=true]+.es-tools :is(a,small) { visibility:hidden; }
    .es-desk .es-tools { flex:none; display:flex; flex-direction:column; align-items:center; gap:5px; }
    .es-desk .es-tools small { font:13px/1.5 var(--font-serif,serif); color:#c3bcb0; letter-spacing:.14em; }
    .es-desk .es-tools div { display:flex; align-items:center; }
    .es-desk .es-tools div::before { content:''; order:1; width:1px; height:11px; background:#bdad904a; }
    .es-desk button { order:2; }
    .es-desk button,.es-desk a { appearance:none; background:none; border:0; margin:0; padding:0 16px;
      box-shadow:none; text-decoration:none; display:inline-flex; align-items:center; justify-content:center;
      min-height:44px; cursor:pointer; font:inherit; letter-spacing:.12em; color:inherit; }
    .es-desk a { color:#dfc08d; }
    .es-desk button:focus-visible,.es-desk a:focus-visible { outline:1px solid currentColor; }
    @media (orientation:landscape) and (min-width:480px) {
      .es-desk { flex-direction:row!important; gap:5vw!important; }
      .es-desk .es-print { flex:none; height:100%; max-width:50%; }
      .es-desk .es-tools div { flex-direction:column; }
      .es-desk .es-tools div::before { width:21px; height:1px; }
      .es-desk .es-tools small { margin-bottom:12px; }
    }
  `;

  // 固定种子保留同一块印版的纹理。每场单独排入时间与场次。
  function randomSource() {
    let seed = 1227;
    return () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
  }

  function stampTime(d) {
    // 重庆与上海同属东八区，按生成时刻换算，避免异地手机跨日或显示 24 点。
    return new Date(d.getTime()+8*3600000).toISOString().slice(0,19).replaceAll('-','.').replace('T',' ');
  }

  // 两色套印：江面留纸白，山城与桥用疏密不同的线刻叠出层次。
  function riverside(g, rand) {
    g.save();
    g.translate(80, 532);
    g.beginPath(); g.rect(0,0,920,504); g.clip();
    g.fillStyle = '#e2d6b8'; g.fillRect(0,0,920,504);
    g.fillStyle = vermilion;
    g.beginPath(); g.arc(645,132,76,0,Math.PI*2); g.fill();
    g.fillStyle = paper;
    for (let y=0;y<305;y+=8) g.fillRect(0,y,920,1+rand());
    for (let i=0;i<3;i++) {
      g.fillStyle = ['#a5a68f','#7e8977','#50675c'][i];
      let rough = 0;
      for (let x=0;x<920;x+=3) {
        rough = rough*.93 + rand()*6-3;
        const y = 160 + 59*i + 35*Math.sin(x/128+i*2.3) + 12*Math.sin(x/41+i) + rough;
        g.fillRect(x,y,2.6,360-y);
      }
    }
    for (let x=0;x<920;) {
      const w = Math.floor(12+rand()*31), h = (47+rand()*135)*(.75+.28*Math.cos(x/89));
      g.fillStyle = rand()>.6 ? '#41574e' : '#314840';
      g.fillRect(x,350-h,w,h);
      g.fillStyle = '#dfc995';
      for (let k=5;k<w-3;k+=7) for (let y=357-h;y<342;y+=11) {
        if (rand()>.68) g.fillRect(x+k,y,3,4);
      }
      x+=w+rand()*5;
    }
    g.fillStyle = ink; g.fillRect(0,345,920,14);
    g.fillStyle = '#98a08a'; g.fillRect(0,359,920,148);
    for (let i=0;i<410;i++) {
      const x=rand()*970-50, y=359+rand()*145;
      g.fillStyle = Math.abs(x-626)<rand()*82 ? vermilion : rand()>.58 ? paper : '#566b5e';
      g.fillRect(x,y,rand()*87+6,1+rand()*3);
    }
    g.fillStyle = ink; g.fillRect(0,285,920,13);
    for (const x of [232,738]) {
      g.fillRect(x-9,84,18,323);
      g.fillRect(x-22,392,44,17);
      g.strokeStyle = ink; g.lineWidth=3;
      for (let dx=-245;dx<=245;dx+=35) {
        g.beginPath(); g.moveTo(x,99); g.lineTo(x+dx,285); g.stroke();
      }
      g.fillStyle = vermilion; g.fillRect(x-5,72,10,9); g.fillStyle = ink;
    }
    g.fillRect(0,273,920,3);
    for (let x=0;x<920;x+=26) g.fillRect(x,273,3,12);
    // 近岸的渡轮和螺旋桨尾波也用两色套印。
    g.translate(373,441);
    g.fillStyle=ink;
    g.beginPath(); g.moveTo(0,0); g.lineTo(131,-3); g.lineTo(112,13); g.lineTo(9,13); g.fill();
    g.fillRect(16,-21,82,20); g.fillRect(28,-32,50,12); g.fillRect(52,-51,2,23);
    g.fillStyle=paper;
    for(let x=20;x<95;x+=11) g.fillRect(x,-17,7,10);
    g.fillRect(33,-29,40,5); g.fillRect(-81,15,196,3); g.fillRect(-116,21,163,2);
    g.fillStyle=vermilion; g.fillRect(54,-51,14,8); g.fillRect(6,2,109,4);
    g.restore();
  }

  function cotton(g, rand) {
    // 纸浆斑驳跨越字面和底色，再压入短棉纤维与细小的掉墨颗粒。
    for (let i=0;i<320;i++) {
      const x=rand()*W, y=rand()*H, r=24+rand()*160;
      const pulp=g.createRadialGradient(x,y,0,x,y,r);
      pulp.addColorStop(0,i%2 ? '#fff8dc19' : '#894c100d');
      pulp.addColorStop(1,'transparent');
      g.fillStyle=pulp; g.fillRect(x-r,y-r,r*2,r*2);
    }
    // 纤维偶尔成束，在浅色纸面上留下有弯折的毛边。
    for (let i=0;i<18000;i++) {
      const x=rand()*W, y=rand()*H, angle=rand()*Math.PI, size=2+rand()**2*16;
      const dx=Math.cos(angle)*size, dy=Math.sin(angle)*size;
      g.strokeStyle = rand()>.47 ? '#61401322' : '#fff9e52c';
      g.lineWidth=.45+rand(); g.beginPath(); g.moveTo(x,y);
      g.quadraticCurveTo(x+dx*.5-dy*.16,y+dy*.5+dx*.16,x+dx,y+dy);
      if (i%9===0) { g.moveTo(x+1,y+2); g.lineTo(x+.8*dx,y+.8*dy); }
      g.stroke();
    }
    const sheet = g.getImageData(0,0,W,H), data=sheet.data;
    for (let i=0;i<data.length;i+=4) {
      const grain=(rand()+rand()-1)*(data[i]<115 ? 14 : 23) + (data[i]<115 && rand()<.014 ? 52 : 0);
      data[i]+=grain; data[i+1]+=grain; data[i+2]+=grain;
    }
    g.putImageData(sheet,0,0);
  }

  // 与散场页共用印版，先压一道纸白的下缘，再让棉纸纹理盖过银墨。
  function emboss(g) {
    const mark=ctx.data.mobiusMark;
    g.save();
    g.translate(755,1777); g.scale(.77,.77);
    const foil=g.createLinearGradient(49,67,172,170);
    ['#68727a','#e3e5dd','#7a858e','#f5f6eb','#9fa7aa','#56606b','#e4e5dc'].forEach((color,i)=>foil.addColorStop(i/6,color));
    const satin=g.createLinearGradient(123,180,178,65);
    ['#868f95','#c3c8c8','#a2abb1','#eef0e6'].forEach((color,i)=>satin.addColorStop(i/3,color));
    g.globalAlpha=.9; g.lineJoin='round';
    for (const key of ['left','right','clasp']) {
      const path=new Path2D(mark[key]);
      g.save(); g.translate(0,2.5); g.strokeStyle='#fffbed'; g.lineWidth=3; g.stroke(path); g.restore();
      g.fillStyle=key==='right' ? satin : foil; g.fill(path);
      g.strokeStyle='#636c73'; g.lineWidth=1.5; g.stroke(path);
      if (key==='right') {
        g.fillStyle='#606a75'; g.fill(new Path2D(mark.bevel));
        g.strokeStyle='#fffdf3'; g.lineWidth=2; g.stroke(new Path2D(mark.rim));
      }
    }
    // 斜扣内压十个小圆窝，亮点向左上偏半个印点。
    for (let i=0;i<10;i++) {
      const x=139+3*i, y=77-56*i/9;
      g.beginPath(); g.arc(x,y,3.25,0,Math.PI*2); g.fillStyle='#596672'; g.fill();
      g.beginPath(); g.arc(x-.45,y-.55,2.15,0,Math.PI*2); g.fillStyle='#fffef7'; g.fill();
    }
    g.fillStyle='#fffcef'; g.fill(new Path2D(mark.flare));
    g.restore();
  }

  function printStub(time, revisit) {
    const c=document.createElement('canvas');
    c.width=W; c.height=H;
    const g=c.getContext('2d',{willReadFrequently:true}), rand=randomSource();
    const text=(s,x,y,size,color=ink,font=serif,bold=false,align='center',max=912) => {
      g.fillStyle=color; g.font=`${bold?'bold ':''}${size}px ${font}`; g.textAlign=align;
      g.fillText(s,x,y,max);
    };
    const rule=(y,height=2) => { g.fillStyle=ink; g.fillRect(80,y,920,height); };
    const circle=(x,y,r) => { g.beginPath(); g.arc(x,y,r,0,Math.PI*2); g.fill(); };
    g.fillStyle=paper; g.fillRect(0,0,W,H);
    g.strokeStyle=ink; g.lineWidth=4; g.strokeRect(48,74,984,2166);
    g.lineWidth=1.5; g.strokeRect(59,85,962,2144);
    g.fillStyle=ink; g.fillRect(80,112,920,111);
    text('私 人 放 映 存 根',540,190,57,paper,serif,true);
    for (const x of [122,165,915,958]) { g.fillStyle=paper; circle(x,168,8); }
    text('重 庆',82,294,42,ink,serif,false,'left');
    text('2026.12.27',540,294,53,ink,mono,true);
    text('第 1227 号',997,294,38,ink,serif,false,'right');
    rule(326,3);
    text('致  涵',540,477,139,ink,serif);
    for (const x of [146,934]) {
      g.fillStyle=vermilion; circle(x,429,8);
      g.fillStyle=ink; g.fillRect(x<540 ? x+24 : x-157,428,133,2);
    }
    riverside(g,rand);
    rule(1074,4);
    text('散 场 时 间',83,1155,45,vermilion,serif,true,'left');
    text(time,80,1270,79,ink,mono,true,'left');
    rule(1330);
    text('场 次 与 座 位',83,1414,45,vermilion,serif,true,'left');
    text(revisit ? second : first,80,1541,72,ink,serif,false,'left');
    rule(1609,4);
    g.fillStyle=ink;
    for (let x=82;x<990;x+=24) g.fillRect(x,1700,13,2);
    text('早点睡。',556,1912,103,vermilion,serif,true);
    emboss(g);
    g.fillStyle=ink;
    for (let x=112;x<965;) {
      const width=3*Math.ceil(rand()*4);
      g.fillRect(x,2010,width,123); x+=width+3*Math.ceil(rand()*3);
    }
    const serial=time.replace(/\D/g,'').split('').join('  ');
    text(serial,540,2190,35,ink,mono);
    cotton(g,rand);
    // 真实透空的齿孔、检票缺口和撕线，保留导出图片的透明通道。
    g.globalCompositeOperation='destination-out';
    g.fillStyle='#000';
    for (let x=12;x<W;x+=24) { circle(x,0,7+rand()); circle(x,H,7+rand()); }
    for (let x=108;x<980;x+=24) circle(x,1701,4.75);
    circle(0,1701,67); circle(W,1701,67);
    return c;
  }

  // 先显示同一张印版，PNG 编码完成后再用可长按的真图接替。快速关闭、重开时丢弃上次结果。
  function encode(canvas, token) {
    const publish=png=>{
      if (token!==generation) return;
      image.onload=()=>{
        if (token!==generation) return;
        canvas.remove();
        canvas.width=canvas.height=1;
        print.removeAttribute('aria-busy');
        save.href=png;
        image.onload=null;
      };
      image.src=png;
    };
    const fallback=()=>publish(canvas.toDataURL('image/png'));
    if (!canvas.toBlob) return fallback();
    canvas.toBlob(blob=>{
      if (token!==generation) return;
      if (!blob) return fallback();
      const reader=new FileReader();
      reader.onload=()=>publish(reader.result);
      reader.onerror=fallback;
      reader.readAsDataURL(blob);
    },'image/png');
  }

  function init(context) {
    ctx=context;
    root=ctx.ui.getOverlayRoot(name);
    root.setAttribute('aria-label','私人放映存根');
    root.innerHTML=`<style id="style-ritual-electronic_stub">${css}</style>
      <div class="es-desk">
        <div class="es-print"><img alt="致涵私人放映存根"></div>
        <div class="es-tools">
          <small>长按图片保存</small>
          <div><a download>保存存根</a><button type="button">收好</button></div>
        </div>
      </div>`;
    print=root.querySelector('.es-print');
    image=root.querySelector('img');
    save=root.querySelector('a');
    root.querySelector('button').addEventListener('click',()=>ctx.nav.closeRitual(name));
    image.addEventListener('contextmenu',e=>e.stopPropagation());
  }

  function open() {
    const time=stampTime(new Date()), revisit=ctx.state.isRevisit;
    const canvas=printStub(time,revisit);
    canvas.setAttribute('aria-hidden','true');
    print.setAttribute('aria-busy','true');
    print.prepend(canvas);
    image.setAttribute('aria-description',`2026.12.27，散场时间 ${time}，${revisit?second:first}。早点睡。`);
    save.download=`致涵_放映存根_${time.replace(/\D/g,'')}.png`;
    root.hidden=false;
    root.focus({preventScroll:true});
    encode(canvas,++generation);
  }

  function close() {
    generation++;
    root.hidden=true;
    print.querySelector('canvas')?.remove();
    print.removeAttribute('aria-busy');
    image.onload=null;
    image.removeAttribute('src');
    save.removeAttribute('href');
  }

  window.CINEMA.registerRitual(name,{init,open,close,isOpen:()=>!!root && !root.hidden});
})();
