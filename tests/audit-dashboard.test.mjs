import test from "node:test";
import assert from "node:assert/strict";
import {describeAuditStatus,summarizeAudit,auditPullRequests} from "../site/assets/audit-dashboard.js";
test("區分主分支審核、原圖對照和待複核問題",()=>{
  const summary=summarizeAudit({round:2,bankCount:487,nextIndex:25,
    checkedThisRound:[
      {status:"visually_checked",imageCompared:true},
      {status:"text_screened_photo_unavailable",imageCompared:false},
      {status:"needs_review",findings:["問題缺少解釋"],imageCompared:false}
    ]});
  assert.equal(summary.merged,25);
  assert.equal(summary.photoCompared,1);
  assert.equal(summary.flagged,1);
  assert.equal(summary.round,2);
  assert.equal(describeAuditStatus("text_screened_photo_unavailable"),"文字初檢 · 原圖待核");
});
test("GitHub已合併審核與待合併PR必須分開，非題庫PR不應充數",()=>{
  const arr=auditPullRequests([
    {title:"逐题巡检第1轮：第13–24题",state:"open"},
    {title:"修復 #316 選項",state:"closed",merged_at:"2026-11-19"},
    {title:"Update colors",state:"closed"},
  ]);
  assert.equal(arr.length,2);
  assert.equal(arr.filter(x=>x.state==="open").length,1);
  assert.equal(arr.filter(x=>x.merged_at).length,1);
});

test("已完成上一輪必須保留歷史疑點與圖片核查數量，不誤算到新一輪",()=>{
 const summary=summarizeAudit({round:2,bankCount:487,nextIndex:0,checkedThisRound:[],
   completedRounds:[{round:1,bankCount:487,visuallyChecked:3,needsReview:213,archivePath:"development/audit-history/round-001.json"}]});
 assert.equal(summary.round,2);
 assert.equal(summary.merged,0);
 assert.equal(summary.photoCompared,0);
 assert.equal(summary.lastCompleted.round,1);
 assert.equal(summary.lastCompleted.needsReview,213);
 assert.equal(summary.lastCompleted.archivePath,"development/audit-history/round-001.json");
});
