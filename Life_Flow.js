// FLOW-PAYLOAD life 5.2.0
// Life Flow 5.1 — Today and Weather Diagnostics. Scriptable payload loaded with FLOW_PROFILE.
// Recommended: medium or large Home Screen widget. No widget parameter required.
// Private timetable and route profile supplied by local installer.
const TZ = "Europe/Riga", MIN = 60000, DAY = 86400000;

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

function gpsLabel(gps){return !gps?'По времени':gps.source==='cache'?'GPS · кеш':gps.approx?'GPS ≈':'GPS';}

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
let weatherRead={source:'none',time:null,observed:null,reason:''};
const WEATHER_CODES=new Set([0,1,2,3,45,48,51,53,55,56,57,61,63,65,66,67,71,73,75,77,80,81,82,85,86,95,96,99]);
function isWeatherCode(code){return WEATHER_CODES.has(code);}
async function getWeather(force=false){
 const file='school_lite_weather_v2.json',cache=readLocal(file),now=Date.now(),age=now-cache?.ts;
 const usable=Number.isFinite(cache?.data?.t)&&isWeatherCode(cache.data.code)&&age>=0;
 if(!force&&usable&&age<15*MIN){weatherRead={source:'cache',time:cache.ts,observed:cache.data.observed,reason:''};return {...cache.data,stale:false};}
 let reason='Нет ответа от сервиса погоды';
 try{
  const req=new Request('https://api.open-meteo.com/v1/forecast?latitude='+encodeURIComponent(FLOW_PROFILE.weatherLat)+'&longitude='+encodeURIComponent(FLOW_PROFILE.weatherLon)+'&current=temperature_2m,apparent_temperature,weather_code,is_day&daily=sunrise,sunset&forecast_days=2&timezone=Europe%2FRiga');req.timeoutInterval=5;
  const response=await req.loadJSON(),x=response?.current;
  if(!Number.isFinite(x?.temperature_2m)||!isWeatherCode(x?.weather_code)){reason='Сервис не прислал температуру или корректный код погоды';throw Error('invalid weather');}
  const observed=typeof x.time==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(x.time)?x.time:null;
  const data={t:x.temperature_2m,feels:x.apparent_temperature,code:x.weather_code,day:x.is_day,observed,sun:list(response.daily?.time).map((date,i)=>({date,rise:response.daily.sunrise?.[i],set:response.daily.sunset?.[i]}))};
  const time=Date.now();saveLocal(file,{ts:time,data});weatherRead={source:'live',time,observed,reason:''};return data;
 }catch(_){
  if(usable&&Date.now()-cache.ts<180*MIN){weatherRead={source:'stale',time:cache.ts,observed:cache.data.observed,reason};return {...cache.data,stale:true};}
  weatherRead={source:'none',time:usable?cache.ts:null,observed:null,reason:reason+(usable?'; кэш старше 3 часов':'; свежего кэша нет')};return null;
 }
}
// Compact Liquid Glass UI: no nested, tall panels in the medium family.
const C={white:'#F8FAFF',muted:'#DCE6F3',soft:'#BCCBDD',blue:'#A5D1FF',pink:'#FFB9DF',green:'#98F0C3',yellow:'#FFE1A0',orange:'#FFD08D',red:'#FF9BA5',panel:'#FFFFFF'};
function text(p,v,size=12,color=C.white,weight='regular'){const t=p.addText(String(v));t.font=weight==='bold'?Font.boldSystemFont(size):weight==='medium'?Font.mediumSystemFont(size):Font.systemFont(size);t.textColor=new Color(color);t.lineLimit=1;t.minimumScaleFactor=.72;return t;}
function col(p){const s=p.addStack();s.layoutVertically();s.spacing=0;return s;}
function row(p){const s=p.addStack();s.layoutHorizontally();s.centerAlignContent();s.spacing=0;return s;}
function panel(p,width,padding=7,accent=null){const s=col(p),tone=accent||colorStyle.accent||C.blue;s.size=new Size(Math.max(32,width),0);s.cornerRadius=15;s.backgroundColor=new Color(colorStyle.glass!==false?mixHex('#18243A',tone,.25):'#142035',colorStyle.glass!==false?.46:.90);s.borderColor=new Color(tone,colorStyle.glow!==false?.40:.19);s.borderWidth=colorStyle.glow!==false?.8:.5;s.setPadding(padding,padding,padding,padding);return s;}
function symbol(p,name,size,color){try{const sf=SFSymbol.named(name);const im=p.addImage(sf.image);im.imageSize=new Size(size,size);im.tintColor=new Color(color);return im;}catch(_){return null;}}
function clamp(v){return Math.max(0,Math.min(1,Number(v)||0));}
function progress(p,value,color,width,height=3){try{const ctx=new DrawContext();ctx.size=new Size(width,height);ctx.opaque=false;ctx.respectScreenScale=true;ctx.setFillColor(new Color('#FFFFFF',.18));const track=new Path();track.addRoundedRect(new Rect(0,0,width,height),height/2,height/2);ctx.addPath(track);ctx.fillPath();const f=Math.round(width*clamp(value));if(f>0){ctx.setFillColor(new Color(color));const fill=new Path();fill.addRoundedRect(new Rect(0,0,f,height),Math.min(f/2,height/2),Math.min(f/2,height/2));ctx.addPath(fill);ctx.fillPath();}const im=p.addImage(ctx.getImage());im.imageSize=new Size(width,height);}catch(_){const s=row(p);s.size=new Size(width,height);s.backgroundColor=new Color(color,.25);}}

function actionURL(params){const url=URLScheme.forRunningScript();return url+(url.includes('?')?'&':'?')+Object.entries(params).map(([k,v])=>encodeURIComponent(k)+'='+encodeURIComponent(v)).join('&');}
function stateTitle(s){return {now:'Урок',break:'Перемена',before:'До уроков',after:'Уроки окончены',off:'Нет уроков'}[s.kind];}
function currentLabel(s){return s.current?subject(s.current.subj):stateTitle(s);}
function nextLabel(s,now){return s.upcoming?((ymd(s.upcoming.start)===ymd(now)?'':SHORT_DAYS[s.upcoming.start.getUTCDay()]+' ')+hm(s.upcoming.start)):'—';}
function nextText(s,now){return s.upcoming?`${nextLabel(s,now)} · ${subject(s.upcoming.subj)}`:'Нет уроков';}
function dayEnd(s,now){return s.last?`Конец в ${hm(s.last.end)}`:'Сегодня нет уроков';}

function lessonFraction(s,now){return s.current?clamp((+now-+s.current.start)/(+s.current.end-+s.current.start)):0;}

// Schedule dates use Riga wall-clock fields. Convert to an actual instant for WidgetDate.
function realDate(wall){let x=+wall;for(let i=0;i<4;i++){const delta=+wall-+getNow(new Date(x));if(Math.abs(delta)<1000)break;x+=delta;}return new Date(x);}
function timer(p,at,now,size,color){if(at==null)return text(p,'—',size,color,'bold');const date=realDate(new Date(at));if(+date<=Date.now()||typeof p.addDate!=='function')return text(p,duration(minutes(now,at)),size,color,'bold');const d=p.addDate(date);d.applyTimerStyle();d.font=Font.boldSystemFont(size);d.textColor=new Color(color);d.lineLimit=1;d.minimumScaleFactor=.7;return d;}
function dimensions(family){let sw=390;try{const s=Device.screenSize();sw=Math.min(s.width,s.height);}catch(_){}const sizes={320:292,360:310,375:329,390:338,393:338,402:344,414:360,428:364,430:364,440:376};const width=sizes[sw]|| (sw>=768?340:Math.min(338,Math.max(292,sw-54)));return {width:family==='small'?Math.floor((width-16)/2):width,big:family==='large'||family==='extraLarge'};}


function urgency(m){return m<=1?C.red:m<=5?C.yellow:m<=12?C.green:C.white;}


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

// Life Flow settings are separate from School Flow. No personal coordinates are saved.
const LIFE_FILE='life_flow_settings_v1.json';
const MODES_LIFE={morning:'Доброе утро',school:'Учебный день',travel:'Пора домой',home:'Домашний режим',evening:'Планы на завтра',weekend:'Свободный день',wallet:'Мои деньги',food:'Фотодневник еды',dashboard:'Моя панель',today:'Сегодня',love:'Love Flow',tasks:'Мои задачи',goals:'Копилка',focus:'Focus Flow',assistant:'Life Assistant',morningplan:'Умное утро'};
const ICONS_LIFE={morning:'sunrise.fill',school:'book.fill',travel:'tram.fill',home:'house.fill',evening:'moon.stars.fill',weekend:'calendar',wallet:'creditcard.fill',food:'fork.knife',dashboard:'square.grid.2x2.fill',today:'calendar',love:'heart.fill',tasks:'checklist',goals:'banknote.fill',focus:'timer',assistant:'sparkles',morningplan:'sunrise.fill'};
function lifeSettings(){const s=obj(readLocal(LIFE_FILE));try{if(Keychain.contains('life_flow_pc_token_v1'))s.pcToken=Keychain.get('life_flow_pc_token_v1');}catch(_){}return s;}
function nearestLife(location){const n=nearestStop(location);if(!n)return null;return {...n,near:distanceToStop(location.latitude,location.longitude,PLACES[n.key])<=650&&!n.approx};}
async function lifeGPS(force=false){const file='life_flow_zone_v1.json',cached=readLocal(file),age=Date.now()-cached?.ts,valid=cached&&has(PLACES,cached.key)&&age>=0&&age<5*MIN;if(!force&&valid&&age<60e3)return {...cached,source:'cache'};let t;try{Location.setAccuracyToHundredMeters();const p=await Promise.race([Location.current(),new Promise(r=>{t=Timer.schedule(4,false,()=>r(null));})]);const n=nearestLife(p);if(n){const data={...n,ts:Date.now()};saveLocal(file,data);return {...data,source:'gps'};}}catch(_){}finally{try{t?.invalidate();}catch(_){}}return valid?{...cached,source:'cache'}:null;}

function lifePlace(mode,gps){return mode==='morning'||mode==='travel'?(gps&&has(PLACES,gps.key)?PLACES[gps.key]:mode==='morning'?PLACES.krasta:PLACES.malnavas):null;}
function validDate(s){if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const d=new Date(s+'T00:00:00Z');return Number.isFinite(+d)&&ymd(d)===s;}
function countdowns(now,s){const year=now.getUTCFullYear(),today=midnight(now);const newYear=new Date(Date.UTC(year+1,0,1));const rows=[{name:'Новый год',date:ymd(newYear)}];for(const o of BASE_OVERRIDES){if(o.off&&o.from>=ymd(now))rows.push({name:o.reason||'Каникулы',date:o.from});}if(validDate(s.eventDate))rows.push({name:clean(s.eventName)||'Важная дата',date:s.eventDate});return rows.filter(x=>validDate(x.date)&&x.date>=ymd(today)).map(x=>({...x,days:Math.round((new Date(x.date+'T00:00:00Z')-today)/DAY)})).sort((a,b)=>a.days-b.days);}
function firstTomorrow(now){return daySchedule(plusDays(midnight(now),1),'9c')[0]||null;}
async function lifeEvents(now,s){if(!s.calendar)return {enabled:false,rows:[]};try{const start=realDate(midnight(now)),end=realDate(plusDays(midnight(now),8));const rows=await CalendarEvent.between(start,end);return {enabled:true,rows:list(rows).filter(x=>+x.endDate>Date.now()).sort((a,b)=>+a.startDate-+b.startDate).slice(0,30).map(x=>({title:clean(x.title)||'Событие',start:+x.startDate,end:+x.endDate,allDay:!!x.isAllDay}))};}catch(_){return {enabled:true,error:true,rows:[]};}}
function eventForTomorrow(now,events){const next=plusDays(midnight(now),1),day=ymd(next),start=+realDate(next);return events.rows.filter(e=>ymd(getNow(new Date(e.start)))===day||(+e.start<start&&+e.end>start));}
function validPC(host){const m=String(host||'').trim().match(/^(192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})(?::(\d{1,5}))?$/);return !!m&&m[1].split('.').every(x=>Number(x)<=255)&&(!m[2]||(Number(m[2])>0&&Number(m[2])<=65535));}
const metric=v=>Number.isFinite(v)&&v>=0?Math.round(v):null;
async function lifePC(s){if(!validPC(s.pcHost)||!s.pcToken)return {configured:false};try{const req=new Request('http://'+s.pcHost+(s.pcHost.includes(':')?'':':8765')+'/status');req.headers={'X-Life-Token':s.pcToken};req.timeoutInterval=6;const v=await req.loadJSON();if(!Number.isFinite(v.cpu)||!Number.isFinite(v.ram)||v.cpu<0||v.ram<0||v.cpu>100||v.ram>100)throw Error('data');return {configured:true,ok:true,cpu:Math.min(100,metric(v.cpu)),ram:Math.min(100,metric(v.ram)),gpu:metric(v.gpu),gpuTemp:Number.isFinite(v.gpu_temp)?Math.round(v.gpu_temp):null,version:v.version||1,activity:obj(v.activity),rx:metric(v.rx_mbps),tx:metric(v.tx_mbps)};}catch(_){return {configured:true,ok:false};}}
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
const MODE_ORDER=['auto','dashboard','today','morning','school','travel','home','evening','weekend','wallet','food','love','tasks','goals','focus','assistant','morningplan'];
const modeLabel=k=>k==='auto'?'Автоматически':MODES_LIFE[k]||'Автоматически';
function canonicalMode(v){return v==='music'?'home':v==='recap'?'tasks':v;}
function selectedMode(param){const v=canonicalMode((readLocal(MODE_FILE)||readLocal('life_flow5_beta_mode_v1.json'))?.mode),p=canonicalMode(param);return MODE_ORDER.includes(v)?v:MODE_ORDER.includes(p)?p:'auto';}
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

