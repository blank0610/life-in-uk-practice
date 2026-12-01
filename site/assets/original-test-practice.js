import {shuffle} from "./random-order.js";
import {ORIGINAL_TESTS} from "../data/original-tests.js";
const validResult=v=>["yes","no","unsure"].includes(v);
export function buildOriginalTests(questions,source=ORIGINAL_TESTS){
 const byId=new Map(questions.map(q=>[q.id,q]));
 return source.map(t=>{
  const entries=t.entries.map(([sourceScreenshot,questionId],i)=>({position:i+1,sourceScreenshot,questionId,question:byId.get(questionId)}));
  return {number:t.test,entries,available:entries.length>0&&entries.every(e=>e.question)&&new Set(entries.map(e=>e.questionId)).size===entries.length};
 });
}
export function ensureSourceSession(progress,test,random=Math.random){
 if(!progress.sourceTestProgress||typeof progress.sourceTestProgress!=="object"||Array.isArray(progress.sourceTestProgress))progress.sourceTestProgress={};
 const key=String(test.number),old=progress.sourceTestProgress[key];
 const s=old&&typeof old==="object"&&!Array.isArray(old)?old:{};
 const results=s.results&&typeof s.results==="object"&&!Array.isArray(s.results)?s.results:{};
 s.results=Object.fromEntries(test.entries.filter(e=>validResult(results[e.questionId])).map(e=>[e.questionId,results[e.questionId]]));
 const ids=test.entries.map(e=>e.questionId),valid=new Set(ids);
 // Migrate old sequential sessions without clearing completed answers.
 const validOrder=Array.isArray(s.order)&&s.order.length===ids.length&&new Set(s.order).size===ids.length&&s.order.every(id=>valid.has(id));
 if(!validOrder){s.order=shuffle(ids,random);s.cursor=0;}
 s.cursor=Number.isInteger(s.cursor)&&s.cursor>=0&&s.cursor<s.order.length?s.cursor:0;
 s.completedRuns=Number.isSafeInteger(s.completedRuns)&&s.completedRuns>=0?s.completedRuns:0;
 progress.sourceTestProgress[key]=s;
 return s;
}
export function sourceTestView(progress,test){
 const s=ensureSourceSession(progress,test),values=Object.values(s.results),total=test.entries.length;
 return {done:values.length,total,correct:values.filter(v=>v==="yes").length,wrong:values.filter(v=>v==="no").length,unsure:values.filter(v=>v==="unsure").length,complete:total>0&&values.length===total,completedRuns:s.completedRuns};
}
export function pickSourceTestQuestion(progress,test,afterId=null,random=Math.random){
 if(!test?.available)return null;
 const s=ensureSourceSession(progress,test,random),n=s.order.length;
 const entries=new Map(test.entries.map(e=>[e.questionId,e]));
 const previous=s.order.indexOf(afterId);
 const start=previous>=0?(previous+1)%n:s.cursor;
 for(let i=0;i<n;i++){
  const idx=(start+i)%n,e=entries.get(s.order[idx]);
  if(!validResult(s.results[e.questionId])){
   s.cursor=idx;
   return {...e.question,sourceTest:test.number,sourceQuestion:e.position,sourceTestScreenshot:e.sourceScreenshot};
  }
 }
 return null;
}
export function recordSourceTestAnswer(progress,test,id,result){
 if(!test?.available||!validResult(result)||!test.entries.some(e=>e.questionId===id))return false;
 const s=ensureSourceSession(progress,test);
 if(validResult(s.results[id]))return false;
 s.results[id]=result;
 s.cursor=(s.order.indexOf(id)+1)%s.order.length;
 const view=sourceTestView(progress,test);
 if(view.complete){
  s.completedRuns++;s.lastResult={correct:view.correct,wrong:view.wrong,unsure:view.unsure,total:view.total};
 }
 return true;
}
export function restartSourceTest(progress,test,random=Math.random){
 if(!test?.available)return false;
 const view=sourceTestView(progress,test);
 if(!view.complete)return false;
 const s=ensureSourceSession(progress,test);
 // Preserve the just-completed score, including older backups without lastResult.
 s.lastResult={correct:view.correct,wrong:view.wrong,unsure:view.unsure,total:view.total};
 const previous=s.order;
 s.order=shuffle(test.entries.map(e=>e.questionId),random);
 // Avoid the unlikely exact same sequence in consecutive completed runs.
 if(s.order.length>1&&s.order.every((id,i)=>id===previous[i])){
  [s.order[0],s.order[1]]=[s.order[1],s.order[0]];
 }
 s.results={};s.cursor=0;return true;
}

// Navigate the actual available source-test numbers; never wrap or reset a session.
export function adjacentSourceTests(tests,currentNumber){
 const available=tests.filter(t=>t.available).slice().sort((a,b)=>a.number-b.number);
 const index=available.findIndex(t=>t.number===currentNumber);
 return index<0?{previous:null,next:null}:{previous:available[index-1]??null,next:available[index+1]??null};
}

// Explicitly entering a test restarts a completed round, but resumes an unfinished one.
// Rendering, restoring a backup and refreshing are not explicit entry actions.
export function enterSourceTest(progress,test,random=Math.random){
 if(!test?.available)return false;
 return restartSourceTest(progress,test,random);
}
