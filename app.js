const $=id=>document.getElementById(id);
const year=Number(new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric'}).format(new Date()));
const demos=[
  ['d1','강릉 커피축제','강원 강릉시 창해로14번길 20-1',37.7725,128.9465,'10-08','10-12','coffee.svg','커피의 도시 강릉에서 즐기는 로스터리와 커피 문화 축제입니다. 지도는 안목 커피거리의 대표 위치를 표시합니다.'],
  ['d2','서울 빛초롱축제','서울 종로구 청계천',37.5694,126.9788,'12-12','12-31','coast.svg','청계천을 따라 빛 조형물을 감상하는 야간 축제입니다.'],
  ['d3','진해 군항제','경남 창원시 진해구 중원로터리',35.1487,128.6619,'03-26','04-04','flowers.svg','벚꽃길과 함께 봄의 정취를 즐기는 지역 축제입니다.'],
  ['d4','전주 한옥마을 장터','전북 전주시 완산구 기린대로 99',35.8152,127.1531,'05-01','05-05','market.svg','한옥마을에서 지역 먹거리와 공예를 만나는 장터입니다.'],
  ['d5','부산 바다축제','부산 해운대구 해운대해변로',35.1587,129.1604,'08-01','08-03','coast.svg','해변에서 공연과 다양한 체험을 즐기는 축제입니다.'],
  ['d6','양재 꽃시장 봄 행사','서울 서초구 강남대로 27',37.4492,127.0386,'04-10','04-12','flowers.svg','봄꽃과 식물을 만나볼 수 있는 행사입니다.']
].map(([id,name,address,lat,lng,start,end,image,overview])=>{
  const eventYear=year;
  return {id,name,address,lat,lng,start:`${eventYear}${start.replace('-','')}`,end:`${eventYear}${end.replace('-','')}`,image,overview,kind:'event'};
});
// Curated Gangneung places. Coordinates and place links refer to each named business.
const demoPlaces=[
  {id:'meatculture',name:'미트컬쳐',type:'음식점',category:'FD6',lat:37.7721387,lng:128.9467855,address:'강원 강릉시 경강로 2629 1층',url:'https://place.map.kakao.com/1377594871',description:'해산물과 스테이크 등 유럽식 요리를 소개하는 식당입니다.'},
  {id:'coffeecl',name:'커피씨엘',type:'카페',category:'CE7',lat:37.7732934,lng:128.9461806,address:'강원 강릉시 창해로14번길 8',url:'https://place.map.kakao.com/12581009',description:'안목해변의 바다 전망과 커피, 베이커리를 소개하는 카페입니다.'}
];
let config={},mode='demo',view='explore',events=demos,selected=null,nearby=[],nearCategory='FD6',radius=2000,nearOpen=false,livePage=1,liveTotal=0,rows=[],pendingSchedule=null,requestSeq=0,nearSeq=0;
let nearbySelected=null,nearEvent=null,eventLoadSeq=0,areaAddresses=[],searchTimer;
let saved={demo:{favorites:[],schedule:[]},live:{favorites:[],schedule:[]}};
try {const raw=JSON.parse(localStorage.getItem('moa-map-v1')||'null');if(raw?.demo&&raw?.live) saved=raw;}catch{}
const store=()=>{try{localStorage.setItem('moa-map-v1',JSON.stringify(saved));}catch{toast('브라우저 저장 공간을 확인하세요.');}};
const current=()=>saved[mode];
const keyOf=o=>`${o.kind||'event'}:${o.id}`;
const reference=o=>o.kind==='place'?{kind:'place',id:o.id,eventId:o.eventId,category:o.category,radius:o.radius,url:o.url,...(o.searchCenter?{searchCenter:o.searchCenter}:{}),...(o.snapshot?{snapshot:o.snapshot}:{})}:{kind:'event',id:o.id};
const isSaved=o=>current().favorites.some(r=>keyOf(r)===keyOf(o));
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dateText=s=>/^\d{8}$/.test(s||'')?`${s.slice(0,4)}.${s.slice(4,6)}.${s.slice(6,8)}`:'미정';
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul'}).format(new Date());
const status=e=>{const d=today().replaceAll('-','');return e.end&&e.end<d?'종료':e.start&&e.start>d?'예정':'진행';};
const imgFor=e=>e.image||'coast.svg';
const safeUrl=s=>/^https:\/\//i.test(s||'')?s:'#';
let toastTimer;
function toast(message){$('toast').textContent=message;$('toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),2600);}
async function api(url){const r=await fetch(url);const data=await r.json();if(!r.ok)throw new Error(data.error||'요청 실패');return data;}
const map=new TravelMap($('map'),p=>{if(p.kind==='place'){const found=nearby.find(x=>x.id===p.id)||mapResults.find(x=>x.kind==='place'&&x.id===p.id)||rows.find(x=>x.item?.id===p.id)?.item;if(found){selectedPlace(found);}}else{const e=mapResults.find(x=>x.kind==='event'&&x.id===p.id)||events.find(x=>x.id===p.id)||rows.find(x=>x.item?.id===p.id)?.item;if(e) selectEvent(e);}});
map.onCoordinate=point=>{if(view==='explore')searchMapArea(point);};
function setMapBackdrop(address){$('mapFallback').style.backgroundImage=`url('${String(address||'').includes('강릉')?'map-preview.svg':'map-grid.svg'}')`;}
function demoNearby(e,category,range){
  const rad=n=>n*Math.PI/180;
  const distance=p=>{
    const a=Math.sin(rad(p.lat-e.lat)/2)**2+Math.cos(rad(e.lat))*Math.cos(rad(p.lat))*Math.sin(rad(p.lng-e.lng)/2)**2;
    return Math.round(6371000*2*Math.atan2(Math.sqrt(a),Math.sqrt(1-a)));
  };
  return demoPlaces.filter(p=>p.category===category).map(p=>({...p,kind:'place',eventId:e.id,radius:range,distance:distance(p)})).filter(p=>p.distance<=range).sort((a,b)=>a.distance-b.distance);
}
async function getPlaces(e,category,range){
  if(!config.kakaoRest){
    if(mode==='demo')return demoNearby(e,category,range);
    throw new Error('카카오 REST 키를 .env의 KAKAO_REST_KEY에 설정하세요.');
  }
  const q=new URLSearchParams({x:e.lng,y:e.lat,radius:range,category});
  const data=await api('/api/places?'+q);return data.items.map(p=>({...p,type:mapCategoryNames[category],eventId:e.id,radius:range,...(e.kind==='place'?{searchCenter:{lat:e.lat,lng:e.lng}}:{})}));
}
async function resolve(ref){
  if(ref.kind==='event')return mode==='demo'?demos.find(e=>e.id===ref.id):await api('/api/event?id='+encodeURIComponent(ref.id));
  if(ref.snapshot)return {...ref.snapshot,kind:'place',snapshot:ref.snapshot};
  if(ref.searchCenter){
    const places=await getPlaces(ref.searchCenter,ref.category,ref.radius||3000);
    const p=places.find(p=>p.id===ref.id);return p?{...p,searchCenter:ref.searchCenter}:null;
  }
  const e=await resolve({kind:'event',id:ref.eventId});if(!e)return null;
  const places=await getPlaces(e,ref.category,ref.radius||2000);return places.find(p=>p.id===ref.id)||null;
}
function updatePins(all=false){
  let list=view==='explore'?mapResults:view==='discover'?filtered():rows.filter(r=>!['favorites','records'].includes(view)||matchesFavorite(r.ref)).map(r=>r.item).filter(Boolean);
  if(view==='discover'&&!all)list=selected?[selected]:[];
  const points=[...list.map(e=>({...e,active:selected&&keyOf(e)===keyOf(selected)})),...(nearOpen?nearby:[])].map(e=>{
    const ref=favoriteRef(e), count=ref?satisfaction(ref):0n;
    return {...e,thumbCountText:String(count),thumbLevel:count>=5n?'high':count>=3n?'medium':count>0n?'low':''};
  });
  map.setPoints(points);
}
function recordList(){
  const data=current();if(!Array.isArray(data.records))data.records=[];return data.records;
}
function migrateVisitedRecords(){
  let changed=false;
  for(const data of Object.values(saved)){
    if(!Array.isArray(data.favorites))continue;
    if(!Array.isArray(data.records))data.records=[];
    const visited=data.favorites.filter(r=>satisfaction(r)>0n);
    if(!visited.length)continue;
    for(const ref of visited)if(!data.records.some(r=>keyOf(r)===keyOf(ref)))data.records.push(ref);
    data.favorites=data.favorites.filter(r=>satisfaction(r)===0n);changed=true;
  }
  if(changed)store();
}
function favoriteRef(e){return current().favorites.find(r=>keyOf(r)===keyOf(e))||recordList().find(r=>keyOf(r)===keyOf(e));}
function attachDetailThumb(container,e){
  const ref=favoriteRef(e);if(!ref)return;
  const action=document.createElement('button');
  action.type='button';action.className='thumb-counter detail-thumb'+(satisfaction(ref)>0n?' filled':'');
  action.innerHTML=thumbIcon;
  const count=document.createElement('span');count.textContent=String(satisfaction(ref));
  action.append(count);
  action.setAttribute('aria-label','따봉 추가 · 현재 '+count.textContent+'회');
  action.onclick=()=>addThumb(ref,action,count);
  const group=document.createElement('div');
  group.className='thumb-controls';
  group.append(action);
  if(satisfaction(ref)>0n){
    const undo=document.createElement('button');
    undo.type='button';undo.className='thumb-undo';undo.textContent='−';
    undo.setAttribute('aria-label','따봉 1개 취소');
    undo.title='따봉 1개 취소';
    undo.onclick=()=>removeThumb(ref);
    group.append(undo);
  }
  container.append(group);
}
function filtered(){
  const q=$('search').value.trim().toLowerCase(),region=$('region').value,district=$('district').value,period=$('period').value;
  const day=today().replaceAll('-','');
  return events.filter(e=>(!q||`${e.name} ${e.address}`.toLowerCase().includes(q))&&(!region||e.address.startsWith(region))&&(!district||districtOf(e.address)===district)&&(period==='all'||(period==='ended'?status(e)==='종료':status(e)!=='종료'))).sort((a,b)=>compareFestivalDates(a,b,day));
}
function districtOf(address){
  const parts=String(address||'').split(/\s+/);
  if(!parts[1]||!/[시군구]$/.test(parts[1]))return '';
  return parts[1]+(parts[2]&&/구$/.test(parts[2])?' '+parts[2]:'');
}
function districts(){
  const old=$('district').value, region=$('region').value;
  const addresses=mode==='live'?areaAddresses:events.map(e=>e.address);
  const opts=[...new Set(addresses.filter(a=>!region||a.startsWith(region)).map(districtOf).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ko'));
  $('district').innerHTML='<option value="">전체 시·군·구</option>'+opts.map(r=>`<option value="${esc(r)}">${esc(r)}</option>`).join('');
  if(opts.includes(old))$('district').value=old;
}
function regions(){const old=$('region').value;const addresses=mode==='live'?areaAddresses:events.map(e=>e.address);const opts=[...new Set(addresses.map(a=>a.split(' ')[0]).filter(Boolean))].sort();$('region').innerHTML='<option value="">전체 지역</option>'+opts.map(r=>`<option value="${esc(r)}">${esc(r)}</option>`).join('');if(opts.includes(old))$('region').value=old;districts();}
function renderList(){
  const list=filtered();$('resultCount').textContent=`${list.length}개`;
  $('sideList').innerHTML=list.map(e=>`<button class="event-card ${selected?.id===e.id?'selected':''}" data-event="${esc(e.id)}"><img class="thumb" src="${esc(safeImage(imgFor(e)))}" alt=""><div class="card-copy"><span class="tag ${status(e)==='종료'?'ended':''}">${status(e)}</span><div class="card-title">${esc(e.name)}</div><div class="card-meta">${esc(e.address.split(' ').slice(0,2).join(' '))}</div><div class="card-meta">${dateText(e.start)} 시작</div></div>${isSaved(e)?'<span class="card-star">★</span>':''}</button>`).join('')||'<div class="empty">조건에 맞는 축제가 없습니다.</div>';
  if(mode==='live'&&events.length<liveTotal)$('sideList').insertAdjacentHTML('beforeend','<button class="secondary load-more" id="loadMore">축제 더 보기</button>');
  $('sideList').querySelectorAll('[data-event]').forEach(b=>b.onclick=()=>selectEvent(events.find(e=>e.id===b.dataset.event)));
  if($('loadMore'))$('loadMore').onclick=()=>loadEvents(livePage+1);
}
function safeImage(s){return /^(https:\/\/|[a-z]+\.svg$)/i.test(s||'')?s:'coast.svg';}
function renderDetail(){
  const e=selected;
  if(nearOpen){$('detail').hidden=true;return;}
  if(!e){$('detail').hidden=true;return;}
  $('detail').hidden=false;
  if(e.kind==='place'){
$('detail').innerHTML=`<div class="detail-body"><span class="tag">${esc(e.type||'주변 장소')}</span><div class="detail-title-row"><h2>${esc(e.name)}</h2><button class="star-btn ${isSaved(e)?'saved':''}" id="toggleFav" aria-label="관심">${isSaved(e)?'★':'☆'}</button></div><div class="detail-line"><b>⌖</b>${esc(e.address)}</div><div class="detail-actions"><button class="primary" id="addSchedule" aria-label="일정에 추가">＋ 일정</button><button class="secondary" id="backEvent">축제로</button></div>${e.url?`<div class="notice"><a href="${esc(safeUrl(e.url))}" target="_blank" rel="noopener">카카오맵에서 보기 ↗</a></div>`:''}</div>`;
    if(view==='explore')$('backEvent').remove();
    else $('backEvent').onclick=()=>{const event=events.find(x=>x.id===e.eventId);if(event)selectEvent(event);else{selected=null;renderDetail();}};
  }else{
    $('detail').innerHTML=`<div class="detail-cover"><img src="${esc(safeImage(imgFor(e)))}" alt=""><div class="cover-shade"></div><span class="cover-tag">● ${status(e)} · 축제</span></div><div class="detail-body"><div class="detail-title-row"><h2>${esc(e.name)}</h2><button class="star-btn ${isSaved(e)?'saved':''}" id="toggleFav" aria-label="관심">${isSaved(e)?'★':'☆'}</button></div><div class="detail-line"><b>▦</b>${dateText(e.start)} – ${dateText(e.end)}</div><div class="detail-line"><b>⌖</b>${esc(e.address||'장소 정보 없음')}</div>${e.overview?`<details class="overview"><summary>축제 소개</summary>${esc(e.overview.replace(/<[^>]*>/g,' '))}</details>`:''}<div class="detail-actions"><button class="primary" id="openNearby">⌕ 주변 맛집 보기</button><button class="secondary" id="addSchedule">＋ 일정</button></div></div>`;
    $('openNearby').onclick=()=>openNearbyFor(e,'FD6');
  }
    if(e.kind==='place') {
      const body=$('detail').querySelector('.detail-body');
      attachDetailThumb(body.querySelector('.detail-title-row'),e);
      const note=document.createElement('div');
      note.className='rating-notice';
      note.textContent=e.description||'카카오맵에서 장소 정보와 방문자 리뷰를 확인하세요.';
      body.querySelector('.detail-actions').before(note);
      body.querySelector('.notice a')?.closest('.notice')?.remove();
    }
    const savedRef=favoriteRef(e);
    attachKakaoPlaceLink($('detail').querySelector('.detail-title-row'),e);
    attachRouteAction(e,$('detail').querySelector('.detail-actions'));
    {
      const parking=document.createElement('button');parking.type='button';parking.className='secondary parking-action';
      parking.textContent='주변 주차장';parking.onclick=()=>openNearbyFor(e,'PK6');
      const actions=$('detail').querySelector('.detail-actions');
      if(e.kind==='place')actions.append(parking);
      else{parking.classList.add('detail-assign');actions.after(parking);}
    }
    if(savedRef){
      const assign=document.createElement('button');
      assign.type='button';assign.className='secondary detail-assign';
      assign.textContent='분류 설정';
      assign.onclick=()=>openAssign(savedRef,e.name);
      $('detail').querySelector('.detail-actions').after(assign);
    }
    if(e.kind!=='place'&&e.source){
      const source=document.createElement('div');source.className='notice';source.textContent='출처 · '+e.source;
      $('detail').querySelector('.detail-body')?.append(source);
    }
    const favoriteButton=$('toggleFav');
    if(recordList().some(r=>keyOf(r)===keyOf(e)))favoriteButton?.remove();
    else if(favoriteButton)favoriteButton.onclick=()=>toggleFavorite(e);
    $('addSchedule').onclick=()=>openSchedule(e);
  $('detail').querySelector('img')?.addEventListener('error',ev=>{ev.target.src='coast.svg';},{once:true});
}
async function selectEvent(e){
  if(!e)return;selected=e;nearOpen=false;nearby=[];nearSeq++;renderNearby();
  setMapBackdrop(e.address);
  map.focus(e.lat,e.lng,13);renderDetail();updatePins();if(view==='discover')renderList();
  if(mode==='live')try{const full=await resolve(reference(e));if(selected?.id===e.id){Object.assign(e,full);renderDetail();}}catch(err){toast(err.message);}
}
function selectedPlace(p){
  if(!p)return;
  selected=p;
  if(nearOpen)nearbySelected=p;
  setMapBackdrop(p.address);map.focus(p.lat,p.lng,15);renderDetail();updatePins();
  if(nearOpen)renderNearby();
}
function toggleFavorite(e){
  const idx=current().favorites.findIndex(r=>keyOf(r)===keyOf(e));
  if(idx<0&&recordList().some(r=>keyOf(r)===keyOf(e))){toast('이미 기록에 저장된 장소입니다.');return;}
  let added=null;
  if(idx>=0){current().favorites.splice(idx,1);toast('관심 목록에서 삭제했습니다.');}else{added=reference(e);current().favorites.push(added);toast('관심 목록에 추가했습니다.');}
  store();$('favCount').textContent=current().favorites.length;renderDetail();if(view==='explore')renderMapResults();else if(view==='discover')renderList();else renderCollection();if(nearOpen)renderNearby();updatePins(true);
}
function openNearbyFor(e,category='FD6'){
  nearEvent=e;nearCategory=category;nearOpen=true;nearbySelected=null;renderDetail();loadNearby();
}
async function loadNearby(){
  const e=nearEvent||selected;if(!e)return;
  const seq=++nearSeq;nearby=[];renderNearby('검색 중입니다…');updatePins();
  try{const places=await getPlaces(e,nearCategory,radius);if(seq!==nearSeq||!nearOpen)return;nearby=places;renderNearby();updatePins();}catch(err){if(seq===nearSeq)renderNearby(err.message);}
}
function closeNearbyPanel(){
  nearOpen=false;nearSeq++;
  if(nearEvent){selected=nearEvent;setMapBackdrop(nearEvent.address);map.focus(nearEvent.lat,nearEvent.lng,13);}
  nearbySelected=null;nearEvent=null;
  renderNearby();renderDetail();updatePins();
}
function renderNearby(message=''){
  const panel=$('nearbyPanel');panel.hidden=!nearOpen;
  if(!nearOpen){nearbySelected=null;return;}
  if(nearbySelected){
    const p=nearbySelected;
    panel.innerHTML=`<div class="nearby-head"><button class="nearby-back" id="backNearby" type="button">← 주변 장소로</button><button class="close" id="closeNearby" aria-label="닫기">×</button></div>
      <div class="nearby-place-detail"><span class="tag">${esc(p.type|| (p.category==='CE7'?'카페':'음식점'))}</span>
      <div class="detail-title-row"><h3>${esc(p.name)}</h3><button class="star-btn ${isSaved(p)?'saved':''}" id="nearFav" aria-label="관심">${isSaved(p)?'★':'☆'}</button></div>
      <p class="detail-line"><b>⌖</b>${esc(p.address||'주소 정보 없음')}</p>
      <p class="notice">선택한 위치에서 ${p.distance}m</p>
      ${p.description?`<p class="place-description">${esc(p.description)}</p>`:''}
      <button class="primary" id="nearSchedule">＋ 일정에 추가</button></div>`;
    $('backNearby').onclick=()=>{
      nearbySelected=null;
      const event=nearEvent||events.find(e=>e.id===p.eventId);
      if(event){selected=event;setMapBackdrop(event.address);map.focus(event.lat,event.lng,13);}
      renderDetail();renderNearby();updatePins();
      $('nearbyPanel').querySelector('[data-place="'+nearby.findIndex(item=>item.id===p.id)+'"]')?.focus({preventScroll:true});
    };
    $('closeNearby').onclick=closeNearbyPanel;
    $('nearFav').onclick=()=>toggleFavorite(p);
    attachKakaoPlaceLink(panel.querySelector('.detail-title-row'),p);
    attachDetailThumb(panel.querySelector('.detail-title-row'),p);
    $('nearSchedule').onclick=()=>openSchedule(p);
    return;
  }
  panel.innerHTML=`<div class="nearby-head"><h3>주변 장소</h3><button class="close" id="closeNearby" aria-label="닫기">×</button></div><div class="nearby-filters"><button data-cat="FD6" class="${nearCategory==='FD6'?'active':''}">음식점</button><button data-cat="CE7" class="${nearCategory==='CE7'?'active':''}">카페</button><button data-cat="PK6" class="${nearCategory==='PK6'?'active':''}">주차장</button><select id="radius" aria-label="검색 반경">${[1000,2000,3000].map(r=>`<option value="${r}" ${r===radius?'selected':''}>${r/1000}km</option>`).join('')}</select></div><div class="notice">${mode==='demo'?'선별 장소 · ':''}${mode==='live'?'카카오맵 오픈 API · ':''}거리순</div>${message?`<div class="empty">${esc(message)}</div>`:nearby.map((p,i)=>`<div class="place-row"><button class="place-name" data-place="${i}">${esc(p.name)}<small>${p.distance}m · ${esc(p.type||p.category)}</small></button><button class="star-btn ${isSaved(p)?'saved':''}" data-star="${i}" aria-label="관심">${isSaved(p)?'★':'☆'}</button></div>`).join('')||'<div class="empty">주변 검색 결과가 없습니다.</div>'}`;
  const ratingNote=document.createElement('div');
  ratingNote.className='rating-notice';
  const notice=panel.querySelector('.notice');
  if(notice)notice.textContent=config.kakaoRest?'카카오맵 검색 · 거리순 · 최대 45곳':'예시 장소 · 거리순';
  ratingNote.textContent=config.kakaoRest?'검색된 장소를 선택해 상세 정보를 확인하세요.':'현재 예시 데이터입니다. 실제 주변 장소는 카카오 REST 키 연결 후 표시됩니다.';
  panel.querySelector('.notice')?.after(ratingNote);
  $('closeNearby').onclick=closeNearbyPanel;
  panel.querySelectorAll('[data-cat]').forEach(b=>b.onclick=()=>{nearCategory=b.dataset.cat;loadNearby();});
  $('radius').onchange=ev=>{radius=Number(ev.target.value);loadNearby();};
  panel.querySelectorAll('[data-place]').forEach(b=>b.onclick=()=>selectedPlace(nearby[Number(b.dataset.place)]));
  panel.querySelectorAll('[data-star]').forEach(b=>b.onclick=()=>toggleFavorite(nearby[Number(b.dataset.star)]));
}
function openSchedule(e){
  pendingSchedule=e;$('scheduleName').textContent=e.name;
  $('visitDate').value=selectedPlanDate||(e.kind!=='place'&&/^\d{8}$/.test(e.start||'')?`${e.start.slice(0,4)}-${e.start.slice(4,6)}-${e.start.slice(6)}`:today());
  $('visitNote').value='';$('scheduleDialog').showModal();
}
$('cancelSchedule').onclick=()=>$('scheduleDialog').close();
$('scheduleForm').onsubmit=ev=>{ev.preventDefault();if(!pendingSchedule)return;const date=$('visitDate').value;current().schedule.push({...reference(pendingSchedule),entryId:crypto.randomUUID(),date,time:$('visitTime').value,note:$('visitNote').value});selectedPlanDate=date;calendarMonth=monthOf(date);store();$('scheduleDialog').close();toast('여행 일정에 추가했습니다.');if(view==='itinerary')renderTripDashboard('itinerary');};
const thumbIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10v11H3V10h4Zm0 10h10.5a2 2 0 0 0 1.95-1.55l1.5-6.5A2.4 2.4 0 0 0 18.6 9H14l.7-4.1A2.5 2.5 0 0 0 12.2 2L7 10"/></svg>';
function satisfaction(ref){
  const value=ref.thumbCount??ref.rating??(ref.liked?5:0);
  return /^\d+$/.test(String(value))?BigInt(value):0n;
}
function removeThumb(ref){
  const count=satisfaction(ref);
  if(count===0n)return;
  ref.thumbCount=String(count-1n);
  delete ref.rating;delete ref.liked;
  if(count===1n){
    const records=recordList(),index=records.indexOf(ref);
    if(index>=0){
      records.splice(index,1);
      delete ref.visitedAt;
      if(!current().favorites.some(r=>keyOf(r)===keyOf(ref)))current().favorites.push(ref);
      $('favCount').textContent=current().favorites.length;
      activeFolder='';store();toast('마지막 따봉을 취소해 관심으로 이동했습니다.');
      openView('favorites');return;
    }
  }
  store();renderDetail();
  if(nearOpen)renderNearby();
  if(['favorites','records'].includes(view))renderCollection();
  updatePins(true);toast('따봉 1개를 취소했습니다.');
}
function addThumb(ref,button,countLabel){
  ref.thumbCount=String(satisfaction(ref)+1n);
  ref.visitedAt=ref.visitedAt||today();
  delete ref.rating;delete ref.liked;
  const index=current().favorites.indexOf(ref);
  if(index>=0){
    current().favorites.splice(index,1);
    if(!recordList().some(r=>keyOf(r)===keyOf(ref)))recordList().push(ref);
    $('favCount').textContent=current().favorites.length;activeFolder='';
    store();toast('분류를 유지해 기록으로 이동했습니다.');openView('records');return;
  }
  store();
  countLabel.textContent=String(ref.thumbCount);
  button.classList.add('filled');
  button.setAttribute('aria-label','따봉 추가 · 현재 '+ref.thumbCount+'회');
  updatePins(true);
}
function renderCollection(){
  const itinerary=view==='itinerary';
  const visible=rows.map((r,i)=>({r,i})).filter(({r})=>itinerary||matchesFavorite(r.ref));
  if(!itinerary){
    const order=orderedFolders().map(f=>f.id);
    const rank=({r})=>{const index=order.indexOf(r.ref.folderId);return index<0?order.length:index;};
    visible.sort((a,b)=>rank(a)-rank(b));
  }
  $('resultCount').textContent=`${visible.length}개`;
  refreshCategoryTools();
  $('sideList').innerHTML=visible.map(({r,i})=>{const e=r.item;return `<div class="collection-card"><button class="collection-select" data-row="${i}"><span class="tag">${r.ref.kind==='place'?'장소':'축제'}</span><div class="card-title">${esc(e?.name||'현재 정보를 불러올 수 없는 장소')}</div><div class="card-meta">${itinerary?`${esc(r.ref.date)} ${esc(r.ref.time)} · `:''}${esc(e?.address||r.ref.id)}</div>${view==='records'&&r.ref.visitedAt?`<div class="card-meta">기록일 ${esc(r.ref.visitedAt)}</div>`:''}${itinerary&&r.ref.note?`<div class="card-meta">${esc(r.ref.note)}</div>`:''}</button><div class="collection-actions">${!itinerary?`<button class="remove-btn" data-assign="${i}">분류</button>`:''}<button class="remove-btn" data-remove="${i}">삭제</button></div></div>`;}).join('')||`<div class="empty">${itinerary?'아직 여행 일정이 없습니다.':activeFolder?'이 분류에 저장한 장소가 없습니다.':view==='records'?'아직 기록이 없습니다. 관심에서 따봉을 눌러 보세요.':'아직 관심 장소가 없습니다.'}<br>${activeFolder&&!itinerary?'다른 분류를 선택해 보세요.':view==='records'?'':'지도 탐색에서 장소를 추가하세요.'}</div>`;
  if(view==='records')$('sideList').querySelectorAll('[data-remove]').forEach(b=>b.remove());
  $('sideList').querySelectorAll('[data-assign]').forEach(b=>b.remove());
  if(!itinerary){
    $('sideList').querySelectorAll('[data-row]').forEach(b=>{
      const index=Number(b.dataset.row), ref=rows[index].ref;
      const rating=satisfaction(ref);
      const card=b.parentElement, actions=card.querySelector('.collection-actions');
      const main=document.createElement('div');main.className='collection-main';
      card.insertBefore(main,b);main.append(b);
      const action=document.createElement('button');
      action.type='button';action.className='thumb-counter'+(rating?' filled':'');
      action.innerHTML=thumbIcon;
      const count=document.createElement('span');count.textContent=String(rating);
      count.setAttribute('aria-live','polite');
      action.append(count);
      action.setAttribute('aria-label','따봉 추가 · 현재 '+rating+'회');
      action.onclick=()=>addThumb(ref,action,count);
      if(view==='records'&&rating>0n){
        const controls=document.createElement('div');controls.className='thumb-controls';
        const undo=document.createElement('button');
        undo.type='button';undo.className='thumb-undo';undo.textContent='−';
        undo.setAttribute('aria-label','따봉 1개 취소');undo.title='따봉 1개 취소';
        undo.onclick=()=>removeThumb(ref);
        controls.append(action,undo);card.append(controls,actions);
      }else card.append(action,actions);
    });
  }
  if(!itinerary&&!activeFolder){
    let last=null;
    $('sideList').querySelectorAll('.collection-card').forEach((card,i)=>{
      const id=visible[i].r.ref.folderId||'';
      if(id!==last){
        const heading=document.createElement('div');heading.className='folder-heading';
        heading.textContent=folderLabel(id)||'미분류';card.before(heading);last=id;
      }
    });
  }
  $('sideList').querySelectorAll('[data-row]').forEach(b=>b.onclick=()=>{const e=rows[Number(b.dataset.row)].item;if(!e){toast('현재 장소 정보를 불러올 수 없습니다.');return;}selected=e;nearOpen=false;renderNearby();map.focus(e.lat,e.lng);renderDetail();updatePins();});
  $('sideList').querySelectorAll('[data-remove]').forEach(b=>b.onclick=()=>{const ref=rows[Number(b.dataset.remove)].ref;const list=itinerary?current().schedule:view==='records'?recordList():current().favorites;const idx=list.indexOf(ref);if(idx>=0)list.splice(idx,1);store();toast('삭제했습니다.');openView(view);});
}
async function openView(next){
  view=next;nearOpen=false;nearSeq++;renderNearby();
  mapSearchSeq++;
  const dashboard=next==='home'||next==='itinerary';
  document.querySelector('.workspace').hidden=dashboard;
  $('tripDashboard').hidden=!dashboard;
  document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===view));
  if(dashboard){
    requestSeq++;
    renderTripDashboard(next);
    window.scrollTo(0,0);
    return;
  }
  $('mapExploreTools').hidden=view!=='explore';
  $('mapLabel').closest('.map-chip').hidden=true;
  refreshCategoryTools();
  document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===view));
  $('favCount').textContent=current().favorites.length;$('filters').hidden=view!=='discover';$('search').parentElement.hidden=view!=='discover';
  $('sideTitle').textContent={explore:'여행 지도 탐색',discover:'축제·행사 탐색',favorites:'내 관심',records:'나의 기록',itinerary:'나의 여행 일정'}[view];
  $('sideDesc').textContent={explore:'지도 위치를 눌러 주변 정보를 확인하세요. 유형 버튼으로 표시할 장소를 필터링할 수 있습니다.',discover:'가고 싶은 축제를 찾고 주변도 둘러보세요.',favorites:'저장한 축제와 장소를 모아보세요.',records:'따봉을 누른 장소와 방문 만족도를 확인하세요.',itinerary:'방문할 장소와 시간을 확인하세요.'}[view];
  $('listTitle').textContent={explore:mapCategoryNames[mapCategory]+' 목록',discover:'축제 목록',favorites:'저장한 장소',records:'방문 기록',itinerary:'방문 일정'}[view];$('mapLabel').textContent={explore:'여행 지도',discover:'축제 지도',favorites:'관심 지도',records:'기록 지도',itinerary:'여행 일정 지도'}[view];
  if(view==='explore'){await searchMapArea();return;}
  if(view==='discover'){if(!events.length){await loadEvents(1);return;}selectEvent(selected?.kind!=='place'&&events.find(e=>e.id===selected?.id)||events[0]);return;}
  selected=null;rows=[];renderDetail();updatePins();$('sideList').innerHTML='<div class="empty">불러오는 중…</div>';
  const target=view,seq=++requestSeq;const refs=[...(view==='favorites'?current().favorites:view==='records'?recordList():current().schedule)];
  if(target==='itinerary')refs.sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time));
  const result=[];for(const ref of refs){try{result.push({ref,item:await resolve(ref)});}catch{result.push({ref,item:null});}if(seq!==requestSeq||view!==target)return;}
  rows=result;renderCollection();updatePins(true);const points=rows.map(r=>r.item).filter(Boolean);if(points.length)map.fit(points);
}
async function loadEvents(page=1){
  const seq=++eventLoadSeq;
  if(page===1)$('sideList').innerHTML='<div class="empty">축제를 불러오는 중…</div>';
  try{const data=await api('/api/events?'+new URLSearchParams({page,period:$('period').value,region:$('region').value,district:$('district').value,q:$('search').value}));if(seq!==eventLoadSeq||mode!=='live')return;areaAddresses=data.areas||[];events=page===1?data.items:[...events,...data.items];livePage=page;liveTotal=data.total;regions();renderList();if(page===1){if(events[0])selectEvent(events[0]);else{selected=null;renderDetail();updatePins();}}}catch(err){if(seq!==eventLoadSeq)return;$('sideList').innerHTML=`<div class="empty">${esc(err.message)}</div>`;toast(err.message);}
}
async function setMode(next){
  mode=next;requestSeq++;nearSeq++;eventLoadSeq++;areaAddresses=[];selected=null;events=mode==='demo'?demos:[];livePage=1;liveTotal=0;
  $('modeLabel').textContent=mode==='demo'?'예시 데이터':'실시간 API';$('search').value='';$('period').value='all';$('region').value='';$('district').value='';regions();
  if(mode==='live'&&config.kakao)await enableKakao();
  await openView('home');
}
let kakaoLoading;
function enableKakao(){
  if(map.kakao)return Promise.resolve(true);if(kakaoLoading)return kakaoLoading;
  kakaoLoading=new Promise(resolve=>{
    const s=document.createElement('script');
    const finish=ok=>{
      clearTimeout(timeout);
      $('mapProvider').textContent=ok?'카카오맵 · 지도 설정':'지도 연결 실패 · 설정';
      if(!ok)toast('카카오 JavaScript 키와 SDK 도메인을 확인하세요.');
      resolve(ok);
    };
    const timeout=setTimeout(()=>finish(false),15000);
    s.src=`https://dapi.kakao.com/v2/maps/sdk.js?appkey=${encodeURIComponent(config.kakaoJsKey)}&autoload=false`;
    s.onload=()=>{try{kakao.maps.load(()=>finish(map.enableKakao()));}catch{finish(false);}};
    s.onerror=()=>finish(false);document.head.append(s);
  });return kakaoLoading;
}
$('modeToggle').onclick=()=>{$('headerSettings').open=false;if(mode==='live')setMode('demo');else if(config.tour)setMode('live');else toast('.env에 TOUR_API_KEY를 설정하고 서버를 재시작하세요.');};
document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{requestSeq++;openView(b.dataset.view);});
['search','region','district','period'].forEach(id=>$(id).addEventListener(id==='search'?'input':'change',()=>{
  if(view!=='discover')return;
  if(id==='region')districts();
  if(mode==='live'){
    clearTimeout(searchTimer);
    if(id==='search'){searchTimer=setTimeout(()=>loadEvents(1),300);return;}
    loadEvents(1);return;
  }
  renderList();updatePins(true);
}));
$('zoomIn').onclick=()=>map.changeZoom(1);$('zoomOut').onclick=()=>map.changeZoom(-1);
$('recenter').onclick=()=>{if(selected)map.focus(selected.lat,selected.lng);else{const pts=rows.map(r=>r.item).filter(Boolean);if(pts.length)map.fit(pts);}};
$('allPins').onclick=()=>{const pts=view==='explore'?mapResults:view==='discover'?filtered():rows.filter(r=>view!=='favorites'||matchesFavorite(r.ref)).map(r=>r.item).filter(Boolean);if(!pts.length){toast('표시할 위치가 없습니다.');return;}nearOpen=false;renderNearby();renderDetail();map.fit(pts);updatePins(true);toast(`${pts.length}개 위치를 지도에 표시합니다.`);};
function mapPreferences(){
  try{return JSON.parse(localStorage.getItem('moa-map-provider')||'{}');}catch{return {};}
}
$('mapProvider').onclick=()=>{
  $('headerSettings').open=false;
  $('mapJsKey').value=mapPreferences().key||'';
  $('mapDomain').textContent=location.origin;
  $('mapSettings').showModal();
};
document.addEventListener('click',e=>{
  if(!$('headerSettings').contains(e.target))$('headerSettings').open=false;
  const detail=$('detail');
  if(detail.hidden||detail.contains(e.target)||e.target.closest('dialog'))return;
  // Selecting another result or marker already opens its own detail.
  if(e.target.closest('[data-event],[data-map-row],[data-row],.pin-wrap,.kakao-pin,nav,[data-view]'))return;
  if(view==='explore'&&e.target.closest('#map'))return;
  selected=null;renderDetail();updatePins(true);
  if(view==='discover')renderList();
});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&$('headerSettings').open){$('headerSettings').open=false;$('headerSettings').querySelector('summary').focus();}
  if(e.key==='Escape'&&!document.querySelector('dialog[open]')&&!$('detail').hidden){
    selected=null;renderDetail();updatePins(true);
    if(view==='discover')renderList();
  }
});
$('closeMapSettings').onclick=()=>$('mapSettings').close();
$('mapSettingsForm').onsubmit=e=>{
  e.preventDefault();const key=$('mapJsKey').value.trim();
  if(!key){$('mapJsKey').focus();return;}
  try{localStorage.setItem('moa-map-provider',JSON.stringify({key,provider:'kakao'}));location.reload();}
  catch{toast('브라우저 저장 공간을 확인하세요.');}
};
$('useOsm').onclick=()=>{
  try{localStorage.setItem('moa-map-provider',JSON.stringify({provider:'osm'}));location.reload();}
  catch{toast('브라우저 저장 공간을 확인하세요.');}
};
async function init(){
  regions();initExplore();map.focus(demos[0].lat,demos[0].lng,13);
  try{
    config=await api('/api/config');
    if(config.tour){$('modeToggle').title='예시 / 실시간 데이터 전환';$('modeLabel').textContent='예시 데이터 · 전환';}
  }catch{}
  const pref=mapPreferences();
  if(pref.key)config.kakaoJsKey=pref.key;
  if(pref.provider!=='osm'&&config.kakaoJsKey)enableKakao();
  if(config.tour){mode='live';$('modeLabel').textContent='실시간 API';}
  await openView('home');
  $('favCount').textContent=current().favorites.length;
}
const mobileSheet=matchMedia('(max-width:620px)');
const workspace=document.querySelector('.workspace');
function setSidebarCollapsed(collapsed) {
  workspace.classList.toggle('sidebar-collapsed', collapsed);
  const toggle = $('sidebarToggle');
  toggle.setAttribute('aria-expanded', String(!collapsed));
  const label = mobileSheet.matches
    ? (collapsed?'아래 메뉴 펼치기':'아래 메뉴 접기')
    : (collapsed?'탐색 패널 펼치기':'탐색 패널 접기');
  toggle.setAttribute('aria-label', label);
  toggle.title = label;
}
let sheetDrag=null, sheetDragged=false;
$('sidebarToggle').addEventListener('pointerdown',e=>{
  if(!mobileSheet.matches||e.button!==0)return;
  const rect=workspace.getBoundingClientRect();
  sheetDrag={id:e.pointerId,y:e.clientY,bottom:rect.bottom,height:rect.height};
  sheetDragged=false;$('sidebarToggle').setPointerCapture(e.pointerId);
});
$('sidebarToggle').addEventListener('pointermove',e=>{
  if(!sheetDrag||sheetDrag.id!==e.pointerId)return;
  if(!sheetDragged&&Math.abs(e.clientY-sheetDrag.y)<7)return;
  sheetDragged=true;
  const height=Math.max(0,Math.min(sheetDrag.height*.8,sheetDrag.bottom-e.clientY));
  sheetDrag.nextHeight=height;
  if(height<80)setSidebarCollapsed(true);
  else{
    workspace.style.setProperty('--sheet-height',Math.round(height)+'px');
    setSidebarCollapsed(false);
  }
});
function endSheetDrag(e){
  if(!sheetDrag||sheetDrag.id!==e.pointerId)return;
  sheetDrag=null;
}
$('sidebarToggle').addEventListener('pointerup',endSheetDrag);
$('sidebarToggle').addEventListener('pointercancel',endSheetDrag);
$('sidebarToggle').addEventListener('click', event => {
  if(sheetDragged&&event.detail!==0){sheetDragged=false;return;}
  sheetDragged=false;
  const collapse = $('sidebarToggle').getAttribute('aria-expanded') === 'true';
  setSidebarCollapsed(collapse);
});
mobileSheet.addEventListener('change',()=>setSidebarCollapsed($('sidebarToggle').getAttribute('aria-expanded')!=='true'));
setSidebarCollapsed(false);
$('mobileSidebarClose').addEventListener('click', () => {
  setSidebarCollapsed(true);
  $('sidebarToggle').focus({preventScroll:true});
  $('sidebarToggle').scrollIntoView({behavior:'smooth', block:'start'});
});
migrateVisitedRecords();
initCategories();
init();