const NG_FILE='life_flow_nextgen_v1.json';
const NG_MODES=['dashboard','love','tasks','goals','focus','assistant','morningplan'];
const NG_CARDS=['today','pc','love','tasks','goals','tomorrow','focus','assistant','battery','music','morningplan'];
const NG_NAMES={today:'Сегодня',pc:'ПК',love:'Love Flow',tasks:'Задачи',goals:'Копилка',tomorrow:'Завтра',focus:'Focus',assistant:'Подсказки',battery:'iPhone',music:'Музыка',morningplan:'Умное утро'};
const NG_DEFAULT=['today','love','pc','tasks','tomorrow','goals','focus'];

function ngSettings(){return obj(readLocal(NG_FILE));}
function ngSave(patch){const next={...ngSettings(),...patch};const f=localFile(NG_FILE);f.fm.writeString(f.path,JSON.stringify(next));return next;}
function ngCards(n){const selected=[...new Set(list(n.cards).map(x=>x==='recap'?'tasks':x).filter(x=>NG_CARDS.includes(x)))];return selected.length?selected:NG_DEFAULT.slice();}
function visibleCards(n,family){return ngCards(n).slice(0,family==='small'?1:['large','extraLarge'].includes(family)?6:2);}
function ngInt(v,min,max){const t=String(v).trim();return /^\d+$/.test(t)&&Number(t)>=min&&Number(t)<=max?Number(t):null;}
function ngMoney(v){const x=parseBalance(v);return x!==null&&x>=0?Math.round(x*100):null;}
function ngTaskRows(n=ngSettings()){return list(n.tasks).filter(x=>x&&typeof x.id==='string'&&typeof x.name==='string').slice(0,100);}
function ngTaskStats(n,now){const rows=ngTaskRows(n),today=ymd(now);return {open:rows.filter(x=>!x.done),done:rows.filter(x=>x.done&&Number.isFinite(x.finished)&&ymd(getNow(new Date(x.finished)))===today).length,total:rows.length};}
async function ngInput(title,message,fields){const a=new Alert();a.title=title;a.message=message;for(const [label,value] of fields)a.addTextField(label,String(value??''));a.addAction('Сохранить');a.addCancelAction('Отмена');return await a.presentAlert()===0?fields.map((_,i)=>clean(a.textFieldValue(i))):null;}
async function ngChoose(title,message,options){const a=new Alert();a.title=title;a.message=message;options.forEach(x=>a.addAction(x));a.addCancelAction('Закрыть');return await a.presentSheet();}
// A deadline is a Riga local date/time; old rows without it remain valid.
function todayDue(raw){
 const m=clean(raw).match(/^(\d{4}-\d{2}-\d{2})(?:[ T]([01]\d|2[0-3]):([0-5]\d))?$/);
 if(!m||!validDate(m[1]))return null;
 const time=m[2]===undefined?'':m[2]+':'+m[3];
 return {date:m[1],time,ts:Date.parse(m[1]+'T'+(time||'23:59')+':00Z')+(time?0:MIN-1),value:m[1]+(time?' '+time:'')};
}
function todayTask(n){
 return ngTaskRows(n).filter(x=>!x.done).map(x=>({task:x,due:todayDue(x.deadline)}))
  .filter(x=>x.due).sort((a,b)=>a.due.ts-b.due.ts)[0]||null;
}
function todayDueLabel(due,now){
 const day=due.date===ymd(now)?'сегодня':due.date===ymd(plusDays(now,1))?'завтра':due.date.slice(8,10)+'.'+due.date.slice(5,7)+(due.date.slice(0,4)!==ymd(now).slice(0,4)?'.'+due.date.slice(0,4):'');
 return day+(due.time?' '+due.time:'');
}
function todayDeadlineValue(raw){
 const due=todayDue(raw);
 return due?due.value:raw?'':null;
}
async function ngTasks(){
 for(let step=0;step<30;step++){
  const n=ngSettings(),rows=ngTaskRows(n),display=rows.slice(0,25),now=getNow(),stats=ngTaskStats(n,now);
  const i=await ngChoose('Task Flow','Сегодня выполнено: '+stats.done+' · Осталось: '+stats.open.length+'. Нажми задачу для редактирования.',
   ['＋ Новая задача','Удалить выполненные',...display.map(x=>{const due=todayDue(x.deadline);return (x.done?'✓ ':due&&due.ts<+now?'! ':'○ ')+x.name+(due?' · '+todayDueLabel(due,now):'');})]);
  if(i<0)return;
  if(i===0){
   if(rows.length>=100){await notice('Список заполнен','Удали выполненные задачи.');continue;}
   const v=await ngInput('Новая задача','Дедлайн необязателен. Пример: 2026-12-10 18:00. Можно указать только дату.',[['Название',''],['Дедлайн (необязательно)','']]);
   if(!v?.[0])continue;
   const deadline=todayDeadlineValue(v[1]);
   if(deadline===''){await notice('Проверь дедлайн','Формат: ГГГГ-ММ-ДД или ГГГГ-ММ-ДД ЧЧ:ММ. Задача ещё не сохранена.');continue;}
   ngSave({tasks:[{id:String(Date.now())+'-'+Math.random().toString(36).slice(2,8),name:v[0].slice(0,100),done:false,created:Date.now(),deadline},...rows]});
  }else if(i===1){
   if(await ngChoose('Удалить выполненные?','Незавершённые останутся.',['Удалить'])===0)ngSave({tasks:rows.filter(x=>!x.done)});
  }else{
   const x=display[i-2];if(!x)continue;
   const due=todayDue(x.deadline);
   const a=await ngChoose(x.name,(x.done?'Выполнена':'В процессе')+(due?' · Дедлайн '+todayDueLabel(due,now):''),[x.done?'Вернуть в список':'Отметить выполненной','Переименовать','Изменить дедлайн','Удалить']);
   const patch=values=>ngSave({tasks:rows.map(y=>y.id===x.id?{...y,...values}:y)});
   if(a===0)patch({done:!x.done,finished:x.done?null:Date.now()});
   else if(a===1){const v=await ngInput('Название задачи','',[['Название',x.name]]);if(v?.[0])patch({name:v[0].slice(0,100)});}
   else if(a===2){
    const v=await ngInput('Дедлайн','Пример: 2026-12-10 18:00. Оставь пустым, чтобы убрать срок.',[['ГГГГ-ММ-ДД ЧЧ:ММ',due?.value||'']]);
    if(!v)continue;
    const deadline=todayDeadlineValue(v[0]);
    if(deadline==='')await notice('Проверь дедлайн','Введи корректную дату и время по Риге.');
    else patch({deadline});
   }else if(a===3)ngSave({tasks:rows.filter(y=>y.id!==x.id)});
  }
 }
}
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
async function ngLove(){const n=ngSettings(),l=loveElapsed(getNow()),i=await ngChoose(l.title,l.name+' · '+l.sub+'\n'+(n.loveNote||''),['Записать совместный план','Добавить фото','Посмотреть фото','Удалить фото','Оформление Love Flow']);
if(i===0){const v=await ngInput('Совместный план','Хранится на iPhone.',[['План',n.loveNote||'']]);if(v)ngSave({loveNote:v[0].slice(0,160)});}
const f=localFile('life_flow_love_photo_v1.jpg');if(i===1){try{const im=await Photos.fromLibrary();if(!im)return;const k=Math.min(1,600/Math.max(im.size.width,im.size.height)),w=Math.max(1,Math.round(im.size.width*k)),h=Math.max(1,Math.round(im.size.height*k)),d=new DrawContext();d.size=new Size(w,h);d.respectScreenScale=false;d.drawImageInRect(im,new Rect(0,0,w,h));f.fm.writeImage(f.path,d.getImage());}catch(_){await notice('Фото не сохранено','Проверь разрешения.');}}
else if(i===2){if(f.fm.fileExists(f.path))await QuickLook.present(f.fm.readImage(f.path));else await notice('Нет фото','Добавь фотографию.');}else if(i===3&&f.fm.fileExists(f.path)){if(await ngChoose('Удалить фото?','',['Удалить'])===0)f.fm.remove(f.path);}else if(i===4)await bloomLoveSettings();}
async function ngBuilder(){for(let z=0;z<20;z++){const n=ngSettings(),cards=ngCards(n),i=await ngChoose('Widget Builder','Порядок отмеченных карточек: '+cards.map(x=>NG_NAMES[x]).join(' · ')+'. Малый: 1, средний: 2, большой: до 6.',['Вернуть стандартные',...NG_CARDS.map(x=>(cards.includes(x)?'✓ ':'○ ')+NG_NAMES[x])]);if(i<0)return;if(i===0)ngSave({cards:NG_DEFAULT});else{const k=NG_CARDS[i-1];if(cards.includes(k)){if(cards.length===1){await notice('Оставь карточку','Нужна хотя бы одна.');continue;}ngSave({cards:cards.filter(x=>x!==k)});}else ngSave({cards:[...cards,k]});}}}


/* Color Edition — local artwork only, bounded caches, no external image services. */
const COLOR_MODES={
 morning:['#51214D','#B45D47','#FFCE91','sun'],morningplan:['#51214D','#B45D47','#FFCE91','sun'],
 school:['#20235E','#495BB8','#B8D3FF','orbit'],travel:['#103D3A','#258C73','#92FFD5','waves'],
 home:['#24215D','#6F46AA','#DCC7FF','orbit'],evening:['#251A55','#81448F','#F0C3FF','stars'],
 weekend:['#164661','#398C8C','#A5FFEA','waves'],today:['#293065','#774A9D','#D9C6FF','orbit'],wallet:['#153C32','#326A49','#B6F3A5','waves'],
 food:['#4B2630','#8F5136','#FFD19C','sun'],dashboard:['#192C50','#4D427B','#B8CDFF','orbit'],
 love:['#481C48','#A44279','#FFB9E0','heart'],tasks:['#423019','#806134','#FFE0A0','orbit'],
 goals:['#1C3C30','#437340','#C7F9A2','waves'],focus:['#332248','#6651A1','#DAC7FF','orbit'],
 assistant:['#173B50','#355D87','#A5E8FF','stars']
};
const COLOR_PRESETS={
 blossom:['#421E48','#A44F88','#FFBFE4','heart'],prism:['#24205C','#5754A8','#BFD8FF','orbit'],midnight:['#14243C','#34466A','#A5D1FF','stars'],aurora:['#15343C','#327363','#9DF5D0','waves'],
 rose:['#38243C','#815477','#FFC1E1','heart'],graphite:['#171B25','#353C4A','#D6DFEE','orbit'],
 cyberpunk:['#24183E','#713C88','#F1B5FF','orbit'],sunset:['#53283B','#9B5B46','#FFD39E','sun'],
 ocean:['#10314F','#326B8F','#A9E8FF','waves'],candy:['#492C58','#946A9E','#FFD1EF','heart'],
 neon:['#142B29','#41654B','#D5FF98','orbit'],winter:['#183653','#497FA0','#D7F2FF','snow'],
 newyear:['#163B35','#713C46','#FFE3A0','festive'],summer:['#184855','#8B6540','#FFE3A2','sun']
};
const COLOR_KEYS=['color','auto',...Object.keys(COLOR_PRESETS),'seasonal','custom'];
const COLOR_NAMES={color:'Color · по режимам',auto:'Weather · по погоде',blossom:'Blossom · романтика',prism:'Prism · цветное сияние',midnight:'Midnight',aurora:'Aurora',rose:'Rose',graphite:'Graphite',cyberpunk:'Cyberpunk',sunset:'Sunset',ocean:'Ocean',candy:'Candy',neon:'Neon',winter:'Winter',newyear:'New Year',summer:'Summer',seasonal:'Сезонная',custom:'Color Studio'};
const COLOR_DEFAULT=['#203550','#674575','#B6D7FF','orbit'];
function colorHex(v){const t=String(v??'').trim();return /^#?[0-9a-f]{6}$/i.test(t)?'#'+t.replace(/^#/,'').toUpperCase():null;}
function rgbHex(v){return colorHex(v).slice(1).match(/../g).map(x=>parseInt(x,16));}
function mixHex(a,b,t){const x=rgbHex(a),y=rgbHex(b);return '#'+x.map((v,i)=>Math.round(v+(y[i]-v)*clamp(t)).toString(16).padStart(2,'0')).join('');}
function colorContrast(c){const x=rgbHex(c).map(v=>{v/=255;return v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4);});return 1.05/(.05+.2126*x[0]+.7152*x[1]+.0722*x[2]);}
function darkenForText(c){let x=colorHex(c)||'#203550';for(let i=0;i<20&&colorContrast(x)<6;i++)x=mixHex(x,'#080B18',.12);return x;}
function lightAccent(c){let x=colorHex(c)||'#B6D7FF';for(let i=0;i<16&&colorContrast(x)>1.65;i++)x=mixHex(x,'#FFFFFF',.18);return x;}
function seasonKey(now){const m=now.getUTCMonth()+1,d=now.getUTCDate();return (m===12&&d>=15)||(m===1&&d<=7)?'newyear':[12,1,2].includes(m)?'winter':[6,7,8].includes(m)?'summer':[9,10,11].includes(m)?'sunset':'aurora';}
function colorPalette(n,mode,now){const t=mode==='love'&&n.loveTheme!==false?'blossom':n.theme||'color';let p=t==='color'?COLOR_MODES[mode]:t==='seasonal'?COLOR_PRESETS[seasonKey(now)]:t==='custom'&&Array.isArray(n.customColors)&&n.customColors.length===3&&n.customColors.every(colorHex)?[...n.customColors.map(colorHex),'orbit']:COLOR_PRESETS[t];p=p||COLOR_DEFAULT;return [darkenForText(p[0]),darkenForText(p[1]),lightAccent(p[2]),p[3]];}
function colorDims(family){return family==='small'?[360,360]:family==='large'||family==='extraLarge'?[600,620]:[600,286];}

