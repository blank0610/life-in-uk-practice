import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {traditionalAuditText} from "../site/assets/traditional-audit-text.js";
test("繁體介面及無障礙標籤，不更改儲存鍵和英語題目",()=>{
 const html=readFileSync("site/index.html","utf8"),app=readFileSync("site/assets/app.js","utf8");
 assert(html.includes('lang="zh-Hant"'));
 assert(html.includes("全部題庫 · 隨機練習"));
 assert(html.includes("收起左側選單"));
 assert(app.includes("下一套 · Test "));
 assert(app.includes('const KEY="life-uk-practice-v1"'));
 assert(app.includes("display:shuffle(q.options)"));
 assert(app.includes("frame.heading.textContent=shown.question"));
 assert.equal(traditionalAuditText("题干缺少解释；正确答案与选项不符"),"題幹缺少解釋；正確答案與選項不符");
 assert.equal(traditionalAuditText("Nauru is a member of the Commonwealth."),"Nauru is a member of the Commonwealth.");
 assert.equal(traditionalAuditText("原圖核驗 · 待複核"),"原圖核驗 · 待複核");
});
