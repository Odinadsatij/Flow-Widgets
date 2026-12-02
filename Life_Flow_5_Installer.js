// Life Flow 5 beta installer — run once in a NEW Scriptable script.
// Copies a compatible existing Life Flow installer locally; never sends its profile anywhere.
const BETA_NAME='Life Flow 5 Beta.js';
const OLD_BASE='https://raw.githubusercontent.com/Odinadsatij/Flow-Widgets/main/';
const NEW_BASE='https://raw.githubusercontent.com/Odinadsatij/Flow-Widgets/life-flow-5-beta/';
function betaCopy(src){
 if(typeof src!=='string'||!src.includes('const PRIVATE_PROFILE=')||!src.includes('flowRun("life"')&&!src.includes("flowRun('life'"))throw Error('Это не установщик Life Flow.');
 if(src.split(OLD_BASE).length!==2||src.split("'flow_update_'+id+'_v1.json'").length!==2)throw Error('Неизвестный формат установщика. Исходный файл не изменён.');
 const code=src.replace(OLD_BASE,NEW_BASE).replace("'flow_update_'+id+'_v1.json'","'flow_update_beta5_'+id+'_v1.json'");
 new (Object.getPrototypeOf(async function(){}).constructor)(code);return code;
}
async function message(title,body){const a=new Alert();a.title=title;a.message=body;a.addAction('OK');await a.presentAlert();}
async function installBeta(){
 const options=[];for(const cloud of [true,false]){try{const fm=cloud?FileManager.iCloud():FileManager.local(),dir=fm.documentsDirectory();for(const name of fm.listContents(dir)){if(!/life.*flow.*\.js$/i.test(name)||/beta|install/i.test(name))continue;const path=fm.joinPath(dir,name);if(!fm.isDirectory(path))options.push({fm,dir,path,name,cloud});}}catch(_){}}
 if(!options.length){await message('Не найден Life Flow','Сначала установи стабильный Life Flow через прежний установщик.');return;}
 const a=new Alert();a.title='Установить Life Flow 5 Beta';a.message='Выбери существующий скрипт Life Flow. Будет создана отдельная копия, личный профиль останется на iPhone.';options.forEach(o=>a.addAction(o.name+(o.cloud?' · iCloud':' · Local')));a.addCancelAction('Отмена');const i=await a.presentSheet();if(i<0||i>=options.length)return;
 const o=options[i],target=o.fm.joinPath(o.dir,BETA_NAME);if(o.fm.fileExists(target)){await message('Beta уже существует','Открой Life Flow 5 Beta в Scriptable. Файл не перезаписан.');return;}
 try{
  if(o.cloud&&!o.fm.isFileDownloaded(o.path))await o.fm.downloadFileFromiCloud(o.path);
  const code=betaCopy(o.fm.readString(o.path));
  // Seed the separate updater cache with the known stable state, if available.
  try{const fm=FileManager.local(),dir=fm.documentsDirectory(),old=fm.joinPath(dir,'flow_update_life_v1.json'),next=fm.joinPath(dir,'flow_update_beta5_life_v1.json');if(fm.fileExists(old)&&!fm.fileExists(next)){const state=JSON.parse(fm.readString(old));state.checked=0;state.hold='';state.previous=null;fm.writeString(next,JSON.stringify(state));}}catch(_){}
  o.fm.writeString(target,code);
  await message('Life Flow 5 Beta создан','Вернись к списку скриптов, запусти Life Flow 5 Beta с интернетом. Добавь отдельный виджет Scriptable с этим скриптом. Стабильный скрипт и его кэш обновлений не изменены.');
 }catch(e){await message('Не удалось создать копию',String(e?.message||e).slice(0,180));}
}
await installBeta();
Script.complete();
