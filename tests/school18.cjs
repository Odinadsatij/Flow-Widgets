const assert=require("node:assert/strict");
const crypto=require("node:crypto");
const fs=require("node:fs");
const vm=require("node:vm");
const code=fs.readFileSync("School_Flow.js","utf8");
const manifest=JSON.parse(fs.readFileSync("versions.json","utf8"));
const sha=s=>crypto.createHash("sha256").update(s).digest("hex");
const files=new Map(),keys=new Map();
const fm={
 documentsDirectory:()=>"/sandbox",joinPath:(dir,file)=>dir+"/"+file,
 writeString:(name,data)=>files.set(name,data),readString:name=>files.get(name),
 fileExists:name=>files.has(name),remove:name=>files.delete(name)
};
const urls=[];
let head,item,body,damage=false,offline=false;
class Request{
 constructor(url){this.url=url;}
 async loadString(){
  urls.push(this.url);
  this.response={statusCode:200};
  if(offline)throw Error("OFFLINE");
  if(this.url.endsWith("/git/ref/heads/main"))return JSON.stringify({object:{type:"commit",sha:head}});
  assert.ok(this.url.includes(head));
  if(this.url.includes("/versions.json"))return JSON.stringify({schema:1,widgets:{school:item}});
  if(this.url.startsWith("https://raw.")&&damage)return body+"!";
  return body;
 }
}
let view;
const env=vm.createContext({Date,Intl,Request,FileManager:{local:()=>fm},
 Keychain:{contains:k=>keys.has(k),get:k=>keys.get(k),set:(k,v)=>keys.set(k,v)},
 WebView:class{async loadHTML(s){this.html=s;view=this;}async present(){}async evaluateJavaScript(x){this.js=x;}},
 URLScheme:{forRunningScript:()=>"scriptable:///run?scriptName=School"},
 FLOW_PROFILE:{otherName:"Test",bells:[[1,"08:00","08:40"],[2,"08:50","09:30"]],overrides:[],
 schedule:{1:{"9c":[{subj:"Math",room:"20"},{subj:"Art"}],"9b":[{subj:"Art"}]}},places:{},trams:{}}
});
const run=s=>vm.runInContext(s,env);
run(code.replace("await main();",""));
assert.equal(run("SCHOOL_VERSION"),manifest.widgets.school.version);
assert.equal(run(`sfSha256(${JSON.stringify(code)})`),sha(code));
assert.equal(sha(code),manifest.widgets.school.sha256);
assert.equal(run("newerRelease('18.10.1','18.9.9')"),true);
assert.equal(run("newerRelease('17.9.9','18.0.0')"),false);
assert.equal(run("targetMark([7,9],8)"),8);
assert.equal(run("targetMark([7,9],9)"),11);
assert.equal(run('isoDay("2026-02-29")'),null);
run(`const n=new Date("2026-12-14T08:20:00Z");
 const place={key:"a"},gps={walk:4,key:"a",ts:Date.now()};
 const rides=[{route:"7",at:+n+299999},{route:"14",at:+n+300000}];
 setAppearance({theme:"OLED",mine:"mint",focus:true,vacation:"2026-12-20"});`);
assert.equal(run('studyFraction(n,daySchedule(n,"9c"))'),25);
assert.equal(run("schoolDates(n)[0].days"),6);
assert.equal(run('themeFor(n,null).colors[0]'),"#000000");
assert.equal(run('garment({t:-1})'),"");
assert.equal(run("reachableRide(rides,n,place,gps).route"),"14");
for(const v of ['null','{...gps,ts:0}','{...gps,approx:true}','{...gps,key:"b"}'])
 assert.equal(run(`reachableRide(rides,n,place,${v})`),null);