function weatherType(wx){
 if(!isWeatherCode(wx?.code))return 'unknown';const c=wx.code;
 if(c===45||c===48)return 'fog';if(c>=95)return 'storm';
 if((c>=71&&c<=77)||c===85||c===86)return 'snow';
 if((c>=51&&c<=67)||(c>=80&&c<=82))return 'rain';
 return c>=1&&c<=3?'clouds':'clear';
}
function dynamicPalette(base,now,wx,theme='color'){
 const phase=daylightBand(now,wx),kind=weatherType(wx);
 // Weather theme uses the existing calibrated weather/time colors; all other themes retain their identity.
 let p=base.slice();
 if(theme==='auto'){const t=weatherTheme(now,wx);p=[darkenForText(t.colors[0]),darkenForText(t.colors[t.colors.length-1]),base[2],base[3]];}
 const phases={dawn:['#A05267','#D68B53',.44,.42],morning:['#467EAA','#6C9BCC',.22,.25],day:['#3472A0','#82B4CF',.27,.27],sunset:['#82417C','#D97A51',.44,.45],evening:['#21294F','#3C3A78',.40,.38],night:['#090F2C','#1D3156',.55,.50],deepnight:['#05091D','#151F42',.68,.58]};
 if(theme!=='auto'){const f=phases[phase]||phases.night;p[0]=mixHex(p[0],f[0],f[2]);p[1]=mixHex(p[1],f[1],f[3]);}
 const modifiers={clouds:['#69798B','#899EAD',.22],rain:['#243D62','#5A8098',.36],snow:['#355878','#A0BDD8',.32],storm:['#1F2047','#534571',.48],fog:['#627481','#A3B1BC',.31]};
 if(theme!=='auto'&&modifiers[kind]){const v=modifiers[kind];p[0]=mixHex(p[0],v[0],v[2]);p[1]=mixHex(p[1],v[1],v[2]);}
 p[2]=lightAccent(mixHex(p[2],phase==='dawn'||phase==='sunset'?'#FFE0AA':kind==='snow'?'#E7F5FF':kind==='rain'||kind==='storm'?'#B6DFFF':'#C9D7FF',.22));
 if(base[3]==='heart'){p[0]=mixHex(p[0],'#491E48',.36);p[1]=mixHex(p[1],'#9A426F',.38);p[2]=lightAccent(mixHex(p[2],'#FFB9DF',.65));p[3]='heart';}p[0]=darkenForText(p[0]);p[1]=darkenForText(p[1]);return p;
}

// The widget is a snapshot. Reuse an existing refresh rather than starting a timer.
function motionFrame(now,settings){return settings.motion!==false&&settings.decor!==false&&!settings.wallpaper?Math.floor(+now/30000)%240:0;}
function motionWrap(x,span){return ((x%span)+span)%span;}
function motionPoint(x,y,W,H,frame,speed,drift=0){return [motionWrap(x+frame*drift,W),motionWrap(y+frame*speed,H)];}
function motionWave(frame,offset=0){return Math.sin((frame+offset)*Math.PI/60);}


function paintPrecip(d,W,H,kind,frame,rich){
 if(!['rain','snow','storm'].includes(kind))return;
 let seed=kind==='snow'?117:317;const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 const rain=kind!=='snow',count=(rich?70:48)+(W>400?14:0),scale=Math.min(W,H)/300;
 const line=(x,y,x2,y2,c,a,w)=>{const p=new Path();p.move(new Point(x,y));p.addLine(new Point(x2,y2));d.addPath(p);d.setStrokeColor(new Color(c,a));d.setLineWidth(w);d.strokePath();};
 for(let i=0;i<count;i++){
  const edge=i%4<2,base=edge?(i%2?(0.83+rand()*.16):rand()*.17):rand();
  const [x,y]=motionPoint(base*W,rand()*H,W,H,frame,rain?15+i%4*3:2+i%4,edge?0:rain?-3:.6);
  if(rain){const len=(14+rand()*22)*scale,dx=len*.40,w=(1.9+rand()*2.2)*scale;
   if(edge)line(x,y,x-dx,y+len,'#588CC2',.29,w+2.6*scale);
   line(x,y,x-dx,y+len,'#C9ECFF',edge?.68:.27,w);
  }else{const r=(2.7+rand()*5.6)*scale;
   d.setFillColor(new Color('#F1FAFF',edge?.82:.37));d.fillEllipse(new Rect(x-r/2,y-r/2,r,r));
   if(edge&&i%8===0){line(x-r,y,x+r,y,'#EAF6FF',.52,1.3*scale);line(x,y-r,x,y+r,'#EAF6FF',.52,1.3*scale);}
  }
 }
}

/* Atmospheric scene renderer. One bounded bitmap per widget family, no remote art. */
function coloredArt(now,wx,family,p,decor=true,mode='dashboard',frame=0,density='cinema'){
 const [W,H]=colorDims(family),d=new DrawContext();d.size=new Size(W,H);d.respectScreenScale=false;d.opaque=true;
 const phase=daylightBand(now,wx),kind=weatherType(wx),night=['night','deepnight','evening'].includes(phase),golden=phase==='dawn'||phase==='sunset',cloudy=['clouds','rain','snow','fog','storm'].includes(kind),winter=p[3]==='snow'||p[3]==='festive',rich=density!=='minimal';
 const rect=(x,y,w,h,c,a=1)=>{d.setFillColor(new Color(c,a));d.fillRect(new Rect(x,y,w,h));};
 const dot=(x,y,w,h,c,a=1)=>{d.setFillColor(new Color(c,a));d.fillEllipse(new Rect(x,y,w,h));};
 const draw=(pts,c,a=.15,width=1.5,fill=false)=>{const path=new Path();path.move(new Point(...pts[0]));for(const q of pts.slice(1))path.addLine(new Point(...q));if(fill)path.addLine(new Point(...pts[0]));d.addPath(path);if(fill){d.setFillColor(new Color(c,a));d.fillPath();}else{d.setStrokeColor(new Color(c,a));d.setLineWidth(width);d.strokePath();}};
 const horizon=golden?mixHex(p[1],'#BA634A',.28):mixHex(p[1],night?'#35488B':'#6AADC8',.15);
 for(let y=0;y<H;y+=4){const t=y/H,c=t<.72?mixHex(p[0],horizon,t/.72):mixHex(horizon,p[1],(t-.72)/.28);rect(0,y,W,Math.min(4,H-y),c);}
 if(!decor)return d.getImage();
 let seed=317;const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
 const radius=Math.min(H*.16,W*.10),cx=W*(.82+.045*motionWave(frame)),cy=(golden?H*.65:H*.23)+H*.025*motionWave(frame,30);
 const glow=(x,y,r,c,a)=>{for(let i=8;i>=1;i--){const R=r*(1+i*.24);dot(x-R,y-R,2*R,2*R,c,a*(1-i*.075));}};
 if(rich){glow(W*.86,H*.44,H*.33,p[2],.024);glow(W*.18,H*.79,H*.27,p[3]==='heart'?'#EE79B3':'#7786FF',.016);if(golden)glow(cx,cy,H*.24,'#FFB77D',.027);for(let j=0;j<3;j++){const pts=[];for(let i=0;i<=30;i++)pts.push([W*i/30,H*(.17+j*.07)+H*.09*Math.sin(i*.22+j*.9+frame*.025)]);draw(pts,j%2?'#B59AFF':p[2],.07,5+j*3);draw(pts,j%2?'#CEB6FF':p[2],.10,1.3);}}
 if(night&&(!cloudy||kind==='clouds')){
  for(let i=0;i<(rich?47:20);i++){const x=rand()*W,y=rand()*H*.72,r=.9+rand()*2.2,a=(kind==='clouds'?.42:1)*(.18+.19*rand()+.065*(1+motionWave(frame,i*7)));dot(x,y,r,r,'#E7F2FF',a);if(rich&&i%13===0){draw([[x-r*1.6,y+r/2],[x+r*2.5,y+r/2]],'#E7F2FF',a*.7,.7);draw([[x+r/2,y-r*1.6],[x+r/2,y+r*2.5]],'#E7F2FF',a*.7,.7);}}
  if(rich&&p[3]==='waves'){for(let j=0;j<3;j++){const pts=[];for(let i=0;i<=36;i++)pts.push([W*i/36,H*(.18+j*.07)+H*.065*Math.sin(i*.18+j*.7+frame*.02)]);draw(pts,j%2?'#80E7C4':'#91B5FF',.11,4+j*2);}}
 }
 if(!cloudy||kind==='clouds'){
  const alpha=kind==='clouds'?.46:1,c=night?'#D8E9FF':'#FFD89C';
  glow(cx,cy,radius,c,.017*alpha);
  if(night){dot(cx-radius,cy-radius,2*radius,2*radius,c,.55*alpha);dot(cx-radius*.52,cy-radius*1.13,1.88*radius,1.88*radius,mixHex(p[0],horizon,cy/H/.72),1);}
  else{dot(cx-radius,cy-radius,2*radius,2*radius,c,.58*alpha);if(rich&&golden)for(let i=1;i<=3;i++)rect(cx-radius,cy+i*radius*.24,radius*2,1.3,'#FFE5B5',.12);}
 }
 if(cloudy){
  const n=kind==='fog'?5:kind==='clouds'?4:6;
  for(let i=0;i<n;i++){const scale=.7+rand()*.65,x=motionWrap((i+.3)*W/n+frame*(i%2?1.4:2.1),W+180)-135,y=H*(.07+rand()*.36)+H*.018*motionWave(frame,i*15),a=kind==='storm'?.20:kind==='fog'?.11:kind==='rain'?.19:.15;
   dot(x+6,y+10,156*scale,34*scale,'#0B162D',a*.9);dot(x,y,142*scale,34*scale,'#B3CBE1',a);dot(x+20*scale,y-16*scale,75*scale,49*scale,'#DAE8F4',a);dot(x+65*scale,y+3*scale,83*scale,30*scale,'#D6E4F1',a);}
 }
 if(winter&&kind!=='snow')for(let i=0;i<20;i++){const [x,y]=motionPoint(rand()*W,rand()*H,W,H,frame,2+i%4,.6),r=1.5+rand()*2.5;dot(x,y,r,r,'#F1F8FF',.27+rand()*.25);}
 if(kind==='fog')for(let i=0;i<7;i++){const y=H*(.17+i*.10)+H*.02*motionWave(frame,i*15);dot(-W*.14,y,W*1.26,H*.13,'#EFF5FA',.043);}
 if(kind==='storm'){const pts=[[W*.88,H*.13],[W*.82,H*.32],[W*.88,H*.29],[W*.80,H*.47]];draw(pts,'#C6B3FF',.16,9);draw(pts,'#E7D7FF',.64,2.1);draw([[W*.83,H*.35],[W*.90,H*.39],[W*.92,H*.46]],'#D7CBFF',.27,1);}
 // Layered horizon and mode silhouettes remain behind the glass cards.
 for(let layer=0;layer<3;layer++){const y=.76+layer*.085,pts=[[0,H]];for(let i=0;i<=18;i++){const x=i*W/18,h=H*(y+.038*Math.sin(i*.78+layer*2)+.021*Math.sin(i*1.65+layer));pts.push([x,h]);}pts.push([W,H]);draw(pts,['#24354B','#111D32','#080F20'][layer],[.25,.36,.53][layer],1,true);}
 if(mode==='school'){for(let i=0;i<7;i++){const x=W*(.40+i*.083),h=H*(.075+(i%4)*.035);rect(x,H-h,W*.07,h,'#101D34',.63);for(let j=0;j<3;j++)for(let k=0;k<2;k++)rect(x+W*.012+j*W*.018,H-h+8+k*7,3,3,p[2],.27);}}
 if(mode==='travel'||mode==='morning'){draw([[W*.32,H],[W*.72,H*.74],[W*.98,H]],'#0D1729',.45,1,true);for(const x of [.44,.56,.81,.94])draw([[W*x,H],[W*.72,H*.74]],'#B2E5D1',.23,1.8);for(let i=0;i<4;i++){const t=i/4;dot(W*(.71-.25*t),H*(.76+.22*t),2+t*3,2+t*3,'#FFE0A0',.32);}}
 if(mode==='home'){const x=W*.77,y=H*.75;draw([[x-7,y],[x+W*.075,y-H*.08],[x+W*.16+7,y]],'#101629',.58,1,true);rect(x,y,W*.16,H*.20,'#101629',.58);for(let j=0;j<2;j++){const wx=x+W*(.025+j*.065);glow(wx+5,y+9,9,'#FFD08D',.012);rect(wx,y+5,W*.037,H*.046,'#FFD39B',.24);}}
 if(p[3]==='waves'||p[3]==='orbit')for(let j=0;j<3;j++){const pts=[];for(let i=0;i<=32;i++)pts.push([i*W/32,H*(.68+j*.095)+Math.sin(i*.26+j*.5+frame*Math.PI/60)*H*.045]);draw(pts,p[2],.09,1.4);}
 if(mode==='love'||p[3]==='heart'){const heart=(x,y,r,a)=>{const pts=[];for(let i=0;i<=48;i++){const t=i*2*Math.PI/48;pts.push([x+r*.85*Math.pow(Math.sin(t),3),y-r*.052*(13*Math.cos(t)-5*Math.cos(2*t)-2*Math.cos(3*t)-Math.cos(4*t))]);}draw(pts,'#FF9BCB',a*.7,1,true);draw(pts,'#FFD6EF',a,1.7);};glow(W*.81,H*.39,H*.18,'#FF7EBA',.025);heart(W*.82,H*.39,H*.115,.43);heart(W*.70,H*.55,H*.060,.34);for(let j=0;j<(rich?12:5);j++){const x=W*(.07+.88*rand()),y=H*(.12+.78*rand()),r=3+rand()*5;heart(x,y,r,.17+rand()*.23);if(j%3===0){draw([[x-4,y],[x+4,y]],'#FFE1F4',.36,1);draw([[x,y-4],[x,y+4]],'#FFE1F4',.36,1);}}}
 if(p[3]==='festive')for(let i=0;i<11;i++){const x=10+i*(W-20)/10,y=7+6*Math.sin(i*.6);glow(x,y,3,i%2?p[2]:'#A9F4C9',.035);dot(x-2,y-2,4,4,i%2?p[2]:'#A9F4C9',.6);}
 paintPrecip(d,W,H,kind,frame,rich);
 // Top scrim preserves text readability on bright scenes.
 for(let y=0;y<Math.min(66,H*.25);y+=4)rect(0,y,W,4,'#080F20',.18*(1-y/Math.min(66,H*.25)));
 return d.getImage();
}

