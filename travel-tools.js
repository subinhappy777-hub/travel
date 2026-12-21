const routeModes={traffic:'대중교통',walk:'도보',bicycle:'자전거',car:'자동차'};
let routeTargets=[],routeOrigin=null,routeMapInstance=null,routeRequest=0,sharedMapInstance=null;
const validPoint=p=>p&&Number.isFinite(Number(p.lat))&&Number.isFinite(Number(p.lng))&&
  p.lat!==null&&p.lng!==null&&Math.abs(Number(p.lat))<=85&&Math.abs(Number(p.lng))<=180;
const pointLabel=p=>[String(p.name||'장소'),Number(p.lat),Number(p.lng)].join(',');
const kakaoRouteLink=(a,b,mode)=>'https://map.kakao.com/link/by/'+mode+'/'+
  encodeURIComponent(pointLabel(a))+'/'+encodeURIComponent(pointLabel(b));
function kakaoPlaceUrl(p){
  try{
    const url=new URL(p.url);
    if(url.protocol==='https:'&&['place.map.kakao.com','map.kakao.com'].includes(url.hostname))return url.href;
  }catch{}
  if(!validPoint(p))return '';
  return 'https://map.kakao.com/link/map/'+encodeURIComponent(p.name||'장소')+','+Number(p.lat)+','+Number(p.lng);
}
function attachKakaoPlaceLink(container,p){
  if(!container||!p)return;
  const url=kakaoPlaceUrl(p),heading=container.querySelector('h2,h3');
  if(!url||!heading||container.querySelector('.kakao-place-link'))return;
  const a=document.createElement('a');
  a.className='kakao-place-link';a.href=url;a.target='_blank';a.rel='noopener noreferrer';
  a.textContent='카카오맵 ↗';a.setAttribute('aria-label',(p.name||'장소')+' 카카오맵에서 보기, 새 탭');
  heading.after(a);
}
function attachRouteAction(e,actions){
  if(!actions||!validPoint(e))return;
  const b=document.createElement('button');b.type='button';b.className='secondary route-detail-button';
  b.textContent='⌖ 길찾기';b.onclick=()=>openRoute([e],false);actions.append(b);
}
function ensureRouteMap(){
  if(!routeMapInstance)routeMapInstance=new TravelMap($('routeMap'),p=>routeMapInstance.focus(p.lat,p.lng,15));
  routeMapInstance.render();
}
function openRoute(targets,trip){
  routeRequest++;routeTargets=targets.filter(validPoint);routeOrigin=null;
  $('routeHeading').textContent=trip?'일차별 경로':'장소 길찾기';
  $('routeOriginControls').hidden=trip;
  $('routeOriginQuery').value='';$('routeCandidates').replaceChildren();
  $('routeStatus').textContent=trip?'이동수단을 선택하고 경로 조회를 누르세요.':'출발지를 검색하거나 현재 위치를 선택하세요.';
  $('calculateRoute').disabled=false;
  $('routeResults').replaceChildren();
  $('routeDialog').showModal();ensureRouteMap();drawRouteStops(trip);
}
function drawRouteStops(trip){
  const el=$('routeStops');el.replaceChildren();
  const names=trip?routeTargets.map(p=>p.name):[routeOrigin?.name||'출발지 미선택',routeTargets[0]?.name];
  names.forEach((name,i)=>{
    const row=document.createElement('div');row.className='tool-stop';
    const n=document.createElement('b');n.textContent=i===0?'출발':i===names.length-1?'도착':String(i+1);
    const t=document.createElement('span');t.textContent=name||'장소';row.append(n,t);el.append(row);
  });
  const points=trip?routeTargets:[routeOrigin,...routeTargets].filter(validPoint);
  routeMapInstance?.setPaths([]);
  routeMapInstance?.setPoints(points.map((p,i)=>({...p,kind:'place',
    markerLabel:!trip&&!routeOrigin?'도착':i===0?'출발':i===points.length-1?'도착':String(i+1)})));
  if(points.length)routeMapInstance?.fit(points);
}
async function openTripRoute(date){
  const refs=current().schedule.filter(r=>r.date===date).sort((a,b)=>(a.time||'').localeCompare(b.time||''));
  const resolved=await Promise.all(refs.map(async r=>{
    if(r.kind==='personal')return null;
    try{return await resolve(r);}catch{return null;}
  }));
  const points=resolved.filter(validPoint);
  if(points.length<2){toast('지도 위치가 있는 일정이 두 곳 이상 필요합니다.');return;}
  openRoute(points,true);
  if(points.length<refs.length)$('routeStatus').textContent='위치 정보가 없는 개인 계획은 경로에서 제외했습니다.';
}
function chooseRouteOrigin(p){
  routeRequest++;routeOrigin=p;$('routeCandidates').replaceChildren();
  $('calculateRoute').disabled=false;
  $('routeStatus').textContent='출발지를 선택했습니다.';$('routeResults').replaceChildren();drawRouteStops(false);
}
function normalizeRoute(data,mode){
  if(mode==='car'){
    const route=data.routes?.find(r=>r.result_code===0);
    if(!route)return null;
    const path=(route.sections||[]).flatMap(s=>s.roads||[]).flatMap(r=>{
      const v=r.vertexes||[],points=[];
      for(let i=0;i+1<v.length;i+=2)points.push({lng:v[i],lat:v[i+1]});
      return points;
    }).filter(validPoint);
    return {path,guidance:[],time:route.summary?.duration,distance:route.summary?.distance};
  }
  const route=mode==='traffic'?data.routes?.[0]:data.route;
  if(data.status!=='OK'||!route)return null;
  const props=route.properties||{};
  const steps=mode==='traffic'?route.steps||[]:(route.legs||[]).flatMap(l=>l.steps||[]);
  const path=steps.flatMap(s=>s.path?.points||[]).filter(p=>Array.isArray(p)&&p.length>=2)
    .map(([lng,lat])=>({lat:Number(lat),lng:Number(lng)})).filter(validPoint);
  const guidance=steps.map(s=>{
    const p=s.properties||{};
    const vehicle=(p.vehicles||[]).map(v=>v.name||v.type).filter(Boolean).join(', ');
    const stop=(p.stops||[]).map(v=>v.name).filter(Boolean);
    return [p.guidance||({BUS:'버스',SUBWAY:'지하철',WALKING:'도보'}[p.type]||''),vehicle,
      stop.length?stop[0]+' → '+stop[stop.length-1]:''].filter(Boolean).join(' · ');
  }).filter(Boolean);
  return {path,guidance,time:props.totalTime,distance:props.totalDistance,transfers:props.transfers,fare:props.fare?.value};
}
async function calculateTravelRoute(){
  const trip=$('routeOriginControls').hidden, mode=$('routeMode').value;
  const points=trip?routeTargets:[routeOrigin,routeTargets[0]];
  if(points.length<2||!points.every(validPoint)){$('routeStatus').textContent='출발지를 먼저 선택하세요.';return;}
  const seq=++routeRequest;$('calculateRoute').disabled=true;
  $('routeResults').replaceChildren();$('routeStatus').textContent='경로를 조회하고 있습니다…';
  const results=[],paths=[];
  try{
    for(let i=1;i<points.length;i++){
      if(seq!==routeRequest)return;
      const a=points[i-1],b=points[i],row=document.createElement('section');row.className='tool-result';
      const title=document.createElement('strong');title.textContent=a.name+' → '+b.name;row.append(title);
      const link=document.createElement('a');link.href=kakaoRouteLink(a,b,mode);link.target='_blank';link.rel='noopener noreferrer';
      link.textContent='카카오맵에서 '+routeModes[mode]+' 길찾기 ↗';
      try{
        const q=new URLSearchParams({mode,start_x:a.lng,start_y:a.lat,end_x:b.lng,end_y:b.lat});
        const data=await api('/api/route?'+q);
        const route=normalizeRoute(data,mode);
        const desc=document.createElement('p');
        if(!route)desc.textContent='경로를 찾지 못했습니다. 카카오맵에서 확인하세요.';
        else{
          const parts=[];
          if(Number.isFinite(route.time))parts.push(Math.ceil(route.time/60)+'분');
          if(Number.isFinite(route.distance))parts.push((route.distance/1000).toFixed(1)+'km');
          if(Number.isFinite(route.transfers))parts.push('환승 '+route.transfers+'회');
          if(Number.isFinite(route.fare))parts.push(route.fare.toLocaleString()+'원');
          desc.textContent=parts.join(' · ');paths.push(route.path);
          if(route.guidance.length){
            const details=document.createElement('details'),summary=document.createElement('summary');
            summary.textContent='구간 안내';details.append(summary);
            const list=document.createElement('ol');
            for(const g of route.guidance){const li=document.createElement('li');li.textContent=g;list.append(li);}
            details.append(list);row.append(desc,details,link);results.push(row);continue;
          }
        }
        row.append(desc,link);
      }catch(err){
        const p=document.createElement('p');p.textContent=err.message+' · 카카오맵에서 확인할 수 있습니다.';row.append(p,link);
      }
      results.push(row);
    }
    if(seq!==routeRequest)return;
    $('routeResults').replaceChildren(...results);
    routeMapInstance.setPaths(paths.filter(p=>p.length>1));
    const bounds=[...points,...paths.flat()];
    routeMapInstance.fit(bounds);
    $('routeStatus').textContent='조회가 끝났습니다.';
  }finally{if(seq===routeRequest)$('calculateRoute').disabled=false;}
}
function encodeShare(value){
  const bytes=new TextEncoder().encode(JSON.stringify(value));
  let binary='';for(const b of bytes)binary+=String.fromCharCode(b);
  return btoa(binary).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
}
function decodeShare(value){
  const binary=atob(value.replaceAll('-','+').replaceAll('_','/'));
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(binary,c=>c.charCodeAt(0))));
}
function refreshShareSubset(){
  const scope=$('shareScope').value,sel=$('shareSubset');sel.replaceChildren();
  const option=(v,t)=>{const o=document.createElement('option');o.value=v;o.textContent=t;sel.append(o);};
  option('','전체');
  if(scope==='trip'){
    const dates=[...new Set(current().schedule.map(r=>r.date).filter(Boolean))].sort();
    dates.forEach(d=>option(d,d));
  }else{
    orderedFolders().forEach(f=>option(f.id,folderLabel(f.id)));
    option('__unfiled','미분류');
  }
  resetShareOutput();
}
function resetShareOutput(){
  $('shareOutputWrap').hidden=true;$('copyShareLink').hidden=true;$('shareOutput').value='';$('shareStatus').textContent='';
}
async function createShare(){
  const scope=$('shareScope').value,subset=$('shareSubset').value;
  const notes=$('shareNotes').checked,thumbs=$('shareThumbs').checked;
  let refs=scope==='trip'?current().schedule:scope==='records'?recordList():current().favorites;
  if(subset)refs=refs.filter(r=>scope==='trip'?r.date===subset:
    subset==='__unfiled'?!folderPath(r.folderId).length:folderPath(r.folderId).some(f=>f.id===subset));
  if(!refs.length){$('shareStatus').textContent='공유할 장소가 없습니다.';return;}
  if(refs.length>80){$('shareStatus').textContent='80개 이하로 분류나 날짜를 선택하세요.';return;}
  $('createShareLink').disabled=true;$('shareStatus').textContent='공유 정보를 준비하고 있습니다…';
  try{
    const items=[],missing=[];
    for(const ref of refs){
      let p;
      if(ref.kind==='personal')p={name:ref.title,address:ref.placeName||ref.regionName||''};
      else try{p=await resolve(ref);}catch{}
      if(!p){missing.push(ref);continue;}
      const item={name:String(p.name||'장소').slice(0,150),address:String(p.address||'').slice(0,200)};
      if(validPoint(p)){item.lat=Number(p.lat);item.lng=Number(p.lng);}
      if(scope==='trip'){item.date=ref.date;item.time=ref.time||'';}
      else item.group=folderLabel(ref.folderId)||'미분류';
      if(notes&&ref.note)item.note=String(ref.note).slice(0,200);
      if(thumbs)item.thumbs=String(satisfaction(ref));
      items.push(item);
    }
    if(!items.length)throw new Error('장소 정보를 불러올 수 없습니다.');
    const payload=encodeShare({v:1,title:scope==='trip'?'여행 일정':scope==='records'?'방문 기록':'관심 장소',items});
    if(payload.length>24000)throw new Error('링크가 너무 깁니다. 공유 범위를 줄이세요.');
    const url=new URL(location.href);url.hash='shared='+payload;
    $('shareOutput').value=url.href;$('shareOutputWrap').hidden=false;$('copyShareLink').hidden=false;
    $('shareStatus').textContent='링크가 준비됐습니다.'+(missing.length?' 위치 확인이 안 된 '+missing.length+'개는 제외했습니다.':'')+
      (['localhost','127.0.0.1'].includes(location.hostname)?' 로컬 주소는 같은 기기에서만 열립니다. 외부 공유에는 공개 배포 주소가 필요합니다.':'');
  }catch(err){$('shareStatus').textContent=err.message;}
  finally{$('createShareLink').disabled=false;}
}
function showSharedMap(){
  if(!location.hash.startsWith('#shared='))return;
  try{
    const raw=location.hash.slice(8);if(raw.length>24000)throw new Error();
    const data=decodeShare(raw);
    if(data.v!==1||!Array.isArray(data.items)||data.items.length>80)throw new Error();
    const items=data.items.filter(p=>p&&typeof p.name==='string');
    if(!items.length)throw new Error();
    $('sharedMapTitle').textContent=String(data.title||'공유 지도').slice(0,80);
    $('sharedMapDialog').showModal();
    if(!sharedMapInstance)sharedMapInstance=new TravelMap($('sharedMap'),p=>sharedMapInstance.focus(p.lat,p.lng,15));
    const points=items.filter(validPoint).map(p=>({...p,kind:'place'}));
    sharedMapInstance.setPoints(points);if(points.length)sharedMapInstance.fit(points);
    const list=$('sharedMapList');list.replaceChildren();
    for(const p of items){
      const row=document.createElement('button');row.type='button';row.className='tool-result shared-row';
      const title=document.createElement('strong');title.textContent=p.name;row.append(title);
      const desc=document.createElement('span');
      desc.textContent=[p.date,p.time,p.group,p.address,p.thumbs!==undefined?'👍 '+p.thumbs:'',p.note].filter(Boolean).join(' · ');
      row.append(desc);row.disabled=!validPoint(p);row.onclick=()=>sharedMapInstance.focus(p.lat,p.lng,15);list.append(row);
    }
  }catch{toast('공유 링크를 읽을 수 없습니다.');}
}
document.addEventListener('DOMContentLoaded',()=>{
  document.querySelectorAll('[data-close-tool]').forEach(b=>b.onclick=() => $(b.dataset.closeTool).close());
  $('routeDialog').addEventListener('close',()=>{routeRequest++;$('calculateRoute').disabled=false;});
  $('routeOriginForm').onsubmit=async e=>{
    e.preventDefault();const query=$('routeOriginQuery').value.trim();if(!query)return;
    const seq=++routeRequest;$('routeCandidates').textContent='검색 중…';
    try{
      const data=await api('/api/locate?'+new URLSearchParams({query}));
      if(seq!==routeRequest)return;
      const box=$('routeCandidates');box.replaceChildren();
      for(const p of data.items||[]){
        const b=document.createElement('button');b.type='button';b.className='tool-candidate';
        b.textContent=p.name+' · '+p.address;b.onclick=()=>chooseRouteOrigin(p);box.append(b);
      }
      if(!box.childElementCount)box.textContent='검색 결과가 없습니다.';
    }catch(err){if(seq===routeRequest)$('routeCandidates').textContent=err.message;}
  };
  $('routeGeolocate').onclick=()=>{
    if(!navigator.geolocation){$('routeStatus').textContent='위치 기능을 지원하지 않습니다.';return;}
    const seq=++routeRequest;$('routeStatus').textContent='현재 위치 확인 중…';
    navigator.geolocation.getCurrentPosition(pos=>{
      if(seq===routeRequest)chooseRouteOrigin({name:'현재 위치',lat:pos.coords.latitude,lng:pos.coords.longitude});
    },()=>{if(seq===routeRequest)$('routeStatus').textContent='위치 권한을 확인하거나 출발지를 검색하세요.';},{timeout:10000});
  };
  $('calculateRoute').onclick=calculateTravelRoute;
  const modeButtons=[...document.querySelectorAll('[data-route-mode]')];
  const syncModeButtons=()=>modeButtons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.routeMode===$('routeMode').value)));
  modeButtons.forEach(b=>b.onclick=()=>{
    if($('routeMode').value===b.dataset.routeMode)return;
    $('routeMode').value=b.dataset.routeMode;
    $('routeMode').dispatchEvent(new Event('change'));
  });
  $('routeMode').onchange=()=>{
    routeRequest++;$('calculateRoute').disabled=false;$('routeResults').replaceChildren();
    routeMapInstance?.setPaths([]);syncModeButtons();
    $('routeStatus').textContent='경로 조회를 눌러 선택한 이동수단의 경로를 확인하세요.';
  };
  syncModeButtons();
  $('shareMapButton').onclick=()=>{
    $('shareScope').value=view==='records'?'records':view==='itinerary'?'trip':'favorites';
    refreshShareSubset();$('shareDialog').showModal();
  };
  $('shareScope').onchange=refreshShareSubset;
  for(const id of ['shareSubset','shareNotes','shareThumbs'])$(id).onchange=resetShareOutput;
  $('createShareLink').onclick=createShare;
  $('copyShareLink').onclick=async()=>{
    try{await navigator.clipboard.writeText($('shareOutput').value);$('shareStatus').textContent='링크를 복사했습니다.';}
    catch{$('shareOutput').focus();$('shareOutput').select();$('shareStatus').textContent='선택된 링크를 복사하세요.';}
  };
  showSharedMap();
});
