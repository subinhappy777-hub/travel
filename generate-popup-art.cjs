// Original editorial illustrations for popup categories.
const fs = require('node:fs');
const path = require('node:path');
const circle = (x,y,r,fill,extra='') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${extra}/>`;
const rect = (x,y,w,h,r,fill,extra='') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" ${extra}/>`;
const line = (d,stroke,width=2,extra='') => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
const shape = (d,fill,extra='') => `<path d="${d}" fill="${fill}" ${extra}/>`;
const scenes = {
  music: {
    colors:['#aa9bc3','#726a9b','#35385e','#e1b6d0'],
    draw: () => [
      shape('M0 20 L72 25 L178 290 L96 290Z','#ead7f0','opacity=".3"'),
      shape('M320 8 L252 24 L137 292 L223 292Z','#e7a9ca','opacity=".3"'),
      rect(34,67,252,151,10,'#453f6c'),rect(42,75,236,131,5,'url(#glass)'),
      ...Array.from({length:7},(_,i)=>line(`M${48+i*34} 80 V200`,'#d3b7d9',1,'opacity=".4"')),
      circle(160,139,47,'#37334f'),circle(160,139,38,'none','stroke="#9284b4"'),
      circle(160,139,29,'none','stroke="#9284b4"'),circle(160,139,16,'#df9aab'),circle(160,139,4,'#544563'),
      shape('M19 226 L302 226 L320 250 L0 250Z','#b0a0c2'),
      rect(0,250,320,13,3,'#67577d'),
      rect(43,195,43,42,4,'#d1b6d4'),rect(49,200,31,29,2,'#7d688f'),
      rect(236,195,40,42,4,'#c6a4cb'),circle(256,215,11,'#6c5d82'),
      ...[38,90,230,282].map(x=>circle(x,49,5,'#f7d4df'))
    ].join('')
  },
  tech: {
    colors:['#91b8bd','#548e99','#345969','#b7dfd6'],
    draw: () => [
      ...Array.from({length:8},(_,i)=>line(`M${i*45-15} 0 V${37+i%3*13} l-22 22 v77`,'#d2e8e3',1,'opacity=".45"')),
      shape('M39 230 L278 230 L303 247 L18 247Z','#a9c8c6'),
      rect(52,65,216,158,12,'#315769'),rect(61,75,198,137,6,'url(#glass)'),
      rect(76,91,91,101,7,'#91c6c2'),rect(178,92,65,11,4,'#d9e9de'),
      ...[0,1,2,3].map(i=>rect(179,116+i*19,52-i*5,6,3,'#c3dbd7')),
      circle(121,141,27,'#e0eee3'),circle(121,141,18,'#73a9a7'),
      line('M109 141 H133 M121 129 V153','#f5f3db',3),
      rect(142,222,36,14,3,'#71999b'),rect(116,236,88,5,3,'#537c80')
    ].join('')
  },
  beauty: {
    colors:['#d2a9a4','#ae797e','#69505e','#f0d0bf'],
    draw: () => [
      shape('M0 183 Q75 154 154 180 T320 165 V266 H0Z','#ad7879'),
      shape('M0 219 Q130 195 320 213 V274 H0Z','#e2b7a7'),
      shape('M43 228 L62 207 H261 L280 228Z','#eed1bc'),
      rect(43,228,237,17,3,'#bd8a81'),
      rect(105,125,107,85,14,'#9b6764'),rect(110,130,97,74,11,'url(#glass)'),
      rect(133,104,50,26,4,'#d5a975'),rect(128,91,60,19,5,'#684c50'),
      rect(126,150,65,29,3,'#f4ddc6'),line('M137 160 H180 M144 167 H173','#9a746b',2),
      shape('M193 100 Q228 69 244 94 Q222 94 196 107Z','#e9bdad'),
      shape('M191 103 Q221 102 233 122 Q204 116 188 108Z','#d3968a'),
      ...[55,74,242,261].map((x,i)=>circle(x,105+i%2*13,2.5,'#f8e1cb'))
    ].join('')
  },
  skincare: {
    colors:['#b5c5a3','#829d81','#486d59','#e3dfb4'],
    draw: () => [
      shape('M0 203 Q87 178 160 197 T320 188 V265 H0Z','#92a286'),
      rect(26,226,268,14,6,'#cad0ad'),
      ...[0,1,2,3,4].map((i)=>shape(`M${52+i*5} 221 Q${12+i*12} ${161-i*12} ${34+i*11} ${126-i*8} Q${83+i*3} 169 ${52+i*5} 221Z`,['#587b61','#6a8c68','#769975','#89a37a','#a0b48a'][i])),
      rect(100,122,58,99,10,'url(#glass)'),rect(110,105,38,21,4,'#e1d9b5'),
      rect(116,94,26,14,4,'#66775b'),rect(111,156,36,30,3,'#e8e3c7'),
      rect(178,157,84,64,12,'#dfd9b8'),rect(175,146,90,18,7,'#647c63'),
      rect(193,177,53,22,3,'#f2e8c9'),line('M203 185 H236','#9caa83')
    ].join('')
  },
  fashion: {
    colors:['#c9a994','#9d827b','#665d62','#ecd0af'],
    draw: () => [
      rect(40,70,240,5,3,'#e8c9a5'),rect(45,73,5,159,2,'#bc987f'),rect(270,73,5,159,2,'#bc987f'),
      ...[0,1,2].map((i)=>{
        const x=73+i*65, c=['#d8bba4','#849384','#b76f65'][i];
        return line(`M${x} 79 q-7 -10 1 -10 q8 0 3 12 l-18 11 h34 l-19 -11`,'#e4c6a4',2)
          +shape(`M${x-13} 93 l-17 13 9 27 10 -5 -2 70 h42 l-3 -70 10 5 9 -27 -18 -13 q-17 17 -40 0Z`,c)
          +line(`M${x+3} 113 v78`,'#725e59',1,'opacity=".5"');
      }),
      rect(30,231,260,7,3,'#c8a98f')
    ].join('')
  },
  food: {
    colors:['#dfba94','#be8c70','#785c52','#f4dbb3'],
    draw: () => [
      rect(22,197,276,39,9,'#aa7961'),rect(16,192,288,12,5,'#e4c19d'),
      shape('M62 151 H145 L135 192 H74Z','#f2ddbe'),rect(58,145,92,10,5,'#fbebd2'),
      line('M145 157 Q173 155 161 174 Q155 181 140 179','#efdab9',6),
      ...[0,1,2].map(i=>line(`M${80+i*20} 134 q-10 -11 0 -22 q9 -9 0 -20`,'#f4ddbd',3,'opacity=".7"')),
      shape('M176 183 Q185 136 222 139 Q254 142 270 183Z','#e8b375'),
      ...[192,207,222,237].map(x=>line(`M${x} 154 q-8 13 1 24`,'#b97c52',2))
    ].join('')
  },
  gallery: {
    colors:['#b3b5a0','#838e7b','#4b665d','#e1d2af'],
    draw: () => [
      rect(32,59,256,156,8,'#a6b09a'),rect(44,70,232,134,4,'url(#glass)'),
      rect(65,87,83,83,4,'#e3ccac'),shape('M71 157 Q90 102 118 126 T143 139 V164 H71Z','#839584'),
      circle(117,105,11,'#c78e74'),rect(174,85,77,89,4,'#d6c6a8'),
      shape('M183 160 L210 98 241 160Z','#a77b6d'),
      shape('M0 218 L320 218 L320 264 H0Z','#829487'),
      rect(110,196,100,33,5,'#d2c4a5'),circle(160,181,18,'#e6d7b4')
    ].join('')
  }
};
for (const [name, scene] of Object.entries(scenes)) {
  const [top,mid,dark,light] = scene.colors;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 400" preserveAspectRatio="xMidYMid slice">
  <defs>
    <linearGradient id="bg" x2=".85" y2="1"><stop stop-color="${top}"/><stop offset=".58" stop-color="${mid}"/><stop offset="1" stop-color="${dark}"/></linearGradient>
    <linearGradient id="glass" x2=".8" y2="1"><stop stop-color="${light}"/><stop offset="1" stop-color="${mid}"/></linearGradient>
    <linearGradient id="floor" x2="0" y2="1"><stop stop-color="${dark}" stop-opacity=".15"/><stop offset="1" stop-color="${dark}"/></linearGradient>
    <pattern id="grain" width="8" height="8" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r=".65" fill="#fff" opacity=".2"/></pattern>
  </defs>
  <path fill="url(#bg)" d="M0 0h320v400H0z"/>
  <circle cx="267" cy="24" r="69" fill="${light}" opacity=".18"/>
  <path d="M0 31 Q150 3 320 47" fill="none" stroke="${light}" opacity=".35"/>
  ${scene.draw()}
  <path d="M0 252 Q150 240 320 255 V400 H0Z" fill="url(#floor)"/>
  <path fill="url(#grain)" d="M0 0h320v400H0z"/>
  </svg>`;
  fs.writeFileSync(path.join(__dirname, `popup-art-${name}.svg`),svg);
}
