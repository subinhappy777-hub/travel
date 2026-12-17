// Compare calendar dates using UTC day numbers to avoid daylight-saving offsets.
function festivalDay(value) {
  const s=String(value||'');
  if(!/^\d{8}$/.test(s))return null;
  const iso=s.slice(0,4)+'-'+s.slice(4,6)+'-'+s.slice(6,8);
  const ms=Date.parse(iso+'T00:00:00Z');
  return Number.isFinite(ms)&&new Date(ms).toISOString().slice(0,10)===iso?ms/86400000:null;
}
function festivalDateRank(event,today) {
  const now=festivalDay(today), start=festivalDay(event.start), end=festivalDay(event.end);
  if(now===null||start===null)return [Infinity,2,Infinity];
  const last=end===null||end<start?start:end;
  if(start<=now&&now<=last)return [0,0,last];
  return last<now?[now-last,1,last]:[start-now,0,start];
}
function compareFestivalDates(a,b,today) {
  const x=festivalDateRank(a,today), y=festivalDateRank(b,today);
  for(let i=0;i<x.length;i++)if(x[i]!==y[i])return x[i]<y[i]?-1:1;
  return String(a.name||'').localeCompare(String(b.name||''),'ko');
}
if(typeof module!=='undefined'&&module.exports)module.exports={compareFestivalDates};