function colorGradient(w,p){const g=new LinearGradient();g.colors=[new Color(p[0]),new Color(p[1])];g.locations=[0,1];g.startPoint=new Point(0,0);g.endPoint=new Point(1,1);w.backgroundGradient=g;}
function colorWallpaperFile(){return localFile('life_color_wallpaper_v1.jpg');}
async function colorWallpaperMenu(){const f=colorWallpaperFile(),n=ngSettings(),i=await ngChoose('Фон виджета','Фото хранится только на iPhone. Поверх фото применяется затемнение.',['Выбрать фото',n.wallpaper?'Выключить фото':'Включить фото','Удалить фото']);
 if(i===0){try{const im=await Photos.fromLibrary();if(!im)return;const k=Math.min(1,900/Math.max(im.size.width,im.size.height)),W=Math.max(1,Math.round(im.size.width*k)),H=Math.max(1,Math.round(im.size.height*k)),d=new DrawContext();d.size=new Size(W,H);d.respectScreenScale=false;d.opaque=true;d.drawImageInRect(im,new Rect(0,0,W,H));f.fm.writeImage(f.path,d.getImage());ngSave({wallpaper:true,wallpaperRev:Date.now()});}catch(_){await notice('Не удалось сохранить','Проверь доступ к фото.');}}
 else if(i===1){if(!f.fm.fileExists(f.path)&&!n.wallpaper){await notice('Нет фото','Сначала выбери фотографию.');return;}ngSave({wallpaper:!n.wallpaper});}
 else if(i===2&&await ngChoose('Удалить фон?','Другие фото не затрагиваются.',['Удалить'])===0){if(f.fm.fileExists(f.path))f.fm.remove(f.path);ngSave({wallpaper:false,wallpaperRev:Date.now()});}}
function wallpaperArt(family,kind='unknown',frame=0,decor=true,rich=true){const f=colorWallpaperFile();if(!f.fm.fileExists(f.path))return null;const im=f.fm.readImage(f.path),[W,H]=colorDims(family),scale=Math.max(W/im.size.width,H/im.size.height),d=new DrawContext();d.size=new Size(W,H);d.opaque=true;d.respectScreenScale=false;const iw=im.size.width*scale,ih=im.size.height*scale;d.drawImageInRect(im,new Rect((W-iw)/2,(H-ih)/2,iw,ih));d.setFillColor(new Color('#080B18',.76));d.fillRect(new Rect(0,0,W,H));if(decor)paintPrecip(d,W,H,kind,frame,rich);return d.getImage();}
let colorStyle={accent:'#A5D1FF',glass:true,glow:true,rings:true,charts:true};

// An opaque backgroundGradient is painted above backgroundImage in Scriptable.
// Choose exactly one background. Cache I/O failures must not suppress drawing.
function ngBackground(w,now,wx,family,mode,sample=false){
 const n=sample?{...ngSettings(),wallpaper:false,decor:true,scene:'cinema',motion:false}:ngSettings(),base=colorPalette(n,mode,now),p=dynamicPalette(base,now,wx,mode==='love'&&n.loveTheme!==false?'blossom':n.theme||'color');
 colorStyle={accent:p[2],glass:n.glass!==false,glow:n.glow!==false,rings:n.rings!==false,charts:n.charts!==false,compact:n.density==='compact',scene:n.scene==='minimal'?'minimal':'cinema'};
 const kind=weatherType(wx),decor=n.decor!==false,precip=['rain','snow','storm'].includes(kind),frame=motionFrame(now,precip&&n.wallpaper?{...n,wallpaper:false}:n);
 const size=family==='small'?'small':['large','extraLarge'].includes(family)?'large':'medium',key=JSON.stringify(['bloom520',mode,p,daylightBand(now,wx),kind,decor,n.wallpaper===true,n.wallpaperRev||0,frame,colorStyle.scene]);
 let img=null,meta=null,picture=null,source='scene',reason='',viaCache=false;
 const result=()=>({source,weather:kind,reason,viaCache,decor,effect:decor&&source!=='gradient'&&precip?kind:null});
 const valid=im=>im?.size?.width>0&&im?.size?.height>0;
 if(!sample)try{
  img=localFile('life5_art_'+size+'.png');meta=localFile('life5_art_'+size+'.json');
  if(meta.fm.fileExists(meta.path)&&meta.fm.readString(meta.path)===key&&img.fm.fileExists(img.path)){
   picture=img.fm.readImage(img.path);
   if(valid(picture)){w.backgroundImage=picture;source=n.wallpaper?'photo':'scene';viaCache=true;return result();}
   picture=null;reason='Повреждён кэш изображения, фон пересоздан';
  }
 }catch(_){picture=null;reason='Кэш изображения недоступен, фон пересоздан';}
 let photoFailed=false;
 try{
  if(n.wallpaper){try{picture=wallpaperArt(family,kind,frame,decor,colorStyle.scene!=='minimal');}catch(_){picture=null;}if(valid(picture))source='photo';else{picture=null;photoFailed=true;reason='Фото фона не найдено или не открывается';}}
  if(!picture)picture=coloredArt(now,wx,family,p,decor,mode,frame,colorStyle.scene);
  if(!valid(picture))throw Error('empty image');
  w.backgroundImage=picture;
 }catch(_){colorGradient(w,p);source='gradient';reason=(photoFailed?reason+'; ':'')+'Не удалось отрисовать фоновое изображение';return result();}
 if(img&&meta&&!photoFailed){try{if(meta.fm.fileExists(meta.path))meta.fm.remove(meta.path);img.fm.writeImage(img.path,picture);meta.fm.writeString(meta.path,key);}catch(_){if(!reason)reason='Не удалось сохранить кэш фона';}}
 return result();
}

