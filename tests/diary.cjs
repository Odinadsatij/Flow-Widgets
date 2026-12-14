const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(process.argv[2] || 'School_Flow.js', 'utf8');
const parts = (from,to) => source.slice(source.indexOf(from),source.indexOf(to));
const fixture = [{date:'2027-01-01',lessons:[{classJournalName:'Sports un veselība',homeTasks:[
 {lessonDate:'2027-01-04T00:00:00',task:{text:' Run ',attachments:[{fileName:'plan.pdf'}]}},
 {lessonDate:'2027-02-31',task:{text:''},attachments:['map.png']}
]}]}];
let cache={}, fail=false, empty=false, calls=[], refreshed=0, invalidProfile=false;
const ctx=vm.createContext({Date, readLocal:()=>structuredClone(cache),saveLocal:(_,v)=>cache=structuredClone(v),
 ekSession:()=>({access:'synthetic',refresh:true}),ekRefresh:()=>{refreshed++;return {access:'renewed'}},
 getNow:()=>new Date('2027-01-01T12:00Z'), ekRequest:(url,form,access,profile)=>{
 calls.push(url);assert.equal(form,null);
 if(url.endsWith('/api/user/profiles/by-year')){
  assert.equal(profile,undefined);
  return {defaultProfile:invalidProfile?{}:{profileId:"42",classId:73}};
 }
 assert.equal(profile.profileId,"42");assert.equal(profile.classId,"73");
 if(access==='synthetic')throw Error('HTTP_401');
 if(fail&&url.includes('from=2027-01-04'))throw Error('HTTP_503');
 return empty===2?[{date:'2027-01-01',lessons:[{homeTasks:[{}]}]}]:empty?[{date:'2027-01-01',lessons:[]}]:fixture;
}});
vm.runInContext('let HW={}; const EK_FILE="mock",EK_TTL=0,MIN=60000,DAY=86400000;'+
 parts('const pad =','function getNow')+source.match(/function subject\(s\) [^\n]+/)[0]+
 parts('function hwEntities','function ekUpcoming')+parts('function hwKey','function hwDay')+
 parts('function ekSafeError','async function ekSessionReport'),ctx);
