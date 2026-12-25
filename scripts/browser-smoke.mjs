import {createRequire} from 'node:module';import assert from 'node:assert/strict';import {createApp} from '../server.mjs';
const require=createRequire(import.meta.url);const {chromium}=require('playwright');
const app=createApp();await new Promise(r=>app.listen(0,'127.0.0.1',r));let browser;
try{
 browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:390,height:844}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:'+app.address().port);
 await page.getByRole('button',{name:/Sunday family visit/}).click();await page.waitForFunction(()=>document.querySelector('#translated').value.length>5);
 assert.match(await page.locator('#status').innerText(),/Fictional example|Offline example/);
 assert.equal(await page.locator('#source').inputValue(),'te-IN');assert.equal(await page.locator('#target').inputValue(),'hi-IN');
 assert.match(await page.locator('#translated').inputValue(),/रविवार/);
 assert.match(await page.locator('#provenance').innerText(),/Fictional example/);
 assert.equal(await page.locator('#translate').isDisabled(),true);
 await page.screenshot({path:'docs/mobile-demo.png',fullPage:true});
 await page.getByRole('button',{name:/Message from home/}).click();await page.waitForFunction(()=>document.querySelector('#source').value==='hi-IN');
 assert.match(await page.locator('#translated').inputValue(),/బిడ్డా/);
 await page.locator('#original').fill('Edited caption');assert.equal(await page.locator('#translated').inputValue(),'');
 assert.equal(await page.locator('#translate').isDisabled(),true);
 await page.getByRole('button',{name:'Clear locally'}).click();assert.equal(await page.locator('#original').inputValue(),'');assert.equal(await page.locator('#translated').inputValue(),'');
 const desktop=await browser.newPage({viewport:{width:1280,height:900}});await desktop.goto('http://127.0.0.1:'+app.address().port);
 await desktop.getByRole('button',{name:/Sunday family visit/}).click();await desktop.waitForFunction(()=>document.querySelector('#translated').value.length>5);
 await desktop.screenshot({path:'docs/desktop-demo.png',fullPage:true});assert.equal(errors.length,0,errors.join('; '));
 console.log('PASS: mobile and desktop Chromium; both language directions, offline labels, reviewed edit invalidation and local clearing.');
}finally{await browser?.close();app.close();}

