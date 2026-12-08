// uso: NODE_PATH=$(npm root -g) node comunicazioni/render-storia.js comunicazioni/storia-template.html out.png
const {chromium}=require('playwright'),path=require('path');
(async()=>{const [src,out]=process.argv.slice(2);
const b=await chromium.launch();const p=await b.newPage({viewport:{width:1080,height:1920}});
await p.goto('file://'+path.resolve(src));await p.waitForTimeout(500);
await p.screenshot({path:out});await b.close();console.log('ok',out)})();
