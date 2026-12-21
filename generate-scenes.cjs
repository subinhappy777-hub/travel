// Generate the original, locally served destination illustrations.
const fs=require('node:fs'), path=require('node:path');
const scenes=[
  {id:'gangneung',sky:['#e9bd8c','#f7dbad','#80a9ac'],water:['#80aaab','#386f75'],hills:['#a6ad91','#718e7e','#416b5c'],type:'coast'},
  {id:'seoul',sky:['#8caaa9','#e4c7a4','#a5aaa0'],water:['#789b9b','#405e61'],hills:['#a4ad98','#788d81','#536d61'],type:'city'},
  {id:'busan',sky:['#8fb8b9','#f1d5a8','#92b8b1'],water:['#75a9ad','#316c76'],hills:['#a2af91','#668a75','#426e60'],type:'bay'},
  {id:'jeonju',sky:['#dfae86','#f4d7ae','#aeb29b'],water:['#a58f70','#625f49'],hills:['#b4b29a','#84917a','#536e58'],type:'hanok'}
];
for(const [index,s] of scenes.entries()){
  let seed=1234+index*7919;
  const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
  const n=(a,b)=>a+(b-a)*rand(), f=v=>v.toFixed(1);
  let art=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 720" preserveAspectRatio="xMidYMid slice">
  <defs>
    <linearGradient id="sky" x2=".16" y2="1"><stop stop-color="${s.sky[0]}"/><stop offset=".55" stop-color="${s.sky[1]}"/><stop offset="1" stop-color="${s.sky[2]}"/></linearGradient>
    <linearGradient id="water" x2=".25" y2="1"><stop stop-color="${s.water[0]}"/><stop offset="1" stop-color="${s.water[1]}"/></linearGradient>
    <linearGradient id="shade" x2="0" y2="1"><stop stop-color="#263b31" stop-opacity="0"/><stop offset="1" stop-color="#263b31" stop-opacity=".22"/></linearGradient>
    <filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".72" numOctaves="3" stitchTiles="stitch"/></filter>
  </defs><rect width="600" height="720" fill="url(#sky)"/>
  <circle cx="${index%2?405:445}" cy="135" r="48" fill="#ffe2ad" opacity=".8"/>`;
  for(let i=0;i<22;i++){
    const x=n(-90,590),y=n(35,220),w=n(30,150);
    art+=`<path d="M${f(x)} ${f(y)}q${f(w*.5)} -9 ${f(w)} 0" stroke="#fbe8cb" stroke-width="${f(n(2,7))}" opacity=".23" fill="none" stroke-linecap="round"/>`;
  }
  for(let layer=0;layer<3;layer++){
    const y=235+layer*51;
    let d=`M-30 ${y+20}`;
    for(let x=-30;x<630;x+=110)d+=` Q${x+45} ${f(y+n(-45,15))} ${x+110} ${f(y+n(-10,25))}`;
    art+=`<path d="${d} L650 490 H-30Z" fill="${s.hills[layer]}"/>`;
  }
  if(s.type==='city'||s.type==='hanok'){
    art+=`<path d="M0 405Q260 369 600 400V720H0Z" fill="url(#water)"/>`;
    for(let row=0;row<4;row++){
      let x=-15;
      while(x<620){
        const w=n(22,47),h=n(18,s.type==='city'?65:35),y=390+row*33;
        const colors=['#d8c4a5','#b7ab91','#e1cfad','#a49c85'];
        art+=`<rect x="${f(x)}" y="${f(y-h)}" width="${f(w)}" height="${f(h)}" fill="${colors[Math.floor(rand()*4)]}"/>`;
        art+=s.type==='hanok'
          ?`<path d="M${f(x-5)} ${f(y-h)}q8 -3 ${f(w*.5+5)} -14q${f(w*.5)} 11 ${f(w*.5+5)} 14Z" fill="#4e6258"/>`
          :`<path d="M${f(x+5)} ${f(y-h+8)}h${f(w-10)}m-${f(w-10)} 8h${f(w-10)}" stroke="#738076" stroke-width="2" opacity=".7"/>`;
        x+=w+n(3,9);
      }
    }
    art+=`<path d="M0 590Q130 535 255 590T600 552V720H0Z" fill="${s.hills[2]}"/>`;
  }else{
    art+=`<path d="M0 350Q270 390 600 340V720H0Z" fill="url(#water)"/>
    <path d="M0 371Q190 390 270 459T600 592V720H0Z" fill="#d5bd94"/>
    <path d="M0 393Q180 405 262 480T600 628V720H0Z" fill="${s.hills[2]}"/>
    <path d="M0 374Q190 390 270 459T600 592" fill="none" stroke="#e9ddbd" stroke-width="7" opacity=".8"/>`;
    for(let i=0;i<100;i++){
      const x=n(230,610),y=n(374,590);
      if(y<385+x*.32)art+=`<path d="M${f(x)} ${f(y)}h${f(n(8,35))}" stroke="#bdd3c6" stroke-width="${f(n(1,3))}" opacity=".48" stroke-linecap="round"/>`;
    }
  }
  for(let i=0;i<260;i++){
    const x=n(-12,612),y=n(420,750);
    const land=s.type==='coast'||s.type==='bay'?y>405+x*.37:y>590-x*.05;
    if(!land)continue;
    const r=n(3,13)*(y/650),colors=['#315b49','#47725a','#64846a','#799172'];
    art+=`<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(r)}" ry="${f(r*1.3)}" fill="${colors[Math.floor(rand()*4)]}" opacity=".85"/>`;
  }
  art+='<rect width="600" height="720" fill="url(#shade)"/><rect width="600" height="720" filter="url(#grain)" opacity=".085" style="mix-blend-mode:multiply"/></svg>';
  fs.writeFileSync(path.join(__dirname,'scene-'+s.id+'.svg'),art);
}
