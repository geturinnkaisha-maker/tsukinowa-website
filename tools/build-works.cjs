const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');

const validId = id => typeof id === 'string' && /^[a-zA-Z0-9-]{1,80}$/.test(id);
// Explicit provenance AND the case's own real-photo paths are required.
// This guard prevents accidental mixing; maintainers still verify photo provenance.
const isPublishedReal = work => work && validId(work.id) && work.published === true &&
  work.imageType === 'real' && typeof work.title === 'string' && work.title.trim() &&
  typeof work.category === 'string' && work.category.trim() &&
  work.beforeImage === `assets/images/works/real/${work.id}/before.webp` && work.afterImage === `assets/images/works/real/${work.id}/after.webp`;
const dateKey = value => {
  if (typeof value !== 'string') return '';
  if (/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) return `${value}-01`;
  if (/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(value)) return value;
  return '';
};
const publishedWorks = data => {
  const ids = new Set();
  return (Array.isArray(data) ? Array.from(data) : []).filter(work => {
    if (!isPublishedReal(work) || ids.has(work.id)) return false;
    ids.add(work.id);
    return true;
  }).sort((a, b) => {
    const key = work => dateKey(work.date) || dateKey(work.publishedAt);
    return key(b).localeCompare(key(a)) || dateKey(b.publishedAt).localeCompare(dateKey(a.publishedAt)) || a.id.localeCompare(b.id);
  });
};

function loadWorks() {
  const context = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'assets/js/works-data.js'), 'utf8'), context);
  return context.window;
}

// Publish only cases with both real, repository-local photos. Reject missing
// assets instead of silently letting generated HTML contain broken links.
function completeWorks(data) {
  return publishedWorks(data).map(work => {
    for (const key of ['beforeImage', 'afterImage']) {
      if (!fs.existsSync(path.join(root, work[key]))) throw new Error(`Missing work photo: ${work[key]}`);
    }
    return work;
  });
}

function featuredWorks(works) {
  const featured = works.filter(work => work.homeFeatured === true).sort((a, b) => (a.homeOrder || 0) - (b.homeOrder || 0));
  return (featured.length ? featured : works).slice(0, 4);
}

const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));

function renderWork(work, preview) {
  const e = escapeHtml;
  const { id, title, category } = work;
  const anchor = `works.html#${id}`;
  const photos = [
    ['BEFORE', '施工前', work.beforeImage, work.beforeAlt],
    ['AFTER', '施工後', work.afterImage, work.afterAlt]
  ].map(([label, stage, src, alt]) => {
    const image = `<img src="${e(src)}" alt="${e(alt || `${title}の${stage}`)}" loading="lazy" decoding="async">`;
    return `<figure>${preview ? image : `<a class="work-photo-link" href="${e(src)}" target="_blank" rel="noopener" aria-label="${e(title)}：${stage}の写真を大きく見る（新しいタブ）">${image}</a>`}<figcaption>${label}</figcaption></figure>`;
  }).join('');
  const pair = `<div class="comparison">${photos}</div>`;
  const visual = preview ? `<a class="work-preview-link" href="${anchor}" aria-label="${e(title)}の施工事例を見る">${pair}</a>` : pair;
  const heading = `<div class="work-heading"><h3>${preview ? `<a href="${anchor}">${e(title)}</a>` : e(title)}</h3></div>`;
  const tags = `<div class="work-tags"><span class="work-tag">${e(category)}</span></div>`;
  const details = [
    ['場所', work.area],
    ...(preview ? [] : [['施工内容', work.description || title]]),
    ['施工面積', work.size],
    ['工期', work.duration],
    ...(preview ? [] : [['施工年月', dateKey(work.date) ? work.date : ''], ['物件', work.propertyType]])
  ].filter(([, value]) => value);
  const fields = details.length ? '<dl>' + details.map(([label, value]) => `<dt>${label}</dt><dd>${e(value)}</dd>`).join('') + '</dl>' : '';
  return `<article class="work" id="${id}" data-image-type="real" data-category="${e(category)}">${visual}${heading}${tags}${fields}</article>`;
}

function build(check = false) {
  const works = completeWorks(loadWorks().WORKS_DATA);
  for (const [file, preview] of [['index.html', true], ['works.html', false]]) {
    const filePath = path.join(root, file);
    const current = fs.readFileSync(filePath, 'utf8');
    const marker = /<!-- works:begin -->[\s\S]*?<!-- works:end -->/g;
    if ([...current.matchAll(marker)].length !== 1) throw new Error(`Expected one case block in ${file}`);
    const items = (preview ? featuredWorks(works) : works).map(work => renderWork(work, preview));
    const out = current.replace(marker, () => ['<!-- works:begin -->', ...items, '<!-- works:end -->'].join('\n'));
    if (check) {
      if (out !== current) throw new Error(`Generated cases are out of date in ${file}; run npm run build:works`);
    } else if (out !== current) fs.writeFileSync(filePath, out);
  }
}

if (require.main === module) build(process.argv.includes('--check'));
module.exports = { build, completeWorks, featuredWorks, loadWorks, publishedWorks, renderWork };
