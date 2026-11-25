// Exercise the actual review script with a minimal DOM and controlled API responses.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

class Element {
  constructor(tag, index) {
    Object.assign(this, {tag, index, children: [], events: {}, value: '', dataset: {}, style: {}});
  }
  set id(value) { this.index.set(value, this); }
  append(...children) { this.children.push(...children); }
  replaceChildren() { this.children = []; }
  addEventListener(name, callback) { this.events[name] = callback; }
  querySelector(selector) {
    const key = selector.match(/^\[data-key="([^"]+)"\]$/)?.[1];
    return this.children.find(c => key ? c.dataset.key === key : c.tag === selector);
  }
  removeAttribute(name) { delete this[name]; }
  focus() {}
  click() { return this.events.click?.(); }
}

test('page edits, confirmation, evidence and downloads stay on their own page', async () => {
  const index = new Map();
  const get = id => {
    if (!index.has(id)) index.set(id, new Element('div', index));
    return index.get(id);
  };
  const el = value => ({value, candidates: []});
  let uploaded;
  let requestCount = 0;
  const browser = {
    document: {getElementById: get, createElement: tag => new Element(tag, index)},
    FileReader: class { readAsDataURL() { this.result = 'data:application/pdf;base64,AA=='; this.onload(); } },
    URL: {createObjectURL: blob => { uploaded = blob; return 'blob:test'; }, revokeObjectURL() {}},
    Blob, atob, setTimeout() {},
    fetch: async (_, options) => {
      requestCount++;
      const {page} = JSON.parse(options.body);
      if (get('file').files[0].name === 'bad.pdf') return {ok: false, json: async () => ({error: 'Damaged PDF'})};
      return {ok: true, json: async () => ({
        documentType: page === 1 ? 'table' : 'document', rawText: 'Mock text', processingMs: 50,
        issues: page === 1 ? [{field: 'patient', code: 'conflict', message: 'Patient name conflict'}] : [],
        fields: {patient: el(page === 1 ? '' : 'Person 2')}, medicines: page === 1 ? [{
          name: el('Sample Gel'), dosage: el('Sample directions'), duration: el('7 days'),
        }] : [], source: {format: 'pdf', page, pageCount: 2, method: page === 1 ? 'selectable_text' : 'ocr'}, previewJpeg: 'AA==',
      })};
    },
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'web/app.js'), 'utf8'), browser);
  get('rotation').value = '0'; get('enhance').checked = true;
  get('file').files = [{name: 'mock.pdf', type: 'application/pdf', size: 100}];
  get('file').events.change();
  await get('extract').click();
  assert.equal(get('pageNumber').textContent, 'Page 1 of 2');
  get('verified').checked = true; get('verified').events.change();
  assert.equal(get('confirm').disabled, true);
  get('confirm').click();
  assert.equal(get('confirmedDownload').disabled, true);
  get('patient').value = 'Corrected person'; get('patient').events.input();
  const medicine = get('rows').children[0].querySelector('[data-key="name"]');
  medicine.value = 'Corrected gel'; medicine.events.input();
  get('verified').checked = true; get('verified').events.change(); get('confirm').click();
  get('confirmedDownload').click();
  const first = JSON.parse(await uploaded.text());
  assert.equal(first.source.page, 1);
  assert.equal(first.reviewedMedicines[0].name, 'Corrected gel');
  assert.equal(first.reviewedFields.patient, 'Corrected person');
  assert.ok(!('previewJpeg' in first));
  get('next').click();
  await new Promise(setImmediate);
  assert.equal(get('pageNumber').textContent, 'Page 2 of 2');
  assert.equal(get('patient').value, 'Person 2');
  assert.equal(get('reviewControls').hidden, true);
  get('draftDownload').click();
  assert.equal(JSON.parse(await uploaded.text()).source.page, 2);
  get('previous').click();
  assert.equal(requestCount, 2);
  assert.equal(get('patient').value, 'Corrected person');
  assert.equal(get('rows').children[0].querySelector('[data-key="name"]').value, 'Corrected gel');
  assert.equal(get('confirmedDownload').disabled, false);
  get('patient').events.input();
  assert.equal(get('confirmedDownload').disabled, true);
  get('file').files = [{name: 'bad.pdf', type: 'application/pdf', size: 100}];
  get('file').events.change();
  await get('extract').click();
  assert.equal(get('status').textContent, 'Damaged PDF');
  assert.equal(get('review').hidden, true);
  assert.equal(get('confirmedDownload').disabled, true);
});
