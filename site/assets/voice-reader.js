// 浏览器原生语音朗读：无第三方 API、无麦克风权限、无云端依赖。
export function questionSpeechParts(question){
  if(!question||!Array.isArray(question.display))return [];
  return [
    String(question.question||"").trim(),
    ...question.display.map((value,index)=>"Option "+String.fromCharCode(65+index)+". "+String(value).trim())
  ].filter(Boolean);
}
export function answerSpeechParts(question){
  if(!question||!Array.isArray(question.correctAnswers)||!question.correctAnswers.length)return [];
  const label=question.correctAnswers.length===1?"The correct answer is ":"The correct answers are ";
  return [label+question.correctAnswers.join("; ")+".",String(question.explanation||"").trim()].filter(Boolean);
}
export const DEFAULT_VOICE_RATE=0.9;
export const VOICE_RATES=Object.freeze([0.75,0.9,1,1.1,1.25]);
export const VOICE_SAMPLE="Welcome to Life in the UK practice. Listen carefully to the question and choose the correct answer.";
const language=v=>String(v?.lang||"").toLowerCase().replace(/_/g,"-");
const isEnglish=v=>/^en(?:-|$)/.test(language(v));
export const voiceKey=v=>String(v?.voiceURI||[v?.name||"",v?.lang||""].join("|"));
export function normalizeVoiceSettings(value){
 const rate=Number(value?.rate);
 return {voiceId:typeof value?.voiceId==="string"?value.voiceId:"",rate:VOICE_RATES.includes(rate)?rate:DEFAULT_VOICE_RATE};
}
// Quality names are a heuristic, not a guarantee of audio quality.
function quality(v){
 const name=String(v?.name||"")+" "+String(v?.voiceURI||"");
 return /natural|neural|premium|enhanced|wavenet|studio/i.test(name)?3:/online|google/i.test(name)?2:/compact|espeak/i.test(name)?0:1;
}
export function englishVoices(voices=[]){
 const seen=new Set();
 return voices.filter(isEnglish).filter(v=>{const key=voiceKey(v);if(seen.has(key))return false;seen.add(key);return true;})
  .sort((a,b)=>Number(language(b)==="en-gb")-Number(language(a)==="en-gb")||quality(b)-quality(a)||Number(Boolean(b.default))-Number(Boolean(a.default))||String(a.name||"").localeCompare(String(b.name||"")));
}
export function selectEnglishVoice(voices=[],preferred=""){
 const ordered=englishVoices(voices);
 return ordered.find(v=>preferred&&voiceKey(v)===preferred)||ordered[0]||null;
}
export function createVoiceReader({synthesis,Utterance,rate=DEFAULT_VOICE_RATE,getSettings=null,onStatus=()=>{}}={}){
  const supported=Boolean(synthesis&&typeof synthesis.speak==="function"&&typeof synthesis.cancel==="function"&&typeof Utterance==="function");
  let generation=0,playing=false;
  function stop(){
    generation++;
    if(supported)synthesis.cancel();
    const wasPlaying=playing;playing=false;
    if(wasPlaying)onStatus("stopped");
  }
  function play(parts){
    if(!supported||!Array.isArray(parts)||!parts.some(x=>String(x||"").trim()))return false;
    stop();
    const id=generation;
    const chunks=parts.map(x=>String(x||"").trim()).filter(Boolean);
    let index=0;
    playing=true;
    onStatus("speaking");
    const settings=normalizeVoiceSettings(getSettings?getSettings():{rate});
    const voice=selectEnglishVoice(synthesis.getVoices?.()||[],settings.voiceId);
    function continueSpeech(){
      if(generation!==id)return;
      if(index>=chunks.length){playing=false;onStatus("ended");return;}
      const line=new Utterance(chunks[index++]);
      line.lang=voice?.lang||"en-GB";
      line.rate=settings.rate;
      if(voice)line.voice=voice;
      line.onend=continueSpeech;
      line.onerror=()=>{
        if(generation===id){playing=false;onStatus("error");}
      };
      try{synthesis.speak(line);}
      catch{if(generation===id){playing=false;onStatus("error");}}
    }
    continueSpeech();
    return true;
  }
  return {supported,stop,playSample(){return play([VOICE_SAMPLE]);},playQuestion(q){return play(questionSpeechParts(q));},playAnswer(q){return play(answerSpeechParts(q));},isPlaying(){return playing;}};
}
