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
let config={},mode='demo',view='discover',events=demos,selected=demos[0],nearby=[],nearCategory='FD6',radius=2000,nearOpen=false,livePage=1,liveTotal=0,rows=[],pendingSchedule=null,requestSeq=0,nearSeq=0;
let nearbySelected=null,nearEvent=null,eventLoadSeq=0,areaAddresses=[],searchTimer;
let saved={demo:{favorites:[],schedule:[]},live:{favorites:[],schedule:[]}};
try {const raw=JSON.parse(localStorage.getItem('moa-map-v1')||'null');if(raw?.demo&&raw?.live) saved=raw;}catch{}
const store=()=>{try{localStorage.setItem('moa-map-v1',JSON.stringify(saved));}catch{toast('브라우저 저장 공간을 확인하세요.');}};
const current=()=>saved[mode];
const keyOf=o=>`${o.kind||'event'}:${o.id}`;
const reference=o=>o.kind==='place'?{kind:'place',id:o.id,eventId:o.eventId,category:o.category,radius:o.radius,url:o.url}:{kind:'event',id:o.id};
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
const map=new TravelMap($('map'),p=>{if(p.kind==='place'){const found=nearby.find(x=>x.id===p.id)||rows.find(x=>x.item?.id===p.id)?.item;if(found){selectedPlace(found);}}else{const e=events.find(x=>x.id===p.id)||rows.find(x=>x.item?.id===p.id)?.item;if(e) selectEvent(e);}});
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
  const data=await api('/api/places?'+q);return data.items.map(p=>({...p,eventId:e.id,radius:range}));
}
async function resolve(ref){
  if(ref.kind==='event')return mode==='demo'?demos.find(e=>e.id===ref.id):await api('/api/event?id='+encodeURIComponent(ref.id));
  const e=await resolve({kind:'event',id:ref.eventId});if(!e)return null;
  const places=await getPlaces(e,ref.category,ref.radius||2000);return places.find(p=>p.id===ref.id)||null;
}
function updatePins(all=false){
  let list=view==='discover'?filtered():rows.filter(r=>view!=='favorites'||matchesFolder(r.ref)).map(r=>r.item).filter(Boolean);
  if(view==='discover'&&!all)list=selected?[selected]:[];
  const points=[...list.map(e=>({...e,active:selected&&keyOf(e)===keyOf(selected)})),...((nearOpen&&view==='discover')?nearby:[])];
  map.setPoints(points);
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
    $('detail').innerHTML=`<div class="detail-body"><span class="tag">${esc(e.type||'주변 장소')}</span><div class="detail-title-row"><h2>${esc(e.name)}</h2><button class="star-btn ${isSaved(e)?'saved':''}" id="toggleFav" aria-label="즐겨찾기">${isSaved(e)?'★':'☆'}</button></div><div class="detail-line"><b>⌖</b>${esc(e.address)}</div><div class="detail-actions"><button class="primary" id="addSchedule">＋ 일정에 추가</button><button class="secondary" id="backEvent">축제로</button></div>${e.url?`<div class="notice"><a href="${esc(safeUrl(e.url))}" target="_blank" rel="noopener">카카오맵에서 보기 ↗</a></div>`:''}</div>`;
      $('backEvent').onclick=()=>{const event=events.find(x=>x.id===e.eventId);if(event)selectEvent(event);else{selected=null;renderDetail();}};
  }else{
    $('detail').innerHTML=`<div class="detail-cover"><img src="${esc(safeImage(imgFor(e)))}" alt=""><div class="cover-shade"></div><span class="cover-tag">● ${status(e)} · 축제</span></div><div class="detail-body"><div class="detail-title-row"><h2>${esc(e.name)}</h2><button class="star-btn ${isSaved(e)?'saved':''}" id="toggleFav" aria-label="즐겨찾기">${isSaved(e)?'★':'☆'}</button></div><div class="detail-line"><b>▦</b>${dateText(e.start)} – ${dateText(e.end)}</div><div class="detail-line"><b>⌖</b>${esc(e.address||'장소 정보 없음')}</div>${e.overview?`<details class="overview"><summary>축제 소개</summary>${esc(e.overview.replace(/<[^>]*>/g,' '))}</details>`:''}<div class="detail-actions"><button class="primary" id="openNearby">⌕ 주변 맛집 보기</button><button class="secondary" id="addSchedule">＋ 일정</button></div></div>`;
    $('openNearby').onclick=()=>{nearEvent=e;nearOpen=true;renderDetail();loadNearby();};
  }
    if(e.kind==='place') {
      const body=$('detail').querySelector('.detail-body');
      const note=document.createElement('div');
      note.className='rating-notice';
      note.textContent=e.description||'카카오맵에서 장소 정보와 방문자 리뷰를 확인하세요.';
      body.querySelector('.detail-actions').before(note);
      const link=body.querySelector('.notice a');
      if(link) {
        link.textContent='카카오맵 장소 정보·리뷰 보기 ↗';
        link.className='secondary map-review-link';
        body.querySelector('.detail-actions').before(link);
      } else {
        const searchLink=document.createElement('a');
        searchLink.className='secondary map-review-link';
        searchLink.href='https://map.kakao.com/link/search/'+encodeURIComponent(e.name);
        searchLink.target='_blank'; searchLink.rel='noopener noreferrer';
        searchLink.textContent='카카오맵에서 식당 이름 검색 ↗';
        note.after(searchLink);
      }
    }
    if(e.kind!=='place'&&e.source){
      const source=document.createElement('div');source.className='notice';source.textContent='출처 · '+e.source;
      $('detail').querySelector('.detail-body')?.append(source);
    }
    $('toggleFav').onclick=()=>toggleFavorite(e);$('addSchedule').onclick=()=>openSchedule(e);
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
  if(nearOpen && view==='discover')nearbySelected=p;
  setMapBackdrop(p.address);map.focus(p.lat,p.lng,15);renderDetail();updatePins();
  if(nearOpen)renderNearby();
}
function toggleFavorite(e){
  const idx=current().favorites.findIndex(r=>keyOf(r)===keyOf(e));
  let added=null;
  if(idx>=0){current().favorites.splice(idx,1);toast('즐겨찾기에서 삭제했습니다.');}else{added=reference(e);current().favorites.push(added);toast('즐겨찾기에 추가했습니다.');}
  store();$('favCount').textContent=current().favorites.length;renderDetail();if(view==='discover')renderList();else renderCollection();if(nearOpen)renderNearby();
  if(added)openAssign(added,e.name);
}
async function loadNearby(){
  const e=selected?.kind==='event'?selected:events.find(x=>x.id===selected?.eventId);if(!e)return;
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
      <div class="detail-title-row"><h3>${esc(p.name)}</h3><button class="star-btn ${isSaved(p)?'saved':''}" id="nearFav" aria-label="즐겨찾기">${isSaved(p)?'★':'☆'}</button></div>
      <p class="detail-line"><b>⌖</b>${esc(p.address||'주소 정보 없음')}</p>
      <p class="notice">축제에서 ${p.distance}m</p>
      ${p.description?`<p class="place-description">${esc(p.description)}</p>`:''}
      ${p.url?`<a class="secondary map-review-link" href="${esc(safeUrl(p.url))}" target="_blank" rel="noopener">카카오맵 장소 정보·리뷰 보기 ↗</a>`:`<a class="secondary map-review-link" href="https://map.kakao.com/link/search/${encodeURIComponent(p.name)}" target="_blank" rel="noopener">카카오맵에서 장소 검색 ↗</a>`}
      <button class="primary" id="nearSchedule">＋ 일정에 추가</button></div>`;
    $('backNearby').onclick=()=>{
      nearbySelected=null;
      const event=events.find(e=>e.id===p.eventId);
      if(event){selected=event;setMapBackdrop(event.address);map.focus(event.lat,event.lng,13);}
      renderDetail();renderNearby();updatePins();
      $('nearbyPanel').querySelector('[data-place="'+nearby.findIndex(item=>item.id===p.id)+'"]')?.focus({preventScroll:true});
    };
    $('closeNearby').onclick=closeNearbyPanel;
    $('nearFav').onclick=()=>toggleFavorite(p);
    $('nearSchedule').onclick=()=>openSchedule(p);
    return;
  }
  panel.innerHTML=`<div class="nearby-head"><h3>주변 장소</h3><button class="close" id="closeNearby" aria-label="닫기">×</button></div><div class="nearby-filters"><button data-cat="FD6" class="${nearCategory==='FD6'?'active':''}">음식점</button><button data-cat="CE7" class="${nearCategory==='CE7'?'active':''}">카페</button><select id="radius" aria-label="검색 반경">${[1000,2000,3000].map(r=>`<option value="${r}" ${r===radius?'selected':''}>${r/1000}km</option>`).join('')}</select></div><div class="notice">${mode==='demo'?'선별 장소 · ':''}${mode==='live'?'카카오맵 오픈 API · ':''}거리순</div>${message?`<div class="empty">${esc(message)}</div>`:nearby.map((p,i)=>`<div class="place-row"><button class="place-name" data-place="${i}">${esc(p.name)}<small>${p.distance}m · ${esc(p.type||p.category)}</small></button><button class="star-btn ${isSaved(p)?'saved':''}" data-star="${i}" aria-label="즐겨찾기">${isSaved(p)?'★':'☆'}</button></div>`).join('')||'<div class="empty">주변 검색 결과가 없습니다.</div>'}`;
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
function openSchedule(e){pendingSchedule=e;$('scheduleName').textContent=e.name;$('visitDate').value=e.kind!=='place'&&/^\d{8}$/.test(e.start||'')?`${e.start.slice(0,4)}-${e.start.slice(4,6)}-${e.start.slice(6)}`:today();$('visitNote').value='';$('scheduleDialog').showModal();}
$('cancelSchedule').onclick=()=>$('scheduleDialog').close();
$('scheduleForm').onsubmit=ev=>{ev.preventDefault();if(!pendingSchedule)return;current().schedule.push({...reference(pendingSchedule),entryId:crypto.randomUUID(),date:$('visitDate').value,time:$('visitTime').value,note:$('visitNote').value});store();$('scheduleDialog').close();toast('여행 일정에 추가했습니다.');if(view==='itinerary')renderCollection();};
function renderCollection(){
  const itinerary=view==='itinerary';
  const visible=rows.map((r,i)=>({r,i})).filter(({r})=>itinerary||matchesFolder(r.ref));
  if(!itinerary){
    const order=orderedFolders().map(f=>f.id);
    const rank=r=>{const index=order.indexOf(r.ref.folderId);return index<0?order.length:index;};
    visible.sort((a,b)=>rank(a)-rank(b));
  }
  $('resultCount').textContent=`${visible.length}개`;
  refreshCategoryTools();
  $('sideList').innerHTML=visible.map(({r,i})=>{const e=r.item;return `<div class="collection-card"><button class="collection-select" data-row="${i}"><span class="tag">${r.ref.kind==='place'?'장소':'축제'}</span><div class="card-title">${esc(e?.name||'현재 정보를 불러올 수 없는 장소')}</div><div class="card-meta">${itinerary?`${esc(r.ref.date)} ${esc(r.ref.time)} · `:''}${esc(e?.address||r.ref.id)}</div>${!itinerary?`<div class="card-meta">분류 · ${esc(folderLabel(r.ref.folderId)||'미분류')}</div>`:''}${itinerary&&r.ref.note?`<div class="card-meta">${esc(r.ref.note)}</div>`:''}</button><div class="collection-actions">${!itinerary?`<button class="remove-btn" data-assign="${i}">분류</button>`:''}<button class="remove-btn" data-remove="${i}">삭제</button></div></div>`;}).join('')||`<div class="empty">${itinerary?'아직 여행 일정이 없습니다.':activeFolder?'이 분류에 저장한 장소가 없습니다.':'아직 즐겨찾기가 없습니다.'}<br>${activeFolder&&!itinerary?'다른 분류를 선택해 보세요.':'지도 탐색에서 장소를 추가하세요.'}</div>`;
  $('sideList').querySelectorAll('[data-assign]').forEach(b=>b.onclick=()=>{const r=rows[Number(b.dataset.assign)];openAssign(r.ref,r.item?.name);});
  if(!itinerary){
    $('sideList').querySelectorAll('[data-row]').forEach(b=>{
      const index=Number(b.dataset.row), ref=rows[index].ref;
      if(ref.visitedAt){
        const badge=document.createElement('div');
        badge.className='visited-badge';
        badge.textContent='✓ 방문 완료 · '+ref.visitedAt;
        b.append(badge);
      }
      const action=document.createElement('button');
      action.type='button';action.className='visit-toggle';
      action.setAttribute('aria-pressed',String(Boolean(ref.visitedAt)));
      action.textContent=ref.visitedAt?'방문 취소':'다녀왔어요';
      action.onclick=()=>{
        if(ref.visitedAt)delete ref.visitedAt;else ref.visitedAt=today();
        store();renderCollection();
        toast(ref.visitedAt?'방문 완료로 표시했습니다.':'방문 표시를 해제했습니다.');
      };
      b.parentElement.querySelector('.collection-actions').prepend(action);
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
  $('sideList').querySelectorAll('[data-remove]').forEach(b=>b.onclick=()=>{const ref=rows[Number(b.dataset.remove)].ref;const list=itinerary?current().schedule:current().favorites;const idx=list.indexOf(ref);if(idx>=0)list.splice(idx,1);store();toast('삭제했습니다.');openView(view);});
}
async function openView(next){
  view=next;nearOpen=false;nearSeq++;renderNearby();
  refreshCategoryTools();
  document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===view));
  $('favCount').textContent=current().favorites.length;$('filters').hidden=view!=='discover';$('search').parentElement.hidden=view!=='discover';
  $('sideTitle').textContent={discover:'축제·행사 탐색',favorites:'내 즐겨찾기',itinerary:'나의 여행 일정'}[view];
  $('sideDesc').textContent={discover:'가고 싶은 축제를 찾고 주변도 둘러보세요.',favorites:'저장한 축제와 장소를 모아보세요.',itinerary:'방문할 장소와 시간을 확인하세요.'}[view];
  $('listTitle').textContent={discover:'축제 목록',favorites:'저장한 장소',itinerary:'방문 일정'}[view];$('mapLabel').textContent={discover:'축제 지도',favorites:'즐겨찾기 지도',itinerary:'여행 일정 지도'}[view];
  if(view==='discover'){if(!events.length){await loadEvents(1);return;}selectEvent(selected?.kind!=='place'&&events.find(e=>e.id===selected?.id)||events[0]);return;}
  selected=null;rows=[];renderDetail();updatePins();$('sideList').innerHTML='<div class="empty">불러오는 중…</div>';
  const target=view,seq=++requestSeq;const refs=[...(view==='favorites'?current().favorites:current().schedule)];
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
  await openView('discover');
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
$('modeToggle').onclick=()=>{if(mode==='live')setMode('demo');else if(config.tour)setMode('live');else toast('.env에 TOUR_API_KEY를 설정하고 서버를 재시작하세요.');};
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
$('allPins').onclick=()=>{const pts=view==='discover'?filtered():rows.filter(r=>view!=='favorites'||matchesFolder(r.ref)).map(r=>r.item).filter(Boolean);if(!pts.length){toast('표시할 위치가 없습니다.');return;}nearOpen=false;renderNearby();renderDetail();map.fit(pts);updatePins(true);toast(`${pts.length}개 위치를 지도에 표시합니다.`);};
function mapPreferences(){
  try{return JSON.parse(localStorage.getItem('moa-map-provider')||'{}');}catch{return {};}
}
$('mapProvider').onclick=()=>{
  $('mapJsKey').value=mapPreferences().key||'';
  $('mapDomain').textContent=location.origin;
  $('mapSettings').showModal();
};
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
  regions();renderList();selectEvent(demos[0]);
  try{
    config=await api('/api/config');
    if(config.tour){$('modeToggle').title='예시 / 실시간 데이터 전환';$('modeLabel').textContent='예시 데이터 · 전환';}
  }catch{}
  const pref=mapPreferences();
  if(pref.key)config.kakaoJsKey=pref.key;
  if(pref.provider!=='osm'&&config.kakaoJsKey)await enableKakao();
  $('favCount').textContent=current().favorites.length;
}
function setSidebarCollapsed(collapsed) {
  document.querySelector('.workspace').classList.toggle('sidebar-collapsed', collapsed);
  const toggle = $('sidebarToggle');
  toggle.setAttribute('aria-expanded', String(!collapsed));
  const label = collapsed ? '탐색 패널 펼치기' : '탐색 패널 접기';
  toggle.setAttribute('aria-label', label);
  toggle.title = label;
  toggle.firstElementChild.textContent = collapsed ? '›' : '‹';
}
$('sidebarToggle').addEventListener('click', () => {
  const collapse = $('sidebarToggle').getAttribute('aria-expanded') === 'true';
  setSidebarCollapsed(collapse);
  if (!collapse && matchMedia('(max-width:620px)').matches) {
    $('discoverySidebar').scrollIntoView({behavior:'smooth', block:'start'});
  }
});
$('mobileSidebarClose').addEventListener('click', () => {
  setSidebarCollapsed(true);
  $('sidebarToggle').focus({preventScroll:true});
  $('sidebarToggle').scrollIntoView({behavior:'smooth', block:'start'});
});
initCategories();
init();

