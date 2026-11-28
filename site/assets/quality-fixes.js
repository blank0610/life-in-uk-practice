// 純函數：修正英文文字時，保持正確答案與原選項位置的對應關系。
function replacePhrases(text, replacements, context) {
  let current=text;
  for(const pair of replacements||[]) {
    if(!Array.isArray(pair)||pair.length!==2||typeof pair[0]!=="string"||!pair[0]) {
      throw new Error("校對規則格式無效："+context);
    }
    const [wrong,right]=pair;
    if(!current.includes(wrong)) {
      throw new Error("校對原文找不到："+context+" → "+wrong);
    }
    current=current.replaceAll(wrong,right);
  }
  return current;
}
export function applyTextFixes(questionMap,fixes) {
  for(const [id,fix] of Object.entries(fixes||{})) {
    const q=questionMap.get(id);
    if(!q)throw new Error("要校對的截圖題不存在："+id);
    const oldIndices=q.correctAnswers.map(answer=>q.options.indexOf(answer));
    if(oldIndices.some(i=>i<0))throw new Error("正確答案與原選項不符："+id);
    // 有些 OCR 圖片截斷了選項；經人工對照原圖後，允許完整替換整組選項和答案索引。
    if(Boolean(fix.optionsText)!==Boolean(fix.correctOptionIndices))throw new Error("整組選項必須同時提供正確答案索引："+id);
    const options=fix.optionsText?[...fix.optionsText]:q.options.map((v,i)=>replacePhrases(v,fix.options?.[i],id+" 選項 "+i));
    const question=fix.questionText??replacePhrases(q.question,fix.question,id+" 題目");
    const explanation=fix.explanationText??replacePhrases(q.explanation,fix.explanation,id+" 解釋");
    const indices=fix.correctOptionIndices||oldIndices;
    if(!Array.isArray(indices)||!indices.length||indices.some(i=>!Number.isInteger(i)||i<0||i>=options.length))throw new Error("校正的正確答案索引無效："+id);
    const correctAnswers=indices.map(i=>options[i]);
    if(new Set(options).size!==options.length)throw new Error("校對後出現重複選項："+id);
    questionMap.set(id,{...q,question,options,correctAnswers,explanation});
  }
  return questionMap;
}
