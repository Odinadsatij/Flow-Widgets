// FLOW-PAYLOAD school 18.0.1
// School Flow v18.0.1 E-klase Connect — Scriptable (iPhone)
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
let USER={}, DIARY={};
function sfSha256(input){
 const b=Array.from(encodeURIComponent(input).replace(/%([0-9A-F]{2})/g,(_,v)=>String.fromCharCode(parseInt(v,16))),c=>c.charCodeAt(0));
 const len=b.length*8;b.push(128);while(b.length%64!==56)b.push(0);for(let i=7;i>=0;i--)b.push(Math.floor(len/2**(8*i))&255);
 const K=[],H=[];for(let n=2;K.length<64;n++){let p=true;for(let j=2;j*j<=n;j++)if(n%j===0){p=false;break;}if(p){if(H.length<8)H.push((Math.sqrt(n)%1*4294967296)|0);K.push((Math.cbrt(n)%1*4294967296)|0);}}
 const r=(x,n)=>(x>>>n)|(x<<(32-n));for(let o=0;o<b.length;o+=64){const w=[];for(let i=0;i<16;i++)w[i]=(b[o+4*i]<<24)|(b[o+4*i+1]<<16)|(b[o+4*i+2]<<8)|b[o+4*i+3];for(let i=16;i<64;i++){const x=w[i-15],y=w[i-2];w[i]=(w[i-16]+(r(x,7)^r(x,18)^(x>>>3))+w[i-7]+(r(y,17)^r(y,19)^(y>>>10)))|0;}let [a,c,d,e,g,h,j,k]=H;for(let i=0;i<64;i++){const t1=(k+(r(g,6)^r(g,11)^r(g,25))+((g&h)^(~g&j))+K[i]+w[i])|0,t2=((r(a,2)^r(a,13)^r(a,22))+((a&c)^(a&d)^(c&d)))|0;k=j;j=h;h=g;g=(e+t1)|0;e=d;d=c;c=a;a=(t1+t2)|0;}[a,c,d,e,g,h,j,k].forEach((v,i)=>H[i]=(H[i]+v)|0);}
 return H.map(x=>(x>>>0).toString(16).padStart(8,"0")).join("");
}

