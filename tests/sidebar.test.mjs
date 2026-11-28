import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {SIDEBAR_STORAGE_KEY,getSavedSidebarState,saveSidebarState,applySidebarState,setupSidebar} from "../site/assets/sidebar.js";

const html=readFileSync(new URL("../site/index.html",import.meta.url),"utf8");
function fakeDom(){
 const set=new Set(),attributes=new Map(),listeners=new Map();
 const layout={classList:{toggle:(name,on)=>on?set.add(name):set.delete(name)},has:name=>set.has(name)};
 const sidebar={setAttribute:(name,value)=>attributes.set("sidebar:"+name,value)};
 const button={setAttribute:(name,value)=>attributes.set(name,value),addEventListener:(event,fn)=>listeners.set(event,fn),title:""};
 const label={textContent:""};
 const parts={".layout":layout,"#sidebar-nav":sidebar,"#sidebar-toggle":button,"#sidebar-toggle-label":label};
 return {root:{querySelector:selector=>parts[selector]},layout,sidebar,button,label,attributes,listeners};
}
test("打開網站預設展示左側選單，可點擊隱藏並且展開按鈕一直在顶部",()=>{
 const dom=fakeDom(),store=new Map();
 const storage={getItem:key=>store.get(key)??null,setItem:(key,value)=>store.set(key,value)};
 const controller=setupSidebar({root:dom.root,storage});
 assert.equal(controller.isHidden(),false);
 assert.equal(dom.layout.has("sidebar-collapsed"),false);
 assert.equal(dom.attributes.get("aria-expanded"),"true");
 dom.listeners.get("click")();
 assert.equal(controller.isHidden(),true);
 assert.equal(dom.layout.has("sidebar-collapsed"),true);
 assert.equal(dom.attributes.get("aria-expanded"),"false");
 assert.equal(dom.attributes.get("sidebar:aria-hidden"),"true");
 assert.equal(dom.sidebar.inert,true,"收起後導航不接收鍵盤焦點");
 assert.equal(dom.label.textContent,"展開選單");
 assert.equal(store.get(SIDEBAR_STORAGE_KEY),"1");
 dom.listeners.get("click")();
 assert.equal(controller.isHidden(),false);
 assert.equal(dom.sidebar.inert,false,"展開導航後恢復可存取");
 assert.equal(store.get(SIDEBAR_STORAGE_KEY),"0");
});
test("重新打開頁面時恢復上次隱藏状態，不影响其他 localStorage 紀錄",()=>{
 const dom=fakeDom(),store=new Map([[SIDEBAR_STORAGE_KEY,"1"],["life-uk-practice-v1",'{"attempts":52}']]);
 const storage={getItem:key=>store.get(key)??null,setItem:(key,value)=>store.set(key,value)};
 assert.equal(getSavedSidebarState(storage),true);
 setupSidebar({root:dom.root,storage});
 assert.equal(dom.layout.has("sidebar-collapsed"),true);
 assert.equal(store.get("life-uk-practice-v1"),'{"attempts":52}');
});
test("瀏覽器禁止存儲時可继續手動切換選單",()=>{
 const dom=fakeDom();
 const storage={getItem(){throw Error("blocked")},setItem(){throw Error("blocked")}};
 assert.equal(getSavedSidebarState(storage),false);
 assert.doesNotThrow(()=>{setupSidebar({root:dom.root,storage});dom.listeners.get("click")();});
 assert.equal(dom.layout.has("sidebar-collapsed"),true);
 assert.doesNotThrow(()=>saveSidebarState(storage,true));
});
test("現代化選單按鈕：簡洁面板SVG、鍵盤焦點和悬停提示",()=>{
 assert(html.includes('id="sidebar-toggle" class="sidebar-toggle"'));
 assert(html.includes('aria-controls="sidebar-nav" aria-expanded="true"'));
 assert(html.includes('class="sidebar-toggle-icon"'));
 assert(html.includes('class="sidebar-chevron"'));
 assert(html.includes('class="visually-hidden"'));
 assert(html.includes(".sidebar-toggle:hover{"));
 assert(html.includes(".sidebar-toggle:focus-visible{"));
 assert(html.includes(".sidebar-collapsed .sidebar-chevron{transform:rotate(180deg)}"));
 assert(html.includes("title=\"收起左側選單\""));
});
test("桌面平滑折疊而手機不留空白；减少動態效果的使用者不會看到動畫",()=>{
 assert(html.includes(".layout{transition:grid-template-columns"));
 assert(html.includes(".layout.sidebar-collapsed{grid-template-columns:0px minmax(0,1fr)}"));
 assert(html.includes(".layout.sidebar-collapsed aside{opacity:0;visibility:hidden;pointer-events:none"));
 assert(html.includes("@media(max-width:850px)"));
 assert(html.includes(".layout.sidebar-collapsed aside{display:none}"));
 assert(html.includes("@media(prefers-reduced-motion:reduce)"));
 assert.match(html,/<script type="module" src="\.\/assets\/sidebar\.js\?v=[^"]+"><\/script>/);
});
