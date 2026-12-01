import {traditionalAuditText} from "./traditional-audit-text.js";
import {shuffle} from "./random-order.js";
import {buildOriginalTests,sourceTestView,pickSourceTestQuestion,recordSourceTestAnswer,enterSourceTest,adjacentSourceTests} from "./original-test-practice.js?v=20261201-reenter-tests";
import {GROUP_SIZES,studyProgressView,setStudyGroupSize,usesStudyProgress,recordModeStudyCompletion} from "./study-progress.js?v=20261129-isolated-progress";
import {createPracticeToolbar} from "./practice-toolbar.js?v=20261129-zh-hant";
import {additionalQuestions,appendAdditionalQuestions} from "../data/additional-questions.js";
import {pickScheduled,cooldownRequired} from "./scheduler.js?v=20261119-percentage-mix";
import {applyTextFixes} from "./quality-fixes.js?v=20261129-zh-hant";
import {createVoiceReader,normalizeVoiceSettings} from "./voice-reader.js?v=20261202-voice-pauses";
import {createVoiceSettings} from "./voice-settings.js?v=20261202-voice-pauses";
import {autoNextIsEnabled,shouldAutoAdvance} from "./auto-next.js";
import {ensureHistory,appendHistory,updateHistoryResult,saveHistoryNote,previousHistoryIndex,nextHistoryIndex,canGoBack} from "./history.js";
import {isSavedForReview,isQueuedForReview,toggleSavedForReview} from "./review-bookmarks.js?v=20261119-review-batch";
import {DEFAULT_NORMAL_PERCENT,normalizeNormalPercent,reviewPercent} from "./review-mix.js";
import {renderAuditDashboard} from "./audit-dashboard.js?v=20261129-zh-hant";
const KEY="life-uk-practice-v1";

