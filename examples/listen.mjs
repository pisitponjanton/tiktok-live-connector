import {WebSocket} from 'ws';
import {options} from '../src/config/settings.mjs';

const config=options();
const url='ws://'+config.host+':'+config.port;
const connection=new WebSocket(url,{handshakeTimeout:3000});
connection.on('open',()=>console.log('Connected to local TikTok WSS relay:',url));
connection.on('message',data=>{
 try{
  const event=JSON.parse(data.toString());
  if(event.type==='rawFrame'){
   console.log(JSON.stringify({type:'rawFrame',timestamp:event.timestamp,roomId:event.roomId,base64Bytes:event.data?.payload?.length||0}));
  }else{
   console.log(JSON.stringify(event));
  }
 }catch(e){console.error('Invalid local message:',e.message)}
});
connection.on('error',e=>{
 console.error('Local relay unavailable:',e.message);
 process.exitCode=1;
});
connection.on('close',()=>console.log('Relay connection closed'));
process.once('SIGINT',()=>connection.close());
