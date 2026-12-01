import test from "node:test";
import assert from "node:assert/strict";
import {createVoiceSettings} from "../site/assets/voice-settings.js";
import {readFileSync} from "node:fs";
function stub(){return {createElement(tag){return {tag,children:[],value:"",events:{},append(...nodes){this.children.push(...nodes)},replaceChildren(...nodes){this.children=nodes},setAttribute(){},addEventListener(k,v){this.events[k]=v}}}}}
test("聲線列表從瀏覽器動態更新，設定及試聽可操作",()=>{
 let voices=[],prefs={},stopped=0,previewed=0;
 const ui=createVoiceSettings({document:stub(),reader:{supported:true,stop(){stopped++}},synthesis:{getVoices:()=>voices},getSettings:()=>prefs,onChange:v=>prefs=v,onPreview:()=>previewed++});
 const [title,controls,hint]=ui.element.children;
 const choice=controls.children[0].children[0],rate=controls.children[1].children[0],preview=controls.children[2];
 assert.equal(choice.children.length,1);
 voices=[{name:"UK Natural",lang:"en-GB",voiceURI:"uk"},{name:"US",lang:"en-US",voiceURI:"us"}];ui.update();
 assert.equal(choice.children.length,3);assert(hint.textContent.includes("UK Natural"));
 choice.value="us";choice.events.change();assert.equal(prefs.voiceId,"us");
 rate.value="0.75";rate.events.change();assert.equal(prefs.rate,0.75);
 preview.events.click();assert.equal(previewed,1);assert.equal(stopped,2);
 voices=[];ui.update();assert.equal(choice.value,"");assert.equal(prefs.voiceId,"us");
 voices=[{name:"US",lang:"en-US",voiceURI:"us"}];ui.update();assert.equal(choice.value,"us");
});
test("設定使用同一持久練習框架與現有備份，試聽取消自動換題",()=>{
 const app=readFileSync("site/assets/app.js","utf8");
 assert(app.includes("getSettings:()=>data.voiceSettings"));
 assert(app.includes("data.voiceSettings=normalizeVoiceSettings(value);persist();"));
 assert(app.includes('addEventListener?.("voiceschanged"'));
 assert(app.includes("onPreview:()=>{cancel();voice.playSample();}"));
 assert(app.includes("frame.voiceSettings.update()"));
});