// A continuous preview runs only in an explicitly opened local WebView.
// No external assets, no private profile, no requests from HTML.
function liveSceneHTML(now,wx,p,animated=true){
 const kind=weatherType(wx),phase=daylightBand(now,wx),night=['night','deepnight','evening'].includes(phase),cloudy=['clouds','rain','snow','fog','storm'].includes(kind),winter=p[3]==='snow'||p[3]==='festive';
 const palette=p.slice(0,3).map(c=>colorHex(c)||'#203550');
 const label={clear:'Ясно',clouds:'Облачно',rain:'Дождь',snow:'Снег',fog:'Туман',storm:'Гроза',unknown:'Нет данных о погоде'}[kind];
 let seed=317;const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
 const f=n=>Number(n).toFixed(2),parts=[];
 if(!cloudy||kind==='clouds'){
  const c=night?'#E7F1FF':'#FFD89B',cy=phase==='dawn'||phase==='sunset'?240:78;
  parts.push('<g class="celestial"><circle cx="470" cy="'+cy+'" r="60" fill="'+c+'" opacity=".06"/><circle cx="470" cy="'+cy+'" r="45" fill="'+c+'" opacity=".12"/><circle cx="470" cy="'+cy+'" r="33" fill="'+c+'" opacity=".64"/>'+(night?'<circle cx="487" cy="'+(cy-12)+'" r="32" fill="'+palette[0]+'"/>':'')+'</g>');
  if(night)for(let i=0;i<34;i++){parts.push('<circle class="star" style="animation-delay:-'+f(rand()*6)+'s" cx="'+f(rand()*600)+'" cy="'+f(rand()*210)+'" r="'+f(.7+rand()*1.8)+'" fill="#EEF6FF" opacity=".45"/>');}
 }
 if(cloudy)for(let i=0;i<6;i++){const x=i*120-80,y=36+rand()*130,dur=28+rand()*24;parts.push('<g class="cloud" style="animation-duration:'+f(dur)+'s;animation-delay:-'+f(rand()*dur)+'s" opacity="'+(kind==='storm'?'.33':'.21')+'"><ellipse cx="'+f(x)+'" cy="'+f(y)+'" rx="66" ry="19" fill="#D6E6F4"/><ellipse cx="'+f(x+18)+'" cy="'+f(y-12)+'" rx="35" ry="25" fill="#EFF6FF"/><ellipse cx="'+f(x+54)+'" cy="'+f(y+4)+'" rx="38" ry="17" fill="#C5D8E9"/></g>');}
 if(kind==='rain'||kind==='storm')for(let i=0;i<50;i++){const x=rand()*600,dur=.7+rand()*.55;parts.push('<path class="rain" style="animation-duration:'+f(dur)+'s;animation-delay:-'+f(rand()*dur)+'s" d="M'+f(x)+' '+f(animated?-14:rand()*360)+' l-5 18" stroke="#C1E8FF" stroke-width="1.5" opacity=".48"/>');}
 if(kind==='snow'||winter)for(let i=0;i<48;i++){const x=rand()*600,dur=5+rand()*8;parts.push('<circle class="snow" style="animation-duration:'+f(dur)+'s;animation-delay:-'+f(rand()*dur)+'s" cx="'+f(x)+'" cy="'+f(animated?-6:rand()*360)+'" r="'+f(1+rand()*2.1)+'" fill="#F1F8FF" opacity=".67"/>');}
 if(kind==='fog')for(let i=0;i<5;i++)parts.push('<rect class="fog" x="-60" y="'+(70+i*48)+'" width="720" height="22" rx="11" fill="#EEF6FF" opacity=".07" style="animation-delay:-'+i*3+'s"/>');
 if(kind==='storm')parts.push('<path d="M510 42 L466 112 L495 104 L451 180" fill="none" stroke="#E4D7FF" stroke-width="4" opacity=".53"/>');
 if(night&&!cloudy&&p[3]==='waves')parts.push('<path class="fog" d="M0 80 Q150 15 300 88 T600 55" fill="none" stroke="#80E7C4" stroke-width="18" opacity=".15"/><path class="fog" d="M0 110 Q150 60 300 120 T600 90" fill="none" stroke="#A5B6FF" stroke-width="9" opacity=".13"/>');
 if(p[3]==='heart')parts.push('<path class="celestial" d="M480 254 C440 221 431 201 450 188 Q469 174 480 195 Q495 174 514 188 C536 207 513 231 480 254Z" fill="'+palette[2]+'" opacity=".32"/>');
 const style=animated?'':'*{animation:none!important}';
 return '<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'"><style>body{margin:0;background:#101725;color:white;font:16px -apple-system,sans-serif;display:flex;flex-direction:column;justify-content:center;align-items:center;min-height:100vh;padding:24px;box-sizing:border-box} .scene{width:100%;max-width:640px;border-radius:26px;overflow:hidden;position:relative;box-shadow:0 12px 36px #0005}svg{display:block;width:100%;height:auto}.copy{position:absolute;inset:20px;pointer-events:none}.tag{font-size:12px;letter-spacing:2px;color:'+palette[2]+'}h1{font-size:36px;margin:12px 0 3px}p{color:#d2dae8;font-size:13px;line-height:1.55}.cloud{animation:drift 35s linear infinite}.rain{animation:fall 1s linear infinite}.snow{animation:snowfall 8s linear infinite}.star{animation:twinkle 6s ease-in-out infinite}.celestial{animation:float 20s ease-in-out infinite}.fog{animation:mist 17s ease-in-out infinite}@keyframes drift{from{transform:translateX(-720px)}to{transform:translateX(720px)}}@keyframes fall{from{transform:translate(12px,-20px)}to{transform:translate(-80px,390px)}}@keyframes snowfall{from{transform:translate(0,-10px)}to{transform:translate(30px,390px)}}@keyframes twinkle{0%,100%{opacity:.16}50%{opacity:.7}}@keyframes float{0%,100%{transform:translate(-6px,0)}50%{transform:translate(10px,-7px)}}@keyframes mist{0%,100%{transform:translateX(-20px)}50%{transform:translateX(20px)}}@media(prefers-reduced-motion:reduce){*{animation:none!important}}'+style+'</style></head><body><div class="scene"><svg viewBox="0 0 600 360" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="'+palette[0]+'"/><stop offset="100%" stop-color="'+palette[1]+'"/></linearGradient></defs><rect width="600" height="360" fill="url(#sky)"/>'+parts.join('')+'<path d="M0 310 L110 276 L228 319 L365 269 L490 313 L600 289 V360 H0Z" fill="#101A30" opacity=".5"/><path d="M0 337 L125 314 L245 344 L380 311 L600 335 V360 H0Z" fill="#080F1E" opacity=".55"/></svg><div class="copy"><div class="tag">FLOW 5.2 · BLOOM</div><h1>'+hm(now)+'</h1><p>'+label+' · '+(Number.isFinite(wx?.t)?temp(wx.t):'—')+'</p></div></div><p>Плавная анимация в предпросмотре. На домашнем экране кадры меняются только при обновлении виджета.</p></body></html>';
}
async function liveBackgroundPreview(){
 const now=getNow(),wx=await getWeather(false),n=ngSettings(),mode=selectedMode(''),p=dynamicPalette(colorPalette(n,mode==='auto'?'dashboard':mode,now),now,wx,mode==='love'&&n.loveTheme!==false?'blossom':n.theme||'color');
 const w=new WebView();await w.loadHTML(liveSceneHTML(now,wx,p,n.motion!==false&&n.decor!==false));await w.present();
}


async function visualSettings(){const n=ngSettings(),i=await ngChoose('Flow 5.2 · Visual Studio','Выбери насыщенность фона и плотность карточек.',['Кино · насыщенный фон','Minimal · спокойный фон','Комфорт · стандартные карточки','Compact · компактные карточки']);if(i===0)ngSave({scene:'cinema'});else if(i===1)ngSave({scene:'minimal'});else if(i===2)ngSave({density:'comfort'});else if(i===3)ngSave({density:'compact'});}

async function ngTheme(){for(let step=0;step<12;step++){const n=ngSettings(),i=await ngChoose('Flow 5.2 · Visual Studio','Текущая тема: '+(COLOR_NAMES[n.theme||'color']||'Color'),['Выбрать тему','Color Studio · свои цвета','Фото на фоне','Графические эффекты','Живой предпросмотр','Стиль интерфейса']);if(i<0)return;
 if(i===0){const k=await ngChoose('Темы','Каждая тема сохраняется локально.',COLOR_KEYS.map(x=>COLOR_NAMES[x]));if(k>=0){if(COLOR_KEYS[k]==='custom'){await colorStudio();}else ngSave({theme:COLOR_KEYS[k]});}}
 else if(i===1)await colorStudio();else if(i===2)await colorWallpaperMenu();else if(i===4)await liveBackgroundPreview();else if(i===5)await visualSettings();else if(i===3){const keys=['glass','glow','decor','rings','charts','motion'],names=['Цветное стекло','Мягкое свечение','Декор / погода','Кольца прогресса','Мини-графики ПК','Движение фона'],j=await ngChoose('Эффекты','Можно отключить отдельные эффекты для экономии ресурсов.',keys.map((k,x)=>(n[k]!==false?'✓ ':'○ ')+names[x]));if(j>=0)ngSave({[keys[j]]:n[keys[j]]===false});}}}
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
if(k==='tasks'){const t=ngTaskStats(n,now);return {title:'ЗАДАЧИ',icon:'checklist',color:C.yellow,name:t.open.length+' осталось',sub:t.done+' сегодня выполнено',fraction:t.open.length+t.done?t.done/(t.open.length+t.done):null,to:'tasks'};}
if(k==='goals'){const g=ngGoal(n);return {title:'КОПИЛКА',icon:'banknote.fill',color:C.green,name:g?Math.min(100,Math.round(100*g.saved/g.target))+'%':'Добавь цель',sub:g?g.name:'Личные накопления',fraction:g?g.saved/g.target:null,to:'goals'};}
if(k==='tomorrow'){const tom=firstTomorrow(now);return {title:'ЗАВТРА',icon:'book.fill',color:C.blue,name:tom?hm(tom.start):'Нет уроков',sub:tom?subject(tom.subj):'Свободный день',to:'evening'};}
if(k==='focus'){const f=ngFocus(n);return {title:'FOCUS',icon:'timer',color:C.orange,name:f.state==='running'?duration(f.left):f.state==='finished'?'Завершён':'Начать',sub:f.state==='running'?'До '+hm(getNow(new Date(f.end))):'Таймер учёбы',to:'focus',fraction:f.state==='running'?Math.max(0,(f.end-Date.now())/(f.end-f.start)):null};}
if(k==='battery'){const b=phoneBattery();return {title:'IPHONE',icon:'battery.75percent',color:batteryColor(b),name:b?b.level+'%':'—',sub:b?.charging?'Заряжается':'Батарея',fraction:b?b.level/100:null,to:'home'};}
if(k==='music')return {title:'MUSIC FLOW',icon:'music.note',color:C.pink,...ngMusic(pc),to:'home'};

if(k==='morningplan')return {title:'УМНОЕ УТРО',icon:'sunrise.fill',color:C.yellow,...ngMorning(now,n,wx),to:'morningplan'};
return {title:'LIFE ASSISTANT',icon:'sparkles',color:C.blue,...ngTip(now,n,wx),to:'assistant'};
}

async function ngDetail(mode,now,settings){if(mode==='love')return await ngLove();if(mode==='tasks')return await ngTasks();if(mode==='goals')return await ngGoals();if(mode==='focus')return await ngFocusMenu();if(mode==='morningplan')return await ngMorningMenu(now,await getWeather(false));if(mode==='assistant'){const d=ngTip(now,ngSettings(),await getWeather(false));return await notice('Life Assistant',d.name+'\n'+d.sub+'\nЛокальные правила, не генеративный ИИ.');}
return await ngControl();}


const WEATHER_DIAG_FILE='life5_weather_diagnostics_v1.json';
function rememberWidgetWeather(family,mode,wx,bg){
 const all=obj(readLocal(WEATHER_DIAG_FILE));
 saveLocal(WEATHER_DIAG_FILE,{...all,[family]:{rendered:Date.now(),mode,background:bg,code:wx?.code??null,t:wx?.t??null,weatherRead:{...weatherRead}}});
}
function weatherDiagTime(ts){if(!Number.isFinite(ts))return '—';const d=getNow(new Date(ts));return dateText(d)+' '+hm(d);}
function weatherDiagLines(row){
 const bg=obj(row.background),read=obj(row.weatherRead),data={code:row.code,t:row.t};
 const source={scene:'сцена',photo:'фото',gradient:'запасной градиент'}[bg.source]||'—';
 const observed=isWeatherCode(row.code)?weatherLabel(data)+' · '+temp(row.t)+' · код '+row.code:'нет данных';
 const weatherSource={live:'сервис',cache:'свежий кэш',stale:'устаревший кэш',none:'нет данных'}[read.source]||'—';
 const reasons=[read.reason,bg.reason,bg.decor===false?'эффекты выключены в настройках':null].filter(Boolean);
 const stamp=typeof read.observed==='string'?read.observed.slice(8,10)+'.'+read.observed.slice(5,7)+' '+read.observed.slice(11,16):null;
 const effect={rain:'дождь',snow:'снег',storm:'гроза'}[bg.effect]||'нет осадков на фоне';
 return ['Погода: '+observed+' ('+weatherSource+')','Получена: '+weatherDiagTime(read.time)+(stamp?' · данные за '+stamp:''),'Фон: '+source+(bg.viaCache?' (из кэша)':'')+' · '+effect,'Причина: '+(reasons.join('; ')||'резерв не потребовался')];
}
async function lifeDiagnostics(){
 await loadSchedule();const now=getNow(),settings=lifeSettings();
 const rows=obj(readLocal(WEATHER_DIAG_FILE));
 const last=Object.entries(rows).filter(([,v])=>Number.isFinite(v?.rendered)).sort(([,a],[,b])=>b.rendered-a.rendered)[0];
 const [wx,pc]=await Promise.all([getWeather(true),lifePC(settings)]);
 const lastLines=last?['Виджет: '+weatherDiagTime(last[1].rendered)+' · '+({small:'малый',medium:'средний',large:'большой',extraLarge:'очень большой'}[last[0]]||last[0]),...weatherDiagLines(last[1])]:['Виджет ещё не отрисован. Добавь его на домашний экран, чтобы здесь появился отчёт.'];
 await notice('Диагностика Life Flow',['Версия: 5.2.0',...lastLines,'','Данные сейчас (не заменяют снимок виджета):',...weatherDiagLines({code:wx?.code,t:wx?.t,weatherRead}).filter((_,i)=>i<2||i===3&&!!weatherRead.reason),'ПК: '+(pc.ok?'доступен':pc.configured?'нет связи':'не настроен'),'Расписание: '+daySchedule(now,'9c').length+' уроков сегодня','Обновление на экране зависит от iOS.'].join('\n'));
}

// A widget action runs main with force=true, bypassing normal data cache TTLs.

const SHORT_MODES={morning:'Утро',school:'Школа',travel:'Дорога',home:'Дома',evening:'Завтра',weekend:'Выходной',wallet:'Баланс',food:'Еда',dashboard:'Панель',today:'Сегодня',love:'Love Flow',tasks:'Задачи',goals:'Копилка',focus:'Focus',assistant:'Подсказки',morningplan:'Умное утро'};
function lifeControl(p,family,id,label,icon,fallback){
 if(family.startsWith('accessory')||(family==='small'&&typeof p.setAction!=='function'))return false;
 const b=p.addStack(),side=family==='small'?24:28,iconSize=family==='small'?12:14;
 b.size=new Size(side,side);b.layoutHorizontally();b.centerAlignContent();b.spacing=0;b.setPadding(0,0,0,0);
 b.cornerRadius=side/2;b.backgroundColor=new Color(mixHex('#17263C',colorStyle.accent,.32),.80);b.borderColor=new Color(colorStyle.accent,.42);b.borderWidth=.7;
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
 if(!wx||wx.stale)warnings.push(wx?'Погода из кэша':'Нет погоды');
 if(tr&&tr.source==='cache')warnings.push('Транспорт из кэша');
 if(tr&&tr.source==='plan')warnings.push('Транспорт по расписанию');
 if((mode==='home'||(mode==='dashboard'&&cards.some(k=>k==='pc'||k==='music')))&&pc?.configured&&!pc.ok)warnings.push('ПК без связи');
 if(events?.error)warnings.push('Нет доступа к календарю');
 if(mode==='wallet'&&bank&&!bank.ok)warnings.push(bank.error||'Нет связи с Sandbox');
 return {warnings,color:warnings.length?C.yellow:C.muted};
}

function weatherLabel(wx){return ({clear:'Ясно',clouds:'Облачно',rain:'Дождь',snow:'Снег',fog:'Туман',storm:'Гроза',unknown:'Нет погоды'})[weatherType(wx)];}
function statusChip(parent,label,color,small=false){const b=row(parent);b.cornerRadius=6;b.backgroundColor=new Color(color,.14);b.borderColor=new Color(color,.22);b.borderWidth=.5;b.setPadding(2,5,2,5);const v=text(b,label,small?7:8,color,'bold');v.minimumScaleFactor=.8;return b;}


