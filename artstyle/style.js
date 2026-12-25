// 아트월 스타일 자료: 벽 마감, 입체 패널, 메탈, 조명, 예시 소품, 콘셉트. 단위는 모두 mm.
{
const rng=s=>()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const hex=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
const tone=(h,f)=>'rgb('+hex(h).map(v=>Math.max(0,Math.min(255,Math.round(v*f)))).join()+')';
const clip=(g,x,y,w,h,f)=>{g.save();g.beginPath();g.rect(x,y,w,h);g.clip();f();g.restore()};

/* ---- 재질 ---- */
function blots(g,x,y,w,h,c,n,r,a){for(let i=0;i<n;i++){const X=x+r()*w,Y=y+r()*h,R=150+r()*500,q=g.createRadialGradient(X,Y,0,X,Y,R);q.addColorStop(0,`rgba(${c},${a*r()})`);q.addColorStop(1,`rgba(${c},0)`);g.fillStyle=q;g.fillRect(X-R,Y-R,2*R,2*R)}}
function seams(g,x,y,w,h,tw,th,c){g.strokeStyle=c;g.lineWidth=2.5;g.beginPath();for(let X=x+(w%tw)/2||x;X<x+w;X+=tw){g.moveTo(X,y);g.lineTo(X,y+h)}for(let Y=y+h-th;Y>y;Y-=th){g.moveTo(x,Y);g.lineTo(x+w,Y)}g.stroke()}
function marble(g,x,y,w,h,[b,dark,vein,seam]){const r=rng(7);g.fillStyle=b;g.fillRect(x,y,w,h);const k=Math.max(1,w*h/3e6);blots(g,x,y,w,h,dark,40*k,r,.07);blots(g,x,y,w,h,'255,255,255',30*k,r,.07);
  g.lineCap='round';for(let i=0;i<13*k;i++){let X=x+r()*w*1.2-w*.1,Y=y+r()*h,a=-.55+(r()-.5)*.9+(r()<.25?1.3:0);const n=10+r()*16,al=.12+r()*.4,W=1+r()*4;for(let j=0;j<n;j++){a+=(r()-.5)*.55;const X2=X+Math.cos(a)*85,Y2=Y+Math.sin(a)*85;g.strokeStyle=`rgba(${vein},${al*(1-j/n*.7)})`;g.lineWidth=W*(.5+r()*.8);g.beginPath();g.moveTo(X,Y);g.quadraticCurveTo((X+X2)/2+(r()-.5)*30,(Y+Y2)/2+(r()-.5)*30,X2,Y2);g.stroke();X=X2;Y=Y2}}
  seams(g,x,y,w,h,1200,800,seam)}
function traver(g,x,y,w,h){const r=rng(11);g.fillStyle='#d2c5b0';g.fillRect(x,y,w,h);blots(g,x,y,w,h,'140,118,92',50,r,.08);
  for(let Y=y;Y<y+h;Y+=14+r()*34){const a=r(),H=4+r()*26,p=r()*6,A=r()*2;g.fillStyle=a<.55?`rgba(128,106,80,${r()*.1})`:`rgba(255,247,230,${r()*.17})`;g.beginPath();g.moveTo(x,Y);for(let X=x;X<=x+w+120;X+=120)g.lineTo(X,Y+Math.sin(X/420+p)*A);for(let X=x+w+120;X>=x;X-=120)g.lineTo(X,Y+H+Math.sin(X/360+p)*A);g.fill()}
  for(let i=0;i<w*h/26000;i++){g.fillStyle=`rgba(112,82,48,${.05+r()*.13})`;g.beginPath();g.ellipse(x+r()*w,y+r()*h,6+r()*26,1+r()*2.5,0,0,7);g.fill()}seams(g,x,y,w,h,1200,600,'rgba(110,84,54,.38)')}
function wood(g,x,y,w,h,c,pw=200){const r=rng(5);for(let X=x;X<x+w;X+=pw){const W=Math.min(pw,x+w-X);clip(g,X,y,W+.5,h,()=>{g.fillStyle=tone(c,.93+r()*.13);g.fillRect(X,y,W+1,h);for(let i=0;i<W/4;i++){const a=X+r()*W;g.strokeStyle=r()<.65?`rgba(60,32,10,${.05+r()*.13})`:`rgba(255,235,200,${r()*.12})`;g.lineWidth=.8+r()*2.4;g.beginPath();g.moveTo(a,y);g.bezierCurveTo(a+(r()-.5)*24,y+h*.3,a+(r()-.5)*24,y+h*.7,a+(r()-.5)*14,y+h);g.stroke()}});if(pw>=100){g.fillStyle='rgba(40,22,8,.42)';g.fillRect(X,y,2.5,h)}}}
function cement(g,x,y,w,h,c){const r=rng(3),k=Math.max(1,w*h/3e6);g.fillStyle=c;g.fillRect(x,y,w,h);blots(g,x,y,w,h,'60,55,50',44*k,r,.13);blots(g,x,y,w,h,'255,255,255',44*k,r,.15)}
const flat=c=>(g,x,y,w,h)=>{g.fillStyle=c;g.fillRect(x,y,w,h)};
const mt=(n,f,k)=>({n,f,k});
const MAT={
 white:mt('화이트',flat('#f3f2ee'),'색상 · 필름'),ivory:mt('아이보리',flat('#ebe3d3'),'색상 · 필름'),beige:mt('샌드 베이지',flat('#d6c6ad'),'색상 · 필름'),greige:mt('그레이지',flat('#b7ada0'),'색상 · 필름'),gray:mt('미디엄 그레이',flat('#9b9d9f'),'색상 · 필름'),char:mt('차콜',flat('#47494c'),'색상 · 필름'),sage:mt('세이지',flat('#a3ad99'),'색상 · 필름'),navy:mt('딥 네이비',flat('#33425a'),'색상 · 필름'),
 mw:mt('화이트 마블',(g,...a)=>marble(g,...a,['#eeedea','150,150,152','140,140,145','rgba(120,120,122,.35)']),'석재'),tv:mt('베이지 스톤',traver,'석재'),gm:mt('그레이 마블',(g,...a)=>marble(g,...a,['#aeb1b2','90,95,98','236,238,240','rgba(70,74,78,.4)']),'석재'),bm:mt('브라운 마블',(g,...a)=>marble(g,...a,['#a08d7e','88,68,54','236,222,206','rgba(70,52,40,.4)']),'석재'),cem:mt('마이크로시멘트',(g,...a)=>cement(g,...a,'#c4beb4'),'석재'),
 oak:mt('오크 우드',(g,...a)=>wood(g,...a,'#c79a63'),'우드'),wal:mt('월넛 우드',(g,...a)=>wood(g,...a,'#7d5638'),'우드')};

/* ---- 입체 패널 ---- */
function ribs(g,x,y,w,h,p,stops){for(let X=x;X<x+w-.5;X+=p){const W=Math.min(p,x+w-X),q=g.createLinearGradient(X,0,X+p,0);for(const [o,c] of stops)q.addColorStop(o,c);g.fillStyle=q;g.fillRect(X,y,W+.3,h)}}
const RIB=[[0,'rgba(0,0,0,.62)'],[.1,'rgba(0,0,0,.26)'],[.34,'rgba(255,255,255,.2)'],[.55,'rgba(255,255,255,.03)'],[.86,'rgba(0,0,0,.24)'],[1,'rgba(0,0,0,.6)']];
const tam=(c,wd)=>(g,x,y,w,h)=>{wd?wood(g,x,y,w,h,c,30):flat(c)(g,x,y,w,h);ribs(g,x,y,w,h,30,RIB)};
const slat=(c,p,s,back)=>(g,x,y,w,h)=>{wood(g,x,y,w,h,c,p);ribs(g,x,y,w,h,p,[[0,'rgba(255,255,255,.22)'],[.05,'rgba(255,255,255,.03)'],[s-.05,'rgba(0,0,0,.08)'],[s,'rgba(0,0,0,.35)'],[s+.005,back],[1,back]])};
function relief(g,x,y,w,h,t){g.fillStyle='rgba(0,0,0,.2)';g.fillRect(x,y,w,t);g.fillRect(x,y,t,h);g.fillStyle='rgba(255,255,255,.6)';g.fillRect(x,y+h-t,w,t);g.fillRect(x+w-t,y,t,h)}
function wains(g,x,y,w,h){flat('#f1efe9')(g,x,y,w,h);const n=Math.max(1,Math.round(w/800)),W=w/n,m=Math.min(90,W*.14);for(let i=0;i<n;i++){const X=x+i*W+m,ww=W-2*m,lo=Math.min(560,h*.26);for(const [Y,H] of[[y+m,h-lo-2.4*m],[y+h-lo-m*.4,lo-m*.6]]){g.shadowColor='rgba(0,0,0,.0)';g.strokeStyle='rgba(0,0,0,.17)';g.lineWidth=7;g.strokeRect(X+4,Y+4,ww,H);g.strokeStyle='#fffefb';g.lineWidth=9;g.strokeRect(X,Y,ww,H);g.strokeStyle='rgba(0,0,0,.13)';g.lineWidth=3;g.strokeRect(X+11,Y+11,ww-22,H-22)}}}
const slim=c=>(g,x,y,w,h)=>{flat(c)(g,x,y,w,h);const n=Math.max(1,Math.round(w/600)),W=w/n,m=Math.max(1,Math.round(h/1200)),H=h/m;for(let i=0;i<n;i++)for(let j=0;j<m;j++){const X=x+i*W,Y=y+j*H,q=g.createLinearGradient(X,Y,X+W,Y+H);q.addColorStop(0,'rgba(255,255,255,.13)');q.addColorStop(1,'rgba(0,0,0,.08)');g.fillStyle=q;g.fillRect(X,Y,W,H);g.fillStyle='rgba(0,0,0,.4)';g.fillRect(X,Y,5,H);g.fillRect(X,Y,W,5);g.fillStyle='rgba(255,255,255,.32)';g.fillRect(X+5,Y+5,3,H-5);g.fillRect(X+5,Y+5,W-5,3)}};
const PAN={
 tamo:mt('템바보드 오크',tam('#cfa06a',1)),tamn:mt('템바보드 월넛',tam('#7d5638',1)),tamw:mt('템바보드 화이트',tam('#f0eee8')),tamb:mt('템바보드 블랙',tam('#37383a')),
 lou:mt('루버 월넛',slat('#86603f',70,.62,'rgba(20,13,8,.94)')),loo:mt('루버 오크',slat('#c79a63',70,.62,'rgba(48,32,18,.92)')),aco:mt('흡음 패널',slat('#b98d5c',40,.68,'rgba(18,18,19,.97)')),
 wai:mt('웨인스코팅',wains),sli:mt('슬림 패널 크림',slim('#e6dfd2')),slg:mt('슬림 패널 그레이',slim('#8f9192'))};
const POS={sides:'벽 양쪽',left:'왼쪽',right:'오른쪽',back:'TV 뒤 기둥',all:'벽 전체'};

/* ---- 메탈 · 조명 ---- */
const COL={gold:['골드',['#7d5a22','#f3d891','#c79a45','#8d6728']],silver:['스테인리스',['#6f7477','#fafcfd','#b7bdc0','#7e8488']],black:['블랙',['#0c0c0d','#5a5c5f','#26272a','#0a0a0b']],rose:['로즈골드',['#7f4d3d','#f4cbb8','#c48b75','#89523f']]};
const LIN={edge:'패널 경계선',frame:'TV 둘레 액자',vert:'세로 라인 3줄',horz:'가로 라인',border:'벽 테두리',grid:'대형 격자'};
const LED={tv:'TV 뒤 은은하게',top:'천장 라인',pan:'패널 옆선',bot:'아래쪽 라인'};
const TEMP={warm:['전구색','255,186,108'],neu:['주백색','255,226,186'],cool:['주광색','226,238,255']};

// d={W,H,tv:{x,y,w,h}} 벽 크기와 TV 자리
function panels(s,d){if(!s.p||!PAN[s.p])return[];const w=Math.min(d.W,(s.pw||60)*10),c=d.tv;
  return({sides:()=>w*2>=d.W?[[0,0,d.W,d.H]]:[[0,0,w,d.H],[d.W-w,0,w,d.H]],left:()=>[[0,0,w,d.H]],right:()=>[[d.W-w,0,w,d.H]],back:()=>{const a=Math.max(0,c.x-w),b=Math.min(d.W,c.x+c.w+w);return[[a,0,b-a,d.H]]},all:()=>[[0,0,d.W,d.H]]}[s.pp||'sides'])()}
const inner=(s,d)=>panels(s,d).flatMap(([x,y,w])=>[x,x+w]).filter(x=>x>5&&x<d.W-5);
function lines(s,d){if(!s.l)return[];const {W,H,tv:c}=d,L=[],r=(x,y,w,h)=>L.push([x,y,x+w,y],[x+w,y,x+w,y+h],[x,y+h,x+w,y+h],[x,y,x,y+h]);
  if(s.l==='edge'){const e=inner(s,d);(e.length?e:[c.x-150,c.x+c.w+150].filter(x=>x>0&&x<W)).forEach(x=>L.push([x,0,x,H]))}
  if(s.l==='frame'){const m=Math.min(130,c.x*.8,(W-c.x-c.w)*.8,c.y*.8,(H-c.y-c.h)*.8);if(m>15)r(c.x-m,c.y-m,c.w+2*m,c.h+2*m)}
  if(s.l==='vert'){const a=(c.x>W-c.x-c.w)?0:c.x+c.w,b=a?W:c.x,g=(b-a)/4;for(const i of[0,1,2])L.push([a+g*1.6+i*Math.min(90,g*.7),0,a+g*1.6+i*Math.min(90,g*.7),H])}
  if(s.l==='horz'){const y=Math.max(H*.08,c.y-Math.min(260,c.y*.5));L.push([0,y,W,y],[0,y-60,W,y-60])}
  if(s.l==='border'){const m=Math.min(110,H*.05);r(m,m,W-2*m,H-2*m)}
  if(s.l==='grid'){const n=Math.max(2,Math.round(W/1200));for(let i=1;i<n;i++)L.push([W*i/n,0,W*i/n,H]);L.push([0,H*.5,W,H*.5])}
  return L}
function leds(s,d){const {W,H,tv:c}=d,L=[],a=s.g||[];if(a.includes('tv')){const m=40;L.push([c.x+m,c.y+m,c.x+c.w-m,c.y+m],[c.x+c.w-m,c.y+m,c.x+c.w-m,c.y+c.h-m],[c.x+m,c.y+c.h-m,c.x+c.w-m,c.y+c.h-m],[c.x+m,c.y+m,c.x+m,c.y+c.h-m])}
  if(a.includes('top'))L.push([0,0,W,0]);if(a.includes('bot'))L.push([0,H,W,H]);
  if(a.includes('pan')){const e=inner(s,d);(e.length?e:[c.x-150,c.x+c.w+150].filter(x=>x>0&&x<W)).forEach(x=>L.push([x,0,x,H]))}return L}

const cvs=(w,h)=>{const c=document.createElement('canvas');c.width=Math.max(1,Math.round(w));c.height=Math.max(1,Math.round(h));return c};
// 벽 전체를 덮는 그림 한 장 (투명한 곳은 원래 벽이 보임)
function layer(s,d,vt,max=2048){
  const z=Math.min(max/d.W,max/d.H,.62),c=cvs(d.W*z,d.H*z),g=c.getContext('2d');g.scale(c.width/d.W,c.height/d.H);
  if(MAT[s.m])MAT[s.m].f(g,0,0,d.W,d.H);
  const P=panels(s,d);for(const [x,y,w,h] of P){
    for(const [X,dir] of[[x,-1],[x+w,1]])if(X>5&&X<d.W-5){const q=g.createLinearGradient(X,0,X+dir*70,0);q.addColorStop(0,'rgba(0,0,0,.42)');q.addColorStop(.3,'rgba(0,0,0,.14)');q.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=q;g.fillRect(dir>0?X:X-70,y,70,h)}
    clip(g,x,y,w,h,()=>PAN[s.p].f(g,x,y,w,h))}
  const t=d.tv,T=s.t||10,col=(COL[s.c]||COL.gold)[1];
  for(const [x,y,X,Y] of lines(s,d)){const v=Math.abs(X-x)<1,q=v?g.createLinearGradient(x-T/2,0,x+T/2,0):g.createLinearGradient(0,y-T/2,0,y+T/2);col.forEach((k,i)=>q.addColorStop(i/3,k));
    g.fillStyle='rgba(0,0,0,.3)';v?g.fillRect(x+T/2,y,T*.6,Y-y):g.fillRect(x,y+T/2,X-x,T*.6);g.fillStyle=q;v?g.fillRect(x-T/2,y-T/2,T,Y-y+T):g.fillRect(x-T/2,y-T/2,X-x+T,T);
    const n=v?g.createLinearGradient(0,y,0,Y):g.createLinearGradient(x,0,X,0);n.addColorStop(0,'rgba(255,255,255,.25)');n.addColorStop(.35,'rgba(255,255,255,0)');n.addColorStop(.6,'rgba(0,0,0,.2)');n.addColorStop(1,'rgba(255,255,255,.12)');g.fillStyle=n;v?g.fillRect(x-T/2,y,T,Y-y):g.fillRect(x,y-T/2,X-x,T)}
  if(vt||s.m||P.some(([x,,w])=>x<t.x+t.w&&x+w>t.x)){const o=20000;g.save();g.shadowColor='rgba(0,0,0,.6)';g.shadowBlur=60*z;g.shadowOffsetX=(o+10)*z;g.shadowOffsetY=26*z;g.fillStyle='#000';g.fillRect(t.x-o,t.y,t.w,t.h);g.restore()}
  return c}
function glow(s,d){const z=Math.min(420/d.W,420/d.H),c=cvs(d.W*z,d.H*z),g=c.getContext('2d'),k=(TEMP[s.gc]||TEMP.warm)[1];g.fillStyle='#000';g.fillRect(0,0,c.width,c.height);g.globalCompositeOperation='lighter';g.lineCap='round';
  for(const [x,y,X,Y] of leds(s,d))for(const [r,a] of[[330,.3],[150,.34],[50,.3]]){g.save();const o=5000;g.shadowColor=`rgba(${k},${a})`;g.shadowBlur=r*z;g.shadowOffsetX=o;g.strokeStyle='#fff';g.lineWidth=Math.max(3,r*.55*z);g.beginPath();g.moveTo(x*z-o,y*z);g.lineTo(X*z-o,Y*z);g.stroke();g.restore()}
  return c}
function qty(s,d){const len=a=>a.reduce((q,[x,y,X,Y])=>q+Math.hypot(X-x,Y-y),0)/1000;return{wall:MAT[s.m]?d.W*d.H/1e6:0,pan:panels(s,d).reduce((q,p)=>q+p[2]*p[3],0)/1e6,line:len(lines(s,d)),led:len(leds(s,d))}}
const name=s=>[MAT[s.m]&&MAT[s.m].n,PAN[s.p]&&PAN[s.p].n,s.l&&(COL[s.c]||COL.gold)[0]+' 라인',(s.g||[]).length&&'간접조명'].filter(Boolean).join(' + ');

/* ---- 예시 소품 (직접 그린 그림, 실제 판매 제품으로 교체 대상) ---- */
function art(w,h,f){const z=900/Math.max(w,h),c=cvs(w*z,h*z),g=c.getContext('2d');g.scale(z,z);f(g,w,h);return c.toDataURL('image/png')}
const bar=(g,x,y,w,h,c)=>{const q=g.createLinearGradient(0,y,0,y+h);q.addColorStop(0,tone(c,1.12));q.addColorStop(.35,c);q.addColorStop(1,tone(c,.68));g.fillStyle=q;g.beginPath();g.roundRect(x,y,w,h,Math.min(4,h/3));g.fill()};
const clay=(g,x,r,c)=>{const q=g.createLinearGradient(x-r,0,x+r,0);q.addColorStop(0,tone(c,1.06));q.addColorStop(.45,c);q.addColorStop(1,tone(c,.7));return q};
const vase=(g,x,y,s,c='#ddd5c7')=>{g.fillStyle=clay(g,x,s*.5,c);g.beginPath();g.moveTo(x-s*.16,y-s);g.bezierCurveTo(x-s*.12,y-s*.75,x-s*.55,y-s*.7,x-s*.45,y-s*.3);g.quadraticCurveTo(x-s*.4,y,x-s*.24,y);g.lineTo(x+s*.24,y);g.quadraticCurveTo(x+s*.4,y,x+s*.45,y-s*.3);g.bezierCurveTo(x+s*.55,y-s*.7,x+s*.12,y-s*.75,x+s*.16,y-s);g.fill()};
const twig=(g,x,y,s)=>{const r=rng(9);g.lineCap='round';for(let i=0;i<6;i++){const a=(i-2.5)*.17,l=s*(.8+r()*.3),X=x+Math.sin(a)*l,Y=y-Math.cos(a)*l;g.strokeStyle='#9c8662';g.lineWidth=2.4;g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+Math.sin(a)*l*.3,y-l*.6,X,Y);g.stroke();g.fillStyle='#d9c6a0';for(let j=0;j<5;j++){g.beginPath();g.ellipse(X-(X-x)*j*.09+(j%2?4:-4),Y+(y-Y)*j*.09,4,9,a,0,7);g.fill()}}};
const ring=(g,x,y,r,c='#e6dfd2')=>{g.strokeStyle=clay(g,x,r,c);g.lineWidth=r*.52;g.beginPath();g.arc(x,y-r*1.22,r*.95,0,7);g.stroke()};
const plant=(g,x,y,s)=>{g.fillStyle=clay(g,x,s*.4,'#ece7dd');g.beginPath();g.moveTo(x-s*.38,y-s*.6);g.lineTo(x+s*.38,y-s*.6);g.lineTo(x+s*.28,y);g.lineTo(x-s*.28,y);g.fill();const r=rng(21);for(let i=0;i<34;i++){const a=r()*Math.PI*2,d=r()*s*.55;g.fillStyle=['#4f7a43','#6a9657','#3d6436'][i%3];g.save();g.translate(x+Math.cos(a)*d*1.2,y-s*.82+Math.sin(a)*d*.62);g.rotate(a);g.beginPath();g.ellipse(0,0,s*.17,s*.085,0,0,7);g.fill();g.restore()}};
const rail=(c,deco)=>(g,w,h)=>{const y=h-46;bar(g,0,y+8,w,20,c);for(const x of[26,w-46])bar(g,x,y-14,18,60,c);deco(g,w,y+8)};
function seg(g,x,y,w,h,n){const t=h*.12,m={0:'abcdef',1:'bc',2:'abged',3:'abgcd'}[n],s={a:[x,y,x+w,y],b:[x+w,y,x+w,y+h/2],c:[x+w,y+h/2,x+w,y+h],d:[x,y+h,x+w,y+h],e:[x,y+h/2,x,y+h],f:[x,y,x,y+h/2],g:[x,y+h/2,x+w,y+h/2]};g.lineWidth=t;g.lineCap='round';for(const k of m){const [a,b,c,d]=s[k],u=Math.sign(c-a)*t*.75,v=Math.sign(d-b)*t*.75;g.beginPath();g.moveTo(a+u,b+v);g.lineTo(c-u,d-v);g.stroke()}}
const digits=(g,x,y,W,h,c)=>{const w=W*.15;g.strokeStyle=c;[1,2,3,0].forEach((n,i)=>seg(g,x+[0,.24,.6,.85][i]*W,y,w,h,n));g.fillStyle=c;for(const q of[.3,.7]){g.beginPath();g.arc(x+W*.495,y+h*q,h*.075,0,7);g.fill()}};
const EX=[
 ['xrw','화이트 레일 선반',1200,190,[1500,1200,900],'top',rail('#f1eee7',(g,w,y)=>{vase(g,w*.8,y,110)})],
 ['xr2','화이트 2단 레일',1200,330,[1500,1200,900],'top',(g,w,h)=>{for(const x of[30,w-46])bar(g,x,0,16,h,'#ece9e2');for(const y of[h*.36,h-34])bar(g,0,y,w,20,'#f4f1ea');vase(g,w*.8,h-34,120);ring(g,w*.2,h-34,44)}],
 ['xrb','블랙 레일 선반',1200,190,[1500,1200,900],'bottom',rail('#2a2b2d',(g,w,y)=>{ring(g,w*.8,y,52);vase(g,w*.7,y,70,'#8d8579')})],
 ['xwd','우드 선반',1200,180,[1500,1200,900],'bottom',(g,w,h)=>{bar(g,0,h-32,w,32,'#c0905a');ring(g,w*.82,h-32,54);vase(g,w*.72,h-32,80,'#efe9dd')}],
 ['xpl','플랜트 선반',600,300,[800,600],'right',(g,w,h)=>{bar(g,0,h-26,w,24,'#efece5');plant(g,w*.36,h-26,170);vase(g,w*.74,h-26,100,'#cbb89c')}],
 ['xtw','꽃가지 선반',600,340,[800,600],'right',(g,w,h)=>{bar(g,0,h-26,w,24,'#2a2b2d');twig(g,w*.34,h-130,190);vase(g,w*.34,h-26,120);vase(g,w*.7,h-26,70,'#a89a86')}],
 ['xck','디지털 숫자 시계',420,150,[500,420,350],'top',(g,w,h)=>{digits(g,24,24,w-48,h-48,'rgba(70,70,74,.45)');g.shadowColor='#fff';g.shadowBlur=14;digits(g,20,20,w-48,h-48,'#fffdf8')}],
 ['xcb','블랙 디지털 시계',420,150,[500,420,350],'top',(g,w,h)=>{g.fillStyle='#17181a';g.beginPath();g.roundRect(0,0,w,h,10);g.fill();g.shadowColor='#fff';g.shadowBlur=10;digits(g,60,34,w-120,h-68,'#fff')}],
 ['xmb','천장 와이어 모빌',800,620,[1000,800,600],'right',(g,w,h)=>{g.strokeStyle='#3c3d3f';g.lineWidth=4;g.beginPath();g.moveTo(w*.5,0);g.lineTo(w*.5,h*.24);g.moveTo(w*.08,h*.32);g.quadraticCurveTo(w*.5,h*.14,w*.9,h*.3);g.moveTo(w*.08,h*.32);g.lineTo(w*.08,h*.5);g.moveTo(w*.9,h*.3);g.lineTo(w*.9,h*.42);g.moveTo(w*.62,h*.52);g.quadraticCurveTo(w*.8,h*.38,w*.98,h*.5);g.moveTo(w*.62,h*.52);g.lineTo(w*.62,h*.66);g.moveTo(w*.98,h*.5);g.lineTo(w*.98,h*.6);g.stroke();g.fillStyle=clay(g,w*.13,100,'#efe8da');g.beginPath();g.arc(w*.13,h*.65,w*.115,0,7);g.fill();g.fillStyle=clay(g,w*.62,90,'#c9a271');g.beginPath();g.arc(w*.62,h*.68,w*.13,0,Math.PI);g.fill();g.fillStyle=clay(g,w*.93,50,'#8f9384');g.beginPath();g.ellipse(w*.93,h*.68,w*.05,h*.1,0,0,7);g.fill()}],
 ['xob','입체 원형 조형',700,520,[900,700,500],'right',(g,w,h)=>{const o=(x,y,r,c)=>{g.shadowColor='rgba(0,0,0,.4)';g.shadowBlur=20;g.shadowOffsetY=8;g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,7);g.fill();g.shadowColor='transparent';const q=g.createRadialGradient(x-r*.4,y-r*.4,0,x,y,r*1.1);q.addColorStop(0,'rgba(255,255,255,.4)');q.addColorStop(.7,'rgba(255,255,255,0)');q.addColorStop(1,'rgba(0,0,0,.24)');g.fillStyle=q;g.fill()};o(w*.33,h*.45,w*.3,'#e9e2d5');o(w*.72,h*.6,w*.23,'#c7a26a');o(w*.68,h*.2,w*.12,'#8b7e6f')}],
 ['xsb','사운드바 + 거치대',1000,72,[1200,1000,800],'bottom',(g,w,h)=>{g.fillStyle='#1d1e20';g.beginPath();g.roundRect(0,0,w,h-10,16);g.fill();const q=g.createLinearGradient(0,0,0,h);q.addColorStop(0,'rgba(255,255,255,.3)');q.addColorStop(.25,'rgba(255,255,255,.03)');g.fillStyle=q;g.fill();g.fillStyle='rgba(255,255,255,.07)';for(let x=26;x<w-26;x+=9)g.fillRect(x,14,3,h-34);bar(g,w*.18,h-12,w*.64,12,'#8a8d90')}]];
