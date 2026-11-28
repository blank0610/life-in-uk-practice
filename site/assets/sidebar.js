// 左側選單单獨儲存顯示状態，不干擾題庫、答題進度、收藏或筆記。
export const SIDEBAR_STORAGE_KEY="life-uk-sidebar-hidden-v1";

export function getSavedSidebarState(storage,key=SIDEBAR_STORAGE_KEY){
  try{return storage?.getItem(key)==="1";}
  catch{return false;} // 瀏覽器阻止 localStorage 時仍可臨時收起。
}
export function saveSidebarState(storage,hidden,key=SIDEBAR_STORAGE_KEY){
  try{storage?.setItem(key,hidden?"1":"0");}
  catch{/* 私隱瀏覽等限制：本次頁面仍正常使用 */ }
}
export function applySidebarState({layout,sidebar,button,label},hidden){
  layout.classList.toggle("sidebar-collapsed",Boolean(hidden));
  button.setAttribute("aria-expanded",String(!hidden));
  button.setAttribute("aria-label",hidden?"展開左側選單":"收起左側選單");
  button.title=hidden?"展開左側選單":"收起左側選單";
  label.textContent=hidden?"展開選單":"收起選單";
  sidebar.setAttribute("aria-hidden",String(Boolean(hidden)));
  sidebar.inert=Boolean(hidden); // 已收起的導航不再接收鍵盤焦點，展開後恢復。
}
export function setupSidebar({root=globalThis.document,storage=globalThis.localStorage}={}){
  if(!root)return null;
  const layout=root.querySelector(".layout");
  const sidebar=root.querySelector("#sidebar-nav");
  const button=root.querySelector("#sidebar-toggle");
  const label=root.querySelector("#sidebar-toggle-label");
  if(!layout||!sidebar||!button||!label)return null;
  const nodes={layout,sidebar,button,label};
  let hidden=getSavedSidebarState(storage);
  applySidebarState(nodes,hidden);
  button.addEventListener("click",()=>{
    hidden=!hidden;
    applySidebarState(nodes,hidden);
    saveSidebarState(storage,hidden);
  });
  return {isHidden:()=>hidden};
}
if(typeof document!=="undefined")setupSidebar({root:document,storage:window.localStorage});