function batteryColor(b){return b?.charging?C.green:b&&b.level<=20?C.red:b&&b.level<=40?C.yellow:C.green;}

async function lifeSetup(){const s=lifeSettings(),a=new Alert();a.title='Life Flow · настройки';a.message='ПК: локальный IP и токен из PC Bridge v2. Важная дата — необязательно, ГГГГ-ММ-ДД.';a.addTextField('IP ПК (с портом при необходимости)',s.pcHost||'');a.addSecureTextField('Токен ПК',s.pcToken||'');a.addTextField('Название события',s.eventName||'');a.addTextField('Дата события',s.eventDate||'');a.addAction('Сохранить');a.addCancelAction('Отмена');if(await a.presentAlert()!==0)return;const host=clean(a.textFieldValue(0)),token=clean(a.textFieldValue(1)),eventDate=clean(a.textFieldValue(3));if((host&&!validPC(host))||(host&&!token)||(eventDate&&!validDate(eventDate))){const e=new Alert();e.title='Проверь поля';e.message='Нужны локальный IPv4, токен и корректная дата.';e.addAction('OK');await e.presentAlert();return;}try{if(token)Keychain.set('life_flow_pc_token_v1',token);else if(Keychain.contains('life_flow_pc_token_v1'))Keychain.remove('life_flow_pc_token_v1');}catch(_){const e=new Alert();e.title='Не удалось сохранить токен';e.addAction('OK');await e.presentAlert();return;}delete s.pcToken;delete s.rustId;saveLocal(LIFE_FILE,{...s,pcHost:host,eventName:clean(a.textFieldValue(2)),eventDate});}
async function calendarSetup(){const s=lifeSettings(),a=new Alert();a.title='Календарь iPhone';a.message='Life Flow читает названия и время событий локально, только после разрешения. Ничего не меняет.';a.addAction(s.calendar?'Выключить':'Включить');a.addCancelAction('Отмена');if(await a.presentAlert()!==0)return;const next={...s,calendar:!s.calendar};if(next.calendar)await lifeEvents(getNow(),next);delete next.pcToken;saveLocal(LIFE_FILE,next);}
async function lifeDetail(mode,now,gps,settings){if(NG_MODES.includes(mode)){await ngDetail(mode,now,settings);return;}if(mode==='wallet'){await bankMenu();return;}if(mode==='food'){await foodMenu();return;}const place=lifePlace(mode,gps);if(place){await tramDetails('both',place,now,gpsLabel(gps));return;}if(mode==='school'){await classDetails('both',now);return;}if(mode==='home'){const pc=await lifePC(settings),activity=activityInfo(pc,now,settings),b=phoneBattery();await presentDetails('Домашний режим','Life Flow · локальные данные',`<section><h2>iPhone</h2>${b?b.level+'%':'Нет данных'}</section><section><h2>ПК</h2>${pc.ok?'CPU '+pc.cpu+'% · RAM '+pc.ram+'%'+(pc.gpuTemp!=null?' · GPU '+pc.gpuTemp+'°':''):pc.configured?'Нет связи с PC Bridge':'Не подключён'}</section><section><h2>Smart Activity · ${esc(activity.title)}</h2><div class="name">${esc(activity.name)}</div><div class="muted">${esc(activity.sub)}</div></section>${pc.ok?`<section><h2>Сеть и видеокарта</h2>↓ ${pc.rx??'—'} Мбит/с · ↑ ${pc.tx??'—'} Мбит/с<br>GPU ${pc.gpu??'—'}%</section>`:''}<div class="foot">Для настройки запусти Life Flow в Scriptable.</div>`);return;}const events=await lifeEvents(now,settings),tomorrow=plusDays(midnight(now),1),lessons=daySchedule(tomorrow,'9c'),rows=mode==='evening'?eventForTomorrow(now,events):events.rows;await presentDetails(MODES_LIFE[mode],dateText(now),`<section><h2>Отсчёты</h2>${countdowns(now,settings).map(e=>`<div class="item"><div class="num">${e.days} д.</div><div class="name">${esc(e.name)}</div></div>`).join('')}</section>${mode==='evening'?'<section><h2>Завтра · 9C</h2>'+ (lessons.map(l=>`<div class="item"><div class="num">${hm(l.start)}</div><div class="name">${esc(l.subj)}</div></div>`).join('')||'Уроков нет')+'</section>':''}<section><h2>Календарь</h2>${rows.map(e=>`<div class="item"><div class="num">${dateText(getNow(new Date(e.start)))}</div><div class="name">${esc(e.title)}<div class="muted">${e.allDay?'Весь день':hm(getNow(new Date(e.start)))}</div></div></div>`).join('')||(events.error?'Нет доступа':events.enabled?'Нет событий':'Календарь выключен')}</section>`);}

function needsGPS(mode,now,me){if(mode==='morning'||mode==='travel')return true;if(mode!=='auto')return false;return now.getUTCHours()>=5&&now.getUTCHours()<20&&(me?.kind==='before'||me?.kind==='after');}

function needsPC(mode,cards){return mode==='home'||(mode==='dashboard'&&cards.some(k=>k==='pc'||k==='music'));}
function refreshDelay(mode,cards,n,ts){if(['today','morning','school','travel'].includes(mode)||(mode==='dashboard'&&cards.includes('today')))return MIN;if(mode==='focus'||(mode==='dashboard'&&cards.includes('focus'))){const f=ngFocus(n,ts);if(f.state==='running')return Math.max(1000,Math.min(MIN,f.end-ts));}if(mode==='love'||(mode==='dashboard'&&cards.includes('love')))return MIN;if(['home','wallet'].includes(mode)||(mode==='dashboard'&&cards.some(k=>k==='pc'||k==='music')))return 2*MIN;return 5*MIN;}

// Life Flow 5 — new native layout engine and explicit snapshot model.
// Existing data adapters / editing menus are reused to preserve local data.
const V5_LABELS={dashboard:'Моя панель',today:'Сегодня',morning:'До школы',school:'Учёба',travel:'Дорога домой',home:'Дома',evening:'Планы на завтра',weekend:'Свободный день',wallet:'Баланс',food:'Фотодневник',love:'Вместе',tasks:'Мои задачи',goals:'Копилка',focus:'Фокус',assistant:'Подсказка дня',morningplan:'Умное утро'};
function v5Mode(now,me,gps,requested){
 if(has(MODES_LIFE,requested))return requested;
 const h=now.getUTCHours();
 if(me?.kind==='now'||me?.kind==='break')return 'school';
 if(h<5||h>=20)return 'evening';
 if(me?.kind==='before')return 'morning';
 if(me?.kind==='off')return 'weekend';
 if(me?.kind==='after'){if(gps?.near&&gps.key==='malnavas')return 'travel';if(gps?.near&&gps.key==='krasta')return 'home';return h<16?'travel':'home';}
 return 'home';
}
function v5NextSchool(now,cls='9c'){
 for(let i=0;i<=120;i++){const first=daySchedule(plusDays(midnight(now),i),cls)[0];if(first&&first.start>now)return first;}
 return null;
}
function v5DayLabel(date,now){return ymd(date)===ymd(now)?'Сегодня':ymd(date)===ymd(plusDays(now,1))?'Завтра':SHORT_DAYS[date.getUTCDay()]+' '+dateText(date);}
function v5Duration(at,now){if(!Number.isFinite(+at)||at==null)return '—';const m=minutes(now,at);return m===0?'Сейчас':m>=60?duration(m):m+' мин';}
function todayStop(){return PLACES.krasta||null;}
function todayTransitRequest(now,force=false){
 const first=daySchedule(now,'9c')[0],place=todayStop();
 return first&&first.start>now&&first.start-now<=180*MIN&&place
  ?v5Safe('today transport',()=>getTransit(place,now,force),{place,rows:[],source:'plan'})
  :Promise.resolve(null);
}
function todayTrip(now,first,n,wx,tr){
 if(!first||first.start<=now)return null;
 const walk=ngInt(n.walk??10,0,60)??10,ride=ngInt(n.ride??25,1,120)??25,buffer=ngInt(n.buffer??10,0,45)??10;
 const extra=wx&&!wx.stale&&(['rain','storm','snow'].includes(weatherType(wx))||wx.t<=-5)?5:0;
 const limit=+first.start-(ride+buffer+extra)*MIN, fallbackLeave=limit-walk*MIN;
 // Allow enough time to walk to the stop; never recommend a trip already out of reach.
 const reachable=+now+walk*MIN,place=tr?.place||todayStop(),day=midnight(now);
 let plan=[];
 if(place){try{plan=timetable(place,day);}catch(_){}}
 const predicted=list(tr?.rows).filter(t=>t&&['7','14'].includes(t.route)&&Number.isFinite(t.at)&&t.at>=+now)
  .map(t=>({...t,source:tr.source==='cache'?'Кэш':'Прогноз'}));
 const observedRoutes=new Set(predicted.map(t=>t.route));
 // When a route has predictions, don't offer a static time as though its delay didn't happen.
 const scheduled=plan.filter(t=>!observedRoutes.has(t.route)&&['7','14'].includes(t.route)&&Number.isFinite(t.at))
  .map(t=>({...t,source:'План'}));
 const choices=[...predicted,...scheduled].filter(t=>t.at>=reachable).sort((a,b)=>a.at-b.at);
 // Prefer direct predictions to planned times; within a source choose the latest feasible trip.
 const rank={'Прогноз':0,'Кэш':1,'План':2};
 const inTime=choices.filter(t=>t.at<=limit).sort((a,b)=>rank[a.source]-rank[b.source]||b.at-a.at);
 const best=inTime[0]||null,others=inTime.slice(1);
 return {best,alternative:best?(others.find(t=>t.route!==best.route)||others[0]||null):null,
  nextLate:!best?choices[0]||null:null,leave:best?best.at-walk*MIN:fallbackLeave,
  state:best?(best.at-walk*MIN<=+now+MIN?'now':'ok'):fallbackLeave<=+now+MIN||choices.length?'warn':'estimate',
  walk,ride,buffer,extra,place};
}
function todaySnapshot(now,n,wx,tr){
 const state=lessonState(now,'9c'),first=state.first;
 return {lesson:state.next||state.current||state.upcoming||null,current:!state.next&&!!state.current,
  deadline:todayTask(n),trip:todayTrip(now,first,n,wx,tr)};
}
function todayTramLine(t,source=true){return '№'+t.route+' '+hm(new Date(t.at))+(source?' · '+t.source:'');}
function todayLessonLine(data,now){
 if(!data.lesson)return 'Нет ближайших уроков';
 const l=data.lesson,tag=data.current?'Идёт до ':ymd(l.start)===ymd(now)?'':v5DayLabel(l.start,now)+' ';
 return tag+hm(data.current?l.end:l.start)+' · '+subject(l.subj);
}
function todayDueLine(d,now){
 return d?(d.due.ts<+now?'Просрочено · ':'Срок ')+todayDueLabel(d.due,now)+' · '+d.task.name:'Нет дедлайнов';
}
function todayTile(d){
 const x=d.today||todaySnapshot(d.now,d.n,d.wx,null),t=x.trip;
 const rows=[
  {label:todayLessonLine(x,d.now),color:C.white},
  {label:todayDueLine(x.deadline,d.now),color:x.deadline?.due?.ts<+d.now?C.red:C.muted}
 ];
 if(t){
  if(t.best){
   rows.push({label:t.state==='now'?'Выходи сейчас':'Выход '+hm(new Date(t.leave)),color:t.state==='now'?C.yellow:C.green});
   rows.push({label:todayTramLine(t.best),color:C.muted});
   if(t.alternative)rows.push({label:'Или '+todayTramLine(t.alternative),color:C.muted});
  }else if(t.state==='warn'){
   rows.push({label:'Выходи сейчас · проверь маршрут',color:C.red});
   if(t.nextLate)rows.push({label:todayTramLine(t.nextLate,false)+' · риск опоздать',color:C.yellow});
  }else rows.push({label:'Выход ≈ '+hm(new Date(t.leave))+' · нет рейса',color:C.yellow});
 }else rows.push({label:'Нет плана выхода на сегодня',color:C.muted});
 return v5Tile('СЕГОДНЯ','','',C.blue,'calendar','today',{todayRows:rows});
}
async function todayDetails(){
 await v5Safe('schedule',loadSchedule,null);
 let now=getNow();
 const [wx,tr]=await Promise.all([v5Safe('weather',()=>getWeather(false),null),todayTransitRequest(now,true)]);
 now=getNow();
 const n=ngSettings(),x=todaySnapshot(now,n,wx,tr),t=x.trip;
 const rows=todayTile({today:x,now,n,wx}).todayRows;
 await presentDetails('Сегодня',dateText(now)+' · '+hm(now),rows.map((r,i)=>
  '<section><h2>'+(['Урок','Дедлайн','Выход','Трамвай','Альтернатива'][i]||'Сегодня')+'</h2><div class="name">'+esc(r.label)+'</div></section>').join('')+
  (t?'<div class="foot">Остановка: '+esc(t.place?.name||t.place?.short||'нет данных')+'. До остановки '+t.walk+' мин, от неё до школы '+t.ride+' мин, запас '+(t.buffer+t.extra)+' мин. Время оценочное. Настрой путь в «Умном утре».</div>':''),C.blue);
}

