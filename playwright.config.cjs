const {defineConfig} = require('@playwright/test');
// Locally, tests run in the installed Chrome on the real GPU: the bundled
// Chromium draws WebGL in software (SwiftShader), which makes the 3D scene
// tests crawl. CI keeps the bundled browser. LAB_BROWSER=bundled opts out.
const angle=process.env.LAB_BROWSER_ANGLE;
const localGpu=!process.env.CI&&process.env.LAB_BROWSER!=='bundled'
 ?{channel:'chrome',launchOptions:{args:['--enable-gpu','--ignore-gpu-blocklist',`--use-angle=${angle||'d3d11'}`]}}
 :{launchOptions:{args:angle?[`--use-angle=${angle}`]:[]}};
module.exports = defineConfig({
  testDir: './tests/browser', timeout: 90000, workers: 1,
  expect:{timeout:10000},
  forbidOnly:!!process.env.CI,
  maxFailures:undefined, // TEMP: run every scene test for the review (back to CI?1 before merge)
  reporter:process.env.CI?'list':'line',
  use: {baseURL: process.env.SITE_TEST_URL || 'http://127.0.0.1:8080', locale:'pt-BR', colorScheme:'dark', viewport: {width: 1440, height: 1100}, reducedMotion:'reduce',trace:{mode:'retain-on-failure',screenshots:false},screenshot:'only-on-failure',...localGpu},
  projects:[
    {name:'ui',testMatch:['home.spec.cjs','site.spec.cjs','dashboard.spec.cjs','sato-agent.spec.cjs','kanbagent.spec.cjs'],grepInvert:/@scene/},
    {name:'scenes',testMatch:['home.spec.cjs','home-exploration.spec.cjs','home-archery.spec.cjs','home-combat.spec.cjs','home-story.spec.cjs','scenic-nature.spec.cjs','sato-agent.spec.cjs','zz-preview.spec.cjs'],grep:/@scene/,timeout:120000},
  ],
});
