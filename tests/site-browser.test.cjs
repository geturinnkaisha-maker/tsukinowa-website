const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { chromium } = require('playwright');
const root = process.cwd();
const requests = [], failures = [], errors = [];
const screenshots = process.env.SCREENSHOT_DIR;
const servicePaths = ['cross','restoration','wall-hole','flooring','baseboard','door','screen'].map(slug=>`services/${slug}.html`);
const publicPages = ['index.html','works.html','contact.html','company.html','privacy.html','legal.html','itabashi-wallpaper.html','works-shinjuku-wallpaper.html',...servicePaths];
if (screenshots) fs.mkdirSync(screenshots,{recursive:true});
const types = {'.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.svg':'image/svg+xml','.jpg':'image/jpeg','.png':'image/png'};
const server = http.createServer((req,res) => {
  requests.push({method:req.method,url:req.url});
  const pathname = decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  const file = path.resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {res.writeHead(404);res.end();return;}
  res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream');res.end(fs.readFileSync(file));
});
(async () => {
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({headless:true});
  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    page.on('pageerror',error=>errors.push(error.message));
    page.on('response',response=>{if(response.status()>=400) failures.push(`${response.status()} ${response.url()}`);});
    page.on('requestfailed',request=>failures.push(request.url()));
    async function load(file) {
      await page.goto(`${base}/${file}`,{waitUntil:'networkidle'});
      await page.evaluate(async () => {
        for (const image of document.images) image.loading='eager';
        await Promise.all(Array.from(document.images,image=>image.decode().catch(()=>{})));
      });
    }
    for (const width of [320,390,768,1280]) {
      await page.setViewportSize({width,height:900});
      for (const file of publicPages) {
        await load(file);
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth), `${file} overflows at ${width}`);
        assert.ok(await page.locator('meta[name="robots"]').evaluateAll(tags => tags.every(tag => !/noindex/i.test(tag.content))));
        assert.ok(!/くらしのマーケット|暮らしのマーケット|外部サービスにも掲載/.test(await page.locator('body').innerText()));
        if (['index.html','works.html'].includes(file)) {
          assert.ok(await page.locator('.comparison img').evaluateAll(images => images.every(img => {
            const css = getComputedStyle(img), rect = img.getBoundingClientRect();
            return css.objectFit === 'contain' && css.aspectRatio === 'auto' &&
              Math.abs(rect.width / rect.height - img.naturalWidth / img.naturalHeight) < 0.005;
          })), `complete image ratio: ${file} at ${width}`);
          assert.equal(await page.locator('[data-works] .work').count(), file === 'index.html' ? 4 : 8);
          if (file === 'works.html') {
            const pet = page.locator('#wallpaper-restoration');
            assert.equal(await pet.locator('h3').innerText(),'ペットによる壁面破損の補修');
            assert.equal(await pet.locator('.work-tag').innerText(),'壁面補修');
          }
          const expected = [['tile-carpet-replacement','タイルカーペット張替え','CF・床施工'],['cat-scratch-wallpaper','猫の引っかき傷によるクロス張替え','クロス張替え'],['screen-replacement','網戸張替え','その他内装補修']];
          for (const [id,title,category] of expected.filter(([id]) => file === 'works.html' || id !== 'tile-carpet-replacement')) {
            const item = page.locator('#'+id);
            assert.equal(await item.locator('h3').innerText(),title);
            assert.equal(await item.locator('.work-tag').innerText(),category);
            assert.ok((await item.innerText()).includes(file==='works.html'?'施工内容':title));
          }
        }
        if (['index.html','contact.html'].includes(file)) {
          assert.equal(await page.locator('[data-line-qr-placeholder]').isVisible(),false);
          assert.equal(await page.locator('[data-line-qr-image]').isVisible(),true);
          assert.match(await page.locator('[data-line-qr-image]').getAttribute('src'),/assets\/images\/line\/line-qr\.png$/);
          assert.ok(await page.locator('[data-line-qr-image]').evaluate(img=>img.naturalWidth===900 && img.naturalHeight===900));
        }
        if (file === 'index.html') {
          assert.deepEqual(await page.locator('[data-works] .work').evaluateAll(items=>items.map(item=>item.id)),
            ['wallpaper-restoration','wood-grain-door','cat-scratch-wallpaper','screen-replacement']);
          const repair = page.locator('.service-row').nth(2);
          assert.deepEqual(await repair.locator('h4').allTextContents(), ['ペットによる壁面破損の補修','白木目ドア補修']);
          assert.deepEqual(await repair.locator('img').evaluateAll(images=>images.map(img=>img.getAttribute('src'))),
            ['wallpaper-restoration','white-grain-door'].flatMap(id=>['before','after'].map(label=>`assets/images/works/real/${id}/${label}.webp`)));
          assert.deepEqual(await repair.locator('figcaption').allTextContents(), ['Before','After','Before','After']);
          assert.ok(!/掲載準備中|実際の施工写真|写真でご相談ください/.test(await repair.locator('.service-repair-examples').innerText()));
          assert.ok(await repair.locator('img').evaluateAll(images=>images.every(img=>{
            const css=getComputedStyle(img), rect=img.getBoundingClientRect();
            return img.naturalWidth>0 && css.objectFit==='contain' && css.aspectRatio==='auto' &&
              Math.abs(rect.width/rect.height-img.naturalWidth/img.naturalHeight)<0.005;
          })), `repair photo ratios at ${width}`);
          if(width===1280) assert.ok(await repair.evaluate(el=>el.querySelector('.service-repair-examples').getBoundingClientRect().right<=el.querySelector('.service-copy').getBoundingClientRect().left));
          if(screenshots) await repair.screenshot({path:path.join(screenshots,`repair-${width}.png`)});
          assert.equal(await page.locator('.advantage').count(),3);
          assert.match(await page.locator('#personal-pricing .price-reference').innerText(),/1,400円\/m〜.*税抜/);
          const details = await page.locator('#personal-pricing .pricing-details').innerText();
          assert.match(details,/1,540円\/m〜（税込）[\s]*（税抜1,400円・材料費・施工費込み）/);
          assert.match(details,/天井は別料金、少量施工は最低料金あり/);
          assert.match(details,/出張費・駐車場代は地域に応じて別途/);
          assert.equal(await page.locator('.pricing-total-note').innerText(),'正式な料金は、写真または現地確認のうえ、作業前に総額をご案内します。');
          assert.ok(await page.locator('.site-proof').evaluate(el=>{
            const advantage = getComputedStyle(document.querySelector('.advantage p'));
            const stats = [...el.querySelectorAll('.proof-figure')];
            return stats.length===2 && stats.every(stat=>{
              const proof = getComputedStyle(stat);
              return ['fontFamily','fontSize','fontWeight','color'].every(property=>proof[property]===advantage[property]);
            });
          }), 'achievement figures share the existing advantage description typography');
          assert.match(await page.locator('.site-proof').innerText(),/400件以上[\s\S]*200件以上[\s\S]*T7040003023888/);
          assert.deepEqual((await page.locator('[data-services] a').evaluateAll(a=>a.map(x=>x.getAttribute('href')))).sort(),[...servicePaths].sort());
        }
        if (file === 'contact.html') {
          assert.equal(await page.locator('form#inquiry').count(),1);
          assert.equal(await page.locator('form#inquiry [data-step]').count(),4);
          assert.deepEqual(await page.locator('.contact-methods h3').allTextContents(), ['LINE','お電話','メール']);
          assert.equal(await page.locator('#work option[value=""]').count(),1);
        }
        const schema = JSON.parse(await page.locator('script[type="application/ld+json"]').first().textContent());
        assert.equal(schema['@type'],'LocalBusiness');
        assert.ok(schema.name==='月輪合同会社' && schema.telephone.includes('3887-7789'));
        assert.equal(await page.locator('meta[name="description"]').count(),1);
        assert.ok((await page.title()).trim());
        assert.ok(await page.locator('[data-phone]').evaluateAll(links=>links.every(link=>link.getAttribute('href')==='tel:070-3887-7789')));
        assert.ok(await page.locator('[data-email]').evaluateAll(links=>links.every(link=>link.getAttribute('href')==='mailto:geturinnkaisha@gmail.com')));
        assert.ok(await page.locator('[data-line]').evaluateAll(links=>links.every(link=>link.getAttribute('href')==='https://line.me/ti/p/m7O5HD_iVK')));
        assert.ok(await page.evaluate(()=>Array.from(document.images).every(image=>image.naturalWidth>0 || image.hidden)));
        if(screenshots) await page.screenshot({path:path.join(screenshots,`${file.replace('.html','')}-${width}.png`),fullPage:true});
        if(width<=600) assert.ok(await page.locator('.mobile-contact').evaluate(el=>el.getBoundingClientRect().height<=65));
      }
    }
    await load('index.html');
    assert.equal(await page.locator('[data-works] .work').count(),4);
    assert.equal(await page.locator('[data-services] .service-row').count(),4);
    assert.equal(await page.locator('#pet-wall-repair').count(),0);
    assert.ok(!/AI生成・施工事例ではありません/.test(await page.locator('body').innerText()));
    await load('works.html');
    assert.equal(await page.locator('[data-works] .work').count(),8);
    assert.equal(await page.locator('.comparison img').count(),16);
    for(const [label,count] of [['ドア補修',2],['壁面補修',2],['クロス張替え',2],['CF・床施工',1],['その他内装補修',1],['すべて',8]]) {
      await page.getByRole('button',{name:label,exact:true}).click();
      assert.equal(await page.locator('[data-works] .work:visible').count(),count);
    }
    const original = page.locator('#white-grain-door .work-photo-link').first();
    assert.equal(await original.getAttribute('href'), 'assets/images/works/real/white-grain-door/before.webp');
    const [photoPage] = await Promise.all([context.waitForEvent('page'), original.click()]);
    await photoPage.waitForLoadState();
    assert.match(photoPage.url(),/white-grain-door\/before.webp$/);
    await photoPage.close();
    await page.getByRole('button',{name:'壁面補修',exact:true}).click();
    await page.evaluate(()=>location.hash='wood-grain-door');
    await page.locator('#wood-grain-door').waitFor({state:'visible'});
    assert.equal(await page.locator('[data-works] .work').count(),8);
    await load('contact.html?service='+encodeURIComponent('内装補修'));
    assert.equal(await page.locator('#work').inputValue(),'壁の穴・キズ補修');
    assert.equal(await page.locator('[data-line-direct]').isVisible(),false);
    await page.setViewportSize({width:1440,height:900});
    assert.equal(await page.locator('[data-line-qr]').isVisible(),true);
    assert.equal(await page.locator('[data-line-qr-image]').isVisible(),true);
    // Configured LINE uses only a supplied URL and QR; never generate one.
    await page.route('**/assets/js/data.js*',route=>route.fulfill({contentType:'text/javascript',body:fs.readFileSync('assets/js/data.js','utf8').replace('"lineUrl": "https://line.me/ti/p/m7O5HD_iVK"','"lineUrl": "https://line.me/R/ti/p/test-fixture"').replace('"lineQrReady": false','"lineQrReady": true')}));
    // Fixture bytes validate the image loading mechanics; never a production QR.
    await page.route('**/assets/images/line/line-qr.png',route=>route.fulfill({contentType:'image/webp',body:fs.readFileSync('assets/images/works/real/wood-grain-door/after.webp')}));
    await load('contact.html');
    assert.equal(await page.locator('[data-line-qr-image]').isVisible(),true);
    await load('index.html');
    assert.equal(await page.locator('[data-line-qr-image]').isVisible(),true);
    await load('contact.html');
    await page.setViewportSize({width:390,height:900});
    assert.equal(await page.locator('[data-line-direct]').isVisible(),true);
    assert.equal(await page.locator('[data-line-direct]').getAttribute('href'),'https://line.me/R/ti/p/test-fixture');
    // Broken/unavailable uploaded image falls back to the same visible slot.
    await page.unroute('**/assets/images/line/line-qr.png');
    await page.route('**/assets/images/line/line-qr.png',route=>route.fulfill({contentType:'image/png',body:'invalid image fixture'}));
    await load('contact.html');
    assert.equal(await page.locator('[data-line-qr-image]').isVisible(),false);
    assert.equal(await page.locator('[data-line-qr-placeholder]').isVisible(),true);
    await page.unroute('**/assets/images/line/line-qr.png');
    await page.unroute('**/assets/js/data.js*');
    // The gallery and service links are present in the original HTML.
    const noScript = await browser.newContext({javaScriptEnabled:false,viewport:{width:390,height:900}});
    const staticPage = await noScript.newPage();
    for (const file of ['index.html','works.html']) {
      await staticPage.goto(`${base}/${file}`);
      assert.equal(await staticPage.locator('[data-works] .work:visible').count(),file==='index.html'?4:8);
      assert.ok(await staticPage.locator('[data-works] img').evaluateAll(images=>images.every(img=>img.alt && img.getAttribute('src'))));
      if (file==='works.html') assert.ok(await staticPage.locator('[data-works] .work').evaluateAll(works=>works.every(w=>w.textContent.includes('施工内容'))));
    }
    assert.equal(await staticPage.locator('script[src*="works-data.js"]').count(),0);
    await noScript.close();
    // Link targets are actual pages or anchors; no external form is submitted.
    const byHref = new Map();
    for (const file of publicPages) {
      await page.goto(`${base}/${file}`);
      for (const href of await page.locator('a[href]').evaluateAll(links=>links.map(a=>a.href))) {
        const url = new URL(href);
        if (url.origin === base && !byHref.has(href)) byHref.set(href,file);
      }
    }
    for (const [href,source] of byHref) {
      const u = new URL(href),response = await context.request.get(href);
      assert.ok(response.ok(),`${source}: broken ${u.pathname}`);
      if (u.hash) {
        const id = decodeURIComponent(u.hash.slice(1));
        const body = await response.text();
        assert.ok(body.includes(`id="${id}"`) || body.includes(`id='${id}'`),`${source}: missing ${u.pathname}${u.hash}`);
      }
    }
    for (const [from,to] of [['クロス張替え','クロス張替え'],['原状回復','退去後の原状回復'],['壁穴補修','壁の穴・キズ補修'],['CF・床施工','クッションフロア・フロアタイル'],['巾木','巾木'],['ドア補修','ドア・建具の補修'],['網戸張替え','網戸張替え']]) {
      await load('contact.html?service='+encodeURIComponent(from));
      assert.equal(await page.locator('#work').inputValue(),to);
    }
    assert.equal(requests.filter(request=>request.method!=='GET').length,0);
    assert.ok(requests.some(request=>request.url.includes('/assets/images/line/line-qr.png')));
    assert.deepEqual(await page.evaluate(()=>({local:localStorage.length,session:sessionStorage.length})),{local:0,session:0});
    assert.deepEqual(failures,[]);assert.deepEqual(errors,[]);
    console.log('PASS: all public pages at four widths, LocalBusiness metadata, QR and LINE, static case photos with JS off, category enhancements, seven inquiry shortcuts and internal links.');
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>server.close());