function validate(input){
 const raw=Array.isArray(input)?input:input?.questions;
 if(!Array.isArray(raw)||raw.length>10000)throw Error("題庫需要 questions 數組（最多一萬題）");
 const ids=new Set();
 return {version:String(input?.version||"manual"),questions:raw.map((q,i)=>{
  if(!q||typeof q!=="object")throw Error("第 "+(i+1)+" 題資料無效");
  const id=String(q.id||"").trim(),question=String(q.question||"").trim(),options=q.options,correctAnswers=q.correctAnswers;
  if(!id||ids.has(id)||!question||question.length>2000)throw Error("題號或題目無效，或重複");ids.add(id);
  if(!Array.isArray(options)||options.length<2||options.length>8||options.some(x=>typeof x!=="string"||!x.trim()))throw Error(id+"：選項應有2至8個字串");
  if(new Set(options).size!==options.length||!Array.isArray(correctAnswers)||!correctAnswers.length||new Set(correctAnswers).size!==correctAnswers.length||correctAnswers.some(x=>!options.includes(x)))throw Error(id+"：答案不在選項內，或答案/選項重複");
  return {id,question,options,correctAnswers,explanation:String(q.explanation||""),category:String(q.category||"綜合"),sourceScreenshot:Number(q.sourceScreenshot)||null};
 })};
}
let EMPTY=validate(window.LIFE_UK_QUESTIONS||{questions:[]});
async function inflateB64(source){
  const bytes=Uint8Array.from(atob(source),c=>c.charCodeAt(0));
  return JSON.parse(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).text());
}
if(window.LIFE_UK_PACKED){
  try{
    const packed=await inflateB64(window.LIFE_UK_PACKED);
    const manual=new Map((window.LIFE_UK_QUESTIONS?.questions||[]).map(q=>[q.id,q]));
    const normalized=packed.map(([n,q,options,indices,explanation])=>{
      const id="zip-"+n, correction=manual.get(id);
      const generated={id,question:q.replace(/\s*\(0\)/g,"").replace(/\s+[»©]\s*/g," ").replace(/\s+/g," ").trim(),options,
        correctAnswers:indices.map(i=>options[i]),explanation:explanation||"",category:"使用者 ZIP 截圖題",sourceScreenshot:n};
      return correction?{...generated,question:correction.question,options:correction.options,correctAnswers:correction.correctAnswers}:generated;
    });
    const bankMap=new Map(normalized.map(q=>[q.id,q]));
    // 原始壓縮包多含 #198；其題幹、選項、答案與 #196 完全重複。
    bankMap.delete("zip-198");
    // Delta comes from a second screenshot extraction, plus manual side-by-side corrections.
    const response=await fetch("./data/recheck-2026-11-15.b64");
    if(!response.ok)throw Error("核對題庫檔案讀取失敗：HTTP "+response.status);
    const revisions=await inflateB64((await response.text()).trim());
    if(!Array.isArray(revisions))throw Error("核對題庫格式無效");
    for(const row of revisions){
      const [n,newQ,newOptions,newIndices,newExplanation]=row;
      const id="zip-"+n,old=bankMap.get(id);
      if(!old&&!newQ)throw Error("新增題目缺少題幹："+id);
      const options=newOptions??old?.options;
      const oldIndices=old?.correctAnswers.map(answer=>old.options.indexOf(answer))||[];
      const indices=newIndices??oldIndices;
      bankMap.set(id,{id,question:newQ??old.question,options,correctAnswers:indices.map(i=>options[i]),
        explanation:newExplanation===null?(old?.explanation||""):newExplanation,
        category:"使用者 ZIP 截圖題",sourceScreenshot:n});
    }
    applyTextFixes(bankMap,window.LIFE_UK_TEXT_FIXES);
    appendAdditionalQuestions(bankMap,additionalQuestions);
    EMPTY=validate({version:"zip-spelling-audited-2026-11-15",questions:[...bankMap.values()]});
    window.LIFE_UK_LOADED_COUNT=EMPTY.questions.length;
  }catch(err){console.error("ZIP 題庫載入錯誤",err);window.LIFE_UK_IMPORT_ERROR=String(err);}
}
const originalTests=buildOriginalTests(EMPTY.questions);
const blank=()=>({selected:"default",custom:null,byBank:{},autoNextEnabled:true,normalPercentage:DEFAULT_NORMAL_PERCENT,activeSourceTest:null,voiceSettings:{voiceId:"",rate:0.9}});
const fresh=()=>({attempts:0,correct:0,review:{},recent:[],lastSeen:{},history:[],historySeq:0,notes:{}});
let data=blank();
try{const raw=JSON.parse(localStorage.getItem(KEY)||"null");if(raw&&typeof raw==="object"&&raw.byBank&&typeof raw.byBank==="object"){data={...blank(),...raw};if(data.custom)data.custom=validate(data.custom);if(!["default","custom"].includes(data.selected)||data.selected==="custom"&&!data.custom)data.selected="default";}}catch{data=blank();}
let page="practice",mode="all",question=null,lastId=null,selected=new Set(),feedback=null,timer=null,toastTimer=null,historyIndex=null,currentRecordSeq=null,currentWasRedo=false;
const $=id=>document.getElementById(id);
const voice=createVoiceReader({
  synthesis:window.speechSynthesis,
  Utterance:window.SpeechSynthesisUtterance,
  getSettings:()=>data.voiceSettings,
  onStatus(status){
    const label=$("voice-status");
    if(label)label.textContent=({
      speaking:"正在朗讀英語…",
      stopped:"已停止朗讀",
      ended:"朗讀完成",
      error:"語音播放失敗，可以換一個瀏覽器試試"
    })[status]||"";
    if(status==="error")notify("語音播放失敗：請檢查瀏覽器語音或系統音量。");
  }
});
const bank=()=>data.selected==="custom"&&data.custom?data.custom:EMPTY;
function p(){const t=data.byBank[data.selected];if(!t||!Number.isFinite(t.attempts)||!t.review||typeof t.review!=="object")data.byBank[data.selected]=fresh();const pr=data.byBank[data.selected];if(!pr.lastSeen)pr.lastSeen={};ensureHistory(pr);return pr;}
function persist(){try{localStorage.setItem(KEY,JSON.stringify(data));}catch{notify("本機儲存空間不足，請匯出備份");}}
function notify(t){$("toast").textContent=traditionalAuditText(t);$("toast").classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>$("toast").classList.remove("show"),3000);}
function e(tag,cls="",value=""){const n=document.createElement(tag);if(cls)n.className=cls;if(value)n.textContent=value;return n;}
function button(label,cls,fn){const b=e("button",cls,label);b.type="button";b.addEventListener("click",fn);return b;}
function pending(){const ids=new Set(bank().questions.map(q=>q.id));return Object.keys(p().review).filter(id=>ids.has(id)&&isQueuedForReview(p().review[id]));}
function cancel(){clearTimeout(timer);timer=null;voice.stop();}
function syncAutoNextControl(){
 const active=autoNextIsEnabled(data.autoNextEnabled);
 const control=$("auto-next-toggle"),state=$("auto-next-state"),hint=$("auto-next-hint");
 if(control)control.checked=active;
 if(state)state.textContent=active?"開啟":"關閉";
 if(hint)hint.textContent=active?"答對後自動進入下一題；點擊朗讀可以暫停自動換題。":"自動換題已關閉，準備好後點擊「下一道隨機題」。";
}
function scheduleAutoNext(){
 clearTimeout(timer);timer=null;
 const canAdvance=()=>shouldAutoAdvance({
  enabled:data.autoNextEnabled,
  isCorrect:feedback==="yes",
  inPractice:page==="practice"&&historyIndex===null,
  isSpeaking:voice.isPlaying()
 });
 if(!canAdvance())return;
 timer=setTimeout(()=>{
  timer=null;
  if(!canAdvance())return;
  if(mode==="review"&&!pending().length){question=null;changePage("review");notify("錯題佇列已完成");}
  else next();
 },voice.supported?5000:1250);
}
function changePage(v){if(!["practice","review","library","about","audit"].includes(v))return;if(v!=="practice")cancel();page=v;$("support-panel").classList.toggle("hidden",v!=="practice");for(const id of ["practice","review","library","about","audit"]){$("page-"+id).classList.toggle("hidden",id!==page);const b=document.querySelector('[data-page="'+id+'"]');b.classList.toggle("active",id===page);}const names={practice:"隨機練習",review:"錯題與收藏",library:"題庫與備份",audit:"題庫審核紀錄",about:"網站說明"};$("page-name").textContent=names[v];draw();}
function stats(){const pr=p();$("stat-total").textContent=pr.attempts;$("stat-rate").textContent=pr.attempts?Math.round(pr.correct/pr.attempts*100)+"%":"—";$("stat-review").textContent=pending().length;$("nav-review").textContent=pending().length;$("bank-status").textContent=data.selected==="custom"?"自訂題庫":EMPTY.questions.length?"ZIP 截圖題庫":"題庫載入失敗";}
function empty(title,desc,action,fn){const box=e("div","empty");box.append(e("div","symbol","✦"),e("h3","",title),e("p","",desc),button(action,"primary",fn));return box;}
function choose(v){cancel();data.selected=v;data.activeSourceTest=null;mode="all";question=null;lastId=null;feedback=null;historyIndex=null;currentRecordSeq=null;selected.clear();persist();draw();notify("已切換題庫");}
function activeSourceTest(){return data.selected==="default"&&mode==="sourceTest"?originalTests.find(t=>t.available&&t.number===Number(data.activeSourceTest)):null;}
function pick(){const test=activeSourceTest();if(test)return pickSourceTestQuestion(p(),test,question?.sourceTest===test.number?question.id:null);return pickScheduled(bank().questions,p(),{reviewMode:mode==="review",lastId,percentage:DEFAULT_NORMAL_PERCENT,normalPercentage:normalizeNormalPercent(data.normalPercentage)});}
function next(){
 cancel();historyIndex=null;currentRecordSeq=null;selected.clear();feedback=null;
 const q=pick();question=q?{...q,display:shuffle(q.options)}:null;
 currentWasRedo=Boolean(q&&mode==="all"&&isQueuedForReview(p().review[q.id]));
 if(question)lastId=question.id;
 if(activeSourceTest())persist();
 draw();
}
function start(m="all"){if(!bank().questions.length){changePage("library");notify("題庫暫時無法載入");return;}if(m==="review"&&!pending().length){changePage("review");notify("暫無待複習的題");return;}mode=m;data.activeSourceTest=null;historyIndex=null;persist();next();changePage("practice");}
function correct(){if(historyIndex!==null||!question||feedback||selected.size!==question.correctAnswers.length)return;voice.stop();const wanted=new Set(question.correctAnswers);const ok=selected.size===wanted.size&&[...selected].every(x=>wanted.has(x));const pr=p();const milestone=recordModeStudyCompletion(mode,pr,bank().questions,question.id);pr.attempts++;pr.lastSeen[question.id]=pr.attempts;if(ok)pr.correct++;const old=pr.review[question.id]||{pending:false,wrong:0,wins:0,due:0,note:"",unsure:false};if(!ok)pr.review[question.id]={...old,pending:true,wrong:old.wrong+1,wins:0,due:old.due??0,lastPassTurn:null};else if(old.pending){const wins=old.wins+1;pr.review[question.id]={...old,pending:wins<2,wins,due:old.due??0,unsure:wins<2&&old.unsure,lastPassTurn:wins>=2?pr.attempts:null};}else pr.review[question.id]={...old,pending:false,lastPassTurn:pr.attempts,due:old.due};pr.recent=[...pr.recent,question.id].slice(-8);
feedback=ok?"yes":"no";
const test=activeSourceTest();if(test)recordSourceTestAnswer(pr,test,question.id,feedback);
const row=appendHistory(pr,question,{selected:[...selected],result:feedback,mode,note:pr.notes[question.id]??pr.review[question.id]?.note??""});
currentRecordSeq=row.seq;
persist();draw();announceStudyMilestone(milestone);if(ok)scheduleAutoNext();}
function unsure(){if(historyIndex!==null||!question)return;voice.stop();const pr=p(),milestone=!feedback?recordModeStudyCompletion(mode,pr,bank().questions,question.id):null,old=pr.review[question.id]||{pending:false,wrong:0,wins:0,due:0,note:"",unsure:false};pr.review[question.id]={...old,pending:true,unsure:true,wins:0,lastPassTurn:null,due:old.due??0,note:String($("note")?.value||old.note||"").slice(0,800)};pr.lastSeen[question.id]=pr.attempts;
pr.notes[question.id]=String($("note")?.value??pr.notes[question.id]??old.note??"").slice(0,800);
if(!feedback){
  feedback="unsure";
 const test=activeSourceTest();if(test)recordSourceTestAnswer(pr,test,question.id,feedback);
 currentRecordSeq=appendHistory(pr,question,{selected:[...selected],result:"unsure",mode,note:pr.notes[question.id]}).seq;
}else if(currentRecordSeq!==null){
 updateHistoryResult(pr,currentRecordSeq,"unsure");
 saveHistoryNote(pr,currentRecordSeq,pr.notes[question.id]);
}
persist();draw();announceStudyMilestone(milestone,"已加入錯題佇列");}
function announceStudyMilestone(milestone,fallback=""){
 const messages=[];
 if(milestone?.groupFinished)messages.push("本組完成，已開始下一組");
 if(milestone?.roundFinished)messages.push("全題庫本輪完成，已開始下一輪");
 if(fallback)messages.push(fallback);
 if(messages.length)notify(messages.join(" · "));
}
function saveCurrentNote(note){
 if(!question)return;
 const pr=p(),value=String(note||"").slice(0,800);
 pr.notes[question.id]=value;
 if(pr.review[question.id])pr.review[question.id].note=value;
 if(currentRecordSeq!==null)saveHistoryNote(pr,currentRecordSeq,value);
 persist();
}
function memo(){if(!question)return;saveCurrentNote($("note")?.value||"");notify("筆記已儲存在這個瀏覽器");}
function toggleQuestionSave(id){
 const pr=p(),saved=toggleSavedForReview(pr,id);
 // 收藏後先給使用者時間閱讀說明，不要被已經安排的自動跳題打斷。
 if(timer){clearTimeout(timer);timer=null;}
 persist();draw();
 const hint=$("auto-next-hint");
 if(hint&&feedback==="yes")hint.textContent="手動收藏狀態已更新；自動換題已暫停，可以閱讀解釋後再繼續。";
 notify(saved?"★ 已收藏：稍後會像錯題一樣加入隨機複習":"已取消收藏；如果原來答錯，仍會保留錯題複習");
}
// 「下一道隨機題」在朗讀控制行始終可用，未作答時只跳過，不計為答錯。
function nextFromControls(){
 if(historyIndex!==null){forwardHistory();return;}
 if(mode==="review"&&!pending().length){cancel();question=null;changePage("review");}
 else next();
}
function openHistory(index){
 const rows=ensureHistory(p());
 if(!Number.isInteger(index)||index<0||index>=rows.length)return;
 cancel();historyIndex=index;draw();
}
function goPrevious(){
 const index=previousHistoryIndex(p(),historyIndex,currentRecordSeq);
 if(index!==null)openHistory(index);
}
function forwardHistory(){
 if(historyIndex===null)return;
 const target=nextHistoryIndex(p(),historyIndex,currentRecordSeq);
 if(target===null)exitHistory();else openHistory(target);
}
function exitHistory(){cancel();historyIndex=null;draw();}
function historyResultLabel(row){
 if(row.result==="yes")return "✓ 答對";
 if(row.result==="no")return "✕ 答錯";
 return "？ 標記不懂";
}
function drawHistoryStrip(root){
 const records=ensureHistory(p());
 if(!records.length)return;
 const strip=e("div","history-strip");
 const head=e("div","history-strip-label","最近五次作答 · 點擊查看你的選擇和筆記");
 strip.append(head);
 if(historyIndex!==null)strip.append(button("回到當前練習","linkbutton",exitHistory));
 const pills=e("div","history-pills");
 records.forEach((row,index)=>{
  const label=(isSavedForReview(p().review[row.id])?"★ ":"")+(row.sourceScreenshot?"#"+row.sourceScreenshot:row.id)+" · "+historyResultLabel(row);
  const b=button(label,"history-pill",()=>openHistory(index));
  if(index===historyIndex||historyIndex===null&&row.seq===currentRecordSeq)b.classList.add("current");
  b.title=row.question;
  pills.append(b);
 });
 strip.append(pills);
 root.append(strip);
}
function drawHistory(root,record){
 root.append(e("p","hint","以下顯示你當時實際選擇的答案與原來的選項順序。歷史回看不會再次計入答題次數。"));
 const answers=e("div","answers");
 record.display.forEach((answer,i)=>{
  const b=e("div","answer history-answer");
  const chosen=record.selected.includes(answer),isRight=record.correctAnswers.includes(answer);
  if(isRight)b.classList.add("good");
  else if(chosen)b.classList.add("bad");
  else b.classList.add("history-neutral");
  b.append(e("span","letter",String.fromCharCode(65+i)),e("span","",answer));
  if(chosen)b.append(e("span","history-answer-mark","你當時選了這個"));
  if(isRight)b.append(e("span","history-answer-mark","正確答案"));
  answers.append(b);
 });
 root.append(answers);
 const result=e("div","result"+(record.result==="yes"?"":" wrong"));
 result.append(e("b","",historyResultLabel(record)),
   e("p","","你當時選擇："+(record.selected.length?record.selected.join("、"):"未選擇（標記不懂）")),
   e("p","","正確答案："+record.correctAnswers.join("、")),
   e("p","",record.explanation||"這道題暫時沒有經過核實的解釋。"));
 const noteHeading=e("label","history-note-heading","你的學習筆記（可以編輯，自動儲存在本機）");
 const textArea=e("textarea","note");
 textArea.id="history-note";textArea.maxLength=800;
 textArea.placeholder="紀錄當時不理解的內容";
 textArea.value=record.note||"";
 noteHeading.htmlFor=textArea.id;
 textArea.addEventListener("input",()=>{
  const updated=saveHistoryNote(p(),record.seq,textArea.value);
  if(updated&&record.seq===currentRecordSeq){
   const pr=p(),val=updated.note;
   pr.notes[record.id]=val;
   if(pr.review[record.id])pr.review[record.id].note=val;
  }
  persist();
 });
 result.append(noteHeading,textArea);
 const actions=e("div","group");
 const playAnswer=button("🔊 朗讀答案與解釋","secondary",()=>{
  if(!voice.playAnswer(record))notify("此瀏覽器不支援語音朗讀。");
 });
 playAnswer.disabled=!voice.supported;
 actions.append(playAnswer,button("儲存筆記","linkbutton",()=>{
  saveHistoryNote(p(),record.seq,textArea.value);persist();notify("歷史筆記已儲存");
 }));
 result.append(actions);root.append(result);
 drawHistoryStrip(root);
}

