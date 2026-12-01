import test from "node:test";
import assert from "node:assert/strict";
import {questionSpeechParts,answerSpeechParts,selectEnglishVoice,createVoiceReader,englishVoices,normalizeVoiceSettings,VOICE_SAMPLE,QUESTION_PAUSES,questionSpeechPlan} from "../site/assets/voice-reader.js";

const q={
  question:"When did the Black Death come to England?",
  display:["In 1358","In 1348","In 1248","In 1414"],
  correctAnswers:["In 1348"],
  explanation:"In 1348, a disease, probably a form of plague, came to Britain."
};
test("答题前只读题目与当前随机选项，不泄露正确答案",()=>{
  const p=questionSpeechParts(q);
  assert.deepEqual(p,[
    "When did the Black Death come to England?",
    "Option A.","In 1358","Option B.","In 1348","Option C.","In 1248","Option D.","In 1414"
  ]);
  assert(!p.some(x=>x.includes("The correct answer is")));
  assert(!p.some(x=>x.includes("a disease")));
});
test("作答后朗读正确答案及完整解释",()=>{
  assert.deepEqual(answerSpeechParts(q),[
    "The correct answer is In 1348.",
    "In 1348, a disease, probably a form of plague, came to Britain."
  ]);
  assert.deepEqual(answerSpeechParts({correctAnswers:["A","B"],explanation:"Two answers."}),[
    "The correct answers are A; B.","Two answers."
  ]);
  assert.deepEqual(answerSpeechParts(null),[]);
});
test("选语音：优先 en-GB，其次可用英语声音",()=>{
  const voices=[{lang:"en-US",name:"American"},{lang:"en-GB",name:"British"},{lang:"fr-FR"}];
  assert.equal(selectEnglishVoice(voices)?.name,"British");
  assert.equal(selectEnglishVoice(voices.slice(0,1))?.name,"American");
  assert.equal(selectEnglishVoice([{lang:"fr-FR"}]),null);
});
test("按顺序阅读、停止朗读取消剩余文本",()=>{
  const utterances=[],statuses=[];
  let cancelled=0;
  class Utterance{constructor(text){this.text=text;}}
  const synthesis={
    speak(u){utterances.push(u);},
    cancel(){cancelled++;},
    getVoices(){return [{lang:"en-US"},{lang:"en-GB"}];}
  };
  const clock=manualClock();
  const reader=createVoiceReader({synthesis,Utterance,onStatus:s=>statuses.push(s),...clock.api});
  assert.equal(reader.supported,true);
  assert.equal(reader.playQuestion(q),true);
  assert.equal(utterances[0].text,q.question);
  assert.equal(utterances[0].lang,"en-GB");
  const onEnd=utterances[0].onend;
  onEnd();
  assert.equal(utterances.length,1);
  assert.equal(clock.advance(),QUESTION_PAUSES.question);
  assert.equal(utterances[1].text,"Option A.");
  utterances[1].onend();
  assert.equal(clock.advance(),QUESTION_PAUSES.label);
  assert.equal(utterances[2].text,"In 1358");
  reader.stop();
  utterances[2].onend();
  assert.equal(utterances.length,3,"停止後不能自動朗讀餘下選項");
  assert.equal(reader.isPlaying(),false);
  assert(cancelled>=2);
  assert(statuses.includes("speaking"));
});
test("开始答案朗读时会中断之前未结束的题目阅读",()=>{
  const spoken=[];
  class Utterance{constructor(text){this.text=text;}}
  const reader=createVoiceReader({synthesis:{
    speak(u){spoken.push(u);},cancel(){},getVoices(){return [];}
  },Utterance});
  reader.playQuestion(q);
  const earlier=spoken[0];
  reader.playAnswer(q);
  assert.equal(spoken.at(-1).text,"The correct answer is In 1348.");
  const before=spoken.length;
  earlier.onend();
  assert.equal(spoken.length,before);
  spoken.at(-1).onend();
  assert.equal(spoken.at(-1).text,q.explanation);
});
test("不支持浏览器语音时安全禁用",()=>{
  const reader=createVoiceReader({});
  assert.equal(reader.supported,false);
  assert.equal(reader.playQuestion(q),false);
  reader.stop();
});

