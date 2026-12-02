// FLOW-PAYLOAD life 3.1.0
// Life Flow v2.3.1 Sandbox wallet, Food Diary and Mode Switch — standalone Scriptable widget
// Recommended: medium or large Home Screen widget. No widget parameter required.
// Private timetable and route profile supplied by local installer.
const TZ = "Europe/Riga", MIN = 60000, DAY = 86400000;
const PREVIEW = "medium"; // small | medium | large
const SHORT_DAYS = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];
const BASE_BELLS = FLOW_PROFILE.bells;
const BASE_SCHEDULE = FLOW_PROFILE.schedule;
const BASE_OVERRIDES = FLOW_PROFILE.overrides;
const HOLIDAYS = {
  "1-1": "Новый год", "5-1": "Праздник труда", "5-4": "День независимости",
  "6-23": "Лиго", "6-24": "Янов день", "11-18": "День Латвии",
  "12-24": "Сочельник", "12-25": "Рождество", "12-26": "Рождество"
};
const clock = new Intl.DateTimeFormat("en-GB", {
  timeZone: TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", second: "2-digit"
});
const PLACES = FLOW_PROFILE.places;
const TRAM_SCHED = FLOW_PROFILE.trams;
const pad = n => String(n).padStart(2, "0");
const ymd = d => `${d.getUTCFullYear()}-${pad(d.getUTCMonth()+1)}-${pad(d.getUTCDate())}`;
const hm = d => `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
const midnight = d => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
const plusDays = (d,n) => new Date(+d+n*DAY);
const clean = x => String(x ?? "").trim();
const list = x => Array.isArray(x) ? x : [];
const obj = x => x && typeof x === "object" && !Array.isArray(x) ? x : {};
const has = (x,k) => Object.prototype.hasOwnProperty.call(x,k);
function getNow(real = new Date()) {
  const p = Object.fromEntries(clock.formatToParts(real).map(x => [x.type,x.value]));
  return new Date(Date.UTC(+p.year,+p.month-1,+p.day,+p.hour,+p.minute,+p.second));
}
function atTime(d,t) { const [h,m] = t.split(":").map(Number); return new Date(+midnight(d)+(h*60+m)*MIN); }
function minutes(a,b) { return Math.max(0,Math.ceil((+b-+a)/MIN)); }
function duration(m) { return m >= 60 ? `${Math.floor(m/60)} ч${m%60?` ${m%60} мин`:""}` : `${m} мин`; }
function subject(s) { return clean(s).replace(/\s*\(\d\.\s*svešv\.\)$/i,"").replace("Latvijas un pas. vēsture","Vēsture").replace("Klases audzināšanas st.","Klases stunda").replace("Sports un veselība","Sports"); }
function room(s) { s=clean(s);return s === "sz" ? "спортзал" : s ? `каб. ${s}` : ""; }
function localFile(name) { const fm=FileManager.local(); return {fm,path:fm.joinPath(fm.documentsDirectory(),name)}; }
function readLocal(name) { try { const {fm,path}=localFile(name); return fm.fileExists(path) ? JSON.parse(fm.readString(path)) : null; } catch (_) { return null; } }
function saveLocal(name,data) { try { const {fm,path}=localFile(name); fm.writeString(path,JSON.stringify(data)); } catch (_) {} }
let USER={}, DIARY={}, scheduleLoad=null;
const scheduleMemo=new Map(), tramMemo=new Map();
// Read only schedule-related settings. The old files are not changed or deleted.
async function loadSchedule() { if(scheduleLoad)return scheduleLoad; scheduleLoad=loadScheduleOnce(); return scheduleLoad; }
async function loadScheduleOnce() {
  USER=obj(readLocal("school_config.json"));
  try { const fm=FileManager.iCloud(), p=fm.joinPath(fm.documentsDirectory(),"school_config.json");
    if (fm.fileExists(p)) { if (!fm.isFileDownloaded(p)) await fm.downloadFileFromiCloud(p); USER=obj(JSON.parse(fm.readString(p))); }
  } catch (_) {}
  DIARY=obj(readLocal("school_eklase.json"));scheduleMemo.clear();
}
function validBells(a) { return Array.isArray(a) && a.length>0 && a.every((r,i)=>Array.isArray(r)&&Number.isInteger(Number(r[0]))&&Number(r[0])>0&&/^\d{2}:\d{2}$/.test(r[1])&&/^\d{2}:\d{2}$/.test(r[2])&&r[1]<r[2]&&r[2]<="23:59"&&Number(r[1].slice(3))<60&&Number(r[2].slice(3))<60&&(!i||(a[i-1][2]<=r[1]&&Number(a[i-1][0])<Number(r[0])))); }
function monday(d) { return plusDays(midnight(d),-((d.getUTCDay()+6)%7)); }
function daySchedule(d,cls) { const key=ymd(d)+':'+cls;if(!scheduleMemo.has(key)){if(scheduleMemo.size>=256)scheduleMemo.clear();scheduleMemo.set(key,computeDaySchedule(d,cls));}return scheduleMemo.get(key); }
function computeDaySchedule(d,cls) {
  const date=ymd(d), weekday=d.getUTCDay();
  const changes=list(DIARY.changes).filter(x=>x && !x.restored && String(x.cls||"9c").toLowerCase()===cls && x.date===date && (x.cancelled===true||x.replacement||x.room)).map(x=>({date,cls,replace:{[x.n]:x.cancelled===true?null:{subj:x.replacement,room:x.room||undefined}}}));
  const overrides=[...BASE_OVERRIDES,...changes,...list(USER.overrides)].filter(x=>x && (!x.cls||x.cls==="*"||String(x.cls).toLowerCase()===cls) && (x.date?x.date===date:x.from<=date&&date<=x.to));
  const status=overrides.filter(x=>typeof x.off==="boolean").pop();
  const key=`${d.getUTCMonth()+1}-${d.getUTCDate()}`;
  const holidays=obj(USER.holidays), holiday=has(holidays,date)?holidays[date]:has(holidays,key)?holidays[key]:HOLIDAYS[key];
  if (status?.off || (status?.off!==false&&holiday)) return [];
  const template=overrides.map(x=>x.templateDay).filter(x=>Number.isInteger(x)&&x>=0&&x<=6).pop()??weekday;
  const anchor=USER.nextGen?.weekAnchor||USER.weeks?.anchor;
  const anchorDate=typeof anchor==="string"?new Date(anchor+"T00:00:00Z"):null;
  const isB=anchorDate&&Number.isFinite(+anchorDate)&&Math.abs((monday(d)-monday(anchorDate))/(7*DAY))%2===1;
  const alternate=USER.scheduleB?.[template]?.[cls], custom=USER.schedule?.[template]?.[cls];
  const base=isB&&Array.isArray(alternate)?alternate:Array.isArray(custom)?custom:list(BASE_SCHEDULE[template]?.[cls]);
  let bells=validBells(USER.bells)?USER.bells:BASE_BELLS;
  for(const x of overrides) { const updated=bells.map(([n,a,b])=>Array.isArray(x.bells?.[n])?[n,...x.bells[n]]:[n,a,b]); if(validBells(updated))bells=updated; }
  return bells.map(([n,a,b],i)=>{ let lesson=clean(base[i]?.subj)?{subj:clean(base[i].subj),room:clean(base[i].room)}:null;
    for(const x of overrides) { const r=obj(x.replace); if(!has(r,n))continue; const v=r[n]; if(v===null)lesson=null; else if(v&&typeof v==="object"&&(clean(v.subj)||lesson))lesson={subj:clean(v.subj)||lesson?.subj,room:v.room??lesson?.room}; }
    return lesson?{...lesson,n,start:atTime(d,a),end:atTime(d,b)}:null;
  }).filter(Boolean);
}
function lessonState(now,cls,lookAhead=true) {
  const lessons=daySchedule(now,cls), first=lessons[0], last=lessons[lessons.length-1];
  const current=lessons.find(x=>x.start<=now&&now<x.end), next=lessons.find(x=>x.start>now);
  const kind=current?"now":!first?"off":now<first.start?"before":now>=last.end?"after":"break";
  let upcoming=next;
  if(lookAhead&&!upcoming) for(let i=1;i<=120;i++){ upcoming=daySchedule(plusDays(now,i),cls)[0]; if(upcoming)break; }
  return {kind,current,next,upcoming,first,last};
}
// Only choose a departure stop in the travel modes; lessons and weekends are unchanged.
function fallbackPlace(state){return state.kind==="before"?PLACES.krasta:state.kind==="after"?PLACES.malnavas:null;}
function distanceToStop(lat,lon,place){
  const r=Math.PI/180;
  const a=Math.sin((place.lat-lat)*r/2)**2+Math.cos(lat*r)*Math.cos(place.lat*r)*Math.sin((place.lon-lon)*r/2)**2;
  return 12742000*Math.asin(Math.sqrt(Math.max(0,Math.min(1,a))));
}
function nearestStop(location){
  const lat=location?.latitude,lon=location?.longitude;
  if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180)return null;
  const accuracy=location.horizontalAccuracy;
  if(Number.isFinite(accuracy)&&(accuracy<0||accuracy>1000))return null;
  const ranked=Object.values(PLACES).map(p=>({key:p.key,dist:distanceToStop(lat,lon,p)})).sort((a,b)=>a.dist-b.dist);
  return {key:ranked[0].key,approx:Number.isFinite(accuracy)&&ranked[1].dist-ranked[0].dist<2*accuracy};
}
// Only the selected public stop, timestamp and uncertainty are saved locally, never GPS coordinates.
const GPS_CACHE='school_lite_gps_stop_v1.json';
function cachedGPS(maxAge){const c=readLocal(GPS_CACHE),age=Date.now()-c?.ts;return c&&has(PLACES,c.key)&&Number.isFinite(age)&&age>=0&&age<maxAge?c:null;}
async function locateStop(force=false){
  const recent=cachedGPS(60*1000);
  if(!force&&recent)return {...recent,source:'cache'};
  let timeout;
  try{
    Location.setAccuracyToHundredMeters();
    const request=Location.current();
    const result=await Promise.race([request,new Promise(resolve=>{timeout=Timer.schedule(config.runsInWidget||args.widgetAction?4:8,false,()=>resolve(null));})]);
    const nearest=nearestStop(result);
    if(nearest){const record={...nearest,ts:Date.now()};saveLocal(GPS_CACHE,record);return {...record,source:'gps'};}
  }catch(_){}finally{try{timeout?.invalidate();}catch(_){}}
  const last=cachedGPS(5*MIN);
  return last?{...last,source:'cache'}:null;
}
function transitPlace(state,gps=null){const fallback=fallbackPlace(state);return fallback?(gps&&has(PLACES,gps.key)?PLACES[gps.key]:fallback):null;}
function gpsLabel(gps){return !gps?'По времени':gps.source==='cache'?'GPS · кеш':gps.approx?'GPS ≈':'GPS';}
async function resolveTransit(state,now,force=false){
  if(!fallbackPlace(state))return null;
  const gps=await locateStop(force),place=transitPlace(state,gps);
  const data=await getTransit(place,getNow(),force);
  return {...data,gps};
}
function timetable(place,d) { const type=[0,6].includes(d.getUTCDay())?"we":"wd",key=place.key+":"+type,base=+midnight(d);if(!tramMemo.has(key))tramMemo.set(key,TRAM_SCHED[place.key][type].split(",").map(s=>{const [m,route]=s.split(":");return {offset:Number(m)*MIN,route};}));return tramMemo.get(key).map(x=>({at:base+x.offset,route:x.route,live:false})); }
function parseLive(text,place,now) { let stop=""; const rows=[], seen=new Set(); for(const line of text.split(/\r?\n/)) { const [type,value,direction,seconds]=line.trim().split(",").map(clean); if(type==="stop")stop=value;
  if(stop!==place.stop||type!=="tram"||!["7","14"].includes(value)||direction!==place.direction||!/^\d+$/.test(seconds||""))continue;
  const sec=Number(seconds);if(sec>100800)continue;
  let at=+midnight(now)+sec*1000;
  // Only wrap genuine overnight predictions, not departures that just passed.
  if(now.getUTCHours()>=21 && sec<3*3600)at+=DAY;
  const key=`${value}:${at}`;
  if(at>=+now && at<=+now+180*MIN&&!seen.has(key)){seen.add(key);rows.push({at,route:value,live:true});}
} return rows.sort((a,b)=>a.at-b.at); }
function nextTrams(place,now,live) {
  const bestLive={},bestPlan={},ts=+now,limit=ts+180*MIN;
  for(const x of list(live))if(x&&["7","14"].includes(x.route)&&Number.isFinite(x.at)&&x.at>=ts&&x.at<=limit&&(!bestLive[x.route]||x.at<bestLive[x.route].at))bestLive[x.route]=x;
  if(!bestLive["7"]||!bestLive["14"])for(const i of [-1,0,1])for(const x of timetable(place,plusDays(now,i)))if(x.at>=ts&&(!bestPlan[x.route]||x.at<bestPlan[x.route].at))bestPlan[x.route]=x;
  return ["7","14"].map(route=>bestLive[route]||bestPlan[route]||{route,at:null,live:false});
}
async function getTransit(place,now,force=false) { if(!place)return null;
 const file='school_lite_live_'+place.stop+'.json',cache=readLocal(file),age=Date.now()-cache?.ts;
 const future=rows=>list(rows).filter(x=>x&&Number.isFinite(x.at)&&x.at>=+now&&x.at<=+now+180*MIN);
 if(!force&&age>=0&&age<45000){const rows=future(cache.rows);return {place,rows,source:rows.length?'live':'plan'};}
 try{const req=new Request('https://www.stops.lt/rigaapp/read.php?stopid='+place.stop+'&time='+Date.now());req.timeoutInterval=5;
  const rows=parseLive(await req.loadString(),place,getNow());saveLocal(file,{ts:Date.now(),rows});return {place,rows,source:rows.length?'live':'plan'};
 }catch(_){const rows=age>=0&&age<120000?future(cache.rows):[];return {place,rows,source:rows.length?'cache':'plan'};}
}
function weatherIcon(code,day) { if(!Number.isFinite(code))return "thermometer";if(code===0)return day?"sun.max.fill":"moon.stars.fill";if(code<=2)return day?"cloud.sun.fill":"cloud.moon.fill";if(code===3)return "cloud.fill";if(code===45||code===48)return "cloud.fog.fill";if(code>=95)return "cloud.bolt.rain.fill";if((code>=71&&code<=77)||code===85||code===86)return "cloud.snow.fill";return "cloud.rain.fill"; }
function temp(v) { return Number.isFinite(v)?`${v>=0?"+":""}${Math.round(v)}°`:"—"; }
async function getWeather(force=false) { const file="school_lite_weather_v2.json", cache=readLocal(file), age=Date.now()-cache?.ts;
  if(!force&&Number.isFinite(cache?.data?.t)&&age>=0&&age<15*MIN)return {...cache.data,stale:false};
  try { const req=new Request("https://api.open-meteo.com/v1/forecast?latitude="+encodeURIComponent(FLOW_PROFILE.weatherLat)+"&longitude="+encodeURIComponent(FLOW_PROFILE.weatherLon)+"&current=temperature_2m,apparent_temperature,weather_code,is_day&daily=sunrise,sunset&forecast_days=2&timezone=Europe%2FRiga"); req.timeoutInterval=5; const response=await req.loadJSON(), x=response.current; if(!Number.isFinite(x?.temperature_2m))throw new Error("weather"); const data={t:x.temperature_2m,feels:x.apparent_temperature,code:x.weather_code,day:x.is_day,sun:list(response.daily?.time).map((date,i)=>({date,rise:response.daily.sunrise?.[i],set:response.daily.sunset?.[i]}))};saveLocal(file,{ts:Date.now(),data});return data; } catch (_) { return Number.isFinite(cache?.data?.t)&&age>=0&&age<180*MIN?{...cache.data,stale:true}:null; }
}
// Compact Liquid Glass UI: no nested, tall panels in the medium family.
const C={white:'#F8FAFF',muted:'#DCE6F3',soft:'#BCCBDD',blue:'#A5D1FF',pink:'#FFB9DF',green:'#98F0C3',yellow:'#FFE1A0',orange:'#FFD08D',red:'#FF9BA5',panel:'#FFFFFF'};
function text(p,v,size=12,color=C.white,weight='regular'){const t=p.addText(String(v));t.font=weight==='bold'?Font.boldSystemFont(size):weight==='medium'?Font.mediumSystemFont(size):Font.systemFont(size);t.textColor=new Color(color);t.lineLimit=1;t.minimumScaleFactor=.72;return t;}
function col(p){const s=p.addStack();s.layoutVertically();s.spacing=0;return s;}
function row(p){const s=p.addStack();s.layoutHorizontally();s.centerAlignContent();s.spacing=0;return s;}
function panel(p,width,padding=7,accent=null){const s=col(p);s.size=new Size(width,0);s.cornerRadius=13;s.backgroundColor=new Color(accent||'#FFFFFF',accent ? .14 : .11);s.borderColor=new Color('#FFFFFF',.18);s.borderWidth=.6;s.setPadding(padding,padding,padding,padding);return s;}
function symbol(p,name,size,color){try{const sf=SFSymbol.named(name);const im=p.addImage(sf.image);im.imageSize=new Size(size,size);im.tintColor=new Color(color);return im;}catch(_){return null;}}
function clamp(v){return Math.max(0,Math.min(1,Number(v)||0));}
function progress(p,value,color,width,height=3){try{const ctx=new DrawContext();ctx.size=new Size(width,height);ctx.opaque=false;ctx.respectScreenScale=true;ctx.setFillColor(new Color('#FFFFFF',.18));const track=new Path();track.addRoundedRect(new Rect(0,0,width,height),height/2,height/2);ctx.addPath(track);ctx.fillPath();const f=Math.round(width*clamp(value));if(f>0){ctx.setFillColor(new Color(color));const fill=new Path();fill.addRoundedRect(new Rect(0,0,f,height),Math.min(f/2,height/2),Math.min(f/2,height/2));ctx.addPath(fill);ctx.fillPath();}const im=p.addImage(ctx.getImage());im.imageSize=new Size(width,height);}catch(_){const s=row(p);s.size=new Size(width,height);s.backgroundColor=new Color(color,.25);}}
function refreshButton(p,family){if(family.startsWith('accessory'))return;if(typeof p.addButton==='function'){try{p.addButton('↻',{id:'refresh'});return;}catch(_){}}if(typeof p.addRefreshButton==='function'){try{p.addRefreshButton('↻');return;}catch(_){}}text(p,'авто',8,C.soft);}
function actionURL(params){const url=URLScheme.forRunningScript();return url+(url.includes('?')?'&':'?')+Object.entries(params).map(([k,v])=>encodeURIComponent(k)+'='+encodeURIComponent(v)).join('&');}
function stateTitle(s){return {now:'Урок',break:'Перемена',before:'До уроков',after:'Уроки окончены',off:'Нет уроков'}[s.kind];}
function currentLabel(s){return s.current?subject(s.current.subj):stateTitle(s);}
function nextLabel(s,now){return s.upcoming?((ymd(s.upcoming.start)===ymd(now)?'':SHORT_DAYS[s.upcoming.start.getUTCDay()]+' ')+hm(s.upcoming.start)):'—';}
function nextText(s,now){return s.upcoming?`${nextLabel(s,now)} · ${subject(s.upcoming.subj)}`:'Нет уроков';}
function dayEnd(s,now){return s.last?`Конец в ${hm(s.last.end)}`:'Сегодня нет уроков';}
function greeting(s){return {now:'На уроках',break:'Перемена',before:'Доброе утро',after:'Пора домой',off:'Свободный день'}[s.kind];}
function lessonFraction(s,now){return s.current?clamp((+now-+s.current.start)/(+s.current.end-+s.current.start)):0;}
function schoolFraction(s,now){return s.first&&s.last?clamp((+now-+s.first.start)/(+s.last.end-+s.first.start)):0;}
// Schedule dates use Riga wall-clock fields. Convert to an actual instant for WidgetDate.
function realDate(wall){let x=+wall;for(let i=0;i<4;i++){const delta=+wall-+getNow(new Date(x));if(Math.abs(delta)<1000)break;x+=delta;}return new Date(x);}
function timer(p,at,now,size,color){if(at==null)return text(p,'—',size,color,'bold');const date=realDate(new Date(at));if(+date<=Date.now()||typeof p.addDate!=='function')return text(p,duration(minutes(now,at)),size,color,'bold');const d=p.addDate(date);d.applyTimerStyle();d.font=Font.boldSystemFont(size);d.textColor=new Color(color);d.lineLimit=1;d.minimumScaleFactor=.7;return d;}
function dimensions(family){let sw=390;try{const s=Device.screenSize();sw=Math.min(s.width,s.height);}catch(_){}const sizes={320:292,360:310,375:329,390:338,393:338,402:344,414:360,428:364,430:364,440:376};const width=sizes[sw]|| (sw>=768?340:Math.min(338,Math.max(292,sw-54)));return {width:family==='small'?Math.floor((width-16)/2):width,big:family==='large'||family==='extraLarge'};}
function header(w,me,wx,now,family,big){const h=row(w);const left=col(h);text(left,'SCHOOL FLOW',big?15:10,C.white,'bold');text(left,`${greeting(me)} · ${hm(now)}${wx?.stale?'*':''}`,big?12:9,C.muted);h.addSpacer();if(wx){symbol(h,weatherIcon(wx.code,wx.day),big?22:17,C.yellow);h.addSpacer(3);}text(h,wx?temp(wx.t)+(wx.stale?'*':''):'—°',big?22:19,C.white,'bold');h.addSpacer(5);refreshButton(h,family);}
function classCard(parent,s,now,other,width,big){const accent=other?C.pink:C.blue;const p=panel(parent,width,big?10:7,accent);const h=row(p);text(h,other?('♥ 9B · '+FLOW_PROFILE.otherName):'9C · Ты',big?12:10,accent,'bold');h.addSpacer();if(s.current)text(h,`${s.current.n} урок`,big?11:9,C.muted);p.addSpacer(3);text(p,currentLabel(s),big?20:14,C.white,'bold');p.addSpacer(2);text(p,s.current?`${hm(s.current.start)}–${hm(s.current.end)} · ${room(s.current.room)||'—'}`:s.next?nextText(s,now):dayEnd(s,now),big?12:9,C.muted);p.addSpacer(4);if(s.current){progress(p,lessonFraction(s,now),accent,width-(big?20:14),big?5:3);p.addSpacer(3);}const h2=row(p);if(s.current||s.next){text(h2,s.current?'До звонка':'До урока',big?11:9,C.muted);h2.addSpacer(3);timer(h2,s.current?.end||s.next?.start,now,big?14:11,accent);}else text(h2,s.upcoming?nextText(s,now):'—',big?11:9,accent);}
function classPair(w,me,other,now,inner,big){const r=row(w);const width=Math.floor((inner-6)/2);classCard(r,me,now,false,width,big);r.addSpacer(6);classCard(r,other,now,true,width,big);}
function urgency(m){return m<=1?C.red:m<=5?C.yellow:m<=12?C.green:C.white;}
function tramPair(w,tr,now,inner,big){const h=row(w);symbol(h,'tram.fill',big?15:11,C.green);h.addSpacer(4);text(h,`${tr.place.name} → ${tr.place.toward}`,big?13:10,C.muted,'medium');h.addSpacer();text(h,gpsLabel(tr.gps),big?10:8,tr.gps?C.green:C.muted);w.addSpacer(4);const r=row(w);const width=Math.floor((inner-6)/2);const entries=nextTrams(tr.place,now,tr.rows);const earliest=Math.min(...entries.filter(t=>t.at!=null).map(t=>t.at));for(const [i,t] of entries.entries()){if(i)r.addSpacer(6);const p=panel(r,width,big?12:5,t.route==='7'?C.green:C.blue);const h=row(p);text(h,`№ ${t.route}`,big?15:11,t.route==='7'?C.green:C.blue,'bold');h.addSpacer();text(h,t.live?(tr.source==='cache'?'кэш':'live'):'план*',big?11:9,tr.source==='cache'?C.yellow:C.muted);p.addSpacer(2);const mins=t.at==null?Infinity:minutes(now,t.at),color=urgency(mins);const time=row(p);timer(time,t.at,now,big?32:19,color);p.addSpacer(2);const detail=row(p);text(detail,t.at==null?'Нет рейса':`${ymd(new Date(t.at))!==ymd(now)?'завтра ':''}${hm(new Date(t.at))}`,big?13:10,C.muted,'medium');detail.addSpacer();if(t.at!=null&&t.at===earliest)text(detail,'ближайший',big?10:8,C.green,'medium');p.addSpacer(2);progress(p,t.at==null?0:1-clamp(mins/20),color,width-(big?24:10),3);}}
function footerSchool(w,me,now,inner,big){const r=row(w);const a=col(r);a.size=new Size(Math.floor(inner*.56),0);text(a,'Следующий урок',big?11:8,C.muted);text(a,nextText(me,now),big?13:10,C.blue,'bold');r.addSpacer(5);const b=col(r);text(b,me.last?`До конца · ${hm(me.last?.end||now)}`:'Сегодня нет уроков',big?11:8,C.muted);if(me.last&&me.last.end>now)timer(b,me.last.end,now,big?18:13,C.green);else text(b,'—',big?14:11,C.green,'bold');}
function footerTravel(w,me,other,now,big){const a=row(w);text(a,'9C',big?12:9,C.blue,'bold');a.addSpacer(4);text(a,me.kind==='after'?`Конец ${hm(me.last?.end||now)} · ${nextText(me,now)}`:`${nextText(me,now)} · конец ${hm(me.last?.end||now)}`,big?12:9,C.white);const b=row(w);text(b,'♥ 9B',big?12:9,C.pink,'bold');b.addSpacer(4);text(b,other.current?currentLabel(other):nextText(other,now),big?12:9,C.white);}
function smallLayout(w,me,other,now,wx,tr,family,inner){header(w,me,wx,now,family,false);w.addSpacer(4);if(tr){text(w,`${tr.place.short} → ${tr.place.toward}`,9,C.muted);for(const t of nextTrams(tr.place,now,tr.rows)){const r=row(w);text(r,`№${t.route}`,11,C.blue,'bold');r.addSpacer(5);timer(r,t.at,now,14,urgency(t.at==null?Infinity:minutes(now,t.at)));r.addSpacer();text(r,t.live?'live':'план*',8,C.muted);}w.addSpacer(4);}text(w,`9C · ${currentLabel(me)}`,11,C.blue,'bold');text(w,`Далее ${nextText(me,now)}`,9,C.muted);text(w,`♥ 9B · ${currentLabel(other)}`,10,C.pink,'bold');text(w,dayEnd(me,now),9,C.green);}
function solarTime(value){return typeof value==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)?Date.parse(value.replace(/Z$/, "")+"Z"):NaN;}
function daylightBand(now,wx){
  const h=now.getUTCHours()+now.getUTCMinutes()/60;
  const solar=list(wx?.sun).find(x=>x?.date===ymd(now));
  const rise=solarTime(solar?.rise),set=solarTime(solar?.set);
  if(Number.isFinite(rise)&&Number.isFinite(set)&&rise<set){
    if(+now>=rise-35*MIN&&+now<rise+35*MIN)return "dawn";
    if(+now>=set-35*MIN&&+now<set+35*MIN)return "sunset";
    if(+now>=rise&&+now<set)return h<12?"morning":"day";
    return h<5?"deepnight":+now<rise?"night":+now<set+90*MIN?"evening":"night";
  }
  if(wx&&!wx.stale&&wx.day===0)return h<5?"deepnight":"night";
  if(wx&&!wx.stale&&wx.day===1)return h<12?"morning":"day";
  return h<5?"deepnight":h<7?"dawn":h<12?"morning":h<17?"day":h<20?"sunset":h<22?"evening":"night";
}
function weatherTheme(now,wx){
  const band=daylightBand(now,wx);
  const code=Number(wx?.code);
  const isStorm=code>=95;
  const isSnow=(code>=71&&code<=77)||code===85||code===86;
  const isFog=code===45||code===48;
  const isRain=[51,53,55,56,57,61,63,65,66,67,80,81,82].includes(code);
  const isCloudy=code===3;
  const isPartly=code===1||code===2;
  const daylight=["day","morning","dawn","sunset"].includes(band);
  if(isStorm)return {colors:daylight?["#26334C","#394660","#59455F"]:["#0A1020","#1C2740","#43324F"], locations:[0,0.62,1]};
  if(isSnow)return {colors:band==="day"||band==="morning"?["#CFE5F7","#A7C7E7","#7CA5D6"]:["#122139","#304D73","#6E8DB9"], locations:[0,0.55,1]};
  if(isRain)return {colors:band==="day"||band==="morning"?["#425F7B","#2E4763","#16253B"]:["#101A2B","#20344D","#34516F"], locations:[0,0.52,1]};
  if(isFog)return {colors:daylight?["#677B8D","#49586A","#2C3746"]:["#172432","#303E50","#445568"], locations:[0,0.58,1]};
  if(isCloudy)return band==="sunset"?{colors:["#4C4C69","#6C607A","#28364C"], locations:[0,0.5,1]}:{colors:daylight?["#45556B","#34465D","#202C3E"]:["#142032","#25374B","#34465D"], locations:[0,0.55,1]};
  if(isPartly)return ({
    deepnight:{colors:["#0B1630","#173156","#274A76"], locations:[0,0.6,1]},
    dawn:{colors:["#413061","#F39A6B","#85BCE9"], locations:[0,0.46,1]},
    morning:{colors:["#5B89C7","#83B7F1","#CFE7FF"], locations:[0,0.56,1]},
    day:{colors:["#4D81D0","#6DA3F7","#BFE1FF"], locations:[0,0.58,1]},
    sunset:{colors:["#6B4C89","#E48A6E","#F4C28E"], locations:[0,0.5,1]},
    evening:{colors:["#12244F","#355A89","#F0A15F"], locations:[0,0.66,1]},
    night:{colors:["#09142D","#1B3662","#375F8F"], locations:[0,0.62,1]}
  })[band];
  return ({
    deepnight:{colors:["#060B1E","#0E1F41","#1B3769"], locations:[0,0.6,1]},
    dawn:{colors:["#2E2456","#D7776A","#F4C98D"], locations:[0,0.44,1]},
    morning:{colors:["#3E7BCB","#73B0F2","#CBE6FF"], locations:[0,0.52,1]},
    day:{colors:["#2F6FD6","#67B0FF","#D4EEFF"], locations:[0,0.56,1]},
    sunset:{colors:["#5C3579","#D46E59","#F1B272"], locations:[0,0.5,1]},
    evening:{colors:["#101F4B","#2A4D78","#D68552"], locations:[0,0.64,1]},
    night:{colors:["#081229","#132C53","#214672"], locations:[0,0.62,1]}
  })[band];
}
function readableColor(hex){const rgb=hex.slice(1).match(/../g).map(x=>parseInt(x,16));const max=Math.max(...rgb);const scale=Math.min(1,94/max);return "#"+rgb.map(x=>Math.round(x*scale).toString(16).padStart(2,"0")).join("");}
// Paint subtle weather artwork locally; no photos, downloads or animated image assets.
function skyArtwork(now,wx,family){const d=new DrawContext();const W=600,H=family==='large'||family==='extraLarge'?620:family==='small'?600:286;d.size=new Size(W,H);d.opaque=true;d.respectScreenScale=false;const theme=weatherTheme(now,wx),rgb=theme.colors.map(c=>readableColor(c).slice(1).match(/../g).map(v=>parseInt(v,16)));function rect(x,y,w,h,c,a=1){d.setFillColor(new Color(c,a));d.fillRect(new Rect(x,y,w,h));}function ellipse(x,y,w,h,c,a=1){d.setFillColor(new Color(c,a));d.fillEllipse(new Rect(x,y,w,h));}function hex(arr){return '#'+arr.map(v=>Math.round(v).toString(16).padStart(2,'0')).join('');}for(let y=0;y<H;y+=3){const t=y/H,i=t<theme.locations[1]?0:1,f=clamp((t-theme.locations[i])/(theme.locations[i+1]-theme.locations[i]));rect(0,y,W,3,hex(rgb[i].map((v,j)=>v+(rgb[i+1][j]-v)*f)));}const band=daylightBand(now,wx),night=['night','deepnight','evening'].includes(band),code=Number(wx?.code),snow=(code>=71&&code<=77)||code===85||code===86,rain=[51,53,55,56,57,61,63,65,66,67,80,81,82].includes(code)||code>=95,fog=code===45||code===48,cloud=code>=1&&code<=3;let seed=117;const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};if(!rain&&!snow&&!fog&&code!==3){if(night){for(let i=0;i<38;i++){const x=random()*W,y=random()*H,r=.9+random()*1.7;ellipse(x,y,r,r,'#E6F2FF',.17+random()*.32);}ellipse(W-94,17,51,51,'#E2EDFF',.30);ellipse(W-80,10,49,49,hex(rgb[0]),1);}else{const y=band==='dawn'||band==='sunset'?H-94:12;for(let i=4;i>=1;i--)ellipse(W-132-i*10,y-i*10,86+i*20,86+i*20,'#FFD4A0',.035);ellipse(W-132,y,86,86,'#FFE0A6',.22);}}if(cloud||fog){for(let i=0;i<5;i++){const x=random()*W-65,y=random()*H;ellipse(x,y,160,29,fog?'#E1EBF4':'#D0E0F7',.09);ellipse(x+33,y-12,80,36,'#E1EBF4',.07);}}if(rain){for(let i=0;i<70;i++){const x=random()*W,y=random()*H;d.setStrokeColor(new Color('#A9D7FF',.12+random()*.18));d.setLineWidth(1.2);const p=new Path();p.move(new Point(x,y));p.addLine(new Point(x-4,y+11));d.addPath(p);d.strokePath();}}if(snow){for(let i=0;i<78;i++){const x=random()*W,y=random()*H,r=1.5+random()*3.5;ellipse(x,y,r,r,'#F1F8FF',.18+random()*.35);}}if(code>=95){const p=new Path();p.move(new Point(W-58,14));p.addLine(new Point(W-85,69));p.addLine(new Point(W-60,61));p.addLine(new Point(W-96,122));d.addPath(p);d.setStrokeColor(new Color('#E0C8FF',.35));d.setLineWidth(2);d.strokePath();}return d.getImage();}
function applyWidgetBackground(w,now,wx,family){
 const theme=weatherTheme(now,wx),g=new LinearGradient();g.colors=theme.colors.map(x=>new Color(readableColor(x)));g.locations=theme.locations;g.startPoint=new Point(0,0);g.endPoint=new Point(1,1);w.backgroundGradient=g;
 const size=family==='large'||family==='extraLarge'?'large':family==='small'?'small':'medium',key='art1:'+daylightBand(now,wx)+':'+String(wx?.code??'none')+':'+theme.colors.join(',');
 try{const img=localFile('life_sky_'+size+'.png'),meta=localFile('life_sky_'+size+'.json');if(meta.fm.fileExists(meta.path)&&meta.fm.readString(meta.path)===key&&img.fm.fileExists(img.path)){try{w.backgroundImage=img.fm.readImage(img.path);return;}catch(_){}}
 const picture=skyArtwork(now,wx,family);w.backgroundImage=picture;try{if(meta.fm.fileExists(meta.path))meta.fm.remove(meta.path);img.fm.writeImage(img.path,picture);meta.fm.writeString(meta.path,key);}catch(_){}
 }catch(e){console.warn('Weather artwork: '+e);}
}
function makeWidget(now,wx,transit,family){const me=lessonState(now,'9c'),other=lessonState(now,'9b'),w=new ListWidget(),{width,big}=dimensions(family),pad=big?14:8,inner=width-2*pad;w.setPadding(pad,pad,pad,pad);w.spacing=0;w.url=actionURL({view:'auto'});const expected=transitPlace(me,transit?.gps);if(!expected)transit=null;else if(transit?.place?.key!==expected.key)transit={place:expected,rows:[],gps:transit?.gps||null};
if(family.startsWith('accessory')){text(w,`9C · ${currentLabel(me)} · ${wx?temp(wx.t):'—°'}`,11,C.white,'bold');if(family==='accessoryRectangular')text(w,`9B · ${currentLabel(other)}`,10,C.pink);}
else{applyWidgetBackground(w,now,wx,family);if(family==='small')smallLayout(w,me,other,now,wx,transit,family,inner);else{header(w,me,wx,now,family,big);w.addSpacer(big?12:5);if(transit){tramPair(w,transit,now,inner,big);w.addSpacer(big?14:5);footerTravel(w,me,other,now,big);if(big){w.addSpacer(12);classPair(w,me,other,now,inner,big);}}else{classPair(w,me,other,now,inner,big);w.addSpacer(big?14:6);footerSchool(w,me,now,inner,big);if(big&&me.last){w.addSpacer(8);progress(w,schoolFraction(me,now),C.green,inner,5);}}w.addSpacer();if(big){const foot=row(w);text(foot,`обн. ${hm(now)}${wx?.stale?' · погода*':''}`,8,C.muted);foot.addSpacer();text(foot,transit?'Расписание трамваев ›':'Расписание 9C / 9B ›',8,C.muted);}}}
w.refreshAfterDate=new Date(Math.floor(Date.now()/MIN)*MIN+MIN);return w;}
// Detail screens open through Scriptable URLs. No external account or location required.
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const FULL_DAYS=["Воскресенье","Понедельник","Вторник","Среда","Четверг","Пятница","Суббота"];
function dateText(d){return `${pad(d.getUTCDate())}.${pad(d.getUTCMonth()+1)}`;}
async function presentDetails(title,subtitle,body,accent=C.blue){
  const html=`<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="color-scheme" content="dark"><style>
  :root{color-scheme:dark;--a:${accent}}*{box-sizing:border-box}body{margin:0;padding:24px 18px 40px;background:#101522;color:#f3f6fc;font:16px -apple-system,BlinkMacSystemFont,sans-serif}h1{font-size:30px;margin:6px 0}h2{font-size:19px;margin:0 0 12px}.sub{color:#9aaac2;font-size:13px;line-height:1.5}.eyebrow{font-size:11px;font-weight:700;letter-spacing:2px;color:var(--a)}section{background:#1b2738;border:1px solid #29374a;border-radius:16px;padding:14px;margin:14px 0}.item{display:flex;align-items:center;gap:12px;padding:12px 0;border-top:1px solid #314055}.item:first-of-type{border-top:0}.num{font-variant-numeric:tabular-nums;color:var(--a);min-width:42px;font-weight:700}.name{flex:1;min-width:0;font-weight:600}.muted{color:#9aaac2;font-size:12px;margin-top:4px}.active{background:#29405a;border-radius:10px;padding:12px;border-top:0}.tag{font-size:11px;color:#7ce6b1;font-weight:700}.done{opacity:.55}.tabs{display:flex;gap:7px;overflow-x:auto;margin:18px 0 6px;padding:2px 0 5px}button{border:1px solid #33445b;background:#202d40;color:#f3f6fc;padding:10px 12px;border-radius:11px;white-space:nowrap;font:600 13px -apple-system}button[aria-selected=true]{background:var(--a);color:#101522;border-color:var(--a)}[hidden]{display:none!important}.times{display:flex;flex-wrap:wrap;gap:7px}.time{background:#27384e;padding:8px 10px;border-radius:8px;font-variant-numeric:tabular-nums}.next{background:var(--a);color:#101522;font-weight:700}.hour{color:var(--a);font-size:13px;font-weight:700;margin:14px 0 7px}.foot{margin-top:16px;color:#9aaac2;font-size:12px;line-height:1.5}
  </style></head><body><div class="eyebrow">LIFE FLOW / 2.0</div><h1>${esc(title)}</h1><div class="sub">${esc(subtitle)}</div>${body}<script>function selectTab(group,index){document.querySelectorAll('[data-group="'+group+'"]').forEach(el=>{if(el.tagName==='BUTTON')el.setAttribute('aria-selected',String(el.dataset.index===String(index)));else el.hidden=el.dataset.index!==String(index)})}</script></body></html>`;
  const view=new WebView();await view.loadHTML(html);await view.present(true);
}
function tabs(group,labels,active){return `<div class="tabs">${labels.map((label,i)=>`<button data-group="${group}" data-index="${i}" aria-selected="${i===active}" onclick="selectTab('${group}',${i})">${esc(label)}</button>`).join("")}</div>`;}
function tabPanel(group,i,active,body){return `<section data-group="${group}" data-index="${i}" ${i===active?"":"hidden"}>${body}</section>`;}
function classDayBody(cls,d,now){
  const lessons=daySchedule(d,cls);
  const rows=lessons.map(l=>{
    const current=l.start<=now&&now<l.end,done=l.end<=now;
    return `<div class="item ${current?"active":done?"done":""}"><div class="num">${esc(l.n)}<div class="muted">${hm(l.start)}</div></div><div class="name">${esc(l.subj)}<div class="muted">${hm(l.start)}–${hm(l.end)} · ${esc(room(l.room)||"Кабинет не указан")}</div></div>${current?'<span class="tag">СЕЙЧАС</span>':""}</div>`;
  }).join("");
  return `<h2 style="color:${cls==="9b"?C.pink:C.blue}">${cls==="9b"?("9B · "+FLOW_PROFILE.otherName):"9C · Мой класс"}</h2>${rows||'<div class="sub">Уроков нет</div>'}${lessons.length?`<div class="foot">Конец занятий: ${hm(lessons[lessons.length-1].end)}</div>`:""}`;
}
async function classDetails(cls,now){
  const days=Array.from({length:7},(_,i)=>plusDays(midnight(now),i));
  const classes=cls==="both"?["9c","9b"]:[cls];
  const body=tabs("day",days.map((d,i)=>i===0?"Сегодня":i===1?"Завтра":`${SHORT_DAYS[d.getUTCDay()]} ${dateText(d)}`),0)+days.map((d,i)=>tabPanel("day",i,0,`<div class="sub" style="margin-bottom:14px">${FULL_DAYS[d.getUTCDay()]} · ${dateText(d)}</div>`+classes.map(c=>classDayBody(c,d,now)).join('<hr style="border:0;border-top:1px solid #314055;margin:22px 0">'))).join("");
  await presentDetails(cls==="both"?"9C и 9B":cls==="9b"?("9B · "+FLOW_PROFILE.otherName):"9C · Мой класс","Расписание на ближайшие 7 дней · время Риги",body);
}
function departuresForDay(place,route,day,now){
  // Services after 24:00 belong to the following calendar date.
  return [-1,0].flatMap(i=>timetable(place,plusDays(day,i))).filter(t=>t.route===route&&ymd(new Date(t.at))===ymd(day)).sort((a,b)=>a.at-b.at);
}
function routeDayBody(place,route,d,now){
  const rows=departuresForDay(place,route,d,now),hours={};
  rows.forEach(t=>{const h=hm(new Date(t.at)).slice(0,2);(hours[h]??=[]).push(t);});
  const first=rows.find(t=>t.at>=+now);
  const schedule=Object.keys(hours).sort().map(h=>`<div class="hour">${h}:00</div><div class="times">${hours[h].map(t=>`<span class="time ${t.at<+now?"done":t===first?"next":""}">${hm(new Date(t.at))}</span>`).join("")}</div>`).join("");
  return `<h2 style="color:${route==="7"?C.green:C.blue}">Трамвай №${route} · ${dateText(d)}</h2>${schedule||'<div class="sub">Рейсов нет</div>'}`;
}
async function tramDetails(route,place,now,source=""){
  const data=await getTransit(place,now,true);now=getNow();
  const routes=route==="both"?["7","14"]:[route];
  const nearest=nextTrams(place,now,list(data?.rows));
  const upcoming=routes.flatMap(r=>{
    const live=list(data?.rows).filter(t=>t.route===r&&Number.isFinite(t.at)&&t.at>=+now&&t.at<=+now+180*MIN).sort((a,b)=>a.at-b.at);
    const next=nearest.find(t=>t.route===r);
    return live.length?live.slice(0,4):next?.at!=null?[next]:[];
  }).sort((a,b)=>a.at-b.at);
  let body=`<section><h2>Ближайшие трамваи</h2>${upcoming.map(t=>`<div class="item"><div class="num" style="color:${t.route==="7"?C.green:C.blue}">№${esc(t.route)}<div class="muted">${hm(new Date(t.at))}</div></div><div class="name">${esc(duration(minutes(now,t.at)))}<div class="muted">${ymd(new Date(t.at))!==ymd(now)?"Завтра · ":""}${t.live?"Данные транспорта":"По сохранённому расписанию"}</div></div></div>`).join("")||'<div class="sub">Нет данных</div>'}</section>`;
  const days=[midnight(now),plusDays(midnight(now),1)];
  body+=tabs("tramday",["Сегодня","Завтра"],0)+days.map((d,i)=>tabPanel("tramday",i,0,`<div class="sub" style="margin-bottom:14px">Плановые рейсы · ${dateText(d)}</div>`+routes.map(r=>routeDayBody(place,r,d,now)).join('<hr style="border:0;border-top:1px solid #314055;margin:22px 0">'))).join("");
  body+='<div class="foot">Плановое расписание взято из прежней версии и может быть устаревшим. Проверяй фактическое прибытие по данным транспорта.</div>';
  await presentDetails(route==="both"?"Трамваи 7 и 14":`Трамвай №${route}`,`${place.name} → ${place.toward}${source?" · "+source:""} · обновлено ${hm(now)}`,body,C.green);
}
// Evaluate the school state at tap time, not the last widget render.
async function openContext(now=getNow()){
  const state=lessonState(now,"9c");
  if(!fallbackPlace(state)){await classDetails("both",now);return;}
  const gps=await locateStop(true);now=getNow();
  const place=transitPlace(lessonState(now,"9c"),gps);
  if(place)await tramDetails("both",place,now,gpsLabel(gps));
  else await classDetails("both",now);
}
// Life Flow settings are separate from School Flow. No personal coordinates are saved.
const LIFE_FILE='life_flow_settings_v1.json';
const MODES_LIFE={morning:'Доброе утро',school:'Учебный день',travel:'Пора домой',home:'Домашний режим',evening:'Планы на завтра',weekend:'Свободный день',wallet:'Мои деньги',food:'Фотодневник еды',dashboard:'Моя панель',love:'Love Flow',tasks:'Мои задачи',goals:'Копилка',focus:'Focus Flow',assistant:'Life Assistant',music:'Music Flow',recap:'Итоги дня',morningplan:'Умное утро'};
const ICONS_LIFE={morning:'sunrise.fill',school:'book.fill',travel:'tram.fill',home:'house.fill',evening:'moon.stars.fill',weekend:'calendar',wallet:'creditcard.fill',food:'fork.knife',dashboard:'square.grid.2x2.fill',love:'heart.fill',tasks:'checklist',goals:'banknote.fill',focus:'timer',assistant:'sparkles',music:'music.note',recap:'chart.bar.fill',morningplan:'sunrise.fill'};
function lifeSettings(){const s=obj(readLocal(LIFE_FILE));try{if(Keychain.contains('life_flow_pc_token_v1'))s.pcToken=Keychain.get('life_flow_pc_token_v1');}catch(_){}return s;}
function nearestLife(location){const n=nearestStop(location);if(!n)return null;return {...n,near:distanceToStop(location.latitude,location.longitude,PLACES[n.key])<=650&&!n.approx};}
async function lifeGPS(force=false){const file='life_flow_zone_v1.json',cached=readLocal(file),age=Date.now()-cached?.ts,valid=cached&&has(PLACES,cached.key)&&age>=0&&age<5*MIN;if(!force&&valid&&age<60e3)return {...cached,source:'cache'};let t;try{Location.setAccuracyToHundredMeters();const p=await Promise.race([Location.current(),new Promise(r=>{t=Timer.schedule(4,false,()=>r(null));})]);const n=nearestLife(p);if(n){const data={...n,ts:Date.now()};saveLocal(file,data);return {...data,source:'gps'};}}catch(_){}finally{try{t?.invalidate();}catch(_){}}return valid?{...cached,source:'cache'}:null;}
function lifeMode(now,me,gps,forced){if(has(MODES_LIFE,forced))return forced;const h=now.getUTCHours();if(me.kind==='now'||me.kind==='break')return 'school';if(h<5||h>=20)return 'evening';if(me.kind==='off')return 'weekend';if(me.kind==='before')return 'morning';if(me.kind==='after'){if(gps?.near&&gps.key==='malnavas')return 'travel';if(gps?.near&&gps.key==='krasta')return 'home';return h<16?'travel':'home';}return 'home';}
function lifePlace(mode,gps){return mode==='morning'||mode==='travel'?(gps&&has(PLACES,gps.key)?PLACES[gps.key]:mode==='morning'?PLACES.krasta:PLACES.malnavas):null;}
function validDate(s){if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const d=new Date(s+'T00:00:00Z');return Number.isFinite(+d)&&ymd(d)===s;}
function countdowns(now,s){const year=now.getUTCFullYear(),today=midnight(now);const newYear=new Date(Date.UTC(year+1,0,1));const rows=[{name:'Новый год',date:ymd(newYear)}];for(const o of BASE_OVERRIDES){if(o.off&&o.from>=ymd(now))rows.push({name:o.reason||'Каникулы',date:o.from});}if(validDate(s.eventDate))rows.push({name:clean(s.eventName)||'Важная дата',date:s.eventDate});return rows.filter(x=>validDate(x.date)&&x.date>=ymd(today)).map(x=>({...x,days:Math.round((new Date(x.date+'T00:00:00Z')-today)/DAY)})).sort((a,b)=>a.days-b.days);}
function firstTomorrow(now){return daySchedule(plusDays(midnight(now),1),'9c')[0]||null;}
async function lifeEvents(now,s){if(!s.calendar)return {enabled:false,rows:[]};try{const start=realDate(midnight(now)),end=realDate(plusDays(midnight(now),8));const rows=await CalendarEvent.between(start,end);return {enabled:true,rows:list(rows).filter(x=>+x.endDate>Date.now()).sort((a,b)=>+a.startDate-+b.startDate).slice(0,30).map(x=>({title:clean(x.title)||'Событие',start:+x.startDate,end:+x.endDate,allDay:!!x.isAllDay}))};}catch(_){return {enabled:true,error:true,rows:[]};}}
function eventForTomorrow(now,events){const next=plusDays(midnight(now),1),day=ymd(next),start=+realDate(next);return events.rows.filter(e=>ymd(getNow(new Date(e.start)))===day||(+e.start<start&&+e.end>start));}
function validPC(host){const m=String(host||'').trim().match(/^(192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})(?::(\d{1,5}))?$/);return !!m&&m[1].split('.').every(x=>Number(x)<=255)&&(!m[2]||(Number(m[2])>0&&Number(m[2])<=65535));}
const metric=v=>Number.isFinite(v)&&v>=0?Math.round(v):null;
async function lifePC(s){if(!validPC(s.pcHost)||!s.pcToken)return {configured:false};try{const req=new Request('http://'+s.pcHost+(s.pcHost.includes(':')?'':':8765')+'/status');req.headers={'X-Life-Token':s.pcToken};req.timeoutInterval=6;const v=await req.loadJSON();if(!Number.isFinite(v.cpu)||!Number.isFinite(v.ram))throw Error('data');return {configured:true,ok:true,cpu:metric(v.cpu),ram:metric(v.ram),gpu:metric(v.gpu),gpuTemp:Number.isFinite(v.gpu_temp)?Math.round(v.gpu_temp):null,version:v.version||1,activity:obj(v.activity),rx:metric(v.rx_mbps),tx:metric(v.tx_mbps)};}catch(_){return {configured:true,ok:false};}}
function activeDuration(sec){if(!Number.isFinite(sec)||sec<0)return '';const m=Math.floor(sec/60);return m<1?'Меньше минуты':duration(m);}
// Relationship counter uses local private profile.
const LOVE_START=Date.parse(FLOW_PROFILE.loveStart);
function loveElapsed(now){
  const total=Math.max(0,Math.floor((+realDate(now)-LOVE_START)/MIN));
  const days=Math.floor(total/1440),hours=Math.floor(total%1440/60),mins=total%60;
  const noun=days%100>=11&&days%100<=14?'дней':days%10===1?'день':days%10>=2&&days%10<=4?'дня':'дней';
  return {title:FLOW_PROFILE.loveTitle,icon:'heart.fill',color:C.pink,name:`${days} ${noun}`,sub:`${hours} ч ${mins} мин`};
}
function activityInfo(pc,now,settings){
  if(!pc.ok)return loveElapsed(now);
  const a=pc.activity||{}, name=clean(a.name).slice(0,100), elapsed=activeDuration(a.seconds);
  if(a.kind==='game'&&name)return {title:'ИГРА',icon:'gamecontroller.fill',color:C.orange,name,sub:elapsed||'Активная игра'};
  if((a.kind==='music'||a.kind==='media')&&name)return {title:a.kind==='music'?'МУЗЫКА':'МЕДИА',icon:'music.note',color:C.pink,name,sub:clean(a.artist)||'Воспроизводится'};
  if(a.kind==='network')return {title:'ПРИЁМ ДАННЫХ',icon:'arrow.down.circle.fill',color:C.green,name:Number.isFinite(a.rx_mbps)?`${(a.rx_mbps/8).toFixed(1)} МБ/с`:'—',sub:'Активность сети'};
  if(a.kind==='app'&&name)return {title:'ПРИЛОЖЕНИЕ',icon:'macwindow',color:C.blue,name,sub:elapsed||'Активное окно'};
  if(a.kind==='idle')return {title:'ПРОСТОЙ',icon:'moon.fill',color:C.muted,name:elapsed||'Неактивен',sub:`GPU ${pc.gpu==null?'—':pc.gpu+'%'} · RAM ${pc.ram}%`};
  if(pc.version<2)return {title:'SMART ACTIVITY',icon:'arrow.triangle.2.circlepath',color:C.muted,name:'Обнови Bridge',sub:'Нужна версия 2'};
  return {title:'СИСТЕМА',icon:'waveform.path.ecg',color:C.green,name:pc.gpu==null?'ПК в сети':`GPU ${pc.gpu}%`,sub:pc.rx==null?'Нет активного окна':`↓ ${pc.rx} · ↑ ${pc.tx??'—'} Мбит/с`};
}
function phoneBattery(){try{const b=Device.batteryLevel();return Number.isFinite(b)&&b>=0&&b<=1?{level:Math.round(b*100),charging:Device.isCharging()}:null;}catch(_){return null;}}

const MODE_FILE='life_flow_mode_v1.json', FOOD_FILE='life_flow_food_v1.json', BANK_KEY='life_flow_luminor_balance_v1';
const MODE_ORDER=['auto','dashboard','morning','school','travel','home','evening','weekend','wallet','food','love','tasks','goals','focus','assistant','music','recap','morningplan'];
const modeLabel=k=>k==='auto'?'Автоматически':MODES_LIFE[k]||'Автоматически';
function selectedMode(param){const v=readLocal(MODE_FILE)?.mode;return MODE_ORDER.includes(v)?v:MODE_ORDER.includes(param)?param:'auto';}
function persistMode(mode){if(!MODE_ORDER.includes(mode))return;const {fm,path}=localFile(MODE_FILE);fm.writeString(path,JSON.stringify({mode}));}
function nextMode(mode){const i=MODE_ORDER.indexOf(mode);return MODE_ORDER[(i+1)%MODE_ORDER.length];}
async function modeMenu(param){const a=new Alert();a.title='Режим Life Flow';a.message='Сейчас: '+modeLabel(selectedMode(param))+'. Авто возвращает переключение по времени и GPS.';for(const k of MODE_ORDER)a.addAction(modeLabel(k));a.addCancelAction('Отмена');const i=await a.presentSheet();if(i>=0&&i<MODE_ORDER.length)persistMode(MODE_ORDER[i]);}
async function notice(title,message){const a=new Alert();a.title=title;a.message=message;a.addAction('OK');await a.presentAlert();}
function bankRecord(){try{if(Keychain.contains(BANK_KEY)){const b=JSON.parse(Keychain.get(BANK_KEY));if(Number.isFinite(b.amount)&&Number.isFinite(b.ts))return b;}}catch(_){}return null;}
function parseBalance(raw){const v=String(raw).trim().replace(/\s/g,'').replace(',','.');return /^-?\d{1,9}(\.\d{1,2})?$/.test(v)&&Number.isFinite(Number(v))?Number(v):null;}
function eur(v){return v.toFixed(2).replace('.',',')+' €';}
function bankStamp(b){return b?dateText(getNow(new Date(b.ts)))+' '+hm(getNow(new Date(b.ts))):'';}

const SB_URL='https://flow-bank-bridge.onrender.com/sandbox/balance';
const SB_TOKEN='life_flow_sandbox_token_v1', SB_CACHE='life_flow_sandbox_cache_v1';
let sandboxView=null;
function sbKey(k){try{return Keychain.contains(k)?Keychain.get(k):'';}catch(_){return '';}}
function sbRemove(k){if(Keychain.contains(k))Keychain.remove(k);}
function validSandboxToken(t){return typeof t==='string'&&/^[\x21-\x7e]{32,512}$/.test(t);}
function validateSandboxBalance(v){
 if(!v||v.status!=='ok'||v.mode!=='sandbox'||v.mock_connected!==true||v.bank_connected!==false||v.currency!=='EUR'||v.balance_type!=='ITAV'||typeof v.amount!=='string'||! /^-?\d{1,9}(\.\d{1,2})?$/.test(v.amount))return null;
 const amount=Number(v.amount),ts=Date.parse(v.updated_at);
 return Number.isFinite(amount)&&Number.isFinite(ts)&&ts<=Date.now()+MIN?{amount,ts}:null;
}
function sandboxCached(){try{const v=JSON.parse(sbKey(SB_CACHE)||'null');return v&&Number.isFinite(v.amount)&&Number.isFinite(v.ts)&&Number.isFinite(v.checked)?v:null;}catch(_){return null;}}
async function sandboxRefresh(force=false){
 const token=sbKey(SB_TOKEN);if(!validSandboxToken(token))return null;
 const cache=sandboxCached(),age=Date.now()-Number(cache?.checked);
 if(!force&&cache&&age>=0&&age<MIN)return {...cache,ok:true};
 const fallback=cache?{...cache,ok:false}:{ok:false};
 try{
  const req=new Request(SB_URL);
  req.headers={Authorization:'Basic '+Data.fromString('flow:'+token).toBase64String(),Accept:'application/json'};
  req.allowInsecureRequest=false;req.onRedirect=()=>null;req.timeoutInterval=config.runsInWidget?8:25;
  const raw=await req.loadJSON(),status=req.response?.statusCode;
  if(status===401)return {...fallback,error:'Неверный тестовый токен'};
  if(status===409)return {...fallback,error:'Тестовая сессия истекла'};
  if(status!==200)return {...fallback,error:'Сервер недоступен'};
  const v=validateSandboxBalance(raw);if(!v)return {...fallback,error:'Некорректный ответ Sandbox'};
  const result={...v,checked:Date.now()};Keychain.set(SB_CACHE,JSON.stringify(result));return {...result,ok:true};
 }catch(_){return {...fallback,error:'Нет связи с Sandbox'};}
}
async function sandboxMenu(){
 const t=sbKey(SB_TOKEN),a=new Alert();a.title='Flow Bank · SANDBOX';
 a.message='Только виртуальные деньги. Используй отдельный BRIDGE_TOKEN тестового сервера Render; не вводи данные реального банка, PIN, Smart-ID или PEM. Автообновляемые скрипты не предназначены для ключей настоящих счетов.';
 a.addAction(t?'Заменить тестовый токен':'Подключить тестовый баланс');
 a.addAction('Обновить тестовый баланс');a.addAction('Открыть тестовую авторизацию');a.addDestructiveAction('Отключить Sandbox');a.addCancelAction('Закрыть');
 const i=await a.presentSheet();
 if(i===0){const x=new Alert();x.title='Sandbox · BRIDGE_TOKEN';x.message='Только токен тестового Bank Bridge на Render.';x.addSecureTextField('Тестовый токен','');x.addAction('Сохранить');x.addCancelAction('Отмена');if(await x.presentAlert()!==0)return;const v=clean(x.textFieldValue(0));if(!validSandboxToken(v)){await notice('Проверь токен','Нужно не менее 32 ASCII-символов без пробелов.');return;}Keychain.set(SB_TOKEN,v);sbRemove(SB_CACHE);const b=await sandboxRefresh(true);await notice(b?.ok?'Тестовый баланс подключён':'Токен сохранён',b?.ok?eur(b.amount)+' · виртуальные деньги':b?.error||'Попробуй обновить после запуска Render.');}
 else if(i===1){const b=await sandboxRefresh(true);await notice(b?.ok?'Баланс Sandbox':'Не удалось обновить',b?.ok?eur(b.amount)+' · виртуальные деньги':b?.error||'Сначала введи тестовый токен.');}
 else if(i===2){Safari.open('https://flow-bank-bridge.onrender.com/sandbox/connect');}
 else if(i===3){sbRemove(SB_TOKEN);sbRemove(SB_CACHE);await notice('Sandbox отключён','Ручной баланс Luminor сохранён.');}
}
function sandboxCard(w,family,inner,big){
 const small=family==='small',b=sandboxView,p=lifeCard(w,inner,'FLOW BANK · TEST','creditcard.fill',C.green);
 text(p,Number.isFinite(b?.amount)?eur(b.amount):'Нет данных',small?19:big?34:27,C.white,'bold');p.addSpacer(2);
 text(p,b?.ok?'Sandbox · '+bankStamp(b):Number.isFinite(b?.amount)?'Кэш · '+bankStamp(b):'Тестовый счёт',small?8:10,C.muted);
 w.addSpacer(5);text(w,b?.ok?'Виртуальные деньги · не Luminor':b?.error||'Нажми для настройки Sandbox',small?8:10,b?.ok?C.green:C.yellow);
}

async function bankMenu(){const b=bankRecord(),a=new Alert();a.title='Luminor';a.message='Ручной баланс. Не подключён к банку. Сумма видна в режиме «Мои деньги», если разрешено. Хранится в Keychain; не вводи банковские пароли, PIN или Smart-ID.';a.addAction('Ввести / обновить баланс');a.addAction(b?.visible?'Скрыть сумму':'Показать сумму');a.addAction('Открыть интернет-банк');a.addDestructiveAction('Удалить баланс');a.addAction('Flow Bank · Sandbox');a.addCancelAction('Закрыть');const i=await a.presentSheet();
 if(i===0){const x=new Alert();x.title='Последний известный баланс';x.message='Проверь сумму в Luminor и введи её в евро. На экране телефона она может быть видна окружающим.';x.addTextField('EUR',b?String(b.amount):'');x.addAction('Сохранить');x.addCancelAction('Отмена');if(await x.presentAlert()!==0)return;const amount=parseBalance(x.textFieldValue(0));if(amount===null){await notice('Неверная сумма','Пример: 45,90');return;}Keychain.set(BANK_KEY,JSON.stringify({amount,ts:Date.now(),visible:b?.visible??false}));}
 else if(i===1){if(!b){await notice('Нет баланса','Сначала введи сумму.');return;}Keychain.set(BANK_KEY,JSON.stringify({...b,visible:!b.visible}));}
 else if(i===2){Safari.open('https://ib.luminor.lv/');}
 else if(i===3&&Keychain.contains(BANK_KEY)){Keychain.remove(BANK_KEY);}
 else if(i===4){await sandboxMenu();}
}
function foodRows(){return list(readLocal(FOOD_FILE)?.rows).filter(x=>x&&typeof x.id==='string'&&/^\d{13}-\d{6}$/.test(x.id)&&Number.isFinite(x.ts));}
function foodPhoto(id){if(!/^\d{13}-\d{6}$/.test(id))throw Error('Invalid photo ID');return localFile('life_food_'+id+'.jpg');}
function saveFood(rows){const {fm,path}=localFile(FOOD_FILE);fm.writeString(path,JSON.stringify({rows}));}
function todayFood(now){return foodRows().filter(x=>ymd(getNow(new Date(x.ts)))===ymd(now));}
async function foodAdd(camera){let image;try{image=camera?await Photos.fromCamera():await Photos.fromLibrary();}catch(_){return;}if(!image)return;
 const a=new Alert();a.title='Добавить фото еды';a.message='Фото и заметка сохраняются на iPhone. Без отправки на сервер.';a.addTextField('Название блюда','');a.addTextField('Заметка о составе / порции (необязательно)','');a.addAction('Сохранить');a.addCancelAction('Отмена');if(await a.presentAlert()!==0)return;
 const id=String(Date.now())+'-'+String(Math.floor(Math.random()*1e6)).padStart(6,'0'),f=foodPhoto(id);
 try{const size=image.size,scale=Math.min(1,800/Math.max(size.width,size.height)),w=Math.max(1,Math.round(size.width*scale)),h=Math.max(1,Math.round(size.height*scale)),d=new DrawContext();d.size=new Size(w,h);d.respectScreenScale=false;d.opaque=true;d.drawImageInRect(image,new Rect(0,0,w,h));f.fm.writeImage(f.path,d.getImage());const rows=foodRows();rows.unshift({id,ts:Date.now(),name:clean(a.textFieldValue(0)).slice(0,100)||'Приём пищи',note:clean(a.textFieldValue(1)).slice(0,300)});saveFood(rows);}catch(e){try{if(f.fm.fileExists(f.path))f.fm.remove(f.path);}catch(_){}await notice('Не удалось сохранить','Проверь доступ к фото и свободное место.');}
}
async function foodHistory(){const rows=foodRows().slice(0,30),a=new Alert();a.title='Последние записи';if(!rows.length){await notice('Фотодневник пуст','Добавь фотографию еды.');return;}for(const x of rows)a.addAction(dateText(getNow(new Date(x.ts)))+' · '+x.name);a.addCancelAction('Назад');const i=await a.presentSheet();if(i<0||i>=rows.length)return;const x=rows[i],f=foodPhoto(x.id),b=new Alert();b.title=x.name;b.message=x.note||'Без заметки';b.addAction('Открыть фото');b.addDestructiveAction('Удалить запись');b.addCancelAction('Закрыть');const j=await b.presentSheet();if(j===0&&f.fm.fileExists(f.path))await QuickLook.present(f.fm.readImage(f.path));else if(j===1){saveFood(foodRows().filter(y=>y.id!==x.id));if(f.fm.fileExists(f.path))f.fm.remove(f.path);}}
async function foodMenu(){const a=new Alert();a.title='Фотодневник еды';a.message='Сохраняй блюда, состав и заметки о порции. По фото нельзя точно определить энергетическую ценность.';a.addAction('Сфотографировать');a.addAction('Выбрать фото');a.addAction('История');a.addCancelAction('Закрыть');const i=await a.presentSheet();if(i===0||i===1)await foodAdd(i===0);else if(i===2)await foodHistory();}
function modeButton(p,family){return lifeControl(p,family,'life.mode.next','Сменить режим','arrow.left.arrow.right',{view:'modes'});}
function personalCard(w,mode,now,family,inner,big){const small=family==='small';if(mode==='wallet'){if(validSandboxToken(sbKey(SB_TOKEN))){sandboxCard(w,family,inner,big);return;}const b=bankRecord(),p=lifeCard(w,inner,'LUMINOR','creditcard.fill',C.green);text(p,b?(b.visible?eur(b.amount):'•••• €'):'Нет данных',small?19:big?34:27,C.white,'bold');p.addSpacer(2);text(p,b?'Вручную · '+bankStamp(b):'Введи баланс в меню',small?8:10,C.muted);w.addSpacer(5);text(w,b&&!b.visible?'Сумма скрыта · нажми для настроек':'Ручной баланс · не банковская синхронизация',small?8:10,C.muted);}
 else{const entries=todayFood(now),last=entries[0],p=lifeCard(w,inner,'ФОТОДНЕВНИК','fork.knife',C.orange);if(last){const r=row(p);const f=foodPhoto(last.id);if(!small&&f.fm.fileExists(f.path)){try{const im=r.addImage(f.fm.readImage(f.path));im.imageSize=new Size(46,46);im.cornerRadius=9;r.addSpacer(6);}catch(_){}}const a=col(r);text(a,last.name,small?12:16,C.white,'bold');text(a,hm(getNow(new Date(last.ts)))+' · '+entries.length+' записей',9,C.muted);}else{text(p,'Добавить фото',small?14:21,C.white,'bold');text(p,'Камера или галерея',10,C.muted);}w.addSpacer(4);text(w,'Нажми для записи блюда',10,C.muted);}
}


/* Next Gen: all preferences and personal records stay on the device. */
const NG_FILE='life_flow_nextgen_v1.json';
const NG_MODES=['dashboard','love','tasks','goals','focus','assistant','music','recap','morningplan'];
const NG_CARDS=['pc','love','tasks','goals','tomorrow','focus','assistant','battery','music','recap','morningplan'];
const NG_NAMES={pc:'ПК',love:'Love Flow',tasks:'Задачи',goals:'Копилка',tomorrow:'Завтра',focus:'Focus',assistant:'Подсказки',battery:'iPhone',music:'Музыка',recap:'Итоги',morningplan:'Умное утро'};
const NG_DEFAULT=['pc','love','tasks','tomorrow','goals','focus'];
const NG_THEMES={auto:null,midnight:['#14243C','#34466A'],aurora:['#152F36','#2E554B'],rose:['#38243C','#65445D'],graphite:['#171B25','#353C4A']};
function ngSettings(){return obj(readLocal(NG_FILE));}
function ngSave(patch){const next={...ngSettings(),...patch};const f=localFile(NG_FILE);f.fm.writeString(f.path,JSON.stringify(next));return next;}
function ngCards(n){const selected=[...new Set(list(n.cards).filter(x=>NG_CARDS.includes(x)))];return selected.length?selected:NG_DEFAULT.slice();}
function visibleCards(n,family){return ngCards(n).slice(0,family==='small'?1:['large','extraLarge'].includes(family)?6:2);}
function ngInt(v,min,max){const t=String(v).trim();return /^\d+$/.test(t)&&Number(t)>=min&&Number(t)<=max?Number(t):null;}
function ngMoney(v){const x=parseBalance(v);return x!==null&&x>=0?Math.round(x*100):null;}
function ngTaskRows(n=ngSettings()){return list(n.tasks).filter(x=>x&&typeof x.id==='string'&&typeof x.name==='string').slice(0,100);}
function ngTaskStats(n,now){const rows=ngTaskRows(n),today=ymd(now);return {open:rows.filter(x=>!x.done),done:rows.filter(x=>x.done&&Number.isFinite(x.finished)&&ymd(getNow(new Date(x.finished)))===today).length,total:rows.length};}
async function ngInput(title,message,fields){const a=new Alert();a.title=title;a.message=message;for(const [label,value] of fields)a.addTextField(label,String(value??''));a.addAction('Сохранить');a.addCancelAction('Отмена');return await a.presentAlert()===0?fields.map((_,i)=>clean(a.textFieldValue(i))):null;}
async function ngChoose(title,message,options){const a=new Alert();a.title=title;a.message=message;options.forEach(x=>a.addAction(x));a.addCancelAction('Закрыть');return await a.presentSheet();}
async function ngTasks(){for(let step=0;step<30;step++){const n=ngSettings(),rows=ngTaskRows(n),display=rows.slice(0,25),i=await ngChoose('Task Flow','Нажми задачу для отметки или редактирования.',['＋ Новая задача','Удалить выполненные',...display.map(x=>(x.done?'✓ ':'○ ')+x.name)]);
 if(i<0)return;if(i===0){if(rows.length>=100){await notice('Список заполнен','Удали выполненные задачи.');continue;}const v=await ngInput('Новая задача','', [['Название','']]);if(v?.[0])ngSave({tasks:[{id:String(Date.now())+'-'+Math.random().toString(36).slice(2,8),name:v[0].slice(0,100),done:false,created:Date.now()},...rows]});}
 else if(i===1){const ok=await ngChoose('Удалить выполненные?','Незавершённые останутся.',['Удалить']);if(ok===0)ngSave({tasks:rows.filter(x=>!x.done)});}
 else {const x=display[i-2];if(!x)continue;const a=await ngChoose(x.name,x.done?'Выполнена':'В процессе',[x.done?'Вернуть в список':'Отметить выполненной','Переименовать','Удалить']);if(a===0)ngSave({tasks:rows.map(y=>y.id===x.id?{...y,done:!x.done,finished:x.done?null:Date.now()}:y)});else if(a===1){const v=await ngInput('Название задачи','',[['Название',x.name]]);if(v?.[0])ngSave({tasks:rows.map(y=>y.id===x.id?{...y,name:v[0].slice(0,100)}:y)});}else if(a===2)ngSave({tasks:rows.filter(y=>y.id!==x.id)});}
}}
function ngGoal(n){const g=obj(n.goal);return Number.isSafeInteger(g.target)&&g.target>0&&Number.isSafeInteger(g.saved)&&g.saved>=0?g:null;}
async function ngGoals(){const n=ngSettings(),g=ngGoal(n),i=await ngChoose('Money Goals',g?g.name+' · '+eur(g.saved/100)+' / '+eur(g.target/100):'Личная копилка. Не банковский счёт.',['Настроить цель','Обновить накопленное','Удалить цель']);if(i===0){const v=await ngInput('Копилка','Введи суммы в евро. Оплачивать ничего не нужно.',[['На что копим',g?.name||''],['Цель',g?g.target/100:''],['Уже накоплено',g?g.saved/100:0]]);if(!v)return;const target=ngMoney(v[1]),saved=ngMoney(v[2]);if(!v[0]||target===null||target<=0||saved===null){await notice('Проверь поля','Цель должна быть больше нуля.');return;}ngSave({goal:{name:v[0].slice(0,80),target,saved}});}
else if(i===1&&g){const v=await ngInput('Накоплено','Укажи новую общую сумму.',[['EUR',g.saved/100]]);if(v){const saved=ngMoney(v[0]);if(saved===null)await notice('Некорректная сумма','Пример: 25,50');else ngSave({goal:{...g,saved}});}}
else if(i===2&&g){if(await ngChoose('Удалить копилку?','',['Удалить'])===0)ngSave({goal:null});}}
function ngFocus(n,ts=Date.now()){const f=obj(n.focus);if(!Number.isFinite(f.end)||!Number.isFinite(f.start)||f.end<=f.start)return {state:'idle'};return {state:f.end>ts?'running':'finished',left:Math.max(0,Math.ceil((f.end-ts)/MIN)),end:f.end,start:f.start};}
const NG_FOCUS_ID='life-flow-focus-v1';
async function ngFocusMenu(){const n=ngSettings(),f=ngFocus(n),i=await ngChoose('Focus Flow',f.state==='running'?'Осталось '+duration(f.left):f.state==='finished'?'Сессия завершена':'Выбери длительность.',['15 минут','25 минут','45 минут','Своя длительность','Остановить / сбросить']);
if(i<0)return;if(i===4){ngSave({focus:null});try{await Notification.removePending([NG_FOCUS_ID]);}catch(_){}return;}
let mins=[15,25,45][i];if(i===3){const v=await ngInput('Длительность','От 1 до 120 минут.',[['Минуты',25]]);if(!v)return;mins=ngInt(v[0],1,120);if(mins===null){await notice('Проверь длительность','Нужно целое число от 1 до 120.');return;}}
const start=Date.now(),end=start+mins*MIN;ngSave({focus:{start,end}});try{await Notification.removePending([NG_FOCUS_ID]);const note=new Notification();note.identifier=NG_FOCUS_ID;note.title='Focus Flow';note.body='Время закончилось. Можно отдохнуть.';note.setTriggerDate(new Date(end));await note.schedule();await notice('Таймер запущен','На '+mins+' мин. Уведомление зависит от разрешений iOS.');}catch(_){await notice('Таймер запущен','Разреши уведомления Scriptable, чтобы получить сигнал.');}}
function ngMorning(now,n,wx){let first=null;for(let i=0;i<=14;i++){const f=daySchedule(plusDays(now,i),'9c')[0];if(f&&f.start>now){first=f;break;}}if(!first)return {name:'Нет уроков',sub:'В ближайшие 15 дней'};const walk=ngInt(n.walk??10,0,60)??10,ride=ngInt(n.ride??25,1,120)??25,buffer=ngInt(n.buffer??10,0,45)??10,extra=wx&&!wx.stale&&(wx.code>=51||wx.t<=-5)?5:0;const limit=+first.start-(ride+buffer+extra)*MIN;const place=PLACES.krasta;const options=timetable(place,midnight(first.start)).filter(x=>Number.isFinite(x.at)&&x.at<=limit&&x.at>=limit-90*MIN).sort((a,b)=>b.at-a.at);const best=options[0],departure=best?best.at-walk*MIN:limit-walk*MIN;return {name:hm(new Date(departure)),sub:(ymd(first.start)===ymd(now)?'Сегодня':ymd(first.start)===ymd(plusDays(now,1))?'Завтра':SHORT_DAYS[first.start.getUTCDay()]+' '+dateText(first.start))+' · '+(best?'№'+best.route+' '+hm(new Date(best.at)):'оценка без рейса'),departure,first:first.start,extra,route:best?.route||null,walk,ride,buffer};}
async function ngMorningMenu(now,wx){const n=ngSettings(),p=ngMorning(now,n,wx),i=await ngChoose('Smart Morning',p.name+' · '+p.sub+'\nПлановое время, не гарантия прибытия.',['Настроить время дороги','Напомнить о выходе']);if(i===0){const v=await ngInput('Время дороги','От дома до остановки, поездка вместе с дорогой от остановки до школы, запас.',[['До остановки, мин',n.walk??10],['До школы, мин',n.ride??25],['Запас, мин',n.buffer??10]]);if(!v)return;const walk=ngInt(v[0],0,60),ride=ngInt(v[1],1,120),buffer=ngInt(v[2],0,45);if([walk,ride,buffer].some(x=>x===null)){await notice('Проверь минуты','Введи допустимые целые числа.');return;}ngSave({walk,ride,buffer});}else if(i===1){if(!p.departure||+realDate(new Date(p.departure))<=Date.now()){await notice('Время уже прошло','Выбери напоминание на следующий учебный день.');return;}try{const a=new Notification();a.identifier='life-flow-morning-v1';a.title='Smart Morning';a.body='Пора выходить. Проверь транспорт.';a.setTriggerDate(realDate(new Date(p.departure)));await Notification.removePending([a.identifier]);await a.schedule();await notice('Напоминание создано',p.name+' · '+p.sub);}catch(_){await notice('Нет разрешения','Проверь уведомления Scriptable.');}}}
function ngTip(now,n,wx){if(wx&&!wx.stale&&((wx.code>=51&&wx.code<=67)||(wx.code>=80&&wx.code<=82)||wx.code>=95))return {name:'Возьми зонт',sub:'Дождь сейчас'};if(wx&&!wx.stale&&(wx.t<=0||(wx.code>=71&&wx.code<=77)||wx.code===85||wx.code===86))return {name:'Оденься теплее',sub:'На улице '+temp(wx.t)};const t=ngTaskStats(n,now);if(t.open.length)return {name:t.open[0].name,sub:t.open.length+' задач ждут'};const tomorrow=daySchedule(plusDays(now,1),'9c');if(tomorrow.some(x=>/sports/i.test(x.subj)))return {name:'Возьми спортформу',sub:'Завтра физкультура'};const next=lessonState(now,'9c').upcoming;return {name:next?subject(next.subj):'Можно отдохнуть',sub:next?'Следующий урок · '+hm(next.start):'Нет ближайших уроков'};}
function ngMusic(pc){const a=obj(pc.activity);return pc.ok&&['music','media'].includes(a.kind)&&clean(a.name)?{name:clean(a.name).slice(0,100),sub:clean(a.artist)||'На компьютере'}:{name:pc.ok?'Нет медиа':'ПК не в сети',sub:'PC Bridge · Smart Activity'};}
async function ngLove(){const n=ngSettings(),l=loveElapsed(getNow()),i=await ngChoose(l.title,l.name+' · '+l.sub+'\n'+(n.loveNote||''),['Записать совместный план','Добавить фото','Посмотреть фото','Удалить фото']);
if(i===0){const v=await ngInput('Совместный план','Хранится на iPhone.',[['План',n.loveNote||'']]);if(v)ngSave({loveNote:v[0].slice(0,160)});}
const f=localFile('life_flow_love_photo_v1.jpg');if(i===1){try{const im=await Photos.fromLibrary();if(!im)return;const k=Math.min(1,600/Math.max(im.size.width,im.size.height)),w=Math.max(1,Math.round(im.size.width*k)),h=Math.max(1,Math.round(im.size.height*k)),d=new DrawContext();d.size=new Size(w,h);d.respectScreenScale=false;d.drawImageInRect(im,new Rect(0,0,w,h));f.fm.writeImage(f.path,d.getImage());}catch(_){await notice('Фото не сохранено','Проверь разрешения.');}}
else if(i===2){if(f.fm.fileExists(f.path))await QuickLook.present(f.fm.readImage(f.path));else await notice('Нет фото','Добавь фотографию.');}else if(i===3&&f.fm.fileExists(f.path)){if(await ngChoose('Удалить фото?','',['Удалить'])===0)f.fm.remove(f.path);}}
async function ngBuilder(){for(let z=0;z<20;z++){const n=ngSettings(),cards=ngCards(n),i=await ngChoose('Widget Builder','Порядок отмеченных карточек: '+cards.map(x=>NG_NAMES[x]).join(' · ')+'. Малый: 1, средний: 2, большой: до 6.',['Вернуть стандартные',...NG_CARDS.map(x=>(cards.includes(x)?'✓ ':'○ ')+NG_NAMES[x])]);if(i<0)return;if(i===0)ngSave({cards:NG_DEFAULT});else{const k=NG_CARDS[i-1];if(cards.includes(k)){if(cards.length===1){await notice('Оставь карточку','Нужна хотя бы одна.');continue;}ngSave({cards:cards.filter(x=>x!==k)});}else ngSave({cards:[...cards,k]});}}}



/* Color Edition — local artwork only, bounded caches, no external image services. */
const COLOR_MODES={
 morning:['#442344','#995331','#FFC88A','sun'],morningplan:['#442344','#995331','#FFC88A','sun'],
 school:['#1A2953','#355CA5','#B2CDFF','orbit'],travel:['#10352F','#256C56','#90F9C6','waves'],
 home:['#1C214A','#54448A','#D0BCFF','orbit'],evening:['#201B48','#603C75','#E1B9FF','stars'],
 weekend:['#153D4E','#376D74','#9DF4E2','waves'],wallet:['#153C32','#326A49','#B6F3A5','waves'],
 food:['#4B2630','#8F5136','#FFD19C','sun'],dashboard:['#192C50','#4D427B','#B8CDFF','orbit'],
 love:['#47213E','#8D426F','#FFC1E1','heart'],tasks:['#423019','#806134','#FFE0A0','orbit'],
 goals:['#1C3C30','#437340','#C7F9A2','waves'],focus:['#332248','#6651A1','#DAC7FF','orbit'],
 assistant:['#173B50','#355D87','#A5E8FF','stars'],music:['#412344','#8A426E','#FFC3EE','waves'],
 recap:['#223E51','#456B87','#BAE6FF','orbit']
};
const COLOR_PRESETS={
 midnight:['#14243C','#34466A','#A5D1FF','stars'],aurora:['#15343C','#327363','#9DF5D0','waves'],
 rose:['#38243C','#815477','#FFC1E1','heart'],graphite:['#171B25','#353C4A','#D6DFEE','orbit'],
 cyberpunk:['#24183E','#713C88','#F1B5FF','orbit'],sunset:['#53283B','#9B5B46','#FFD39E','sun'],
 ocean:['#10314F','#326B8F','#A9E8FF','waves'],candy:['#492C58','#946A9E','#FFD1EF','heart'],
 neon:['#142B29','#41654B','#D5FF98','orbit'],winter:['#183653','#497FA0','#D7F2FF','snow'],
 newyear:['#163B35','#713C46','#FFE3A0','festive'],summer:['#184855','#8B6540','#FFE3A2','sun']
};
const COLOR_KEYS=['color','auto',...Object.keys(COLOR_PRESETS),'seasonal','custom'];
const COLOR_NAMES={color:'Color · по режимам',auto:'Weather · по погоде',midnight:'Midnight',aurora:'Aurora',rose:'Rose',graphite:'Graphite',cyberpunk:'Cyberpunk',sunset:'Sunset',ocean:'Ocean',candy:'Candy',neon:'Neon',winter:'Winter',newyear:'New Year',summer:'Summer',seasonal:'Сезонная',custom:'Color Studio'};
const COLOR_DEFAULT=['#203550','#674575','#B6D7FF','orbit'];
function colorHex(v){const t=String(v??'').trim();return /^#?[0-9a-f]{6}$/i.test(t)?'#'+t.replace(/^#/,'').toUpperCase():null;}
function rgbHex(v){return colorHex(v).slice(1).match(/../g).map(x=>parseInt(x,16));}
function mixHex(a,b,t){const x=rgbHex(a),y=rgbHex(b);return '#'+x.map((v,i)=>Math.round(v+(y[i]-v)*clamp(t)).toString(16).padStart(2,'0')).join('');}
function colorContrast(c){const x=rgbHex(c).map(v=>{v/=255;return v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4);});return 1.05/(.05+.2126*x[0]+.7152*x[1]+.0722*x[2]);}
function darkenForText(c){let x=colorHex(c)||'#203550';for(let i=0;i<20&&colorContrast(x)<6;i++)x=mixHex(x,'#080B18',.12);return x;}
function lightAccent(c){let x=colorHex(c)||'#B6D7FF';for(let i=0;i<16&&colorContrast(x)>1.65;i++)x=mixHex(x,'#FFFFFF',.18);return x;}
function seasonKey(now){const m=now.getUTCMonth()+1,d=now.getUTCDate();return (m===12&&d>=15)||(m===1&&d<=7)?'newyear':[12,1,2].includes(m)?'winter':[6,7,8].includes(m)?'summer':[9,10,11].includes(m)?'sunset':'aurora';}
function colorPalette(n,mode,now){const t=n.theme||'color';let p=t==='color'?COLOR_MODES[mode]:t==='seasonal'?COLOR_PRESETS[seasonKey(now)]:t==='custom'&&Array.isArray(n.customColors)&&n.customColors.length===3&&n.customColors.every(colorHex)?[...n.customColors.map(colorHex),'orbit']:COLOR_PRESETS[t];p=p||COLOR_DEFAULT;return [darkenForText(p[0]),darkenForText(p[1]),lightAccent(p[2]),p[3]];}
function colorDims(family){return family==='small'?[360,360]:family==='large'||family==='extraLarge'?[600,620]:[600,286];}
function coloredArt(now,wx,family,p,decor=true){
 const [W,H]=colorDims(family),d=new DrawContext();d.size=new Size(W,H);d.respectScreenScale=false;d.opaque=true;
 const fill=(c,a=1)=>d.setFillColor(new Color(c,a));
 const rect=(x,y,w,h,c,a=1)=>{fill(c,a);d.fillRect(new Rect(x,y,w,h));};
 const dot=(x,y,w,h,c,a=1)=>{fill(c,a);d.fillEllipse(new Rect(x,y,w,h));};
 for(let y=0;y<H;y+=5)rect(0,y,W,5,mixHex(p[0],p[1],y/H));
 if(!decor)return d.getImage();
 let seed=317;const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
 for(let i=0;i<6;i++)dot(W*.57-i*12,-H*.15-i*12,W*.55+i*24,H*.9+i*24,p[2],.023);
 const stroke=(points,c,a=.15,width=1.5)=>{const path=new Path();path.move(new Point(...points[0]));for(const q of points.slice(1))path.addLine(new Point(...q));d.addPath(path);d.setStrokeColor(new Color(c,a));d.setLineWidth(width);d.strokePath();};
 if(p[3]==='sun'){for(let i=3;i>=0;i--)dot(W*.73-i*8,H*.14-i*8,H*.30+i*16,H*.30+i*16,p[2],.045);dot(W*.73,H*.14,H*.30,H*.30,p[2],.15);}
 else if(p[3]==='heart'){const cx=W*.80,cy=H*.25,r=H*.075;const pts=[];for(let i=0;i<=60;i++){const t=i*2*Math.PI/60;pts.push([cx+r*.85*Math.pow(Math.sin(t),3),cy-r*.052*(13*Math.cos(t)-5*Math.cos(2*t)-2*Math.cos(3*t)-Math.cos(4*t))]);}stroke(pts,p[2],.38,2.5);}
 else if(p[3]==='waves'||p[3]==='orbit'){for(let j=0;j<4;j++){const pts=[];for(let i=0;i<=24;i++)pts.push([i*W/24,H*(.60+j*.07)+Math.sin(i*.27+j*.5)*H*.08]);stroke(pts,p[2],.10+j*.012,1.5);}}
 const code=Number(wx?.code),snow=(code>=71&&code<=77)||code===85||code===86||p[3]==='snow',rain=[51,53,55,56,57,61,63,65,66,67,80,81,82,95,96,99].includes(code),cloud=code>=1&&code<=3||code===45||code===48;
 if(cloud)for(let i=0;i<5;i++)dot(rand()*W-50,rand()*H,130,35,'#E5EFFF',.055);
 for(let i=0;i<(snow?42:rain?36:24);i++){const x=rand()*W,y=rand()*H,r=1+rand()*2;if(rain)stroke([[x,y],[x-3,y+10]],'#BEEAFF',.15,1);else dot(x,y,r,r,snow?'#FFFFFF':p[2],snow?.31:.18);}
 if(p[3]==='festive')for(let i=0;i<7;i++)dot(12+i*(W-24)/6,7,5,5,i%2?p[2]:'#A9F4C9',.55);
 return d.getImage();
}
function colorGradient(w,p){const g=new LinearGradient();g.colors=[new Color(p[0]),new Color(p[1])];g.locations=[0,1];g.startPoint=new Point(0,0);g.endPoint=new Point(1,1);w.backgroundGradient=g;}
function colorWallpaperFile(){return localFile('life_color_wallpaper_v1.jpg');}
async function colorWallpaperMenu(){const f=colorWallpaperFile(),n=ngSettings(),i=await ngChoose('Фон виджета','Фото хранится только на iPhone. Поверх фото применяется затемнение.',['Выбрать фото',n.wallpaper?'Выключить фото':'Включить фото','Удалить фото']);
 if(i===0){try{const im=await Photos.fromLibrary();if(!im)return;const k=Math.min(1,900/Math.max(im.size.width,im.size.height)),W=Math.max(1,Math.round(im.size.width*k)),H=Math.max(1,Math.round(im.size.height*k)),d=new DrawContext();d.size=new Size(W,H);d.respectScreenScale=false;d.opaque=true;d.drawImageInRect(im,new Rect(0,0,W,H));f.fm.writeImage(f.path,d.getImage());ngSave({wallpaper:true,wallpaperRev:Date.now()});}catch(_){await notice('Не удалось сохранить','Проверь доступ к фото.');}}
 else if(i===1){if(!f.fm.fileExists(f.path)&&!n.wallpaper){await notice('Нет фото','Сначала выбери фотографию.');return;}ngSave({wallpaper:!n.wallpaper});}
 else if(i===2&&await ngChoose('Удалить фон?','Другие фото не затрагиваются.',['Удалить'])===0){if(f.fm.fileExists(f.path))f.fm.remove(f.path);ngSave({wallpaper:false,wallpaperRev:Date.now()});}}
function wallpaperArt(family){const f=colorWallpaperFile();if(!f.fm.fileExists(f.path))return null;const im=f.fm.readImage(f.path),[W,H]=colorDims(family),scale=Math.max(W/im.size.width,H/im.size.height),d=new DrawContext();d.size=new Size(W,H);d.opaque=true;d.respectScreenScale=false;const iw=im.size.width*scale,ih=im.size.height*scale;d.drawImageInRect(im,new Rect((W-iw)/2,(H-ih)/2,iw,ih));d.setFillColor(new Color('#080B18',.76));d.fillRect(new Rect(0,0,W,H));return d.getImage();}
let colorStyle={accent:'#A5D1FF',glass:true,glow:true,rings:true,charts:true};
function ngBackground(w,now,wx,family,mode){
 const n=ngSettings(),p=colorPalette(n,mode,now);colorStyle={accent:p[2],glass:n.glass!==false,glow:n.glow!==false,rings:n.rings!==false,charts:n.charts!==false};
 if(n.theme==='auto'&&!n.wallpaper){applyWidgetBackground(w,now,wx,family);return;}
 colorGradient(w,p);
 const size=family==='small'?'small':['large','extraLarge'].includes(family)?'large':'medium',key=JSON.stringify(['color1',p,wx?.code??null,n.decor!==false,n.wallpaper===true,n.wallpaperRev||0]);
 try{const img=localFile('life_color_art_'+size+'.png'),meta=localFile('life_color_art_'+size+'.json');
 if(meta.fm.fileExists(meta.path)&&meta.fm.readString(meta.path)===key&&img.fm.fileExists(img.path)){try{w.backgroundImage=img.fm.readImage(img.path);return;}catch(_){}}
 const picture=(n.wallpaper?wallpaperArt(family):null)||coloredArt(now,wx,family,p,n.decor!==false);
 w.backgroundImage=picture;try{if(meta.fm.fileExists(meta.path))meta.fm.remove(meta.path);img.fm.writeImage(img.path,picture);meta.fm.writeString(meta.path,key);}catch(_){}
 }catch(_){}
}
async function ngTheme(){for(let step=0;step<12;step++){const n=ngSettings(),i=await ngChoose('Color Edition','Текущая тема: '+(COLOR_NAMES[n.theme||'color']||'Color'),['Выбрать тему','Color Studio · свои цвета','Фото на фоне','Графические эффекты']);if(i<0)return;
 if(i===0){const k=await ngChoose('Темы','Каждая тема сохраняется локально.',COLOR_KEYS.map(x=>COLOR_NAMES[x]));if(k>=0){if(COLOR_KEYS[k]==='custom'){await colorStudio();}else ngSave({theme:COLOR_KEYS[k]});}}
 else if(i===1)await colorStudio();else if(i===2)await colorWallpaperMenu();else if(i===3){const keys=['glass','glow','decor','rings','charts'],names=['Цветное стекло','Мягкое свечение','Декор / погода','Кольца прогресса','Мини-графики ПК'],j=await ngChoose('Эффекты','Можно отключить отдельные эффекты для экономии ресурсов.',keys.map((k,x)=>(n[k]!==false?'✓ ':'○ ')+names[x]));if(j>=0)ngSave({[keys[j]]:n[keys[j]]===false});}}}
async function colorStudio(){const n=ngSettings(),p=colorPalette(n,'dashboard',getNow()),v=await ngInput('Color Studio','HEX-цвета. Яркие фоны автоматически затемняются для читаемости.',[['Верхний цвет',p[0]],['Нижний цвет',p[1]],['Акцент',p[2]]]);if(!v)return;const colors=v.map(colorHex);if(colors.some(x=>!x)){await notice('Некорректный цвет','Пример: #FF69B4');return;}ngSave({theme:'custom',customColors:colors});}
function metricColor(v){return v>=85?C.red:v>=60?C.yellow:C.green;}
function ringImage(value,color,size){const d=new DrawContext(),r=(size-5)/2,c=size/2;d.size=new Size(size,size);d.opaque=false;d.respectScreenScale=true;
 const arc=(f,hex,alpha)=>{const p=new Path(),steps=Math.max(1,Math.ceil(f*48));for(let i=0;i<=steps;i++){const a=-Math.PI/2+Math.PI*2*f*i/steps,x=c+Math.cos(a)*r,y=c+Math.sin(a)*r;i?p.addLine(new Point(x,y)):p.move(new Point(x,y));}d.addPath(p);d.setStrokeColor(new Color(hex,alpha));d.setLineWidth(3.2);d.strokePath();};
 arc(1,'#FFFFFF',.15);if(value>0)arc(clamp(value),color,1);return d.getImage();}
function addRing(p,value,color,size){try{const im=p.addImage(ringImage(value,color,size));im.imageSize=new Size(size,size);return true;}catch(_){return false;}}
const PC_HISTORY_FILE='life_pc_metrics_v1.json';
function normalizedSamples(rows,ts){return list(rows).filter(x=>x&&Number.isFinite(x.ts)&&x.ts<=ts&&x.ts>=ts-60*MIN&&Number.isFinite(x.cpu)&&x.cpu>=0&&x.cpu<=100&&Number.isFinite(x.ram)&&x.ram>=0&&x.ram<=100).sort((a,b)=>a.ts-b.ts).slice(-30);}
function rememberPC(pc,ts=Date.now()){if(!pc?.ok||!Number.isFinite(pc.cpu)||!Number.isFinite(pc.ram)||pc.cpu<0||pc.cpu>100||pc.ram<0||pc.ram>100)return;const rows=normalizedSamples(readLocal(PC_HISTORY_FILE)?.rows,ts);if(rows.length&&ts-rows[rows.length-1].ts<30000)return;rows.push({ts,cpu:pc.cpu,ram:pc.ram});saveLocal(PC_HISTORY_FILE,{rows:rows.slice(-30)});}
function pcChart(p,width){if(!colorStyle.charts)return false;const rows=normalizedSamples(readLocal(PC_HISTORY_FILE)?.rows,Date.now());if(rows.length<2)return false;try{const W=Math.max(30,Math.min(110,width)),H=13,d=new DrawContext();d.size=new Size(W,H);d.respectScreenScale=true;d.opaque=false;for(const [key,c] of [['ram',C.pink],['cpu',C.blue]]){const path=new Path(),start=rows[0].ts,span=Math.max(1,rows[rows.length-1].ts-start);for(let i=0;i<rows.length;i++){const x=1+(W-2)*(rows[i].ts-start)/span,y=1+(H-2)*(1-rows[i][key]/100);i?path.addLine(new Point(x,y)):path.move(new Point(x,y));}d.addPath(path);d.setStrokeColor(new Color(c,.9));d.setLineWidth(1.3);d.strokePath();}const im=p.addImage(d.getImage());im.imageSize=new Size(W,H);return true;}catch(_){return false;}}

function ngData(k,now,n,wx,pc){
if(k==='pc')return {title:'МОЙ ПК',icon:'desktopcomputer',color:pc.ok?metricColor(pc.cpu):C.blue,name:pc.ok?'CPU '+pc.cpu+'%':pc.configured?'Нет связи':'Не подключён',sub:pc.ok?'RAM '+pc.ram+'%':'PC Bridge',fraction:pc.ok?pc.cpu/100:null,to:'home'};
if(k==='love'){const l=loveElapsed(now);return {...l,to:'love',sub:n.loveNote||l.sub};}
if(k==='tasks'){const t=ngTaskStats(n,now);return {title:'ЗАДАЧИ',icon:'checklist',color:C.yellow,name:t.open.length+' осталось',sub:t.open[0]?.name||'Все выполнено',to:'tasks'};}
if(k==='goals'){const g=ngGoal(n);return {title:'КОПИЛКА',icon:'banknote.fill',color:C.green,name:g?Math.min(100,Math.round(100*g.saved/g.target))+'%':'Добавь цель',sub:g?g.name:'Личные накопления',fraction:g?g.saved/g.target:null,to:'goals'};}
if(k==='tomorrow'){const tom=firstTomorrow(now);return {title:'ЗАВТРА',icon:'book.fill',color:C.blue,name:tom?hm(tom.start):'Нет уроков',sub:tom?subject(tom.subj):'Свободный день',to:'evening'};}
if(k==='focus'){const f=ngFocus(n);return {title:'FOCUS',icon:'timer',color:C.orange,name:f.state==='running'?duration(f.left):f.state==='finished'?'Завершён':'Начать',sub:f.state==='running'?'До '+hm(getNow(new Date(f.end))):'Таймер учёбы',to:'focus',fraction:f.state==='running'?Math.max(0,(f.end-Date.now())/(f.end-f.start)):null};}
if(k==='battery'){const b=phoneBattery();return {title:'IPHONE',icon:'battery.75percent',color:C.green,name:b?b.level+'%':'—',sub:b?.charging?'Заряжается':'Батарея',to:'home'};}
if(k==='music')return {title:'MUSIC FLOW',icon:'music.note',color:C.pink,...ngMusic(pc),to:'music'};
if(k==='recap'){const t=ngTaskStats(n,now);return {title:'ИТОГИ ДНЯ',icon:'chart.bar.fill',color:C.blue,name:t.done+' сделано',sub:todayFood(now).length+' фото еды',to:'recap'};}
if(k==='morningplan')return {title:'УМНОЕ УТРО',icon:'sunrise.fill',color:C.yellow,...ngMorning(now,n,wx),to:'morningplan'};
return {title:'LIFE ASSISTANT',icon:'sparkles',color:C.blue,...ngTip(now,n,wx),to:'assistant'};
}
function ngTile(parent,width,d,big,links=true){const p=lifeCard(parent,width,d.title,d.icon,d.color);if(links)p.url=actionURL({view:'auto',mode:d.to});const r=row(p),a=col(r),value=text(a,d.name,big?20:15,C.white,'bold');value.minimumScaleFactor=.65;
 if(Number.isFinite(d.fraction)&&colorStyle.rings&&width>=98){r.addSpacer();addRing(r,d.fraction,d.color,big?34:27);}
 else if(Number.isFinite(d.fraction)){a.addSpacer(2);progress(a,clamp(d.fraction),d.color,Math.max(20,width-14),3);}
 p.addSpacer(2);const sub=text(p,d.sub||'',10,C.muted);sub.minimumScaleFactor=.75;return p;}
function ngRender(w,mode,now,family,inner,big,wx,pc){const n=ngSettings(),small=family==='small';if(mode==='dashboard'){const ks=visibleCards(n,family),width=small?inner:Math.floor((inner-6)/2);for(let i=0;i<ks.length;i+=small?1:2){const r=row(w);ngTile(r,width,ngData(ks[i],now,n,wx,pc),big,!small);if(!small&&ks[i+1]){r.addSpacer(6);ngTile(r,width,ngData(ks[i+1],now,n,wx,pc),big,true);}else r.addSpacer();if(i+2<ks.length)w.addSpacer(6);}return;}
const key=mode==='morningplan'?'morningplan':mode,d=ngData(key,now,n,wx,pc);
if(mode==='love'){d.sub=loveElapsed(now).sub;const f=localFile('life_flow_love_photo_v1.jpg');if(!small&&f.fm.fileExists(f.path)){const r=row(w);try{const im=r.addImage(f.fm.readImage(f.path));im.imageSize=new Size(52,52);im.cornerRadius=10;r.addSpacer(6);}catch(_){}ngTile(r,inner-60,d,big,false);}else ngTile(w,inner,d,big,false);if(n.loveNote&&!small){w.addSpacer(4);text(w,n.loveNote,10,C.pink);}return;}
ngTile(w,inner,d,big,false);if(!small){w.addSpacer(4);if(mode==='tasks'){for(const x of ngTaskStats(n,now).open.slice(0,big?4:1))text(w,'○ '+x.name,10,C.muted);}else if(mode==='goals'){const g=ngGoal(n);if(g)text(w,eur(g.saved/100)+' / '+eur(g.target/100)+' · вручную',10,C.muted);}else if(mode==='recap'){const f=ngFocus(n);text(w,f.state==='finished'?'Focus: сессия завершена':'Focus: '+(f.state==='running'?'в процессе':'нет сессии'),10,C.muted);}else if(mode==='assistant')text(w,'Локальные подсказки · без AI API',9,C.muted);else if(mode==='morningplan')text(w,'Плановое время · настрой дорогу',9,C.muted);else text(w,'Нажми для подробностей',9,C.muted);}}
async function ngDetail(mode,now,settings){if(mode==='love')return await ngLove();if(mode==='tasks')return await ngTasks();if(mode==='goals')return await ngGoals();if(mode==='focus')return await ngFocusMenu();if(mode==='morningplan')return await ngMorningMenu(now,await getWeather(false));if(mode==='music'){const d=ngMusic(await lifePC(settings));return await notice('Music Flow',d.name+'\n'+d.sub);}if(mode==='assistant'){const d=ngTip(now,ngSettings(),await getWeather(false));return await notice('Life Assistant',d.name+'\n'+d.sub+'\nЛокальные правила, не генеративный ИИ.');}if(mode==='recap'){const n=ngSettings(),t=ngTaskStats(n,now);return await notice('Итоги дня','Выполнено задач: '+t.done+'\nОсталось: '+t.open.length+'\nФото еды: '+todayFood(now).length);}
return await ngControl();}
async function ngQuick(){const i=await ngChoose('Quick Actions','',['Расписание уроков','Транспорт','Мои задачи','Focus','Открыть Команды']);if(i===0)await classDetails('both',getNow());else if(i===1)await openContext();else if(i===2)await ngTasks();else if(i===3)await ngFocusMenu();else if(i===4)Safari.open('shortcuts://');}

async function lifeDiagnostics(){
 await loadSchedule();const now=getNow(),settings=lifeSettings(),n=ngSettings(),mode=selectedMode('');
 const [wx,pc]=await Promise.all([getWeather(true),lifePC(settings)]);
 await notice('Диагностика Life Flow',['Версия: 3.1.0','Режим: '+modeLabel(mode),'Погода: '+(wx?(wx.stale?'кэш':'доступна'):'нет связи'),'ПК: '+(pc.ok?'доступен':pc.configured?'нет связи':'не настроен'),'Расписание: '+daySchedule(now,'9c').length+' уроков сегодня','Карточки: '+ngCards(n).length,'Sandbox: '+(validSandboxToken(sbKey(SB_TOKEN))?'настроен (тестовый)':'не настроен'),'Обновление на экране зависит от iOS.'].join('\n'));
}
async function lifePreview(){
 const choice=await ngChoose('Предпросмотр панели','Выбери размер.',['Малый','Средний','Большой']);if(choice<0)return;
 const family=['small','medium','large'][choice],now=getNow(),settings=lifeSettings(),cards=visibleCards(ngSettings(),family);await loadSchedule();
 const [wx,pc]=await Promise.all([getWeather(false),needsPC('dashboard',cards)?lifePC(settings):Promise.resolve({})]);
 if(pc.ok)rememberPC(pc);const widget=renderLife(now,'dashboard',wx,null,settings,{rows:[]},pc,null,family,'dashboard');
 if(family==='small')await widget.presentSmall();else if(family==='large')await widget.presentLarge();else await widget.presentMedium();
}

async function ngControl(){await loadSchedule();for(let j=0;j<20;j++){const i=await ngChoose('Life Flow 3.1 · Control Center','Локальные настройки.',['Выбрать режим','Конструктор виджета','Темы','Love Flow','Task Flow','Money Goals','Focus Flow','Smart Morning','Life Assistant','Music Flow','Итоги дня','Quick Actions','Предпросмотр панели','Диагностика']);if(i<0)return;if(i===0)await modeMenu('');else if(i===1)await ngBuilder();else if(i===2)await ngTheme();else if(i===3)await ngLove();else if(i===4)await ngTasks();else if(i===5)await ngGoals();else if(i===6)await ngFocusMenu();else if(i===7)await ngMorningMenu(getNow(),await getWeather(false));else if(i===8)await ngDetail('assistant',getNow(),lifeSettings());else if(i===9)await ngDetail('music',getNow(),lifeSettings());else if(i===10)await ngDetail('recap',getNow(),lifeSettings());else if(i===11)await ngQuick();else if(i===12)await lifePreview();else if(i===13)await lifeDiagnostics();}}


// A widget action runs main with force=true, bypassing normal data cache TTLs.

const SHORT_MODES={morning:'Утро',school:'Школа',travel:'Дорога',home:'Дома',evening:'Завтра',weekend:'Выходной',wallet:'Баланс',food:'Еда',dashboard:'Панель',love:'Love Flow',tasks:'Задачи',goals:'Копилка',focus:'Focus',assistant:'Подсказки',music:'Музыка',recap:'Итоги',morningplan:'Умное утро'};
function lifeControl(p,family,id,label,icon,fallback){
 if(family.startsWith('accessory'))return false;
 const b=p.addStack(),side=family==='small'?24:28,iconSize=family==='small'?12:14;
 b.size=new Size(side,side);b.layoutHorizontally();b.centerAlignContent();b.spacing=0;b.setPadding(0,0,0,0);
 b.cornerRadius=side/2;b.backgroundColor=new Color(colorStyle.accent,.13);b.borderColor=new Color(colorStyle.accent,.28);b.borderWidth=.5;
 b.addSpacer((side-iconSize)/2);
 try{const im=b.addImage(SFSymbol.named(icon).image);im.imageSize=new Size(iconSize,iconSize);im.tintColor=new Color(colorStyle.accent);}catch(_){text(b,id==='life.refresh'?'↻':'⇄',11,C.blue,'bold');}
 b.addSpacer((side-iconSize)/2);
 if(typeof b.setAction==='function'){try{b.setAction(label,{id});return true;}catch(_){}}
 if(family!=='small'){b.url=actionURL(fallback);return true;}
 b.backgroundColor=new Color('#FFFFFF',.04);b.borderWidth=0;
 return false;
}
function lifeRefreshButton(p,family,mode){return lifeControl(p,family,'life.refresh','Обновить Life Flow','arrow.clockwise',{view:'preview',refresh:'1',refreshFamily:family,mode});}
function lifeDataStatus(mode,wx,tr,events,pc,bank,cards=[]){
 const warnings=[];
 if(!['wallet','food'].includes(mode)&&(!wx||wx.stale))warnings.push(wx?'Погода из кэша':'Нет погоды');
 if(tr&&tr.source==='cache')warnings.push('Транспорт из кэша');
 if(tr&&tr.source==='plan')warnings.push('Транспорт по расписанию');
 if((mode==='home'||mode==='music'||(mode==='dashboard'&&cards.some(k=>k==='pc'||k==='music')))&&pc?.configured&&!pc.ok)warnings.push('ПК без связи');
 if(events?.error)warnings.push('Нет доступа к календарю');
 if(mode==='wallet'&&bank&&!bank.ok)warnings.push(bank.error||'Нет связи с Sandbox');
 return {warnings,color:warnings.length?C.yellow:C.muted};
}
function lifeHeader(w,mode,now,wx,family,big,info={warnings:[],color:C.muted}){
 const small=family==='small',top=row(w),brand=col(top);
 text(brand,'LIFE FLOW',small?10:big?17:12,colorStyle.accent,'bold');
 const stamp=text(brand,(info.warnings.length?'! · ':'')+'Обн. '+hm(now),small?8:9,info.color);stamp.minimumScaleFactor=.8;
 top.addSpacer();lifeRefreshButton(top,family,mode);top.addSpacer(4);modeButton(top,family);
 w.addSpacer(small?2:4);
 const status=row(w);symbol(status,ICONS_LIFE[mode],small?10:12,C.blue);status.addSpacer(3);
 const caption=text(status,small?(SHORT_MODES[mode]||mode):MODES_LIFE[mode],small?10:big?14:11,C.muted,'medium');caption.minimumScaleFactor=.75;
 status.addSpacer();
 if(wx){if(!small){symbol(status,weatherIcon(wx.code,wx.day),big?16:12,C.yellow);status.addSpacer(3);}text(status,temp(wx.t)+(wx.stale?'*':''),small?14:big?23:17,C.white,'bold');}
 else if(!['wallet','food'].includes(mode))text(status,'—°',small?12:15,C.muted,'bold');
}

function lifeCard(p,width,title,icon,accent){const c=panel(p,width,7,accent);c.cornerRadius=15;c.backgroundColor=new Color(colorStyle.glass?accent:'#182334',colorStyle.glass?.19:.76);c.borderColor=new Color(accent,colorStyle.glow?.44:.20);c.borderWidth=colorStyle.glow?1:.6;const h=row(c);symbol(h,icon,12,accent);h.addSpacer(4);text(h,title,9,accent,'bold');c.addSpacer(4);return c;}
function lifeHome(w,inner,pc,activity,big){const r=row(w),width=Math.floor((inner-6)/2),p=lifeCard(r,width,'МОЙ ПК','desktopcomputer',C.blue);if(pc.ok){const top=row(p),a=col(top),tone=metricColor(pc.cpu);text(a,`CPU ${pc.cpu}%`,big?20:14,C.white,'bold');if(colorStyle.rings&&width>=100){top.addSpacer();addRing(top,pc.cpu/100,tone,big?36:27);}else progress(a,pc.cpu/100,tone,width-14,3);text(p,`RAM ${pc.ram}%${pc.gpuTemp!=null?' · GPU '+pc.gpuTemp+'°':''}`,10,C.muted);if(colorStyle.charts){p.addSpacer(2);pcChart(p,width-14);}}else{text(p,pc.configured?'Нет связи':'Не подключён',13,C.white,'bold');text(p,'Настройки ПК',9,C.muted);}r.addSpacer(6);const g=lifeCard(r,width,activity.title,activity.icon,activity.color);const name=text(g,activity.name,big?19:15,C.white,'bold');name.lineLimit=2;g.addSpacer(2);text(g,activity.sub,10,C.muted);w.addSpacer(6);const h=row(w),b=phoneBattery();symbol(h,b?.charging?'battery.100.bolt':'battery.75percent',15,C.green);h.addSpacer(4);text(h,b?`iPhone ${b.level}%${b.charging?' · зарядка':''}`:'iPhone · заряд неизвестен',11,C.green,'bold');h.addSpacer();text(h,'Подробнее ›',9,C.muted);}
function lifePlans(w,inner,mode,now,settings,events,big){const tomorrow=firstTomorrow(now),r=row(w),width=Math.floor((inner-6)/2),a=lifeCard(r,width,mode==='evening'?'ЗАВТРА':'СОБЫТИЯ',mode==='evening'?'book.fill':'calendar',C.blue);if(mode==='evening'){text(a,tomorrow?hm(tomorrow.start):'Нет уроков',big?22:16,C.white,'bold');text(a,tomorrow?subject(tomorrow.subj):'Можно отдохнуть',10,C.muted);}else{const ev=events.rows[0];text(a,ev?dateText(getNow(new Date(ev.start))):events.enabled?'Нет событий':'Календарь выключен',13,C.white,'bold');text(a,ev?ev.title:events.error?'Нет доступа':events.enabled?'На ближайшие дни':'Можно подключить',9,C.muted);}r.addSpacer(6);const b=lifeCard(r,width,'ОТСЧЁТ','hourglass',C.pink),next=countdowns(now,settings)[0];text(b,next?(next.days===0?'Сегодня':`${next.days} дн.`):'—',big?22:17,C.white,'bold');text(b,next?.name||'Добавь дату',10,C.muted);w.addSpacer(6);const ev=mode==='evening'?eventForTomorrow(now,events)[0]:events.rows[1];text(w,ev?`${ev.allDay?'Весь день':hm(getNow(new Date(ev.start)))} · ${ev.title}`:events.error?'Календарь: нет доступа':events.enabled?'Нет дополнительных событий':'Календарь можно включить в настройках',10,C.muted);}
function lifeTravelFooter(w,me,other,now,big){const a=row(w);text(a,'9C',10,C.blue,'bold');a.addSpacer(4);text(a,me.current?currentLabel(me):nextText(me,now),10,C.white);if(me.last){a.addSpacer();text(a,'Конец '+hm(me.last.end),9,C.muted);}const b=row(w);text(b,'♥ 9B',10,C.pink,'bold');b.addSpacer(4);text(b,other.current?currentLabel(other):nextText(other,now),10,C.white);}
function renderLife(now,mode,wx,tr,settings,events,pc,activity,family,override=''){const w=new ListWidget(),{width,big}=dimensions(family),pad=big?14:family==='small'?6:8,inner=width-2*pad;w.setPadding(pad,pad,pad,pad);w.spacing=0;w.url=actionURL({view:'auto',...(has(MODES_LIFE,override)?{mode:override}:{})});if(family.startsWith('accessory')){text(w,`Life · ${MODES_LIFE[mode]} · ${wx?temp(wx.t):'—°'}`,11,C.white,'bold');return w;}ngBackground(w,now,wx,family,mode);const info=lifeDataStatus(mode,wx,tr,events,pc,sandboxView,visibleCards(ngSettings(),family));lifeHeader(w,mode,now,wx,family,big,info);w.addSpacer(big?9:4);if(NG_MODES.includes(mode)){ngRender(w,mode,now,family,inner,big,wx,pc);w.addSpacer();return w;}if(mode==='wallet'||mode==='food'){personalCard(w,mode,now,family,inner,big);w.addSpacer();return w;}const needsLessons=!!tr||mode==='school',me=needsLessons?lessonState(now,'9c'):null,other=needsLessons?lessonState(now,'9b'):null;if(family==='small'){if(tr){for(const t of nextTrams(tr.place,now,tr.rows)){const r=row(w);text(r,'№'+t.route,11,C.blue,'bold');r.addSpacer(3);timer(r,t.at,now,15,urgency(t.at==null?Infinity:minutes(now,t.at)));}text(w,tr.place.short+' → '+tr.place.toward,8,C.muted);}else if(mode==='school'){text(w,'9C · '+currentLabel(me),12,C.blue,'bold');text(w,'9B · '+currentLabel(other),11,C.pink);text(w,nextText(me,now),9,C.muted);}else if(mode==='home'){const b=phoneBattery();text(w,b?`iPhone ${b.level}%`:'iPhone',15,C.green,'bold');text(w,pc.ok?`CPU ${pc.cpu}% · RAM ${pc.ram}%`:'ПК: '+(pc.configured?'нет связи':'настройки'),9,C.muted);if(!pc.ok)text(w,activity.title,9,C.pink,'medium');text(w,activity.name,11,activity.color,'bold');text(w,activity.sub,9,C.muted);}else{const t=countdowns(now,settings)[0];text(w,t?`${t.days} дн. · ${t.name}`:'Нет дат',12,C.pink,'bold');const l=firstTomorrow(now);text(w,l?`Завтра ${hm(l.start)}`:'Завтра нет уроков',9,C.muted);}w.addSpacer();}else if(tr){tramPair(w,tr,now,inner,big);w.addSpacer(5);lifeTravelFooter(w,me,other,now,big);}else if(mode==='school'){classPair(w,me,other,now,inner,big);w.addSpacer(6);footerSchool(w,me,now,inner,big);}else if(mode==='home'){lifeHome(w,inner,pc,activity,big);}else lifePlans(w,inner,mode,now,settings,events,big);w.addSpacer();if(big)text(w,info.warnings[0]||'Нажми для подробностей',10,info.color);return w;}
async function lifeSetup(){const s=lifeSettings(),a=new Alert();a.title='Life Flow · настройки';a.message='ПК: локальный IP и токен из PC Bridge v2. Важная дата — необязательно, ГГГГ-ММ-ДД.';a.addTextField('IP ПК (с портом при необходимости)',s.pcHost||'');a.addSecureTextField('Токен ПК',s.pcToken||'');a.addTextField('Название события',s.eventName||'');a.addTextField('Дата события',s.eventDate||'');a.addAction('Сохранить');a.addCancelAction('Отмена');if(await a.presentAlert()!==0)return;const host=clean(a.textFieldValue(0)),token=clean(a.textFieldValue(1)),eventDate=clean(a.textFieldValue(3));if((host&&!validPC(host))||(host&&!token)||(eventDate&&!validDate(eventDate))){const e=new Alert();e.title='Проверь поля';e.message='Нужны локальный IPv4, токен и корректная дата.';e.addAction('OK');await e.presentAlert();return;}try{if(token)Keychain.set('life_flow_pc_token_v1',token);else if(Keychain.contains('life_flow_pc_token_v1'))Keychain.remove('life_flow_pc_token_v1');}catch(_){const e=new Alert();e.title='Не удалось сохранить токен';e.addAction('OK');await e.presentAlert();return;}delete s.pcToken;delete s.rustId;saveLocal(LIFE_FILE,{...s,pcHost:host,eventName:clean(a.textFieldValue(2)),eventDate});}
async function calendarSetup(){const s=lifeSettings(),a=new Alert();a.title='Календарь iPhone';a.message='Life Flow читает названия и время событий локально, только после разрешения. Ничего не меняет.';a.addAction(s.calendar?'Выключить':'Включить');a.addCancelAction('Отмена');if(await a.presentAlert()!==0)return;const next={...s,calendar:!s.calendar};if(next.calendar)await lifeEvents(getNow(),next);delete next.pcToken;saveLocal(LIFE_FILE,next);}
async function lifeDetail(mode,now,gps,settings){if(NG_MODES.includes(mode)){await ngDetail(mode,now,settings);return;}if(mode==='wallet'){await bankMenu();return;}if(mode==='food'){await foodMenu();return;}const place=lifePlace(mode,gps);if(place){await tramDetails('both',place,now,gpsLabel(gps));return;}if(mode==='school'){await classDetails('both',now);return;}if(mode==='home'){const pc=await lifePC(settings),activity=activityInfo(pc,now,settings),b=phoneBattery();await presentDetails('Домашний режим','Life Flow · локальные данные',`<section><h2>iPhone</h2>${b?b.level+'%':'Нет данных'}</section><section><h2>ПК</h2>${pc.ok?'CPU '+pc.cpu+'% · RAM '+pc.ram+'%'+(pc.gpuTemp!=null?' · GPU '+pc.gpuTemp+'°':''):pc.configured?'Нет связи с PC Bridge':'Не подключён'}</section><section><h2>Smart Activity · ${esc(activity.title)}</h2><div class="name">${esc(activity.name)}</div><div class="muted">${esc(activity.sub)}</div></section>${pc.ok?`<section><h2>Сеть и видеокарта</h2>↓ ${pc.rx??'—'} Мбит/с · ↑ ${pc.tx??'—'} Мбит/с<br>GPU ${pc.gpu??'—'}%</section>`:''}<div class="foot">Для настройки запусти Life Flow в Scriptable.</div>`);return;}const events=await lifeEvents(now,settings),tomorrow=plusDays(midnight(now),1),lessons=daySchedule(tomorrow,'9c'),rows=mode==='evening'?eventForTomorrow(now,events):events.rows;await presentDetails(MODES_LIFE[mode],dateText(now),`<section><h2>Отсчёты</h2>${countdowns(now,settings).map(e=>`<div class="item"><div class="num">${e.days} д.</div><div class="name">${esc(e.name)}</div></div>`).join('')}</section>${mode==='evening'?'<section><h2>Завтра · 9C</h2>'+ (lessons.map(l=>`<div class="item"><div class="num">${hm(l.start)}</div><div class="name">${esc(l.subj)}</div></div>`).join('')||'Уроков нет')+'</section>':''}<section><h2>Календарь</h2>${rows.map(e=>`<div class="item"><div class="num">${dateText(getNow(new Date(e.start)))}</div><div class="name">${esc(e.title)}<div class="muted">${e.allDay?'Весь день':hm(getNow(new Date(e.start)))}</div></div></div>`).join('')||(events.error?'Нет доступа':events.enabled?'Нет событий':'Календарь выключен')}</section>`);}
async function lifeMenu(){const a=new Alert();a.title='Life Flow';a.message='Выбери действие. На главном экране режим меняется автоматически.';['Открыть текущий режим','Предпросмотр виджета','Настройки ПК / даты','Календарь iPhone','Разрешить GPS','Выбрать режим','Luminor · баланс','Фотодневник еды','Life Flow 3.1 · Control Center'].forEach(x=>a.addAction(x));a.addCancelAction('Закрыть');return await a.presentSheet();}
function needsGPS(mode,now,me){if(mode==='morning'||mode==='travel')return true;if(mode!=='auto')return false;return now.getUTCHours()>=5&&now.getUTCHours()<20&&(me?.kind==='before'||me?.kind==='after');}
function needsSchedule(mode,cards,details=false){return ['auto','morning','school','travel','evening','weekend','assistant','morningplan'].includes(mode)||(mode==='dashboard'&&(details||cards.some(k=>['tomorrow','assistant','morningplan'].includes(k))));}
function needsPC(mode,cards){return mode==='home'||mode==='music'||(mode==='dashboard'&&cards.some(k=>k==='pc'||k==='music'));}
function refreshDelay(mode,cards,n,ts){if(['morning','school','travel'].includes(mode))return MIN;if(mode==='focus'||(mode==='dashboard'&&cards.includes('focus'))){const f=ngFocus(n,ts);if(f.state==='running')return Math.max(1000,Math.min(MIN,f.end-ts));}if(mode==='love'||(mode==='dashboard'&&cards.includes('love')))return MIN;if(['home','music','wallet'].includes(mode)||(mode==='dashboard'&&cards.some(k=>k==='pc'||k==='music')))return 2*MIN;return 5*MIN;}
async function main(){
 const q=obj(args.queryParameters),action=args.widgetAction,force=!!action||q.refresh==='1',param=clean(args.widgetParameter).toLowerCase();
 if(action?.id==='life.mode.next')persistMode(nextMode(selectedMode(param)));
 if(!config.runsInWidget&&!action&&q.view==='modes'){await modeMenu(param);return;}
 const override=selectedMode(param);let settings=lifeSettings(),preview=false;
 if(!config.runsInWidget&&!action&&!force&&q.view!=='auto'&&q.view!=='preview'){
  const i=await lifeMenu();
  if(i===2){await lifeSetup();return;}if(i===3){await calendarSetup();return;}if(i===4){await lifeGPS(true);return;}if(i===5){await modeMenu(param);return;}if(i===6){await bankMenu();return;}if(i===7){await foodMenu();return;}if(i===8){await ngControl();return;}if(i===1)preview=true;else if(i!==0)return;
 }
 const legacyRefresh=!config.runsInWidget&&!action&&q.view==='preview'&&q.refresh==='1';
 const family=(config.runsInWidget||action)?(config.widgetFamily||'medium'):legacyRefresh&&['medium','large','extraLarge'].includes(q.refreshFamily)?q.refreshFamily:'medium',n=ngSettings(),cards=visibleCards(n,family);
 const requested=(!action&&(q.view==='auto'||legacyRefresh)&&has(MODES_LIFE,q.mode))?q.mode:override,details=!config.runsInWidget&&!action&&!force&&!preview&&q.view!=='preview';
 if(needsSchedule(requested,cards,details))await loadSchedule();
 let now=getNow(),me=requested==='auto'?lessonState(now,'9c',false):null;
 const gps=needsGPS(requested,now,me)?await lifeGPS(force||q.view==='auto'):null;
 if(gps){now=getNow();if(requested==='auto')me=lessonState(now,'9c',false);}
 const mode=lifeMode(now,me,gps,requested);
 if(details){await lifeDetail(mode,now,gps,settings);return;}
 const place=lifePlace(mode,gps);
 const [wx,tr,events,pc,bank]=await Promise.all([
  ['wallet','food'].includes(mode)?Promise.resolve(null):getWeather(force),
  place?getTransit(place,now,force):Promise.resolve(null),
  ['evening','weekend'].includes(mode)?lifeEvents(now,settings):Promise.resolve({rows:[]}),
  needsPC(mode,cards)?lifePC(settings):Promise.resolve({}),
  mode==='wallet'?sandboxRefresh(force):Promise.resolve(null)
 ]);
 sandboxView=bank;now=getNow();if(pc.ok)rememberPC(pc);
 const activity=mode==='home'?activityInfo(pc,now,settings):null;
 const widget=renderLife(now,mode,wx,tr?{...tr,gps}:null,settings,events,pc,activity,family,override);
 // Auto still checks at the old cadence to avoid delaying mode transitions.
 widget.refreshAfterDate=new Date(Date.now()+(requested==='auto'?MIN:refreshDelay(mode,cards,n,Date.now())));
 if(legacyRefresh){if(family==='extraLarge'&&typeof widget.presentExtraLarge==='function')await widget.presentExtraLarge();else if(family==='large')await widget.presentLarge();else await widget.presentMedium();}
 else if(config.runsInWidget||action||force)Script.setWidget(widget);else await widget.presentMedium();
}
await main();
