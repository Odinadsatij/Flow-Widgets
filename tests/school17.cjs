const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('School_Flow.js','utf8').replace('await main();','');
const env = vm.createContext({Date, Intl, FLOW_PROFILE:{
 bells:[[1,'09:00','09:40']], overrides:[], schedule:{3:{'9c':[{subj:'Math'}]}},
 places:{krasta:{key:'krasta'}}, trams:{krasta:{wd:'470:7',we:'470:7'}}
}});
vm.runInContext(source, env);
const run = code => vm.runInContext(code,env);
const lesson={kind:'now',current:{start:10,end:20}};
const pause={kind:'break',next:{start:25}};
for(const [a,b,expected] of [[lesson,lesson,true],[pause,pause,true],[lesson,pause,false],
 [lesson,{kind:'now',current:{start:10,end:21}},false],[pause,{kind:'break',next:{start:26}},false]]){
 Object.assign(env,{a,b});
 assert.equal(run('sharedBell(a,b)'),expected);
}
assert.equal(run('JSON.stringify(sharedBreaks([{end:10},{start:20}],[{end:12},{start:25}]))'),'[[12,20]]');
assert.equal(run('sharedBreaks([{end:10},{start:20}],[{end:20},{start:25}]).length'),0);
assert.deepEqual(JSON.parse(run('JSON.stringify(diaryGrades([{date:"2026-12-09",lessons:[{classJournalName:"Math",evaluations:[{value:"8"},{value:"nv"},{value:10}]}]}]))')).map(g=>g.value),[8,10]);
run('USER={}; HW={gradeWeeks:{week:[{subject:"Math",value:8},{subject:"Math",value:9}]}}');
for(const [time,count] of [['08:59',1],['09:20',1],['09:40',0]]){
 assert.equal(run(`lessonState(new Date("2026-12-09T${time}:00Z"),"9c").remaining`),count);
}
assert.match(run('gradesPanel()'),/8.50 · ориентир 9/);
assert.match(run('morningPlan(new Date(0),{code:61},[{at:30*MIN,route:"7"}],{start:new Date(60*MIN)})'),/00:17/);
assert.match(run('morningPlan(new Date(0),null,[],{start:new Date(60*MIN)})'),/нет/);
run('HW={homework:[]}; readLocal=()=>({}); getWeather=async()=>null; getTransit=async()=>({rows:[]}); ekStatus=()=>"offline"; presentDetails=async(t,s,body)=>{globalThis.rendered=body}');
(async()=>{
 await run('flowDashboard(new Date("2026-12-09T08:30:00Z"))');
 const html=env.rendered;
 for(const label of ['Live Timeline','Smart Morning','Arina Flow','Оценки','Контрольные','data-start'])assert.ok(html.includes(label),label);
 for(const [,script] of html.matchAll(/<script>([\s\S]*?)<\/script>/g))new vm.Script(script);
 await run('classDetails("9b",new Date("2026-12-09T08:30:00Z"))');
 const diary=env.rendered;
 assert.match(diary,/class="diary" data-class="9b"/);
 assert.equal((diary.match(/<button data-day="/g)||[]).length,21);
 for(const cls of ['9b','9c'])assert.equal((diary.match(new RegExp('data-diaryclass="'+cls+'"','g'))||[]).length,21);
 assert.match(diary,/let day=9;/);
 for(const label of ['7–13 декабря','Сегодня','Предыдущая неделя','Следующая неделя','data-from=','data-to='])assert.ok(diary.includes(label),label);
 for(const [,script] of diary.matchAll(/<script>([\s\S]*?)<\/script>/g))new vm.Script(script);
 console.log('School Flow 17 checks passed');
})().catch(err=>{console.error(err);process.exitCode=1;});
