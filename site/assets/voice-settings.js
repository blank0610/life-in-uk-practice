import {englishVoices,selectEnglishVoice,voiceKey,normalizeVoiceSettings,VOICE_RATES} from "./voice-reader.js?v=20261202-voice-pauses";
export function createVoiceSettings({document,reader,synthesis,getSettings,onChange,onPreview}){
 const e=(tag,cls="",text="")=>{const n=document.createElement(tag);n.className=cls;n.textContent=text;return n;};
 const element=e("details","voice-settings");
 const title=e("summary","","語音設定與試聽");
 const controls=e("div","voice-settings-controls");
 const voiceLabel=e("label","","朗讀聲線 ");
 const choice=e("select","voice-choice");choice.setAttribute("aria-label","朗讀聲線");voiceLabel.append(choice);
 const rateLabel=e("label","","語速 ");
 const speed=e("select");speed.setAttribute("aria-label","朗讀語速");
 for(const rate of VOICE_RATES){const opt=e("option","",rate+"×");opt.value=String(rate);speed.append(opt);}
 rateLabel.append(speed);
 const preview=e("button","secondary","▶ 試聽");preview.type="button";preview.addEventListener("click",onPreview);
 const hint=e("p","muted");
 controls.append(voiceLabel,rateLabel,preview);element.append(title,controls,hint);
 let signature=null;
 function update(){
  const prefs=normalizeVoiceSettings(getSettings()),voices=englishVoices(synthesis?.getVoices?.()||[]);
  const nextSignature=JSON.stringify(voices.map(v=>[voiceKey(v),v.name,v.lang]));
  if(signature!==nextSignature){
   signature=nextSignature;
   const auto=e("option","","自動選擇最佳可用英式聲線");auto.value="";
   const options=voices.map(v=>{const o=e("option","",String(v.name||v.lang)+" · "+v.lang);o.value=voiceKey(v);return o;});
   choice.replaceChildren(auto,...options);
  }
  choice.value=voices.some(v=>voiceKey(v)===prefs.voiceId)?prefs.voiceId:"";
  speed.value=String(prefs.rate);
  const active=selectEnglishVoice(voices,prefs.voiceId);
  choice.disabled=!reader.supported;speed.disabled=!reader.supported;preview.disabled=!reader.supported;
  hint.textContent=!reader.supported?"此瀏覽器不支援語音朗讀。":(active?"目前聲線："+String(active.name||active.lang)+"（"+active.lang+"）。":"等待瀏覽器提供聲線，或使用系統預設語音。")+" 可用聲線依瀏覽器及裝置而異。";
 }
 choice.addEventListener("change",()=>{reader.stop();onChange({...normalizeVoiceSettings(getSettings()),voiceId:choice.value});update();});
 speed.addEventListener("change",()=>{reader.stop();onChange({...normalizeVoiceSettings(getSettings()),rate:Number(speed.value)});update();});
 update();
 return {element,update};
}
