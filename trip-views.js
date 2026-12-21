const destinations=[
  {name:'강릉 안목해변',region:'강원 강릉',theme:'바다 · 커피',lat:37.7725,lng:128.9465,art:'gangneung'},
  {name:'서울 청계천',region:'서울 종로',theme:'도심 · 산책',lat:37.5694,lng:126.9788,art:'seoul'},
  {name:'부산 해운대',region:'부산 해운대',theme:'해변 · 맛집',lat:35.1587,lng:129.1604,art:'busan'},
  {name:'전주 한옥마을',region:'전북 전주',theme:'한옥 · 먹거리',lat:35.8152,lng:127.1531,art:'jeonju'}
];
const sceneFor=e=>{
  const address=String(e?.address||'');
  return destinations.find(d=>address.includes(d.region.split(' ').at(-1))||address.includes(d.region.split(' ')[0]))?.art||'gangneung';
};
const sceneUrl=art=>'scene-'+art+'.svg';
let tripRenderSeq=0;
document.querySelector('.brand').addEventListener('click',e=>{
  e.preventDefault();openView('home');
});
function goToDestination(d){
  map.focus(d.lat,d.lng,13);
  openView('explore');
}
function upcomingHomeFestivals(list){
  const day=today().replaceAll('-','');
  return list.filter(e=>/^\d{8}$/.test(e.start||'')&&(e.end||e.start)>=day)
    .sort((a,b)=>{
      const ongoingA=a.start<=day,ongoingB=b.start<=day;
      return Number(ongoingB)-Number(ongoingA)||a.start.localeCompare(b.start)||a.name.localeCompare(b.name,'ko');
    });
}
async function loadHomeFestivals(seq){
  const rail=$('destinationRail');
  if(!rail)return;
  try{
    const list=mode==='live'?(await api('/api/events?'+new URLSearchParams({page:1,period:'upcoming'}))).items:demos;
    if(seq!==tripRenderSeq||view!=='home')return;
    const upcoming=upcomingHomeFestivals(list).slice(0,12);
    rail.innerHTML=upcoming.map((e,i)=>`<button class="destination-card festival-card" data-home-festival="${i}" type="button">
      <img src="${esc(safeImage(String(e.image||'coast.svg').replace(/^http:\/\//i,'https://')))}" alt=""><span class="destination-shade"></span>
      <span class="destination-chip">${status(e)}</span>
      <span class="destination-copy"><strong>${esc(e.name)}</strong><small>⌖ ${esc(e.address||'장소 미정')}</small>
      <small>${dateText(e.start)} ~ ${dateText(e.end)}</small></span></button>`).join('')||
      '<div class="home-festival-empty">진행 중이거나 예정된 축제가 없습니다.</div>';
    rail.querySelectorAll('[data-home-festival]').forEach(b=>b.onclick=async()=>{
      const e={...upcoming[Number(b.dataset.homeFestival)],kind:'event'};
      if(!e.lat||!e.lng){toast('지도 좌표가 없는 축제입니다.');return;}
      map.focus(e.lat,e.lng,13);await openView('explore');selectEvent(e);
    });
    rail.querySelectorAll('img').forEach(img=>img.addEventListener('error',()=>{img.src='coast.svg';},{once:true}));
  }catch(err){
    if(seq!==tripRenderSeq||view!=='home')return;
    rail.innerHTML='<div class="home-festival-empty">축제 데이터를 불러오지 못했습니다. <button class="trip-outline" id="retryHomeFestivals">다시 시도</button></div>';
    $('retryHomeFestivals').onclick=()=>{rail.innerHTML='축제 불러오는 중…';loadHomeFestivals(seq);};
  }
}
function popupArtwork(name){
  const title=String(name||'').toLowerCase();
  if(/샤넬|chanel|향수|럭셔리|메이크업|뷰티/.test(title))return 'popup-art-beauty.svg';
  if(/온그리디언츠|스킨|화장품|코스메틱|케어/.test(title))return 'popup-art-skincare.svg';
  if(/스타쉽|starship|시즌그리팅|아이돌|앨범|콘서트|케이팝|k-pop/.test(title))return 'popup-art-music.svg';
  if(/gpt|챗|테크|디지털|게임|ai\b/.test(title))return 'popup-art-tech.svg';
  if(/패션|의류|옷|브랜드|가방|슈즈/.test(title))return 'popup-art-fashion.svg';
  if(/카페|디저트|커피|베이커리|푸드|음식/.test(title))return 'popup-art-food.svg';
  return 'popup-art-gallery.svg';
}
async function loadHomePopups(seq){
  const rail=$('popupRail');if(!rail)return;
  if(!config.kakaoRest){
    rail.innerHTML='<div class="home-festival-empty">카카오 REST API 연결 후 팝업 정보를 볼 수 있습니다.</div>';return;
  }
  try{
    const data=await api('/api/popups');
    if(seq!==tripRenderSeq||view!=='home')return;
    const popups=data.items||[];
    rail.innerHTML=popups.map((p,i)=>`<article class="popup-card-item"><button class="destination-card festival-card" data-home-popup="${i}" type="button">
      <img src="${popupArtwork(p.name)}" alt=""><span class="destination-shade"></span><span class="destination-chip">팝업 검색</span>
      <span class="destination-copy"><strong>${esc(p.name)}</strong><small>⌖ ${esc(p.address)}</small><small>운영 기간은 장소 정보에서 확인</small></span>
    </button><div class="popup-quick-actions">
      <button type="button" data-popup-action="schedule" data-popup-index="${i}">＋ 일정</button>
      <button type="button" data-popup-action="route" data-popup-index="${i}">⌖ 길찾기</button>
      <button type="button" data-popup-action="parking" data-popup-index="${i}">주변 주차장</button>
    </div></article>`).join('')||'<div class="home-festival-empty">팝업 검색 결과가 없습니다.</div>';
    const popupPlace=p=>({...p,kind:'place',category:'popup',description:'팝업 운영 기간은 카카오맵 장소 정보에서 확인하세요.',snapshot:{...p}});
    rail.querySelectorAll('[data-home-popup]').forEach(b=>b.onclick=async()=>{
      const p=popups[Number(b.dataset.homePopup)];
      const place=popupPlace(p);
      mapCategory='popup';initExplore();map.focus(p.lat,p.lng,15);
      await openView('explore');selectedPlace(place);
    });
    rail.querySelectorAll('[data-popup-action]').forEach(b=>b.onclick=async()=>{
      const p=popupPlace(popups[Number(b.dataset.popupIndex)]);
      if(b.dataset.popupAction==='schedule'){openSchedule(p);return;}
      if(b.dataset.popupAction==='route'){openRoute([p],false);return;}
      mapCategory='popup';initExplore();map.focus(p.lat,p.lng,15);
      await openView('explore');openNearbyFor(p,'PK6');
    });
  }catch(err){
    if(seq!==tripRenderSeq||view!=='home')return;
    rail.innerHTML='<div class="home-festival-empty">팝업 정보를 불러오지 못했습니다. <button class="trip-outline" id="retryHomePopups">다시 시도</button></div>';
    $('retryHomePopups').onclick=()=>loadHomePopups(seq);
  }
}
async function showTripStop(ref){
  try{
    const item=await resolve(ref);
    if(!item){toast('장소 정보를 불러올 수 없습니다.');return;}
    map.focus(item.lat,item.lng,14);
    await openView('explore');
    if(item.kind==='place')selectedPlace(item);else selectEvent(item);
  }catch(err){toast(err.message);}
}
function tripTodos(){
  return planTodos();
}
function renderTripDashboard(page){
  const root=$('tripDashboard'),seq=++tripRenderSeq;
  root.setAttribute('aria-label',page==='home'?'여행 홈':'여행 일정');
  if(page==='home'){
    root.innerHTML=`<div class="trip-shell">
      <section class="destination-section">
        <div class="trip-section-heading"><div><div class="trip-eyebrow"><i></i> TRAVEL DISCOVERY</div>
        <h1>진행·예정 축제</h1></div><p>지금 열리고 있거나 곧 시작할 축제를 살펴보세요.</p></div>
        <div class="destination-rail" id="destinationRail">
          <div class="home-festival-empty">축제 불러오는 중…</div>
        </div>
        <div class="rail-footer"><button class="trip-outline" id="browseMap">지도에서 둘러보기 <span>↗</span></button>
          <div class="rail-controls"><button id="railPrev" aria-label="이전 여행지">‹</button><button id="railNext" aria-label="다음 여행지">›</button></div></div>
      </section>
      <section class="destination-section home-popup-section">
        <div class="trip-section-heading"><div><div class="trip-eyebrow"><i></i> POP-UP</div>
          <h2>팝업 행사</h2></div><p>카카오맵 팝업스토어 검색 결과입니다. 운영 기간은 장소 정보를 확인하세요.</p></div>
        <div class="destination-rail" id="popupRail"><div class="home-festival-empty">팝업 불러오는 중…</div></div>
        <div class="rail-footer"><div class="rail-controls popup-rail-controls"><button id="popupPrev" aria-label="이전 팝업">‹</button><button id="popupNext" aria-label="다음 팝업">›</button></div></div>
      </section>
      <section class="trip-home-summary"><div><div class="trip-eyebrow"><i></i> MY TRIP</div><h2>나의 여행 준비</h2>
      <p>저장한 일정과 하고 싶은 일을 한곳에서 확인하세요.</p></div>
      <button class="trip-solid" id="openTripBoard">여행 일정 열기 <span>→</span></button></section>
    </div>`;
    loadHomeFestivals(seq);
    loadHomePopups(seq);
    $('popupPrev').onclick=()=>$('popupRail').scrollBy({left:-280,behavior:'smooth'});
    $('popupNext').onclick=()=>$('popupRail').scrollBy({left:280,behavior:'smooth'});
    $('browseMap').onclick=()=>openView('explore');
    $('openTripBoard').onclick=()=>openView('itinerary');
    $('railPrev').onclick=()=>$('destinationRail').scrollBy({left:-280,behavior:'smooth'});
    $('railNext').onclick=()=>$('destinationRail').scrollBy({left:280,behavior:'smooth'});
    return;
  }
  const days=planDays();
  if(!days.includes(selectedPlanDate)){
    selectedPlanDate=days[0]||'';
    calendarMonth=selectedPlanDate?monthOf(selectedPlanDate):'';
  }
  const schedule=[...current().schedule].filter(r=>r.date===selectedPlanDate).sort((a,b)=>(a.time||'').localeCompare(b.time||''));
  const dateLabel=date=>new Intl.DateTimeFormat('ko-KR',{month:'long',day:'numeric',weekday:'short',timeZone:'UTC'}).format(dateUTC(date));
  const periods=[['오전',h=>h<12],['오후',h=>h>=12&&h<18],['저녁',h=>h>=18],['시간 미정',h=>Number.isNaN(h)]];
  const timeline=(selectedPlanDate?[selectedPlanDate]:[]).map(date=>{
    const entries=schedule.map((ref,i)=>({ref,i})).filter(x=>x.ref.date===date);
    const groups=periods.map(([label,match])=>{
      const items=entries.filter(({ref})=>match(ref.time?Number(ref.time.slice(0,2)):NaN));
      if(!items.length)return '';
      return `<div class="timeline-period"><h3>${label}</h3><div class="timeline-items">${items.map(({ref,i})=>`
        <div class="timeline-item"><time>${esc(ref.time||'—')}</time><div>
          ${ref.kind==='personal'?`<button type="button" class="timeline-place" data-edit-plan="${i}">${esc(ref.title)}</button>
            <div class="personal-meta">${[ref.placeName,ref.eventName,ref.regionName].filter(Boolean).map(esc).join(' · ')}</div>`:
            `<button type="button" class="timeline-place" data-stop="${i}" id="tripStopName${i}">장소 불러오는 중</button>`}
          ${ref.note?`<p>${esc(ref.note)}</p>`:''}</div>
          <button class="schedule-remove" data-stop-remove="${i}" type="button" aria-label="일정 삭제">×</button>
        </div>`).join('')}</div></div>`;
    }).join('');
    return `<article class="itinerary-day ${date===selectedPlanDate?'selected-day':''}" id="plan-${date}">
      <header class="day-heading"><span class="day-period">${esc(planPeriodLabel(date,days))}</span><button type="button" data-select-day="${date}" aria-pressed="${date===selectedPlanDate}">
        <strong>${planDayNumber(date,days)}일차</strong><span>${esc(dateLabel(date))}</span></button></header>
      <div class="day-timeline">${groups||'<p class="day-empty">아래에서 이 날짜의 계획을 직접 작성하세요.</p>'}</div>
      ${entries.some(x=>x.ref.kind!=='personal')?`<img class="day-scene" id="dayScene-${date}" src="${sceneUrl('gangneung')}" alt="">`:''}
      <button id="openPersonalPlan" class="personal-open" type="button" aria-expanded="false" aria-controls="personalPlanForm"><span aria-hidden="true">＋</span> 나만의 계획 추가</button>
      <form id="personalPlanForm" class="personal-plan-form" hidden>
        <header class="personal-form-header">
          <span class="personal-form-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="5" width="16" height="15" rx="3"/><path d="M8 3v4m8-4v4M4 10h16m-8 3v4m-2-2h4"/></svg></span>
          <div><span class="personal-form-kicker">PERSONAL PLAN</span><strong id="personalPlanHeading">나만의 계획 추가</strong></div>
        </header>
        <label class="personal-title-field">계획 이름<input id="personalTitle" maxlength="100" placeholder="예: 바다 산책하기" required></label>
        <label class="personal-time-field">시간<input id="personalTime" type="time"></label>
        <div class="personal-form-divider"><span>선택 사항</span></div>
        <label>장소<input id="personalPlace" maxlength="100" placeholder="안목해변"></label>
        <label>행사<input id="personalEvent" maxlength="100" placeholder="커피축제"></label>
        <label>지역<input id="personalRegion" maxlength="100" placeholder="강릉"></label>
        <label class="personal-note">메모<input id="personalNote" maxlength="200" placeholder="기억해 둘 내용을 적어주세요"></label>
        <div class="personal-actions"><button class="trip-solid" type="submit" id="savePersonalPlan">계획 추가</button>
          <button class="trip-outline" id="cancelPersonalEdit" type="button" hidden>취소</button></div>
      </form>
    </article>`;
  }).join('');
  root.innerHTML=`<div class="trip-shell itinerary-shell">
    <div class="trip-section-heading trip-page-heading"><div><div class="trip-eyebrow"><i></i> MY TRIP</div>
      <h1>나의 여행 일정</h1><p class="itinerary-subtitle">날짜별 여행 타임라인</p></div>
      ${selectedPlanDate?'<button id="tripRouteButton" class="secondary" type="button">⌖ 일차별 경로</button>':''}</div>
    <div class="itinerary-layout">
      <main class="itinerary-timeline" aria-label="일차별 방문 일정">
        ${timeline||'<div class="itinerary-empty"><strong>여행 일정을 시작하세요</strong><p>오른쪽 달력에서 날짜를 누르면 1일차 계획이 열립니다.</p></div>'}
      </main>
      <aside class="itinerary-sidebar"><div id="tripPlanner" class="trip-planner"></div>
        ${selectedPlanDate?`<section class="trip-checklist"><div class="checklist-intro"><div>
          <div class="trip-eyebrow"><i></i> CHECKLIST</div><h2>${planDayNumber(selectedPlanDate,days)}일차 · 하고 싶은 일</h2>
          <p>${esc(dateLabel(selectedPlanDate))}</p></div></div>
          <div class="todo-list" id="todoList"></div>
          <form id="todoForm" class="todo-form"><input id="todoInput" maxlength="100" placeholder="하고 싶은 일 추가" aria-label="하고 싶은 일" required><button class="trip-solid" type="submit">추가</button></form>
        </section>`:''}
      </aside>
    </div>
  </div>`;
  renderCalendarPlanner();
  if($('tripRouteButton'))$('tripRouteButton').onclick=()=>openTripRoute(selectedPlanDate);
  root.querySelectorAll('[data-select-day]').forEach(b=>b.onclick=()=>selectPlanDate(b.dataset.selectDay));
  root.querySelectorAll('[data-stop]').forEach(b=>b.onclick=()=>showTripStop(schedule[Number(b.dataset.stop)]));
  let editingPersonal=null;
  const resetPersonal=()=>{
    editingPersonal=null;$('personalPlanForm').reset();
    $('personalPlanHeading').textContent='나만의 계획 추가';
    $('savePersonalPlan').textContent='계획 추가';$('cancelPersonalEdit').hidden=true;
    $('personalPlanForm').hidden=true;$('openPersonalPlan').hidden=false;
    $('openPersonalPlan').setAttribute('aria-expanded','false');
  };
  const showPersonal=()=>{
    $('personalPlanForm').hidden=false;$('openPersonalPlan').hidden=true;
    $('openPersonalPlan').setAttribute('aria-expanded','true');
    $('cancelPersonalEdit').hidden=false;$('personalTitle').focus();
  };
  if($('openPersonalPlan'))$('openPersonalPlan').onclick=showPersonal;
  root.querySelectorAll('[data-edit-plan]').forEach(b=>b.onclick=()=>{
    editingPersonal=schedule[Number(b.dataset.editPlan)];
    for(const [id,key] of Object.entries({personalTitle:'title',personalTime:'time',personalPlace:'placeName',personalEvent:'eventName',personalRegion:'regionName',personalNote:'note'}))$(id).value=editingPersonal[key]||'';
    $('personalPlanHeading').textContent='나만의 계획 수정';
    $('savePersonalPlan').textContent='수정 저장';showPersonal();
  });
  if($('personalPlanForm')){
    $('cancelPersonalEdit').onclick=resetPersonal;
    $('personalPlanForm').onsubmit=e=>{
      e.preventDefault();const title=$('personalTitle').value.trim();if(!title)return;
      const plan={kind:'personal',title,date:selectedPlanDate,time:$('personalTime').value,
        placeName:$('personalPlace').value.trim(),eventName:$('personalEvent').value.trim(),
        regionName:$('personalRegion').value.trim(),note:$('personalNote').value.trim()};
      if(editingPersonal)Object.assign(editingPersonal,plan);
      else current().schedule.push({...plan,entryId:crypto.randomUUID()});
      store();renderTripDashboard('itinerary');toast('계획을 저장했습니다.');
    };
  }
  root.querySelectorAll('[data-stop-remove]').forEach(b=>b.onclick=()=>{
    const ref=schedule[Number(b.dataset.stopRemove)],list=current().schedule,idx=list.indexOf(ref);
    if(idx>=0)list.splice(idx,1);
    store();renderTripDashboard('itinerary');toast('일정을 삭제했습니다.');
  });
  if(selectedPlanDate){
    renderTodos();
    $('todoForm').onsubmit=e=>{
      e.preventDefault();const text=$('todoInput').value.trim();if(!text)return;
      tripTodos().push({id:crypto.randomUUID(),text,done:false});
      store();$('todoInput').value='';renderTodos();$('todoInput').focus();
    };
  }
  schedule.forEach(async(ref,i)=>{
    if(ref.kind==='personal')return;
    try{
      const item=await resolve(ref);
      if(seq!==tripRenderSeq||view!=='itinerary')return;
      $('tripStopName'+i).textContent=item?.name||'장소 정보 없음';
      const photo=$('dayScene-'+ref.date);
      if(item&&photo)photo.src=sceneUrl(sceneFor(item));
    }catch{
      if(seq===tripRenderSeq&&view==='itinerary')$('tripStopName'+i).textContent='장소 정보 없음';
    }
  });
}
function renderTodos(){
  const list=tripTodos(),el=$('todoList');
  el.innerHTML=list.map((t,i)=>`<div class="todo-row ${t.done?'done':''}">
    <label><input type="checkbox" data-todo-check="${i}" ${t.done?'checked':''}><span title="${esc(t.text)}">${esc(t.text)}</span></label>
    <button type="button" data-todo-remove="${i}" aria-label="체크리스트 항목 삭제">×</button></div>`).join('')||
    `<p class="todo-empty">하고 싶은 일 예시에서 골라 추가해 보세요.</p>
      ${['가보고 싶은 카페 방문하기','지역 맛집에서 식사하기','사진 남기기'].map((t,i)=>`<button class="todo-suggestion" type="button" data-todo-suggest="${i}"><span>${t}</span><b>＋</b></button>`).join('')}`;
  const suggestions=['가보고 싶은 카페 방문하기','지역 맛집에서 식사하기','사진 남기기'];
  el.querySelectorAll('[data-todo-suggest]').forEach(b=>b.onclick=()=>{
    list.push({id:crypto.randomUUID(),text:suggestions[Number(b.dataset.todoSuggest)],done:false});
    store();renderTodos();
  });
  el.querySelectorAll('[data-todo-check]').forEach(b=>b.onchange=()=>{
    list[Number(b.dataset.todoCheck)].done=b.checked;store();renderTodos();
  });
  el.querySelectorAll('[data-todo-remove]').forEach(b=>b.onclick=()=>{
    list.splice(Number(b.dataset.todoRemove),1);store();renderTodos();
  });
}
