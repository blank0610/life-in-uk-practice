import {traditionalAuditText} from "./traditional-audit-text.js";
// 從獨立公開的 GitHub 倉庫實時讀取逐題質檢帳，既不讀取個人學習紀錄也不泄露使用者筆記。
// 明確區分：已合併的主分支審核、審核中的 PR、使用者請求的個別截圖核對。
export const describeAuditStatus=status=>({
  visually_checked:"原圖逐字核驗",
  text_screened_photo_unavailable:"文字初檢 · 原圖待核",
  needs_review:"發現疑點 · 待複核"
})[status]||"状態待確認";

export function summarizeAudit(ledger){
  const entries=Array.isArray(ledger?.checkedThisRound)?ledger.checkedThisRound:[];
  const reviewed=entries.filter(x=>x?.imageCompared===true&&x?.status==="visually_checked").length;
  const flagged=entries.filter(x=>x?.status==="needs_review"||(x?.findings||[]).length).length;
  return {round:Number(ledger?.round)||1,total:Number(ledger?.bankCount)||0,
    merged:Math.max(0,Number(ledger?.nextIndex)||0),photoCompared:reviewed,flagged,entries,
    lastCompleted:Array.isArray(ledger?.completedRounds)?ledger.completedRounds.at(-1)||null:null};
}
export function auditPullRequests(pulls=[]){
  return pulls.filter(p=>p&&((/审核|巡检|审查|校对|OCR|题库|截图|audit|spell|quality|修复|修正|恢复/i.test(p.title||"")||/審核|巡檢|審查|校對|OCR|題庫|截圖|audit|spell|quality|修復|修正|恢復/i.test(p.title||""))))
    .slice(0,12);
}
const make=(tag,cls="",value="")=>{
  const node=document.createElement(tag);if(cls)node.className=cls;if(value)node.textContent=traditionalAuditText(value);return node;
};
const addLink=(parent,url,label)=>{
  const a=make("a","audit-link",label);a.href=url;a.target="_blank";a.rel="noopener noreferrer";parent.append(a);return a;
};
const url=(repo,path)=>"https://github.com/"+repo+"/"+path;
async function readPublicJson(path){
  const r=await fetch(path,{cache:"no-store",headers:{"Accept":"application/vnd.github+json"}});
  if(!r.ok)throw Error("HTTP "+r.status);
  return r.json();
}
const humanDate=value=>{
  if(!value)return "尚未登記";
  const date=new Date(value);
  return Number.isFinite(date.getTime())?date.toLocaleString("zh-Hant",{timeZone:"Europe/London",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit"}):"日期未知";
};
function showChecks(target,rows,title,empty){
  const section=make("section","audit-section");
  section.append(make("h3","",title));
  if(!rows.length){section.append(make("p","muted",empty));target.append(section);return;}
  const table=make("div","audit-records");
  rows.slice().reverse().forEach(entry=>{
    const item=make("article","audit-entry");
    const head=make("div","audit-entry-head");
    head.append(make("strong","","截圖 #"+(entry.sourceScreenshot||entry.id?.replace("zip-","")||"—")));
    const status=make("span","audit-status",describeAuditStatus(entry.status));
    if(entry.status==="needs_review")status.classList.add("audit-warning");
    head.append(status);
    item.append(head);
    const detail=entry.note||entry.summary||"無具體補充";
    item.append(make("p","",detail));
    if(Array.isArray(entry.findings)&&entry.findings.length)item.append(make("p","audit-finding","待核查："+entry.findings.join("；")));
    item.append(make("small","muted",humanDate(entry.checkedAt)));
    table.append(item);
  });
  section.append(table);target.append(section);
}
export async function renderAuditDashboard(target,{repo}={}){
  if(!target||!/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(repo||""))return;
  target.replaceChildren(make("p","muted","正在讀取 GitHub 最新審核紀錄…"));
  const base="https://raw.githubusercontent.com/"+repo+"/main/development/";
  const api="https://api.github.com/repos/"+repo+"/";
  const ledgerResult=await Promise.allSettled([
    readPublicJson(base+"QUESTION_AUDIT_PROGRESS.json?nocache="+Date.now()),
    readPublicJson(api+"pulls?state=all&per_page=30"),
    readPublicJson(api+"commits?path=development%2FQUESTION_AUDIT_PROGRESS.json&per_page=8"),
    readPublicJson(base+"ON_DEMAND_CHECKS.json?nocache="+Date.now())
  ]);
  target.replaceChildren();
  const intro=make("p","muted","這裡顯示公開 GitHub 的已合併逐題紀錄，以及待合併的審核請求。頁面不會讀取你的答題歷史或私人筆記。");
  target.append(intro);
  const first=ledgerResult[0];
  if(first.status==="fulfilled"){
    const summary=summarizeAudit(first.value);
    const stats=make("div","audit-stats");
    for(const [label,value] of [
      ["本輪已合併登記",summary.merged+" / "+summary.total],
      ["已對原圖核對",String(summary.photoCompared)],
      ["本輪需複核",String(summary.flagged)],
      ["當前輪次",String(summary.round)]
    ]){
      const tile=make("div","audit-stat");tile.append(make("span","muted",label),make("b","",value));stats.append(tile);
    }
    target.append(stats);
    const progress=make("progress","audit-progress");
    progress.max=summary.total||1;progress.value=summary.merged;
    progress.setAttribute("aria-label","GitHub 主分支已合併審核進度");
    target.append(progress);
    target.append(make("p","muted","最近一次主分支登記："+humanDate(first.value.lastCheckedAt)+"（英國時間）；下一批從題庫順序第 "+(summary.merged+1)+" 道開始。"));
    const links=make("div","group");
    addLink(links,url(repo,"blob/main/development/QUESTION_AUDIT_PROGRESS.json"),"查看完整逐題審核帳");
    addLink(links,url(repo,"blob/main/development/QUESTION_AUDIT_METHOD.md"),"審核標準");
    target.append(links);
    if(summary.lastCompleted){
      const old=summary.lastCompleted;
      const block=make("section","audit-section");
      block.append(make("h3","","上一輪的完整審核檔案"));
      block.append(make("p","",String(old.round)+" 輪已登記 "+old.bankCount+" 道文字初檢；原圖核驗 "+(old.visuallyChecked??"未統計")+" 道，仍需圖片或拼寫複核 "+(old.needsReview??"未統計")+" 道。"));
      block.append(make("p","muted","完成日期（英國時間）："+humanDate(old.completedAt)+ "。第二輪從第一道開始；上一輪疑點不會因為重新計數而刪除。"));
      addLink(block,url(repo,"blob/main/"+(old.archivePath||"development/audit-history/round-"+String(old.round).padStart(3,"0")+".json")),"查看上一輪每一道題的完整紀錄");
      target.append(block);
    }
    showChecks(target,summary.entries.slice(-15),"最近已合併的逐題審核","本輪尚無已合併審核紀錄。");
  }else{
    target.append(make("p","audit-finding","無法讀取最新審核進度（"+String(first.reason?.message||"連接失敗")+"）。這不代表自動巡檢已經停止。"));
    addLink(target,url(repo,"blob/main/development/QUESTION_AUDIT_PROGRESS.json"),"到 GitHub 查看審核帳");
  }
  if(ledgerResult[3].status==="fulfilled"){
    const special=ledgerResult[3].value?.checks||[];
    showChecks(target,special.slice(-8),"使用者指定題目：額外原圖核查","暫無額外核對紀錄");
  }
  const prSection=make("section","audit-section");
  prSection.append(make("h3","","審核進展、修復與 GitHub 修改紀錄"));
  const prResult=ledgerResult[1];
  if(prResult.status==="fulfilled"){
    const list=auditPullRequests(prResult.value),pending=list.filter(p=>p.state==="open"),merged=list.filter(p=>p.merged_at);
    if(pending.length){
      prSection.append(make("p","audit-finding","待合併紀錄 "+pending.length+" 項：這些審核尚未計入正式進度。"));
      for(const p of pending.slice(0,5)){
        const line=make("p","audit-record-link");
        addLink(line,p.html_url||url(repo,"pull/"+p.number),"待合併 #"+p.number+" · "+p.title);
        prSection.append(line);
      }
    }
    for(const p of merged.slice(0,9)){
      const line=make("p","audit-record-link");
      addLink(line,p.html_url||url(repo,"pull/"+p.number),"已合併 #"+p.number+" · "+p.title);
      line.append(make("small","muted"," · "+humanDate(p.merged_at)));
      prSection.append(line);
    }
    if(!pending.length&&!merged.length)prSection.append(make("p","muted","近期沒有審核相關的拉取請求。"));
  }else{
    prSection.append(make("p","muted","GitHub 修改列表暫時無法讀取，可能是存取次數限制或網路問題。"));
    addLink(prSection,url(repo,"pulls"),"到 GitHub 查看修改請求");
  }
  target.append(prSection);
  const commits=ledgerResult[2];
  if(commits.status==="fulfilled"&&commits.value.length){
    const section=make("section","audit-section");
    section.append(make("h3","","逐題審核進度的 GitHub 提交"));
    commits.value.slice(0,8).forEach(c=>{
      const line=make("p","audit-record-link");
      addLink(line,c.html_url,c.sha.slice(0,7)+" · "+String(c.commit?.message||"審核進度更新").split("\n")[0]);
      line.append(make("small","muted"," · "+humanDate(c.commit?.committer?.date)));
      section.append(line);
    });
    target.append(section);
  }
  target.append(make("p","muted","注意：每小時自動巡檢的實際執行時間不能直接由網站讀取；這裡顯示已經寫入 GitHub 的紀錄，不把 CI 成功或待合併分支誤算成原圖核驗。"));
}