// E-klase Connect: read-only OIDC PKCE + homework JSON. No third-party server.
// Endpoint and response contract: github.com/makkaX2/eklase-sdk (ISC).
const EK_CONFIG="https://family.e-klase.lv/api/auth-config";
const EK_REDIRECT="https://family.e-klase.lv/redirect.html";
const EK_KEY="school-flow.eklase.session.v1", EK_FILE="school_homework.json", EK_TTL=30*MIN;
let HW={};
function ekSession(){try{return Keychain.contains(EK_KEY)?obj(JSON.parse(Keychain.get(EK_KEY))):{};}catch(_){return {};}}
function ekStore(raw,previous={}){
 if(typeof raw.access_token!=="string"||!raw.access_token)throw Error("AUTH");
 const t={access:raw.access_token,refresh:typeof raw.refresh_token==="string"?raw.refresh_token:previous.refresh||"",issuer:previous.issuer||"",issuedAt:Date.now(),expires:Number(raw.expires_in)>0?Date.now()+Number(raw.expires_in)*1000:0,scope:typeof raw.scope==="string"?raw.scope:previous.scope||""};
 Keychain.set(EK_KEY,JSON.stringify(t));return t;
}
function ekForm(data){return Object.entries(data).map(([k,v])=>encodeURIComponent(k)+"="+encodeURIComponent(v)).join("&");}
function ekQuery(url){const result={};for(const piece of (url.split("?")[1]||"").split("#")[0].split("&")){const n=piece.indexOf("=");if(n>0){try{result[decodeURIComponent(piece.slice(0,n))]=decodeURIComponent(piece.slice(n+1).replace(/\+/g," "));}catch(_){}}}return result;}
function ekHttpError(r,status){
 const e=Error("HTTP_"+status);
 try{const h=Object.entries(r.response?.headers||{}).find(([k])=>k.toLowerCase()==="www-authenticate")?.[1]||"";
 const match=String(h).match(/\berror\s*=\s*"?([a-z_]+)"?/i);
 e.challenge=match&&["invalid_token","insufficient_scope","invalid_request"].includes(match[1])?match[1]:/\bBearer\b/i.test(String(h))?"bearer":h?"other":"none";
 }catch(_){e.challenge="none";}
 return e;
}
async function ekRequest(url,form,access,profile){
 const r=new Request(url);r.timeoutInterval=8;r.onRedirect=()=>null;
 // Scriptable bridges Request properties; mutating a returned headers object
 // may modify only a copy. Construct all headers before assigning once.
 const headers={Accept:"application/json"};
 if(form){r.method="POST";headers["Content-Type"]="application/x-www-form-urlencoded";r.body=ekForm(form);}
 if(access)headers.Authorization="Bearer "+access;
 if(profile){headers["X-Profile-Id"]=profile.profileId;headers["X-Class-Id"]=profile.classId;}
 r.headers=headers;
 let body;try{body=await r.loadString();}catch(_){const status=Number(r.response?.statusCode);throw status>=400?ekHttpError(r,status):Error("NETWORK");}
 const status=Number(r.response?.statusCode);if(status!==200)throw ekHttpError(r,status);
 try{return JSON.parse(body);}catch(_){throw Error("FORMAT");}
}
function ekTrustedEndpoint(url){
 return typeof url==="string"&&/^https:\/\/(?:[a-z0-9-]+\.)*e-klase\.lv\/[a-zA-Z0-9._~/%-]+$/.test(url)&&!url.includes("%")&&!url.split("/").some(part=>part===".."||part===".")&&!url.includes("\\");
}
async function ekDiscovery(){
 const cfg=await ekRequest(EK_CONFIG);
 const address=cfg?.oidcDiscoveryUrl;
 if(!ekTrustedEndpoint(address))throw Error("DISCOVERY_CONFIG");
 const oidc=await ekRequest(address);
 const auth=oidc?.authorization_endpoint,token=oidc?.token_endpoint,issuer=oidc?.issuer;
 if(![auth,token,issuer].every(ekTrustedEndpoint))throw Error("DISCOVERY_ENDPOINT");
 return {address,auth,token,issuer};
}
function ekBase64Hex(hex){const chars="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";let out="",v=0,bits=0;for(let i=0;i<hex.length;i+=2){v=(v<<8)|parseInt(hex.slice(i,i+2),16);bits+=8;while(bits>=6){bits-=6;out+=chars[(v>>>bits)&63];}}if(bits)out+=chars[(v<<(6-bits))&63];return out;}
const EK_PENDING=EK_KEY+".pending";
function ekPending(){try{const p=Keychain.contains(EK_PENDING)?JSON.parse(Keychain.get(EK_PENDING)):{};return p.expires>Date.now()&&ekTrustedEndpoint(p.token)&&ekTrustedEndpoint(p.issuer)?p:{};}catch(_){return {};}}
async function ekStart(){
 const endpoints=await ekDiscovery();
 const verifier=(UUID.string()+UUID.string()).replace(/-/g,""),state=UUID.string(),nonce=UUID.string();
 const url=endpoints.auth+"?"+ekForm({client_id:"web",response_type:"code",response_mode:"query",scope:"openid profile offline_access",redirect_uri:EK_REDIRECT,state,nonce,code_challenge:ekBase64Hex(sfSha256(verifier)),code_challenge_method:"S256"});
 const p={verifier,state,url,token:endpoints.token,issuer:endpoints.issuer,expires:Date.now()+10*MIN};Keychain.set(EK_PENDING,JSON.stringify(p));return p;
}
async function ekFinish(callback,p){
 if(!p.state||p.expires<=Date.now()||!callback.startsWith(EK_REDIRECT+"?"))throw Error("CALLBACK");
 const q=ekQuery(callback);if(q.state!==p.state||!q.code||q.error)throw Error("CALLBACK");
 if(!ekTrustedEndpoint(p.token)||!ekTrustedEndpoint(p.issuer))throw Error("DISCOVERY_ENDPOINT");
 ekStore(await ekRequest(p.token,{grant_type:"authorization_code",client_id:"web",redirect_uri:EK_REDIRECT,code_verifier:p.verifier,code:q.code}),{issuer:p.issuer});
 if(Keychain.contains(EK_PENDING))Keychain.remove(EK_PENDING);
 HW={};saveLocal(EK_FILE,HW);saveLocal(DONE_FILE,{});saveLocal(TASK_PREFS,{});return true;
}
async function ekPasteCallback(){
 const p=ekPending();if(!p.state){const e=new Alert();e.title="Ссылка устарела";e.message="Начни вход через Safari заново.";e.addAction("OK");await e.presentAlert();return false;}
 const a=new Alert();a.title="Завершить вход";a.message="В Safari после входа скопируй полный адрес страницы family.e-klase.lv/redirect.html и вставь сюда. Не отправляй эту ссылку другим.";a.addSecureTextField("Вставь адрес","");a.addAction("Подключить");a.addCancelAction("Отмена");
 if(await a.presentAlert()!==0)return false;return await ekFinish(a.textFieldValue(0).trim(),p);
}
async function ekProbe(label,url){
 try{
  const r=new Request(url);r.timeoutInterval=6;r.onRedirect=()=>null;r.headers={Accept:"text/html,application/json;q=0.9,*/*;q=0.8"};
  let body="",failed=false;try{body=await r.loadString();}catch(_){failed=true;}
  const status=Number(r.response?.statusCode)||0,headers=r.response?.headers||{};
  const type=Object.entries(headers).find(([k])=>k.toLowerCase()==="content-type")?.[1]||"—";
  const safeType=String(type).split(";")[0].replace(/[^a-zA-Z0-9/+. -]/g,"").slice(0,70);
  return label+": "+(status?"HTTP "+status:"нет ответа")+" · "+safeType+" · "+body.length+" симв."+(failed?" · ошибка сети":"");
 }catch(_){return label+": ошибка запроса";}
}
async function ekDiagnostics(){
 const lines=await Promise.all([ekProbe("Портал","https://family.e-klase.lv/"),ekProbe("Конфигурация",EK_CONFIG)]);
 try{
  const cfg=await ekRequest(EK_CONFIG);
  const address=cfg?.oidcDiscoveryUrl;
  if(ekTrustedEndpoint(address)){
   lines.push("Discovery URL: "+address);
   lines.push(await ekProbe("OIDC",address));
   const oidc=await ekRequest(address);
   if(ekTrustedEndpoint(oidc?.authorization_endpoint))lines.push("Authorization endpoint: "+oidc.authorization_endpoint);
   if(ekTrustedEndpoint(oidc?.token_endpoint))lines.push("Token endpoint: "+oidc.token_endpoint);
   const p=await ekStart();
   lines.push(await ekProbe("Вход",p.url));
  }else{
   lines.push("Discovery URL отсутствует или не на домене E-klase");
   lines.push("Поля конфигурации: "+Object.keys(obj(cfg)).filter(k=>/^[a-zA-Z0-9_-]+$/.test(k)).join(", "));
  }
 }catch(e){lines.push("Ошибка: "+(/^(HTTP_\d+|DISCOVERY_CONFIG|DISCOVERY_ENDPOINT|NETWORK|FORMAT)$/.test(e.message)?e.message:"UNKNOWN"));}
 const report=lines.join("\n");
 const a=new Alert();a.title="Диагностика E-klase";a.message=report+"\n\nТолько публичные адреса и HTTP-статусы; без паролей, кодов и токенов.";a.addAction("Скопировать отчёт");a.addCancelAction("Закрыть");if(await a.presentAlert()===0)Pasteboard.copyString(report);
}
function ekCallbackStatus(url,p){
 if(typeof url!=="string"||!url.startsWith(EK_REDIRECT+"?"))return "";
 const q=ekQuery(url);
 if(q.state!==p.state)return "other_state";
 if(q.error)return "oidc_error";
 return q.code?"code":"no_code";
}
function ekNavigationLabel(url,p){
 if(typeof url!=="string")return "";
 const status=ekCallbackStatus(url,p);if(status)return "callback: "+status;
 const match=url.match(/^https:\/\/([a-z0-9.-]+)(\/[^?#]*)?/i);if(!match)return "";
 const host=match[1].toLowerCase(),path=match[2]||"/";
 if(!["family.e-klase.lv","auth.e-klase.lv"].includes(host))return "";
 if(host==="family.e-klase.lv")return "family: "+(path==="/redirect.html"?"redirect":path==="/"?"portal":"other");
 if(path==="/connect/authorize")return "auth: authorize";
 if(/login|signin|sign-in/i.test(path))return "auth: login";
 if(/success|continue|callback/i.test(path))return "auth: continue";
 if(/consent/i.test(path))return "auth: consent";
 return "auth: other";
}
async function ekLogin(){
 const a=new Alert();a.title="E-klase Connect";a.message="После успешного входа нажми Turpināt один раз, затем закрой окно крестиком. School Flow перехватит код до загрузки портала.";
 a.addAction("Скопировать ссылку для Safari");a.addAction("Завершить вход из Safari");a.addAction("Встроенный вход");a.addAction("Диагностика");a.addAction("Проверить официальный портал");a.addCancelAction("Отмена");
 const mode=await a.presentSheet();if(mode===-1)return false;
 if(mode===1)return await ekPasteCallback();
 if(mode===3){await ekDiagnostics();return false;}
 if(mode===4){Pasteboard.copyString("https://family.e-klase.lv/");const info=new Alert();info.title="Адрес портала скопирован";info.message="Открой Safari вручную и вставь адрес. Проверь, открывается ли обычный вход E-klase. Это только проверка, не подключение School Flow.";info.addAction("OK");await info.presentAlert();return false;}
 const p=await ekStart();
 if(mode===0){
  Pasteboard.copyString(p.url);
  const info=new Alert();info.title="Ссылка скопирована";info.message="Открой приложение Safari вручную (синий компас), вставь ссылку в адресную строку и войди. После входа скопируй полный адрес redirect.html, вернись в School Flow и выбери «Завершить вход из Safari». Не отправляй эти ссылки в чат. Если опять появится файл 0 КБ, запусти диагностику.";info.addAction("OK");await info.presentAlert();return false;
 }
 const info=new Alert();info.title="Завершение входа";info.message="На странице «Pieslēgšanās veiksmīga!» нажми Turpināt один раз. После этого закрой окно крестиком, даже если страница останется прежней. Если код получен, School Flow завершит вход сам.";info.addAction("Открыть E-klase");info.addCancelAction("Отмена");if(await info.presentAlert()!==0)return false;
 const view=new WebView();let callback="",oidcError=false;const trace=[];
 function record(url){const label=ekNavigationLabel(url,p);if(label&&trace[trace.length-1]!==label){trace.push(label);if(trace.length>20)trace.shift();}}
 view.shouldAllowRequest=r=>{
  const url=r.url;record(url);
  if(callback||oidcError)return false;
  const status=ekCallbackStatus(url,p);
  if(status==="code"){callback=url;return false;}
  if(status==="oidc_error"){oidcError=true;return false;}
  return true;
 };
 try{await view.loadURL(p.url);}catch(_){if(!callback&&!oidcError)throw Error("LOGIN");}
 if(!callback&&!oidcError)await view.present(true);
 if(!callback&&!oidcError){try{const address=await view.evaluateJavaScript("location.href");record(address);const status=ekCallbackStatus(address,p);if(status==="code")callback=address;if(status==="oidc_error")oidcError=true;}catch(_){}}
 if(callback)return await ekFinish(callback,p);
 const report=["School Flow 18.0.1","Код получен: нет","OIDC отказ: "+(oidcError?"да":"нет"),"Этапы: "+(trace.join(" → ")||"не получены")].join("\n");
 const e=new Alert();e.title="Вход не завершён";e.message=report+"\n\nПопробуй новый вход через Safari. Отчёт не содержит URL, кодов или токенов.";e.addAction("Скопировать отчёт");e.addCancelAction("Закрыть");if(await e.presentAlert()===0)Pasteboard.copyString(report);return false;
}

async function ekRefresh(session){
 if(!session.refresh||!session.issuer)throw Error("AUTH");
 try{const ep=await ekDiscovery();if(ep.issuer!==session.issuer)throw Error("AUTH");return ekStore(await ekRequest(ep.token,{grant_type:"refresh_token",client_id:"web",refresh_token:session.refresh}),session);}
 catch(e){if(["HTTP_400","HTTP_401","HTTP_403"].includes(e.message))throw Error("AUTH");throw e;}
}
function hwEntities(value){
 const named={amp:"&",lt:"<",gt:">",quot:'"',apos:"'",nbsp:" "};
 return value.replace(/&(amp|lt|gt|quot|apos|nbsp|#\d+|#x[\da-f]+);/gi,(original,key)=>{
  key=key.toLowerCase();
  if(key[0]!=="#")return named[key];
  const n=key[1]==="x"?parseInt(key.slice(2),16):Number(key.slice(1));
  return n>0 && n<=0x10ffff?String.fromCodePoint(n):original;
 });
}
function hwPlain(value){
 return hwEntities(clean(value).replace(/<br\b[^>]*>|<\/(?:p|div|li)\s*>/gi,"\n")
  .replace(/<\/?[a-z][\w:-]*(?:\s[^<>]*)?\/?>/gi,"")).replace(/\n{3,}/g,"\n\n").trim();
}
function hwFileUrl(value){
 if(typeof value!=="string")return "";
 const url=value.trim();
 if(/[\s\\\x00-\x1f]/.test(url))return "";
 if(/^https:\/\/[a-z0-9.-]+(?::\d+)?(?:[/?#]|$)/i.test(url))return url;
 if(/^\/(?!\/)/.test(url))return "https://family.e-klase.lv"+url;
 return "";
}
function hwFiles(files,html){
 const result=new Map();
 function add(name,url){
  name=clean(name)||url;
  if(name)result.set(JSON.stringify([name,url]),url?{name,url}:name);
 }
 for(const file of list(files)){
  const url=hwFileUrl(typeof file==="string"?file:file?.url||file?.downloadUrl||file?.href||file?.link);
  add(typeof file==="string"?file:file?.name||file?.fileName||file?.title,url);
 }
 const anchor=/<a\b[^>]*?\shref\s*=\s*(["'])(.*?)\1[^>]*>([\s\S]*?)<\/a\s*>/gi;
 let match;
 while((match=anchor.exec(html||""))){
  const url=hwFileUrl(hwEntities(match[2]));
  if(url)add(hwPlain(match[3]),url);
 }
 return [...result.values()];
}
function attachmentType(file){const name=String(file.name||file.url||file).split(/[?#]/)[0].toLowerCase();return /\.(png|jpe?g|gif|webp|heic)$/.test(name)?"Фото":/\.pdf$/.test(name)?"PDF":/\.(docx?|pptx?|xlsx?)$/.test(name)?"Документ":"Файл";}
function hwFileMarkup(row){
 return hwFiles(row.attachments,row.task).map(file=>typeof file==="string"
  ? '<div class="muted">📎 '+esc(file)+'</div>'
  : '<div style="margin:8px 0"><a style="display:block;padding:10px;border:1px solid #405068;border-radius:9px;color:#9ed7ff" href="schoolflow-file:'+esc(encodeURIComponent(file.url))+'">'+esc(attachmentType(file))+' · '+esc(file.name)+' ›</a></div>').join("");
}
function ekExamRows(lesson, day){
 const subject=clean(lesson.classJournalName);
 if(!subject)return [];
 const marked=list(lesson.lessonSubjects).filter(item=>item?.isTest===true && !item.isDraft);
 const scheduled=list(lesson.scheduledTests).filter(item=>item && !item.isDraft);
 const rows=[];
 for(const item of [...scheduled,...marked]){
  const topic=[item.question,item.topic,item.title,item.description,item.value?.text,item.text,item.value,item.name]
   .find(value=>typeof value==="string" && value.trim());
  const task=hwPlain(topic||"");
  const date=String(item.lessonDate||day.date||"").slice(0,10);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date))continue;
  const lessonNumber=Number(item.lessonNumberInDiary ?? (date===String(day.date).slice(0,10)?lesson.lessonNumber:undefined));
  const slot=Number.isInteger(lessonNumber)&&lessonNumber>0?lessonNumber:null;
  rows.push({id:JSON.stringify(["exam",date,subject,task,slot]),kind:"exam",date,subject,task,lessonNumber:slot,attachments:hwFiles(item.attachments,item.description)});
 }
 return rows.filter(row=>row.task || !rows.some(other=>other.date===row.date && other.task));
}
function diaryGrades(days){
 const rows=[];
 for(const day of days)for(const lesson of list(day.lessons)){
  const subject=clean(lesson.classJournalName);
  for(const entry of list(lesson.lessonEvaluations||lesson.evaluations||lesson.grades||lesson.marks)){
   const raw=entry?.evaluation?.value??entry?.value?.text??entry?.value??entry?.grade??entry?.mark??entry;
   if(subject && /^(10|[1-9])$/.test(String(raw).trim()))rows.push({subject,value:Number(raw),date:String(day.date).slice(0,10)});
  }
 }
 return rows;
}
function ekDiaryRows(days, stats) {
 if (!Array.isArray(days)) throw Error("FORMAT");
 const rows = [];
 for (const day of days) {
  if (day?.date && day.lessons == null) { stats.days++; continue; }
  if (!Array.isArray(day?.lessons)) throw Error("FORMAT");
  stats.days++;
  for (const lesson of day.lessons) {
   stats.lessons++;
   if (!lesson || typeof lesson !== "object" || Array.isArray(lesson) || (lesson.homeTasks != null && !Array.isArray(lesson.homeTasks))) throw Error("FORMAT");
   rows.push(...ekExamRows(lesson,day));
   for (const entry of list(lesson.homeTasks)) {
    stats.items++;
    const task = typeof entry?.task?.text === "string" ? entry.task.text.trim() : "";
    const attachments=hwFiles([...list(entry?.task?.attachments),...list(entry?.attachments)],task);
    const date = [entry?.lessonDate,lesson.lessonDate,day.date].map(value => {
     const iso = /^(\d{4}-\d{2}-\d{2})(?:T|$)/.exec(value)?.[1];
     const time = iso && Date.parse(iso+"T00:00:00Z");
     return Number.isFinite(time) && ymd(new Date(time))===iso ? iso : "";
    }).find(Boolean);
    const subj = clean(lesson.classJournalName);
    if (!date) stats.noDate++;
    if (!subj) stats.noSubject++;
    if (!task && !attachments.length) stats.noContent++;
    if (!date || !subj || (!task && !attachments.length)) { stats.rejected++; continue; }
    const id = JSON.stringify([date, subj, task, attachments]);
    rows.push({id, date, subject:subj, task, attachments});
   }
  }
 }
 return rows;
}
function ekDiaryWeeks(now) {
 const monday = plusDays(midnight(now), -((now.getUTCDay()+6)%7));
 return [0,7].map(offset => ({from:ymd(plusDays(monday,offset)), to:ymd(plusDays(monday,offset+6))}));
}
function examVisible(row,now){
 if(row.kind!=="exam")return true;
 const today=ymd(now);
 if(row.date!==today)return row.date>today;
 const lessons=daySchedule(now,"9c");
 const exact=lessons.find(l=>row.lessonNumber!=null && Number(l.n)===row.lessonNumber);
 if(exact)return exact.end>now;
 const matches=lessons.filter(l=>hwKey(l.subj)===hwKey(row.subject));
 return !matches.length || matches.some(l=>l.end>now);
}
function ekUpcoming(now=getNow()){return list(HW.homework).filter(x=>x.date>=ymd(now) && examVisible(x,now));}

 // Personal homework is matched to 9C, never 9B.
 function hwKey(s){
   const key=subject(clean(s)).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-zа-яё0-9]+/g," ").trim();
   const aliases={"matem":"matematika","математика":"matematika","latv val":"latviesu valoda","latviesu val":"latviesu valoda","anglu val":"anglu valoda","anglu":"anglu valoda","krievu val":"krievu valoda","vacu val":"vacu valoda","latvijas un pasaules vesture":"vesture","latvijas un pas vesture":"vesture","sports un veseliba":"sports","klases audzinasanas stunda":"klases stunda","klases audzinasanas st":"klases stunda","klases st":"klases stunda","dizains un tehnol":"dizains un tehnologijas","socialas zin":"socialas zinibas"};
   const language=key.match(/\b(anglu|krievu|vacu|francu|spanu)\b/);
   if(language&&(/\bsvesvaloda\b/.test(key)||/\bsvesv\b/.test(key)||/\bvaloda\b/.test(key)||/\bval\b/.test(key)||key===language[1]))return language[1]+" valoda";
   return aliases[key]||key;
 }
 function hwDay(now){
   const today=midnight(now);
   if(daySchedule(today,"9c").some(l=>l.end>now))return today;
   for(let i=1;i<=7;i++){const d=plusDays(today,i);if(daySchedule(d,"9c").length)return d;}
   return plusDays(today,1);
 }
 function hwRows(d){const now=getNow();return list(HW.homework).filter(x=>x.date===ymd(d) && examVisible(x,now));}
 function hwFor(d,subj){const key=hwKey(subj);return key?hwRows(d).filter(x=>hwKey(x.subject)===key):[];}
 function examSearchUrl(exam){
  const query=[exam.subject,exam.task,"uzdevumi ar risinājumiem atbildes"].filter(Boolean).join(" ");
  return "https://www.google.com/search?q="+encodeURIComponent(query);
 }
 function examMarkup(exam){
  const link="schoolflow-file:"+encodeURIComponent(examSearchUrl(exam));
  return '<div class="hw"><div class="hwtitle">Контрольная работа</div><div class="hwtext">'+esc(exam.task||"Тема не указана")+'</div><a style="color:#9ed7ff" href="'+esc(link)+'">Найти ответы и разборы ›</a></div>';
 }
 function hwMarkup(tasks){return tasks.map(x=>x.kind==='exam'?examMarkup(x):'<div class="hw"><div class="hwtitle">📚 Домашнее задание</div><div class="hwtext">'+esc(hwPlain(x.task))+'</div>'+hwFileMarkup(x)+'</div>').join("");}
 function hwWidgetPreview(now){
   const d=hwDay(now),rows=hwRows(d).filter(x=>x.kind!=="exam"),lessons=daySchedule(d,"9c"),me=lessonState(now,"9c"),preferred=me.current||me.next;
   const l=(preferred&&ymd(preferred.start)===ymd(d)&&hwFor(d,preferred.subj).some(x=>x.kind!=="exam")?preferred:null)||lessons.find(x=>hwFor(d,x.subj).some(task=>task.kind!=="exam"));
   const upcoming=ekUpcoming(now).filter(x=>x.kind!=="exam");
   const tasks=l?hwFor(d,l.subj).filter(x=>x.kind!=="exam"):rows.length?rows:upcoming;
   if(!tasks.length)return null;
   const first=tasks[0],value=hwPlain(first.task).replace(/\s+/g," ")||list(first.attachments).map(f=>typeof f==="string"?f:f.name).join(", ");
   const date=new Date(first.date+"T00:00:00Z");
   const label=first.date===ymd(now)?"Сегодня":first.date===ymd(plusDays(now,1))?"Завтра":SHORT_DAYS[date.getUTCDay()]+" "+dateText(date);
   return {title:label+" · "+subject(l?l.subj:first.subject),value:"📚 "+value,count:upcoming.length};
 }

function ekSafeError(e){const msg=String(e?.message||"");return /^(HTTP_\d{3}|AUTH|NETWORK|PROFILE|FORMAT|DISCOVERY_CONFIG|DISCOVERY_ENDPOINT)$/.test(msg)?msg:"UNKNOWN";}
async function refreshHomework(force=false){
 HW=obj(readLocal(EK_FILE));let session=ekSession();if(!session.access)return;
 if(Number(HW.retryAt)>Date.now())return;
 if(!force&&Date.now()-Number(HW.lastAttempt||0)<EK_TTL)return;
 const weeks=ekDiaryWeeks(getNow()), previous=obj(HW.diaryWeeks), buckets={}, reports=[];
 const cached=list(HW.homework);
 HW.lastAttempt=Date.now(); HW.retryAt=0; HW.firstError=""; HW.challenge="none";
 let stopped=false, successes=0, profile=null;
 async function authenticated(url,context){
  try{return await ekRequest(url,null,session.access,context);}
  catch(e){
   HW.firstError=ekSafeError(e);
   if(HW.firstError!=="HTTP_401"||!session.refresh)throw e;
   session=await ekRefresh(session);
   return await ekRequest(url,null,session.access,context);
  }
 }
 for(const {from,to} of weeks){
  buckets[from]=list(previous[from] ?? cached.filter(row=>row.date>=from && row.date<=to));
  const stats={from,to,result:"SKIPPED",days:0,lessons:0,items:0,accepted:0,rejected:0,noDate:0,noSubject:0,noContent:0};
  reports.push(stats);
  if(stopped)continue;
  const url="https://family.e-klase.lv/api/diary?from="+from+"&to="+to;
  let stage="profile";
  try{
   if(!profile){
    const response=await authenticated("https://family.e-klase.lv/api/user/profiles/by-year");
    const selected=response?.defaultProfile;
    const id=value=>typeof value==="string" || Number.isSafeInteger(value) ? String(value).trim() : "";
    const profileId=id(selected?.profileId),classId=id(selected?.classId);
    if(!/^\d+$/.test(profileId)||!/^\d+$/.test(classId))throw Error("PROFILE");
    profile={profileId,classId};
   }
   stage="diary";
   const raw=await authenticated(url,profile);
   stage="normalize";
   const rows=ekDiaryRows(raw,stats);
   if(!rows.length && stats.rejected)throw Error("FORMAT");
   HW.gradeWeeks=obj(HW.gradeWeeks);
   HW.gradeWeeks[from]=diaryGrades(raw);
   buckets[from]=[...new Map(rows.map(row=>[row.id,row])).values()];
   stats.accepted=buckets[from].length;stats.result="HTTP_200";successes++;
  }catch(e){
   if(["invalid_token","insufficient_scope","invalid_request","bearer","other"].includes(e.challenge))HW.challenge=e.challenge;
   const code=ekSafeError(e);stats.result=code;HW.detail=code;HW.stage=stage;
   HW.status=code==="PROFILE"?"PROFILE":["AUTH","HTTP_401"].includes(code)?"AUTH":code==="HTTP_429"?"LIMIT":code==="HTTP_403"?"PERMISSION":code==="FORMAT"?"FORMAT":"NETWORK";
   stopped=stage==="profile"||["AUTH","LIMIT","PERMISSION"].includes(HW.status);
   if(HW.status==="LIMIT")HW.retryAt=Date.now()+60*MIN;
  }
 }
 HW.gradeWeeks=Object.fromEntries(Object.entries(obj(HW.gradeWeeks)).filter(([week])=>has(buckets,week)));
 HW.diaryWeeks=buckets;HW.weekReports=reports;
 if(successes){
  const unique=new Map(Object.values(buckets).flat().map(row=>[row.id,row]));
  HW.homework=[...unique.values()].sort((a,b)=>a.date.localeCompare(b.date)||a.subject.localeCompare(b.subject));
  HW.updatedAt=Date.now();
  if(successes===weeks.length){HW.status="OK";HW.detail="HTTP_200";HW.stage="diary";}
  else HW.status="PARTIAL";
 }
 saveLocal(EK_FILE,HW);
}
async function ekSessionReport(){
 const session=ekSession();
 const lines=["School Flow 18.0.1","Сессия: "+(session.access?"получена":"нет"),"Refresh token: "+(session.refresh?"есть":"нет"),"Срок: "+(session.expires>0?Math.round((session.expires-Date.now())/1000)+" сек.":"не указан"),"Этап: "+(["profile","diary","diary retry","refresh","normalize"].includes(HW.stage)?HW.stage:"не проверен"),"Ответ: "+(ekSafeError({message:HW.detail})), "Первый ответ: "+(HW.firstError?ekSafeError({message:HW.firstError}):"—")];
 try{const cfg=await ekRequest(EK_CONFIG);if(ekTrustedEndpoint(cfg?.oidcDiscoveryUrl)){const d=await ekRequest(cfg.oidcDiscoveryUrl);const scopes=list(d?.scopes_supported).filter(s=>typeof s==="string"&&/^[a-zA-Z0-9._:-]{1,60}$/.test(s)).slice(0,30);lines.push("Доступные scopes: "+(scopes.join(", ")||"не указаны"));const granted=String(session.scope||"").split(/\s+/).filter(s=>scopes.includes(s));lines.push("Выданные scopes (из публичного списка): "+(granted.join(", ")||"не указаны"));}}catch(_){lines.push("Scopes: недоступны");}
 for(const p of list(HW.weekReports)){
  lines.push(p.from+" — "+p.to+" · "+p.result,"Дней: "+p.days+"; уроков: "+p.lessons+"; записей ДЗ: "+p.items+"; принято: "+p.accepted,
   "Пропущено: "+p.rejected+" (без даты: "+p.noDate+", предмета: "+p.noSubject+", содержимого: "+p.noContent+")");
 }
 const selected=hwDay(getNow()), rows=hwRows(selected), keys=new Set(daySchedule(selected,"9c").map(l=>hwKey(l.subj)));
 lines.push(ymd(selected)+": заданий "+rows.length+", совпало с расписанием "+rows.filter(row=>keys.has(hwKey(row.subject))).length);
 lines.push("Сохранено заданий: "+list(HW.homework).length+"; предстоящих: "+ekUpcoming().length);
 lines.push("WWW-Authenticate: "+(["invalid_token","insufficient_scope","invalid_request","bearer","other","none"].includes(HW.challenge)?HW.challenge:"не проверен"));
 if(session.access){try{await ekRequest("https://family.e-klase.lv/api/user",null,session.access);lines.push("API /user: HTTP_200");}catch(e){lines.push("API /user: "+ekSafeError(e));}}
 const report=lines.join("\n"),a=new Alert();a.title="Диагностика сессии";a.message=report+"\n\nБез паролей, токенов, ID и домашних заданий.";a.addAction("Скопировать отчёт");a.addCancelAction("Закрыть");if(await a.presentAlert()===0)Pasteboard.copyString(report);
}
function ekStatus(){
 if(!ekSession().access)return "Не подключено";
 if(HW.status==="PROFILE")return "E-klase не вернул профиль или класс";
 if(HW.status==="PARTIAL")return "Обновлена одна неделя из двух";
 if(HW.status==="OK"&&!list(HW.homework).length)return "Заданий нет";
 if(HW.status==="AUTH")return "API не принял сессию"+(HW.detail?" ("+ekSafeError({message:HW.detail})+")":"");if(HW.status==="PERMISSION")return "E-klase не разрешил доступ";if(HW.status==="LIMIT")return "Лимит запросов; повтор позже";if(HW.status==="FORMAT")return "Неизвестный формат E-klase";if(HW.status==="NETWORK")return "Нет связи; сохранённые данные";
 return HW.updatedAt?"Обновлено: "+new Date(HW.updatedAt).toLocaleString("ru-RU",{timeZone:TZ}):"Ещё не синхронизировано";
}
function ekSummary(now){return !ekSession().access?"E-klase · подключить ›":HW.status==="AUTH"?"E-klase · войти снова ›":!HW.updatedAt?"E-klase · домашние задания ›":"Домашка: "+ekUpcoming(now).length+(HW.status==="OK"?"":"*")+" ›";}
function ekLink(){return '<section><a style="color:#9ed7ff;font-weight:700" href="'+esc(actionURL({view:"homework"}))+'">E-klase · домашние задания →</a><div class="sub">'+esc(ekStatus())+'</div><div class="muted">После нажатия закрой окно кнопкой Done.</div></section>';}
async function examResults(exam){
 const link=examSearchUrl(exam),query=link.slice(link.indexOf("?q=")+3);
 try{
  const req=new Request("https://www.bing.com/search?format=rss&q="+query);
  req.timeoutInterval=4;
  const xml=await req.loadString();
  if(req.response?.statusCode!==200)return [];
  return (xml.match(/<item>[\s\S]*?<\/item>/gi)||[]).slice(0,3).map(item=>{
   const field=name=>hwEntities((item.match(new RegExp("<"+name+">([\\s\\S]*?)</"+name+">","i"))?.[1]||"").replace(/^<!\[CDATA\[|\]\]>$/g,""));
   return {title:field("title"),url:hwFileUrl(field("link"))};
  }).filter(hit=>hit.title && hit.url);
 }catch(_){return [];}
}
async function homeworkDetails(){
 await refreshHomework(false);const a=new Alert();a.title="E-klase · Mājasdarbi";a.message=ekStatus();a.addAction("Посмотреть задания");a.addAction(ekSession().access?"Войти заново":"Подключить E-klase");a.addAction("Обновить");a.addAction("Диагностика сессии");a.addDestructiveAction("Отключить и очистить домашку");a.addCancelAction("Закрыть");
 const choice=await a.presentSheet();if(choice===-1)return;
 if(choice===3){await ekSessionReport();return;}
 if(choice===4){const confirm=new Alert();confirm.title="Удалить локальную сессию и домашку?";confirm.addDestructiveAction("Удалить");confirm.addCancelAction("Отмена");if(await confirm.presentAlert()===0){if(Keychain.contains(EK_KEY))Keychain.remove(EK_KEY);if(Keychain.contains(EK_PENDING))Keychain.remove(EK_PENDING);HW={};saveLocal(EK_FILE,HW);saveLocal(DONE_FILE,{});saveLocal(TASK_PREFS,{});}return;}
 if(choice===1){try{if(await ekLogin())await refreshHomework(true);}catch(_){const e=new Alert();e.title="Вход не завершён";e.message="Не удалось получить сессию E-klase. Код: "+(["CALLBACK","AUTH","LOGIN","NETWORK","FORMAT","HTTP_400","HTTP_401","HTTP_403","HTTP_404","HTTP_429","DISCOVERY_CONFIG","DISCOVERY_ENDPOINT"].includes(_.message)?_.message:"UNKNOWN")+". Попробуй новый вход через Safari.";e.addAction("OK");await e.presentAlert();}}
 if(choice===2)await refreshHomework(true);
 if(HW.status==="AUTH"&&HW.detail)await ekSessionReport();
 if(choice===0||choice===1||choice===2){await classDetails("9c",getNow(),hwDay(getNow()));return;}
 const selected=hwDay(getNow());
 const nearest=ekUpcoming().find(row=>row.kind==="exam" && row.task);
 let results="";
 if(nearest){
  const hits=await examResults(nearest);
  results='<section><h2>Поиск по контрольной</h2><div>'+esc(nearest.subject+" · "+nearest.task)+'</div>'+hits.map(hit=>'<div class="item"><a style="color:#9ed7ff" href="schoolflow-file:'+encodeURIComponent(hit.url)+'">'+esc(hit.title)+'</a></div>').join("")+(hits.length?"":'<div class="sub">Нет результатов. Поиск можно открыть в карточке контрольной.</div>')+'</section>';
 }
 const rows=ekUpcoming().filter(x=>x.date!==ymd(selected)).map(x=>x.kind==="exam"?`<div class="item"><div class="name">${esc(x.date)} · ${esc(x.subject)}${examMarkup(x)}</div></div>`:'<div class="item"><div class="num">'+esc(x.date.slice(8,10)+"."+x.date.slice(5,7))+'</div><div class="name">'+esc(x.subject)+'<div class="sub" style="white-space:pre-wrap;overflow-wrap:anywhere">'+esc(hwPlain(x.task))+'</div>'+hwFileMarkup(x)+'</div></div>').join("");
 await presentDetails("Mājasdarbi",ekStatus(),results+'<section><div class="sub">'+esc(FULL_DAYS[selected.getUTCDay()]+" · "+dateText(selected))+'</div>'+classDayBody("9c",selected,getNow())+'</section><section><h2>Другие предстоящие задания</h2>'+(rows||'<div class="sub">'+(HW.updatedAt?"Нет других заданий в сохранённом списке":"Нет полученных данных")+'</div>')+'</section><div class="foot">Список доступных заданий E-klase. Вложения показаны по названию.</div>');
}

// Read only schedule-related settings. The old files are not changed or deleted.
async function loadSchedule() {
  USER=obj(readLocal("school_config.json"));
  try { const fm=FileManager.iCloud(), p=fm.joinPath(fm.documentsDirectory(),"school_config.json");
    if (fm.fileExists(p)) { if (!fm.isFileDownloaded(p)) await fm.downloadFileFromiCloud(p); USER=obj(JSON.parse(fm.readString(p))); }
  } catch (_) {}
  DIARY=obj(readLocal("school_eklase.json"));
}
function validBells(a) { return Array.isArray(a) && a.length>0 && a.every((r,i)=>Array.isArray(r)&&Number.isInteger(Number(r[0]))&&Number(r[0])>0&&/^\d{2}:\d{2}$/.test(r[1])&&/^\d{2}:\d{2}$/.test(r[2])&&r[1]<r[2]&&r[2]<="23:59"&&Number(r[1].slice(3))<60&&Number(r[2].slice(3))<60&&(!i||(a[i-1][2]<=r[1]&&Number(a[i-1][0])<Number(r[0])))); }
function monday(d) { return plusDays(midnight(d),-((d.getUTCDay()+6)%7)); }
function daySchedule(d,cls,baseline=false) {
  const date=ymd(d), weekday=d.getUTCDay();
  const changes=list(DIARY.changes).filter(x=>x && !x.restored && String(x.cls||"9c").toLowerCase()===cls && x.date===date && (x.cancelled===true||x.replacement||x.room)).map(x=>({date,cls,replace:{[x.n]:x.cancelled===true?null:{subj:x.replacement,room:x.room||undefined}}}));
  const overrides=baseline?[]:[...BASE_OVERRIDES,...changes,...list(USER.overrides)].filter(x=>x && (!x.cls||x.cls==="*"||String(x.cls).toLowerCase()===cls) && (x.date?x.date===date:x.from<=date&&date<=x.to));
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
function lessonState(now,cls) {
  const lessons=daySchedule(now,cls), first=lessons[0], last=lessons[lessons.length-1];
  const current=lessons.find(x=>x.start<=now&&now<x.end), next=lessons.find(x=>x.start>now);
  const kind=current?"now":!first?"off":now<first.start?"before":now>=last.end?"after":"break";
  let upcoming=next;
  if(!upcoming) for(let i=1;i<=120;i++){ upcoming=daySchedule(plusDays(now,i),cls)[0]; if(upcoming)break; }
  const remaining=lessons.filter(lesson=>lesson.end>now).length;
  return {kind,current,next,upcoming,first,last,remaining};
}
// Only choose a departure stop in the travel modes; lessons and weekends are unchanged.
function fallbackPlace(state){return state.kind==="before"?PLACES.krasta:state.kind==="after"?PLACES.malnavas:null;}
function distanceToStop(lat,lon,place){
  const r=Math.PI/180;
  const a=Math.sin((place.lat-lat)*r/2)**2+Math.cos(lat*r)*Math.cos(place.lat*r)*Math.sin((place.lon-lon)*r/2)**2;
  return 12742000*Math.asin(Math.sqrt(Math.max(0,Math.min(1,a))));
}
function homeStop(p){return !!p&&(p.key===PLACES.malnavas.key||String(p.direction)===String(PLACES.malnavas.direction)&&String(p.toward)===String(PLACES.malnavas.toward));}
function lowPower(){try{return typeof Device.isInLowPowerMode==="function"&&Device.isInLowPowerMode();}catch(_){return false;}}
const ENGINE_FILE="school_engine_status.json";
function engineLog(key,value){const d=obj(readLocal(ENGINE_FILE));d[key]={value,ts:Date.now()};saveLocal(ENGINE_FILE,d);}
// Public school entrance shared with the classmates edition. No user coordinates are retained.
const SCHOOL_WALK_ENTRANCE={lat:56.90781,lon:24.18016};
function schoolWalkEstimate(lat,lon,accuracy){
 if(!Number.isFinite(accuracy)||accuracy<0||accuracy>150)return null;
 const d=distanceToStop(lat,lon,SCHOOL_WALK_ENTRANCE);
 return d<=850?Math.max(1,Math.ceil(d*1.25/75)):null;
}
function schoolWalkLate(now,state,gps,stamp=Date.now()){
 const walk=gps?.schoolWalk, first=state.first?.start, age=stamp-gps?.ts;
 if(state.kind!=="before"||!first||!Number.isFinite(+first)||!Number.isInteger(walk)||walk<1||walk>15||!Number.isFinite(age)||age<0||age>=MIN)return 0;
 return Math.max(0,Math.ceil((+now+walk*MIN-+first)/MIN));
}
const schoolWalkWarning=m=>m>0?`Пешком: опоздание ≈ ${m} мин`:"";
function nearestStop(location){
 const lat=location?.latitude,lon=location?.longitude,accuracy=location?.horizontalAccuracy;
 if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180)return null;
 if(Number.isFinite(accuracy)&&(accuracy<0||accuracy>1000))return null;
 const valid=p=>p&&Number.isFinite(p.lat)&&Number.isFinite(p.lon);
 // The private installer supplies the endpoint stops. Optional locally configured
 // home/school anchors override those public stop coordinates.
 const anchors=obj(USER.transportAnchors);
 const home=valid(anchors.home)?anchors.home:PLACES.krasta;
 const school=valid(anchors.school)?anchors.school:PLACES.malnavas;
 if(!valid(home)||!valid(school))return null;
 const hd=distanceToStop(lat,lon,home),sd=distanceToStop(lat,lon,school);
 const margin=Math.max(50,Number.isFinite(accuracy)?accuracy:50);
 const previous=cachedGPS(30*MIN);
 const ambiguous=Math.abs(hd-sd)<=margin;
 const zone=ambiguous&&previous?.zone?previous.zone:sd<hd?"school":"home";
 const ranked=Object.values(PLACES).filter(p=>valid(p)&&has(TRAM_SCHED,p.key)&&homeStop(p)===(zone==="school")).map(p=>({key:p.key,dist:distanceToStop(lat,lon,p)})).sort((a,b)=>a.dist-b.dist);
 if(!ranked.length)return null;
 return {key:ranked[0].key,zone,schoolWalk:schoolWalkEstimate(lat,lon,accuracy),walk:Math.max(1,Math.ceil(ranked[0].dist*1.25/75)),approx:ambiguous||(ranked.length>1&&ranked[1].dist-ranked[0].dist<2*margin)};
}
// Only the selected public stop, zone, walking estimates and timestamp are stored locally.
const GPS_CACHE='school_direction_gps_v2.json';
function cachedGPS(maxAge){const c=readLocal(GPS_CACHE),age=Date.now()-c?.ts;return c&&has(PLACES,c.key)&&["home","school"].includes(c.zone)&&Number.isFinite(age)&&age>=0&&age<maxAge?c:null;}
async function locateStop(force=false){
 const recent=cachedGPS(lowPower()?5*MIN:60*1000);
 if(!force&&recent)return {...recent,source:'cache'};
 if(!force&&lowPower()&&config.runsInWidget){const last=cachedGPS(30*MIN);if(last)return {...last,source:'cache'};}
 let timeout;
 try{
  Location.setAccuracyToHundredMeters();
  const result=await Promise.race([Location.current(),new Promise(resolve=>{timeout=Timer.schedule(config.runsInWidget||args.widgetAction?3:6,false,()=>resolve(null));})]);
  const nearest=nearestStop(result);engineLog('GPS',nearest?'OK':result?'Нет подходящей остановки':'Тайм-аут');
  if(nearest){const record={...nearest,ts:Date.now()};saveLocal(GPS_CACHE,record);return {...record,source:'gps'};}
 }catch(_){engineLog('GPS','Ошибка доступа');}finally{try{timeout?.invalidate();}catch(_){}}
 const last=cachedGPS(lowPower()?30*MIN:15*MIN);
 return last?{...last,source:'cache'}:null;
}
function transitPlace(state,gps=null,always=false){
 if(!always&&(state.kind==="now"||state.kind==="break")&&gps?.zone!=="home")return null;
 const candidate=gps&&has(PLACES,gps.key)?PLACES[gps.key]:null;
 if(candidate)return candidate;
 return fallbackPlace(state)||(always?(state.kind==="after"||state.kind==="now"||state.kind==="break"?PLACES.malnavas:PLACES.krasta):null);
}
function gpsLabel(gps){return !gps?'По расписанию':(gps.source==='cache'?'GPS · кеш':gps.approx?'GPS ≈':'GPS')+(gps.zone==="home"?' · дом':' · школа');}
async function resolveTransit(state,now,force=false){
 const gps=await locateStop(force),place=transitPlace(state,gps);
 if(!place)return {place:null,rows:[],gps};
 const data=await getTransit(place,getNow(),force);
 return {...data,gps};
}
function timetable(place,d) { const type=[0,6].includes(d.getUTCDay())?"we":"wd"; return TRAM_SCHED[place.key][type].split(",").map(s=>{const [m,route]=s.split(":");return {at:+midnight(d)+Number(m)*MIN,route,live:false};}); }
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
  const scheduled=[-1,0,1].flatMap(i=>timetable(place,plusDays(now,i))).filter(x=>x.at>=+now).sort((a,b)=>a.at-b.at);
  return ["7","14"].map(route=>list(live).filter(x=>x&&x.route===route&&Number.isFinite(x.at)&&x.at>=+now&&x.at<=+now+180*MIN).sort((a,b)=>a.at-b.at)[0]||scheduled.find(x=>x.route===route)||{route,at:null,live:false});
}
function upcomingTrams(place,now,live,limit=3){
 const planned=[0,1].flatMap(i=>timetable(place,plusDays(now,i))).filter(t=>t.at>=+now);
 return ["7","14"].flatMap(route=>{
 const fresh=list(live).filter(t=>t.route===route&&Number.isFinite(t.at)&&t.at>=+now&&t.at<=+now+180*MIN).sort((a,b)=>a.at-b.at);
 const last=fresh.length?fresh[fresh.length-1].at:0;
 const rest=planned.filter(t=>t.route===route&&t.at>last&&!fresh.some(x=>Math.abs(x.at-t.at)<5*MIN));
 return fresh.concat(rest).sort((a,b)=>a.at-b.at).slice(0,limit);
 }).sort((a,b)=>a.at-b.at);
}
async function getTransit(place,now,force=false) { if(!place)return null;
  const file=`school_lite_live_${place.stop}.json`; let cache=readLocal(file), rows=[];
  if(!force&&cache&&Date.now()-cache.ts>=0&&Date.now()-cache.ts<(lowPower()?120000:45000))rows=list(cache.rows);
  else try { const req=new Request(`https://www.stops.lt/rigaapp/read.php?stopid=${place.stop}&time=${Date.now()}`); req.timeoutInterval=5; rows=parseLive(await req.loadString(),place,getNow()); saveLocal(file,{ts:Date.now(),rows});engineLog('Транспорт','OK'); } catch (_) {engineLog('Транспорт','Нет связи · плановые рейсы');}
  return {place,rows};
}
function weatherIcon(code,day) { if(!Number.isFinite(code))return "thermometer";if(code===0)return day?"sun.max.fill":"moon.stars.fill";if(code<=2)return day?"cloud.sun.fill":"cloud.moon.fill";if(code===3)return "cloud.fill";if(code===45||code===48)return "cloud.fog.fill";if(code>=95)return "cloud.bolt.rain.fill";if((code>=71&&code<=77)||code===85||code===86)return "cloud.snow.fill";return "cloud.rain.fill"; }
function temp(v) { return Number.isFinite(v)?`${v>=0?"+":""}${Math.round(v)}°`:"—"; }
async function getWeather(force=false) { const file="school_lite_weather_v2.json", cache=readLocal(file), age=Date.now()-cache?.ts;
  if(!force&&Number.isFinite(cache?.data?.t)&&age>=0&&age<15*MIN)return {...cache.data,stale:false};
  try { const req=new Request("https://api.open-meteo.com/v1/forecast?latitude="+encodeURIComponent(FLOW_PROFILE.weatherLat)+"&longitude="+encodeURIComponent(FLOW_PROFILE.weatherLon)+"&current=temperature_2m,apparent_temperature,weather_code,is_day&daily=sunrise,sunset,weather_code&forecast_days=7&timezone=Europe%2FRiga"); req.timeoutInterval=5; const response=await req.loadJSON(), x=response.current; if(!Number.isFinite(x?.temperature_2m))throw new Error("weather"); const data={t:x.temperature_2m,feels:x.apparent_temperature,code:x.weather_code,day:x.is_day,sun:list(response.daily?.time).map((date,i)=>({date,rise:response.daily.sunrise?.[i],set:response.daily.sunset?.[i],code:response.daily.weather_code?.[i]}))};saveLocal(file,{ts:Date.now(),data});return data; } catch (_) { return Number.isFinite(cache?.data?.t)&&age>=0&&age<180*MIN?{...cache.data,stale:true}:null; }
}
// Compact Liquid Glass UI: no nested, tall panels in the medium family.
const C={white:'#F8FAFF',muted:'#DCE6F3',soft:'#BCCBDD',blue:'#A5D1FF',pink:'#FFB9DF',green:'#98F0C3',yellow:'#FFE1A0',orange:'#FFD08D',red:'#FF9BA5',panel:'#FFFFFF'};

const PREF_FILE="school_flow_appearance.json";
const PALETTES={
 Auto:null,Midnight:["#101E39","#142046","#271D44"],Frost:["#21465D","#204058","#112836"],
 Aurora:["#113D46","#153051","#422664"],Sakura:["#47243F","#3F2349","#261F44"],OLED:["#000000","#000000","#000000"]
};
const INKS={sky:"#A5D1FF",rose:"#FFB9DF",mint:"#98F0C3",lilac:"#D6BEFF",gold:"#FFDF96"};
function isoDay(s){
 if(typeof s!=="string"||!/^\d{4}-\d\d-\d\d$/.test(s))return null;
 const d=new Date(s+"T00:00:00Z");
 return Number.isFinite(+d)&&ymd(d)===s?d:null;
}
function appearance(value){
 const v=obj(value);
 const pick=(data,key,fallback)=>typeof key==="string"&&has(data,key)?key:fallback;
 return {theme:pick(PALETTES,v.theme,"Auto"),mine:pick(INKS,v.mine,"sky"),
  other:pick(INKS,v.other,"rose"),focus:v.focus===true,garments:v.garments!==false,
  homework:v.homework!==false,breaks:v.breaks!==false,weather:v.weather!==false,
  vacation:isoDay(v.vacation)?v.vacation:"",finish:isoDay(v.finish)?v.finish:"",
  startTerm:isoDay(v.startTerm)?v.startTerm:"",endTerm:isoDay(v.endTerm)?v.endTerm:""};
}
let UI=appearance({});
function setAppearance(value){
 UI=appearance(value);
 C.blue=INKS[UI.mine];C.pink=INKS[UI.other];
}
function themeFor(now,wx){
 const colors=PALETTES[UI.theme];
 return colors?{colors,locations:[0,.5,1]}:weatherTheme(now,wx);
}
function schoolDates(now){
 return [[UI.vacation,"До каникул"],[UI.finish,"До конца учебного года"]].map(([s,name])=>{
  const date=isoDay(s);
  return date&&date>=midnight(now)?{name,days:Math.round((date-midnight(now))/DAY),date}:null;
 }).filter(Boolean).sort((a,b)=>a.days-b.days);
}
function studyFraction(now,lessons){
 let all=0,passed=0;
 for(const {start,end} of lessons){
  all+=end-start;passed+=Math.max(0,Math.min(end-start,now-start));
 }
 return all?Math.floor(100*passed/all):null;
}
function progressPanel(now){
 const week=Array.from({length:7},(_,i)=>daySchedule(plusDays(monday(now),i),"9c")).flat();
 const data=[["День",studyFraction(now,daySchedule(now,"9c"))],["Неделя",studyFraction(now,week)]];
 const start=isoDay(UI.startTerm),end=isoDay(UI.endTerm);
 if(start&&end&&end>=start)data.push(["Четверть",Math.floor(100*clamp((now-start)/(end-start+DAY)))]);
 const bars=data.filter(([,v])=>v!==null).map(([k,v])=>`<div class="meter"><div><span>${k}</span><b>${v}%</b></div><progress max="100" value="${v}"></progress></div>`).join("");
 const dates=schoolDates(now).map(x=>`<div class="pair"><span>${x.name}</span><b>${x.days?x.days+" дн.":"Сегодня"}</b></div>`).join("");
 return (bars?`<div class="meters">${bars}</div>`:"")+dates;
}
function preferencesMarkup(){
 const colors={sky:"Голубой",rose:"Розовый",mint:"Мятный",lilac:"Сиреневый",gold:"Золотой"};
 const picker=(id,label,options)=>`<label class="pair">${label}<select name="${id}">${Object.entries(options).map(([k,v])=>`<option value="${k}" ${UI[id]===k?"selected":""}>${v}</option>`).join("")}</select></label>`;
 const checks=[["focus","Фокус · только главное"],["weather","Погода в шапке"],["garments","Значки одежды"],["homework","Задания внизу"],["breaks","Общая перемена в большом виджете"]];
 const dates=[["startTerm","Начало четверти"],["endTerm","Конец четверти"],["vacation","Начало каникул"],["finish","Конец учебного года"]];
 return `<form id="style-form">
 <h2>Оформление</h2>
 <div class="sample"><div><span>9C</span><span>9B</span></div><b>School Flow</b></div>
 ${picker("theme","Тема",Object.fromEntries(Object.keys(PALETTES).map(k=>[k,k==="Auto"?"По погоде":k])))}
 ${picker("mine","Цвет 9C",colors)}${picker("other","Цвет 9B",colors)}
 ${checks.map(([id,label])=>`<label class="pair">${label}<input type="checkbox" name="${id}" ${UI[id]?"checked":""}></label>`).join("")}
 <div class="sub">В фокусе скрыты одежда, строка заданий и общая перемена. Дневник и транспорт остаются доступны.</div>
 <h2>Мои даты</h2><p class="sub">Оставь ненужные даты пустыми. Проценты дня и недели учитывают минуты уроков, четверти — календарное время.</p>
 ${dates.map(([id,label])=>`<label class="pair">${label}<input name="${id}" type="date" value="${UI[id]}"></label>`).join("")}
 <button type="submit" class="save">Сохранить на iPhone</button><div class="sub" id="saved" role="status"></div>
 </form>
 <script>
 (()=>{
  const form=document.querySelector("#style-form"),preview=form.querySelector(".sample");
  const colors=${JSON.stringify(INKS)},themes=${JSON.stringify(PALETTES)};
  function paint(){
   const p=form.elements;
   const palette=themes[p.theme.value]||["#19426b","#162541","#34284c"];
   preview.style.background="linear-gradient(125deg,"+palette.join(",")+")";
   preview.querySelectorAll("span").forEach((el,i)=>el.style.background=colors[i?p.other.value:p.mine.value]);
   document.getElementById("saved").textContent="";
  }
  paint();form.onchange=paint;
  form.onsubmit=e=>{
   e.preventDefault();
   const data={};
   for(const el of form.elements)if(el.name)data[el.name]=el.type==="checkbox"?el.checked:el.value;
   if(data.startTerm&&data.endTerm&&data.startTerm>data.endTerm){
    document.getElementById("saved").textContent="Конец четверти раньше начала.";return;
   }
   location.href="schoolflow-style:"+encodeURIComponent(JSON.stringify(data));
  };
 })();
 </script>`;
}
function targetMark(values,target){
 return Math.max(1,Math.ceil(target*(values.length+1)-values.reduce((s,n)=>s+n,0)-1e-8));
}
function gradeControls(values,subjectName){
 const options=Array.from({length:10},(_,i)=>{
  const goal=i+1,needed=targetMark(values,goal);
  const answer=needed>10?"Одной оценки мало":"Нужна оценка "+needed;
  return `<option value="${goal}" data-answer="${answer}" ${goal===8?"selected":""}>${goal}</option>`;
 }).join("");
 const first=targetMark(values,8);
 return `<div class="pair calculator"><label>Цель <select aria-label="Целевой средний балл · ${esc(subjectName)}" onchange="this.parentNode.nextElementSibling.textContent=this.selectedOptions[0].dataset.answer">${options}</select></label>
 <b>${first>10?"Одной оценки мало":"Нужна оценка "+first}</b></div>`;
}
function flowStyles(){
 return `<style>
 .tabs{position:sticky;top:0;z-index:3;background:#111b2bee;padding:7px;gap:4px;border-radius:17px;-webkit-backdrop-filter:blur(20px);backdrop-filter:blur(20px)}
 .tabs button{background:transparent;border:none;font-size:14px}.tabs button[aria-selected=true]{background:var(--a)}
 .tabs:has([data-group="flow"]){display:grid;grid-template-columns:repeat(3,minmax(0,1fr));overflow:visible}
 [data-group="flow"][data-index]:is(button){padding:8px 0;font-size:clamp(12px,3.55vw,14px)}
 @media(max-width:360px){.meter>div{flex-direction:column;align-items:flex-start}}
 section[data-group]{border:none;background:#101a2be6;border-radius:22px;padding:17px}
 .pair,.meter>div,.sample{display:flex;align-items:center;justify-content:space-between;gap:8px}
 .pair{border-bottom:1px solid #ffffff12;padding:11px 0;font-size:14px}
 .pair b{color:#9df4d2;font-size:13px}.pair select,.pair input{max-width:51%;min-width:0}
 .pair input[type=date],select{border:1px solid #ffffff18;background:#223249;color:inherit;padding:7px;border-radius:10px;font:inherit}
 .calculator select{max-width:none}.pair input[type=checkbox]{appearance:none;-webkit-appearance:none;width:42px;height:25px;border-radius:24px;margin:0;background:#455267;padding:3px;flex-shrink:0}
 .pair input[type=checkbox]:checked{background:#299868}.pair input[type=checkbox]:before{display:block;content:"";width:19px;height:19px;background:white;border-radius:50%}
 .pair input:checked:before{transform:translateX(17px)}
 .sample{padding:18px 14px;border:1px solid #ffffff18;border-radius:17px}.sample span{display:inline-block;font-weight:700;color:#122239;padding:7px;border-radius:9px;margin-right:5px}
 .save{background:var(--a);color:#091627;border:none;padding:14px;width:100%;margin:16px 0 6px}
 .meters{display:flex;gap:12px;margin:12px 0 18px}.meter{flex:1;min-width:0}
 .meter>div{color:#dbe5f6;font-size:12px;flex-wrap:wrap;gap:3px}.meter b{color:#98f0c3}
 progress{appearance:none;-webkit-appearance:none;display:block;width:100%;height:5px;margin:8px 0;border:none}
 progress::-webkit-progress-bar{background:#ffffff1a;border-radius:8px}progress::-webkit-progress-value{background:#91ebca;border-radius:8px}
 .meet{background:linear-gradient(120deg,#482745,#242d4a);padding:16px;border-radius:18px;color:#ffe1ee}.meet b{display:block;font-size:23px;margin:6px 0}
 .change{padding:10px 12px;color:#ffdc9a;background:#45311788;border-radius:12px;font-size:13px;margin:8px 0}
 .hw button{display:block;min-height:38px;margin-top:8px}
 .sub{line-height:1.55}.item p{line-height:1.5}
 @media(prefers-reduced-motion:no-preference){
 .diarypanel:not([hidden]),section[data-group]:not([hidden]){animation:appear .18s ease-out}
 @keyframes appear{from{opacity:.45;transform:translateY(4px)}to{opacity:1;transform:none}}
 .pair input:before{transition:transform .16s}
 }
 </style>`;
}



const SCHOOL_VERSION="18.0.1";
const RELEASE_REPO="Odinadsatij/Flow-Widgets";
const RELEASE_KEY="school-flow.release.v1";
const RELEASE_FILE="School_Flow.js";
const RELEASE_API="https://api.github.com/repos/"+RELEASE_REPO;
function validRelease(item){
 return item && item.file===RELEASE_FILE && ["version","sha256","commit"].every(k=>typeof item[k]==="string")
  && /^\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(item.version)
  && /^[a-f0-9]{64}$/.test(item.sha256) && /^[a-f0-9]{40}$/.test(item.commit);
}
function newerRelease(a,b){
 const left=a.split(".").map(Number),right=b.split(".").map(Number);
 for(let i=0;i<3;i++)if(left[i]!==right[i])return left[i]>right[i];
 return false;
}
function releaseState(){
 try{return Keychain.contains(RELEASE_KEY)?obj(JSON.parse(Keychain.get(RELEASE_KEY))):{};}catch(_){return {};}
}
function releasePath(item){
 if(!validRelease(item))throw Error("MANIFEST");
 return localFile("school_flow_"+item.sha256+".txt");
}
function checkSchoolCode(code,item){
 if(!validRelease(item)||typeof code!=="string"||!code.startsWith("// FLOW-PAYLOAD school "+item.version+"\n"))throw Error("VERSION");
 if(sfSha256(code)!==item.sha256)throw Error("HASH");
 return code;
}
function cachedRelease(item){
 const {fm,path}=releasePath(item);
 return checkSchoolCode(fm.readString(path),item);
}
async function requestRelease(url,raw=false){
 const r=new Request(url);
 r.timeoutInterval=6;
 r.headers={Accept:raw?"application/vnd.github.raw+json":"application/json","User-Agent":"School-Flow-Scriptable","Cache-Control":"no-cache"};
 const body=await r.loadString();
 if(r.response?.statusCode!==200)throw Error(r.response?.statusCode===403||r.response?.statusCode===429?"LIMIT":"NETWORK");
 return body;
}
async function releaseAt(commit,file,parse){
 const raw="https://raw.githubusercontent.com/"+RELEASE_REPO+"/"+commit+"/"+file;
 try{return parse(await requestRelease(raw,true));}
 catch(_){return parse(await requestRelease(RELEASE_API+"/contents/"+file+"?ref="+commit,true));}
}
async function checkRelease(){
 const head=JSON.parse(await requestRelease(RELEASE_API+"/git/ref/heads/main"));
 const commit=head?.object?.sha;
 if(head?.object?.type!=="commit"||typeof commit!=="string"||!/^[a-f0-9]{40}$/.test(commit))throw Error("MANIFEST");
 return releaseAt(commit,"versions.json",data=>{
  const m=JSON.parse(data);
  const item={...m?.widgets?.school,commit};
  if(m?.schema!==1||!validRelease(item))throw Error("MANIFEST");
  return item;
 });
}
function compileRelease(code){
 const AsyncFunction=Object.getPrototypeOf(async function(){}).constructor;
 return new AsyncFunction("FLOW_PROFILE","schoolFlowBaseVersion",code);
}
function newSelection(item,previous){
 const entry=({file,version,commit,sha256})=>({file,version,commit,sha256});
 const active=validRelease(item)?entry(item):null;
 const backup=validRelease(previous)?entry(previous):null;
 Keychain.set(RELEASE_KEY,JSON.stringify({active,backup}));
}
async function installRelease(item){
 if(!validRelease(item)||!newerRelease(item.version,SCHOOL_VERSION))throw Error("VERSION");
 const code=await releaseAt(item.commit,item.file,body=>checkSchoolCode(body,item));
 compileRelease(code);
 const old=releaseState();
 if(validRelease(old.active)&&!newerRelease(item.version,old.active.version))throw Error("VERSION");
 const {fm,path}=releasePath(item);
 fm.writeString(path,code);
 cachedRelease(item);
 newSelection(item,old.active);
 // Only remove a superseded copy created by this update center.
 if(validRelease(old.backup)&&![old.active?.sha256,item.sha256].includes(old.backup.sha256)){
  try{const back=releasePath(old.backup);if(fm.fileExists(back.path))fm.remove(back.path);}catch(_){}
 }
}
function baseVersion(){
 return typeof schoolFlowBaseVersion==="string"?schoolFlowBaseVersion:SCHOOL_VERSION;
}
function usableBackup(state,base){
 return validRelease(state.backup)&&newerRelease(state.backup.version,base)&&newerRelease(state.active.version,state.backup.version);
}
function rollbackRelease(){
 const state=releaseState();
 if(!validRelease(state.active)||state.active.version!==SCHOOL_VERSION)throw Error("VERSION");
 let previous=null;
 if(usableBackup(state,baseVersion())){
  try{cachedRelease(state.backup);previous=state.backup;}catch(_){}
 }
 newSelection(previous,null);
}
async function launchNewerSchool(){
 // A newer private loader always takes precedence. Never fetch code during widget rendering.
 if(typeof schoolFlowBaseVersion!=="undefined")return false;
 const state=releaseState();
 if(!validRelease(state.active)||!newerRelease(state.active.version,SCHOOL_VERSION))return false;
 for(const item of [state.active,usableBackup(state,SCHOOL_VERSION)?state.backup:null]){
  if(!item)continue;
  try{
   const run=compileRelease(cachedRelease(item));
   await run(FLOW_PROFILE,SCHOOL_VERSION);
   return true;
  }catch(_){
   try{
    if(releaseState().active?.sha256===item.sha256)newSelection(item===state.active&&usableBackup(state,SCHOOL_VERSION)?state.backup:null,null);
    engineLog("Обновления","Ошибка запуска "+item.version+" · откат");
   }catch(_){}
  }
 }
 return false;
}
function updateProblem(e){
 return ({HASH:"SHA-256 не совпадает. Копия отклонена.",VERSION:"Не совпадает версия скрипта.",LIMIT:"GitHub временно ограничил запросы.",MANIFEST:"Некорректное описание выпуска."})[e?.message]||"Не удалось получить или проверить файлы. Попробуй позже.";
}
async function schoolUpdates(){
 let candidate=null,error="";
 try{candidate=await checkRelease();}catch(e){error=updateProblem(e);}
 const state=releaseState(),active=validRelease(state.active)&&state.active.version===SCHOOL_VERSION&&baseVersion()!==SCHOOL_VERSION;
 const previous=active&&usableBackup(state,baseVersion())?state.backup.version:baseVersion();
 const upgrade=candidate&&newerRelease(candidate.version,SCHOOL_VERSION);
 const info=candidate?(upgrade?"Доступна "+candidate.version:"Установлена актуальная версия")+"\n\n"+clean(candidate.notes):error;
 const sheet=new Alert();
 sheet.title="School Flow · "+SCHOOL_VERSION;
 sheet.message=info+(candidate?"\n\nGitHub · "+candidate.commit.slice(0,7):"")+(active?"\nЛокальная копия проверена при запуске.":"\nРаботает основная версия.");
 if(upgrade)sheet.addAction("Установить "+candidate.version);
 if(active)sheet.addAction("Вернуться к "+previous);
 sheet.addCancelAction("Закрыть");
 const choice=await sheet.presentAlert();
 if(choice<0)return;
 const result=new Alert();result.title="School Flow";
 try{
  if(upgrade&&choice===0)await installRelease(candidate);
  else if(active)rollbackRelease();
  else return;
  result.message="Готово. Изменения вступят в силу при следующем запуске.";
 }catch(e){result.message=updateProblem(e)+" Текущая версия сохранена.";}
 result.addAction("OK");await result.presentAlert();
}


function text(p,v,size=12,color=C.white,weight='regular'){const t=p.addText(String(v));t.font=weight==='bold'?Font.boldSystemFont(size):weight==='medium'?Font.mediumSystemFont(size):Font.systemFont(size);t.textColor=new Color(color);t.lineLimit=1;t.minimumScaleFactor=.72;return t;}
function col(p){const s=p.addStack();s.layoutVertically();s.spacing=0;return s;}
function row(p){const s=p.addStack();s.layoutHorizontally();s.centerAlignContent();s.spacing=0;return s;}
function symbol(p,name,size,color){try{const sf=SFSymbol.named(name);const im=p.addImage(sf.image);im.imageSize=new Size(size,size);im.tintColor=new Color(color);return im;}catch(_){return null;}}
function clamp(v){return Math.max(0,Math.min(1,Number(v)||0));}
function progress(p,value,color,width,height=3){try{const ctx=new DrawContext();ctx.size=new Size(width,height);ctx.opaque=false;ctx.respectScreenScale=true;ctx.setFillColor(new Color('#FFFFFF',.18));const track=new Path();track.addRoundedRect(new Rect(0,0,width,height),height/2,height/2);ctx.addPath(track);ctx.fillPath();const f=Math.round(width*clamp(value));if(f>0){ctx.setFillColor(new Color(color));const fill=new Path();fill.addRoundedRect(new Rect(0,0,f,height),Math.min(f/2,height/2),Math.min(f/2,height/2));ctx.addPath(fill);ctx.fillPath();}const im=p.addImage(ctx.getImage());im.imageSize=new Size(width,height);}catch(_){const s=row(p);s.size=new Size(width,height);s.backgroundColor=new Color(color,.25);}}
function refreshButton(p,family){if(family.startsWith('accessory'))return;if(typeof p.addButton==='function'){try{p.addButton('↻',{id:'refresh'});return;}catch(_){}}if(typeof p.addRefreshButton==='function'){try{p.addRefreshButton('↻');return;}catch(_){}}text(p,'авто',8,C.soft);}
function actionURL(params){const url=URLScheme.forRunningScript();return url+(url.includes('?')?'&':'?')+Object.entries(params).map(([k,v])=>encodeURIComponent(k)+'='+encodeURIComponent(v)).join('&');}
function stateTitle(s){return {now:'Урок',break:'Перемена',before:'До уроков',after:'Уроки окончены',off:'Нет уроков'}[s.kind];}
function currentLabel(s){return s.current?subject(s.current.subj):stateTitle(s);}
function nextLabel(s,now){return s.upcoming?((ymd(s.upcoming.start)===ymd(now)?'':SHORT_DAYS[s.upcoming.start.getUTCDay()]+' ')+hm(s.upcoming.start)):'—';}
function roomSuffix(l){const v=room(l?.room);return v?' · '+v:'';}
function nextText(s,now){return s.upcoming?`${nextLabel(s,now)} · ${subject(s.upcoming.subj)}${roomSuffix(s.upcoming)}`:'Нет уроков';}
function dayEnd(s,now){return s.last?`Конец в ${hm(s.last.end)}`:'Сегодня нет уроков';}
function greeting(s){return {now:'На уроках',break:'Перемена',before:'Доброе утро',after:'Пора домой',off:'Свободный день'}[s.kind];}
function lessonFraction(s,now){return s.current?clamp((+now-+s.current.start)/(+s.current.end-+s.current.start)):0;}
function schoolFraction(s,now){return s.first&&s.last?clamp((+now-+s.first.start)/(+s.last.end-+s.first.start)):0;}
// Schedule dates use Riga wall-clock fields. Convert to an actual instant for WidgetDate.
function realDate(wall){let x=+wall;for(let i=0;i<4;i++){const delta=+wall-+getNow(new Date(x));if(Math.abs(delta)<1000)break;x+=delta;}return new Date(x);}
function timer(p,at,now,size,color){if(at==null||!Number.isFinite(+at))return text(p,'—',size,color,'bold');const date=realDate(new Date(at));if(+date<=Date.now()||typeof p.addDate!=='function')return text(p,duration(minutes(now,at)),size,color,'bold');const d=p.addDate(date);d.applyTimerStyle();d.font=Font.boldSystemFont(size);d.textColor=new Color(color);d.lineLimit=1;d.minimumScaleFactor=.7;return d;}
function tramTimer(p,at,now,size,color){return timer(p,at,now,size,color);}
function arrivalLabel(at,now){if(at==null||!Number.isFinite(+at))return '—';const d=new Date(at);return (ymd(d)!==ymd(now)?'зав. ':'')+hm(d);}
function dimensions(family){let sw=390;try{const s=Device.screenSize();sw=Math.min(s.width,s.height);}catch(_){}const sizes={320:292,360:310,375:329,390:338,393:338,402:344,414:360,428:364,430:364,440:376};const width=sizes[sw]|| (sw>=768?340:Math.min(338,Math.max(292,sw-54)));return {width:family==='small'?Math.floor((width-16)/2):width,big:family==='large'||family==='extraLarge'};}
function header(w,me,wx,now,family,big){
 if(!UI.weather)wx=null;
 const h=row(w),small=family==="small";
 const home=big||small?col(h):row(h);
 home.url=actionURL({view:"flow"});
 const brand=row(home);
 if(!small){
  symbol(brand,"graduationcap.fill",big?18:14,C.blue);
  brand.addSpacer(5);
 }
 text(brand,"School Flow",big?17:small?10:12,C.white,"bold");
 if(!big&&!small)home.addSpacer(8);
 const context=big?greeting(me):SHORT_DAYS[now.getUTCDay()]+", "+dateText(now);
 text(home,(small?"":context+" · ")+hm(now)+(lowPower()?" ⚡":""),big?11:9,C.muted);
 h.addSpacer();
 if(wx){
  symbol(h,weatherIcon(wx.code,wx.day),big?20:small?11:14,C.yellow);
  h.addSpacer(3);
 }
 if(UI.weather)text(h,wx?temp(wx.t)+(wx.stale?"*":""):"—°",big?19:small?13:15,C.white,"bold");
 h.addSpacer(small?2:5);
 refreshButton(h,family);
}

function garment(wx){
 if(!wx||!UI.garments||UI.focus)return "";
 const t=Number.isFinite(wx.feels)?wx.feels:wx.t;
 if(!Number.isFinite(t))return "";
 if(t<=0||[71,73,75,77,85,86].includes(wx.code))return "🧣";
 if(t<18||wx.code>=51)return "🧥";
 return "👕";
}

function sharedBell(a,b){
 if(a.kind!==b.kind)return false;
 if(a.current&&b.current)return +a.current.start===+b.current.start && +a.current.end===+b.current.end;
 return (a.kind==="break"||a.kind==="before") && !!a.next && !!b.next && +a.next.start===+b.next.start;
}

function glassSurface(stack,tint,radius){
 const glass=new LinearGradient();
 glass.colors=[new Color(tint,.16),new Color(tint,.07)];
 glass.locations=[0,1];
 glass.startPoint=new Point(0,0);
 glass.endPoint=new Point(1,1);
 stack.backgroundGradient=glass;
 stack.cornerRadius=radius;
 stack.borderWidth=.5;
 stack.borderColor=new Color(tint,.19);
}

function compactSubject(name){
 return subject(name).replace("Dizains un tehnoloģijas","Dizains un tehnol.").replace("Sociālās zinības","Soc. zinības");
}
function classCard(parent,state,now,other,width,big,decoration){
 const tight=!big&&width<145;
 const accent=other?C.pink:C.blue,card=col(parent);
 card.url=actionURL({view:"class",cls:other?"9b":"9c"});
 card.size=new Size(width,0);
 const pad=big?10:tight?4:6;
 card.setPadding(pad,pad,pad,pad);
 glassSurface(card,accent,big?17:12);
 const heading=row(card),lesson=state.current||state.upcoming;
 text(heading,other?"9B · "+FLOW_PROFILE.otherName:"9C · Ты",big?13:10,accent,"bold");
 if(decoration){heading.addSpacer(3);text(heading,decoration,big?12:9);}
 heading.addSpacer();
 if(lesson)text(heading,room(lesson.room)||lesson.n+" урок",big?11:9,C.muted);
 card.addSpacer(big?5:2);
 if(!state.current&&!state.next){
  text(card,lesson?compactSubject(lesson.subj):stateTitle(state),big?18:13,C.white,"bold");
  card.addSpacer(big?5:3);
  if(lesson)text(card,nextLabel(state,now),big?13:11,accent,"medium");
  if(state.last)text(card,dayEnd(state,now),big?11:9,C.muted);
  return;
 }
 text(card,state.current?compactSubject(lesson.subj):stateTitle(state),big?19:tight?12:14,C.white,"bold");
 if(state.current){
  text(card,hm(lesson.start)+"–"+hm(lesson.end)+" · "+lesson.n+" урок",big?12:9,C.muted);
  card.addSpacer(3);
  progress(card,lessonFraction(state,now),accent,width-2*pad,3);
 }else{
  text(card,nextLabel(state,now)+" · "+compactSubject(lesson.subj),big?12:10,C.white);
 }
 card.addSpacer(2);
 const remaining=row(card);
 text(remaining,state.current?"До звонка":"До урока",big?11:9,C.muted);
 remaining.addSpacer();
 timer(remaining,state.current?lesson.end:lesson.start,now,big?16:12,accent);
}

// Keep the full class code inside the badge regardless of WidgetText compression.
function classBadge(tile,other,accent,size,big){
 const ctx=new DrawContext();
 ctx.size=new Size(size,size);
 ctx.opaque=false;
 ctx.respectScreenScale=true;
 const shape=new Path(),radius=big?12:8;
 shape.addRoundedRect(new Rect(0,0,size,size),radius,radius);
 ctx.setFillColor(new Color(accent));
 ctx.addPath(shape);
 ctx.fillPath();
 const font=big?16:12;
 ctx.setFont(Font.boldSystemFont(font));
 ctx.setTextAlignedCenter();
 ctx.setTextColor(new Color(other?"#532443":"#102E51"));
 ctx.drawTextInRect(other?"9B":"9C",new Rect(0,(size-font*1.2)/2,size,font*1.5));
 const image=tile.addImage(ctx.getImage());
 image.imageSize=new Size(size,size);
 image.applyFittingContentMode();
}

function sharedClassTile(parent,state,other,width,height,decoration,big){
 const lesson=state.current||state.next;
 const tile=row(parent),accent=other?C.pink:C.blue;
 tile.size=new Size(width,height);
 tile.setPadding(2,big?12:7,2,big?12:7);
 tile.url=actionURL({view:"class",cls:other?"9b":"9c"});
 const size=big?35:26,gap=big?9:7;
 classBadge(tile,other,accent,size,big);
 tile.addSpacer(gap);
 const info=col(tile),name=compactSubject(lesson.subj);
 const available=width-size-gap-(big?24:14);
 info.size=new Size(available,0);
 const fontSize=Math.min(big?18:13,Math.max(11,Math.floor(available*2/name.length)));
 text(info,name,fontSize,C.white,"bold");
 const details=row(info);
 text(details,[other?FLOW_PROFILE.otherName:"Ты",room(lesson.room)].filter(Boolean).join(" · "),big?12:10,C.muted);
 if(decoration){details.addSpacer(3);text(details,decoration,big?11:9);}
 tile.addSpacer();
}

function classPair(w,me,other,now,inner,big,wx){
 const cards=row(w),decoration=garment(wx);
 if(!sharedBell(me,other)){
  const width=Math.floor((inner-6)/2);
  classCard(cards,me,now,false,width,big,decoration);
  cards.addSpacer(6);
  classCard(cards,other,now,true,width,big,decoration);
  return;
 }
 const current=me.current,accent=current?C.green:C.yellow;
 const tight=!big&&inner<300;
 const width=Math.floor(inner*.36),height=big?108:tight?61:72;
 const face=col(cards);
 face.size=new Size(width,height);
 face.url=actionURL({view:"flow"});
 face.addSpacer();
 const caption=row(face);
 caption.backgroundColor=new Color("#030912",.60);
 caption.cornerRadius=14;
 caption.setPadding(big?4:1,big?9:5,big?4:1,big?9:5);
 const title=current?(current.n===other.current.n?current.n+"-й урок":"Урок"):(me.kind==="break"?"Перемена":"До занятий");
 symbol(caption,current?"bell.fill":"clock.fill",big?13:10,accent);
 caption.addSpacer(4);
 text(caption,title,big?14:tight?10:11,accent,"bold");
 const end=current?current.end:me.next.start;
 const clock=timer(face,end,now,big?34:tight?20:25,C.white);
 clock.leftAlignText();
 text(face,current?"до звонка":"до урока",big?12:tight?8:9,C.muted,"medium");
 face.addSpacer();
 if(current){
  progress(face,lessonFraction(me,now),accent,width-6,big?4:3);
  face.addSpacer(2);
 }
 text(face,current?hm(current.start)+" – "+hm(current.end):"Начало в "+hm(end),big?11:tight?8:9,C.muted);
 face.addSpacer();
 cards.addSpacer(6);
 const classes=col(cards),tileWidth=inner-width-6;
 glassSurface(classes,"#D7E5FF",big?19:15);
 sharedClassTile(classes,me,false,tileWidth,(height-1)/2,decoration,big);
 const divider=row(classes);
 divider.addSpacer(big?56:40);
 const stroke=col(divider);
 stroke.size=new Size(tileWidth-(big?68:47),.5);
 stroke.backgroundColor=new Color("#FFFFFF",.18);
 sharedClassTile(classes,other,true,tileWidth,(height-1)/2,decoration,big);
}

function urgency(m){return m<=1?C.red:m<=5?C.yellow:m<=12?C.green:C.white;}

function tramPair(w,tr,now,inner,big,walkLate=0){
 const heading=row(w),tight=!big&&inner<300;
 const entries=nextTrams(tr.place,now,tr.rows);
 const recommended=reachableRide(upcomingTrams(tr.place,now,tr.rows,6),now,tr.place,tr.gps);
 symbol(heading,"tram.fill",big?16:12,C.green);
 heading.addSpacer(5);
 text(heading,tr.place.name+" → "+tr.place.toward,big?14:10,C.white,"medium");
 heading.addSpacer();
 const walk=Number.isFinite(tr.gps?.walk)?"≈"+tr.gps.walk+" мин пешком":gpsLabel(tr.gps);
 text(heading,walkLate?schoolWalkWarning(walkLate):walk,big?11:9,walkLate?C.red:C.muted,"medium");
 w.addSpacer(big?7:tight?2:4);
 const cards=row(w),width=Math.floor((inner-6)/2);
 const earliest=Math.min(...entries.filter(t=>t.at!=null).map(t=>t.at));
 for(const [i,t] of entries.entries()){
  if(i)cards.addSpacer(6);
  const card=col(cards),accent=t.route==="7"?C.green:C.blue;
  card.size=new Size(width,0);
  const pad=big?9:tight?4:6;
  card.setPadding(pad,pad,pad,pad);
  glassSurface(card,accent,big?18:12);
  const title=row(card);
  text(title,"№"+t.route,big?15:12,accent,"bold");
  if(recommended&&recommended.route===t.route){
   title.addSpacer(4);
   text(title,sameRide(t,recommended)?"Подходит":"На "+hm(new Date(recommended.at)),big&&width>145?10:8,C.green,"medium");
  }else if(!recommended&&t.at!=null&&t.at===earliest){
   title.addSpacer(4);
   text(title,"Ближайший",big&&width>145?10:8,C.green,"medium");
  }
  title.addSpacer();
  text(title,t.at==null?"Нет рейса":t.live?"Live":"План",big?11:9,C.muted,"medium");
  const mins=t.at==null?Infinity:minutes(now,t.at),color=urgency(mins);
  const time=row(card);
  tramTimer(time,t.at,now,big?26:tight?16:18,color);
  time.addSpacer();
  if(t.at!=null)text(time,arrivalLabel(t.at,now),big?13:10,C.white,"medium");
  card.addSpacer(3);
  progress(card,t.at==null?0:1-clamp(mins/20),color,width-2*pad,3);
 }
}

function footerSchool(w,me,now,inner,big){
 const band=row(w);
 const next=me.upcoming;
 if(!me.current&&!me.next){
  text(band,me.last?"Уроки окончены":"Свободный день",big?14:11,C.green,"medium");
  band.addSpacer();
  const event=schoolDates(now)[0];
  text(band,event?event.name+" · "+event.days+" дн.":"Ближайшие занятия ↑",big?12:10,C.muted);
  return;
 }
 const countWidth=big?98:78;
 const upcoming=col(band);
 upcoming.size=new Size(inner-countWidth-6,0);
 upcoming.url=actionURL({view:"class",cls:"9c"});
 const line=row(upcoming);
 symbol(line,"arrow.turn.down.right",big?14:11,C.blue);
 line.addSpacer(4);
 if(!me.current&&next){
  text(line,next.n+"-й урок",big?14:11,C.blue,"bold");
  line.addSpacer(5);
  text(line,hm(next.start)+" – "+hm(next.end),big?14:11,C.white,"medium");
 }else if(next){
  text(line,nextLabel(me,now),big?14:11,C.blue,"bold");
  line.addSpacer(5);
  text(line,compactSubject(next.subj)+roomSuffix(next),big?14:10,C.white,"medium");
 }else text(line,"Нет уроков",big?13:10,C.muted);
 band.addSpacer(6);
 const count=col(band);
 count.size=new Size(countWidth,0);
 count.url=actionURL({view:"flow"});
 const n=me.remaining;
 const unit=n===1?"урок":n>=2&&n<=4?"урока":"уроков";
 text(count,"Ещё "+n+" "+unit,big?13:10,C.green,"bold");
 if(me.last){
  count.addSpacer(2);
  dayProgress(count,now,countWidth);
 }
}

function commonBreakRow(w,me,other,now){
 const meet=sharedBreaks(daySchedule(now,"9c"),daySchedule(now,"9b")).find(([,end])=>end>+now);
 const line=row(w);
 line.url=actionURL({view:"flow"});
 symbol(line,"heart.fill",11,C.pink);
 line.addSpacer(4);
 const label=meet?"Перемена "+hm(new Date(meet[0]))+"–"+hm(new Date(meet[1])):"Общих перемен нет";
 text(line,label,11,C.pink,"medium");
 line.addSpacer();
 text(line,"Оба свободны с "+hm(new Date(Math.max(me.last.end,other.last.end))),11,C.muted);
}

function footerTravel(w,me,other,now,tight){
 for(const [cls,state] of [["9c",me],["9b",other]]){
  const line=row(w),mine=cls==="9c";
  line.url=actionURL({view:"class",cls});
  text(line,mine?"9C":"9B",tight?9:10,mine?C.blue:C.pink,"bold");
  line.addSpacer(6);
  const end=mine&&me.last?"Конец "+hm(me.last.end):"";
  const label=!mine&&state.current?currentLabel(state)+roomSuffix(state.current):nextText(state,now);
  const parts=state.kind==="after"?[end,label]:[label,end];
  text(line,parts.filter(Boolean).join(" · "),tight?9:10,C.white);
 }
}

function smallLayout(w,me,other,now,wx,tr,family,inner){
 header(w,me,wx,now,family,false);
 const tight=inner<140;
 w.addSpacer();
 if(tr){
  const late=schoolWalkLate(now,me,tr.gps);
  text(w,late?schoolWalkWarning(late):tr.place.short+" → "+tr.place.toward,9,late?C.red:C.muted);
  const recommended=reachableRide(upcomingTrams(tr.place,now,tr.rows,6),now,tr.place,tr.gps);
  for(const t of nextTrams(tr.place,now,tr.rows)){
   const r=row(w);
   text(r,"№"+t.route,11,t.route==="7"?C.green:C.blue,"bold");
   r.addSpacer(5);
   tramTimer(r,t.at,now,tight?12:14,urgency(t.at==null?Infinity:minutes(now,t.at)));
   r.addSpacer();
   text(r,(sameRide(recommended,t)?"✓ ":"")+(t.live?"Live":"план*"),8,sameRide(recommended,t)?C.green:C.muted);
  }
 }else if(me.current||me.next){
  const bell=row(w);
  text(bell,me.current?me.current.n+"-й урок":stateTitle(me),11,C.green,"medium");
  bell.addSpacer();
  timer(bell,me.current?me.current.end:me.next.start,now,tight?17:20,C.white);
  if(me.current){
   w.addSpacer(2);
   progress(w,lessonFraction(me,now),C.green,inner);
  }
 }else text(w,greeting(me),12,C.white,"bold");
 w.addSpacer();
 for(const [cls,state,color] of [["9C",me,C.blue],["9B",other,C.pink]]){
  const line=row(w),lesson=state.current||state.upcoming;
  text(line,cls,11,color,"bold");
  line.addSpacer(4);
  text(line,lesson?compactSubject(lesson.subj):stateTitle(state),tight?10:11,C.white,"medium");
  if(lesson?.room){
   line.addSpacer();
   text(line,lesson.room==="sz"?"зал":lesson.room,9,C.muted);
  }
 }
 w.addSpacer();
 if(me.upcoming)text(w,me.current?nextLabel(me,now)+" · "+compactSubject(me.upcoming.subj)+roomSuffix(me.upcoming):"Начало · "+nextLabel(me,now),9,C.muted);
 if(me.last)text(w,dayEnd(me,now),9,C.green);
}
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
function skyArtwork(now,wx,family){const d=new DrawContext();const W=600,H=family==='large'||family==='extraLarge'?620:family==='small'?600:286;d.size=new Size(W,H);d.opaque=true;d.respectScreenScale=false;const theme=themeFor(now,wx),rgb=theme.colors.map(c=>readableColor(c).slice(1).match(/../g).map(v=>parseInt(v,16)));function rect(x,y,w,h,c,a=1){d.setFillColor(new Color(c,a));d.fillRect(new Rect(x,y,w,h));}function ellipse(x,y,w,h,c,a=1){d.setFillColor(new Color(c,a));d.fillEllipse(new Rect(x,y,w,h));}function hex(arr){return '#'+arr.map(v=>Math.round(v).toString(16).padStart(2,'0')).join('');}for(let y=0;y<H;y+=3){const t=y/H,i=t<theme.locations[1]?0:1,f=clamp((t-theme.locations[i])/(theme.locations[i+1]-theme.locations[i]));rect(0,y,W,3,hex(rgb[i].map((v,j)=>v+(rgb[i+1][j]-v)*f)));}const band=daylightBand(now,wx),night=['night','deepnight','evening'].includes(band),code=Number(wx?.code),snow=(code>=71&&code<=77)||code===85||code===86,rain=[51,53,55,56,57,61,63,65,66,67,80,81,82].includes(code)||code>=95,fog=code===45||code===48,cloud=code>=1&&code<=3;let seed=117;const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};if(!rain&&!snow&&!fog&&code!==3){if(night){for(let i=0;i<38;i++){const x=random()*W,y=random()*H,r=.9+random()*1.7;ellipse(x,y,r,r,'#E6F2FF',.17+random()*.32);}ellipse(W-94,17,51,51,'#E2EDFF',.30);ellipse(W-80,10,49,49,hex(rgb[0]),1);}else{const y=band==='dawn'||band==='sunset'?H-94:12;for(let i=4;i>=1;i--)ellipse(W-132-i*10,y-i*10,86+i*20,86+i*20,'#FFD4A0',.035);ellipse(W-132,y,86,86,'#FFE0A6',.22);}}if(cloud||fog){for(let i=0;i<5;i++){const x=random()*W-65,y=random()*H;ellipse(x,y,160,29,fog?'#E1EBF4':'#D0E0F7',.09);ellipse(x+33,y-12,80,36,'#E1EBF4',.07);}}if(rain){for(let i=0;i<70;i++){const x=random()*W,y=random()*H;d.setStrokeColor(new Color('#A9D7FF',.12+random()*.18));d.setLineWidth(1.2);const p=new Path();p.move(new Point(x,y));p.addLine(new Point(x-4,y+11));d.addPath(p);d.strokePath();}}if(snow){for(let i=0;i<78;i++){const x=random()*W,y=random()*H,r=1.5+random()*3.5;ellipse(x,y,r,r,'#F1F8FF',.18+random()*.35);}}if(code>=95){const p=new Path();p.move(new Point(W-58,14));p.addLine(new Point(W-85,69));p.addLine(new Point(W-60,61));p.addLine(new Point(W-96,122));d.addPath(p);d.setStrokeColor(new Color('#E0C8FF',.35));d.setLineWidth(2);d.strokePath();}
 rect(0,0,W,H,'#091123',.68);
 // Overlapping translucent shapes give the two sides of the sky soft, distinct light.
 for(let i=18;i>0;i--){
  const radius=W*i/30;
  ellipse(-radius*.74,-radius*.88,radius*2,radius*1.9,night?'#5268FF':'#369EF8',.018);
  ellipse(W*.97-radius,H*.62-radius,radius*2,radius*2,night?'#935DCC':'#936BB6',.011);
 }
 return d.getImage();
}
function applyWidgetBackground(w,now,wx,family){const theme=themeFor(now,wx);const g=new LinearGradient();g.colors=theme.colors.map(x=>new Color(readableColor(x)));g.locations=theme.locations;g.startPoint=new Point(0,0);g.endPoint=new Point(1,1);try{if(lowPower()||UI.theme!=="Auto")w.backgroundGradient=g;else w.backgroundImage=skyArtwork(now,wx,family);}catch(e){w.backgroundGradient=g;console.warn('Weather artwork: '+e);}}
const TASK_PREFS="school_homework_levels.json";
const DONE_FILE="school_homework_done.json";
function nextDayPlan(now,marks){
 let date=plusDays(midnight(now),1);
 for(let i=1;i<=31;i++){
  const candidate=plusDays(midnight(now),i);
  if(daySchedule(candidate,"9c").length || hwRows(candidate).length){date=candidate;break;}
 }
 const lessons=daySchedule(date,"9c");
 function position(row){
  const lesson=lessons.find(l=>row.lessonNumber?l.n===row.lessonNumber:hwKey(l.subj)===hwKey(row.subject));
  return lesson?lesson.n:Infinity;
 }
 const rows=hwRows(date).sort((a,b)=>position(a)-position(b));
 const exams=rows.filter(row=>row.kind==="exam");
 const pending=rows.filter(row=>row.kind!=="exam" && !marks[row.id]);
 const days=["воскресенье","понедельник","вторник","среду","четверг","пятницу","субботу"];
 const title=ymd(date)===ymd(plusDays(now,1))?"На завтра":"На "+days[date.getUTCDay()];
 return {date,title,rows,pending,exams};
}
function writeDone(row,done){
 const marks=obj(readLocal(DONE_FILE));
 for(const key of Object.keys(marks))if(marks[key].date<ymd(getNow()))delete marks[key];
 if(done)marks[row.id]={date:row.date,subject:row.subject};
 else delete marks[row.id];
 const {fm,path}=localFile(DONE_FILE);
 fm.writeString(path,JSON.stringify(marks));
}
async function tomorrowDetails(){
 const marks=obj(readLocal(DONE_FILE)),plan=nextDayPlan(getNow(),marks);
 const sections=plan.rows.map((row,i)=>{
  if(row.kind==="exam")return '<section><h2>'+esc(row.subject)+'</h2>'+examMarkup(row)+'</section>';
  const updated=!marks[row.id] && Object.entries(marks).some(([id,old])=>old.date===row.date && old.subject===row.subject && !plan.rows.some(r=>r.id===id));
  const checked=!!marks[row.id];
  return '<section><h2>'+esc(row.subject)+'</h2>'+(updated?'<div class="tag">Обновлено</div>':'')+hwMarkup([row])+
   `<button id="mark${i}" aria-pressed="${checked}" onclick="location.href='schoolflow-done:${i}:'+(this.getAttribute('aria-pressed')==='true'?0:1)">${checked?'✓ Готово · отменить':'Отметить готовым'}</button></section>`;
 }).join("");
 await presentDetails(plan.title,dateText(plan.date),sections||'<section>'+esc(HW.status==="OK"?"На этот день заданий нет":ekStatus())+'</section>',C.blue,plan.rows);
}
function drawHomework(w,now,compact,inner){
 const block=col(w),plan=nextDayPlan(now,obj(readLocal(DONE_FILE)));
 block.url=actionURL({view:"tomorrow"});
 if(!compact){
  const inset=inner<300?7:11;
  block.size=new Size(inner,0);
  glassSurface(block,"#B7D4F5",16);
  block.setPadding(inset,11,inset,11);
 }
 const summary=row(block);
 const stale=HW.status!=="OK"||!HW.updatedAt||Date.now()-HW.updatedAt>60*MIN;
 symbol(summary,stale?"clock.badge.exclamationmark":"checklist",compact?11:14,stale?C.yellow:C.muted);
 summary.addSpacer(4);
 const first=plan.pending[0],exam=plan.exams[0]||ekUpcoming(now).find(x=>x.kind==="exam");
 const date=compact?SHORT_DAYS[plan.date.getUTCDay()]+" "+dateText(plan.date):plan.title+" · "+dateText(plan.date);
 text(summary,date,compact?10:12,C.muted,"medium");
 summary.addSpacer(6);
 const known=HW.status==="OK"||plan.rows.length>0;
 if(known){
  const count=plan.pending.length+" ДЗ"+(plan.exams.length?" · "+plan.exams.length+" КР":"")+(HW.status==="OK"?"":"*");
  text(summary,count,compact?10:12,C.white,"bold");
 }else text(summary,"E-klase",compact?10:12,C.white,"bold");
 const examDate=exam?exam.date.slice(8)+"."+exam.date.slice(5,7):"";
 const preview=first?compactSubject(first.subject)+" · "+(hwPlain(first.task).replace(/\s+/g," ")||"Вложение"):"";
 const limit=Math.floor(compact?(inner-143)/5.5:(inner-25)/6.5);
 const chars=Array.from(preview);
 const description=chars.length>limit?chars.slice(0,limit-1).join("").trimEnd()+"…":preview;
 const status=HW.status!=="OK"?ekStatus():plan.rows.length?"Всё готово":"Заданий нет";
 if(compact){
  summary.addSpacer(6);
  const title=exam?(exam.date===ymd(plan.date)?"":"КР "+examDate+" · ")+compactSubject(exam.subject):description||status;
  text(summary,title,10,exam?C.yellow:C.muted);
 }
 summary.addSpacer();
 symbol(summary,"chevron.right",compact?9:12,C.soft);
 if(!compact){
  block.addSpacer(5);
  if(first||!exam)text(block,description||status,12,first?C.green:C.muted);
  if(exam){
   if(first)block.addSpacer(2);
   text(block,"КР · "+examDate+" · "+exam.subject,12,C.yellow);
  }
 }
}

function lockWidget(now,family,transit=null){
 const w=new ListWidget();
 w.url=actionURL({view:"tomorrow"});
 w.refreshAfterDate=new Date(Date.now()+MIN);
 if(family==="accessoryInline"){
  const states=["9c","9b"].map(cls=>lessonState(now,cls));
  const shared=states[0].current && states[1].current && +states[0].current.end===+states[1].current.end;
  const labels=states.map((state,i)=>{
   const lesson=state.current||state.next;
   let label=state.kind==="after"?"✓":"—";
   if(lesson){
    const name=subject(lesson.subj).trim();
    const code=Array.from(name.split(/\s+/)[0]).slice(0,3).join("");
    label=state.current?code:"→"+code;
    if(state.current&&!shared)label+=minutes(now,lesson.end)+"′";
   }
   return (i===0?"9C ":"9B ")+label;
  });
  const countdown=shared?" "+minutes(now,states[0].current.end)+"′":"";
  text(w,labels.join(" / ")+countdown,12,C.white);
  return w;
 }
 if(family==="accessoryRectangular"){
  w.spacing=0;w.setPadding(0,0,0,0);
  const place=transit?.place||PLACES.krasta;
  w.url=actionURL({view:"locktram",stop:place.key});
  const entries=nextTrams(place,now,transit?.rows||[]);
  text(w,place.name+' → '+place.toward,10,C.white,"medium");
  const line=row(w);
  for(const [i,t] of entries.entries()){
   if(i)line.addSpacer(8);
   const p=col(line);
   text(p,"№"+t.route+(t.at!=null&&!t.live?"*":""),10,C.white,"medium");
   if(t.at!=null&&Number.isFinite(t.at))text(p,arrivalLabel(t.at,now),18,C.white,'bold');
   else text(p,"—",18,C.white,"bold");
  }
  return w;
 }
 const plan=nextDayPlan(now,obj(readLocal(DONE_FILE)));
 const known=HW.status==="OK" || plan.rows.length>0;
 const pending=plan.pending.length, exams=plan.exams.length;
 const total=plan.rows.filter(task=>task.kind!=="exam").length;
 const stale=known && HW.status!=="OK"?"*":"";
 const counts=[pending+" ДЗ",...(exams?[exams+" КР"]:[])].join(" · ")+stale;
 const summary=known?(pending||exams?counts:"Всё готово"+stale):"ДЗ · нет данных";
 w.spacing=0;
 w.setPadding(0,0,0,0);
 if(family==="accessoryCircular"){
  const size=64,ctx=new DrawContext();
  ctx.size=new Size(size,size);
  ctx.respectScreenScale=true;
  ctx.opaque=false;
  const ring=new Rect(3,3,58,58);
  ctx.setLineWidth(3);
  ctx.setStrokeColor(new Color(C.white,.28));
  ctx.strokeEllipse(ring);
  const fraction=total?(total-pending)/total:0;
  if(fraction>0){
   const path=new Path(),steps=Math.ceil(fraction*72);
   for(let i=0;i<=steps;i++){
    const angle=-Math.PI/2+2*Math.PI*fraction*i/steps;
    const point=new Point(32+29*Math.cos(angle),32+29*Math.sin(angle));
    if(i===0)path.move(point);else path.addLine(point);
   }
   ctx.setStrokeColor(new Color(C.white));ctx.addPath(path);ctx.strokePath();
  }
  ctx.setTextAlignedCenter();ctx.setTextColor(new Color(C.white));
  ctx.setFont(Font.boldSystemFont(24));
  ctx.drawTextInRect(known?String(pending):"—",new Rect(3,9,58,30));
  ctx.setFont(Font.boldSystemFont(10));
  ctx.drawTextInRect("ДЗ"+stale,new Rect(4,38,56,15));
  const image=w.addImage(ctx.getImage());image.centerAlignImage();
  image.imageSize=new Size(60,60);

 }else{
  const state=lessonState(now,"9c"),item=plan.exams[0]||plan.pending[0];
  const heading=text(w,"9C · "+currentLabel(state),10,C.white,"medium");
  heading.textOpacity=.78;
  text(w,item?subject(item.subject):summary,16,C.white,"bold");
  const detail=item?plan.title+" · "+counts:plan.title;
  text(w,detail,10,C.white,"medium");
 }
 return w;
}
function dayProgress(w,now,inner){
 const lessons=daySchedule(now,"9c");if(!lessons.length)return;
 const r=row(w);r.url=actionURL({view:"flow"});
 const width=Math.max(2,Math.floor((inner-3*(lessons.length-1))/lessons.length));
 for(const [i,l] of lessons.entries()){if(i)r.addSpacer(3);const b=row(r);b.size=new Size(width,3);b.cornerRadius=2;b.backgroundColor=new Color(l.end<=now?C.green:l.start<=now?C.blue:'#FFFFFF',l.start>now?.18:.85);}
}
function makeWidget(now,wx,transit,family){
 const me=lessonState(now,"9c"),other=lessonState(now,"9b"),w=new ListWidget();
 const {width,big}=dimensions(family),pad=big?14:family==="small"?8:11,inner=width-2*pad;
 const tight=inner<300;
 const vertical=big?(tight?8:12):tight?4:6;
 w.setPadding(vertical,pad,vertical,pad);
 w.spacing=0;
 const expected=transitPlace(me,transit?.gps);
 w.url=actionURL(expected?{view:"auto"}:{view:"class",cls:"9c"});
 if(!expected)transit=null;
 else if(transit?.place?.key!==expected.key)transit={place:expected,rows:[],gps:transit?.gps||null};
 applyWidgetBackground(w,now,wx,family);
 if(family==="small"){
  smallLayout(w,me,other,now,wx,transit,family,inner);
 }else{
  header(w,me,wx,now,family,big);
  w.addSpacer(big?8:tight?1:2);
  if(big)w.addSpacer();
  if(transit){
   tramPair(w,transit,now,inner,big,schoolWalkLate(now,me,transit.gps));
   w.addSpacer(big?8:tight?2:4);
   if(big){
    w.addSpacer();
    classPair(w,me,other,now,inner,false,wx);
    if(me.next){
     w.addSpacer(5);
     text(w,dayEnd(me,now)+" · "+me.remaining+" ур.",11,C.muted);
    }
   }else footerTravel(w,me,other,now,tight);
  }else{
   classPair(w,me,other,now,inner,big,wx);
   w.addSpacer(big?9:tight?2:5);
   if(big)w.addSpacer();
   footerSchool(w,me,now,inner,big);
   if(big&&me.last&&other.last&&UI.breaks&&!UI.focus){
    w.addSpacer(8);
    commonBreakRow(w,me,other,now);
   }
  }
  w.addSpacer();
  if(UI.homework&&!UI.focus)drawHomework(w,now,!big,inner);
 }
 const nextRefresh=Math.floor(Date.now()/MIN)*MIN+(lowPower()?5:1)*MIN;
 const arrivals=transit?nextTrams(transit.place,now,transit.rows).filter(t=>t.at!=null&&t.at>+now).map(t=>+realDate(new Date(t.at))+1000):[];
 w.refreshAfterDate=new Date(Math.min(nextRefresh,...arrivals));
 return w;
}

// Detail screens open through Scriptable URLs. No external account or location required.
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const FULL_DAYS=["Воскресенье","Понедельник","Вторник","Среда","Четверг","Пятница","Суббота"];
function dateText(d){return `${pad(d.getUTCDate())}.${pad(d.getUTCMonth()+1)}`;}
async function presentDetails(title,subtitle,body,accent=C.blue,planRows=[]){
  const html=`<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="color-scheme" content="dark"><style>
  :root{color-scheme:dark;--a:${accent}}*{box-sizing:border-box}body{margin:0;padding:24px 18px 40px;background:#101522;color:#f3f6fc;font:16px -apple-system,BlinkMacSystemFont,sans-serif}h1{font-size:30px;margin:6px 0}h2{font-size:19px;margin:0 0 12px}.sub{color:#9aaac2;font-size:13px;line-height:1.5}section{background:#1b2738;border:1px solid #29374a;border-radius:16px;padding:14px;margin:14px 0}.item{display:flex;align-items:center;gap:12px;padding:12px 0;border-top:1px solid #314055}.item:first-of-type{border-top:0}.num{font-variant-numeric:tabular-nums;color:var(--a);min-width:42px;font-weight:700}.name{flex:1;min-width:0;font-weight:600}.muted{color:#9aaac2;font-size:12px;margin-top:4px}.active{background:#29405a;border-radius:10px;padding:12px;border-top:0}.tag{font-size:11px;color:#7ce6b1;font-weight:700}.done{opacity:.55}.tabs{display:flex;gap:7px;overflow-x:auto;margin:18px 0 6px;padding:2px 0 5px}button{border:1px solid #33445b;background:#202d40;color:#f3f6fc;padding:10px 12px;border-radius:11px;white-space:nowrap;font:600 13px -apple-system}button[aria-selected=true]{background:var(--a);color:#101522;border-color:var(--a)}[hidden]{display:none!important}.times{display:flex;flex-wrap:wrap;gap:7px}.time{background:#27384e;padding:8px 10px;border-radius:8px;font-variant-numeric:tabular-nums}.next{background:var(--a);color:#101522;font-weight:700}.hour{color:var(--a);font-size:13px;font-weight:700;margin:14px 0 7px}.foot{margin-top:16px;color:#9aaac2;font-size:12px;line-height:1.5}
  .hw{margin-top:7px;padding:8px 10px;border-left:2px solid #98F0C3;background:#152536;border-radius:6px;}.hwtitle{color:#98F0C3;font-size:11px;font-weight:700;margin-bottom:3px}.hwtext{color:#f3f6fc;font-weight:400;font-size:13px;white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.45}.done:has(.hw){opacity:1}.done:has(.hw)>.num{opacity:.55}
  body{max-width:680px;margin:auto;padding:16px 16px calc(30px + env(safe-area-inset-bottom));background:#0d1524;font-family:-apple-system,BlinkMacSystemFont,system-ui,sans-serif;overflow-wrap:anywhere}
  .page-head{display:flex;align-items:center;justify-content:space-between;gap:12px}
  .page-head h1{font-size:30px;letter-spacing:-.8px}
  .page-head a{color:var(--a);font-size:14px;white-space:nowrap;display:block;padding:12px 0 12px 8px;font-weight:600}
  a{text-decoration:none}a:active,button:active{opacity:.68}
  button,select{font-family:inherit;touch-action:manipulation}
  button[aria-pressed=true][id^=mark]{color:#a1f2cf;background:#1f403a;border-color:#37645c}
  .sub,.muted,.foot{color:#acbbd1}
  .tabs{scrollbar-width:none;scroll-padding:8px}.tabs button{min-height:42px}
  .tools{font-size:13px;border-top:1px solid #ffffff15;margin:18px 0;display:flex;justify-content:space-between;align-items:center;color:#a6b5ce}
  .tools a{padding:14px 0;color:#a6b5ce}
  #notice{position:fixed;top:10px;left:14px;right:14px;padding:13px 15px;z-index:4;font-size:14px;background:#d9ecff;color:#092341;font-weight:600;border-radius:16px;box-shadow:0 6px 26px #0005}
  @media(max-width:360px){body{padding-left:12px;padding-right:12px}.page-head h1{font-size:26px}}
  </style>${flowStyles()}</head><body>
  <div class="page-head"><h1>${esc(title)}</h1>${title==="School Flow"?`<a href="${esc(actionURL({view:"updates"}))}">Обновления ›</a>`:'<a id="open-flow" href="'+esc(actionURL({view:"flow"}))+'">Обзор дня ›</a>'}</div>
  <div class="sub">${esc(subtitle)}</div>
  <div id="notice" role="status" hidden></div>
  ${body}${title==='Mājasdarbi'?'':ekLink()}
  <div class="tools"><a href="${esc(actionURL({view:"updates"}))}">Обновления · ${SCHOOL_VERSION} ›</a><a href="${esc(actionURL({view:'engine'}))}">Диагностика ›</a></div>
  <script>
  function selectTab(group,index){
   document.querySelectorAll('[data-group="'+group+'"]').forEach(el=>{
    const active=el.dataset.index===String(index);
    if(el.tagName==='BUTTON'){
     el.setAttribute('aria-selected',String(active));
     if(active)el.scrollIntoView({block:'nearest',inline:'nearest'});
    }else el.hidden=!active;
   });
   if(group==="flow"&&window.scrollY>0)window.scrollTo(0,0);
  }
  </script></body></html>`;

  const view=new WebView();
  let nextView="";
  function notice(message){
   view.evaluateJavaScript(`{const el=document.getElementById("notice");el.textContent=${JSON.stringify(message)};el.hidden=false;setTimeout(()=>el.hidden=true,4500);}`).catch(()=>{});
  }
  view.shouldAllowRequest=r=>{
   if(r.url.startsWith("schoolflow-style:")){
    try{
     const settings=appearance(JSON.parse(decodeURIComponent(r.url.slice("schoolflow-style:".length))));
     if(settings.startTerm&&settings.endTerm&&settings.startTerm>settings.endTerm)throw Error("DATES");
     const {fm,path}=localFile(PREF_FILE);
     fm.writeString(path,JSON.stringify(settings));
     setAppearance(settings);
     notice("Сохранено. Виджет изменится при обновлении.");
    }catch(_){notice("Не удалось сохранить настройки.");}
    return false;
   }
   const level=/^schoolflow-level:(\d+):([1-3])$/.exec(r.url);
   if(level){
    const row=planRows[Number(level[1])];
    if(row){
     const prefs=obj(readLocal(TASK_PREFS));
     prefs[row.id]={difficulty:Number(level[2])};
     saveLocal(TASK_PREFS,prefs);
    }
    return false;
   }
   const mark=/^schoolflow-done:(\d+):([01])$/.exec(r.url);
   if(mark){
    const index=Number(mark[1]),done=mark[2]==="1",row=planRows[index];
    if(row&&row.kind!=="exam"){
     try{
      writeDone(row,done);
      view.evaluateJavaScript(`{const b=document.getElementById("mark${index}");b.setAttribute("aria-pressed","${done}");b.textContent="${done?"✓ Готово · отменить":"Отметить готовым"}";}`).catch(()=>{});
     }catch(_){notice("Не удалось сохранить отметку.");}
    }
    return false;
   }
   if(r.url.startsWith("schoolflow-file:")){
    try{const url=hwFileUrl(decodeURIComponent(r.url.slice(16)));if(url)Safari.open(url);}catch(_){}
    return false;
   }
   if(r.url===actionURL({view:"engine"})){Safari.open(r.url);return false;}
   for(const name of ["updates","flow","homework"]){
    if(r.url===actionURL({view:name})){
     nextView=name;
     notice("Закрой окно кнопкой Done для перехода.");
     return false;
    }
   }
   return true;
  };
  await view.loadHTML(html);
  await view.present(true);
  if(nextView==="homework")await homeworkDetails();
  if(nextView==="flow")await flowDashboard(getNow());
  if(nextView==="updates")await schoolUpdates();
}
function tabs(group,labels,active){return `<div class="tabs">${labels.map((label,i)=>`<button data-group="${group}" data-index="${i}" aria-selected="${i===active}" onclick="selectTab('${group}',${i})">${esc(label)}</button>`).join("")}</div>`;}
function tabPanel(group,i,active,body){return `<section data-group="${group}" data-index="${i}" ${i===active?"":"hidden"}>${body}</section>`;}
function classDayBody(cls,d,now,planRows,done={}){
 const lessons=daySchedule(d,cls);
 const tasks=cls==="9c"?hwRows(d):[];
 const seen=new Set();
 const rows=lessons.map(lesson=>{
  const key=hwKey(lesson.subj);
  const related=tasks.filter(task=>key && hwKey(task.subject)===key && (!task.lessonNumber||task.lessonNumber===lesson.n) && !seen.has(task.id));
  for(const task of related)seen.add(task.id);
  const location=room(lesson.room);
  return `<article class="lesson" data-from="${+realDate(lesson.start)}" data-to="${+realDate(lesson.end)}" style="--subject:hsl(${subjectHue(lesson.subj)} 78% 76%)">
   <div class="hours"><b>${hm(lesson.start)}</b><span>${hm(lesson.end)}</span></div>
   <div class="content">
    <div class="lesson-head"><strong>${esc(lesson.subj)}</strong><span class="slot">${esc(lesson.n)}-й урок</span></div>
    <div class="lesson-meta"><span>${esc(location||"Кабинет не указан")}</span><b class="live"></b></div>
    <div class="elapsed"><i></i></div>
    ${diaryTaskList(related,planRows,done,now)}
   </div>
  </article>`;
 }).join("");
 const unmatched=tasks.filter(task=>!seen.has(task.id));
 const extra=unmatched.map(task=>`<div class="unmatched"><strong>${esc(task.subject)}</strong>${diaryTaskList([task],planRows,done,now)}</div>`).join("");
 const end=lessons.length?"До "+hm(lessons[lessons.length-1].end):"";
 return `<div class="day-caption"><h2>${FULL_DAYS[d.getUTCDay()]}, ${dateText(d)}</h2><span>${end}</span></div>
  ${changeSummary(d,cls,lessons)}
  <button class="earlier" aria-expanded="false" hidden></button>
  ${rows||'<div class="free-day">Уроков нет</div>'}
  ${extra?'<h3>Другие задания</h3>'+extra:""}
  ${cls==="9c"&&!HW.updatedAt?'<p class="sub">Домашние задания ещё не синхронизированы</p>':""}`;
}

async function classDetails(cls,now,initialDate=midnight(now)){
 const days=Array.from({length:21},(_,i)=>plusDays(monday(now),i-7));
 const selected=cls==="9b"?"9b":"9c";
 const today=days.findIndex(d=>ymd(d)===ymd(now));
 const initial=days.findIndex(d=>ymd(d)===ymd(initialDate));
 const active=initial<0?today:initial;
 const months=["января","февраля","марта","апреля","мая","июня","июля","августа","сентября","октября","ноября","декабря"];
 const weekNames=[0,7,14].map(i=>{
  const a=days[i],b=days[i+6],m=a.getUTCMonth(),n=b.getUTCMonth();
  return m===n?a.getUTCDate()+"–"+b.getUTCDate()+" "+months[n]:
   dateText(a)+" – "+dateText(b);
 });
 const dates=days.map((d,i)=>{
  const tasks=hwRows(d);
  const marker=tasks.some(t=>t.kind==="exam")?"exam":tasks.length?"task":"";
  const label=d.getUTCDate()+" "+months[d.getUTCMonth()];
  return `<button data-day="${i}" data-marker="${marker}" aria-label="${FULL_DAYS[d.getUTCDay()]}, ${label}" ${i===today?'aria-current="date"':""}>
   <small>${SHORT_DAYS[d.getUTCDay()]}</small><b>${d.getUTCDate()}</b><i></i></button>`;
 }).join("");
 const planRows=[],done=obj(readLocal(DONE_FILE));
 const panels=days.map((d,i)=>["9c","9b"].map(c=>
  `<section class="diarypanel" data-diaryday="${i}" data-diaryclass="${c}" hidden>${classDayBody(c,d,now,planRows,done)}</section>`
 ).join("")).join("");
 const body=`<style>
  .diary{--class:${C.blue};--paper:rgba(23,35,55,.86);font-variant-numeric:tabular-nums}
  .diary[data-class="9b"]{--class:${C.pink}}
  .calendar{position:sticky;top:0;z-index:2;padding:10px 0 12px;background:rgba(13,21,36,.94);-webkit-backdrop-filter:blur(20px);backdrop-filter:blur(20px);border-bottom:1px solid #ffffff17}
  .class-switch{display:grid;grid-template-columns:1fr 1fr;gap:4px;padding:4px;border-radius:16px;background:#ffffff0d}
  .class-switch button{overflow:hidden;text-overflow:ellipsis;min-width:0;min-height:37px;background:transparent;border:0;color:#bdcce1;font-size:14px}
  .class-switch button[aria-pressed=true]{color:var(--class);background:#ffffff14;box-shadow:0 2px 6px #0003,inset 0 0 0 1px #ffffff12}
  .week-nav{display:flex;align-items:center;gap:3px;margin:6px 0}
  .week-nav button{background:transparent;border:0;font-size:15px;color:var(--class);padding:0 6px;min-height:40px}
  .week-nav .arrow{font-size:26px;font-weight:400;min-width:36px}
  .week-nav button:disabled{opacity:.25}
  #week-name{font-weight:600;flex:1;font-size:14px}
  .diarydays{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px}
  .diarydays button{display:grid;justify-items:center;gap:4px;min-width:0;background:transparent;border:0;border-radius:15px;padding:6px 0;color:#d4deee}
  .diarydays small{font-size:11px;font-weight:500}.diarydays b{font-size:17px}
  .diarydays [aria-current=date]{box-shadow:inset 0 0 0 1px var(--class);color:var(--class)}
  .diarydays [aria-pressed=true]{background:var(--class);color:#0a1a2a}
  .diarydays i{width:5px;height:5px;border-radius:50%}
  [data-class="9c"] [data-marker=task] i{background:#75e3c5}
  [data-class="9c"] [data-marker=exam] i{background:#ffc176}
  [data-class="9c"] [aria-pressed=true]:not([data-marker=""]) i{box-shadow:0 0 0 1px #19344c80}
  .diarypanel{background:none;border:0;padding:0;margin:0}
  .day-caption{display:flex;justify-content:space-between;align-items:baseline;margin:20px 0 12px;gap:8px}
  .day-caption h2{margin:0;font-size:17px}.day-caption span,.slot{font-size:12px;color:#b5c4db;white-space:nowrap}
  .earlier{width:100%;margin-bottom:10px;min-height:40px;color:var(--class);background:#ffffff08;border:1px solid #ffffff0f;border-radius:14px}
  .earlier[aria-expanded=false]:not([hidden]) ~ .lesson.finished{display:none}
  .lesson{display:grid;grid-template-columns:46px minmax(0,1fr);gap:10px;margin-bottom:8px;align-items:start}
  .hours{display:grid;gap:5px;text-align:right;font-size:12px;color:#a6b8cf;padding-top:13px}
  .hours b{font-size:14px;color:#eef6ff}
  .content,.free-day,.unmatched{padding:12px 14px;border:1px solid #ffffff10;border-radius:17px;background:var(--paper);overflow-wrap:anywhere}
  .content{position:relative;padding-left:17px}
  .content:before{content:"";position:absolute;left:6px;top:14px;background:var(--subject);width:3px;height:32px;border-radius:5px}
  .lesson-head,.lesson-meta{display:flex;align-items:baseline;justify-content:space-between;gap:6px}
  .lesson-head strong{line-height:1.28;font-size:16px;font-weight:600}
  .lesson-meta{flex-wrap:wrap;font-size:13px;color:#c2d0e3;margin-top:4px}
  .live,.elapsed{display:none}.current .live{display:inline;color:#9af3d1;font-size:12px}
  .current .elapsed{display:block;height:4px;margin-top:10px;background:#ffffff20;border-radius:3px;overflow:hidden}
  .elapsed i{display:block;height:100%;background:#90efd0;border-radius:3px}
  .current .content{background:linear-gradient(115deg,#183d42,#162d41);border-color:#9ef9de55}
  .current .hours b{color:#93edd0}
  .finished .lesson-head strong{color:#b4c3d9}
  .finished .content:before{opacity:.6}
  .unmatched{margin-bottom:8px}
  .diary .hw{margin:10px 0 0;padding:10px 0 0;border:0;border-top:1px solid #ffffff1a;background:none;border-radius:0}
  .diary .hwtitle{font-size:12px}.diary .hwtext{font-size:14px}
  .diary a{overflow-wrap:anywhere}
  .diary [id^=mark]{display:block;margin-top:8px;min-height:40px}
  @media(max-width:360px){#week-name{font-size:12px}.week-nav button{font-size:13px}.week-nav .arrow{min-width:31px}.lesson{gap:7px;grid-template-columns:41px minmax(0,1fr)}.lesson-head{flex-wrap:wrap}.lesson-head strong{font-size:15px}.content{padding-right:10px}}
 </style>
 <div class="diary" data-class="${selected}">
  <div class="calendar">
   <div class="class-switch" role="group" aria-label="Класс">
    <button data-class-choice="9c">9C · Ты</button>
    <button data-class-choice="9b">9B · ${esc(FLOW_PROFILE.otherName)}</button>
   </div>
   <div class="week-nav">
    <span id="week-name" aria-live="polite"></span>
    <button id="today">Сегодня</button>
    <button class="arrow" id="prev" aria-label="Предыдущая неделя">‹</button>
    <button class="arrow" id="next" aria-label="Следующая неделя">›</button>
   </div>
   <div class="diarydays" role="group" aria-label="Дни недели">${dates}</div>
  </div>
  ${panels}
 </div>
 <script>
 const weekNames=${JSON.stringify(weekNames)};
 const diary=document.querySelector(".diary");
 const dates=[...diary.querySelectorAll("[data-day]")];
 const classes=[...diary.querySelectorAll("[data-class-choice]")];
 const panels=diary.querySelectorAll("[data-diaryday]");
 let day=${active};
 function updateLessons(){
  const time=Date.now();
  const panel=diary.querySelector(".diarypanel:not([hidden])");
  const lessons=panel.querySelectorAll(".lesson");
  let finished=0;
  for(const lesson of lessons){
   const from=Number(lesson.dataset.from),to=Number(lesson.dataset.to);
   const live=time>=from && time<to;
   lesson.classList.toggle("current",live);
   lesson.classList.toggle("finished",time>=to);
   if(time>=to)finished++;
   if(live){
    lesson.querySelector(".live").textContent="Ещё "+Math.ceil((to-time)/60000)+" мин";
    lesson.querySelector(".elapsed i").style.width=(100*(time-from)/(to-from))+"%";
   }
  }
  const earlier=panel.querySelector(".earlier");
  earlier.hidden=finished<2||finished===lessons.length;
  earlier.textContent=earlier.getAttribute("aria-expanded")==="true"?"Скрыть прошедшие уроки ⌃":"Прошедшие уроки · "+finished+" ⌄";
 }
 for(const button of diary.querySelectorAll(".earlier")){
  button.onclick=()=>{
   button.setAttribute("aria-expanded",String(button.getAttribute("aria-expanded")!=="true"));
   updateLessons();
  };
 }
 function showDay(index,cls=diary.dataset.class){
  if(index<0||index>=dates.length)return;
  const offset=Math.floor(index/7)*7;
  const top=diary.getBoundingClientRect().top;
  day=index;
  diary.dataset.class=cls;
  classes.forEach(btn=>btn.setAttribute("aria-pressed",String(btn.dataset.classChoice===cls)));
  dates.forEach((btn,i)=>{
   btn.hidden=i<offset||i>=offset+7;
   btn.setAttribute("aria-pressed",String(i===index));
  });
  document.getElementById("prev").disabled=offset===0;
  document.getElementById("next").disabled=offset+7===dates.length;
  document.getElementById("week-name").textContent=weekNames[offset/7];
  for(const panel of panels)panel.hidden=Number(panel.dataset.diaryday)!==index||panel.dataset.diaryclass!==cls;
  updateLessons();
  if(top<0)diary.scrollIntoView({block:"start"});
 }
 classes.forEach(btn=>btn.onclick=()=>showDay(day,btn.dataset.classChoice));
 dates.forEach((btn,i)=>btn.onclick=()=>showDay(i));
 document.getElementById("today").onclick=()=>showDay(${today});
 document.getElementById("prev").onclick=()=>showDay(day-7);
 document.getElementById("next").onclick=()=>showDay(day+7);
 showDay(day);
 setInterval(updateLessons,15000);
 </script>`;
 await presentDetails("Дневник","Рига · "+freshness(),body,C.blue,planRows);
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
async function tramDetails(route,place,now,source="",gps=null){
  const data=await getTransit(place,now,true);now=getNow();
  const routes=route==="both"?["7","14"]:[route];
  const upcoming=upcomingTrams(place,now,data?.rows,3).filter(t=>routes.includes(t.route));
  const suggested=reachableRide(upcoming,now,place,gps);
  let body=`<section><h2>Ближайшие трамваи</h2>${upcoming.map(t=>`<div class="item"><div class="num" style="color:${t.route==="7"?C.green:C.blue}">№${esc(t.route)}<div class="muted">${hm(new Date(t.at))}</div></div><div class="name">${esc(duration(minutes(now,t.at)))}<div class="muted">${ymd(new Date(t.at))!==ymd(now)?"Завтра · ":""}${t.live?"Данные транспорта":"По сохранённому расписанию"}</div></div></div>`).join("")||'<div class="sub">Нет данных</div>'}</section>`;
  if(suggested){
   body=`<section class="meet">Можно успеть пешком<b>№${esc(suggested.route)} · ${hm(new Date(suggested.at))}</b>Около ${gps.walk} мин до остановки и 1 мин на посадку. ${suggested.live?"По данным транспорта.":"По расписанию."}</section>`+body;
  }
  const walkLate=schoolWalkLate(now,lessonState(now,"9c"),gps);
  if(walkLate)body=`<section><h2>Пешком до школы</h2><p>Около ${gps.schoolWalk} мин. ${esc(schoolWalkWarning(walkLate))} к первому уроку.</p></section>`+body;
  const days=[midnight(now),plusDays(midnight(now),1)];
  body+=tabs("tramday",["Сегодня","Завтра"],0)+days.map((d,i)=>tabPanel("tramday",i,0,`<div class="sub" style="margin-bottom:14px">Плановые рейсы · ${dateText(d)}</div>`+routes.map(r=>routeDayBody(place,r,d,now)).join('<hr style="border:0;border-top:1px solid #314055;margin:22px 0">'))).join("");
  body+='<div class="foot">Плановое расписание взято из прежней версии и может быть устаревшим. Проверяй фактическое прибытие по данным транспорта.</div>';
  await presentDetails(route==="both"?"Трамваи 7 и 14":`Трамвай №${route}`,`${place.name} → ${place.toward}${source?" · "+source:""} · обновлено ${hm(now)}`,body,C.green);
}
// Evaluate the school state at tap time, not the last widget render.
async function openContext(now=getNow()){
  const state=lessonState(now,"9c");
  const gps=await locateStop(true);now=getNow();
  const place=transitPlace(lessonState(now,"9c"),gps);
  if(place)await tramDetails("both",place,now,gpsLabel(gps),gps);
  else await classDetails("both",now);
}
function subjectHue(name){
 return Array.from(name).reduce((h,c)=>(h*31+c.codePointAt(0))%360,0);
}
function sharedBreaks(a,b){
 const gaps=lessons=>lessons.slice(1).map((lesson,i)=>[+lessons[i].end,+lesson.start]);
 return gaps(a).flatMap(([start,end])=>gaps(b).map(([s,e])=>[Math.max(s,start),Math.min(e,end)])).filter(([s,e])=>s<e);
}

function changeSummary(d,cls,lessons){
 const base=daySchedule(d,cls,true);
 const changes=[];
 for(const a of base){
  const b=lessons.find(x=>x.n===a.n),prefix=a.n+"-й · ";
  if(!b){changes.push(prefix+subject(a.subj)+" отменён");continue;}
  if(a.subj!==b.subj)changes.push(prefix+subject(a.subj)+" → "+subject(b.subj));
  if(a.room!==b.room)changes.push(prefix+(room(a.room)||"Без кабинета")+" → "+(room(b.room)||"Уточняется"));
  if(+a.start!==+b.start||+a.end!==+b.end)changes.push(prefix+"Новое время "+hm(b.start)+"–"+hm(b.end));
 }
 for(const b of lessons)if(!base.some(a=>a.n===b.n))changes.push(b.n+"-й · Добавлен "+subject(b.subj));
 return changes.length?`<div class="change"><strong>Изменения</strong><br>${changes.map(esc).join("<br>")}</div>`:"";
}
function markButton(index,done){
 return `<button id="mark${index}" aria-pressed="${done}" onclick="location.href='schoolflow-done:${index}:'+(this.getAttribute('aria-pressed')==='true'?0:1)">${done?"✓ Готово · отменить":"Отметить готовым"}</button>`;
}
function diaryTaskList(tasks,planRows,done,now){
 return tasks.map(task=>{
  const content=hwMarkup([task]);
  if(!planRows||task.kind==="exam"||task.date<ymd(now))return content;
  const index=planRows.push(task)-1;
  return content+markButton(index,!!done[task.id]);
 }).join("");
}
function freshness(){
 if(!HW.updatedAt)return "E-klase · "+ekStatus();
 const age=Math.max(0,Math.floor((Date.now()-HW.updatedAt)/MIN));
 const stamp=age<1?"только что":age<60?age+" мин назад":age<1440?Math.floor(age/60)+" ч назад":Math.floor(age/1440)+" дн. назад";
 return "E-klase · "+stamp+(HW.status==="OK"?"":" · "+ekStatus());
}
function reachableRide(entries,now,place,gps){
 const age=Date.now()-gps?.ts;
 if(!gps?.key||gps.key!==place?.key||gps.approx||!Number.isInteger(gps.walk)||gps.walk<1||!(age>=0&&age<3*MIN))return null;
 const ready=+now+(gps.walk+1)*MIN;
 const ordered=entries.filter(t=>Number.isFinite(t.at)&&t.at>=ready&&t.at<=+now+90*MIN).sort((a,b)=>a.at-b.at);
 return ordered[0]||null;
}
function sameRide(a,b){return !!a&&!!b&&a.route===b.route&&a.at===b.at;}
function arinaPanel(now,a,b){
 if(!a.length||!b.length)return 'Сегодня нет занятий у обоих классов одновременно.';
 const breaks=sharedBreaks(a,b).filter(([,e])=>e>+now);
 const endA=a[a.length-1].end,endB=b[b.length-1].end;
 const difference=Math.abs(+endA-endB)/MIN;
 const end=difference?((endA<endB?"9C":"9B")+" заканчивает на "+duration(difference)+" раньше"):"Уроки заканчиваются одновременно";
 const list=breaks.map(([s,e])=>`<div class="pair" data-break="${+realDate(new Date(s))}" data-until="${+realDate(new Date(e))}">
  <span>${hm(new Date(s))}–${hm(new Date(e))} · ${duration((e-s)/MIN)}</span><b></b></div>`).join("");
 return `<div id="meet" class="meet"><span></span><b></b><small></small></div>
 ${list}<p id="no-meet" class="sub" hidden>Общих перемен до конца дня нет.</p>
 <script>
 (()=>{
  const slots=[...document.querySelectorAll("[data-break]")],hero=document.getElementById("meet");
  function showBreaks(){
   const now=Date.now();
   let next=null;
   for(const slot of slots){
    const start=+slot.dataset.break,finish=+slot.dataset.until;
    slot.hidden=now>=finish;
    if(slot.hidden)continue;
    const active=start<=now;
    const count=Math.ceil(((active?finish:start)-now)/60000);
    slot.querySelector("b").textContent=active?"Сейчас":"Через "+count+" мин";
    if(!next){
     next=slot;
     slot.hidden=true;
     hero.querySelector("span").textContent=active?"Перемена идёт":"Общая перемена";
     hero.querySelector("b").textContent=(active?"Ещё ":"Через ")+count+" мин";
     hero.querySelector("small").textContent=slot.querySelector("span").textContent;
    }
   }
   hero.hidden=!next;
   document.getElementById("no-meet").hidden=!!next;
  }
  showBreaks();setInterval(showBreaks,15000);
 })();
 </script>
 <h2>После занятий</h2><p>Оба свободны с ${hm(new Date(Math.max(endA,endB)))}</p><div class="pair">9C · ${hm(endA)}<span>9B · ${hm(endB)}</span></div><p class="sub">${end}</p>`;
}

function morningPlan(now,wx,rides,lesson){
 if(!lesson)return 'В расписании нет предстоящих уроков.';
 const opts=obj(USER.morning);
 const setting=(key,fallback)=>Number.isInteger(opts[key])&&opts[key]>=0&&opts[key]<=180?opts[key]:fallback;
 const walk=setting('walkMinutes',8),ride=setting('rideAndWalkMinutes',25);
 const code=ymd(now)===ymd(lesson.start)?wx?.code:list(wx?.sun).find(day=>day.date===ymd(lesson.start))?.code;
 const extra=code>=51?5:0;
 const options=rides.filter(t=>t.at-(walk+extra)*MIN>=+now && t.at+ride*MIN<=+lesson.start).sort((a,b)=>b.at-a.at);
 if(!options.length)return 'Подходящего рейса до '+hm(lesson.start)+' нет.';
 const trip=options[0];
 return 'Выход в '+hm(new Date(trip.at-(walk+extra)*MIN))+' · № '+esc(trip.route)+' в '+hm(new Date(trip.at))+' ('+(trip.live?'live':'план')+'). До остановки '+walk+' мин, от посадки до школы '+ride+' мин.'+(extra?' Запас на осадки: 5 мин.':'')+(!Number.isFinite(code)?' Погода недоступна.':'');
}
function gradesPanel(){
 const subjects=new Map();
 for(const grade of Object.values(obj(HW.gradeWeeks)).flat()){
  if(!subjects.has(grade.subject))subjects.set(grade.subject,[]);
  subjects.get(grade.subject).push(grade.value);
 }
 if(!subjects.size)return 'В доступных данных дневника нет числовых оценок.';
 return '<p class="sub">По оценкам за загруженные недели. Все оценки равного веса. Выбери цель, чтобы узнать, какая следующая оценка даст нужное среднее.</p>'+Array.from(subjects,([name,values])=>{
  const avg=values.reduce((a,b)=>a+b,0)/values.length;
  return '<p><b>'+esc(name)+'</b> · '+values.join(', ')+'<br>Среднее '+avg.toFixed(2)+' · ориентир '+Math.round(avg)+'</p>'+gradeControls(values,name);
 }).join('');
}
async function flowDashboard(now){
 const wx=await getWeather(false),a=daySchedule(now,'9c'),b=daySchedule(now,'9b');
 const today=ymd(now),upcoming=ekUpcoming(now),tasks=upcoming.filter(x=>x.kind!=='exam');
 const marks=obj(readLocal(DONE_FILE)),prefs=obj(readLocal(TASK_PREFS));
 const exams=upcoming.filter(x=>x.kind==='exam');
 let first=a[0];
 for(let offset=1;(!first||first.start<=now)&&offset<=120;offset++)first=daySchedule(plusDays(now,offset),'9c')[0];
 let rides=[];
 if(first){
  const planned=timetable(PLACES.krasta,first.start);
  const live=ymd(first.start)===today?(await getTransit(PLACES.krasta,now)).rows:[];
  rides=live.concat(planned.filter(t=>!live.some(l=>l.route===t.route && Math.abs(t.at-l.at)<5*MIN)));
 }
 const timeline=a.map(l=>'<div data-start="'+(+realDate(l.start))+'" data-end="'+(+realDate(l.end))+'" class="item"  style="border-left:4px solid hsl('+subjectHue(l.subj)+' 65% 70%);padding-left:12px"><div><b>'+hm(l.start)+'–'+hm(l.end)+'</b> · '+esc(l.subj)+' '+esc(room(l.room))+'<span class="phase"></span><progress style="width:100%;accent-color:#98f0c3" max="1" value="0"></progress></div></div>').join('');
 const cards=tasks.map((t,i)=>{
  const diff=prefs[t.id]?.difficulty||2,urgent=t.date<=ymd(plusDays(now,1)),done=!!marks[t.id];
  return '<article data-difficulty="'+diff+'" class="item"><div class="name">'+esc(t.date+' · '+t.subject)+'<div class="sub">'+(urgent?'Высокий приоритет':'По плану')+'</div>'+hwMarkup([t])+'<p>Сложность <select onchange="this.closest(\'article\').dataset.difficulty=this.value;sortTasks();location.href=\'schoolflow-level:'+i+':\'+this.value">'+['Легко','Средне','Сложно'].map((v,n)=>'<option value="'+(n+1)+'" '+(diff===n+1?'selected':'')+'>'+v+'</option>').join('')+'</select></p><button id="mark'+i+'" aria-pressed="'+done+'" onclick="location.href=\'schoolflow-done:'+i+':\'+(this.getAttribute(\'aria-pressed\')===\'true\'?0:1)">'+(done?'✓ Готово · отменить':'Отметить готовым')+'</button></div></article>';
 }).join('');
 const homework='<p id="completion"></p><label>Сортировка <select id="order" onchange="sortTasks()"><option>По сроку</option><option>Сначала сложные</option></select></label><div id="tasklist">'+cards+'</div><script>const cards=[...document.querySelectorAll("#tasklist article")];function sortTasks(){const byLevel=document.getElementById("order").selectedIndex;cards.slice().sort((a,b)=>byLevel?b.dataset.difficulty-a.dataset.difficulty:cards.indexOf(a)-cards.indexOf(b)).forEach(el=>el.parentNode.append(el))}function updateCount(){document.getElementById("completion").textContent="Готово "+document.querySelectorAll("#tasklist [aria-pressed=true]").length+" из "+cards.length}updateCount();new MutationObserver(updateCount).observe(document.getElementById("tasklist"),{attributes:true,attributeFilter:["aria-pressed"],subtree:true})</script>';
 const labels=['Сегодня','Arina Flow','Задания','Оценки','Контрольные','Настройки'];
 const panels=[progressPanel(now)+changeSummary(now,'9c',a)+'<h2>Live Timeline · 9C</h2>'+(timeline?timeline+'<script>function tick(){const now=Date.now();for(const el of document.querySelectorAll("[data-start]")){const s=Number(el.dataset.start),e=Number(el.dataset.end);el.querySelector("progress").value=Math.max(0,Math.min(1,(now-s)/(e-s)));el.querySelector(".phase").textContent=now>=s&&now<e?" · Сейчас":""}}tick();setInterval(tick,15000)</script>':'Сегодня нет уроков.')+'<h2>Smart Morning</h2>'+(first?dateText(first.start)+' · ':'')+morningPlan(now,wx,rides,first),arinaPanel(now,a,b),homework,gradesPanel(),exams.map(e=>'<p><b>'+esc(e.date+' · '+e.subject)+'</b> · '+(e.date===today?'сегодня':'через '+Math.round((Date.parse(e.date+'T00:00:00Z')-midnight(now))/DAY)+' дн.')+'</p>'+examMarkup(e)+hwFileMarkup(e)).join('')||'В загруженном дневнике нет предстоящих контрольных.',preferencesMarkup()];
 const theme=themeFor(now,wx);
 await presentDetails('School Flow',dateText(now)+' · Рига · '+freshness(),'<style>body{background:linear-gradient(145deg,'+theme.colors.map(readableColor).join(',')+') fixed}section{background:#121d2eea}select{font:inherit;color:inherit;background:#253349;border-radius:8px;padding:4px}h2:not(:first-child){margin-top:22px}</style>'+tabs('flow',labels,0)+panels.map((v,i)=>tabPanel('flow',i,0,v)).join(''),C.blue,tasks);
}

async function main(){
  if(await launchNewerSchool())return;
  const action=args.widgetAction;
  const isRefresh=action?.id==="refresh";
  const q=obj(args.queryParameters);
  const force=isRefresh||q.refresh==="1";
  if(!config.runsInWidget&&!action&&q.view==="updates"){await schoolUpdates();return;}
  setAppearance(readLocal(PREF_FILE));
  await loadSchedule();
  HW=obj(readLocal(EK_FILE));
  if(config.runsInWidget&&!action&&config.widgetFamily==="accessoryRectangular"){
    const n=getNow(),state=lessonState(n,"9c");
    const gps=await locateStop(false);
    const place=transitPlace(state,gps,true);
    let transit={place,rows:[],gps};
    try{transit={...await getTransit(place,getNow(),false),gps};}catch(_){}
    Script.setWidget(lockWidget(getNow(),config.widgetFamily,transit));
    return;
  }
  if(!config.runsInWidget&&!action&&q.view==="homework"){await homeworkDetails();return;}
  const homeWidget=(config.runsInWidget||action)&&!(config.widgetFamily||"").startsWith("accessory");
  const sync=force||!config.runsInWidget||!lowPower()||!HW.updatedAt||Date.now()-HW.updatedAt>120*MIN;
  const homework=sync?refreshHomework(force):null;
  if(!homeWidget)await homework;
  if(!config.runsInWidget&&!action&&q.view==="tomorrow"){await tomorrowDetails();return;}
  if(!config.runsInWidget&&!action&&!force&&q.view!=="preview"){
    // Direct launches (including the old widget's Run Script setting) also open the right page.
    if(q.view==="locktram"&&has(PLACES,q.stop)){const gps=await locateStop(true);const place=gps?transitPlace(lessonState(getNow(),"9c"),gps,true):PLACES[q.stop];await tramDetails("both",place,getNow(),gpsLabel(gps),gps);}
    else if(q.view==="engine"){const d=obj(readLocal(ENGINE_FILE));await presentDetails("Smart Engine",lowPower()?"Энергосбережение включено · данные могут устаревать":"Обычный режим",'<section>'+Object.entries(d).map(([k,v])=>'<p>'+esc(k)+' · '+esc(v.value)+' · '+esc(new Date(v.ts).toLocaleTimeString())+'</p>').join("")+'<p>E-klase: '+esc(ekStatus())+'</p></section>');}
    else if(q.view==="flow")await flowDashboard(getNow());
    else if(q.view==="class"&&["9c","9b"].includes(q.cls))await classDetails(q.cls,getNow());
    else if(q.view==="tram"&&["7","14"].includes(q.route)&&["krasta","malnavas"].includes(q.stop))await tramDetails(q.route,PLACES[q.stop],getNow());
    else await openContext();
    return;
  }
  if(config.runsInWidget&&!action&&(config.widgetFamily||"").startsWith("accessory")){
    Script.setWidget(lockWidget(getNow(),config.widgetFamily));
    return;
  }
  let now=getNow();
  const [wx,firstTransit]=await Promise.all([getWeather(force),resolveTransit(lessonState(now,"9c"),now,force),homework]);
  now=getNow();
  const state=lessonState(now,"9c");
  const expected=transitPlace(state,firstTransit?.gps);
  let transit=firstTransit;
  if(!expected)transit=null;
  else if(!firstTransit?.place||firstTransit.place.key!==expected.key){transit={...await getTransit(expected,now,force),gps:firstTransit?.gps||null};}
  now=getNow();
  // Interactive action runs without presenting UI. Scriptable reloads the widget
  // after the awaited action completes, reading the freshly persisted caches.
  if(action){const family=config.widgetFamily||'medium';if(!family.startsWith('accessory'))Script.setWidget(makeWidget(now,wx,transit,family));return;}
  const requested=q.family;
  const family=config.runsInWidget?(config.widgetFamily||"medium"):["small","medium","large"].includes(requested)?requested:PREVIEW;
  const w=makeWidget(now,wx,transit,family);
  if(config.runsInWidget||force)Script.setWidget(w);
  if(!config.runsInWidget){
    if(family==="large")await w.presentLarge();
    else if(family==="small")await w.presentSmall();
    else await w.presentMedium();
  }
  
}
await main();
