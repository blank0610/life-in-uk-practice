import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const app=readFileSync(new URL("../site/assets/app.js",import.meta.url),"utf8");
const css=readFileSync(new URL("../site/index.html",import.meta.url),"utf8");

const toolbar=readFileSync(new URL("../site/assets/practice-toolbar.js",import.meta.url),"utf8");
test("下一題按鈕只出現一次，位於共用的朗讀、停止、上一題、收藏控制欄",()=>{
  assert.equal((toolbar.match(/button\("下一題 →"/g)||[]).length,1);
  const order=["朗讀題目與全部選項","停止朗讀","← 上一題","☆ 收藏稍後複習","下一題 →"];
  assert(order.every((s,i)=>toolbar.includes(s)&&(!i||toolbar.indexOf(s)>toolbar.indexOf(order[i-1]))));
  assert(toolbar.includes("element.append(speak,stop,previous,save,next,status)"));
  assert(app.includes("onNext:nextFromControls"));
  assert(app.includes("if(historyIndex!==null){forwardHistory();return;}"));
});
test("跳題继續保留錯題專項已完成的處理和停止舊朗讀",()=>{
  const fn=app.slice(app.indexOf("function nextFromControls(){"),app.indexOf("function drawQuiz(){"));
  assert(fn.includes('mode==="review"&&!pending().length'));
  assert(fn.includes('changePage("review")'));
  assert(fn.includes('else next()'));
  assert(/function next\(\)\s*\{\s*cancel\(\);/.test(app));
});
test("窄屏裝置允許朗讀控制欄換行，避免下一題按鈕被裁切",()=>{
  assert(css.includes(".voice-controls"));
  assert(css.includes(".group{display:flex;"));
  assert(css.includes(".practice-toolbar{display:flex;flex-wrap:wrap"));
  assert(css.includes(".voice-controls .primary{white-space:nowrap"));
});
