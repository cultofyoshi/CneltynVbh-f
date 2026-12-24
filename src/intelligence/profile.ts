import {buildPersonalityProfile} from "../personalityProfile.ts"
import type {CompletedPassage as Entry} from "../personalityMemory.ts"
import {categoryTitles,dilemmas,type Category} from "../dilemmas.ts"
import {resolveDilemma} from "../generatedDilemmas.ts"
import type {ClassicAnswer} from "../classicMemory.ts"
import type {MemoryStorage} from "../versionedMemory.ts"
import type {Story} from "../consequences/engine.ts"

export const profileKey="paradox.insights.v1"
export const defaults={enabled:true,home:true,share:false,stories:false,excluded:[] as string[],selected:[] as string[],
  yes:[] as string[],no:[] as string[],notes:[] as string[],seen:[] as string[],later:[] as string[],reset:""}
export type Settings=typeof defaults
export function settings(store:MemoryStorage):Settings{
  try{
    const v=JSON.parse(store.getItem(profileKey)||"{}")
    if(!validSettings({...defaults,...v}))throw Error()
    return {...defaults,...v}
  }catch{return {...defaults,enabled:false,home:false}}
}
export function validSettings(v:any){
  return v&&Object.keys(v).length===Object.keys(defaults).length&&Object.keys(defaults).every(k=>
    Array.isArray(defaults[k])?Array.isArray(v[k])&&v[k].every(x=>typeof x==="string"):typeof v[k]===typeof defaults[k])
}
export type Insight={id:string;type:string;title:string;description:string;evidenceIds:string[];sampleSize:number;
  period:string[];level:string;createdAt:string;algorithmVersion:number;axis?:string}