function v5Context(now,mode,wx,tr,settings,events,pc,bank,n,cards,opts={}){
 return {now,mode,wx,tr,settings,events:events||{rows:[]},pc:pc||{},bank,n,cards,me:opts.me||null,other:opts.other||null,nextSchool:opts.nextSchool||null,today:opts.today||null,activity:opts.activity||null,battery:phoneBattery(),sample:opts.sample===true};
}
function v5Tile(title,value,sub,color,icon,to,extra={}){return {title:String(title||''),value:String(value??'—'),sub:String(sub||''),color,icon,to,...extra};}

function partnerName(){return clean(FLOW_PROFILE.otherName).slice(0,24)||'Love Flow';}
function bloomLove(d,hero=false){
 const l=loveElapsed(d.now),name=partnerName(),n=d.n||{},note=clean(n.loveNote),caption=clean(n.loveCaption).slice(0,48);
 return v5Tile(hero?(caption||name+' ♥'):'LOVE · '+name,l.name,l.sub+(hero&&note?' · '+note:''),C.pink,'heart.fill','love',{romantic:true,hero,photo:localFile('life_flow_love_photo_v1.jpg')});
}
async function bloomLoveSettings(){
 const n=ngSettings(),i=await ngChoose('Love Flow · оформление','Отображение имени берётся из локального профиля. Фото и записи остаются на iPhone.',['Личная надпись',n.loveTheme===false?'○ Романтическая тема':'✓ Романтическая тема',n.loveRibbon===false?'○ Счётчик дома':'✓ Счётчик дома']);
 if(i===0){const v=await ngInput('Личная надпись','Например: Наши моменты',[['Надпись',n.loveCaption||'']]);if(v)ngSave({loveCaption:v[0].slice(0,48)});}
 else if(i===1)ngSave({loveTheme:n.loveTheme===false});else if(i===2)ngSave({loveRibbon:n.loveRibbon===false});
}

function v5CardData(key,d){
 if(key==='love')return bloomLove(d);
 if(key==='today')return todayTile(d);
 const {now,n,wx,pc,nextSchool}=d;
 if(key==='tomorrow')return v5Tile('СЛЕДУЮЩИЙ ДЕНЬ',nextSchool?hm(nextSchool.start):'Нет уроков',nextSchool?v5DayLabel(nextSchool.start,now)+' · '+subject(nextSchool.subj):'Отдых',C.blue,'book.fill','evening');
 const a=ngData(key,now,n,wx,pc);
 return v5Tile(a.title,a.name,a.sub,a.color,a.icon,a.to,{fraction:a.fraction});
}
function v5Lesson(s,other,now){
 const current=s?.current,next=s?.next||s?.upcoming,accent=other?C.pink:C.blue;
 const value=current?subject(current.subj):next?hm(next.start):'Нет уроков';
 const sub=current?(room(current.room)||'Кабинет не указан'):next?(ymd(next.start)===ymd(now)?'':v5DayLabel(next.start,now)+' · ')+subject(next.subj):'Свободно';
 return v5Tile(other?partnerName()+' · 9B':'МОЙ КЛАСС · 9C',value,sub,accent,other?'heart.fill':'book.fill','school',{romantic:other,fraction:current?lessonFraction(s,now):null,countdown:current?+current.end:null,countdownLabel:'Звонок'});
}
function v5Transit(d){
 if(!d.tr?.place)return [v5Tile('ТРАНСПОРТ','Нет данных','Проверь остановку',C.yellow,'tram.fill',d.mode)];
 return nextTrams(d.tr.place,d.now,d.tr.rows).map(t=>{
  const at=t.at,live=t.live===true,source=live?(d.tr.source==='cache'?'КЭШ':'LIVE'):'ПЛАН';
  const sub=at==null?'Нет рейса':v5DayLabel(new Date(at),d.now)+' · '+hm(new Date(at));
  return v5Tile('ТРАМВАЙ '+t.route,v5Duration(at,d.now),sub,at==null?C.muted:t.route==='7'?C.green:C.blue,'tram.fill',d.mode,{badge:at==null?'—':source,badgeColor:source==='LIVE'?C.green:source==='КЭШ'?C.yellow:C.muted,countdown:null});
 });
}
function v5Wallet(d){
 if(validSandboxToken(sbKey(SB_TOKEN))){
  const b=d.bank;return v5Tile('SANDBOX · TEST',Number.isFinite(b?.amount)?eur(b.amount):'Нет данных',b?.ok?'Тест · '+bankStamp(b):Number.isFinite(b?.amount)?'КЭШ · '+bankStamp(b):b?.error||'Тест · нет связи',C.green,'creditcard.fill','wallet',{badge:'TEST',badgeColor:C.yellow});
 }
 const b=bankRecord();return v5Tile('LUMINOR',b?b.visible===true?eur(b.amount):'•••• €':'Нет данных',b?'Вручную · '+bankStamp(b):'Введи баланс',C.green,'creditcard.fill','wallet');
}
function v5Tiles(d){
 const {mode,now,n,pc,nextSchool,activity}=d;
 if(d.sample)return [v5Tile('ПОГОДА',temp(d.wx?.t),weatherLabel(d.wx),C.blue,'cloud.fill',null),v5Tile('ПРИМЕР','Life Flow 5','Тестовая сцена',C.pink,'sparkles',null)];
 if(mode==='morning'||mode==='travel')return v5Transit(d);
 if(mode==='school')return [v5Lesson(d.me,false,now),v5Lesson(d.other,true,now)];
 if(mode==='home'){
  const a=activity||activityInfo(pc,now,d.settings);
  return [v5Tile('КОМПЬЮТЕР',pc.ok?'CPU '+pc.cpu+'%':pc.configured?'Нет связи':'Не подключён',pc.ok?'RAM '+pc.ram+'%'+(pc.gpuTemp!=null?' · '+pc.gpuTemp+'°':''):'PC Bridge',pc.ok?metricColor(pc.cpu):C.blue,'desktopcomputer','home',{fraction:pc.ok?pc.cpu/100:null,badge:pc.ok?'LIVE':pc.configured?'OFFLINE':'',badgeColor:pc.ok?C.green:C.yellow}),v5Tile(a.title,a.name,a.sub,a.color,a.icon,'home')];
 }
 if(mode==='today')return [todayTile(d)];
 if(mode==='dashboard')return d.cards.map(k=>v5CardData(k,d));
 if(mode==='evening'||mode==='weekend'){
  const day=nextSchool?v5DayLabel(nextSchool.start,now):'',e=countdowns(now,d.settings)[0];
  return [v5Tile('СЛЕДУЮЩИЙ УРОК',nextSchool?hm(nextSchool.start):'Нет уроков',nextSchool?day+' · '+subject(nextSchool.subj):'Отдых',C.blue,'calendar','evening'),v5Tile('ДО СОБЫТИЯ',e?(e.days===0?'Сегодня':e.days+' дн.'):'—',e?.name||'Добавь дату',C.pink,'hourglass','weekend')];
 }
 if(mode==='wallet')return [v5Wallet(d)];
 if(mode==='food'){const a=todayFood(now),last=a[0];return [v5Tile('ФОТОДНЕВНИК',last?last.name:'Добавить фото',a.length+' записей сегодня',C.orange,'fork.knife','food',{photo:last?foodPhoto(last.id):null})];}
 if(mode==='love')return [bloomLove(d,true)];
 if(NG_MODES.includes(mode))return [v5CardData(mode,d)];
 return [v5Tile('СЕГОДНЯ','Life Flow','Открой настройки',C.blue,'sparkles','dashboard')];
}
function v5Status(d,bg){
 if(bg?.source==='gradient')return {label:'ФОН!',color:C.yellow};
 if(d.sample)return {label:'DEMO',color:C.yellow};
 if(!d.wx||weatherType(d.wx)==='unknown')return {label:'НЕТ ПОГОДЫ',color:C.yellow};
 if(d.wx.stale)return {label:'КЭШ',color:C.yellow};
 return {label:weatherLabel(d.wx),color:C.muted};
}
function v5Header(w,d,family,bg){
 const small=family==='small',big=['large','extraLarge'].includes(family),h=row(w),left=col(h);
 text(left,'LIFE FLOW',small?10:big?17:13,colorStyle.accent,'bold');
 text(left,SHORT_DAYS[d.now.getUTCDay()]+' '+dateText(d.now)+' · '+hm(d.now),small?8:9,C.muted);
 h.addSpacer();
 if(!d.sample){if(lifeRefreshButton(h,family,d.mode))h.addSpacer(4);modeButton(h,family);}
 w.addSpacer(small?3:4);
 const line=row(w),title=col(line);
 text(title,d.sample?'Погодная сцена':d.mode==='love'?'Наше время':V5_LABELS[d.mode]||'Сегодня',small?11:big?21:15,C.white,'bold');
 if(!small){const status=v5Status(d,bg);text(title,status.label,9,status.color,'medium');}
 line.addSpacer();
 if(d.wx){symbol(line,weatherIcon(d.wx.code,d.wx.day),small?12:big?22:17,colorStyle.accent);line.addSpacer(3);text(line,temp(d.wx.t),small?16:big?30:23,C.white,'bold');}
 else text(line,'—°',small?13:19,C.muted,'bold');
}
function v5NativeCard(parent,t,width,family,single=false,links=true){
 const small=family==='small',big=['large','extraLarge'].includes(family),pad=small?5:colorStyle.compact?5:big?10:6;
 const p=col(parent);p.size=new Size(Math.max(32,width),0);p.cornerRadius=14;p.setPadding(pad,pad,pad,pad);
 // Weather remains visible through this glass; the root owns the sole background image.
 p.cornerRadius=t.romantic?17:15;p.backgroundColor=new Color(mixHex(t.romantic?'#381C3C':'#132037',t.color,t.romantic?.23:.25),colorStyle.glass!==false?(t.romantic?.51:.43):.94);
 p.borderColor=new Color(t.color,colorStyle.glow!==false?(t.romantic?.72:.58):.25);p.borderWidth=t.romantic?1:.8;
 if(links&&!small&&t.to)p.url=actionURL({view:'auto',mode:t.to});
 const top=row(p),mark=row(top);mark.size=new Size(small?14:17,small?14:17);mark.cornerRadius=6;mark.centerAlignContent();mark.backgroundColor=new Color(t.color,.18);mark.addSpacer(small?2:3);symbol(mark,t.icon,small?10:11,t.color);mark.addSpacer(small?2:3);top.addSpacer(4);text(top,t.title,small?8:9,t.color,'bold');top.addSpacer();
 if(t.badge&&!small)text(top,t.badge,8,t.badgeColor||C.muted,'medium');
 if(t.todayRows){
  for(const [i,x] of t.todayRows.entries()){
   p.addSpacer(i===0?3:2);
   const v=text(p,x.label,small?8:big?11:9,x.color,i===0?'bold':'medium');
   v.minimumScaleFactor=.78;
  }
  return p;
 }
 p.addSpacer(2);
 const value=row(p);if(!small&&t.photo){try{if(t.photo.fm.fileExists(t.photo.path)){const im=value.addImage(t.photo.fm.readImage(t.photo.path));const side=t.hero?(big?72:46):big?46:32;im.imageSize=new Size(side,side);im.cornerRadius=t.romantic?side/2:8;value.addSpacer(5);}}catch(_){}}const a=col(value);
 if(t.countdown!=null&&t.countdownLabel==null){timer(a,t.countdown,getNow(),big?25:small?16:19,t.color);}
 else{const v=text(a,t.value,t.hero?(big?36:small?20:27):big?23:small?16:colorStyle.compact?17:19,C.white,'bold');v.minimumScaleFactor=.65;}
 if(Number.isFinite(t.fraction)&&colorStyle.rings&&!small&&width>=110){value.addSpacer();addRing(value,clamp(t.fraction),t.color,big?31:25);}
 p.addSpacer(2);const detail=text(p,t.sub,small?8:10,t.romantic?'#FFE0F0':C.muted);if(t.hero&&big)detail.lineLimit=2;
 if(t.countdownLabel&&!small&&t.countdown!=null){const r=row(p);text(r,t.countdownLabel,8,C.muted);r.addSpacer(3);text(r,v5Duration(t.countdown,getNow()),10,t.color,'bold');}
 if(big&&t.title==='КОМПЬЮТЕР'&&!colorStyle.compact&&colorStyle.charts){p.addSpacer(3);pcChart(p,width-pad*2);}
 return p;
}
function v5Footer(w,d,family,bg){
 const small=family==='small',big=['large','extraLarge'].includes(family),r=row(w);
 if(d.sample){text(r,'Демонстрационные данные',9,C.muted);return;}
 if((d.mode==='morning'||d.mode==='travel')&&d.tr?.place){
  symbol(r,'location.fill',9,C.muted);r.addSpacer(3);text(r,d.tr.place.short+' → '+d.tr.place.toward,small?8:10,C.muted);
  if(!small){r.addSpacer();text(r,gpsLabel(d.tr.gps),8,C.muted);w.addSpacer(3);const school=row(w);for(const [i,state] of [d.me,d.other].entries()){if(i)school.addSpacer(6);const n=state?.current||state?.next||state?.upcoming;if(n){text(school,i?'♥ '+partnerName():'9C',9,i?C.pink:C.blue,'bold');school.addSpacer(2);text(school,hm(n.start)+' '+subject(n.subj),9,C.muted);}}}
 }else if(d.mode==='school'){
  const n=d.me?.next||d.me?.upcoming;text(r,n?'Далее · '+hm(n.start)+' '+subject(n.subj):'На сегодня всё',small?8:10,C.muted);
 }else{
  const b=d.battery;symbol(r,b?.charging?'battery.100.bolt':'battery.75percent',11,batteryColor(b));r.addSpacer(3);text(r,b?'iPhone '+b.level+'%':'iPhone —',small?8:10,batteryColor(b));r.addSpacer();
  if(!small){if(d.mode==='home'&&d.n.loveRibbon!==false){const l=row(r);l.url=actionURL({view:'auto',mode:'love'});symbol(l,'heart.fill',10,C.pink);l.addSpacer(3);text(l,loveElapsed(d.now).name,10,C.pink,'bold');}else text(r,d.wx&&Number.isFinite(d.wx.feels)?'Ощущ. '+temp(d.wx.feels):'Life Flow',9,C.muted);}
 }
 if(big&&!colorStyle.compact){
  w.addSpacer(5);const n=ngTaskStats(d.n,d.now),r=row(w);
  text(r,'Задачи: '+n.open.length+' · готово '+n.done,10,C.yellow);r.addSpacer();
  if(d.nextSchool)text(r,v5DayLabel(d.nextSchool.start,d.now)+' '+hm(d.nextSchool.start),10,C.blue);
  const event=d.events?.rows?.[0];if(event){w.addSpacer(3);text(w,'Календарь · '+event.title,10,C.muted);}
  if(bg?.source==='gradient'){w.addSpacer(3);text(w,'Графика недоступна · резервный фон',9,C.yellow);}
 }
}

