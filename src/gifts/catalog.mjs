import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
const file = fileURLToPath(new URL("../../data/gifts/catalog.json",import.meta.url));
const seed = fileURLToPath(new URL("../../data/gifts/seed.json",import.meta.url));
let index = new Map();
function image(value) {
  const u=value?.url_list?.find(x=>typeof x==="string" && x.startsWith("https://"));
  if (!u) return undefined;
  try { const url=new URL(u); if(url.username||url.password)return; return url.href; } catch {}
}
function build(rows) {
  if(!Array.isArray(rows)||!rows.length||rows.length>20000)throw Error("Invalid catalog size");
  const next=new Map();
  for(const g of rows) {
    if(!g||!Number.isSafeInteger(g.id)||g.id<=0||typeof g.name!=="string"||!Number.isSafeInteger(g.diamond_count)||g.diamond_count<0)throw Error("Invalid gift record");
    const r={id:g.id,name:g.name,diamond_count:g.diamond_count,combo:typeof g.combo==="boolean"?g.combo:undefined,resource_id:Number.isSafeInteger(g.resource_id)?g.resource_id:undefined,primary_effect_id:Number.isSafeInteger(g.primary_effect_id)?g.primary_effect_id:undefined};
    for(const k of ["image","icon"]){const u=image(g[k]);if(u)r[k]={url_list:[u]};}
    const key=String(r.id), list=next.get(key)||[];
    if(!list.some(x=>JSON.stringify(x)===JSON.stringify(r)))list.push(r);
    next.set(key,list);
  }
  return next;
}
export function listCatalog(){return [...index.values()].flat();}
export function summary(){return {rows:listCatalog().length,unique:index.size};}
export function initCatalog(){index=build(JSON.parse(fs.readFileSync(seed,"utf8")).gifts);if(fs.existsSync(file)){const j=JSON.parse(fs.readFileSync(file,"utf8"));const next=build(j.gifts);for(const [k,v] of next)index.set(k,v);}return summary();}
export function saveCatalog(rows){const next=build(rows);const merged=new Map(index);for(const [k,v] of next)merged.set(k,v);const tmp=file+"."+randomUUID()+".tmp";try{fs.writeFileSync(tmp,JSON.stringify({gifts:[...merged.values()].flat()}),{flag:"wx",mode:0o600});fs.renameSync(tmp,file);}finally{fs.rmSync(tmp,{force:true});}index=merged;return summary();}
export function enrichGift(e){
  if(e.type!=="gift")return e;
  const rows=index.get(String(e.giftId))||[];
  const matches=rows.filter(g=>(!e.giftName||g.name===e.giftName)&&(e.diamondCount==null||String(g.diamond_count)===String(e.diamondCount)));
  if(matches.length!==1)return {...e,catalogStatus:rows.length?"ambiguous-or-mismatch":"missing"};
  const g=matches[0];
  return {...e,giftName:e.giftName||g.name,diamondCount:e.diamondCount??String(g.diamond_count),combo:g.combo,giftImage:image(g.image),giftIcon:image(g.icon),resourceId:g.resource_id,primaryEffectId:g.primary_effect_id,catalogStatus:"matched"};
}