let practiceFrame=null;
window.speechSynthesis?.addEventListener?.("voiceschanged",()=>practiceFrame?.voiceSettings.update());
function ensurePracticeFrame(root){
 if(practiceFrame&&practiceFrame.root===root&&root.contains(practiceFrame.header))return practiceFrame;
 const header=e("div","practice-question-header");
 const top=e("div","group practice-question-meta");
 const label=e("span","label"),meta=e("span","meta"),heading=e("h3","question");
 top.append(label,meta);
 const progressLine=e("div","study-progress-line");
 const roundText=e("span","study-progress-round"),groupText=e("strong","study-progress-group");
 const groupLabel=e("label","study-progress-size","每組");
 const groupSize=e("select","study-group-size");
 groupSize.setAttribute("aria-label","每組練習題數");
 for(const size of GROUP_SIZES){const opt=e("option","",size+" 道");opt.value=String(size);groupSize.append(opt);}
 groupLabel.append(groupSize);
 groupSize.addEventListener("change",()=>{
  if(!usesStudyProgress(mode))return;
  const view=setStudyGroupSize(p(),bank().questions,groupSize.value);
  persist();updateStudyProgress(practiceFrame,view);
 });
 progressLine.append(roundText,groupText,groupLabel);
 header.append(top,progressLine,heading);
 const toolbar=createPracticeToolbar({
  document,
  onSpeak:record=>{if(timer){clearTimeout(timer);timer=null;}if(!voice.playQuestion(record))notify("此瀏覽器暫不支援語音朗讀，請使用 Chrome、Edge 或 Safari。");},
  onStop:()=>voice.stop(),
  onPrevious:goPrevious,
  onSave:id=>toggleQuestionSave(id),
  onNext:nextFromControls
 });
 const voiceSettings=createVoiceSettings({
  document,reader:voice,synthesis:window.speechSynthesis,getSettings:()=>data.voiceSettings,
  onChange:value=>{data.voiceSettings=normalizeVoiceSettings(value);persist();},
  onPreview:()=>{cancel();voice.playSample();}
 });
 const mix=e("div","practice-mix-slot"),body=e("div","practice-question-body");
 root.replaceChildren(header,toolbar.element,voiceSettings.element,mix,body);
 practiceFrame={root,header,label,meta,heading,toolbar,voiceSettings,mix,body,progressLine,roundText,groupText,groupSize};
 return practiceFrame;
}
function updateStudyProgress(frame,view){
 frame.roundText.textContent="第 "+view.round+" 輪 · "+view.roundDone+" / "+view.roundTotal+" 題";
 frame.groupText.textContent="第 "+view.group+" 組 · "+view.groupDone+" / "+view.groupSize;
 frame.groupSize.value=String(view.groupSize);
}
function drawPracticeMix(root){
 root.replaceChildren();
 if(mode!=="all")return;
 {
 const normal=normalizeNormalPercent(data.normalPercentage),redo=reviewPercent(normal);
 const panel=e("div","practice-mix");
 const header=e("div","practice-mix-heading");
 const label=e("span","",currentWasRedo?"🔁 本題是隨機選出的錯題／收藏題":"每按一次「下一道隨機題」都重新隨機抽取");
 const value=e("strong","practice-mix-value","普通題 "+normal+"% · 複習題 "+redo+"%");
 header.append(label,value);
 const range=e("input","practice-mix-range");
 range.id="practice-mix-percentage";range.type="range";range.min="0";range.max="100";range.step="5";range.value=String(normal);
 range.setAttribute("aria-label","下一題出現普通題的百分比");
 const hint=e("p","muted practice-mix-hint",pending().length
  ?"可直接調整比例；下一次手動換題或自動換題時生效。"
  :"當前沒有錯題或收藏題，暫時只會顯示普通題；收藏或答錯後按所設比例隨機複習。");
 range.addEventListener("input",event=>{
   const nextNormal=normalizeNormalPercent(event.target.value);
   data.normalPercentage=nextNormal;
   persist();
   value.textContent="普通題 "+nextNormal+"% · 複習題 "+reviewPercent(nextNormal)+"%";
 });
 panel.append(header,range,hint);
 root.append(panel);
 }
}