function v5MiniPair(w,cards,d){
 for(let i=0;i<Math.min(2,cards.length);i++){const t=cards[i],r=row(w);r.setPadding(3,4,3,4);r.cornerRadius=8;r.backgroundColor=new Color(mixHex('#132037',t.color,.18),colorStyle.glass!==false?.40:.92);text(r,d.mode==='school'?(i?'♥ 9B':'9C'):'№'+t.title.split(' ').pop(),9,t.color,'bold');r.addSpacer(4);const v=text(r,t.value,11,C.white,'bold');v.minimumScaleFactor=.65;r.addSpacer();if(d.mode!=='school'&&t.badge)text(r,t.badge,7,t.badgeColor||C.muted);if(i===0)w.addSpacer(3);}
}

function v5Render(d,family,override=''){
 const w=new ListWidget(),size=dimensions(family),small=family==='small',big=size.big,pad=small?7:big?14:10,inner=size.width-pad*2;
 w.setPadding(pad,pad,pad,pad);w.spacing=0;
 if(!d.sample)w.url=actionURL({view:'auto',...(has(MODES_LIFE,override)?{mode:override}:{})});
 if(family.startsWith('accessory')){text(w,'Flow · '+(V5_LABELS[d.mode]||d.mode)+' · '+(d.wx?temp(d.wx.t):'—°'),11,C.white,'bold');return w;}
 const bg=ngBackground(w,d.now,d.wx,family,d.mode,d.sample);v5Header(w,d,family,bg);w.addSpacer(small?4:6);
 if(!d.sample&&(config.runsInWidget||args.widgetAction))rememberWidgetWeather(family,d.mode,d.wx,bg);
 const cards=v5Tiles(d),limit=small?1:big?6:2,chosen=cards.slice(0,limit);
 if(small&&!d.sample&&chosen[0]?.todayRows)w.url=actionURL({view:'auto',mode:'today'});
 if(small&&['morning','travel','school'].includes(d.mode)&&cards.length>1){v5MiniPair(w,cards,d);}else if(small||chosen.length===1){if(chosen[0])v5NativeCard(w,chosen[0],inner,family,true,!d.sample);}
 else for(let i=0;i<chosen.length;i+=2){const r=row(w),width=Math.floor((inner-6)/2);v5NativeCard(r,chosen[i],width,family,false,!d.sample);if(chosen[i+1]){r.addSpacer(6);v5NativeCard(r,chosen[i+1],width,family,false,!d.sample);}else r.addSpacer();if(i+2<chosen.length)w.addSpacer(5);}
 w.addSpacer();v5Footer(w,d,family,bg);return w;
}
async function v5Safe(label,fn,fallback){try{return await fn();}catch(_){console.warn('Life Flow 5: '+label+' unavailable');return fallback;}}
function v5NeedsSchedule(mode,cards,family){return ['auto','today','morning','school','travel','evening','weekend','assistant','morningplan'].includes(mode)||(mode==='dashboard'&&cards.some(k=>['today','tomorrow','assistant','morningplan'].includes(k)))||['large','extraLarge'].includes(family);}
async function v5Snapshot(requested,family,force=false){
 const n=ngSettings(),cards=visibleCards(n,family),settings=lifeSettings();
 const wxPromise=v5Safe('weather',()=>getWeather(force),null);
 const scheduleNeeded=v5NeedsSchedule(requested,cards,family);
 if(scheduleNeeded)await v5Safe('schedule',loadSchedule,null);
 let now=getNow(),me=requested==='auto'?lessonState(now,'9c',false):null;
 const gps=needsGPS(requested,now,me)?await v5Safe('GPS',()=>lifeGPS(force),null):null;
 now=getNow();if(requested==='auto')me=lessonState(now,'9c',false);
 const mode=v5Mode(now,me,gps,requested),place=lifePlace(mode,gps);
 const hasToday=mode==='today'||(mode==='dashboard'&&cards.includes('today'));
 const todayRequest=hasToday?todayTransitRequest(now,force):Promise.resolve(null);
 const [wx,tr,events,pc,bank]=await Promise.all([wxPromise,place?v5Safe('transport',()=>getTransit(place,now,force),{place,rows:[],source:'plan'}):null,(['evening','weekend'].includes(mode)||['large','extraLarge'].includes(family))?v5Safe('calendar',()=>lifeEvents(now,settings),{rows:[],error:true}):{rows:[]},needsPC(mode,cards)?v5Safe('PC',()=>lifePC(settings),{configured:true,ok:false}):{},mode==='wallet'?v5Safe('bank test',()=>sandboxRefresh(force),{ok:false}):null]);
 const todayTransit=await todayRequest;
 now=getNow();if(pc.ok){try{rememberPC(pc);}catch(_){}}
 const school=mode==='school'||mode==='morning'||mode==='travel';
 return {data:v5Context(now,mode,wx,tr?{...tr,gps}:null,settings,events,pc,bank,n,cards,{me:school?lessonState(now,'9c'):null,other:school?lessonState(now,'9b'):null,nextSchool:scheduleNeeded?v5NextSchool(now):null,today:hasToday?todaySnapshot(now,n,wx,todayTransit):null,activity:mode==='home'?activityInfo(pc,now,settings):null}),gps};
}
async function v5Present(w,family){if(family==='small')await w.presentSmall();else if(family==='large')await w.presentLarge();else if(family==='extraLarge'&&typeof w.presentExtraLarge==='function')await w.presentExtraLarge();else await w.presentMedium();}
async function v5Preview(){const i=await ngChoose('Предпросмотр Life Flow 5','Выбери размер текущего виджета.',['Малый','Средний','Большой']);if(i<0||i>2)return;const family=['small','medium','large'][i],requested=selectedMode(''),{data}=await v5Snapshot(requested,family,false);await v5Present(v5Render(data,family,requested),family);}
async function v5WeatherLab(){
 const samples=[['Дождь',61,5,12],['Снег',73,-4,12],['Гроза',95,9,15],['Ясная ночь',0,-2,23],['Рассвет',0,3,6],['Туман',45,1,7],['Облака',3,6,12]];
 const i=await ngChoose('Weather Lab','Искусственная погода, без изменения реальных данных.',samples.map(x=>x[0]));if(i<0||i>=samples.length)return;
 const j=await ngChoose('Размер','Сцена будет отрисована тем же кодом, что и виджет.',['Малый','Средний','Большой']);if(j<0||j>2)return;
 const x=samples[i],now=getNow(),d=new Date(+midnight(now)+x[3]*60*MIN),wx={code:x[1],t:x[2],day:x[3]>=7&&x[3]<19?1:0};
 if(i===4){delete wx.day;wx.sun=[{date:ymd(d),rise:ymd(d)+'T06:00',set:ymd(d)+'T18:00'}];}
 const data=v5Context(d,'dashboard',wx,null,{}, {rows:[]},{},null,ngSettings(),[],{sample:true});
 await v5Present(v5Render(data,['small','medium','large'][j],'dashboard'),['small','medium','large'][j]);
}
async function v5Modules(){
 const entries=[['Задачи',ngTasks],['Love Flow',ngLove],['Копилка',ngGoals],['Фокус',ngFocusMenu],['Баланс · Luminor',bankMenu],['Фотодневник',foodMenu],['Умное утро',async()=>{await loadSchedule();await ngMorningMenu(getNow(),await getWeather(false));}],['Подсказка дня',async()=>{await loadSchedule();await ngDetail('assistant',getNow(),lifeSettings());}]];
 const i=await ngChoose('Личные модули','Настройки и записи совместимы с предыдущей версией.',entries.map(x=>x[0]));if(i>=0&&i<entries.length)await entries[i][1]();
}
async function ngControl(){
 const items=[['Режим виджета',()=>modeMenu('')],['Карточки панели',ngBuilder],['Темы и фон',ngTheme],['Weather Lab · тест погоды',v5WeatherLab],['Предпросмотр виджета',v5Preview],['Личные модули',v5Modules],['ПК и важные даты',lifeSetup],['Календарь',calendarSetup],['Геолокация',()=>lifeGPS(true)],['Диагностика',lifeDiagnostics]];
 for(let i=0;i<20;i++){const k=await ngChoose('Life Flow 5 · Настройки','Локальные настройки.',items.map(x=>x[0]));if(k<0||k>=items.length)return;await items[k][1]();}
}
async function v5Menu(){const actions=[['Открыть сегодня',todayDetails],['Предпросмотр',v5Preview],['Личные модули',v5Modules],['Настройки',ngControl],['Weather Lab',v5WeatherLab],['Текущий режим','open']];const i=await ngChoose('Life Flow 5','Главная панель, личные модули и настройки.',actions.map(x=>x[0]));if(i<0||i>=actions.length)return false;if(actions[i][1]==='open')return true;await actions[i][1]();return false;}
async function main(){
 const q=obj(args.queryParameters),action=args.widgetAction,force=!!action||q.refresh==='1',param=clean(args.widgetParameter).toLowerCase();
 if(action?.id==='life.mode.next')persistMode(nextMode(selectedMode(param)));
 if(!config.runsInWidget&&!action&&q.view==='modes'){await modeMenu(param);return;}
 const legacyRefresh=!config.runsInWidget&&!action&&q.view==='preview'&&q.refresh==='1';
 const family=(config.runsInWidget||action)?(config.widgetFamily||'medium'):legacyRefresh&&['small','medium','large','extraLarge'].includes(q.refreshFamily)?q.refreshFamily:'medium';
 let details=!config.runsInWidget&&!action&&!force&&q.view!=='preview';
 if(details&&q.view!=='auto'&&!(await v5Menu()))return;
 const override=selectedMode(param),linkMode=canonicalMode(q.mode),requested=(!action&&(q.view==='auto'||legacyRefresh)&&has(MODES_LIFE,linkMode))?linkMode:override;
 if(details){
  if(requested==='today'){await todayDetails();return;}
  const settings=lifeSettings();await loadSchedule();let now=getNow(),me=requested==='auto'?lessonState(now,'9c',false):null;
  const gps=needsGPS(requested,now,me)?await lifeGPS(true):null;now=getNow();if(requested==='auto')me=lessonState(now,'9c',false);
  await lifeDetail(v5Mode(now,me,gps,requested),now,gps,settings);return;
 }
 const {data}=await v5Snapshot(requested,family,force),w=v5Render(data,family,override);
 w.refreshAfterDate=new Date(Date.now()+(requested==='auto'?MIN:refreshDelay(data.mode,data.cards,data.n,Date.now())));
 if(legacyRefresh)await v5Present(w,family);else if(config.runsInWidget||action||force)Script.setWidget(w);else await v5Present(w,family);
}

await main();
