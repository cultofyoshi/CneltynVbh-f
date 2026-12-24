import {dailyReset} from "../cloud.ts"
import {reviewPairing, reviewFetch, cancelJob} from "../connection.ts"
import {cloudRequest,isCloud,storyLimits} from "../cloud.ts"
import {validContext,validResult,type Context,type Result} from "./protocol.ts"

export function provider(){
  const url=reviewPairing()?.endpoint || (globalThis as any).__paradoxReviewUrl || ""
  return isCloud(url)?"Cloudflare Workers AI":url.split("/v2/")[0]
}
export const offline="Ответ не пришёл. Проверь соединение."
export function storyRequest(c:Context,requestId?:string){
  let closed=false,cancel:()=>void
  const pair=reviewPairing()
  const url=(pair?.endpoint || (globalThis as any).__paradoxReviewUrl || "").replace(/argument-review$/,"stories")
  const headers:Record<string,string>={"Content-Type":"application/json"}
  if(pair?.token)headers.Authorization="Bearer "+pair.token
  async function send():Promise<Result|string>{
    if(!url.endsWith("/v2/stories"))return "Сначала подключи ИИ."
    if(!validContext(c))return "Проверь длину и содержание ответа."
    const data=JSON.stringify(c)
    try{
      if(isCloud(url) && !c.events.length){
        const limits=await storyLimits()
        if(!limits)return "Проверь подключение и поддержку историй на сервере."
        if(limits.daily<c.length+1 || limits.storyHour<c.length+1 || limits.estimatedBudget<(c.length===3?380:690))
          return "По оценке, лимита на всю историю сейчас не хватит. Попробуй позже."
      }
      if(closed)return offline
      let r=isCloud(url)?await cloudRequest(url,data,()=>closed,stop=>cancel=stop,requestId):
        await reviewFetch(url,"POST",headers,data)
      if(r.status===202){
        const id=r.json()?.id
        if(!/^[a-f0-9-]{36}$/.test(id))return offline
        cancel=()=>cancelJob(url,id,headers)
        if(closed){cancel();return offline}
        for(let i=0;i<190 && r.status===202;i++){
          await new Promise(resolve=>setTimeout(resolve,1500))
          if(closed)return offline
          r=await reviewFetch(url+"/"+id,"GET",headers)
        }
        if(r.status===202)cancel()
      }
      if(r.status===599)return "Нет сети. Подключись к интернету."
      if(r.status===429)return "Лимит запросов. Подожди минуту. Если часовой лимит исчерпан, вернись позже."
      if(r.status===460)return dailyReset()
      if(r.status===401)return "Нужно заново подключить ИИ."
      if(r.status===404)return "Проверь версию своего сервера. Для историй нужна 1.6.0."
      if(r.status!==200)return r.status===502?"Не удалось проверить ответ ИИ.":r.status===504?"Время ожидания истекло.":r.status===409?"Запрос уже принят. Повторная отправка потребует ещё одного запроса.":"Сервер временно недоступен."
      const v=r.json()
      return validResult(c,v)?v:"Не удалось проверить ответ ИИ."
    }catch{return offline}
  }
  let pending:Promise<Result|string>
  return {run:()=>pending??(pending=send()),stop(){if(!closed){closed=true;cancel?.()}},closed:()=>closed}
}