function syncSourceTestControls(){
 const select=$("source-test-select"),label=$("practice-title"),test=activeSourceTest();
 select.disabled=data.selected!=="default"||!originalTests.some(t=>t.available);
 select.value=test?String(test.number):"";
 label.textContent=test?"原始套題練習 · Test "+test.number:"隨機練習";
 $("new-question").textContent=test?(!question&&sourceTestView(p(),test).complete?"開始新一輪 →":"下一題 →"):"⤨ 隨機換題";
 if(page==="practice")$("page-name").textContent=test?"原始套題練習":"隨機練習";
}
function selectSourceTest(value){
 cancel();const test=data.selected==="default"&&originalTests.find(t=>t.available&&String(t.number)===String(value));
 mode=test?"sourceTest":"all";data.activeSourceTest=test?test.number:null;
 if(test)enterSourceTest(p(),test);
 question=null;historyIndex=null;currentRecordSeq=null;lastId=null;feedback=null;selected.clear();persist();next();changePage("practice");
}
function drawSourceTestSummary(root,test){
 const view=sourceTestView(p(),test);
 const summary=e("div","source-test-summary");
 summary.append(e("h3","","Test "+test.number+" · 本套已完成"),e("p","","答對 "+view.correct+" / "+view.total+" 道 · 答錯 "+view.wrong+" · 不懂 "+view.unsure),e("p","muted","已完成 "+view.completedRuns+" 次，錯題、收藏和累計學習紀錄繼續保留。"));
 const {previous,next:following}=adjacentSourceTests(originalTests,test.number);
 const actions=e("div","group source-test-navigation");
 const previousButton=button(previous?"← 上一套 · Test "+previous.number:"← 上一套","secondary",()=>{if(previous)selectSourceTest(previous.number);});
 const nextButton=button(following?"下一套 · Test "+following.number+" →":"下一套 →","primary",()=>{if(following)selectSourceTest(following.number);});
 previousButton.disabled=!previous;nextButton.disabled=!following;
 actions.append(previousButton,nextButton,button("再練一次","secondary",()=>selectSourceTest(test.number)),button("返回隨機練習","secondary",()=>selectSourceTest("")));
 summary.append(actions);root.append(summary);
}
function drawQuiz(){
 const quiz=$("quiz"),test=activeSourceTest();
 syncSourceTestControls();
 if(test&&!question&&sourceTestView(p(),test).complete){practiceFrame=null;quiz.replaceChildren();drawSourceTestSummary(quiz,test);return;}
 if(!bank().questions.length||!question){
  practiceFrame=null;quiz.replaceChildren();
  if(!bank().questions.length)quiz.append(empty("題庫暫時無法載入","請重新整理頁面；如果仍有問題，可以在 GitHub 報告題庫載入錯誤。","重新整理頁面",()=>location.reload()));
  else quiz.append(empty("準備開始練習了嗎？","題目和答案位置每次都會隨機變化。答錯或不懂的題目會進入複習佇列。","開始隨機練習",()=>next()));
  return;
 }
 const records=ensureHistory(p());
 let record=historyIndex===null?null:records[historyIndex];
 if(historyIndex!==null&&!record)historyIndex=null;
 const shown=record||question,frame=ensurePracticeFrame(quiz);
 frame.label.textContent=record?"歷史作答 · "+(historyIndex+1)+" / "+records.length:test?"Test "+test.number+" · 原始套題":mode==="review"?"複習 · 收藏與錯題":"隨機練習";
 frame.meta.textContent=(shown.sourceTest?"Test "+shown.sourceTest+" · 第 "+shown.sourceQuestion+" 題 · ":"")+"截圖 #"+(shown.sourceScreenshot||"—")+" · 累計答題 "+p().attempts+" 次"+(record?" · 唯讀":"");
 const pr=p(),firstProgress=!pr.studyProgress;
 // Initialize old backups once before any new mode-specific answer can change lastSeen.
 if(firstProgress){studyProgressView(pr,bank().questions);persist();}
 frame.progressLine.hidden=!usesStudyProgress(mode);
 if(usesStudyProgress(mode))updateStudyProgress(frame,studyProgressView(pr,bank().questions));
 frame.heading.textContent=shown.question;
 frame.toolbar.update({question:shown,saved:isSavedForReview(p().review[shown.id]),canPrevious:canGoBack(p(),historyIndex,currentRecordSeq),speakingSupported:voice.supported,inHistory:Boolean(record),returnsToCurrent:Boolean(record&&nextHistoryIndex(p(),historyIndex,currentRecordSeq)===null),inSourceTest:Boolean(test)});
 frame.voiceSettings.update();
 drawPracticeMix(frame.mix);
 if(test){const v=sourceTestView(pr,test);frame.mix.append(e("div","notice","本套進度： "+v.done+" / "+v.total+" · 答對 "+v.correct+" 道。"+(v.complete?"本套已完成，點擊下一題查看成績。":"本套題目及選項均隨機排列；跳過的題會在本套後面再次出現。")));}
 const root=frame.body;root.replaceChildren();
 if(record){drawHistory(root,record);return;}
root.append(e("p","hint",question.correctAnswers.length>1?"請選擇 "+question.correctAnswers.length+" 個正確答案再提交。":"請選擇一個答案，系統將立即批改。"));const opts=e("div","answers");question.display.forEach((text,i)=>{const b=button("","answer",()=>{if(feedback)return;if(question.correctAnswers.length===1){selected=new Set([text]);correct();}else{if(selected.has(text))selected.delete(text);else if(selected.size<question.correctAnswers.length)selected.add(text);draw();}});b.disabled=Boolean(feedback);b.setAttribute("aria-pressed",String(selected.has(text)));if(selected.has(text))b.classList.add("selected");if(feedback&&question.correctAnswers.includes(text))b.classList.add("good");else if(feedback&&selected.has(text))b.classList.add("bad");b.append(e("span","letter",String.fromCharCode(65+i)),e("span","",text));opts.append(b);});root.append(opts);
if(feedback){const wrong=feedback!=="yes",f=e("div","result"+(wrong?" wrong":""));f.append(e("b","",wrong?"✕ 需要鞏固這道題":"✓ 回答正確！"),e("p","","正確答案："+question.correctAnswers.join("、")),e("p","",question.explanation||"這張截圖的說明文字尚未完成逐字核對；未添加推測性解釋。"));const ta=e("textarea");ta.id="note";ta.maxLength=800;ta.placeholder="寫下這道題的學習筆記（自動儲存）";ta.value=p().notes[question.id]??p().review[question.id]?.note??"";
ta.addEventListener("input",()=>{
  if(timer){clearTimeout(timer);timer=null;const hint=$("auto-next-hint");if(hint)hint.textContent="正在記筆記，自動換題已暫停。";}
  saveCurrentNote(ta.value);
});
f.append(ta);
if(wrong){const actions=e("div","group");actions.append(
  button("🔊 朗讀正確答案與解釋","secondary",()=>{cancel();if(!voice.playAnswer(question))notify("此瀏覽器不支援語音朗讀。");}),
  button("我不理解 · 加強複習","secondary",unsure),
  button("儲存筆記","linkbutton",memo)
);f.append(actions);}else{
  const autoHint=e("p","hint");autoHint.id="auto-next-hint";f.append(autoHint);
  const actions=e("div","group");
  actions.append(
    button("🔊 朗讀正確答案與解釋","secondary",()=>{
      cancel();
      if(!voice.playAnswer(question))notify("此瀏覽器不支援語音朗讀。");
    }),
    button("儲存筆記","linkbutton",memo)
  );
  f.append(actions);
}root.append(f);syncAutoNextControl();}
const bottom=e("div","bottom");bottom.append(e("span","muted","答錯或手動收藏的題目會再次出現，也可以進入專項複習。"));if(!feedback){const actions=e("div","group");if(question.correctAnswers.length>1){const b=button("提交答案 →","primary",correct);b.disabled=selected.size!==question.correctAnswers.length;actions.append(b);}actions.append(button("我不懂 · 顯示答案","linkbutton",unsure));bottom.append(actions);}root.append(bottom);drawHistoryStrip(root);
}
function drawReview(){
 const root=$("review-list");root.replaceChildren();
 const ids=pending(),lookup=new Map(bank().questions.map(q=>[q.id,q]));
 $("start-review").disabled=!ids.length;
 if(!ids.length){
  root.append(empty("目前沒有待複習題","答錯、標記不懂或手動收藏的題目會加入這裡。","回到練習",()=>changePage("practice")));
  return;
 }
 ids.forEach(id=>{
  const q=lookup.get(id),r=p().review[id],box=e("div","reviewcard"),left=e("div");
  const saved=isSavedForReview(r);
  const detail=(r.pending?"答錯 "+(r.wrong||0)+" 次 · 正確複習 "+(r.wins||0)+"/2 次":"手動收藏 · 等待再次練習")+(r.note?" · 有筆記":"");
  left.append(e("b","",q.question),e("p","",detail));
  const right=e("div","group");
  right.append(e("span","pill",saved?(r.pending?"★ 收藏 · 待複習":"★ 收藏複習"):(r.unsure?"不理解":"待複習")));
  if(saved)right.append(button("取消收藏","linkbutton",()=>toggleQuestionSave(id)));
  box.append(left,right);root.append(box);
 });
}
function drawLibrary(){
 const normal=normalizeNormalPercent(data.normalPercentage),redo=reviewPercent(normal);
 $("redo-cycle-summary").textContent="當前抽取比例：普通題 "+normal+"% / 錯題、不懂或收藏題 "+redo+"%。請返回「隨機練習」頁面，在題目上方用滑桿調整，下一題立即按新比例抽取。";
 $("bank-size").textContent=EMPTY.questions.length+" 道題"+(EMPTY.questions.length?"":" · 等待 ZIP");$("choose-default").classList.toggle("active",data.selected==="default");$("library-summary").textContent="當前： "+(data.selected==="custom"?"本機匯入的自訂題庫":"ZIP 截圖題庫")+"（"+bank().questions.length+" 題）";}
