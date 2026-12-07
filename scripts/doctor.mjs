import {options} from '../src/config/settings.mjs';
import {findBrowser} from '../src/platform/browser.mjs';
import net from 'node:net';
import fs from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import path from 'node:path';
let failed=false;
function check(name,ok,detail=''){console.log(`${ok?'OK':'FAIL'} ${name} ${detail}`);if(!ok)failed=true;}
check('Platform',['darwin','linux','win32'].includes(process.platform),`${process.platform} ${process.arch}`);
check('Node',Number(process.versions.node.split('.')[0])>=24,process.version);
const config=options();
const browser=findBrowser(config);check('Browser',!!browser,browser||'not found');
for(const name of ['playwright','ws','ink','react']){try{await import(name);check(name,true);}catch(e){check(name,false,e.message);}}
for(const port of [config.port,config.cdpPort]){await new Promise(resolve=>{const s=net.createServer();s.once('error',e=>{check('Port '+port,false,e.code);resolve();});s.listen(port,'127.0.0.1',()=>s.close(()=>{check('Port '+port,true);resolve();}));});}
try{const dir=path.dirname(config.chromeProfile);await fs.mkdir(dir,{recursive:true});const file=path.join(dir,'.doctor-'+randomUUID());await fs.writeFile(file,'ok',{flag:'wx'});await fs.unlink(file);check('Write permission',true);}catch(e){check('Write permission',false,e.message);}
console.log('Headless:',config.chromeHeadless);process.exitCode=failed?1:0;