test("自動優先較自然的英式聲線，手動選擇及缺失聲線回退",()=>{
 const voices=[{lang:"en-US",name:"US Natural",voiceURI:"us"},{lang:"en-GB",name:"UK Standard",voiceURI:"uk"},{lang:"en-GB",name:"UK Natural",voiceURI:"natural"},{lang:"zh-HK",name:"Cantonese",voiceURI:"zh"}];
 assert.equal(selectEnglishVoice(voices).voiceURI,"natural");
 assert.equal(selectEnglishVoice(voices,"uk").voiceURI,"uk");
 assert.equal(selectEnglishVoice(voices,"us").voiceURI,"us");
 assert.equal(selectEnglishVoice(voices,"zh").voiceURI,"natural");
 assert.equal(selectEnglishVoice(voices,"missing").voiceURI,"natural");
 assert.equal(englishVoices(voices).length,3);
 assert.deepEqual(normalizeVoiceSettings({rate:99,voiceId:42}),{rate:0.9,voiceId:""});
});
test("試聽、題目及答案使用最新聲線與語速，保留原始內容",()=>{
 const utterances=[];let prefs={voiceId:"uk",rate:0.75};
 const voices=[{lang:"en-GB",name:"UK",voiceURI:"uk"},{lang:"en-GB",name:"UK Natural",voiceURI:"natural"}];
 class Utterance{constructor(text){this.text=text;}}
 const reader=createVoiceReader({synthesis:{speak(u){utterances.push(u)},cancel(){},getVoices(){return voices}},Utterance,getSettings:()=>prefs});
 assert(reader.playSample());assert.equal(utterances.at(-1).text,VOICE_SAMPLE);assert.equal(utterances.at(-1).rate,0.75);assert.equal(utterances.at(-1).voice.voiceURI,"uk");
 prefs={voiceId:"natural",rate:1.1};reader.playQuestion(q);
 assert.equal(utterances.at(-1).text,q.question);assert.equal(utterances.at(-1).voice.voiceURI,"natural");assert.equal(utterances.at(-1).rate,1.1);
 reader.playAnswer(q);assert.equal(utterances.at(-1).text,"The correct answer is In 1348.");
 assert.equal(utterances.at(-1).rate,1.1);
});

function manualClock(){
 let seq=0;const pending=new Map();
 return {api:{setTimer(fn,ms){const id=++seq;pending.set(id,{fn,ms});return id;},clearTimer(id){pending.delete(id);}},
  advance(){const entry=pending.entries().next().value;assert(entry,"expected pending pause");const [id,{fn,ms}]=entry;pending.delete(id);fn();return ms;},
  size(){return pending.size;}};
}
test("題幹、每個選項字母及內容都有實際停頓，最後不多等，語音保持播放中",()=>{
 const spoken=[],status=[],clock=manualClock();
 class Utterance{constructor(text){this.text=text;}}
 const reader=createVoiceReader({synthesis:{speak(u){spoken.push(u)},cancel(){},getVoices(){return []}},Utterance,onStatus:s=>status.push(s),...clock.api});
 const plan=questionSpeechPlan(q);
 assert(reader.playQuestion(q));
 for(let i=0;i<plan.length;i++){
  assert.equal(spoken[i].text,plan[i].text);assert(reader.isPlaying());
  spoken[i].onend();
  if(i<plan.length-1){
   assert.equal(spoken.length,i+1);
   assert(reader.isPlaying(),"停頓期間仍屬朗讀");
   assert.equal(clock.advance(),plan[i].pauseAfter);
  }
 }
 assert.equal(clock.size(),0);assert(!reader.isPlaying());assert.equal(status.at(-1),"ended");
});
test("停頓時停止或切換至答案，取消所有舊題延遲朗讀",()=>{
 const clock=manualClock(),spoken=[];
 class Utterance{constructor(text){this.text=text;}}
 const reader=createVoiceReader({synthesis:{speak(u){spoken.push(u)},cancel(){}},Utterance,...clock.api});
 reader.playQuestion(q);spoken.at(-1).onend();assert.equal(clock.size(),1);
 reader.stop();assert.equal(clock.size(),0);assert(!reader.isPlaying());
 reader.playQuestion(q);spoken.at(-1).onend();clock.advance();
 const old=spoken.at(-1);old.onend();assert.equal(clock.size(),1);
 reader.playAnswer(q);assert.equal(clock.size(),0);
 old.onend();assert.equal(clock.size(),0);
 assert.equal(spoken.at(-1).text,"The correct answer is In 1348.");
 spoken.at(-1).onend();assert.equal(spoken.at(-1).text,q.explanation);
});
test("選項數量動態支援單選、多選和是非題，保持畫面顯示順序",()=>{
 for(const display of [["False","True"],["C","A","B"],["Four","Two","One","Three","Five"]]){
  const plan=questionSpeechPlan({...q,display});
  assert.deepEqual(plan.filter((_,i)=>i>0&&i%2===0).map(p=>p.text),display);
  assert.deepEqual(plan.filter((_,i)=>i%2===1).map(p=>p.text),display.map((_,i)=>"Option "+String.fromCharCode(65+i)+"."));
 }
});