(async()=>{
 await vm.runInContext('refreshHomework(true)',ctx);
 assert.equal(cache.status,'OK');assert.equal(refreshed,1);
 assert.equal(calls[0],'https://family.e-klase.lv/api/user/profiles/by-year');
 assert.deepEqual(calls.slice(1).map(s=>s.split('?')[1]),['from=2026-12-28&to=2027-01-03','from=2026-12-28&to=2027-01-03','from=2027-01-04&to=2027-01-10']);
 assert.equal(vm.runInContext('hwKey("Sports un veselība")===hwKey("Sports")',ctx),true);
 assert.equal(cache.homework.length,2);
 assert.deepEqual(cache.homework.map(r=>[r.date,r.task,r.attachments]),[['2027-01-01','',['map.png']],['2027-01-04','Run',['plan.pdf']]]);
 const saved=cache.homework;
 invalidProfile=true;
 const requests=calls.length;
 await vm.runInContext('refreshHomework(true)',ctx);
 assert.equal(cache.status,'PROFILE');assert.equal(cache.stage,'profile');assert.deepEqual(cache.homework,saved);
 assert.equal(calls.length,requests+1);
 invalidProfile=false;
 fixture.push({date:'2027-01-03',lessons:null});
 fixture[0].lessons[0].homeTasks.push({task:{text:' '}});
 cache.status='AUTH';
 const before=calls.length;
 await vm.runInContext('refreshHomework(false)',ctx);
 assert.ok(calls.length>before);assert.equal(cache.status,'OK');
 assert.deepEqual(cache.homework,saved);assert.equal(cache.weekReports[0].noContent,1);
 const nextWeek=cache.diaryWeeks['2027-01-04']; fixture[0].lessons[0].homeTasks.push({task:{text:'New'}});
 fail=true;await vm.runInContext('refreshHomework(true)',ctx);assert.equal(cache.status,'PARTIAL');assert.ok(cache.homework.some(r=>r.task==='New'));assert.deepEqual(cache.diaryWeeks['2027-01-04'],nextWeek);
 fail=false;empty=2;const partial=cache.homework;await vm.runInContext('refreshHomework(true)',ctx);assert.equal(cache.status,'FORMAT');assert.deepEqual(cache.homework,partial);
 empty=true;await vm.runInContext('refreshHomework(true)',ctx);assert.equal(cache.status,'OK');assert.equal(cache.homework.length,0);
 vm.runInContext(parts('function ekUpcoming','function ekSafeError'),ctx);
 Object.assign(ctx,{daySchedule:()=>[{end:new Date('2027-01-01T18:00Z'),subj:'Math'}],lessonState:()=>({})});
 vm.runInContext("HW.homework=[{date:'2027-01-02',subject:'Math',task:'Exercise 2'},{date:'2027-01-03',subject:'Music',task:'Listen'}]",ctx);
 const preview=vm.runInContext('hwWidgetPreview(getNow())',ctx);
 assert.equal(preview.title,'Завтра · Math');assert.match(preview.value,/Exercise 2/);assert.equal(preview.count,2);
 vm.runInContext("HW.homework=[]",ctx);assert.equal(vm.runInContext('hwWidgetPreview(getNow())',ctx),null);
 const wire=vm.createContext({Request:class {
  constructor(url){this.url=url;this.response={statusCode:200};}
  loadString(){assert.equal(this.headers['X-Profile-Id'],'42');assert.equal(this.headers['X-Class-Id'],'73');return '{}';}
 }});
 vm.runInContext(parts('async function ekRequest','function ekTrustedEndpoint'),wire);
 await vm.runInContext("ekRequest('https://family.e-klase.lv/api/diary',null,'synthetic',{profileId:'42',classId:'73'})",wire);
 ctx.esc=value=>String(value).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');
 assert.equal(vm.runInContext("hwPlain('<p>First &amp; second</p><p>Third<br>Fourth</p>')",ctx),'First & second\nThird\nFourth');
 ctx.fileRow={task:'<p>Open <a href="/files/a?x=1&amp;y=2">Sheet</a></p>',attachments:[{fileName:'Notes',downloadUrl:'/files/n'},'old.pdf']};
 const markup=vm.runInContext('hwFileMarkup(fileRow)',ctx);
 assert.ok(markup.includes('schoolflow-file:'+encodeURIComponent('https://family.e-klase.lv/files/a?x=1&y=2')));
 assert.ok(markup.includes('schoolflow-file:'+encodeURIComponent('https://family.e-klase.lv/files/n')));assert.ok(markup.includes('old.pdf'));
 assert.equal(vm.runInContext("hwFileUrl('javascript:alert(1)')",ctx),'');
 ctx.examFixture=[{date:'2027-01-02',lessons:[{classJournalName:'Matemātika',scheduledTests:[{title:'Daļas'}],lessonSubjects:[{isTest:true,value:{text:'Daļas'}},{isTest:false,value:{text:'Ignore'}}]}]}];
 const exams=vm.runInContext('ekDiaryRows(examFixture,{days:0,lessons:0})',ctx);
 assert.equal(new Set(exams.map(row=>row.id)).size,1);assert.equal(exams[0].kind,'exam');
 ctx.exam=exams[0];assert.ok(vm.runInContext('examMarkup(exam)',ctx).includes('Контрольная работа'));
 assert.match(decodeURIComponent(vm.runInContext('examSearchUrl(exam)',ctx)),/Daļas/);
 vm.runInContext(parts('async function examResults','async function homeworkDetails'),ctx);
 ctx.Request=class{constructor(url){assert.ok(url.includes('Da%C4%BCas'));this.response={statusCode:200};}loadString(){return '<rss><item><title>A &amp; B</title><link>https://example.org/a</link></item></rss>';}};
 const hits=await vm.runInContext('examResults(exam)',ctx);assert.equal(hits[0].title,'A & B');assert.equal(hits[0].url,'https://example.org/a');
 const today='2027-01-01', at=new Date(today+'T12:00Z');
 ctx.at=at;ctx.daySchedule=()=>[{n:2,subj:'Math',end:at},{n:4,subj:'Math',end:new Date(+at+3600000)}];
 ctx.filterRows=[{kind:'exam',date:today,subject:'Math',lessonNumber:2},{kind:'exam',date:today,subject:'Math',lessonNumber:4},{date:today,subject:'Math'},{kind:'exam',date:'2026-12-31',subject:'Math'},{kind:'exam',date:'2027-01-02',subject:'Math'}];
 vm.runInContext('HW.homework=filterRows',ctx);
 assert.equal(vm.runInContext('ekUpcoming(at).length',ctx),3);
 assert.equal(vm.runInContext('hwRows(at).length',ctx),2);
 assert.equal(vm.runInContext('examVisible({kind:"exam",date:"2027-01-01",subject:"Math"},new Date(+at+3600000))',ctx),false);
 assert.equal(vm.runInContext('examVisible({kind:"exam",date:"2027-01-01",subject:"Other"},at)',ctx),true);
 vm.runInContext(parts('function nextDayPlan','function writeDone'),ctx);
 ctx.daySchedule=d=>d.getUTCDay()===1?[{n:1,subj:'B'},{n:2,subj:'A'}]:[];
 const mk=(id,subject)=>({date:'2027-01-04',subject,id,task:id});
 ctx.planRows=[mk('a','A'),mk('b','B'),{...mk('c','A'),kind:'exam'}];
 vm.runInContext('HW.homework=planRows',ctx);
 const plan=vm.runInContext('nextDayPlan(getNow(),{b:true})',ctx);
 assert.equal(plan.title,'На понедельник');assert.equal(plan.rows[0].id,'b');assert.equal(plan.pending.length,1);assert.equal(plan.exams.length,1);
 ctx.planRows[1]=mk('changed','B');
 assert.equal(vm.runInContext('nextDayPlan(getNow(),{b:true}).pending.length',ctx),2);
 let disk={};ctx.readLocal=()=>structuredClone(disk);
 ctx.localFile=()=>({fm:{writeString:(_,v)=>{disk=JSON.parse(v);}},path:'mock'});
 vm.runInContext("const DONE_FILE='mock';"+parts('function writeDone','async function tomorrowDetails'),ctx);
 vm.runInContext('writeDone(planRows[0],true)',ctx);assert.ok(disk.a);
 vm.runInContext('writeDone(planRows[0],false)',ctx);assert.equal(disk.a,undefined);
 const lock=vm.createContext({Date,MIN:60000,C:{white:'white'},DONE_FILE:'mock',obj:v=>v,readLocal:()=>({}),HW:{status:'OK'},
  actionURL:p=>p.view,lessonState:()=>({}),currentLabel:()=>'Урок',ekStatus:()=>'Нет данных',
  nextDayPlan:()=>({rows:[{}],pending:[{subject:'Math'}],exams:[],title:'На завтра'}),
  ListWidget:class{constructor(){this.lines=[];}addSpacer(){} setPadding(){}},
  text:(w,label)=>{w.lines.push(label);return {centerAlignText(){}};}});
 vm.runInContext(parts('function lockWidget','function makeWidget'),lock);
 const drawn=[];
 Object.assign(lock,{subject:x=>x,Rect:class{},Size:class{},Point:class{},Color:class{},
  Path:class{move(){}addLine(){}},Font:{boldSystemFont(){}},
  DrawContext:class{setLineWidth(){}setStrokeColor(){}strokeEllipse(){}addPath(){}strokePath(){drawn.push("arc")}setTextAlignedCenter(){}setTextColor(){}setFont(){}drawTextInRect(value){drawn.push(value)}getImage(){return {}}}});
 lock.ListWidget.prototype.addImage=()=>({centerAlignImage(){}});
 for(const [family,lines] of [['accessoryCircular',[]],['accessoryInline',['9C — / 9B —']]]){
  lock.family=family;const widget=vm.runInContext('lockWidget(new Date(),family)',lock);
  assert.deepEqual(widget.lines,lines);assert.equal(widget.url,'tomorrow');
 }
 assert.deepEqual(drawn,['1','ДЗ']);
 Object.assign(lock,{
  PLACES:{krasta:{name:'A',toward:'B',key:'krasta'}},
  row:w=>w,col:w=>w,
  nextTrams:()=>[{route:'7',live:true,at:1},{route:'14',live:false,at:2}],
  arrivalLabel:at=>at===1?'08:10':'08:15'
 });
 const tram=vm.runInContext('lockWidget(new Date(),"accessoryRectangular")',lock);
 assert.deepEqual(tram.lines,['A → B','№7','08:10','№14*','08:15']);
 assert.equal(tram.url,'locktram');
 lock.nextDayPlan=()=>({rows:[{}],pending:[],exams:[],title:'На завтра'});
 drawn.length=0;vm.runInContext('lockWidget(new Date(),"accessoryCircular")',lock);
 assert.deepEqual(drawn,['arc','0','ДЗ']);
 lock.HW.status='AUTH';lock.nextDayPlan=()=>({rows:[],pending:[],exams:[],title:'На завтра'});
 lock.minutes=(now,end)=>Math.ceil((end-now)/60000);
 lock.lessonState=(now,cls)=>cls==='9c'?{current:{subj:'Math',end:+now+61000}}:{kind:'break',next:{subj:'Sports'}};
 assert.deepEqual(vm.runInContext('lockWidget(new Date(),"accessoryInline")',lock).lines,['9C Mat2′ / 9B →Spo']);
 lock.lessonState=(now,cls)=>({current:{subj:cls==='9c'?'Angļu valoda':'Matemātika',end:+now+29*60000}});
 assert.deepEqual(vm.runInContext('lockWidget(new Date(),"accessoryInline")',lock).lines,['9C Ang / 9B Mat 29′']);
 console.log('Synthetic diary checks passed');
})().catch(err=>{console.error(err);process.exitCode=1;});