const topics=Object.keys(categoryTitles) as Category[]
export function portrait(entries:Entry[],cfg=defaults,now=new Date().toISOString()){
  const ordered=entries.filter(e=>cfg.enabled&&!cfg.excluded.includes(e.id)&&e.completedAt>cfg.reset)
    .sort((a,b)=>a.completedAt.localeCompare(b.completedAt))
  const profile=buildPersonalityProfile(ordered)
  const latest=ordered.filter(e=>profile.history[e.dilemmaId].slice(-1)[0].id===e.id)
  const insights:Insight[]=[]
  function add(type:string,title:string,description:string,rows:Entry[],axis?:string){
    const evidenceIds=rows.map(e=>e.id)
    const id=JSON.stringify([type,axis,evidenceIds])
    if(!rows.length||cfg.no.includes(id))return
    insights.push({id,type,title,description,evidenceIds,axis,sampleSize:rows.length,algorithmVersion:1,createdAt:now,
      period:[rows[0].completedAt,rows[rows.length-1].completedAt],level:type==="pattern"?"Повторяющийся выбор":type==="axis"?"Небольшая выборка":"Факты из ответов"})
  }
  for(const {axis,principles} of profile.distribution){
    const [a,b]=[...principles].sort((a,b)=>b.count-a.count)
    const rows=latest.filter(e=>a.passageIds.includes(e.id)||b.passageIds.includes(e.id))
    const n=rows.length
    if(!n)continue
    const name=a.label+" и "+b.label
    const preference=n>=5&&a.count/n>=0.7
    add(preference?"pattern":n>=3?"axis":"fact",name[0].toUpperCase()+name.slice(1),
      "В итоговых решениях за «"+a.label+"» — "+a.count+" из "+n+", за «"+b.label+"» — "+b.count+" из "+n+"."+
      (preference?" В этих ситуациях ты чаще выбирал первый принцип.":n<3?" Пока это отдельные решения.":b.count?" В разных условиях выбор различался.":" Это выбор в этих ситуациях."),rows,axis)
    if(n>=6){
      const early=rows.slice(0,3),late=rows.slice(-3)
      const count=(r:Entry[])=>r.filter(e=>a.passageIds.includes(e.id)).length
      if(Date.parse(late[0].completedAt)-Date.parse(early[2].completedAt)>=7*86400000&&Math.abs(count(early)-count(late))>=2)
        add("trend","Что изменилось","За «"+a.label+"» в первых трёх ситуациях — "+count(early)+", в последних трёх — "+count(late)+". Условия вопросов различались.",[...early,...late],axis)
    }
  }
  const boundary=latest.find(e=>e.principleBoundary)
  if(boundary)add("boundary","Цена обещания","В трёх вариантах с разной затратой времени ты "+(new Set(boundary.principleBoundary.choices).size>1?"выбрал разные действия.":"сохранил выбор.")+" Твоё объяснение доступно в записи.",[boundary])
  const recent=ordered.slice(-5),changed=recent.filter(e=>e.finalPosition!==e.initialPosition)
  if(changed.length)add("revision","Что изменилось","В последних прохождениях исходный и итоговый выбор различались "+changed.length+" раз из "+recent.length+". Причина из этого не следует.",recent)
  const counts=topics.map(category=>({category,n:latest.filter(e=>e.category===category).length})).sort((a,b)=>a.n-b.n)
  const rare=counts[0],often=counts[counts.length-1]
  if(latest.length)add("topic","Мои темы","Разных вопросов по теме «"+categoryTitles[often.category]+"» — "+often.n+", по теме «"+categoryTitles[rare.category]+"» — "+rare.n+".",latest)
  const score=(i:Insight)=>Number(cfg.yes.includes(i.id))*10+Number(i.type==="pattern")*5+Number(i.type==="trend")*3+Number(!!i.axis)+Math.min(i.sampleSize,50)/100
  return {ordered,latest,profile,counts,insights:insights.sort((a,b)=>score(b)-score(a))}
}
export function metrics(entries:Entry[],classics:ClassicAnswer[],stories:Story[]){
  const p=buildPersonalityProfile(entries),unique=p.uniqueDilemmaCount+new Set(classics.map(c=>c.experimentId)).size
  return {total:entries.length+classics.length,unique,repeats:entries.length+classics.length-unique,
    ai:entries.filter(e=>e.generatedDilemma).length,inside:p.revisions,completed:stories.filter(s=>s.final).length,
    between:Object.values(p.history).reduce((n,list)=>n+list.filter((e,i)=>i&&e.finalPosition!==list[i-1].finalPosition).length,0)}
}
export function recommend(entries:Entry[],cfg:Settings,previous="",random=Math.random,now=Date.now(),stories:Story[]=[]){
  const personal=cfg.enabled&&cfg.home
  const p=portrait(entries,cfg)
  const axis=p.insights.find(i=>i.type==="pattern"||i.axis&&cfg.yes.includes(i.id))?.axis
  const list=[...dilemmas,...(personal?p.latest:[]).filter(e=>e.generatedDilemma).map(e=>e.generatedDilemma)]
  const recently=(id:string)=>cfg.seen.slice(-6).includes(id)
  const pool=list.filter(d=>d.id!==previous)
  const offset=Math.floor(random()*pool.length)
  const options=pool.map((d,i)=>{
    const attempts=p.profile.history[d.id]||[],prior=attempts[attempts.length-1]
    const age=prior?(now-Date.parse(prior.completedAt))/86400000:0
    const repeat=personal&&age>=21
    const rare=p.counts.find(c=>c.category===d.category).n===0
    const related=axis&&d.philosophy?.axis===axis
    const story=cfg.stories&&stories.some(s=>cfg.selected.includes(s.id)&&s.category===categoryTitles[d.category])
    const score=((offset-i+pool.length)%pool.length===0?0.99:((i-offset+pool.length)%pool.length)/pool.length*0.9)+(personal?((prior?(repeat?6:-5)-Math.min(3,attempts.length)*0.3:related?5:rare?3:story?2:1)
      -(recently(d.id)?20:0)-(cfg.later.includes(d.id)?50:0)):0)
    return {d,score,prior:repeat?prior:undefined,reason:!personal?"Случайный выбор из каталога.":repeat?"С последнего ответа прошёл как минимум 21 день. Попробуй без подсказки.":prior?"Ты уже исследовал этот вопрос.":related?"Здесь знакомые принципы сталкиваются в других условиях.":rare?"Эта тема ещё не встречалась в учтённых ответах.":story?"Тема связана с выбранной историей.":"Ты ещё не отвечал на этот вопрос."}
  })
  return options.sort((a,b)=>b.score-a.score)[0]
}
