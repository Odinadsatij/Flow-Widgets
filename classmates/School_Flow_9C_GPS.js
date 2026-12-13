// School Flow 9C GPS · исправление выбора утреннего рейса
// School Flow 9C — Classmates GPS Edition v1.0 (standalone)
// Recommended: medium or large Home Screen widget. No widget parameter required.
// Shared 9C timetable and public Riga transport GTFS.
const TZ = "Europe/Riga", MIN = 60000, DAY = 86400000;
const PREVIEW = "medium"; // small | medium | large
const SHORT_DAYS = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];
const BASE_BELLS = [
  [1, "08:10", "08:50"], [2, "09:00", "09:40"], [3, "09:55", "10:35"], [4, "10:50", "11:30"],
  [5, "11:45", "12:25"], [6, "12:40", "13:20"], [7, "13:35", "14:15"], [8, "14:20", "15:00"]
];
const L = (subj, room) => ({ subj, room });
const BASE_SCHEDULE = {
  1: {
    "9c": [L("Angļu valoda (1. svešv.)", "209"), L("Matemātika", "308"), L("Latviešu valoda", "310"), L("Vizuālā māksla", "004"), L("Bioloģija", "201"), L("Inženierzinātnes", "003"), L("Latvijas un pas. vēsture", "204"), L("Klases audzināšanas st.", "211")],

  },
  2: {
    "9c": [L("Latviešu valoda", "310"), L("Matemātika", "308"), L("Ķīmija", "107"), L("Mūzika", "209"), L("Krievu valoda (2. svešv.)", "213"), L("Sports un veselība", "sz"), L("Latvijas un pas. vēsture", "204"), null],

  },
  3: {
    "9c": [null, L("Bioloģija", "201"), L("Sociālās zinības", "215"), L("Matemātika", "308"), L("Krievu valoda (2. svešv.)", "213"), L("Angļu valoda (1. svešv.)", "211"), L("Sports un veselība", "sz"), L("Latviešu valoda", "310")],

  },
  4: {
    "9c": [L("Ķīmija", "107"), L("Matemātika", "308"), L("Literatūra", "310"), L("Literatūra", "310"), L("Fizika", "207"), L("Fizika", "207"), L("Ģeogrāfija", "211"), null],

  },
  5: {
    "9c": [L("Sports un veselība", "sz"), L("Angļu valoda (1. svešv.)", "209"), L("Ģeogrāfija", "211"), L("Matemātika", "308"), L("Datorika", "101"), L("Matemātika", "308"), null, null],

  }
};
// The published 9C timetable applies only through the 2026/27 school year.
const TERM_END = "2027-06-11";
const BASE_OVERRIDES = [
  { from: "2026-12-21", to: "2027-01-03", off: true, reason: "Зимние каникулы" },
  { from: "2027-03-08", to: "2027-03-12", off: true, reason: "Весенние каникулы" },
  { from: "2027-03-26", to: "2027-03-29", off: true, reason: "Пасхальные выходные" }
];
const HOLIDAYS = {
  "1-1": "Новый год", "5-1": "Праздник труда", "5-4": "День независимости",
  "6-23": "Лиго", "6-24": "Янов день", "11-18": "День Латвии",
  "12-24": "Сочельник", "12-25": "Рождество", "12-26": "Рождество"
};
const clock = new Intl.DateTimeFormat("en-GB", {
  timeZone: TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", second: "2-digit"
});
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
// Shared class timetable only. No personal configuration or diary is read.
function daySchedule(d,cls='9c') { const date=ymd(d), weekday=d.getUTCDay(); if(date>TERM_END||BASE_OVERRIDES.some(x=>x.off&&x.from<=date&&date<=x.to)||HOLIDAYS[`${d.getUTCMonth()+1}-${d.getUTCDate()}`])return [];const base=list(BASE_SCHEDULE[weekday]?.['9c']);return BASE_BELLS.map(([n,a,b],i)=>base[i]?{...base[i],n,start:atTime(d,a),end:atTime(d,b)}:null).filter(Boolean);}
function lessonState(now,cls) {
  const lessons=daySchedule(now,cls), first=lessons[0], last=lessons[lessons.length-1];
  const current=lessons.find(x=>x.start<=now&&now<x.end), next=lessons.find(x=>x.start>now);
  const kind=current?"now":!first?"off":now<first.start?"before":now>=last.end?"after":"break";
  let upcoming=next;
  if(!upcoming) for(let i=1;i<=120;i++){ upcoming=daySchedule(plusDays(now,i),cls)[0]; if(upcoming)break; }
  return {kind,current,next,upcoming,first,last};
}
// GPS is used locally only. No home or location history is stored.
const SCHOOL={lat:56.90781,lon:24.18016,name:'Rīgas 51. vidusskola',address:'Latgales iela 262, Rīga'};
const WALK_LIMIT=850, STOP_RADIUS=1100, SCHOOL_RADIUS=650;
const META='sf_classmates_gtfs_v1.json', SHARD=32;
const FEED='https://saraksti.rigassatiksme.lv/riga/gtfs.zip';
const CATALOG='https://data.gov.lv/dati/api/3/action/package_show?id=marsrutu-saraksti-rigas-satiksme-sabiedriskajam-transportam';
const FALLBACK='https://data.gov.lv/dati/dataset/6d78358a-0095-4ce3-b119-6cde5d0ac54f/resource/2e3e9182-f294-48e5-a133-b45cec6ceda4/download/marsrutusaraksti10_2026.zip';
function distance(a,b){const r=Math.PI/180, x=(b.lat-a.lat)*r,y=(b.lon-a.lon)*r;const h=Math.sin(x/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin(y/2)**2;return 6371000*2*Math.asin(Math.sqrt(Math.min(1,h)));}
const walkMin=m=>Math.max(1,Math.ceil(m*1.25/75)); // approximate, not a pedestrian route
function typeName(t){return ({0:'Трамвай',3:'Автобус',11:'Троллейбус',2:'Поезд'})[t]||'Транспорт';}
function typeIcon(t){return t===0?'tram.fill':t===11?'bus.fill':t===2?'train.side.front.car':'bus.fill';}
function modeType(t){if(t===''||t==null)return null;t=Number(t);return t===0||t===900?0:t===11||t===800?11:t===3||t>=700&&t<800?3:t===2||t>=100&&t<200?2:null;}
async function gps(){
 let watchdog;
 try{
  Location.setAccuracyToHundredMeters();
  const p=await Promise.race([Location.current(),new Promise(resolve=>{
   watchdog=Timer.schedule((config.runsInWidget||args.widgetAction)?4000:8000,false,()=>resolve(null));
  })]);
  if(!p||!Number.isFinite(p.latitude)||!Number.isFinite(p.longitude)||!Number.isFinite(p.horizontalAccuracy)||p.horizontalAccuracy<0||p.horizontalAccuracy>500)return null;
  return {lat:p.latitude,lon:p.longitude,accuracy:p.horizontalAccuracy};
 }catch(_){return null;}finally{try{watchdog?.invalidate();}catch(_){}}
}
// Standard ZIP central directory + RFC1951 DEFLATE, no external code execution.
function inflateRaw(src,size){
 if(size>35000000)throw Error('GTFS entry too large');const out=new Uint8Array(size);let bit=0,pos=0;
 function read(n){if(bit+n>src.length*8)throw Error('Truncated deflate');let v=0;for(let i=0;i<n;i++,bit++)v|=((src[bit>>>3]>>>(bit&7))&1)<<i;return v;}
 function tree(lens){let count=Array(16).fill(0),next=Array(16).fill(0),maps=Array.from({length:16},()=>new Map());for(const l of lens)if(l)count[l]++;let c=0;for(let i=1;i<=15;i++){c=(c+count[i-1])<<1;next[i]=c;}lens.forEach((l,i)=>{if(l)maps[l].set(next[l]++,i);});return maps;}
 function sym(t){let code=0;for(let n=1;n<=15;n++){code=(code<<1)|read(1);if(t[n].has(code))return t[n].get(code);}throw Error('Invalid Huffman code');}
 function emit(v){if(pos>=size)throw Error('Deflate overflow');out[pos++]=v;}
 const lb=[3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258],le=[0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0],db=[1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,1025,1537,2049,3073,4097,6145,8193,12289,16385,24577],de=[0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13];
 let final=0;while(!final){final=read(1);const kind=read(2);if(kind===0){bit=(bit+7)&~7;const n=read(16),inv=read(16);if((n^inv)!==65535)throw Error('Invalid stored block');for(let i=0;i<n;i++)emit(read(8));continue;}let lit,dist;
 if(kind===1){lit=tree(Array.from({length:288},(_,i)=>i<144?8:i<256?9:i<280?7:8));dist=tree(Array(32).fill(5));}
 else if(kind===2){const a=read(5)+257,b=read(5)+1,c=read(4)+4,order=[16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15],ls=Array(19).fill(0);for(let i=0;i<c;i++)ls[order[i]]=read(3);const ct=tree(ls),all=[];while(all.length<a+b){const v=sym(ct);if(v<16)all.push(v);else{if(v===16&&!all.length)throw Error('Invalid repeat');const n=v===16?read(2)+3:v===17?read(3)+3:read(7)+11;for(let i=0;i<n;i++)all.push(v===16?all[all.length-1]:0);}}if(all.length!==a+b)throw Error('Invalid lengths');lit=tree(all.slice(0,a));dist=tree(all.slice(a));}else throw Error('Invalid block');
 while(true){const x=sym(lit);if(x<256)emit(x);else if(x===256)break;else{const k=x-257;if(k>=lb.length)throw Error('Invalid length');const n=lb[k]+read(le[k]),d=sym(dist);if(d>=db.length)throw Error('Invalid distance');const back=db[d]+read(de[d]);if(back>pos)throw Error('Invalid backref');for(let j=0;j<n;j++)emit(out[pos-back]);}}}
 if(pos!==size)throw Error('Wrong ZIP size');return out;
}
function decodeUTF8(a){if(typeof TextDecoder!=='undefined')return new TextDecoder('utf-8').decode(a);let result='',buf='';for(let i=0;i<a.length;){let c=a[i++],v;if(c<128)v=c;else if(c<224)v=((c&31)<<6)|(a[i++]&63);else if(c<240)v=((c&15)<<12)|((a[i++]&63)<<6)|(a[i++]&63);else v=((c&7)<<18)|((a[i++]&63)<<12)|((a[i++]&63)<<6)|(a[i++]&63);buf+=String.fromCodePoint(v);if(buf.length>8192){result+=buf;buf='';}}return result+buf;}
function zipFiles(a){const v=new DataView(a.buffer,a.byteOffset,a.byteLength),u16=p=>v.getUint16(p,true),u32=p=>v.getUint32(p,true);let e=a.length-22;while(e>=Math.max(0,a.length-65557)&&(u32(e)!==0x06054b50||e+22+u16(e+20)!==a.length))e--;if(e<0||u32(e)!==0x06054b50)throw Error('ZIP not found');const files={};let p=u32(e+16);for(let i=0;i<u16(e+10);i++){if(u32(p)!==0x02014b50)throw Error('Invalid ZIP directory');const method=u16(p+10),len=u32(p+20),size=u32(p+24),nl=u16(p+28),off=u32(p+42),name=decodeUTF8(a.subarray(p+46,p+46+nl)).split('/').pop();if(['stops.txt','routes.txt','trips.txt','stop_times.txt','calendar.txt','calendar_dates.txt'].includes(name)){if(u32(off)!==0x04034b50)throw Error('Invalid ZIP entry');const start=off+30+u16(off+26)+u16(off+28);if(start+len>a.length)throw Error('ZIP truncated');const data=a.subarray(start,start+len);if(method!==0&&method!==8)throw Error('Unsupported ZIP method');files[name]=decodeUTF8(method===0?data:inflateRaw(data,size));}p+=46+nl+u16(p+30)+u16(p+32);}return files;}
function csvLine(line){const a=[];let s='',q=false;for(let i=0;i<line.length;i++){const c=line[i];if(c==='"'){if(q&&line[i+1]==='"'){s+='"';i++;}else q=!q;}else if(c===','&&!q){a.push(s);s='';}else s+=c;}a.push(s);return a;}
function csvEach(str,fn){if(!str)return;let p=str.indexOf('\n');if(p<0)return;const keys=csvLine(str.slice(0,p).replace(/^\uFEFF/,'').trim());for(let start=p+1;start<str.length;){let end=str.indexOf('\n',start);if(end<0)end=str.length;const line=str.slice(start,end).replace(/\r$/,'');start=end+1;if(!line)continue;const row=csvLine(line);fn(k=>row[keys.indexOf(k)]||'');}}
function seconds(s){const m=/^(\d{1,2}):([0-5]\d):([0-5]\d)$/.exec(s);return m?+m[1]*3600+ +m[2]*60+ +m[3]:NaN;}
function buildIndex(files){
 const stops=[],ids=new Map(),routes=[],routeIds=new Map(),services=[],serviceIds=new Map(),tripMap=new Map();
 const service=id=>{if(!serviceIds.has(id)){serviceIds.set(id,services.length);services.push({id,start:'',end:'',days:[],exceptions:{}});}return serviceIds.get(id);};
 csvEach(files['stops.txt'],g=>{const lat=+g('stop_lat'),lon=+g('stop_lon');if(!g('stop_id')||!g('stop_lat')||!g('stop_lon')||!Number.isFinite(lat)||!Number.isFinite(lon)||!['','0'].includes(g('location_type')))return;ids.set(g('stop_id'),stops.length);stops.push({id:g('stop_id'),name:g('stop_name'),lat,lon});});
 csvEach(files['routes.txt'],g=>{const type=modeType(g('route_type'));if(type===null||!g('route_id'))return;routeIds.set(g('route_id'),routes.length);routes.push({number:g('route_short_name')||g('route_id'),type,name:g('route_long_name')});});
 csvEach(files['calendar.txt'],g=>{const s=services[service(g('service_id'))];s.start=g('start_date');s.end=g('end_date');s.days=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'].map(d=>g(d)==='1');});
 csvEach(files['calendar_dates.txt'],g=>{services[service(g('service_id'))].exceptions[g('date')]=Number(g('exception_type'));});
 csvEach(files['trips.txt'],g=>{const r=routeIds.get(g('route_id'));if(r===undefined)return;tripMap.set(g('trip_id'),{r,s:service(g('service_id')),head:g('trip_headsign'),rows:[]});});
 csvEach(files['stop_times.txt'],g=>{const t=tripMap.get(g('trip_id')),i=ids.get(g('stop_id')),dep=seconds(g('departure_time')||g('arrival_time')),arr=seconds(g('arrival_time')||g('departure_time'));if(!t||i===undefined||!Number.isFinite(dep)||!Number.isFinite(arr)||dep>172800)return;t.rows.push([i,dep,arr,+g('stop_sequence'),g('pickup_type')!=='1',g('drop_off_type')!=='1']);});
 const nearSchool=new Set(stops.map((s,i)=>distance(s,SCHOOL)<=SCHOOL_RADIUS?i:-1).filter(i=>i>=0)), byStop=stops.map(()=>[]),heads=[],headIds=new Map();let count=0;
 for(const t of tripMap.values()){t.rows.sort((a,b)=>a[3]-b[3]);const head=t.head||stops[t.rows[t.rows.length-1]?.[0]]?.name||routes[t.r].name;if(!headIds.has(head)){headIds.set(head,heads.length);heads.push(head);}let school=null;for(let j=t.rows.length-1;j>=0;j--){const [i,dep,arr,seq,pick,drop]=t.rows[j];if(pick){byStop[i].push([dep,t.r,t.s,headIds.get(head),school&&school[1]>=dep?school[0]:-1,school&&school[1]>=dep?school[1]:-1]);count++;}if(drop&&nearSchool.has(i))school=[i,arr];}}
 if(!stops.length||!routes.length||!count||!services.some(s=>s.start||Object.keys(s.exceptions).length)||!nearSchool.size)throw Error('Неполное расписание GTFS');
 return {stops,routes,services,heads,byStop,count};
}
function shardName(gen,n){return `sf_classmates_${gen}_${n}.json`;}
function active(s,d){const date=ymd(d).replace(/-/g,'');const ex=s.exceptions[date];if(ex===1)return true;if(ex===2)return false;return !!(s.start&&date>=s.start&&date<=s.end&&s.days[d.getUTCDay()]);}
function feedHasService(meta,now){return meta?.services?.some(s=>active(s,midnight(now))||active(s,plusDays(midnight(now),1)));}
function persistIndex(index,source){const {fm}=localFile(META),gen=String(Date.now()),old=readLocal(META);for(let i=0;i<index.byStop.length;i+=SHARD){const f=localFile(shardName(gen,i/SHARD));fm.writeString(f.path,JSON.stringify(index.byStop.slice(i,i+SHARD)));}const meta={gen,ts:Date.now(),source,stops:index.stops,routes:index.routes,services:index.services,heads:index.heads};const f=localFile(META);fm.writeString(f.path,JSON.stringify(meta));if(old?.gen&&old.gen!==gen&&/^\d+$/.test(old.gen)){for(let i=0;i<Math.ceil((old.stops?.length||0)/SHARD);i++){try{const f=localFile(shardName(old.gen,i));if(fm.fileExists(f.path))fm.remove(f.path);}catch(_){}}}return meta;}
async function ensureFeed(now){let old=readLocal(META);if(config.runsInWidget||args.widgetAction)return old;if(old&&Date.now()-old.ts<7*DAY&&feedHasService(old,now))return old;
 let urls=[FEED];try{const q=new Request(CATALOG);q.timeoutInterval=8;const x=await q.loadJSON();const res=list(x?.result?.resources).filter(r=>r?.url?.startsWith('https://data.gov.lv/')&&/\.zip(?:$|\?)/i.test(r.url)).map(r=>{const m=(r.name||r.url).match(/(\d{2})_(20\d{2})/);return {url:r.url,sort:m?+m[2]*100+ +m[1]:0};}).sort((a,b)=>b.sort-a.sort);if(res[0])urls.push(res[0].url);}catch(_){}urls.push(FALLBACK);
 for(const url of [...new Set(urls)]){try{const r=new Request(url);r.timeoutInterval=30;const raw=await r.load();const idx=buildIndex(zipFiles(Uint8Array.from(raw.getBytes())));if(!feedHasService(idx,now))throw Error('Нет действующих рейсов');return persistIndex(idx,url);}catch(e){console.warn('GTFS: '+String(e));}}
 return old;
}
function stopDepartures(meta,idx,rows,now,walk,schoolOnly,hours=5){const out=[],seen=new Set();for(const delta of [-1,0,1]){const day=plusDays(midnight(now),delta),base=+day;for(const [sec,r,s,h,dest,arr] of rows){if(schoolOnly&&dest<0||!active(meta.services[s],day))continue;const at=base+sec*1000;if(at<+now+walk*MIN||at>+now+hours*60*MIN)continue;const arrival=dest<0?null:base+arr*1000;const key=`${at}|${r}|${h}`;if(seen.has(key))continue;seen.add(key);out.push({at,route:meta.routes[r],head:meta.heads[h],dest:dest<0?null:meta.stops[dest],arrival,idx,walk,eta:arrival===null?null:arrival+walkMin(distance(meta.stops[dest],SCHOOL))*MIN});}}return out.sort((a,b)=>a.at-b.at);}
function planFrom(meta,loc,now,state,loadShard){
 if(!loc)return {kind:'gps'};const d=distance(loc,SCHOOL);if(state.kind==='before'&&d<=WALK_LIMIT){
  const walk=walkMin(d),firstAt=state.first?.start==null?NaN:+state.first.start;
  const lateMinutes=Number.isFinite(firstAt)?Math.max(0,Math.ceil((+now+walk*MIN-firstAt)/MIN)):0;
  return {kind:'walk',distance:Math.round(d),walk,late:lateMinutes>0,lateMinutes};
 }
 if(!meta?.stops?.length||!feedHasService(meta,now))return {kind:'data'};
 const nearest=meta.stops.map((s,i)=>({s,i,d:distance(loc,s)})).sort((a,b)=>a.d-b.d);if(!nearest.length||nearest[0].d>STOP_RADIUS)return {kind:'far',distance:Math.round(nearest[0]?.d||0)};
 const local=new Map(),rowsAt=i=>{const k=Math.floor(i/SHARD);if(!local.has(k))local.set(k,loadShard(meta,k)||[]);return local.get(k)[i%SHARD]||[];};
 const candidates=nearest.filter(x=>x.d<=STOP_RADIUS).slice(0,14),before=state.kind==='before';let chosen=null,departures=[],direct=false;
 let late=false,lateMinutes=0;
 if(before){
  const firstAt=state.first?.start==null?NaN:+state.first.start;
  let fastestLate=null;
  for(const x of candidates){
   const rs=stopDepartures(meta,x.i,rowsAt(x.i),now,walkMin(x.d),true);
   if(!rs.length)continue;
   if(!Number.isFinite(firstAt)){chosen=x;departures=rs;direct=true;break;}
   const onTime=rs.filter(t=>Number.isFinite(t.eta)&&t.eta<=firstAt);
   if(onTime.length){chosen=x;departures=onTime;direct=true;break;}
   const sorted=rs.filter(t=>Number.isFinite(t.eta)).sort((a,b)=>a.eta-b.eta||a.at-b.at);
   if(sorted.length&&(!fastestLate||sorted[0].eta<fastestLate.rows[0].eta))fastestLate={stop:x,rows:sorted};
  }
  if(!chosen&&fastestLate){
   chosen=fastestLate.stop;departures=fastestLate.rows;direct=true;late=true;
   lateMinutes=Math.ceil((departures[0].eta-firstAt)/MIN);
  }
 }
 if(!chosen){for(const x of candidates){const rs=stopDepartures(meta,x.i,rowsAt(x.i),now,walkMin(x.d),false);if(rs.length){chosen=x;departures=rs;break;}}if(!chosen)chosen=nearest[0];}
 return {kind:direct?'direct':before?'nearby':'after',stop:chosen.s,walk:walkMin(chosen.d),distance:Math.round(chosen.d),rows:departures,ts:meta.ts,late,lateMinutes};
}
async function getPlan(now,state,meta){if(!['before','after'].includes(state.kind))return null;const loc=await gps();return planFrom(meta,loc,now,state,(m,k)=>readLocal(shardName(m.gen,k)));}

function weatherIcon(code,day) { if(!Number.isFinite(code))return "thermometer";if(code===0)return day?"sun.max.fill":"moon.stars.fill";if(code<=2)return day?"cloud.sun.fill":"cloud.moon.fill";if(code===3)return "cloud.fill";if(code===45||code===48)return "cloud.fog.fill";if(code>=95)return "cloud.bolt.rain.fill";if((code>=71&&code<=77)||code===85||code===86)return "cloud.snow.fill";return "cloud.rain.fill"; }
function temp(v) { return Number.isFinite(v)?`${v>=0?"+":""}${Math.round(v)}°`:"—"; }
async function getWeather(force=false) { const file="sf_classmates_weather.json", cache=readLocal(file), age=Date.now()-cache?.ts;
  if(!force&&Number.isFinite(cache?.data?.t)&&age>=0&&age<15*MIN)return {...cache.data,stale:false};
  try { const req=new Request("https://api.open-meteo.com/v1/forecast?latitude=56.90781&longitude=24.18016&current=temperature_2m,apparent_temperature,weather_code,is_day&daily=sunrise,sunset&forecast_days=2&timezone=Europe%2FRiga"); req.timeoutInterval=5; const response=await req.loadJSON(), x=response.current; if(!Number.isFinite(x?.temperature_2m))throw new Error("weather"); const data={t:x.temperature_2m,feels:x.apparent_temperature,code:x.weather_code,day:x.is_day,sun:list(response.daily?.time).map((date,i)=>({date,rise:response.daily.sunrise?.[i],set:response.daily.sunset?.[i]}))};saveLocal(file,{ts:Date.now(),data});return data; } catch (_) { return Number.isFinite(cache?.data?.t)&&age>=0&&age<180*MIN?{...cache.data,stale:true}:null; }
}
// Compact Liquid Glass UI: no nested, tall panels in the medium family.
const C={white:'#F8FAFF',muted:'#DCE6F3',soft:'#BCCBDD',blue:'#A5D1FF',green:'#98F0C3',yellow:'#FFE1A0',orange:'#FFD08D',red:'#FF9BA5',panel:'#FFFFFF'};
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
function header(w,me,wx,now,family,big){const h=row(w);const left=col(h);text(left,'SCHOOL FLOW · 9C',big?15:10,C.white,'bold');text(left,`${greeting(me)} · ${hm(now)}${wx?.stale?'*':''}`,big?12:9,C.muted);h.addSpacer();if(wx){symbol(h,weatherIcon(wx.code,wx.day),big?22:17,C.yellow);h.addSpacer(3);}text(h,wx?temp(wx.t)+(wx.stale?'*':''):'—°',big?22:19,C.white,'bold');h.addSpacer(5);refreshButton(h,family);}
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
function applyWidgetBackground(w,now,wx,family){const theme=weatherTheme(now,wx);const g=new LinearGradient();g.colors=theme.colors.map(x=>new Color(readableColor(x)));g.locations=theme.locations;g.startPoint=new Point(0,0);g.endPoint=new Point(1,1);try{w.backgroundImage=skyArtwork(now,wx,family);}catch(e){w.backgroundGradient=g;console.warn('Weather artwork: '+e);}}
function urgency(m){return m<=1?C.red:m<=5?C.yellow:m<=12?C.green:C.white;}
function planMessage(p){if(p.late)return 'К первому уроку не успевает';return {gps:'Геопозиция пока недоступна',data:'Открой Scriptable для загрузки расписания',far:'Нет остановок рядом',nearby:'Прямого рейса до школы нет',after:'Ближайшие отправления',direct:'Прямо до школы'}[p.kind]||'';}
function classCard(w,s,now,inner,big){const p=panel(w,inner,big?13:8,C.blue);const h=row(p);text(h,'9C · '+(s.current?`${s.current.n} урок`:stateTitle(s)),big?13:10,C.blue,'bold');h.addSpacer();if(s.current||s.next)timer(h,s.current?.end||s.next?.start,now,big?18:12,C.blue);p.addSpacer(3);text(p,currentLabel(s),big?25:18,C.white,'bold');p.addSpacer(2);text(p,s.current?`${hm(s.current.start)}–${hm(s.current.end)} · ${room(s.current.room)||'—'}`:s.next?nextText(s,now):dayEnd(s,now),big?13:11,C.muted);if(s.current){p.addSpacer(5);progress(p,lessonFraction(s,now),C.blue,inner-(big?26:16),big?5:3);} }
function footerSchool(w,me,now,inner,big){const r=row(w),a=col(r);a.size=new Size(Math.floor(inner*.55),0);text(a,'Следующий урок',big?12:9,C.muted);text(a,nextText(me,now),big?15:11,C.blue,'bold');r.addSpacer();const b=col(r);text(b,me.last?`До конца · ${hm(me.last.end)}`:'Сегодня нет уроков',big?12:9,C.muted);if(me.last&&me.last.end>now)timer(b,me.last.end,now,big?20:14,C.green);else text(b,'—',14,C.green);}
function pickCards(rows){const out=[];for(const x of rows){if(!out.some(y=>y.route.type===x.route.type&&y.route.number===x.route.number&&y.head===x.head))out.push(x);if(out.length===2)break;}if(out.length<2&&rows.length>1)for(const x of rows)if(x!==out[0]){out.push(x);break;}return out;}
function transportPanel(w,p,now,inner,big,small){if(p.kind==='walk'){const a=panel(w,inner,big?14:7,C.green);const r=row(a);symbol(r,'figure.walk',big?24:16,C.green);r.addSpacer(5);text(r,'Пешком до школы',big?17:12,C.green,'bold');a.addSpacer(4);text(a,`≈ ${p.walk} мин`,big?40:26,C.white,'bold');text(a,`${p.distance} м по прямой · оценка`,big?13:9,C.muted);return;}
 if(!p.stop){const a=panel(w,inner,big?15:8);text(a,planMessage(p),big?19:12,C.white,'bold');a.addSpacer(3);text(a,p.kind==='gps'?'Попробуй открыть Scriptable':p.kind==='data'?'Нужны интернет и первый запуск':'Проверь маршрут в картах',big?13:10,C.muted);return;}
 const h=row(w);symbol(h,'location.fill',12,C.green);h.addSpacer(4);text(h,`${p.stop.name} · пешком ≈ ${p.walk} мин`,big?14:10,C.muted,'medium');w.addSpacer(4);
 const planKind=p.kind,entries=pickCards(p.rows);if(!entries.length){text(w,'Нет ближайших рейсов по расписанию',big?17:12,C.white,'bold');return;}
 if(small){for(const x of entries){const r=row(w);text(r,`${typeName(x.route.type)} ${x.route.number}`,10,C.blue,'bold');r.addSpacer();timer(r,x.at,now,14,urgency(minutes(now,x.at)));}return;}
 const r=row(w),width=Math.floor((inner-6)/2);for(let i=0;i<entries.length;i++){const t=entries[i];if(i)r.addSpacer(6);const p=panel(r,entries.length===1?inner:width,big?11:6,i?C.blue:C.green);const h=row(p);symbol(h,typeIcon(t.route.type),big?16:12,C.green);h.addSpacer(4);text(h,`${typeName(t.route.type)} ${t.route.number}`,big?15:10,C.white,'bold');p.addSpacer(2);timer(p,t.at,now,big?28:20,urgency(minutes(now,t.at)));p.addSpacer(2);text(p,`${hm(new Date(t.at))} · по плану`,big?12:9,C.muted);text(p,t.dest&&planKind==='direct'?`Выход: ${t.dest.name}`:t.head,big?12:9,C.muted);if(big){p.addSpacer(5);progress(p,1-clamp(minutes(now,t.at)/20),urgency(minutes(now,t.at)),(entries.length===1?inner:width)-22,4);}}}
function makeWidget(now,wx,plan,family){const me=lessonState(now,'9c'),w=new ListWidget(),{width,big}=dimensions(family),pad=big?14:8,inner=width-2*pad;w.setPadding(pad,pad,pad,pad);w.spacing=0;w.url=actionURL({view:'auto'});if(family.startsWith('accessory')){text(w,`9C · ${currentLabel(me)} · ${wx?temp(wx.t):'—°'}`,11,C.white,'bold');if(plan?.late)text(w,'Опоздание ≈ '+plan.lateMinutes+' мин',10,C.red,'bold');else if(family==='accessoryRectangular'&&plan?.rows?.[0])text(w,`${plan.rows[0].route.number} · ${duration(minutes(now,plan.rows[0].at))}`,10,C.green);}else{applyWidgetBackground(w,now,wx,family);header(w,me,wx,now,family,big);w.addSpacer(big?12:5);if(plan){transportPanel(w,plan,now,inner,big,family==='small');w.addSpacer(4);text(w,plan.late?'Опоздание ≈ '+plan.lateMinutes+' мин':plan.kind==='nearby'?'Нет прямого рейса · маршрут в картах':plan.kind==='after'?'Ближайшие рейсы · без адреса дома':plan.kind==='direct'?'До 51-й школы · плановые рейсы':'51-я школа · Latgales iela 262',big?12:9,plan.late?C.red:C.muted);w.addSpacer(3);text(w,`9C · ${nextText(me,now)}`,big?14:10,C.blue,'bold');if(big||family!=='small')text(w,dayEnd(me,now),big?12:9,C.muted);}else{classCard(w,me,now,inner,big);w.addSpacer(big?12:5);if(family==='small'){text(w,nextText(me,now),9,C.blue);text(w,dayEnd(me,now),9,C.green);}else footerSchool(w,me,now,inner,big);}w.addSpacer();}w.refreshAfterDate=new Date(Math.floor(Date.now()/MIN)*MIN+MIN);return w;}

// Detail screens open through Scriptable URLs. No external account or location required.
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const FULL_DAYS=["Воскресенье","Понедельник","Вторник","Среда","Четверг","Пятница","Суббота"];
function dateText(d){return `${pad(d.getUTCDate())}.${pad(d.getUTCMonth()+1)}`;}
async function presentDetails(title,subtitle,body,accent=C.blue){
  const html=`<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="color-scheme" content="dark"><style>
  :root{color-scheme:dark;--a:${accent}}*{box-sizing:border-box}body{margin:0;padding:24px 18px 40px;background:#101522;color:#f3f6fc;font:16px -apple-system,BlinkMacSystemFont,sans-serif}h1{font-size:30px;margin:6px 0}h2{font-size:19px;margin:0 0 12px}.sub{color:#9aaac2;font-size:13px;line-height:1.5}.eyebrow{font-size:11px;font-weight:700;letter-spacing:2px;color:var(--a)}section{background:#1b2738;border:1px solid #29374a;border-radius:16px;padding:14px;margin:14px 0}.item{display:flex;align-items:center;gap:12px;padding:12px 0;border-top:1px solid #314055}.item:first-of-type{border-top:0}.num{font-variant-numeric:tabular-nums;color:var(--a);min-width:42px;font-weight:700}.name{flex:1;min-width:0;font-weight:600}.muted{color:#9aaac2;font-size:12px;margin-top:4px}.active{background:#29405a;border-radius:10px;padding:12px;border-top:0}.tag{font-size:11px;color:#7ce6b1;font-weight:700}.done{opacity:.55}.tabs{display:flex;gap:7px;overflow-x:auto;margin:18px 0 6px;padding:2px 0 5px}button{border:1px solid #33445b;background:#202d40;color:#f3f6fc;padding:10px 12px;border-radius:11px;white-space:nowrap;font:600 13px -apple-system}button[aria-selected=true]{background:var(--a);color:#101522;border-color:var(--a)}[hidden]{display:none!important}.times{display:flex;flex-wrap:wrap;gap:7px}.time{background:#27384e;padding:8px 10px;border-radius:8px;font-variant-numeric:tabular-nums}.next{background:var(--a);color:#101522;font-weight:700}.hour{color:var(--a);font-size:13px;font-weight:700;margin:14px 0 7px}.foot{margin-top:16px;color:#9aaac2;font-size:12px;line-height:1.5}
  </style></head><body><div class="eyebrow">SCHOOL FLOW / 9C GPS</div><h1>${esc(title)}</h1><div class="sub">${esc(subtitle)}</div>${body}<script>function selectTab(group,index){document.querySelectorAll('[data-group="'+group+'"]').forEach(el=>{if(el.tagName==='BUTTON')el.setAttribute('aria-selected',String(el.dataset.index===String(index)));else el.hidden=el.dataset.index!==String(index)})}</script></body></html>`;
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
  return `<h2 style="color:${C.blue}">9C · Расписание</h2>${rows||'<div class="sub">Уроков нет</div>'}${lessons.length?`<div class="foot">Конец занятий: ${hm(lessons[lessons.length-1].end)}</div>`:""}`;
}
async function classDetails(cls,now){const days=Array.from({length:7},(_,i)=>plusDays(midnight(now),i));const body=tabs('day',days.map((d,i)=>i===0?'Сегодня':i===1?'Завтра':`${SHORT_DAYS[d.getUTCDay()]} ${dateText(d)}`),0)+days.map((d,i)=>tabPanel('day',i,0,classDayBody('9c',d,now))).join('');await presentDetails('9C','Расписание на ближайшие 7 дней · время Риги',body);}
const SCHOOL_MAP='https://maps.apple.com/?daddr=Latgales%20iela%20262%2C%20R%C4%ABga&dirflg=r';
const WALK_MAP='https://maps.apple.com/?daddr=Latgales%20iela%20262%2C%20R%C4%ABga&dirflg=w';
async function travelDetails(p,now){let body='';if(p.kind==='walk')body=`<section><h2>Пешком до школы</h2><p>Около ${p.walk} мин · ${p.distance} м по прямой. Время приблизительное.</p>${p.late?`<p>Опоздание ≈ ${p.lateMinutes} мин</p>`:""}<p><a style="color:#98F0C3" href="${WALK_MAP}">Пеший маршрут в Apple Maps</a></p></section>`;else if(!p.stop)body=`<section><h2>${esc(planMessage(p))}</h2><p>${p.kind==='gps'?'Попробуй обновить виджет. Если не поможет, проверь доступ Scriptable к геопозиции.':'Запусти скрипт с интернетом, чтобы загрузить расписание транспорта.'}</p></section>`;else{body=`<section><h2>${esc(p.stop.name)}</h2><p>Пешком до остановки ≈ ${p.walk} мин · ${p.distance} м по прямой.</p><div class="sub">${esc(planMessage(p))}${p.late?` · прогноз по расписанию: опоздание ≈ ${p.lateMinutes} мин`:''} · плановые отправления, не GPS транспорта.</div>${p.rows.slice(0,40).map(t=>`<div class="item"><div class="num">${esc(t.route.number)}<div class="muted">${hm(new Date(t.at))}</div></div><div class="name">${esc(typeName(t.route.type))} · ${esc(t.head)}<div class="muted">Через ${esc(duration(minutes(now,t.at)))}${t.dest&&p.kind==='direct'?` · выход ${esc(t.dest.name)} · до школы ≈ ${hm(new Date(t.eta))}`:''}</div></div></div>`).join('')||'<p>Нет ближайших отправлений.</p>'}</section><div class="foot">Источник: Rīgas satiksme GTFS. Данные загружены ${esc(dateText(getNow(new Date(p.ts))))}. Время может меняться при задержках.</div>`;}
 if(p.kind!=='after'&&p.kind!=='walk')body+=`<section><a style="color:#98F0C3" href="${SCHOOL_MAP}">Маршрут до школы с пересадками в Apple Maps</a></section>`;
 if(p.kind==='after')body+='<div class="foot">Домашний адрес не хранится. Выбери подходящее направление самостоятельно.</div>';
 await presentDetails(p.kind==='after'?'Транспорт рядом':'Дорога в школу',SCHOOL.name+' · '+SCHOOL.address,body,C.green);}
async function main(){const q=obj(args.queryParameters),action=args.widgetAction,force=action?.id==='refresh'||q.refresh==='1';let now=getNow(),me=lessonState(now,'9c');let meta=null;
 // Import/refresh a large public timetable in the app, not the memory-limited widget process.
 if(!config.runsInWidget&&!action){meta=await ensureFeed(now);if(!q.view&&!force&&!['before','after'].includes(me.kind))await gps();}else meta=readLocal(META);
 if(!config.runsInWidget&&!action&&!force&&q.view!=='preview'){now=getNow();me=lessonState(now,'9c');if(['before','after'].includes(me.kind)){const plan=await getPlan(now,me,meta);await travelDetails(plan||{kind:'gps'},getNow());}else await classDetails('9c',now);Script.complete();return;}
 const [wx,loc]=await Promise.all([getWeather(force),['before','after'].includes(me.kind)?gps():Promise.resolve(null)]);now=getNow();const state=lessonState(now,'9c');const plan=['before','after'].includes(state.kind)?planFrom(meta,loc,now,state,(m,k)=>readLocal(shardName(m.gen,k))):null;
 if(action){Script.complete();return;}
 const family=config.runsInWidget?(config.widgetFamily||'medium'):PREVIEW;const w=makeWidget(now,wx,plan,family);if(config.runsInWidget||force)Script.setWidget(w);if(!config.runsInWidget){if(family==='large')await w.presentLarge();else if(family==='small')await w.presentSmall();else await w.presentMedium();}Script.complete();}
await main();
