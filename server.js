const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const {createHash}=require('node:crypto');
const {compareFestivalDates}=require('./date-order.js');
const root = __dirname;
try {
  for (const line of fs.readFileSync(path.join(root,'.env'),'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
    if(match && !process.env[match[1]]) process.env[match[1]]=match[2].replace(/^['"]|['"]$/g,'');
  }
} catch(e) { if(e.code!=='ENOENT') throw e; }
const tourKey=process.env.TOUR_API_KEY, restKey=process.env.KAKAO_REST_KEY, jsKey=process.env.KAKAO_JS_KEY;
const standardKey=process.env.FESTIVAL_STANDARD_KEY;
const json=(res,status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
async function upstream(url,headers={}) {
  const r=await fetch(url,{headers,signal:AbortSignal.timeout(12000)});
  if(!r.ok) throw new Error(`외부 API 요청 실패 (${r.status})`);
  return r.json();
}
async function tour(operation,params) {
  const url=new URL(`https://apis.data.go.kr/B551011/KorService2/${operation}`);
  let key=tourKey; try { if(key.includes('%')) key=decodeURIComponent(key); } catch {}
  for(const [k,v] of Object.entries({serviceKey:key,MobileOS:'ETC',MobileApp:'MoaMap',_type:'json',...params})) url.searchParams.set(k,v);
  const data=await upstream(url);
  if(data.response?.header?.resultCode!=='0000') throw new Error('관광공사 API 응답 오류');
  return data.response.body;
}
function items(body) {const it=body?.items?.item;return Array.isArray(it)?it:it?[it]:[];}
function event(it) {
  return {id:String(it.contentid),name:it.title||'',address:[it.addr1,it.addr2].filter(Boolean).join(' '),lat:Number(it.mapy),lng:Number(it.mapx),start:it.eventstartdate||'',end:it.eventenddate||'',image:it.firstimage||'',tel:it.tel||'',overview:it.overview||''};
}
let festivalCache=null,popupCache=null;
async function standardFestivals() {
  const fetchPage=async page=>{
    const u=new URL('https://api.data.go.kr/openapi/tn_pubr_public_cltur_fstvl_api');
    let key=standardKey;try{if(key.includes('%'))key=decodeURIComponent(key);}catch{}
    for(const [k,v] of Object.entries({serviceKey:key,type:'json',pageNo:page,numOfRows:100}))u.searchParams.set(k,v);
    const data=await upstream(u);
    const response=data.response||data;
    if(response.header?.resultCode && !['00','0000','NORMAL_SERVICE'].includes(String(response.header.resultCode)))throw new Error('전국문화축제 API 응답 오류');
    const body=response.body||response;
    const list=Array.isArray(body.items)?body.items:items(body);
    return {list,total:Number(body.totalCount)||list.length};
  };
  const first=await fetchPage(1), all=[...first.list];
  const pages=Math.ceil(first.total/100);
  for(let page=2;page<=pages;page+=8) {
    const batch=await Promise.all(Array.from({length:Math.min(8,pages-page+1)},(_,i)=>fetchPage(page+i)));
    for(const result of batch)all.push(...result.list);
  }
  const date=v=>String(v||'').replace(/[^0-9]/g,'').slice(0,8);
  return all.map(it=>{
    const name=it.fstvlNm||'', start=date(it.fstvlStartDate), end=date(it.fstvlEndDate);
    const address=it.rdnmadr||it.lnmadr||it.opar||'';
    const id='std-'+createHash('sha256').update(JSON.stringify([name,start,address])).digest('hex').slice(0,20);
    return {id,name,start,end,address,lat:Number(it.latitude),lng:Number(it.longitude),overview:it.fstvlCo||'',tel:it.phoneNumber||'',source:'전국문화축제표준데이터'};
  }).filter(e=>e.name&&e.lat>=33&&e.lat<=39&&e.lng>=124&&e.lng<=132);
}
async function tourFestivals(day) {
  const from=new Date(Date.parse(day.slice(0,4)+'-'+day.slice(4,6)+'-'+day.slice(6,8)+'T00:00:00Z')-365*86400000).toISOString().slice(0,10).replaceAll('-','');
  const params={eventStartDate:from,numOfRows:100,arrange:'A'};
  const first=await tour('searchFestival2',{...params,pageNo:1});
  const count=Math.min(100,Math.ceil((Number(first.totalCount)||0)/100));
  const all=items(first);
  for(let page=2;page<=count;page+=8) {
    const batch=Array.from({length:Math.min(8,count-page+1)},(_,i)=>tour('searchFestival2',{...params,pageNo:page+i}));
    for(const body of await Promise.all(batch))all.push(...items(body));
  }
  return all.map(it=>({...event(it),source:'한국관광공사 TourAPI'})).filter(e=>e.id&&e.lat&&e.lng);
}
async function orderedFestivals(day) {
  if(festivalCache?.day===day && Date.now()-festivalCache.created<300000)return festivalCache.promise;
  const promise=(async()=>{
    const sources=[];
    if(tourKey)sources.push(tourFestivals(day));
    if(standardKey)sources.push(standardFestivals());
    const results=await Promise.allSettled(sources);
    if(!results.some(r=>r.status==='fulfilled'))throw new Error('축제 API 연결을 확인하세요.');
    const all=results.flatMap(r=>r.status==='fulfilled'?r.value:[]);
    const unique=new Map();
    for(const it of all) {
      const key=it.name.replace(/\s/g,'')+'|'+it.start;
      if(!unique.has(key))unique.set(key,it);
    }
    return [...unique.values()].sort((a,b)=>compareFestivalDates(a,b,day));
  })();
  festivalCache={day,created:Date.now(),promise};
  try{return await promise;}catch(err){if(festivalCache?.promise===promise)festivalCache=null;throw err;}
}
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.json':'application/json; charset=utf-8','.png':'image/png','.jpg':'image/jpeg'};
http.createServer(async(req,res)=>{
  try {
    const url=new URL(req.url,'http://localhost'); const q=url.searchParams;
    if(req.method!=='GET') return json(res,405,{error:'GET 요청만 지원합니다.'});
    if(url.pathname==='/api/config') return json(res,200,{tour:!!(tourKey||standardKey),kakao:!!(restKey&&jsKey),kakaoRest:!!restKey,kakaoJsKey:jsKey||''});
    if(url.pathname==='/api/locate') {
      if(!restKey)return json(res,503,{error:'카카오 REST 키가 필요합니다.'});
      const query=(q.get('query')||'').trim();
      if(!query||query.length>100)return json(res,400,{error:'장소명을 입력하세요.'});
      const u=new URL('https://dapi.kakao.com/v2/local/search/keyword.json');
      u.searchParams.set('query',query);u.searchParams.set('size','10');
      const data=await upstream(u,{Authorization:`KakaoAK ${restKey}`});
      return json(res,200,{items:(data.documents||[]).map(p=>({name:p.place_name,address:p.road_address_name||p.address_name,lat:Number(p.y),lng:Number(p.x)}))});
    }
    if(url.pathname==='/api/route') {
      if(!restKey)return json(res,503,{error:'카카오 REST 키가 필요합니다.'});
      const mode=q.get('mode'), endpoints={traffic:'publictraffic',walk:'walk',bicycle:'bicycle',car:'car'};
      if(!Object.hasOwn(endpoints,mode))return json(res,400,{error:'이동수단을 확인하세요.'});
      const coords=['start_x','start_y','end_x','end_y'];
      const vals=coords.map(k=>q.has(k)&&q.get(k).trim()!==''?Number(q.get(k)):NaN);
      if(!vals.every(Number.isFinite)||vals.some((v,i)=>i%2===0?Math.abs(v)>180:Math.abs(v)>85))return json(res,400,{error:'좌표를 확인하세요.'});
      const u=mode==='car'?new URL('https://apis-navi.kakaomobility.com/v1/directions'):
        new URL('https://dapi.kakao.com/v2/routing/'+endpoints[mode]);
      if(mode==='car'){
        u.searchParams.set('origin',vals[0]+','+vals[1]);
        u.searchParams.set('destination',vals[2]+','+vals[3]);
        u.searchParams.set('summary','false');
      }else coords.forEach((k,i)=>u.searchParams.set(k,vals[i]));
      const data=await upstream(u,{Authorization:`KakaoAK ${restKey}`});
      return json(res,200,data);
    }
    if(url.pathname==='/api/geocode') {
      if(!restKey)return json(res,503,{error:'카카오 REST 키가 필요합니다.'});
      const query=(q.get('query')||'').trim();
      if(!query||query.length>100)return json(res,400,{error:'지역명을 입력하세요.'});
      const u=new URL('https://dapi.kakao.com/v2/local/search/address.json');
      u.searchParams.set('query',query);u.searchParams.set('size','1');
      const data=await upstream(u,{Authorization:`KakaoAK ${restKey}`});
      const p=data.documents?.[0];
      return json(res,p?200:404,p?{lat:Number(p.y),lng:Number(p.x),name:p.address_name}:{error:'지역을 찾지 못했습니다.'});
    }
    if(url.pathname==='/api/map-events') {
      if(!tourKey&&!standardKey)return json(res,503,{error:'축제 API 키가 필요합니다.'});
      const lat=Number(q.get('y')),lng=Number(q.get('x'));
      if(!Number.isFinite(lat)||!Number.isFinite(lng)||lat<33||lat>39||lng<124||lng>132)return json(res,400,{error:'대한민국 지역을 선택하세요.'});
      const distance=e=>{
        const rad=n=>n*Math.PI/180;
        const a=Math.sin(rad(e.lat-lat)/2)**2+Math.cos(rad(lat))*Math.cos(rad(e.lat))*Math.sin(rad(e.lng-lng)/2)**2;
        return 6371000*2*Math.atan2(Math.sqrt(a),Math.sqrt(1-a));
      };
      const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul'}).format(new Date()).replaceAll('-','');
      const list=(await orderedFestivals(day)).map(e=>({...e,distance:Math.round(distance(e))})).filter(e=>e.distance<=3000);
      return json(res,200,{items:list});
    }
    if(url.pathname==='/api/events') {
      if(!tourKey&&!standardKey) return json(res,503,{error:'축제 API 키가 필요합니다.'});
      const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul'}).format(new Date()).replaceAll('-','');
      const festivals=await orderedFestivals(date);
      const period=q.get('period');
      let all=period==='ended'?festivals.filter(e=>e.end&&e.end<date):
        period==='upcoming'?festivals.filter(e=>!e.end||e.end>=date):festivals;
      const region=q.get('region')||'', district=q.get('district')||'', query=(q.get('q')||'').trim().toLowerCase();
      const districtOf=address=>{
        const parts=String(address||'').split(/\s+/);
        return parts[1]&&/[시군구]$/.test(parts[1])?parts[1]+(parts[2]&&/구$/.test(parts[2])?' '+parts[2]:''):'';
      };
      if(region)all=all.filter(e=>e.address.startsWith(region));
      if(district)all=all.filter(e=>districtOf(e.address)===district);
      if(query)all=all.filter(e=>(e.name+' '+e.address).toLowerCase().includes(query));
      const page=Math.max(1,Math.min(100,Math.floor(Number(q.get('page'))||1)));
      return json(res,200,{items:all.slice((page-1)*100,page*100),total:all.length,areas:[...new Set(festivals.map(e=>e.address).filter(Boolean))]});
    }
    if(url.pathname==='/api/event') {
      if(/^std-[a-f0-9]{20}$/.test(q.get('id')||'')) {
        const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul'}).format(new Date()).replaceAll('-','');
        const found=(await orderedFestivals(date)).find(e=>e.id===q.get('id'));
        return json(res,found?200:404,found||{error:'축제를 찾을 수 없습니다.'});
      }
      if(!tourKey || !/^\d+$/.test(q.get('id')||'')) return json(res,400,{error:'축제 조회 조건을 확인하세요.'});
      const id=q.get('id');
      const [common,intro]=await Promise.all([tour('detailCommon2',{contentId:id,overviewYN:'Y',defaultYN:'Y',firstImageYN:'Y',addrinfoYN:'Y'}),tour('detailIntro2',{contentId:id,contentTypeId:15})]);
      return json(res,200,event({...items(common)[0],...items(intro)[0],contentid:id}));
    }
    if(url.pathname==='/api/popups') {
      if(!restKey)return json(res,503,{error:'카카오 REST 키가 필요합니다.'});
      if(popupCache&&Date.now()-popupCache.time<300000)return json(res,200,popupCache.data);
      const u=new URL('https://dapi.kakao.com/v2/local/search/keyword.json');
      u.searchParams.set('query','팝업스토어');
      u.searchParams.set('size','15');
      const data=await upstream(u,{Authorization:`KakaoAK ${restKey}`});
      const result={items:(data.documents||[]).map(p=>({
        id:p.id,name:p.place_name,address:p.road_address_name||p.address_name,
        lat:Number(p.y),lng:Number(p.x),url:p.place_url?.replace(/^http:/,'https:'),
        kind:'place',category:'popup',type:'팝업 행사'
      })).filter(p=>Number.isFinite(p.lat)&&Number.isFinite(p.lng)&&p.lat&&p.lng)};
      popupCache={time:Date.now(),data:result};
      return json(res,200,result);
    }
    if(url.pathname==='/api/places') {
      if(!restKey) return json(res,503,{error:'카카오 REST 키가 필요합니다.'});
      const x=Number(q.get('x')),y=Number(q.get('y')),radius=Number(q.get('radius'));
      if(!Number.isFinite(x)||!Number.isFinite(y)||x<124||x>132||y<33||y>39||![1000,2000,3000].includes(radius)) return json(res,400,{error:'검색 좌표와 반경을 확인하세요.'});
      const category=q.get('category')||'FD6';
      const keywords={popup:'팝업',goods:'소품샵',fashion:'패션샵'};
      if(!['FD6','CE7','AT4','PK6',...Object.keys(keywords)].includes(category))return json(res,400,{error:'지원하지 않는 장소 유형입니다.'});
      const keyword=keywords[category];
      const u=new URL('https://dapi.kakao.com/v2/local/search/'+(keyword?'keyword':'category')+'.json');
      u.searchParams.set(keyword?'query':'category_group_code',keyword||category);
      for(const [k,v] of Object.entries({x,y,radius,sort:'distance',size:15})) u.searchParams.set(k,v);
      const places=new Map();
      for(let page=1;page<=(keyword?2:3);page++){
        u.searchParams.set('page',page);
        const data=await upstream(u,{Authorization:`KakaoAK ${restKey}`});
        for(const p of data.documents||[])places.set(p.id,p);
        if(data.meta?.is_end!==false)break;
      }
      return json(res,200,{items:[...places.values()].map(p=>({id:p.id,name:p.place_name,address:p.road_address_name||p.address_name,lat:Number(p.y),lng:Number(p.x),distance:Number(p.distance),url:p.place_url,kind:'place',category}))});
    }
    if(url.pathname.startsWith('/api/')) return json(res,404,{error:'요청을 찾을 수 없습니다.'});
    const file=path.resolve(root,'.'+decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname));
    if(!file.startsWith(root+path.sep)||!types[path.extname(file)]||path.basename(file).startsWith('.')) return json(res,404,{error:'파일 없음'});
    fs.readFile(file,(err,data)=>{if(err){res.writeHead(404);res.end('Not found');return;}res.writeHead(200,{'Content-Type':types[path.extname(file)]});res.end(data);});
  } catch(e) {json(res,502,{error:e.message||'요청 처리 실패'});}
}).listen(Number(process.argv[2])||Number(process.env.PORT)||3000,'127.0.0.1',()=>console.log(`모아지도 http://127.0.0.1:${Number(process.argv[2])||Number(process.env.PORT)||3000}`));