const extras=()=>EX.map(([id,name,w,h,sz,spot,f])=>({id,name,w:sz[1]||sz[0],sizes:sz.map(v=>['',v]),spot,extra:true,src:art(w,h,f)}));

/* ---- 콘셉트. 소품: [제품, 가로cm, 좌우 위치(TV 폭 비율), 't'위/'b'아래/'s'옆, 간격mm] ---- */
const PORT=[
 ['BS-01','미니멀 화이트',{m:'mw'},[],[['xr2',120,0,'t',90]],[['xr2',120,0,'t',70],['xck',42,0,'t',480]]],
 ['BS-02','베이지 스톤',{m:'tv'},[['xwd',120,0,'b',40]],[['xrw',150,0,'t',90]],[['xck',42,.62,'t',60],['xwd',90,.3,'b',40]]],
 ['BS-03','그레이 마블',{m:'gm'},[],[['xrb',120,0,'b',40]],[['xck',42,.62,'t',60],['xrb',120,0,'b',40]]],
 ['BS-04','우드 밸런스',{m:'oak'},[],[['xwd',120,0,'b',40]],[['xck',42,0,'t',110],['xwd',120,0,'b',40]]],
 ['BS-05','블랙 포인트',{m:'ivory'},[['xrb',120,0,'b',40]],[['xtw',60,-.78,'s',0]],[['xcb',42,.62,'t',60],['xrb',120,0,'b',40]]],
 ['BS-06','시계 중심',{m:'white'},[['xck',50,0,'t',140]],[['xck',50,0,'t',140],['xpl',60,.78,'s',0]],[['xr2',120,0,'t',70],['xck',42,0,'t',480]]],
 ['BS-07','레일 갤러리',{m:'beige'},[['xrw',150,0,'t',110]],[['xrw',120,.12,'t',80],['xrw',90,-.3,'t',330]],[['xrw',120,.05,'t',80],['xrw',90,-.32,'t',330],['xck',42,.66,'t',120]]],
 ['BS-08','좌우 비대칭',{m:'bm'},[['xpl',80,-.4,'t',90]],[['xtw',80,.4,'t',90]],[['xck',42,-.5,'t',120],['xtw',80,.42,'t',90]]],
 ['BS-09','소프트 오브제',{},[['xrw',150,0,'t',100]],[['xrw',120,-.12,'t',90],['xmb',60,.5,'t',160]],[['xrw',120,0,'t',90],['xck',42,.66,'t',120]]],
 ['BS-10','프리미엄 와이드',{m:'bm'},[],[['xrw',150,0,'b',40]],[['xck',50,.66,'t',40],['xtw',80,.8,'s',0]]]];
PORT[8][2]={p:'sli',pp:'all'};
const RE=[
 ['템바 사이드',{p:'tamo',pp:'sides',pw:60,l:'edge',c:'gold',t:10}],
 ['호텔 라운지',{m:'greige',p:'tamn',pp:'sides',pw:70,l:'edge',c:'gold',t:10,g:['pan'],gc:'warm',n:.75}],
 ['프렌치 크림',{p:'wai',pp:'all',l:'frame',c:'gold',t:10}],
 ['마블 골드 라인',{m:'mw',l:'vert',c:'gold',t:15}],
 ['블랙 시네마',{m:'char',p:'aco',pp:'back',pw:35,g:['tv'],gc:'warm',n:.6},[['xsb',100,0,'b',20]]],
 ['월넛 한쪽 루버',{m:'ivory',p:'lou',pp:'right',pw:80,l:'edge',c:'black',t:10,g:['top'],gc:'neu'}]];
window.BS_STYLE={MAT,PAN,POS,COL,LIN,LED,TEMP,PORT,RE,layer,glow,qty,name,extras,panels};
}
