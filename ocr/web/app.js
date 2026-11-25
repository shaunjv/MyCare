const $ = id => document.getElementById(id);
const names = ['patient', 'product', 'frequency', 'duration'];
const optionalHeaders = {prescriber: 'Prescriber (optional)', specialty: 'Specialty (optional)', facility: 'Clinic or hospital (optional)', prescription_reference: 'Prescription reference (optional)', visit_reference: 'Visit or episode number (optional)', age: 'Age as written (optional)', sex: 'Sex as labelled (optional)', gender: 'Gender as labelled (optional)', date_of_birth: 'Date of birth as written (optional)', registration_number: 'Prescriber registration (optional)', qualification: 'Prescriber qualification (optional)', prescriber_department: 'Prescriber department (optional)', facility_department: 'Facility department (optional)'};
const headerLabels = {patient: 'Patient name', patient_id: 'Patient ID (optional)', prescription_date: 'Prescription date (optional)', ...optionalHeaders, advice: 'Advice as written (optional)', follow_up: 'Follow-up as written (optional)'};
const medicationExtras = {medicine_type: 'Medicine type (optional)', brand_name: 'Brand name (optional)', generic_name: 'Generic name (optional)', instructions: 'Special instructions (optional)', refills: 'Refills (optional)', as_needed: 'As needed / PRN', indication: 'Indication (optional)'};
const medicineLabels = {name: 'Medicine name', dosage: 'Dosage instructions as written', strength: 'Strength (optional)', dose: 'Dose (optional)', route: 'Route (optional)', frequency: 'Frequency (optional)', food_timing: 'Food timing (optional)', duration: 'Duration', quantity: 'Quantity (optional)', ...medicationExtras};
const singleLabels = {...headerLabels, product: 'Product', frequency: 'Frequency', duration: 'Duration', strength: 'Strength (optional)', dose: 'Dose (optional)', route: 'Route (optional)', ...medicationExtras};
const rowRequired = ['name', 'dosage', 'duration'];
const isTable = () => (draft?.documentType || draft?.settings.layout) === 'table';
const isNotes = () => draft?.documentType === 'notes';
const isDocument = () => draft?.documentType === 'document';
const hasRows = () => isTable() || isNotes();
const hasPatientConflict = () => draft?.issues.some(issue => issue.field === 'patient' && issue.code === 'conflict');
const labels = () => hasRows() || isDocument() ? headerLabels : singleLabels;
const rowNodes = () => Array.from($('rows').children);
let nextRowId = 0;
let draft = null, confirmed = null, file = null, previewUrl = null, busy = false, revision = 0;
let pdf = false, page = 1, pageCount = 0;
const pages = new Map();
const getFields = () => Object.fromEntries(Object.keys(labels()).map(k => [k, $(k).value]));
const getRows = () => rowNodes().map(row => Object.fromEntries(Object.keys(medicineLabels).map(k => [k, row.querySelector(`[data-key="${k}"]`).value])));
function pageControls() {
  $('pageNav').hidden = !pdf || pageCount < 2;
  $('pageNumber').textContent = `Page ${page} of ${pageCount}`;
  $('previous').disabled = busy || page <= 1;
  $('next').disabled = busy || page >= pageCount;
}
function resetPages() { pages.clear(); page = 1; pageCount = 0; pageControls(); }
function clearPreview() {
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = null; $('preview').hidden = true; $('preview').removeAttribute('src');
}
function invalidate() {
  confirmed = null;
  $('verified').checked = false;
  $('confirmation').textContent = '';
  $('confirmedDownload').disabled = true;
  $('saveReview').disabled = true;
  $('saveStatus').textContent = '';
  updateConfirm();
}
function updateConfirm() {
  if (!draft || isDocument() || !$('verified').checked) {
    $('confirm').disabled = true;
    return;
  }
  $('confirm').disabled = hasRows()
    ? (hasPatientConflict() && !$('patient').value.trim()) || !rowNodes().length || rowNodes().some(row => rowRequired.filter(k => !isNotes() || k !== 'duration').some(k => !row.querySelector(`[data-key="${k}"]`).value.trim()))
    : names.some(k => !$(k).value.trim());
}
function clearResult() { draft = null; invalidate(); $('review').hidden = true; }
function previewRotation() {
  // CSS rotation keeps the complete original image available for comparison.
  $('preview').style.transform = pdf ? '' : `rotate(${$('rotation').value}deg)`;
}
$('file').addEventListener('change', () => {
  revision++; clearResult(); file = $('file').files[0] || null;
  clearPreview(); $('extract').disabled = true;
  pdf = !!file && (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)); resetPages();
  if (!file) return;
  if (!file.size || file.size > 10 * 1024 * 1024 || (!pdf && !['image/png', 'image/jpeg', 'image/webp'].includes(file.type))) {
    file = null; $('status').textContent = 'Choose a nonempty PDF, PNG, JPEG or WebP up to 10 MB.'; return;
  }
  if (!pdf) { previewUrl = URL.createObjectURL(file); $('preview').src = previewUrl; $('preview').hidden = false; }
  previewRotation(); $('extract').disabled = busy; $('status').textContent = 'Ready to extract.';
});
for (const id of ['rotation', 'enhance']) $(id).addEventListener('change', () => {
  revision++; clearResult(); resetPages(); if (pdf) clearPreview(); previewRotation(); $('status').textContent = 'Settings changed. Extract again.';
});
$('reset').addEventListener('click', () => {
  revision++; clearResult(); file = null; pdf = false; resetPages(); $('file').value = ''; clearPreview();
  $('extract').disabled = true; $('status').textContent = 'Document cleared.';
});
function readBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader(); reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = () => reject(new Error('Unable to read the image.')); reader.readAsDataURL(file);
  });
}
function addField(container, id, key, title, value) {
  const label = document.createElement('label'); label.htmlFor = id; label.textContent = title;
  const input = document.createElement(key === 'as_needed' ? 'select' : 'input'); input.id = id; input.dataset.key = key;
  if (key === 'as_needed') {
    for (const [optionValue, title] of [['', 'Unstated'], ['true', 'Yes'], ['false', 'No']]) {
      const option = document.createElement('option'); option.value = optionValue; option.textContent = title; input.append(option);
    }
  }
  input.value = value?.value == null ? '' : String(value.value); input.maxLength = 500; input.autocomplete = 'off';
  input.addEventListener('input', invalidate);
  const evidence = document.createElement('p'); evidence.className = 'evidence';
  evidence.textContent = value?.candidates.map(c => c.confidence == null ? c.sourceText : `${c.sourceText} (lowest word confidence: ${Math.round(c.confidence)})`).join('\n') || 'No value extracted. Check the source.';
  container.append(label, input, evidence);
}
function renumberRows() {
  rowNodes().forEach((row, i) => { row.querySelector('legend').textContent = `Medicine ${i + 1}`; });
}
function addMedicine(values = {}) {
  const group = document.createElement('fieldset'); const id = nextRowId++;
  group.originalEvidence = values;
  group.append(document.createElement('legend'));
  for (const [key, title] of Object.entries(medicineLabels)) addField(group, `row-${id}-${key}`, key, isNotes() && key === 'duration' ? 'Duration (if stated)' : title, values[key]);
  const remove = document.createElement('button'); remove.className = 'secondary'; remove.textContent = 'Remove this row';
  remove.addEventListener('click', () => { group.remove(); renumberRows(); invalidate(); $('addRow').focus(); });
  group.append(remove); $('rows').append(group); renumberRows();
  return group;
}
$('addRow').addEventListener('click', () => {
  if (hasRows()) { const row = addMedicine(); invalidate(); row.querySelector('input').focus(); }
});
function renderResult(result, jpeg, saved) {
    draft = result; $('raw').textContent = result.rawText;
    if (jpeg) {
      clearPreview();
      previewUrl = URL.createObjectURL(new Blob([Uint8Array.from(atob(jpeg), c => c.charCodeAt(0))], {type: 'image/jpeg'}));
      $('preview').src = previewUrl; $('preview').hidden = false; previewRotation();
      $('preview').alt = `Source PDF page ${result.source.page} of ${result.source.pageCount}`;
    }
    const type = isTable() ? 'Medicine table' : isNotes() ? 'Treatment notes' : isDocument() ? 'Document text only' : 'Single product';
    const method = result.source ? (result.source.method === 'ocr' ? ' · Scanned page OCR' : ' · Selectable PDF text') : '';
    $('timing').textContent = `${type}${method} · ${(result.processingMs / 1000).toFixed(2)} seconds.`;
    $('issues').replaceChildren();
    for (const issue of result.issues) { const li = document.createElement('li'); li.textContent = issue.message; $('issues').append(li); }
    if (!result.issues.length) { const li = document.createElement('li'); li.textContent = 'Verify the values against the source.'; $('issues').append(li); }
    $('fields').replaceChildren();
    $('rows').replaceChildren(); $('medicines').hidden = !hasRows();
    $('reviewControls').hidden = isDocument(); $('rawDetails').open = isDocument();
    $('rowHint').textContent = isNotes() ? 'Check the full instructions. Leave optional details blank if unstated.' : 'Name, dosage and duration are required. Other details are optional.';
    for (const [key, title] of Object.entries(labels())) {
      addField($('fields'), key, key, key === 'patient' && hasPatientConflict() && hasRows()
        ? 'Patient name (resolve the conflict before confirming)' : title, result.fields[key]);
      if (saved) $(key).value = saved.fields[key];
    }
    if (hasRows()) for (const [i, row] of (saved?.rows || result.medicines).entries()) {
      const group = addMedicine(saved ? saved.evidence[i] : row);
      if (saved) for (const [key, value] of Object.entries(row)) group.querySelector(`[data-key="${key}"]`).value = value;
    }
    if (saved?.confirmed) {
      confirmed = saved.confirmed;
      $('verified').checked = true;
      $('confirmation').textContent = 'Review recorded for this page.';
      $('confirmedDownload').disabled = false;
      $('saveReview').disabled = false;
    }
    $('review').hidden = false; updateConfirm();
    $('status').textContent = isDocument() ? 'No supported medicine list found. Review the extracted text.' : 'Draft ready. Compare and correct all fields.';
}
async function extract() {
  if (!file || busy) return;
  const current = revision;
  const requested = page;
  pages.delete(requested);
  busy = true; clearResult(); if (pdf) clearPreview(); pageControls();
  $('extract').disabled = true; $('status').textContent = 'Extracting the current page…';
  try {
    const image = await readBase64(file);
    const response = await fetch('./api/extract', {method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({image, enhance: $('enhance').checked, rotation: Number($('rotation').value), page: requested})});
    const result = await response.json();
    if (current !== revision) return;
    if (!response.ok) throw new Error(result.error || 'Extraction failed.');
    const {previewJpeg, ...resultDraft} = result;
    if (pdf && (!resultDraft.source || !previewJpeg)) throw new Error('Could not open this file as a PDF.');
    pageCount = resultDraft.source?.pageCount || 0;
    renderResult(resultDraft, previewJpeg);
    if (pdf) pages.set(requested, {draft: resultDraft, jpeg: previewJpeg});
  } catch (error) {
    if (current === revision) { clearResult(); $('status').textContent = error.message || 'Unable to contact the local OCR server.'; }
  } finally { busy = false; $('extract').disabled = !file; pageControls(); }
}
$('extract').addEventListener('click', extract);
function move(offset) {
  if (busy || page + offset < 1 || page + offset > pageCount) return;
  if (draft && pages.has(page)) Object.assign(pages.get(page), {
    fields: getFields(), rows: getRows(), evidence: rowNodes().map(row => row.originalEvidence), confirmed,
  });
  page += offset; clearResult(); clearPreview(); pageControls();
  const saved = pages.get(page);
  if (saved) renderResult(saved.draft, saved.jpeg, saved);
  else extract();
}
$('previous').addEventListener('click', () => move(-1));
$('next').addEventListener('click', () => move(1));
$('verified').addEventListener('change', () => {
  confirmed = null; $('confirmedDownload').disabled = true; $('saveReview').disabled = true;
  $('confirmation').textContent = ''; $('saveStatus').textContent = ''; updateConfirm();
});
$('confirm').addEventListener('click', () => {
  updateConfirm(); if ($('confirm').disabled) return;
  confirmed = {...draft, status: 'human_reviewed_mock', confirmed: true, reviewedAt: new Date().toISOString(),
    reviewedFields: trimFields(getFields()),
    ...(hasRows() ? {reviewedMedicines: getRows().map(trimFields)} : {}),
    reviewNote: 'User attested comparison with source. Original OCR issues retained for traceability. Not a clinical or shared team plan.'};
  $('confirmation').textContent = 'Review recorded. You can download the reviewed JSON. Editing a field requires confirmation again.';
  $('confirmedDownload').disabled = false;
  $('saveReview').disabled = false;
});
function trimFields(fields) {
  return Object.fromEntries(Object.entries(fields).map(([key, value]) => {
    const text = value.trim();
    return [key, key === 'as_needed' ? (text === '' ? null : text === 'true') : text];
  }));
}
$('saveReview').addEventListener('click', async () => {
  if (!confirmed || $('saveReview').disabled) return;
  const snapshot = confirmed;
  const {confirmed: approval, status, documentType, reviewedAt, reviewedFields, reviewedMedicines, source} = snapshot;
  $('saveReview').disabled = true; $('saveStatus').textContent = 'Saving reviewed fields locally…';
  try {
    const response = await fetch('./api/reviews', {method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({confirmed: approval, status, documentType, reviewedAt, reviewedFields, reviewedMedicines, source})});
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Could not save the review.');
    if (confirmed === snapshot) $('saveStatus').textContent = 'Saved to the local review database.';
  } catch (error) {
    if (confirmed === snapshot) {
      $('saveStatus').textContent = error.message || 'Could not save the review.';
      $('saveReview').disabled = false;
    }
  }
});
function download(value, name) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], {type: 'application/json'}));
  const a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const exportName = (kind, value) => `careguide-ocr-${kind}${value.source ? `-page-${value.source.page}` : ''}.json`;
$('draftDownload').addEventListener('click', () => { if (draft) download(draft, exportName('draft', draft)); });
$('confirmedDownload').addEventListener('click', () => { if (confirmed) download(confirmed, exportName('reviewed', confirmed)); });
