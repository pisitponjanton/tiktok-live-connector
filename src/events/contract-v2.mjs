const number = v => v == null || v === "" || !Number.isSafeInteger(Number(v)) ? undefined : Number(v);
const flag = v => v === "1" || v === 1 || v === true ? true : v === "0" || v === 0 || v === false ? false : undefined;
export function toV2(e) {
  const p = e.payload || {};
  const base = {version:2,type:e.type,timestamp:e.at,roomId:e.roomId ?? null};
  if(e.type === "connectorStatus") {
    const {schemaVersion,type,at,roomId,...data}=e;
    return {...base,data};
  }
  const meta={...base,sessionId:e.sessionId,id:e.messageId,initial:e.initial,experimental:e.experimental,verified:e.verified,actionable:e.actionable};
  if(e.type === "rawFrame") return {...meta,data:{encoding:e.encoding,payload:e.payload}};
  const user = {id:p.userId == null ? undefined : String(p.userId),username:p.username,nickname:p.nickname};
  let type=e.type,data={};
  switch(type) {
    case "comment": data={comment:p.comment}; break;
    case "gift": data={giftId:p.giftId == null ? undefined : String(p.giftId),giftName:p.giftName,repeatCount:number(p.repeatCount),repeatEnd:flag(p.repeatEnd),groupId:p.groupId == null ? undefined : String(p.groupId),diamondCount:number(p.diamondCount),combo:flag(p.combo),giftImage:p.giftImage,giftIcon:p.giftIcon,resourceId:number(p.resourceId),primaryEffectId:number(p.primaryEffectId),catalogStatus:p.catalogStatus}; break;
    case "like": data={count:number(p.likeCount),total:number(p.totalLikeCount)}; break;
    case "member": data={memberCount:number(p.memberCount)}; break;
    case "viewerCount": data={count:number(p.viewerCount)}; break;
    case "social": if(["follow","share"].includes(p.socialType)) type=p.socialType; else data={action:number(p.action)}; break;
    case "unknown": data={method:e.method,fieldLayout:p.fieldLayout}; break;
  }
  return {...meta,type,...(Object.values(user).some(v=>v!==undefined)?{user}:{}),data};
}
