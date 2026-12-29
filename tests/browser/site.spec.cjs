const {test,expect,sayHello}=require('./fixtures.cjs');

for(const width of [1440,393])test(`home identity at ${width}px`,async({page,request},info)=>{
 await page.setViewportSize({width,height:852});
 await page.route('**/api/lab/hermes-chat/session',route=>route.fulfill({json:{available:false,authenticated:false}}));
 await page.goto('/');await page.evaluate(()=>document.fonts.ready);
 const brand=page.locator('a.brand,a.site-brand');
 // The name is written on the sky: no badge, no picture.
 await expect(brand).toHaveText('sato agents lab');await expect(brand.locator('img')).toHaveCount(0);
 const style=await brand.evaluate(el=>{const s=getComputedStyle(el);return {background:s.backgroundColor,font:s.fontFamily,height:el.getBoundingClientRect().height};});
 expect(style.background).toBe('rgba(0, 0, 0, 0)');expect(style.font).toContain('Shippori Mincho');expect(style.height).toBeGreaterThanOrEqual(24);
 await expect(page.locator('a[href="/dashboard"],a[href="/lab"],a[href="/orb"],a[href="/models"]')).toHaveCount(0);
 expect(await page.locator('noscript').textContent()).not.toContain('/dashboard');
 await expect(page.locator('body')).toHaveAttribute('data-ready','true',{timeout:45000});await sayHello(page);
 await page.screenshot({path:info.outputPath('home.png')});
 for(const url of ['/dashboard','/kanbagent','/fluxos','/login','/lab','/orb','/models'])expect((await request.get(url)).status()).toBe(404);
});
