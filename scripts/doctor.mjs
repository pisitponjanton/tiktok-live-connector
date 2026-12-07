import {options} from '../src/config/settings.mjs';
import {findBrowser} from '../src/platform/browser.mjs';
import {spawnSync} from 'node:child_process';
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
if(browser){
 const version=spawnSync(browser,['--version'],{encoding:'utf8',timeout:5000});
 check('Browser executable',version.status===0,(version.stdout||version.stderr||version.error?.message||'').trim());
 if(process.platform==='linux'){
  const libs=spawnSync('ldd',[browser],{encoding:'utf8',timeout:5000});
  const missing=(libs.stdout||'').split('\n').filter(x=>x.includes('not found'));
  check('Browser libraries',missing.length===0,missing.join('; ')||'No missing libraries reported');
  try{const restricted=(await fs.readFile('/proc/sys/kernel/apparmor_restrict_unprivileged_userns','utf8')).trim();if(restricted==='1' && browser.includes('ms-playwright')){check('AppArmor browser compatibility',false,'Playwright Chromium may be blocked; run bash setup.sh to install system Chrome on Ubuntu x64, or consult your administrator.');}else if(restricted==='1')console.log('NOTE AppArmor user namespace restrictions active; system browser sandbox still requires runtime verification.');}catch{}
 }
 console.log('NOTE Browser launch/CDP not tested by doctor.');
}
for(const name of ['playwright','ws','ink','react']){try{await import(name);check(name,true);}catch(e){check(name,false,e.message);}}
for(const port of [config.port,config.cdpPort]){await new Promise(resolve=>{const s=net.createServer();s.once('error',e=>{check('Port '+port,false,e.code);resolve();});s.listen(port,'127.0.0.1',()=>s.close(()=>{check('Port '+port,true);resolve();}));});}
try{const dir=path.dirname(config.chromeProfile);await fs.mkdir(dir,{recursive:true});const file=path.join(dir,'.doctor-'+randomUUID());await fs.writeFile(file,'ok',{flag:'wx'});await fs.unlink(file);check('Write permission',true);}catch(e){check('Write permission',false,e.message);}
console.log('Headless:',config.chromeHeadless);process.exitCode=failed?1:0;
