let calendarMonth='', selectedPlanDate='';
const validPlanDate=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&!Number.isNaN(new Date(d+'T12:00:00Z').getTime());
const monthOf=date=>date.slice(0,7);
function dateUTC(date){return new Date(date+'T12:00:00Z');}
function shiftMonth(month,delta){
  const d=dateUTC(month+'-01');d.setUTCMonth(d.getUTCMonth()+delta);return d.toISOString().slice(0,7);
}
function planData(){
  const data=current();
  if(!Array.isArray(data.planDays))data.planDays=[];
  if(!data.dayTodos||typeof data.dayTodos!=='object')data.dayTodos={};
  if(!data.dayPlansMigrated){
    // Keep old records intact and expose their dates and checklists in the day planner.
    for(const trip of data.trips||[]){
      if(!validPlanDate(trip.start)||!validPlanDate(trip.end))continue;
      let day=dateUTC(trip.start);
      for(let n=0;n<366&&day.toISOString().slice(0,10)<=trip.end;n++){
        data.planDays.push(day.toISOString().slice(0,10));day.setUTCDate(day.getUTCDate()+1);
      }
      if(Array.isArray(trip.todos)){
        const list=data.dayTodos[trip.start]||=[];
        list.push(...trip.todos);
      }
    }
    const first=[...data.planDays,...data.schedule.map(r=>r.date)].filter(validPlanDate).sort()[0]||today();
    if(Array.isArray(data.todos)&&data.todos.length){
      (data.dayTodos[first]||=[]).push(...data.todos);data.planDays.push(first);
    }
    data.dayPlansMigrated=true;
  }
  data.planDays=[...new Set([...data.planDays,...data.schedule.map(r=>r.date),...Object.keys(data.dayTodos)].filter(validPlanDate))].sort();
  return data;
}
function planDays(){return planData().planDays;}
function planDayNumber(date,days=planDays()){
  const index=days.indexOf(date);if(index<0)return 0;
  let first=index;
  while(first>0){
    const previous=dateUTC(days[first]);previous.setUTCDate(previous.getUTCDate()-1);
    if(previous.toISOString().slice(0,10)!==days[first-1])break;
    first--;
  }
  return index-first+1;
}
function planPeriodLabel(date,days=planDays()){
  const index=days.indexOf(date);if(index<0)return '';
  const adjacent=(a,b)=>{
    const next=dateUTC(a);next.setUTCDate(next.getUTCDate()+1);
    return next.toISOString().slice(0,10)===b;
  };
  let start=index,end=index;
  while(start>0&&adjacent(days[start-1],days[start]))start--;
  while(end+1<days.length&&adjacent(days[end],days[end+1]))end++;
  const short=d=>d.slice(5,7)+'.'+d.slice(8,10);
  return start===end?short(date)+' 여행':short(days[start])+' ~ '+short(days[end])+' 여행';
}
function planTodos(){
  const data=planData();
  if(!selectedPlanDate)return [];
  return data.dayTodos[selectedPlanDate]||=[];
}
function selectPlanDate(date){
  if(!validPlanDate(date))return;
  selectedPlanDate=date;calendarMonth=monthOf(date);
  const data=planData();
  if(!data.planDays.includes(date)){data.planDays.push(date);data.planDays.sort();}
  store();renderTripDashboard('itinerary');
}
function renderCalendarPlanner(){
  const host=$('tripPlanner');if(!host)return;
  const days=planDays();
  if(!selectedPlanDate&&days.length)selectedPlanDate=days[0];
  if(!calendarMonth)calendarMonth=monthOf(selectedPlanDate||today());
  const first=dateUTC(calendarMonth+'-01'),year=first.getUTCFullYear(),month=first.getUTCMonth();
  const count=new Date(Date.UTC(year,month+1,0)).getUTCDate();
  const title=new Intl.DateTimeFormat('ko-KR',{year:'numeric',month:'long',timeZone:'UTC'}).format(first);
  const cells=Array.from({length:first.getUTCDay()},()=>'<span class="calendar-blank"></span>');
  for(let n=1;n<=count;n++){
    const date=calendarMonth+'-'+String(n).padStart(2,'0');
    cells.push(`<button type="button" class="calendar-day ${date===selectedPlanDate?'in-range':''} ${date===today()?'today':''}"
      data-calendar-day="${date}" aria-label="${date}" aria-pressed="${date===selectedPlanDate}">${n}${days.includes(date)?'<i></i>':''}</button>`);
  }
  host.innerHTML=`<section class="trip-calendar" aria-label="여행 날짜 달력">
    <div class="calendar-heading"><button type="button" id="prevMonth" aria-label="이전 달">‹</button><strong>${esc(title)}</strong><button type="button" id="nextMonth" aria-label="다음 달">›</button></div>
    <div class="calendar-grid calendar-week">${['일','월','화','수','목','금','토'].map(d=>'<span>'+d+'</span>').join('')}</div>
    <div class="calendar-grid">${cells.join('')}</div>
    <p class="planner-help">날짜를 누르면 해당 날짜의 계획이 바로 열립니다.</p>
  </section>`;
  $('prevMonth').onclick=()=>{calendarMonth=shiftMonth(calendarMonth,-1);renderCalendarPlanner();};
  $('nextMonth').onclick=()=>{calendarMonth=shiftMonth(calendarMonth,1);renderCalendarPlanner();};
  host.querySelectorAll('[data-calendar-day]').forEach(b=>b.onclick=()=>selectPlanDate(b.dataset.calendarDay));
}