run(`DIARY={changes:[{date:ymd(n),n:1,room:"21"},{date:ymd(n),n:2,cancelled:true}]}`);
assert.match(run(`changeSummary(n,"9c",daySchedule(n,"9c"))`),/каб. 20 → каб. 21.*Art отменён/);
assert.equal(run(`changeSummary(n,"9b",daySchedule(n,"9b"))`),"");
function offer(version,action){
 head=sha(version).slice(0,40);
 body=`// FLOW-PAYLOAD school ${version}\n${action}\n`;
 item={file:"School_Flow.js",version,sha256:sha(body)};
}
async function install(){
 await run("checkRelease().then(installRelease)");
}
// Class codes must render in the badge image, even when the subject takes all remaining space.
const badges=[];
env.Color=class{constructor(hex){this.hex=hex;}};
env.Font={boldSystemFont:size=>size};
env.Path=class{addRoundedRect(){}};
env.Size=class{constructor(width,height){Object.assign(this,{width,height});}};
env.Rect=class{constructor(x,y,width,height){Object.assign(this,{x,y,width,height});}};
env.DrawContext=class{
 setFillColor(){} addPath(){} fillPath(){} setTextColor(){}
 setFont(font){this.font=font;} setTextAlignedCenter(){this.centered=true;}
 drawTextInRect(label,rect){this.label=label;this.rect=rect;}
 getImage(){return this;}
};
env.tile={addImage(ctx){badges.push(ctx);return {applyFittingContentMode(){}};}};
for(const size of [26,35])for(const other of [false,true]){
 run(`classBadge(tile,${other},"#ffffff",${size},${size===35})`);
 const badge=badges.at(-1);
 assert.equal(badge.label,other?"9B":"9C");
 assert.ok(badge.centered&&badge.respectScreenScale);
 assert.equal(badge.rect.width,size);
 assert.ok(badge.font*2<size&&badge.rect.y+badge.rect.height<=size);
}

(async()=>{
 run(`HW={status:"OK",updatedAt:Date.now(),homework:[{date:ymd(n),id:"1",task:"Read",subject:"Math"}]};`);
 await run(`classDetails("9c",n)`);
 assert.equal((view.html.match(/id="mark0"/g)||[]).length,1);
 assert.equal(view.shouldAllowRequest({url:"schoolflow-done:0:1"}),false);
 assert.equal(run('readLocal(DONE_FILE)["1"].subject'),"Math");
 view.shouldAllowRequest({url:"schoolflow-done:0:0"});
 assert.equal(run('readLocal(DONE_FILE)["1"]'),undefined);
 const url="schoolflow-style:"+encodeURIComponent(JSON.stringify({theme:"Frost",other:"sky",vacation:"bad",unknown:123}));
 assert.equal(view.shouldAllowRequest({url}),false);
 assert.equal(run("readLocal(PREF_FILE).theme"),"Frost");
 assert.equal(run("readLocal(PREF_FILE).vacation"),"");
 assert.equal(run("readLocal(PREF_FILE).unknown"),undefined);
 assert.equal(await run("launchNewerSchool()"),false);
 assert.equal(urls.length,0);
 offer("89.1.0",`globalThis.started=FLOW_PROFILE.otherName`);
 damage=true;
 await install();
 assert.ok(urls.at(-1).endsWith("School_Flow.js?ref="+head));
 const urlCount=urls.length;
 assert.equal(await run("launchNewerSchool()"),true);
 assert.equal(urls.length,urlCount);
 assert.equal(env.started,"Test");
 const good=run("releaseState().active.sha256");
 offer("89.2.0",`globalThis.started="bad"`);body+="x";
 await assert.rejects(install(),/HASH/);
 assert.equal(run("releaseState().active.sha256"),good);
 offline=true;
 await assert.rejects(install(),/OFFLINE/);
 offline=false;damage=false;
 offer("89.2.0","const a = ;");
 await assert.rejects(install(),/SyntaxError/);
 offer("89.2.0","throw Error('STARTUP')");
 await install();
 assert.equal(await run("launchNewerSchool()"),true);
 assert.equal(run("releaseState().active.sha256"),good);
 offer("89.2.1","placeholder");
 body=code.replaceAll(manifest.widgets.school.version,"89.2.1").replace("await main();",
  "if(await launchNewerSchool())throw Error('recursion');globalThis.base=baseVersion();rollbackRelease();");
 item.sha256=sha(body);
 await install();
 assert.equal(await run("launchNewerSchool()"),true);
 assert.equal(env.base,manifest.widgets.school.version);
 assert.equal(run("releaseState().active.sha256"),good);
 files.set(run("releasePath(releaseState().active).path"),"corrupt");
 assert.equal(await run("launchNewerSchool()"),false);
 assert.equal(run("releaseState().active"),null);
 offer("17.4.0","globalThis.started=4");
 await assert.rejects(install(),/VERSION/);
 console.log("School Flow 18 display settings, diary, transport and release recovery passed");
})().catch(err=>{console.error(err);process.exitCode=1;});
