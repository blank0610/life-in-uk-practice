// One persistent toolbar for current practice and read-only history.
// Callbacks always target the displayed question, never a stale captured record.
export function createPracticeToolbar({document,onSpeak,onStop,onPrevious,onSave,onNext}){
 const e=(tag,cls,text="")=>{const n=document.createElement(tag);n.className=cls;n.textContent=text;return n;};
 let shown=null;
 const button=(text,cls,action)=>{const b=e("button",cls,text);b.type="button";b.addEventListener("click",action);return b;};
 const element=e("div","group voice-controls practice-toolbar");
 element.setAttribute("role","group");element.setAttribute("aria-label","練習與歷史共用控制欄");
 const speak=button("🔊 朗讀題目與全部選項","secondary",()=>{if(shown)onSpeak(shown);});
 const stop=button("■ 停止朗讀","linkbutton",onStop);
 const previous=button("← 上一題","secondary",onPrevious);
 const save=button("☆ 收藏稍後複習","secondary save-review-button",()=>{if(shown)onSave(shown.id);});
 const next=button("下一題 →","primary",onNext);
 const status=e("div","practice-toolbar-status");
 const support=e("span","muted"),live=e("span","muted");
 live.id="voice-status";live.setAttribute("role","status");live.setAttribute("aria-live","polite");
 status.append(support,live);element.append(speak,stop,previous,save,next,status);
 return {element,update({question,saved=false,canPrevious=false,speakingSupported=false,inHistory=false,returnsToCurrent=false,inSourceTest=false}){
  if(shown!==question)live.textContent="";
  shown=question;
  speak.disabled=!speakingSupported;previous.disabled=!canPrevious;
  save.textContent=saved?"★ 已收藏 · 取消":"☆ 收藏稍後複習";
  save.setAttribute("aria-pressed",String(saved));
  save.title=saved?"取消手動收藏，不刪除真正的錯題紀錄":"將這題加入隨機複習和錯題專項，即使答對也會再次出現";
  next.title=inHistory?(returnsToCurrent?"返回當前練習題":"查看下一條歷史作答"):inSourceTest?"下一道原始套題":"抽取下一道隨機題";
  next.setAttribute("aria-label",next.title);
  support.textContent=speakingSupported?"優先使用英式英語語音":"此瀏覽器不支援語音朗讀";
 }};
}
