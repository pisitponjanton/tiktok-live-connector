import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {chromium} from 'playwright';
export function findBrowser(config={}) {
 if(config.chromeExecutable) {if(!fs.existsSync(config.chromeExecutable)) throw Error('Configured browser not found'); return config.chromeExecutable;}
 const candidates=process.platform==='darwin'?['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/Applications/Chromium.app/Contents/MacOS/Chromium']:process.platform==='win32'?[process.env.ProgramFiles,process.env['ProgramFiles(x86)'],process.env.LOCALAPPDATA].filter(Boolean).map(p=>path.join(p,'Google','Chrome','Application','chrome.exe')):['/usr/bin/google-chrome-stable','/usr/bin/google-chrome','/usr/bin/chromium','/usr/bin/chromium-browser'];
 for(const name of process.platform==='win32'?['chrome.exe','chromium.exe']:['google-chrome-stable','google-chrome','chromium','chromium-browser']) {try {candidates.push(execFileSync(process.platform==='win32'?'where.exe':'which',[name],{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim().split(/\r?\n/)[0]);}catch{}}
 candidates.push(chromium.executablePath());
 return candidates.find(p=>p&&fs.existsSync(p))||null;
}
