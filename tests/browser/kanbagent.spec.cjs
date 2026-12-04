const {test,expect,login}=require('./fixtures.cjs');

// Casca de app de chat do kanbagent: no computador barra de ícones + lista + conversa; no celular a lista
// é uma tela, a conversa outra (com voltar e sem a barra de baixo), e nada rola de lado.
for(const width of [1440,393])test(`kanbagent chat shell at ${width}px`,async({page})=>{
 await page.setViewportSize({width,height:852});
 await login(page,'/kanbagent/conversas');
 const wide=width>760;
 await expect(page.locator('.kb-rail')).toBeVisible();
 await expect(page.locator('.kb-side')).toBeVisible();
 await expect(page.getByRole('heading',{name:'Fale com o time'})).toBeVisible({visible:wide});
 const overflow=()=>page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
 expect(await overflow()).toBeLessThanOrEqual(0);

 await page.locator('.kb-conv',{hasText:'Mapeador'}).click();
 await expect(page).toHaveURL(/\/kanbagent\/time\/requisitos$/);
 await expect(page.locator('#kb-chat-title')).toHaveText('Mapeador');
 await expect(page.locator('.kb-side')).toBeVisible({visible:wide});
 await expect(page.locator('.kb-rail')).toBeVisible({visible:wide});
 await expect(page.locator('.kb-back')).toBeVisible({visible:!wide});
 const input=page.getByLabel('Mensagem para Mapeador');
 await expect(input).toBeVisible();
 await expect(page.locator('.kb-send')).toBeDisabled();
 await input.fill('oi');
 await expect(page.locator('.kb-send')).toBeEnabled();
 // O compositor fica colado embaixo da tela, inteiro.
 const box=await page.locator('.kb-composer-bar').boundingBox();
 expect(box.y+box.height).toBeLessThanOrEqual(852);
 expect(box.y+box.height).toBeGreaterThan(852-80);
 expect(await overflow()).toBeLessThanOrEqual(0);
 if(!wide){await page.locator('.kb-back').click();await expect(page).toHaveURL(/\/kanbagent\/conversas$/);await page.waitForLoadState('load');}

 // A busca filtra a lista.
 await page.locator('[data-conv-search]').fill('revis');
 await expect(page.locator('.kb-conv:visible')).toHaveCount(1);
 await expect(page.locator('.kb-conv:visible')).toContainText('Revisor');
});
