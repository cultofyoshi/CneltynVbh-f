export const day = {
  pageColor:"#F8F7F1", surfaceColor:"#FFFEFA", primaryText:"#192D27", mutedColor:"#465D54",
  accentColor:"#174F42",accentPressed:"#0C392F",accentText:"#155443",onAccent:"#FFFFFF",
  softAccent:"#E0EDE3",surfacePressed:"#C9DFD2",lineColor:"#778A80",
  danger:"#992B28",dangerBg:"#FCE9E4",warm:"#87471D"
}
export const night:typeof day = {
  pageColor:"#141C1A",surfaceColor:"#202D29",primaryText:"#FAF6EB",mutedColor:"#C0D2C9",
  accentColor:"#A3DBC2",accentPressed:"#7BB79D",accentText:"#ADE2CA",onAccent:"#0B3227",
  softAccent:"#2A433A",surfacePressed:"#3B574D",lineColor:"#8EA59A",
  danger:"#FFB7A9",dangerBg:"#492729",warm:"#F7BE80"
}
export type Preferences = {mode:"system"|"day"|"night";size:1|1.35|2;reduce:boolean}
export const readingKey="paradox.reading.v1"
export function readPreferences(storage:{getItem(k:string):string|null}):Preferences {
  let v
  try {v=JSON.parse(storage.getItem(readingKey)||"{}")} catch {}
  return {mode:["day","night"].includes(v?.mode)?v.mode:"system",size:[1.35,2].includes(v?.size)?v.size:1,reduce:v?.reduce===true}
}
export function displayDate(iso:string,now=new Date()){
  const d=new Date(iso)
  const yesterday=new Date(now.getFullYear(),now.getMonth(),now.getDate()-1)
  if(d.toDateString()===now.toDateString())return "Сегодня"
  if(d.toDateString()===yesterday.toDateString())return "Вчера"
  return d.getDate()+" "+"января февраля марта апреля мая июня июля августа сентября октября ноября декабря".split(" ")[d.getMonth()]+
    (d.getFullYear()===now.getFullYear()?"":" "+d.getFullYear()+" года")
}
export function paragraphs(text:string){
  if(text.includes("\n")||text.length<190)return text
  const lines:string[]=[]
  for(const sentence of text.split(/([.!?…]+ +)/)){
    if(!lines.length || (lines[lines.length-1].length>=135 && !/^[.!?…]/.test(sentence)))lines.push("")
    lines[lines.length-1]+=sentence
  }
  return lines.map(t=>t.trim()).filter(Boolean).join("\n\n")
}
