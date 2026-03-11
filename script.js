// bhai yeh poora app hai — koi backend nahi, sab browser mein hota hai
// vanilla JS use kiya hai, koi library nahi — ekdum seedha code

// ── sample data — testing ke liye ready rakha hai ──
const SAMPLE_DATA = [
  { name: "Prasad",   age: 24, city: "Pune"      },
  { name: "Aman",     age: 22, city: "Mumbai"    },
  { name: 'O\'Brien', age: 31, city: "Delhi"     },
  { name: "Sara",     age: 28, city: 'New York, NY' },
  { name: 'He said, "Hello"', age: 19, city: "Chennai" },
];


// ── 1. extractHeaders — pehle object ke keys nikal lo, wahi columns banenge ──
// Object.keys() se dynamically headers aate hain, hardcode nahi karna padta
const extractHeaders = (data) => Object.keys(data[0]);


// ── 2. escapeCSVValue — value ko CSV ke liye safe banana ──
// agar value mein comma ya quote hai toh problem ho sakti hai Excel mein
// isliye aise values ko double-quotes mein wrap karte hain
const escapeCSVValue = (value) => {
  // pehle string bana lo — number, null, boolean sab handle ho jayega
  const str = String(value ?? '');

  // dekho kya quotes lagane padenge
  const needsQuoting =
    str.includes(',')  ||   // comma hai toh column toot jayega
    str.includes('"')  ||   // andar quote hai toh escape karna padega
    str.includes('\n') ||   // newline bhi dikkat deta hai
    str.includes('\r');

  if (needsQuoting) {
    // andar ke double-quotes ko double kar do ("" bana do), phir wrap karo
    return `"${str.replace(/"/g, '""')}"`;
  }

  // normal value hai — seedha return karo
  return str;
};


// ── 3. convertToCSV — array of objects ko ek CSV string mein convert karo ──
// pehli row headers hogi, baaki sab data rows
const convertToCSV = (data) => {
  // headers ek baar nikal lo taaki column order har row mein same rahe
  const headers = extractHeaders(data);

  // header line banao — keys bhi escape karte hain, kabhi kabhi funny names hote hain
  const headerLine = headers.map(escapeCSVValue).join(',');

  // har object ko ek row mein convert karo
  // headers ke order se hi values pick karo — consistency important hai
  const dataLines = data.map((row) =>
    headers
      .map((header) => escapeCSVValue(row[header]))
      .join(',')
  );

  // header + rows sab ko CRLF se join karo — Excel isi ko samajhta hai
  return [headerLine, ...dataLines].join('\r\n');
};


// ── 4. downloadCSV — file download karo, page reload nahi hoga ──
// Blob banate hain, phir ek fake link click karke download trigger karte hain
const downloadCSV = (csvString, filename = 'export.csv') => {
  // BOM add karo warna Excel UTF-8 file ko galat padhta hai — yeh ek classic gotcha hai
  const BOM = '\uFEFF';
  const blob = new Blob([BOM + csvString], { type: 'text/csv;charset=utf-8;' });

  const url    = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href     = url;
  anchor.download = filename;

  // DOM mein daalo, click karo, phir hata do — yeh sabse reliable tarika hai
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);

  // memory free karo — URL ka kaam khatam ho gaya
  URL.revokeObjectURL(url);
};


// ── 5. buildTableHTML — data se ek sundar HTML table banao preview ke liye ──
const buildTableHTML = (data, headers) => {
  // thead mein ek column extra # ke liye — row number dikhane ke liye
  const thead = `
    <thead>
      <tr>
        <th>#</th>
        ${headers.map((h) => `<th>${escapeHTML(h)}</th>`).join('')}
      </tr>
    </thead>`;

  // har object ke liye ek row — index se row number bhi dikh raha hai
  const tbody = `
    <tbody>
      ${data
        .map(
          (row, i) => `
        <tr>
          <td class="row-num">${i + 1}</td>
          ${headers
            .map((h) => `<td>${escapeHTML(String(row[h] ?? ''))}</td>`)
            .join('')}
        </tr>`
        )
        .join('')}
    </tbody>`;

  return `<table class="data-table">${thead}${tbody}</table>`;
};


// ── escapeHTML — user ka data directly HTML mein mat daalo, XSS ho sakta hai ──
const escapeHTML = (str) =>
  str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');


// ── showToast — chhota sa notification dikhao screen ke neeche ──
let toastTimer = null;

const showToast = (message, type = 'default') => {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.className   = `toast ${type} show`;

  // pehle wala timer cancel karo warna messages overlap ho jaate hain
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.className = `toast ${type}`;   // hide ho jao
  }, 2800);
};


