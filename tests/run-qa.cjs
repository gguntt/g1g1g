// Reproducible HTTP regression gate. Native dialogs are never operated.
// node tests/run-qa.cjs <playwright-path>
const {spawn}=require('node:child_process'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),out=path.join(__dirname,'qa-results');
fs.mkdirSync(out,{recursive:true});
const scripts=['editor-smoke.cjs','editor-combine.cjs','editor-history-preview.cjs','editor-fallback.cjs','bug-regressions.cjs','full-flow.cjs'];
const results=[];
function run(script,round){return new Promise((resolve,reject)=>{
 const args=[path.join(__dirname,script),process.argv[2]||'playwright'];
 if(script==='editor-fallback.cjs')args.push('--http-only');
 if(script==='full-flow.cjs')args.push(String(round));
 const log=fs.createWriteStream(path.join(out,`round-${round}-${script}.log`));
 const child=spawn(process.execPath,args,{cwd:root,env:{...process.env,QA_URL:process.env.QA_URL||'http://127.0.0.1:8766'},windowsHide:true});
 for(const s of [child.stdout,child.stderr])s.on('data',data=>{process.stdout.write(data);log.write(data);});
 child.on('error',reject);child.on('exit',code=>{log.end();results.push({round,script,exitCode:code});fs.writeFileSync(path.join(out,'summary.json'),JSON.stringify({scope:'HTTP; desktop and emulated mobile; native picker boundaries injected; file:// excluded',results},null,2));code===0?resolve():reject(Error(`${script} failed with ${code}`));});
});}
(async()=>{for(let round=1;round<=2;round++){console.log('START ROUND',round);for(const script of scripts){console.log('START',script);await run(script,round);}console.log('ROUND PASSED',round);}console.log('TWO CONSECUTIVE HTTP ROUNDS PASSED');})().catch(e=>{console.error(e);process.exitCode=1;});
