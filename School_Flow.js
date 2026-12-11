// FLOW-PAYLOAD school 17.3.1
// School Flow v17.3.1 E-klase Connect — Scriptable (iPhone)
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
 const report=["School Flow 17.3.1","Код получен: нет","OIDC отказ: "+(oidcError?"да":"нет"),"Этапы: "+(trace.join(" → ")||"не получены")].join("\n");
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
 const lines=["School Flow 17.3.1","Сессия: "+(session.access?"получена":"нет"),"Refresh token: "+(session.refresh?"есть":"нет"),"Срок: "+(session.expires>0?Math.round((session.expires-Date.now())/1000)+" сек.":"не указан"),"Этап: "+(["profile","diary","diary retry","refresh","normalize"].includes(HW.stage)?HW.stage:"не проверен"),"Ответ: "+(ekSafeError({message:HW.detail})), "Первый ответ: "+(HW.firstError?ekSafeError({message:HW.firstError}):"—")];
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
function daySchedule(d,cls) {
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
function header(w,me,wx,now,family,big){const h=row(w);const compact=family==='medium';const left=compact?row(h):col(h);left.url=actionURL({view:'flow'});text(left,'School Flow ↗',big?15:10,C.white,'bold');if(compact){left.addSpacer(5);text(left,hm(now)+(lowPower()?' · ⚡':''),9,C.muted);}else text(left,`${greeting(me)} · ${hm(now)}${wx?.stale?'*':''}`,big?12:9,C.muted);h.addSpacer();if(wx){symbol(h,weatherIcon(wx.code,wx.day),big?22:17,C.yellow);h.addSpacer(3);}text(h,wx?temp(wx.t)+(wx.stale?'*':''):'—°',big?22:16,C.white,'bold');h.addSpacer(5);refreshButton(h,family);}
function garment(wx){
 if(!wx)return "";
 const t=Number.isFinite(wx.feels)?wx.feels:wx.t;
 if(!Number.isFinite(t))return "";
 if(t<=0||[71,73,75,77,85,86].includes(wx.code))return "🧣";
 if(t<18||wx.code>=51)return "🧥";
 return "👕";
}
function classCard(parent,s,now,other,width,big,decoration){const accent=other?C.pink:C.blue;const p=panel(parent,width,big?10:5,accent);p.backgroundColor=new Color(other?'#362438':'#172D45',.84);p.borderColor=new Color(accent,.38);glassSurface(p,accent,big?16:11);p.url=actionURL({view:'class',cls:other?'9b':'9c'});const h=row(p);if(decoration){text(h,decoration,big?13:10);h.addSpacer(2);}text(h,other?('♥ 9B · '+FLOW_PROFILE.otherName):'9C · Ты',big?12:10,accent,'bold');h.addSpacer();if(s.current||s.upcoming){const l=s.current||s.upcoming; text(h,room(l.room)||`${l.n} урок`,big?11:9,C.muted);}p.addSpacer(big?3:1);text(p,currentLabel(s),big?21:15,C.white,'bold');p.addSpacer(big?2:1);text(p,s.current?`${hm(s.current.start)}–${hm(s.current.end)} · ${s.current.n} урок`:s.next?`${nextLabel(s,now)} · ${subject(s.upcoming.subj)}`:dayEnd(s,now),big?12:9,C.muted);p.addSpacer(big?4:2);if(s.current){progress(p,lessonFraction(s,now),accent,width-(big?20:10),big?5:3);p.addSpacer(big?3:1);}const h2=row(p);if(s.current||s.next){text(h2,s.current?'До звонка':'До урока',big?11:9,C.muted);h2.addSpacer(3);timer(h2,s.current?.end||s.next?.start,now,big?14:11,accent);}else text(h2,s.upcoming?nextText(s,now):'—',big?11:9,accent);}
function sharedBell(a,b){
 if(a.kind!==b.kind)return false;
 if(a.current&&b.current)return +a.current.start===+b.current.start && +a.current.end===+b.current.end;
 return (a.kind==="break"||a.kind==="before") && !!a.next && !!b.next && +a.next.start===+b.next.start;
}
function glassSurface(stack,tint,radius){
 const glass=new LinearGradient();
 glass.colors=[new Color(tint,.32),new Color(tint,.11),new Color("#0D1827",.72)];
 glass.locations=[0,.42,1];
 glass.startPoint=new Point(0,0);
 glass.endPoint=new Point(1,1);
 stack.backgroundGradient=glass;
 stack.cornerRadius=radius;
 stack.borderWidth=.5;
 stack.borderColor=new Color(tint,.29);
}

function sharedClassTile(parent,state,other,width,height,decoration,big){
 const lesson=state.current||state.next;
 const tile=row(parent),accent=other?"#F0BFDA":"#B4DCFF";
 tile.size=new Size(width,height);
 tile.setPadding(2,big?10:7,2,big?10:7);
 glassSurface(tile,accent,big?16:12);
 tile.url=actionURL({view:"class",cls:other?"9b":"9c"});
 const badge=row(tile);
 badge.setPadding(big?5:3,big?6:4,big?5:3,big?6:4);
 badge.cornerRadius=big?10:7;
 badge.backgroundColor=new Color(accent,.15);
 text(badge,other?"9B":"9C",big?16:12,accent,"bold");
 tile.addSpacer(big?8:6);
 const info=col(tile);
 text(info,subject(lesson.subj),big?18:13,C.white,"medium");
 text(info,[other?FLOW_PROFILE.otherName:"Ты",room(lesson.room)].filter(Boolean).join(" · "),big?11:9,C.muted);
 tile.addSpacer();
 if(decoration)text(tile,decoration,big?13:10);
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
 const current=me.current,accent=current?"#AEF1D2":"#FFE2A4";
 const width=Math.floor(inner*.39),height=big?118:76;
 const face=col(cards);
 face.size=new Size(width,height);
 const inset=big?12:8;
 face.setPadding(big?8:4,inset,big?8:4,inset);
 glassSurface(face,accent,big?19:15);
 face.url=actionURL({view:"flow"});
 const title=current?(current.n===other.current.n?current.n+"-й урок":"Урок"):(me.kind==="break"?"Перемена":"До занятий");
 face.addSpacer();
 const caption=row(face);
 text(caption,title,big?13:10,accent,"medium");
 caption.addSpacer();
 symbol(caption,current?"bell.fill":"clock",big?12:9,accent);
 const clock=timer(face,current?current.end:me.next.start,now,big?32:23,C.white);
 clock.leftAlignText();
 text(face,current?"до звонка":"до урока",big?11:8,C.muted);
 face.addSpacer();
 if(current){
  progress(face,lessonFraction(me,now),accent,width-2*inset,3);
  face.addSpacer(2);
 }
 text(face,current?hm(current.start)+"–"+hm(current.end):"Начало "+hm(me.next.start),big?10:8,C.soft);
 cards.addSpacer(6);
 const classes=col(cards),tileWidth=inner-width-6,tileHeight=(height-4)/2;
 sharedClassTile(classes,me,false,tileWidth,tileHeight,decoration,big);
 classes.addSpacer(4);
 sharedClassTile(classes,other,true,tileWidth,tileHeight,decoration,big);
}
function urgency(m){return m<=1?C.red:m<=5?C.yellow:m<=12?C.green:C.white;}
function tramPair(w,tr,now,inner,big,walkLate=0){const h=row(w);symbol(h,'tram.fill',big?15:11,C.green);h.addSpacer(4);text(h,`${tr.place.name} → ${tr.place.toward}`,big?13:10,C.muted,'medium');h.addSpacer();text(h,walkLate?schoolWalkWarning(walkLate):Number.isFinite(tr.gps?.walk)?'≈'+tr.gps.walk+' мин пешком':gpsLabel(tr.gps),big?10:8,walkLate?C.red:tr.gps?C.green:C.muted);w.addSpacer(4);const r=row(w);const width=Math.floor((inner-6)/2);const entries=nextTrams(tr.place,now,tr.rows);const earliest=Math.min(...entries.filter(t=>t.at!=null).map(t=>t.at));for(const [i,t] of entries.entries()){if(i)r.addSpacer(6);const p=panel(r,width,big?12:5,t.route==='7'?C.green:C.blue);const h=row(p);text(h,`№ ${t.route}`,big?15:11,t.route==='7'?C.green:C.blue,'bold');h.addSpacer();text(h,t.live?'live':'план*',big?11:9,C.muted);p.addSpacer(2);const mins=t.at==null?Infinity:minutes(now,t.at),color=urgency(mins);const time=row(p);tramTimer(time,t.at,now,big?32:19,color);p.addSpacer(2);const detail=row(p);text(detail,t.at==null?'Нет рейса':`${ymd(new Date(t.at))!==ymd(now)?'завтра ':''}${hm(new Date(t.at))}`,big?13:10,C.muted,'medium');detail.addSpacer();if(t.at!=null&&t.at===earliest)text(detail,'ближайший',big?10:8,C.green,'medium');p.addSpacer(2);progress(p,t.at==null?0:1-clamp(mins/20),color,width-(big?24:10),3);}}
function footerSchool(w,me,now,inner,big){
 const band=row(w);
 symbol(band,"arrow.turn.down.right",big?14:11,C.blue);
 band.addSpacer(4);
 const next=me.upcoming;
 text(band,next?nextLabel(me,now)+" · "+subject(next.subj)+roomSuffix(next):"Нет уроков",big?14:10,C.white,"medium");
 band.addSpacer();
 const count=row(band);
 count.setPadding(2,5,2,5);
 count.cornerRadius=5;
 count.backgroundColor=new Color("#101A23",.68);
 text(count,"Уроков осталось · "+me.remaining,big?11:9,C.green,"bold");
}
function footerTravel(w,me,other,now,big){const a=row(w);text(a,'9C',big?12:9,C.blue,'bold');a.addSpacer(4);text(a,me.kind==='after'&&me.last?`Конец ${hm(me.last.end)} · ${nextText(me,now)}`:`${nextText(me,now)}${me.last?' · конец '+hm(me.last.end):''}`,big?12:9,C.white);const b=row(w);text(b,'♥ 9B',big?12:9,C.pink,'bold');b.addSpacer(4);text(b,other.current?currentLabel(other)+roomSuffix(other.current):nextText(other,now),big?12:9,C.white);}
function smallLayout(w,me,other,now,wx,tr,family,inner){header(w,me,wx,now,family,false);w.addSpacer(4);if(tr){const late=schoolWalkLate(now,me,tr.gps);text(w,late?schoolWalkWarning(late):`${tr.place.short} → ${tr.place.toward}`,9,late?C.red:C.muted);for(const t of nextTrams(tr.place,now,tr.rows)){const r=row(w);text(r,`№${t.route}`,11,C.blue,'bold');r.addSpacer(5);tramTimer(r,t.at,now,14,urgency(t.at==null?Infinity:minutes(now,t.at)));r.addSpacer();text(r,t.live?'live':'план*',8,C.muted);}w.addSpacer(4);}text(w,`9C · ${currentLabel(me)}${roomSuffix(me.current||me.upcoming)}`,11,C.blue,'bold');text(w,`Далее ${nextText(me,now)}`,9,C.muted);text(w,`♥ 9B · ${currentLabel(other)}${roomSuffix(other.current||other.upcoming)}`,10,C.pink,'bold');text(w,dayEnd(me,now),9,C.green);}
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
function skyArtwork(now,wx,family){const d=new DrawContext();const W=600,H=family==='large'||family==='extraLarge'?620:family==='small'?600:286;d.size=new Size(W,H);d.opaque=true;d.respectScreenScale=false;const theme=weatherTheme(now,wx),rgb=theme.colors.map(c=>readableColor(c).slice(1).match(/../g).map(v=>parseInt(v,16)));function rect(x,y,w,h,c,a=1){d.setFillColor(new Color(c,a));d.fillRect(new Rect(x,y,w,h));}function ellipse(x,y,w,h,c,a=1){d.setFillColor(new Color(c,a));d.fillEllipse(new Rect(x,y,w,h));}function hex(arr){return '#'+arr.map(v=>Math.round(v).toString(16).padStart(2,'0')).join('');}for(let y=0;y<H;y+=3){const t=y/H,i=t<theme.locations[1]?0:1,f=clamp((t-theme.locations[i])/(theme.locations[i+1]-theme.locations[i]));rect(0,y,W,3,hex(rgb[i].map((v,j)=>v+(rgb[i+1][j]-v)*f)));}const band=daylightBand(now,wx),night=['night','deepnight','evening'].includes(band),code=Number(wx?.code),snow=(code>=71&&code<=77)||code===85||code===86,rain=[51,53,55,56,57,61,63,65,66,67,80,81,82].includes(code)||code>=95,fog=code===45||code===48,cloud=code>=1&&code<=3;let seed=117;const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};if(!rain&&!snow&&!fog&&code!==3){if(night){for(let i=0;i<38;i++){const x=random()*W,y=random()*H,r=.9+random()*1.7;ellipse(x,y,r,r,'#E6F2FF',.17+random()*.32);}ellipse(W-94,17,51,51,'#E2EDFF',.30);ellipse(W-80,10,49,49,hex(rgb[0]),1);}else{const y=band==='dawn'||band==='sunset'?H-94:12;for(let i=4;i>=1;i--)ellipse(W-132-i*10,y-i*10,86+i*20,86+i*20,'#FFD4A0',.035);ellipse(W-132,y,86,86,'#FFE0A6',.22);}}if(cloud||fog){for(let i=0;i<5;i++){const x=random()*W-65,y=random()*H;ellipse(x,y,160,29,fog?'#E1EBF4':'#D0E0F7',.09);ellipse(x+33,y-12,80,36,'#E1EBF4',.07);}}if(rain){for(let i=0;i<70;i++){const x=random()*W,y=random()*H;d.setStrokeColor(new Color('#A9D7FF',.12+random()*.18));d.setLineWidth(1.2);const p=new Path();p.move(new Point(x,y));p.addLine(new Point(x-4,y+11));d.addPath(p);d.strokePath();}}if(snow){for(let i=0;i<78;i++){const x=random()*W,y=random()*H,r=1.5+random()*3.5;ellipse(x,y,r,r,'#F1F8FF',.18+random()*.35);}}if(code>=95){const p=new Path();p.move(new Point(W-58,14));p.addLine(new Point(W-85,69));p.addLine(new Point(W-60,61));p.addLine(new Point(W-96,122));d.addPath(p);d.setStrokeColor(new Color('#E0C8FF',.35));d.setLineWidth(2);d.strokePath();}if(family!=='small')rect(0,0,W,H,'#0A151F',.54);return d.getImage();}
function applyWidgetBackground(w,now,wx,family){const theme=weatherTheme(now,wx);const g=new LinearGradient();g.colors=theme.colors.map(x=>new Color(readableColor(x)));g.locations=theme.locations;g.startPoint=new Point(0,0);g.endPoint=new Point(1,1);try{if(lowPower())w.backgroundGradient=g;else w.backgroundImage=skyArtwork(now,wx,family);}catch(e){w.backgroundGradient=g;console.warn('Weather artwork: '+e);}}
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
function drawHomework(w,now,compact=false){
 const block=col(w),plan=nextDayPlan(now,obj(readLocal(DONE_FILE)));
 block.url=actionURL({view:"tomorrow"});
 const summary=compact?row(block):block;
 text(summary,plan.title+" · "+dateText(plan.date)+" · "+plan.pending.length+" ДЗ · "+plan.exams.length+" КР ›",compact?9:11,C.white,"bold");
 const first=plan.pending[0],exam=ekUpcoming(now).find(x=>x.kind==="exam");
 if(compact){summary.addSpacer(5);const item=exam||first;if(item)text(summary,(exam?"КР · ":"")+item.subject+(exam?"":" · "+(hwPlain(item.task).replace(/\s+/g," ")||"Вложение")),9,exam?C.yellow:C.green);else text(summary,HW.status!=="OK"?ekStatus():"Заданий нет",9,C.green);return;}
 if(first)text(block,first.subject+" · "+(hwPlain(first.task).replace(/\s+/g," ")||"Вложение"),11,C.green);
 else if(!exam)text(block,HW.status!=="OK"?ekStatus():plan.rows.length?"Всё готово":"Заданий нет",10,C.green);
 if(exam)text(block,"КР · "+exam.date.slice(8)+"."+exam.date.slice(5,7)+" · "+exam.subject,10,C.yellow);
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
function makeWidget(now,wx,transit,family){const me=lessonState(now,'9c'),other=lessonState(now,'9b'),w=new ListWidget(),{width,big}=dimensions(family),pad=big?14:8,inner=width-2*pad;w.setPadding(pad,pad,pad,pad);w.spacing=0;const expected=transitPlace(me,transit?.gps);w.url=actionURL(expected?{view:'auto'}:{view:'class',cls:'9c'});if(!expected)transit=null;else if(transit?.place?.key!==expected.key)transit={place:expected,rows:[],gps:transit?.gps||null};
{applyWidgetBackground(w,now,wx,family);if(family==='small')smallLayout(w,me,other,now,wx,transit,family,inner);else{header(w,me,wx,now,family,big);w.addSpacer(big?12:3);if(transit){tramPair(w,transit,now,inner,big,schoolWalkLate(now,me,transit.gps));w.addSpacer(big?14:5);footerTravel(w,me,other,now,big);if(big){w.addSpacer(12);classPair(w,me,other,now,inner,big,wx);}}else{classPair(w,me,other,now,inner,big,wx);w.addSpacer(big?14:3);footerSchool(w,me,now,inner,big);if(me.last){w.addSpacer(big?6:2);dayProgress(w,now,inner);}}w.addSpacer();drawHomework(w,now,!big);if(big){w.addSpacer(4);const foot=row(w);text(foot,`обн. ${hm(now)}${wx?.stale?' · погода*':''}`,8,C.muted);foot.addSpacer();text(foot,transit?'Расписание трамваев ›':'Расписание 9C / 9B ›',8,C.muted);}}}
const nextRefresh=Math.floor(Date.now()/MIN)*MIN+(lowPower()?5:1)*MIN;const arrivals=transit?nextTrams(transit.place,now,transit.rows).filter(t=>t.at!=null&&t.at>+now).map(t=>+realDate(new Date(t.at))+1000):[];w.refreshAfterDate=new Date(Math.min(nextRefresh,...arrivals));return w;}
// Detail screens open through Scriptable URLs. No external account or location required.
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const FULL_DAYS=["Воскресенье","Понедельник","Вторник","Среда","Четверг","Пятница","Суббота"];
function dateText(d){return `${pad(d.getUTCDate())}.${pad(d.getUTCMonth()+1)}`;}
async function presentDetails(title,subtitle,body,accent=C.blue,planRows=[]){
  const html=`<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="color-scheme" content="dark"><style>
  :root{color-scheme:dark;--a:${accent}}*{box-sizing:border-box}body{margin:0;padding:24px 18px 40px;background:#101522;color:#f3f6fc;font:16px -apple-system,BlinkMacSystemFont,sans-serif}h1{font-size:30px;margin:6px 0}h2{font-size:19px;margin:0 0 12px}.sub{color:#9aaac2;font-size:13px;line-height:1.5}.eyebrow{font-size:11px;font-weight:700;letter-spacing:2px;color:var(--a)}section{background:#1b2738;border:1px solid #29374a;border-radius:16px;padding:14px;margin:14px 0}.item{display:flex;align-items:center;gap:12px;padding:12px 0;border-top:1px solid #314055}.item:first-of-type{border-top:0}.num{font-variant-numeric:tabular-nums;color:var(--a);min-width:42px;font-weight:700}.name{flex:1;min-width:0;font-weight:600}.muted{color:#9aaac2;font-size:12px;margin-top:4px}.active{background:#29405a;border-radius:10px;padding:12px;border-top:0}.tag{font-size:11px;color:#7ce6b1;font-weight:700}.done{opacity:.55}.tabs{display:flex;gap:7px;overflow-x:auto;margin:18px 0 6px;padding:2px 0 5px}button{border:1px solid #33445b;background:#202d40;color:#f3f6fc;padding:10px 12px;border-radius:11px;white-space:nowrap;font:600 13px -apple-system}button[aria-selected=true]{background:var(--a);color:#101522;border-color:var(--a)}[hidden]{display:none!important}.times{display:flex;flex-wrap:wrap;gap:7px}.time{background:#27384e;padding:8px 10px;border-radius:8px;font-variant-numeric:tabular-nums}.next{background:var(--a);color:#101522;font-weight:700}.hour{color:var(--a);font-size:13px;font-weight:700;margin:14px 0 7px}.foot{margin-top:16px;color:#9aaac2;font-size:12px;line-height:1.5}
  .hw{margin-top:7px;padding:8px 10px;border-left:2px solid #98F0C3;background:#152536;border-radius:6px;}.hwtitle{color:#98F0C3;font-size:11px;font-weight:700;margin-bottom:3px}.hwtext{color:#f3f6fc;font-weight:400;font-size:13px;white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.45}.done:has(.hw){opacity:1}.done:has(.hw)>.num{opacity:.55}
  </style></head><body><div class="eyebrow">SCHOOL FLOW / 17.3.1</div><h1>${esc(title)}</h1><div class="sub">${esc(subtitle)}</div>${title==="School Flow"?"":'<p><a style="color:#a5d1ff" href="'+esc(actionURL({view:"flow"}))+'">School Flow · Обзор дня →</a></p>'}${body}${title==='Mājasdarbi'?'':ekLink()}<section><a style="color:#9ed7ff" href="${esc(actionURL({view:'engine'}))}">Smart Engine · диагностика ›</a></section><script>function selectTab(group,index){document.querySelectorAll('[data-group="'+group+'"]').forEach(el=>{if(el.tagName==='BUTTON')el.setAttribute('aria-selected',String(el.dataset.index===String(index)));else el.hidden=el.dataset.index!==String(index)})}</script></body></html>`;
  const view=new WebView();let wantsHomework=false,wantsFlow=false;view.shouldAllowRequest=r=>{const level=/^schoolflow-level:(\d+):([1-3])$/.exec(r.url);if(level){const row=planRows[Number(level[1])];if(row){const prefs=obj(readLocal(TASK_PREFS));prefs[row.id]={difficulty:Number(level[2])};saveLocal(TASK_PREFS,prefs);}return false;}const mark=/^schoolflow-done:(\d+):([01])$/.exec(r.url);if(mark){const index=Number(mark[1]),done=mark[2]==='1',row=planRows[index];if(row && row.kind!=='exam'){try{writeDone(row,done);view.evaluateJavaScript(`{const b=document.getElementById('mark${index}');b.setAttribute('aria-pressed','${done}');b.textContent='${done?'✓ Готово · отменить':'Отметить готовым'}';}`).catch(()=>{});}catch(_){view.evaluateJavaScript("alert('Не удалось сохранить отметку')").catch(()=>{});}}return false;}if(r.url.startsWith('schoolflow-file:')){try{const url=hwFileUrl(decodeURIComponent(r.url.slice(16)));if(url)Safari.open(url);}catch(_){}return false;}if(r.url===actionURL({view:'engine'})){Safari.open(r.url);return false;}if(r.url===actionURL({view:'flow'})){wantsFlow=true;return false;}if(r.url===actionURL({view:'homework'})){wantsHomework=true;return false;}return true;};await view.loadHTML(html);await view.present(true);if(wantsHomework)await homeworkDetails();else if(wantsFlow)await flowDashboard(getNow());
}
function tabs(group,labels,active){return `<div class="tabs">${labels.map((label,i)=>`<button data-group="${group}" data-index="${i}" aria-selected="${i===active}" onclick="selectTab('${group}',${i})">${esc(label)}</button>`).join("")}</div>`;}
function tabPanel(group,i,active,body){return `<section data-group="${group}" data-index="${i}" ${i===active?"":"hidden"}>${body}</section>`;}
function classDayBody(cls,d,now){
  const lessons=daySchedule(d,cls),seen=new Set();
  const rows=lessons.map(l=>{
    const tasks=cls==='9c'?hwFor(d,l.subj).filter(x=>!seen.has(x.id)):[];tasks.forEach(x=>seen.add(x.id));
    const current=l.start<=now&&now<l.end,done=l.end<=now;
    return `<div class="item ${current?"active":done?"done":""}"><div class="num">${esc(l.n)}<div class="muted">${hm(l.start)}</div></div><div class="name"><span style="color:hsl(${subjectHue(l.subj)} 65% 77%)">${esc(l.subj)}</span><div class="muted">${hm(l.start)}–${hm(l.end)} · ${esc(room(l.room)||"Кабинет не указан")}</div>${hwMarkup(tasks)}</div>${current?'<span class="tag">СЕЙЧАС</span>':""}</div>`;
  }).join("");
  const unmatched=cls==="9c"?hwRows(d).filter(x=>!seen.has(x.id)):[];
  const extra=unmatched.map(x=>`<div class="item"><div class="name">${esc(x.subject)}${hwMarkup([x])}</div></div>`).join("");
  return `<h2 style="color:${cls==="9b"?C.pink:C.blue}">${cls==="9b"?("9B · "+FLOW_PROFILE.otherName):"9C · Мой класс"}</h2>${rows||'<div class="sub">Уроков нет</div>'}${extra?'<div class="foot">Задания без совпадения в расписании</div>'+extra:""}${cls==="9c"&&!HW.updatedAt?'<div class="sub">Домашние задания ещё не синхронизированы</div>':""}${lessons.length?`<div class="foot">Конец занятий: ${hm(lessons[lessons.length-1].end)}</div>`:""}`;
}
async function classDetails(cls,now,initialDate=midnight(now)){
 const days=Array.from({length:21},(_,i)=>plusDays(monday(now),i-7));
 const selected=cls==="9b"?"9b":"9c",active=Math.max(0,days.findIndex(d=>ymd(d)===ymd(initialDate)));
 const names=["Вс","Пн","Вт","Ср","Чт","Пт","Сб"];
 const body=`<style>
 .diarybar{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:16px 0}.diarybar select{background:#242d40;color:#f3f6fc;border:1px solid #414c62;border-radius:10px;padding:10px;font:600 15px -apple-system;max-width:65%}.diarydays{display:flex;gap:5px;overflow-x:auto;padding:5px 0 12px;scrollbar-width:none}.diarydays button{min-width:43px;padding:8px 5px;background:#1b2232;border:0;border-radius:12px;display:grid;gap:5px;text-align:center}.diarydays button[aria-selected=true]{background:#7089f5;color:white}.diarydays small{font-size:11px}.diarypanel{background:#191f2c;border:0;padding:14px 12px;margin:8px 0}.diarypanel .item{border-color:#30394a;align-items:flex-start;padding:15px 0}.diarypanel .num{min-width:34px;color:#8da4ff}.diarypanel .name{font-size:15px}.diarypanel .hw{background:transparent;border:0;padding:8px 0 0;margin-top:8px;border-top:1px solid #30394a;border-radius:0}.diarypanel .hwtitle{color:#a8b4cd}.diarypanel .active{background:#27334e;border-radius:8px}.diarypanel .done{opacity:1}.diarypanel h2{font-size:16px}
 </style><div class="diarybar"><strong>Дневник 2.0</strong><select id="diaryclass" aria-label="Выбор класса" onchange="diarySelect()"><option value="9c" ${selected==="9c"?"selected":""}>9C · Мой класс</option><option value="9b" ${selected==="9b"?"selected":""}>9B · ${esc(FLOW_PROFILE.otherName)}</option></select></div><div class="diarydays" id="diarydays" style="display:grid;grid-template-columns:repeat(7,1fr)">${days.map((d,i)=>`<button data-day="${i}" aria-selected="${i===active}" onclick="diarySelect(${i})"><small>${names[d.getUTCDay()]}</small><strong>${d.getUTCDate()}</strong></button>`).join("")}</div>${days.map((d,i)=>["9c","9b"].map(c=>`<section class="diarypanel" data-diaryday="${i}" data-diaryclass="${c}" ${i===active&&c===selected?"":"hidden"}><div class="sub" style="margin-bottom:12px">${FULL_DAYS[d.getUTCDay()]} · ${dateText(d)}${ymd(d)===ymd(now)?" · Сегодня":""}</div>${classDayBody(c,d,now)}</section>`).join("")).join("")}<script>let diaryDay=${active};function diarySelect(i){if(typeof i==="number")diaryDay=i;const c=document.getElementById("diaryclass").value;document.querySelectorAll("[data-diaryday]").forEach(e=>e.hidden=Number(e.dataset.diaryday)!==diaryDay||e.dataset.diaryclass!==c);document.querySelectorAll("[data-day]").forEach(e=>e.setAttribute("aria-selected",String(Number(e.dataset.day)===diaryDay)));}document.querySelector('[data-day="${active}"]').scrollIntoView({block:"nearest",inline:"center"});</script>`;
 await presentDetails("Расписание","Уроки · домашние задания · время Риги",body);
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
  const nearest=nextTrams(place,now,list(data?.rows));
  const upcoming=upcomingTrams(place,now,data?.rows,3).filter(t=>routes.includes(t.route));
  /* previous nearest-only selection
  const unused=routes.flatMap(r=>{
    const live=list(data?.rows).filter(t=>t.route===r&&Number.isFinite(t.at)&&t.at>=+now&&t.at<=+now+180*MIN).sort((a,b)=>a.at-b.at);
    const next=nearest.find(t=>t.route===r);
    return live.length?live.slice(0,4):next?.at!=null?[next]:[];
  }).sort((a,b)=>a.at-b.at); */
  let body=`<section><h2>Ближайшие трамваи</h2>${upcoming.map(t=>`<div class="item"><div class="num" style="color:${t.route==="7"?C.green:C.blue}">№${esc(t.route)}<div class="muted">${hm(new Date(t.at))}</div></div><div class="name">${esc(duration(minutes(now,t.at)))}<div class="muted">${ymd(new Date(t.at))!==ymd(now)?"Завтра · ":""}${t.live?"Данные транспорта":"По сохранённому расписанию"}</div></div></div>`).join("")||'<div class="sub">Нет данных</div>'}</section>`;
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
function arinaPanel(now,a,b){
 if(!a.length||!b.length)return 'Сегодня нет занятий у обоих классов одновременно.';
 const breaks=sharedBreaks(a,b).filter(([,e])=>e>+now);
 const endA=a[a.length-1].end,endB=b[b.length-1].end;
 const line=breaks.map(([s,e])=>'<p>'+hm(new Date(s))+'–'+hm(new Date(e))+' · '+(s<=now?'перемена сейчас':'через '+duration(minutes(now,s)))+'</p>').join('');
 return (line||'<p>Общих перемен до конца дня нет.</p>')+'Оба свободны с '+hm(new Date(Math.max(endA,endB)))+' · 9C '+hm(endA)+' / 9B '+hm(endB);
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
 return '<p class="sub">По оценкам за загруженные недели. Прогноз округляет среднее без весов учителя.</p>'+Array.from(subjects,([name,values])=>{
  const avg=values.reduce((a,b)=>a+b,0)/values.length;
  return '<p><b>'+esc(name)+'</b> · '+values.join(', ')+'<br>Среднее '+avg.toFixed(2)+' · ориентир '+Math.round(avg)+'</p>';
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
 const labels=['Сегодня','Arina Flow','Задания','Оценки','Контрольные'];
 const panels=['<h2>Live Timeline · 9C</h2>'+(timeline?timeline+'<script>function tick(){const now=Date.now();for(const el of document.querySelectorAll("[data-start]")){const s=Number(el.dataset.start),e=Number(el.dataset.end);el.querySelector("progress").value=Math.max(0,Math.min(1,(now-s)/(e-s)));el.querySelector(".phase").textContent=now>=s&&now<e?" · Сейчас":""}}tick();setInterval(tick,15000)</script>':'Сегодня нет уроков.')+'<h2>Smart Morning</h2>'+(first?dateText(first.start)+' · ':'')+morningPlan(now,wx,rides,first),arinaPanel(now,a,b),homework,gradesPanel(),exams.map(e=>'<p><b>'+esc(e.date+' · '+e.subject)+'</b> · '+(e.date===today?'сегодня':'через '+Math.round((Date.parse(e.date+'T00:00:00Z')-midnight(now))/DAY)+' дн.')+'</p>'+examMarkup(e)+hwFileMarkup(e)).join('')||'В загруженном дневнике нет предстоящих контрольных.'];
 const theme=weatherTheme(now,wx);
 await presentDetails('School Flow',dateText(now)+' · Рига · '+ekStatus(),'<style>body{background:linear-gradient(145deg,'+theme.colors.map(readableColor).join(',')+') fixed}section{background:#121d2eea}select{font:inherit;color:inherit;background:#253349;border-radius:8px;padding:4px}h2:not(:first-child){margin-top:22px}</style>'+tabs('flow',labels,0)+panels.map((v,i)=>tabPanel('flow',i,0,v)).join(''),C.blue,tasks);
}

async function main(){
  const action=args.widgetAction;
  const isRefresh=action?.id==="refresh";
  const q=obj(args.queryParameters);
  const force=isRefresh||q.refresh==="1";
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
  if(force||!config.runsInWidget||!lowPower()||!HW.updatedAt||Date.now()-HW.updatedAt>120*MIN)await refreshHomework(force);
  if(!config.runsInWidget&&!action&&q.view==="tomorrow"){await tomorrowDetails();return;}
  if(!config.runsInWidget&&!action&&!force&&q.view!=="preview"){
    // Direct launches (including the old widget's Run Script setting) also open the right page.
    if(q.view==="locktram"&&has(PLACES,q.stop)){const gps=await locateStop(true);const place=gps?transitPlace(lessonState(getNow(),"9c"),gps,true):PLACES[q.stop];await tramDetails("both",place,getNow(),gpsLabel(gps));}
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
  const [wx,firstTransit]=await Promise.all([getWeather(force),resolveTransit(lessonState(now,"9c"),now,force)]);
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
