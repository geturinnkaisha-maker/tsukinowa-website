// Run: node --test tests/works-data.test.cjs (no dependencies).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { build, completeWorks, featuredWorks, loadWorks, publishedWorks: select, renderWork } = require('../tools/build-works.cjs');
const data = loadWorks();
const record = (id, changes = {}) => ({ id, title: id, category: 'ドア補修', date: '2026-09', publishedAt: '2026-10-05', beforeImage: `assets/images/works/real/${id}/before.webp`, afterImage: `assets/images/works/real/${id}/after.webp`, imageType: 'real', published: true, ...changes });
test('published real cases have complete actual WebP pairs; drafts stay hidden', () => {
  const works = select(data.WORKS_DATA);
  assert.equal(works.length, 8);
  for (const work of works) for (const key of ['beforeImage', 'afterImage']) assert.ok(fs.existsSync(work[key]), work[key]);
  assert.equal(data.WORKS_DATA.length, 8);
  assert.ok(!data.WORKS_DATA.some(work => work.id === 'pet-wall-repair'));
  const pet = works.filter(work => work.title === 'ペットによる壁面破損の補修');
  assert.equal(pet.length, 1);
  assert.equal(pet[0].title, 'ペットによる壁面破損の補修');
  assert.equal(pet[0].category, '壁面補修');
  assert.equal(pet[0].description, '');
  assert.ok(!/原状回復|クロス補修/.test(pet[0].title + pet[0].category + pet[0].description));
});
test('new records sort by date, then publication date; missing month uses publication date', () => {
  const works = select([record('old', {date:'2025-12'}), record('tie-old', {publishedAt:'2026-09-30'}), record('tie-new'), record('unknown', {date:''}), record('newest', {date:'2026-11'})]);
  assert.equal(Array.from(works, work => work.id).join(','), 'newest,unknown,tie-new,tie-old,old');
  assert.equal(works.slice(0,4).length,4);
  assert.equal(works.length,5);
});
test('AI, illustration paths, unknown provenance, drafts and duplicate IDs cannot enter Works', () => {
  const good = record('good');
  const input = [good, good, record('ai', {imageType:'ai'}), record('missing', {imageType:undefined}), record('illustration', {beforeImage:'assets/images/illustrations/services/floor-v3.webp'}), record('wrong-case', {afterImage:good.afterImage}), record('draft', {published:false}), record('no-before', {beforeImage:''}), record('no-after', {afterImage:undefined}), record('no-title', {title:' '}), record('no-category', {category:''}), record('../escape')];
  assert.equal(Array.from(select(input), work => work.id).join(','), 'good');
});
test('future categories and commented blank template do not create cases or missing image references', () => {
  assert.deepEqual(Array.from(data.WORKS_CATEGORIES), ['クロス張替え','壁面補修','穴補修','ドア補修','CF・床施工','原状回復','その他内装補修']);
  assert.equal(data.WORKS_DATA.length, 8);
  assert.deepEqual(fs.readdirSync('assets/images/works/real/_template'), ['README.md']);
});

test('published cases with missing real photos fail the build', () => {
  assert.throws(() => completeWorks([record('does-not-exist')]), /Missing work photo/);
  assert.deepEqual(completeWorks([record('draft', { published: false })]), []);
});
test('featured works retain editorial order; no featured items fall back to the newest four', () => {
  const dataWithoutFeatured = ['a', 'b', 'c', 'd', 'e'].map((id, i) => record(id, { date: '2026-0' + (i + 1) }));
  assert.deepEqual(featuredWorks(select(dataWithoutFeatured)).map(work => work.id), ['e','d','c','b']);
  assert.deepEqual(featuredWorks(select(data.WORKS_DATA)).map(work => work.id), ['wallpaper-restoration','wood-grain-door','cat-scratch-wallpaper','screen-replacement']);
});
test('static case markup escapes source text and only prints confirmed case metadata', () => {
  const html = renderWork(record('example', { title: '<b>工事</b>', area: '板橋区', size: '6㎡', duration: '1日', description: 'あ & い', beforeAlt: '施工前 "ドア"' }), false);
  assert.match(html, /<h3>&lt;b&gt;工事&lt;\/b&gt;<\/h3>/);
  assert.match(html, /alt="施工前 &quot;ドア&quot;"/);
  assert.match(html, /<dt>施工内容<\/dt><dd>あ &amp; い<\/dd>/);
  assert.match(html, /<dt>場所<\/dt><dd>板橋区<\/dd>/);
  assert.match(html, /<dt>施工面積<\/dt><dd>6㎡<\/dd>/);
  assert.match(html, /<dt>工期<\/dt><dd>1日<\/dd>/);
  assert.doesNotMatch(renderWork(record('example'), false), /<dt>(場所|施工面積|工期)<\/dt>/);
});
test('committed case markup is synchronized with the data', () => assert.doesNotThrow(() => build(true)));