function draw(){stats();if(page==="practice")drawQuiz();if(page==="review")drawReview();if(page==="library")drawLibrary();if(page==="audit")renderAuditDashboard($("audit-panel"),{repo:$("page-audit").dataset.githubRepo});}
async function readFile(input){const file=input.files?.[0];input.value="";if(!file)return null;if(file.size>4000000)throw Error("檔案超過 4MB");return JSON.parse(await file.text());}
function exportFile(name,content){const blob=new Blob([JSON.stringify(content,null,2)],{type:"application/json"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
$("auto-next-toggle").addEventListener("change",event=>{
 data.autoNextEnabled=event.target.checked;
 persist();
 if(!data.autoNextEnabled){clearTimeout(timer);timer=null;}
 else if(feedback==="yes")scheduleAutoNext();
 syncAutoNextControl();
 notify(data.autoNextEnabled?"已開啟：答對後自動下一題":"已關閉：答對後手動下一題");
});
document.querySelectorAll("[data-page]").forEach(b=>b.addEventListener("click",()=>changePage(b.dataset.page)));
const sourceSelect=$("source-test-select");
for(const test of originalTests){const option=e("option","","Test "+test.number+" · "+test.entries.length+" 道"+(test.available?"":"（題庫缺失）"));option.value=String(test.number);option.disabled=!test.available;sourceSelect.append(option);}
sourceSelect.addEventListener("change",event=>selectSourceTest(event.target.value));
$("new-question").addEventListener("click",()=>{const test=activeSourceTest();if(test){if(question)nextFromControls();else selectSourceTest(test.number);return;}mode="all";data.activeSourceTest=null;persist();next();});
$("start-review").addEventListener("click",()=>start("review"));
$("refresh-audit").addEventListener("click",()=>renderAuditDashboard($("audit-panel"),{repo:$("page-audit").dataset.githubRepo}));
$("choose-default").addEventListener("click",()=>choose("default"));

$("export-progress").addEventListener("click",()=>exportFile("life-uk-progress.json",{format:"life-uk-backup-v1",data}));
$("import-bank").addEventListener("change",async event=>{try{const raw=await readFile(event.target);if(!raw)return;const b=validate(raw);if(!b.questions.length)throw Error("題庫不能為空");data.custom=b;choose("custom");$("import-status").textContent="成功匯入 "+b.questions.length+" 道題，僅此瀏覽器可用";}catch(err){$("import-status").textContent="失敗："+traditionalAuditText(err.message);}});
$("import-progress").addEventListener("change",async event=>{try{const raw=await readFile(event.target);if(!raw||raw.format!=="life-uk-backup-v1")throw Error("備份格式不相符");const val=raw.data;if(!val||!val.byBank||!["default","custom"].includes(val.selected))throw Error("備份無效");if(val.custom)val.custom=validate(val.custom);cancel();data={...blank(),...val};if(data.selected==="custom"&&!data.custom)data.selected="default";mode=data.selected==="default"&&originalTests.some(t=>t.available&&t.number===Number(data.activeSourceTest))?"sourceTest":"all";question=null;feedback=null;historyIndex=null;currentRecordSeq=null;currentWasRedo=false;persist();syncAutoNextControl();changePage("practice");if(activeSourceTest())next();notify("學習紀錄已恢復");}catch(err){notify("恢復失敗："+traditionalAuditText(err.message));}});
mode=data.selected==="default"&&originalTests.some(t=>t.available&&t.number===Number(data.activeSourceTest))?"sourceTest":"all";
syncAutoNextControl();
changePage("practice");
// 預設直接展示隨機題，不必先點擊“開始”；仍按進度及冷卻比例調度。
if(bank().questions.length)next();
