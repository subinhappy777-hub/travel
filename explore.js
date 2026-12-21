let mapCategory='all',mapResults=[],mapAllResults=[],mapSearchSeq=0,mapSearchCenter=null,mapResultNotice='',mapClickedPoint=null;
const mapCategoryNames={all:'전체',FD6:'음식점',CE7:'카페',festival:'축제·행사',popup:'팝업 행사',goods:'소품샵',fashion:'패션샵',AT4:'관광지',PK6:'주차장'};
const resultCategory=p=>p.kind==='event'?'festival':p.category;
function distanceFrom(lat,lng,p){
  const rad=n=>n*Math.PI/180;
  const a=Math.sin(rad(p.lat-lat)/2)**2+Math.cos(rad(lat))*Math.cos(rad(p.lat))*Math.sin(rad(p.lng-lng)/2)**2;
  return Math.round(6371000*2*Math.atan2(Math.sqrt(a),Math.sqrt(Math.max(0,1-a))));
}
function renderMapResults(message=''){
  if(view!=='explore')return;
  const seen=new Set();
  mapResults=mapAllResults.filter(p=>{
    if(mapCategory!=='all'&&resultCategory(p)!==mapCategory)return false;
    const key=keyOf(p);if(seen.has(key))return false;seen.add(key);return true;
  });
  $('listTitle').textContent=mapCategoryNames[mapCategory]+' 목록';
  $('resultCount').textContent=message?'':mapResults.length+'개';
  const locationNote=mapClickedPoint?`<div class="map-point-note"><strong>선택한 위치 주변</strong><small>${mapClickedPoint.lat.toFixed(5)}, ${mapClickedPoint.lng.toFixed(5)} · 3km 이내</small></div>`:'';
  $('sideList').innerHTML=locationNote+(message?`<div class="empty">${esc(message)}</div>`:
    (mapResultNotice?`<div class="notice">${esc(mapResultNotice)}</div>`:'')+
    (mapResults.map((p,i)=>`<div class="collection-card"><button class="collection-select" data-map-row="${i}">
      <span class="tag">${esc(mapCategoryNames[resultCategory(p)]||'장소')}</span><div class="card-title">${esc(p.name)}</div>
      <div class="card-meta">${esc(p.address||'')}</div><div class="card-meta">${p.distance}m</div></button>
      <button class="star-btn ${isSaved(p)?'saved':''}" data-map-star="${i}" aria-label="관심">${isSaved(p)?'★':'☆'}</button></div>`).join('')||
      '<div class="empty">선택한 범위에 검색 결과가 없습니다.</div>'));
  $('sideList').querySelectorAll('[data-map-row]').forEach(b=>b.onclick=()=>{
    const p=mapResults[Number(b.dataset.mapRow)];
    if(p.kind==='place')selectedPlace(p);else selectEvent(p);
  });
  $('sideList').querySelectorAll('[data-map-star]').forEach(b=>b.onclick=()=>toggleFavorite(mapResults[Number(b.dataset.mapStar)]));
}
function resetMapSelection(){
  selected=null;nearOpen=false;nearbySelected=null;renderNearby();renderDetail();updatePins(true);
}
async function searchMapArea(point=null){
  const seq=++mapSearchSeq;
  const [lat,lng]=point?[point.lat,point.lng]:map.getCenter();
  mapClickedPoint=point;mapSearchCenter={lat,lng};mapAllResults=[];mapResultNotice='';
  resetMapSelection();renderMapResults('검색 중입니다…');
  if(lat<33||lat>39||lng<124||lng>132){renderMapResults('대한민국 지역으로 지도를 이동하세요.');return;}
  const center={lat,lng};
  const requests=['FD6','CE7','popup','goods','fashion','AT4','PK6'].map(async category=>{
    if(config.kakaoRest){
      const data=await api('/api/places?'+new URLSearchParams({x:lng,y:lat,radius:3000,category}));
      return data.items.map(p=>({...p,kind:'place',type:mapCategoryNames[category],searchCenter:center,radius:3000}));
    }
    return demoPlaces.filter(p=>p.category===category).map(p=>({...p,kind:'place',distance:distanceFrom(lat,lng,p),searchCenter:center,radius:3000})).filter(p=>p.distance<=3000);
  });
  requests.push((async()=>{
    const list=config.tour?(await api('/api/map-events?'+new URLSearchParams({x:lng,y:lat}))).items:
      demos.filter(p=>distanceFrom(lat,lng,p)<=3000);
    return list.map(p=>({...p,kind:'event',distance:p.distance??distanceFrom(lat,lng,p)}));
  })());
  const results=await Promise.allSettled(requests);
  if(seq!==mapSearchSeq||view!=='explore')return;
  mapAllResults=results.flatMap(r=>r.status==='fulfilled'?r.value:[]).sort((a,b)=>a.distance-b.distance);
  if(results.some(r=>r.status==='rejected'))mapResultNotice='일부 유형을 불러오지 못했습니다. 다시 검색해 주세요.';
  else if(!config.kakaoRest&&!config.tour)mapResultNotice='예시 데이터 · 실제 장소는 API 연결 후 표시됩니다.';
  renderMapResults();updatePins(true);
  if(point){
    const nearest=mapResults[0];
    if(nearest&&nearest.distance<=100){
      selected=nearest;setMapBackdrop(nearest.address);renderDetail();updatePins(true);
    }
  }
}
function initExplore(){
  document.querySelectorAll('[data-map-category]').forEach(b=>b.onclick=()=>{
    mapCategory=b.dataset.mapCategory;
    document.querySelectorAll('[data-map-category]').forEach(x=>{x.classList.toggle('active',x===b);x.setAttribute('aria-pressed',String(x===b));});
    resetMapSelection();renderMapResults();updatePins(true);
  });
  document.querySelectorAll('[data-map-category]').forEach(b=>{
    const active=b.dataset.mapCategory===mapCategory;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));
  });
  $('searchMapArea').onclick=()=>searchMapArea();
  $('mapLocationForm').onsubmit=async e=>{
    e.preventDefault();
    try{const p=await api('/api/geocode?'+new URLSearchParams({query:$('mapLocation').value.trim()}));map.focus(p.lat,p.lng,13);await searchMapArea();}
    catch(err){toast(err.message);}
  };
}
