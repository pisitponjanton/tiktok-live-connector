import React, {useEffect,useState} from "react";
import {render,Box,Text,useInput,useStdout} from "ink";
import {formatEvent,formatSystem} from "../logging/console-format.mjs";
const h=React.createElement;
export function createDashboard({room,status,quit}) {
  const buffers=[[],[],[]], limits=[500,500,200];
  let viewers=null,likes=null,gifts=0,received=0,rate=0,last=0,lastRate=Date.now(),closed=false;
  function push(i,line){buffers[i].push(line);if(buffers[i].length>limits[i])buffers[i].shift();}
  function App(){
    const {stdout}=useStdout();
    const [tick,update]=useState(0),[focus,setFocus]=useState(0),[view,setView]=useState(0),[offset,setOffset]=useState(0),[filter,setFilter]=useState(0),[help,setHelp]=useState(false);
    const filters=["all","GIFT","LIKE","MEMBER","SOCIAL","SUBSCRIBE"];
    const [snapshot,setSnapshot]=useState(()=>buffers.map(b=>b.slice()));
    useEffect(()=>{const timer=setInterval(()=>{const now=Date.now();if(now-lastRate>=1000){rate=Math.round((received-last)*1000/(now-lastRate));last=received;lastRate=now;}update(x=>x+1);setSnapshot(buffers.map(b=>b.slice()));},100);return()=>clearInterval(timer);},[]);
    useInput((input,key)=>{
      if(input==="q"||input==="Q"||key.ctrl&&input==="c"){quit();return;}
      if(key.tab){setFocus(x=>(x+1)%3);setOffset(0);}
      if(input==="c"){buffers[focus].length=0;setSnapshot(b=>b.map((v,i)=>i===focus?[]:v));setOffset(0);}
      if(input==="f"){setFilter(x=>(x+1)%filters.length);setOffset(0);}
      if(input==="h")setHelp(x=>!x);
      if(/^[1-4]$/.test(input)){setView(Number(input)-1);if(input!=="1")setFocus(Number(input)-2);setOffset(0);}
      if(key.upArrow){setOffset(x=>Math.min(x+1,Math.max(0,snapshot[focus].length-1)));}
      if(key.downArrow)setOffset(x=>Math.max(0,x-1));
    });
    const s=status(),wide=(stdout.columns||80)>=100,rows=Math.max(3,Math.floor(((stdout.rows||24)-12)/(wide?2:3)));
    const panel=(i,title,n)=>{let lines=snapshot[i];if(i===1&&filter)lines=lines.filter(l=>l.includes("[EVENT] "+filters[filter]+" |"));const end=Math.max(0,lines.length-(focus===i?offset:0));return h(Box,{key:i,flexDirection:"column",flexGrow:1,flexBasis:0,borderStyle:"single",borderColor:focus===i?"cyan":"gray",paddingX:1},h(Text,{bold:true,color:focus===i?"cyan":"white"},title),...Array.from({length:n},(_,j)=>h(Text,{key:j,wrap:"truncate-end",color:i===2?"gray":undefined},lines.slice(Math.max(0,end-n),end)[j]||" ")));};
    return h(Box,{flexDirection:"column"},h(Text,{bold:true,color:"cyan"},"TikTok WSS Connector  "+room),h(Text,{color:s.webcastConnected?"green":"yellow"},(s.webcastConnected?"LIVE / WSS connected":"Waiting / disconnected")+" | "+s.uptimeSeconds+"s | clients "+s.clients+" | dropped "+s.dropped),h(Text,null,"Viewers "+(viewers??"-")+" | Likes "+(likes??"-")+" | Gift messages "+gifts+" | Events/s "+rate),
      view?h(Box,null,panel(view-1,["COMMENTS","EVENTS ["+filters[filter]+"]","SYSTEM"][view-1],Math.max(3,(stdout.rows||24)-10))):h(Box,{flexDirection:"column"},h(Box,{flexDirection:wide?"row":"column"},panel(0,"COMMENTS",rows),panel(1,"EVENTS ["+filters[filter]+"]",rows)),panel(2,"SYSTEM",rows)),
      h(Text,{color:"gray",wrap:"truncate-end"},"Q quit  Tab focus  F filter  C clear  1-4 view  H help"),help?h(Text,{color:"yellow"},"Up/Down scroll | Clear affects display only | ICT (UTC+7) timestamps"):null);
  }
  const instance=render(h(App),{exitOnCtrlC:false,patchConsole:false});
  return {system(row){push(2,formatSystem(row));},event(e){received++;if(e.type==="viewerCount"){viewers=e.payload?.viewerCount;return;}if(e.type==="like"&&e.payload?.totalLikeCount!=null)likes=e.payload.totalLikeCount;if(e.type==="gift"&&!e.initial)gifts++;push(e.type==="comment"?0:1,formatEvent(e));},close(){if(!closed){closed=true;instance.unmount();}}};
}