// ── app ki state — yahan CSV aur data store hota hai ──
let currentCSV  = '';    // last generate hua CSV string yahan rehta hai
let currentData = null;  // last parse hua JSON array yahan rehta hai


// ── DOM elements pakad lo — baar baar querySelector nahi lagana ──
const jsonInput     = document.getElementById('json-input');
const btnGenerate   = document.getElementById('btn-generate');
const btnExport     = document.getElementById('btn-export');
const btnLoadSample = document.getElementById('btn-load-sample');
const btnCopy       = document.getElementById('btn-copy');
const tablePreview  = document.getElementById('table-preview');
const csvPreview    = document.getElementById('csv-preview');
const rowCount      = document.getElementById('row-count');


// ── Generate button dabaya — yahan se sab kuch shuru hota hai ──
const handleGenerate = () => {
  const raw = jsonInput.value.trim();

  // kuch likha hi nahi toh kya generate karein
  if (!raw) {
    showToast('⚠  Pehle JSON paste karo bhai.', 'error');
    jsonInput.focus();
    return;
  }

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    // JSON galat likha hai — brackets ya quotes miss hoga kuch
    showToast('✕  JSON sahi nahi hai — ek baar check karo.', 'error');
    return;
  }

  // array hona chahiye aur khali nahi hona chahiye
  if (!Array.isArray(parsed) || parsed.length === 0) {
    showToast('✕  Ek non-empty JSON array chahiye.', 'error');
    return;
  }

  // array ke andar objects hone chahiye, primitive nahi
  if (typeof parsed[0] !== 'object' || parsed[0] === null) {
    showToast('✕  Array ke items objects hone chahiye.', 'error');
    return;
  }

  // sab theek hai — CSV banao
  currentData = parsed;
  currentCSV  = convertToCSV(parsed);
  const headers = extractHeaders(parsed);

  tablePreview.innerHTML = buildTableHTML(parsed, headers);
  csvPreview.innerHTML   = `<code>${escapeHTML(currentCSV)}</code>`;

  // kitne rows aur columns hain — woh bhi dikhao
  rowCount.textContent = `${parsed.length} row${parsed.length !== 1 ? 's' : ''} · ${headers.length} col${headers.length !== 1 ? 's' : ''}`;

  // ab export aur copy buttons kaam karenge
  btnExport.disabled = false;
  btnCopy.disabled   = false;

  showToast(`✓  CSV ban gaya — ${parsed.length} rows`, 'success');
};


// ── Export button — file download karo ──
const handleExport = () => {
  if (!currentCSV) {
    showToast('⚠  Pehle CSV generate karo.', 'error');
    return;
  }

  // timestamp se unique filename milega — overwrite nahi hoga
  const filename = `export_${Date.now()}.csv`;
  downloadCSV(currentCSV, filename);
  showToast(`↓  Download ho raha hai: ${filename}`, 'success');
};


// ── Sample data button — testing ke liye jaldi load karo ──
const handleLoadSample = () => {
  jsonInput.value      = JSON.stringify(SAMPLE_DATA, null, 2);
  rowCount.textContent = '— rows';

  // purana output hata do — naya data load hua hai
  tablePreview.innerHTML = `
    <div class="empty-state">
      <svg width="40" height="40" viewBox="0 0 40 40" fill="none">
        <rect x="6" y="8" width="28" height="24" rx="3" stroke="currentColor" stroke-width="1.5"/>
        <path d="M6 14h28M14 14v18M6 20h28M6 26h28" stroke="currentColor" stroke-width="1.2" stroke-opacity="0.6"/>
      </svg>
      <p>Press "Generate CSV" to preview</p>
    </div>`;

  csvPreview.innerHTML = '<code></code>';
  btnExport.disabled   = true;
  btnCopy.disabled     = true;
  currentCSV           = '';
  currentData          = null;

  showToast('Sample data load ho gaya — Generate CSV dabao', 'default');
};


// ── Copy button — CSV text clipboard mein copy karo ──
const handleCopy = async () => {
  if (!currentCSV) return;

  try {
    await navigator.clipboard.writeText(currentCSV);
    btnCopy.textContent = 'Copied!';
    showToast('✓  CSV clipboard mein copy ho gaya', 'success');
    setTimeout(() => { btnCopy.textContent = 'Copy'; }, 2000);
  } catch {
    // browser ne permission nahi di
    showToast('✕  Clipboard access nahi mila', 'error');
  }
};


// ── Event listeners lagao ──
btnGenerate.addEventListener('click', handleGenerate);
btnExport.addEventListener('click', handleExport);
btnLoadSample.addEventListener('click', handleLoadSample);
btnCopy.addEventListener('click', handleCopy);

// Ctrl+Enter ya Cmd+Enter se bhi generate ho jaye — keyboard shortcut
jsonInput.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
    handleGenerate();
  }
});