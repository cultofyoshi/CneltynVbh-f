import test from "node:test"
import assert from "node:assert/strict"
import {readPreferences,day,night,displayDate,paragraphs} from "../src/ui/theme.ts"
import {dialogueVoice,dialoguePlan} from "../server/dialogue.mjs"
import {storyPlan} from "../server/stories.mjs"
import {generationMessages} from "../server/dilemma-generation.mjs"

function luminance(color){
  const [r,g,b]=color.slice(1).match(/../g).map(hex=>{
    const s=parseInt(hex,16)/255
    return s<=0.04045?s/12.92:((s+0.055)/1.055)**2.4
  })
  return .2126*r+.7152*g+.0722*b
}
for(const [theme,p] of Object.entries({day,night})){
  test(theme+" · contrast",()=>{
    function ratio(a,b,min=4.5){
      const x=luminance(p[a]),y=luminance(p[b])
      const value=(Math.max(x,y)+.05)/(Math.min(x,y)+.05)
      assert.ok(value>=min,a+" on "+b+" "+value)
      return value.toFixed(2)
    }
    for(const surface of ["pageColor","surfaceColor","softAccent"]){
      for(const text of ["primaryText","mutedColor","accentText"])ratio(text,surface)
    }
    ratio("warm","surfaceColor")
    ratio("danger","dangerBg")
    ratio("danger","pageColor")
    ratio("onAccent","accentPressed")
    console.log(theme,["primaryText","mutedColor","accentText"].map(k=>ratio(k,"pageColor")),ratio("onAccent","accentColor"),ratio("lineColor","pageColor",3),ratio("lineColor","surfaceColor",3))
  })
}
test("preferences fall back independently, local dates and paragraphs",()=>{
  assert.deepEqual(readPreferences({getItem(){throw Error()}}),{mode:"system",size:1,reduce:false})
  assert.deepEqual(readPreferences({getItem:()=>JSON.stringify({size:2,mode:"unknown",reduce:true})}),{mode:"system",size:2,reduce:true})
  const now=new Date(2026,0,1,1)
  assert.equal(displayDate(now.toISOString(),now),"Сегодня")
  assert.equal(displayDate(new Date(2025,11,31,23).toISOString(),now),"Вчера")
  const text="Друг попросил помочь. ".repeat(14).trim()
  assert.equal(paragraphs(text).replaceAll("\n\n"," "),text)
})
test("plain-language instructions across generation, discussion, story and follow-up",()=>{
  const question="Я обещал помочь другу. Можно ли отказаться?"
  const generation=generationMessages({mode:"topic",category:"MORALITY",customTopic:question,recentTopics:[]},"")
  const story={topic:question,length:3,events:[]}
  const final={...story,events:["Позвонил","Помог","Вернулся"].map(action=>({action,kind:"a"}))}
  for(const prompt of [dialogueVoice,generation[0].content,...[story,final,{...final,discussion:{question,turns:[]}}].map(c=>storyPlan(c).messages[0].content)]){
    assert.match(prompt,/короткими предложениями/)
    assert.match(prompt,/Цитаты оставляй на языке автора/)
  }
  assert.match(dialoguePlan({question,messages:[{role:"user",text:"Объясни последнюю мысль проще, на примере."}]}).task,/без терминов/)
})
