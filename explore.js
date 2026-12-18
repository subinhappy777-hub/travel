let mapCategory='FD6', mapResults=[], mapSearchSeq=0, mapSearchCenter=null;
const mapCategoryNames={FD6:'음식점',CE7:'카페',festival:'축제·행사'};
function distanceFrom(lat,lng,p){
  const rad=n=>n*Math.PI/180;
  const a=Math.sin(rad(p.lat-lat)/2)**2+Math.cos(rad(lat))*Math.cos(rad(p.lat))*Math.sin(rad(p.lng-lng)/2)**2;
  return Math.round(6371000*2*Math.atan2(Math.sqrt(a),Math.sqrt(1-a)));
}
function renderMapResults(message=''){
  if(view!=='explore')return;
  $('resultCount').textContent=message?'':mapResults.length+'개';
  $('sideList').innerHTML=message?`<div class="empty">${esc(message)}</div>`:mapResults.map((p,i)=>
    `<div class="collection-card"><button class="collection-select" data-map-row="${i}"><span class="tag">${esc(mapCategoryNames[mapCategory])}</span><div class="card-title">${esc(p.name)}</div><div class="card-meta">${esc(p.address||'')}</div><div class="card-meta">${p.distance}m</div></button><button class="star-btn ${isSaved(p)?'saved':''}" data-map-star="${i}" aria-label="즐겨찾기">${isSaved(p)?'★':'☆'}</button></div>`).join('')||'<div class="empty">지도 중심 3km 내 검색 결과가 없습니다.</div>';
  $('sideList').querySelectorAll('[data-map-row]').forEach(b=>b.onclick=()=>{
    const p=mapResults[Number(b.dataset.mapRow)];
    if(p.kind==='place')selectedPlace(p);else selectEvent(p);
  });
  $('sideList').querySelectorAll('[data-map-star]').forEach(b=>b.onclick=()=>toggleFavorite(mapResults[Number(b.dataset.mapStar)]));
}
function resetMapSelection(){
  selected=null;nearOpen=false;nearbySelected=null;renderNearby();renderDetail();updatePins(true);
}
async function searchMapArea(){
  const seq=++mapSearchSeq;
  const [lat,lng]=map.getCenter();
  mapSearchCenter={lat,lng};mapResults=[];resetMapSelection();renderMapResults('검색 중입니다…');
  if(lat<33||lat>39||lng<124||lng>132){renderMapResults('대한민국 지역으로 지도를 이동하세요.');return;}
  try{
    let list;
    if(mapCategory==='festival'){
      if(config.tour){const data=await api('/api/map-events?'+new URLSearchParams({x:lng,y:lat}));list=data.items;}
      else list=demos.map(p=>({...p,distance:distanceFrom(lat,lng,p)})).filter(p=>p.distance<=3000);
      list=list.map(p=>({...p,kind:'event',distance:p.distance??distanceFrom(lat,lng,p)})).sort((a,b)=>a.distance-b.distance);
    }else if(config.kakaoRest){
      const data=await api('/api/places?'+new URLSearchParams({x:lng,y:lat,radius:3000,category:mapCategory}));
      list=data.items.map(p=>({...p,searchCenter:{lat,lng},radius:3000}));
    }else{
      list=demoPlaces.filter(p=>p.category===mapCategory).map(p=>({...p,kind:'place',distance:distanceFrom(lat,lng,p),searchCenter:{lat,lng},radius:3000})).filter(p=>p.distance<=3000);
    }
    if(seq!==mapSearchSeq||view!=='explore')return;
    mapResults=list;renderMapResults();updatePins(true);
  }catch(err){if(seq===mapSearchSeq&&view==='explore')renderMapResults(err.message);}
}
function initExplore(){
  document.querySelectorAll('[data-map-category]').forEach(b=>b.onclick=()=>{
    mapCategory=b.dataset.mapCategory;
    document.querySelectorAll('[data-map-category]').forEach(x=>{x.classList.toggle('active',x===b);x.setAttribute('aria-pressed',String(x===b));});
    $('listTitle').textContent=mapCategoryNames[mapCategory]+' 목록';
    searchMapArea();
  });
  document.querySelectorAll('[data-map-category]').forEach(b=>{
    const active=b.dataset.mapCategory===mapCategory;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));
  });
  $('searchMapArea').onclick=searchMapArea;
  $('mapLocationForm').onsubmit=async e=>{
    e.preventDefault();
    try{const p=await api('/api/geocode?'+new URLSearchParams({query:$('mapLocation').value.trim()}));map.focus(p.lat,p.lng,13);await searchMapArea();}
    catch(err){toast(err.message);}
  };
}
