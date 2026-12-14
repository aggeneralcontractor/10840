// Screenshot every visible tab of a project portal for review.
// Usage (from the repo root): node tools/shot.js <slug> <outdir>
const {chromium}=require('playwright');const path=require('path');
(async()=>{const [slug,out]=process.argv.slice(2);const url='file://'+path.resolve(slug,'index.html');
const b=await chromium.launch();const p=await b.newPage({viewport:{width:1280,height:900},deviceScaleFactor:1});
const errs=[];p.on('pageerror',e=>errs.push(String(e)));
await p.goto(url);await p.waitForTimeout(800);
const tabs=await p.$$eval('nav.tabs button',bs=>bs.filter(b=>!b.hidden).map(b=>b.dataset.t));
for(const t of tabs){await p.evaluate(t=>document.querySelector(`nav.tabs button[data-t="${t}"]`).click(),t);await p.waitForTimeout(400);await p.evaluate(()=>window.scrollTo(0,0));await p.screenshot({path:`${out}/${slug}_${t}.png`,fullPage:true});}
const m=await b.newPage({viewport:{width:390,height:844},deviceScaleFactor:1});await m.goto(url);await m.waitForTimeout(600);await m.screenshot({path:`${out}/${slug}_mobile.png`,fullPage:false});
console.log(JSON.stringify({tabs,errors:errs}));await b.close();})();
