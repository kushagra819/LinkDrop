const {chromium}=require('./.local-tests/node_modules/playwright');
const assert=require('node:assert/strict');
(async()=>{
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking']});
try{
 const p=await browser.newPage({viewport:{width:1366,height:900}});
 const origin='http://127.0.0.1:3218';
 await p.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
 p.setDefaultTimeout(6000);
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.on('dialog',d=>d.accept());
 const button=name=>p.getByRole('button',{name,exact:true}).first();
 const click=name=>button(name).click();
 const see=text=>p.getByText(text,{exact:false}).first().waitFor();
 const width=async()=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 await p.goto(origin+'/studio');
 await see('LinkDrop');await click('Admin');await see('Workspace usage');
 await click('Plans');await click('Switch to Studio');await see('Studio plan selected');
 await click('Team');await p.getByPlaceholder('Alex Chen').fill('Test User');await click('Add member');
 await p.getByLabel('Role for Test User').selectOption('Editor');
 await p.reload();await click('Admin');await click('Team');await see('Test User');
 await p.getByLabel('Preview role').selectOption('Viewer');
 assert.ok(await p.getByLabel('Role for Test User').isDisabled());
 await p.getByLabel('Preview role').selectOption('Owner');
 await click('Remove Test User');await p.getByText('Test User',{exact:true}).waitFor({state:'hidden'});
 for(const name of ['Automations','Inbox','Contacts','Templates','Analytics','Schedule','Notifications','Settings','Admin']){
 await p.locator('#studio-nav button').filter({hasText:name}).click();await width();
 }
 await click('Settings');
 const exported=p.waitForEvent('download');
 await click('Export workspace');
 const download=await exported;
 const copy=JSON.parse(require('node:fs').readFileSync(await download.path(),'utf8'));
 assert.equal(copy.workspace.control.plan,'Studio');
 await click('Erase workspace data');
 assert.ok(await button('Confirm erasure').isDisabled());
 await p.getByLabel('Type ERASE to confirm').fill('ERASE');
 await Promise.all([p.waitForEvent('load'),click('Confirm erasure')]);
 await click('Admin');await see('Free');
 assert.equal(await p.evaluate(()=>localStorage.getItem('pingvale.local.v1')),null);
 console.log('Owner export, confirmation guard and local erasure passed');
 await p.setViewportSize({width:390,height:844});await width();
 console.log('Studio desktop navigation, roles, plans, team and mobile width passed');
 await p.goto(origin+'/platform');await see('Amber Goods');await width();
 const action=async name=>{await click(name);await p.getByPlaceholder('Reason for audit log').fill('Local QA');await click('Confirm '+name);await button('Confirm '+name).waitFor({state:'hidden'})};
 await action('Pause');await button('Resume').waitFor();await p.reload();await action('Resume');
 await click('Billing');
 if(await button('Draft').isEnabled())await action('Draft');
 await see('Drafted');await width();
 await click('Audit log');await p.getByLabel('Search').fill('Local QA');await see('Resume · Amber Goods');await width();
 await p.setViewportSize({width:1440,height:900});await click('Health');await see('Responding');await click('Refresh');await width();
 await click('Customers');await p.getByLabel('Search').fill('Moss');await see('Moss Coffee');
 assert.equal(await p.getByText('Amber Goods',{exact:true}).count(),0);
 assert.deepEqual(errors,[]);
 console.log('Platform customers, billing, history, health and mobile passed');
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
