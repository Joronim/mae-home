import { analyzeEnvironment, generateOptimizedPrompt, generateRefinementPrompt } from './services/gemini.js';
import { generateArchitectureRender } from './services/imageGenerator.js';

// ═══════════════════════════════════════
// ██  DOM ELEMENTS
// ═══════════════════════════════════════
const $ = id => document.getElementById(id);

const dropZone = $('drop-zone'), fileInput = $('file-input'), imagePreview = $('image-preview');
const previewContainer = $('preview-container'), btnChangeImage = $('btn-change-image');
const btnAnalyze = $('btn-analyze'), loadingAnalyze = $('loading-analyze');
const sectionB = $('section-b'), analysisOutput = $('analysis-output'), envTypeSelect = $('env-type');
const btnToggleRawJson = $('btn-toggle-raw-json'), jsonEditorUi = $('json-editor-ui');
const jsonDesignStyle = $('json-design-style'), jsonColorPalette = $('json-color-palette'), jsonElementsList = $('json-elements-list');
const sectionC = $('section-c'), userEdits = $('user-edits'), btnGeneratePrompt = $('btn-generate-prompt'), loadingPrompt = $('loading-prompt');
const sectionD = $('section-d'), optimizedPrompt = $('optimized-prompt'), btnGenerateRender = $('btn-generate-render');
const loadingRender = $('loading-render'), loadingRenderText = $('loading-render-text');
const variantCount = $('variant-count');
const sectionF = $('section-f'), renderActions = $('render-actions');
const btnDownload = $('btn-download'), btnNewIteration = $('btn-new-iteration'), btnRefine = $('btn-refine');

// Style Reference
const styleRefInputC = $('style-ref-input-c'), btnUploadStyleC = $('btn-upload-style-c'), styleRefPreviewContainerC = $('style-ref-preview-container-c');
const styleRefInputG = $('style-ref-input-g'), btnUploadStyleG = $('btn-upload-style-g'), styleRefPreviewContainerG = $('style-ref-preview-container-g');

// Slider
const sliderContainer = $('slider-container'), sliderBefore = $('slider-before'), sliderAfter = $('slider-after'), sliderHandle = $('slider-handle');

// Variants
const variantsGrid = $('variants-grid');

// Refine
const sectionG = $('section-g'), refineSourceImg = $('refine-source-img'), refineEdits = $('refine-edits');
const refineAnnotationCanvas = $('refine-annotation-canvas'), refineAnnoColor = $('refine-anno-color'), btnClearRefineAnnotations = $('btn-clear-refine-annotations');
const btnRefineGeneratePrompt = $('btn-refine-generate-prompt'), loadingRefinePrompt = $('loading-refine-prompt');
const refinePromptSection = $('refine-prompt-section'), refineOptimizedPrompt = $('refine-optimized-prompt');
const btnRefineRender = $('btn-refine-render'), loadingRefineRender = $('loading-refine-render');

// Gallery
const galleryDrawer = $('gallery-drawer'), galleryOverlay = $('gallery-overlay'), galleryList = $('gallery-list');
const btnOpenGallery = $('btn-open-gallery'), btnCloseGallery = $('btn-close-gallery'), galleryBadge = $('gallery-badge');

// Settings
const providerSelect = $('provider-select'), modelSelect = $('model-select');
const customModelWrapper = $('custom-model-wrapper'), customModelId = $('custom-model-id');
const apiKeyWrapper = $('api-key-wrapper'), externalApiKey = $('external-api-key'), toggleApiKey = $('toggle-api-key');

// Save
const btnSaveProject = $('btn-save-project'), saveModal = $('save-modal'), clientName = $('client-name');
const btnSaveConfirm = $('btn-save-confirm'), btnSaveCancel = $('btn-save-cancel');

// Annotations
const annotationCanvas = $('annotation-canvas'), annoColor = $('anno-color'), btnClearAnnotations = $('btn-clear-annotations');

// Fal.ai controls
const strengthWrapper = $('strength-wrapper'), strengthSlider = $('strength-slider'), strengthValue = $('strength-value');
const googleModels = $('google-models'), falGenerateModels = $('fal-generate-models'), falEditModels = $('fal-edit-models');

// ═══════════════════════════════════════
// ██  STATE
// ═══════════════════════════════════════
let currentImageFile = null;
let lastRenderDataUrl = null;
let lastRenderFile = null;
let renderHistory = []; // {id, dataUrl, timestamp, label}
let selectedVariantIndex = 0;
let currentVariants = []; // dataUrls of current batch
let currentAnalysisData = null; // Stores parsed JSON globally

let styleFilesC = [];
let styleFilesG = [];

const googleApiKey = import.meta.env.VITE_GOOGLE_API_KEY || '';

// ═══════════════════════════════════════
// ██  TOAST
// ═══════════════════════════════════════
const toast = $('toast');
let toastTimeout = null;
function showToast(msg, type = 'info') {
    clearTimeout(toastTimeout);
    toast.textContent = msg;
    toast.className = 'toast' + (type === 'error' ? ' error' : type === 'success' ? ' success' : '');
    toast.classList.add('show');
    toastTimeout = setTimeout(() => toast.classList.remove('show'), 4000);
}

// ═══════════════════════════════════════
// ██  HELPERS
// ═══════════════════════════════════════
function unlockSection(s) { s.classList.remove('locked', 'hidden'); s.style.animation = 'none'; s.offsetHeight; s.style.animation = 'fadeInUp 0.5s ease both'; }
function lockSection(s) { s.classList.add('locked'); }
function hideSection(s) { s.classList.add('locked', 'hidden'); }
function getModelId() { return modelSelect.value === 'custom' ? customModelId.value : modelSelect.value; }
function getApiKey() { return providerSelect.value === 'google' ? googleApiKey : externalApiKey.value; }

function dataUrlToFile(dataUrl, filename) {
    const arr = dataUrl.split(','); const mime = arr[0].match(/:(.*?);/)[1];
    const bstr = atob(arr[1]); let n = bstr.length; const u8 = new Uint8Array(n);
    while (n--) u8[n] = bstr.charCodeAt(n);
    return new File([u8], filename, { type: mime });
}

// ═══════════════════════════════════════
// ██  ANNOTATION CANVAS
// ═══════════════════════════════════════
let annoTool = 'none', annoCtx = null, isDrawing = false, annoStart = null;
let refineAnnoCtx = null;
let activeCanvas = null, activeCtx = null, activeColorEl = null;

function setupCanvas() {
    const img = imagePreview;
    annotationCanvas.width = img.naturalWidth;
    annotationCanvas.height = img.naturalHeight;
    annoCtx = annotationCanvas.getContext('2d');
    annoCtx.lineCap = 'round';
    annoCtx.lineJoin = 'round';
}

function setupRefineCanvas() {
    const img = refineSourceImg;
    refineAnnotationCanvas.width = img.naturalWidth;
    refineAnnotationCanvas.height = img.naturalHeight;
    refineAnnoCtx = refineAnnotationCanvas.getContext('2d');
    refineAnnoCtx.lineCap = 'round';
    refineAnnoCtx.lineJoin = 'round';
}

function canvasCoords(e, canvasEl) {
    const rect = canvasEl.getBoundingClientRect();
    const scaleX = canvasEl.width / rect.width;
    const scaleY = canvasEl.height / rect.height;
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return { x: (clientX - rect.left) * scaleX, y: (clientY - rect.top) * scaleY };
}

document.querySelectorAll('.anno-btn[data-tool]').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.anno-btn[data-tool]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        annoTool = btn.dataset.tool;
        const pe = annoTool === 'none' ? 'none' : 'auto';
        annotationCanvas.style.pointerEvents = pe;
        refineAnnotationCanvas.style.pointerEvents = pe;
    });
});
// default: no tool active
annotationCanvas.style.pointerEvents = 'none';
refineAnnotationCanvas.style.pointerEvents = 'none';

btnClearAnnotations.addEventListener('click', () => {
    if (annoCtx) { annoCtx.clearRect(0, 0, annotationCanvas.width, annotationCanvas.height); }
});
btnClearRefineAnnotations.addEventListener('click', () => {
    if (refineAnnoCtx) { refineAnnoCtx.clearRect(0, 0, refineAnnotationCanvas.width, refineAnnotationCanvas.height); }
});

function bindCanvasEvents(canvasEl, ctxRef, colorElRef) {
    canvasEl.addEventListener('mousedown', e => startAnno(e, canvasEl, ctxRef, colorElRef));
    canvasEl.addEventListener('mousemove', e => moveAnno(e, canvasEl, ctxRef));
    canvasEl.addEventListener('mouseup', e => endAnno(e, canvasEl, ctxRef, colorElRef));
    canvasEl.addEventListener('mouseleave', e => endAnno(e, canvasEl, ctxRef, colorElRef));
    canvasEl.addEventListener('touchstart', e => { e.preventDefault(); startAnno(e, canvasEl, ctxRef, colorElRef); }, { passive: false });
    canvasEl.addEventListener('touchmove', e => { e.preventDefault(); moveAnno(e, canvasEl, ctxRef); }, { passive: false });
    canvasEl.addEventListener('touchend', e => endAnno(e, canvasEl, ctxRef, colorElRef));
    canvasEl.addEventListener('touchcancel', e => endAnno(e, canvasEl, ctxRef, colorElRef));
}

bindCanvasEvents(annotationCanvas, () => annoCtx, () => annoColor.value);
bindCanvasEvents(refineAnnotationCanvas, () => refineAnnoCtx, () => refineAnnoColor.value);

function startAnno(e, canvasEl, ctxRef, colorElRef) {
    if (annoTool === 'none') return;
    const ctx = ctxRef();
    if(!ctx) return;
    
    isDrawing = true;
    activeCanvas = canvasEl;
    activeCtx = ctx;
    activeColorEl = colorElRef;
    
    annoStart = canvasCoords(e, canvasEl);
    if (annoTool === 'freehand') {
        ctx.beginPath();
        ctx.strokeStyle = colorElRef();
        ctx.lineWidth = Math.max(3, canvasEl.width * 0.005);
        ctx.moveTo(annoStart.x, annoStart.y);
    }
}

function moveAnno(e, canvasEl, ctxRef) {
    if (!isDrawing || canvasEl !== activeCanvas) return;
    const ctx = ctxRef();
    const pos = canvasCoords(e, canvasEl);
    if (annoTool === 'freehand') {
        ctx.lineTo(pos.x, pos.y);
        ctx.stroke();
    }
}

function endAnno(e, canvasEl, ctxRef, colorElRef) {
    if (!isDrawing || canvasEl !== activeCanvas) return;
    isDrawing = false;
    const ctx = ctxRef();
    const end = e.changedTouches ? { x: 0, y: 0 } : canvasCoords(e, canvasEl);
    if (e.changedTouches) { const t = e.changedTouches[0]; const rect = canvasEl.getBoundingClientRect(); const sx = canvasEl.width / rect.width; const sy = canvasEl.height / rect.height; end.x = (t.clientX - rect.left) * sx; end.y = (t.clientY - rect.top) * sy; }
    
    const color = colorElRef();
    const lw = Math.max(3, canvasEl.width * 0.005);

    if (annoTool === 'circle') {
        const rx = Math.abs(end.x - annoStart.x) / 2;
        const ry = Math.abs(end.y - annoStart.y) / 2;
        const cx = (annoStart.x + end.x) / 2;
        const cy = (annoStart.y + end.y) / 2;
        ctx.beginPath();
        ctx.ellipse(cx, cy, Math.max(rx, 10), Math.max(ry, 10), 0, 0, Math.PI * 2);
        ctx.strokeStyle = color; ctx.lineWidth = lw;
        ctx.stroke();
    } else if (annoTool === 'arrow') {
        const dx = end.x - annoStart.x, dy = end.y - annoStart.y;
        const angle = Math.atan2(dy, dx);
        const headLen = Math.max(20, canvasEl.width * 0.025);
        ctx.beginPath();
        ctx.moveTo(annoStart.x, annoStart.y);
        ctx.lineTo(end.x, end.y);
        ctx.strokeStyle = color; ctx.lineWidth = lw;
        ctx.stroke();
        // arrowhead
        ctx.beginPath();
        ctx.moveTo(end.x, end.y);
        ctx.lineTo(end.x - headLen * Math.cos(angle - Math.PI / 6), end.y - headLen * Math.sin(angle - Math.PI / 6));
        ctx.moveTo(end.x, end.y);
        ctx.lineTo(end.x - headLen * Math.cos(angle + Math.PI / 6), end.y - headLen * Math.sin(angle + Math.PI / 6));
        ctx.stroke();
    }
    
    activeCanvas = null;
    activeCtx = null;
    activeColorEl = null;
}

/** 
 * Estrae SOLO le annotazioni come Maschera di Inpainting.
 * Sfondo Nero, forme disegnate Bianche.
 */
function getMaskFile(sourceCanvasName) {
    const srcCanvas = sourceCanvasName === 'refine' ? refineAnnotationCanvas : annotationCanvas;
    if (!hasAnnotations(sourceCanvasName)) return null;
    
    const maskCanvas = document.createElement('canvas');
    maskCanvas.width = srcCanvas.width;
    maskCanvas.height = srcCanvas.height;
    const ctx = maskCanvas.getContext('2d');
    
    // Riempi di nero
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, maskCanvas.width, maskCanvas.height);
    
    // Copia i tratti disegnati ma rendili puramente bianchi
    // L'approccio più semplice è fare un globalCompositeOperation e disegnare il canvas originale
    // poi sbiancare tutti i pixel non neri.
    ctx.drawImage(srcCanvas, 0, 0);
    
    const imgData = ctx.getImageData(0, 0, maskCanvas.width, maskCanvas.height);
    const data = imgData.data;
    for(let i=0; i<data.length; i+=4) {
        // Se c'è colore (non è nero perfetto causato dal nostro background)
        if(data[i] > 0 || data[i+1] > 0 || data[i+2] > 0) {
            data[i] = 255;   // R
            data[i+1] = 255; // G
            data[i+2] = 255; // B
        }
    }
    ctx.putImageData(imgData, 0, 0);
    
    const dataUrl = maskCanvas.toDataURL('image/png');
    return dataUrlToFile(dataUrl, 'mask.png');
}

/** Merge immagine + annotazioni (Per mandarlo al modello Testuale Gemini, NON al render engine) */
function getAnnotatedImageFile(sourceCanvasName = 'main') {
    const srcCanvas = sourceCanvasName === 'refine' ? refineAnnotationCanvas : annotationCanvas;
    const srcImg = sourceCanvasName === 'refine' ? refineSourceImg : imagePreview;
    
    const mergeCanvas = document.createElement('canvas');
    mergeCanvas.width = srcCanvas.width;
    mergeCanvas.height = srcCanvas.height;
    const ctx = mergeCanvas.getContext('2d');
    ctx.drawImage(srcImg, 0, 0, mergeCanvas.width, mergeCanvas.height);
    ctx.drawImage(srcCanvas, 0, 0);
    const dataUrl = mergeCanvas.toDataURL('image/png');
    return dataUrlToFile(dataUrl, 'annotated.png');
}

function hasAnnotations(sourceCanvasName = 'main') {
    const ctx = sourceCanvasName === 'refine' ? refineAnnoCtx : annoCtx;
    const cvs = sourceCanvasName === 'refine' ? refineAnnotationCanvas : annotationCanvas;
    if (!ctx) return false;
    const px = ctx.getImageData(0, 0, cvs.width, cvs.height).data;
    for (let i = 3; i < px.length; i += 4) { if (px[i] > 0) return true; }
    return false;
}

// ═══════════════════════════════════════
// ██  BEFORE/AFTER SLIDER
// ═══════════════════════════════════════
let isSliding = false;
function updateSlider(clientX) {
    const rect = sliderContainer.querySelector('.slider-images').getBoundingClientRect();
    let pct = ((clientX - rect.left) / rect.width) * 100;
    pct = Math.max(2, Math.min(98, pct));
    sliderAfter.style.clipPath = `inset(0 0 0 ${pct}%)`;
    sliderHandle.style.left = pct + '%';
}
sliderHandle.addEventListener('mousedown', () => { isSliding = true; });
document.addEventListener('mousemove', e => { if (isSliding) updateSlider(e.clientX); });
document.addEventListener('mouseup', () => { isSliding = false; });
sliderHandle.addEventListener('touchstart', () => { isSliding = true; }, { passive: true });
document.addEventListener('touchmove', e => { if (isSliding) updateSlider(e.touches[0].clientX); }, { passive: true });
document.addEventListener('touchend', () => { isSliding = false; });
// Click anywhere on slider to move
sliderContainer.addEventListener('click', e => { if (e.target !== sliderHandle) updateSlider(e.clientX); });

function showSlider(beforeSrc, afterSrc) {
    sliderBefore.src = beforeSrc;
    sliderAfter.src = afterSrc;
    sliderAfter.style.clipPath = 'inset(0 0 0 50%)';
    sliderHandle.style.left = '50%';
    sliderContainer.classList.remove('hidden');
}

// ═══════════════════════════════════════
// ██  GALLERY
// ═══════════════════════════════════════
function addToHistory(dataUrl, label) {
    const entry = { id: Date.now(), dataUrl, timestamp: new Date().toLocaleTimeString('it-IT'), label: label || 'Render' };
    renderHistory.push(entry);
    updateGalleryUI();
    // Persist (trim old entries if too large)
    try {
        if (renderHistory.length > 12) renderHistory = renderHistory.slice(-12);
        localStorage.setItem('maeRenderHistory', JSON.stringify(renderHistory));
    } catch (e) { /* localStorage full, skip */ }
}

function loadHistory() {
    try {
        const saved = localStorage.getItem('maeRenderHistory');
        if (saved) renderHistory = JSON.parse(saved);
    } catch (e) { renderHistory = []; }
    updateGalleryUI();
}

function updateGalleryUI() {
    const count = renderHistory.length;
    galleryBadge.textContent = count;
    galleryBadge.classList.toggle('hidden', count === 0);

    if (count === 0) {
        galleryList.innerHTML = '<p class="gallery-empty">Nessun render ancora generato.</p>';
        return;
    }
    galleryList.innerHTML = renderHistory.map((item, i) =>
        `<div class="gallery-item${item.dataUrl === lastRenderDataUrl ? ' selected' : ''}" data-index="${i}">
            <img src="${item.dataUrl}" alt="Render ${i + 1}" loading="lazy" />
            <div class="gallery-item-info">
                <span>#${i + 1} — ${item.timestamp} — ${item.label}</span>
                <button class="gallery-dl-btn" data-dlindex="${i}" title="Scarica">⬇</button>
            </div>
        </div>`
    ).reverse().join('');

    // Click su item = seleziona per slider
    galleryList.querySelectorAll('.gallery-item img').forEach(el => {
        el.addEventListener('click', () => {
            const idx = parseInt(el.closest('.gallery-item').dataset.index);
            const item = renderHistory[idx];
            if (item) {
                lastRenderDataUrl = item.dataUrl;
                lastRenderFile = dataUrlToFile(item.dataUrl, 'render_selected.png');
                showSlider(imagePreview.src, item.dataUrl);
                variantsGrid.classList.add('hidden');
                unlockSection(sectionF);
                renderActions.classList.remove('hidden');
                closeGallery();
                sectionF.scrollIntoView({ behavior: 'smooth' });
                showToast(`Render #${idx + 1} selezionato`);
            }
        });
    });

    // Download buttons nella gallery
    galleryList.querySelectorAll('.gallery-dl-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const idx = parseInt(btn.dataset.dlindex);
            const item = renderHistory[idx];
            if (item) {
                const a = document.createElement('a');
                a.href = item.dataUrl;
                a.download = `Mae_Render_${idx + 1}_${item.timestamp.replace(/:/g, '-')}.png`;
                document.body.appendChild(a); a.click(); document.body.removeChild(a);
                showToast('Render scaricato!', 'success');
            }
        });
    });
}

function openGallery() { galleryDrawer.classList.add('open'); galleryOverlay.classList.remove('hidden'); galleryOverlay.classList.add('show'); galleryDrawer.setAttribute('aria-hidden', 'false'); }
function closeGallery() { galleryDrawer.classList.remove('open'); galleryOverlay.classList.add('hidden'); galleryOverlay.classList.remove('show'); galleryDrawer.setAttribute('aria-hidden', 'true'); }

btnOpenGallery.addEventListener('click', openGallery);
btnCloseGallery.addEventListener('click', closeGallery);
galleryOverlay.addEventListener('click', closeGallery);

// Load on startup
loadHistory();

// ═══════════════════════════════════════
// ██  SETTINGS LISTENERS
// ═══════════════════════════════════════
function updateProviderUI() {
    const isFal = providerSelect.value === 'fal';
    const isGoogle = providerSelect.value === 'google';
    // API key: Fal.ai richiede la key
    apiKeyWrapper.classList.toggle('hidden', isGoogle);
    // Strength slider: solo Fal.ai
    strengthWrapper.classList.toggle('hidden', !isFal);
    // Model groups: mostra/nascondi in base al provider
    googleModels.classList.toggle('hidden', !isGoogle);
    falGenerateModels.classList.toggle('hidden', !isFal);
    falEditModels.classList.toggle('hidden', !isFal);
    // Auto-seleziona il primo modello del provider attivo
    if (isFal) {
        modelSelect.value = 'fal-ai/flux-2-pro/edit';
    } else {
        modelSelect.value = 'gemini-3.1-flash-image-preview';
    }
    customModelWrapper.classList.add('hidden');
}
providerSelect.addEventListener('change', updateProviderUI);
modelSelect.addEventListener('change', () => { customModelWrapper.classList.toggle('hidden', modelSelect.value !== 'custom'); });
toggleApiKey.addEventListener('click', () => { externalApiKey.type = externalApiKey.type === 'password' ? 'text' : 'password'; });
strengthSlider.addEventListener('input', () => { strengthValue.textContent = strengthSlider.value; });

/** Determina se il modello corrente è un modello "edit" */
function isEditModel() {
    const m = getModelId();
    return m.includes('/edit') || m.includes('seedream');
}

/** Costruisce le opts per Fal.ai */
function getFalOpts(maskFile) {
    const opts = {};
    if (providerSelect.value === 'fal') {
        opts.strength = parseFloat(strengthSlider.value);
        if (maskFile) opts.maskFile = maskFile;
    }
    return opts;
}

/** Per il raffinamento con Fal.ai, usa automaticamente il modello edit */
function getRefineModelId() {
    if (providerSelect.value === 'fal') {
        const m = getModelId();
        // Se l'utente ha già scelto un modello edit, usalo
        if (m.includes('/edit') || m.includes('seedream')) return m;
        // Altrimenti auto-switch a flux-2-pro/edit
        return 'fal-ai/flux-2-pro/edit';
    }
    return getModelId();
}

// ═══════════════════════════════════════
// ██  DRAG & DROP + FILE
// ═══════════════════════════════════════
dropZone.addEventListener('click', () => fileInput.click());
['dragenter', 'dragover'].forEach(ev => dropZone.addEventListener(ev, e => { e.preventDefault(); dropZone.classList.add('drag-over'); }));
['dragleave', 'drop'].forEach(ev => dropZone.addEventListener(ev, e => { e.preventDefault(); dropZone.classList.remove('drag-over'); }));
dropZone.addEventListener('drop', e => { if (e.dataTransfer.files.length) handleFile(e.dataTransfer.files[0]); });
fileInput.addEventListener('change', e => { if (e.target.files.length) handleFile(e.target.files[0]); });
btnChangeImage.addEventListener('click', () => { fileInput.value = ''; fileInput.click(); });

// Input watchers
userEdits.addEventListener('input', () => { btnGeneratePrompt.disabled = !userEdits.value.trim(); });
optimizedPrompt.addEventListener('input', () => { btnGenerateRender.disabled = !optimizedPrompt.value.trim(); });
refineEdits.addEventListener('input', () => { btnRefineGeneratePrompt.disabled = !refineEdits.value.trim(); });
refineOptimizedPrompt.addEventListener('input', () => { btnRefineRender.disabled = !refineOptimizedPrompt.value.trim(); });

// JSON Toggle UI
btnToggleRawJson.addEventListener('click', () => {
    const isHidden = analysisOutput.classList.contains('hidden');
    if (isHidden) {
        analysisOutput.classList.remove('hidden');
        jsonEditorUi.classList.add('hidden');
        btnToggleRawJson.textContent = '[Editor Visivo]';
    } else {
        analysisOutput.classList.add('hidden');
        if (currentAnalysisData && currentAnalysisData.elements) jsonEditorUi.classList.remove('hidden');
        btnToggleRawJson.textContent = '[Raw JSON]';
    }
});

// JSON Rendering Logic
function renderAnalysisUI(data) {
    if(!data || data.parseError || !data.elements) {
        jsonEditorUi.classList.add('hidden');
        analysisOutput.classList.remove('hidden');
        btnToggleRawJson.classList.add('hidden');
        return;
    }
    
    btnToggleRawJson.classList.remove('hidden');
    if (btnToggleRawJson.textContent === '[Raw JSON]') {
       jsonEditorUi.classList.remove('hidden');
       analysisOutput.classList.add('hidden');
    }
    
    jsonDesignStyle.value = data.design_style || '';
    jsonColorPalette.value = data.overall_color_palette || '';
    
    jsonDesignStyle.onchange = (e) => { currentAnalysisData.design_style = e.target.value; updateRawOutput(); };
    jsonColorPalette.onchange = (e) => { currentAnalysisData.overall_color_palette = e.target.value; updateRawOutput(); };
    
    renderElementsList();
}

function renderElementsList() {
    jsonElementsList.innerHTML = '';
    const els = currentAnalysisData.elements || [];
    els.forEach((el, index) => {
        const card = document.createElement('div');
        card.className = 'json-element-card';
        card.innerHTML = `
            <div class="json-card-header">
                <span class="json-card-title">${el.name || 'Elemento'}</span>
                <button class="json-card-del" title="Rimuovi" data-idx="${index}">✕</button>
            </div>
            <div class="json-card-field" title="Materiale">
                <span class="json-card-field-icon">🧱</span>
                <input type="text" class="json-card-input" value="${el.material || ''}" placeholder="Materiale" data-field="material" data-idx="${index}" />
            </div>
             <div class="json-card-field" title="Colore">
                <span class="json-card-field-icon">🎨</span>
                <input type="text" class="json-card-input" value="${el.color || ''}" placeholder="Colore" data-field="color" data-idx="${index}" />
            </div>
        `;
        jsonElementsList.appendChild(card);
    });
    
    jsonElementsList.querySelectorAll('.json-card-input').forEach(inp => {
        inp.addEventListener('change', (e) => {
            const idx = e.target.dataset.idx; const field = e.target.dataset.field;
            currentAnalysisData.elements[idx][field] = e.target.value; updateRawOutput();
        });
    });
    
    jsonElementsList.querySelectorAll('.json-card-del').forEach(btn => {
        btn.addEventListener('click', (e) => {
             const idx = e.target.dataset.idx;
             currentAnalysisData.elements.splice(idx, 1);
             renderElementsList(); updateRawOutput();
        });
    });
}

function updateRawOutput() {
    if(currentAnalysisData) analysisOutput.value = JSON.stringify(currentAnalysisData, null, 2);
}

// ═══════════════════════════════════════
// ██  CORE WORKFLOW
// ═══════════════════════════════════════
function handleFile(file) {
    if (!file.type.match('image.*')) { showToast('Formato non valido. Usa JPG, PNG o WEBP.', 'error'); return; }
    if (file.size > 10 * 1024 * 1024) { showToast('File troppo grande (max 10MB).', 'error'); return; }
    currentImageFile = file;
    const reader = new FileReader();
    reader.onload = e => {
        imagePreview.src = e.target.result;
        imagePreview.onload = () => setupCanvas();
        dropZone.classList.add('hidden');
        previewContainer.classList.remove('hidden');
        resetAllSections();
    };
    reader.readAsDataURL(file);
}

// ── ANALISI ──
btnAnalyze.addEventListener('click', async () => {
    if (!currentImageFile) return;
    btnAnalyze.disabled = true;
    loadingAnalyze.classList.remove('hidden');
    try {
        if (!googleApiKey) { throw new Error("API Key Google Gemini mancante. Configurala in Vercel."); }
        // Invia immagine annotata se ci sono annotazioni
        const fileToSend = hasAnnotations() ? getAnnotatedImageFile() : currentImageFile;
        const resultText = await analyzeEnvironment(fileToSend, googleApiKey);
        
        let jsonObj;
        try {
            jsonObj = JSON.parse(resultText);
            currentAnalysisData = jsonObj;
        } catch (e) {
            console.error("Failed to parse analysis JSON:", e);
            jsonObj = { rawText: resultText, parseError: true };
            currentAnalysisData = jsonObj;
        }
        
        // Formatta il JSON a schermo e UI 
        analysisOutput.value = JSON.stringify(jsonObj, null, 2);
        renderAnalysisUI(jsonObj);

        // Estrai il setting_type
        const st = (jsonObj.setting_type || '').toLowerCase();
        envTypeSelect.value = st.includes('interno') || st.includes('interior') ? 'interno' : st.includes('esterno') || st.includes('exterior') ? 'esterno' : 'auto';
        
        unlockSection(sectionB); unlockSection(sectionC);
        showToast('Analisi completata!', 'success');
        sectionB.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } catch (err) { showToast('Errore analisi: ' + err.message, 'error'); }
    finally { loadingAnalyze.classList.add('hidden'); btnAnalyze.disabled = false; }
});

// ── STILE DI RIFERIMENTO (FASE C E G) ──
function renderStylePreviews(filesArray, containerEl, btnUploadEl, inputEl) {
    containerEl.innerHTML = '';
    if (filesArray.length === 0) {
        containerEl.classList.add('hidden');
        btnUploadEl.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="17 8 12 3 7 8"></polyline><line x1="12" y1="3" x2="12" y2="15"></line></svg> Seleziona Immagini Stile`;
        return;
    }
    
    containerEl.classList.remove('hidden');
    btnUploadEl.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="17 8 12 3 7 8"></polyline><line x1="12" y1="3" x2="12" y2="15"></line></svg> Aggiungi altre (${filesArray.length})`;
    
    filesArray.forEach((file, idx) => {
        const reader = new FileReader();
        reader.onload = e => {
            const wrapper = document.createElement('div');
            wrapper.style.cssText = 'position:relative; display:inline-block;';
            const img = document.createElement('img');
            img.src = e.target.result;
            img.style.cssText = 'width: 80px; height: 80px; object-fit: cover; border-radius: 6px; border: 1px solid var(--border-dark);';
            
            const btnDel = document.createElement('button');
            btnDel.innerHTML = '✕';
            btnDel.style.cssText = 'position:absolute; top:-5px; right:-5px; width:20px; height:20px; background:var(--danger); color:white; border-radius:50%; border:none; cursor:pointer; font-size:10px; display:flex; align-items:center; justify-content:center; padding:0;';
            btnDel.onclick = () => {
                filesArray.splice(idx, 1);
                renderStylePreviews(filesArray, containerEl, btnUploadEl, inputEl);
            };
            
            wrapper.appendChild(img);
            wrapper.appendChild(btnDel);
            containerEl.appendChild(wrapper);
        };
        reader.readAsDataURL(file);
    });
}

btnUploadStyleC.addEventListener('click', () => styleRefInputC.click());
styleRefInputC.addEventListener('change', e => { 
    if(e.target.files.length) {
        for(let i=0; i<e.target.files.length; i++) {
            if(e.target.files[i].type.match('image.*')) styleFilesC.push(e.target.files[i]);
        }
        renderStylePreviews(styleFilesC, styleRefPreviewContainerC, btnUploadStyleC, styleRefInputC);
        styleRefInputC.value = ''; // Reset per ricaricare la stessa immagine se serve
    } 
});

btnUploadStyleG.addEventListener('click', () => styleRefInputG.click());
styleRefInputG.addEventListener('change', e => { 
    if(e.target.files.length) {
        for(let i=0; i<e.target.files.length; i++) {
            if(e.target.files[i].type.match('image.*')) styleFilesG.push(e.target.files[i]);
        }
        renderStylePreviews(styleFilesG, styleRefPreviewContainerG, btnUploadStyleG, styleRefInputG);
        styleRefInputG.value = '';
    } 
});

// ── PROMPT ──
btnGeneratePrompt.addEventListener('click', async () => {
    const edits = userEdits.value.trim(); if (!edits) return;
    btnGeneratePrompt.disabled = true; loadingPrompt.classList.remove('hidden');
    try {
        // Passa l'immagine originale (o annotata, a scopo di guida per il LLM)
        const imgForPrompt = hasAnnotations('main') ? getAnnotatedImageFile('main') : currentImageFile;
        // Passa l'intero array di stili
        const prompt = await generateOptimizedPrompt(analysisOutput.value, envTypeSelect.value, edits, googleApiKey, imgForPrompt, styleFilesC);
        optimizedPrompt.value = prompt;
        unlockSection(sectionD); btnGenerateRender.disabled = false;
        showToast('Prompt generato!', 'success');
        sectionD.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } catch (err) { showToast('Errore prompt: ' + err.message, 'error'); }
    finally { loadingPrompt.classList.add('hidden'); btnGeneratePrompt.disabled = !edits; }
});

// ── RENDER (con varianti) ──
btnGenerateRender.addEventListener('click', async () => {
    const promptValue = optimizedPrompt.value.trim();
    if (!promptValue || !currentImageFile) return;
    const numVariants = parseInt(variantCount.value);
    btnGenerateRender.disabled = true; loadingRender.classList.remove('hidden');
    loadingRenderText.textContent = numVariants > 1 ? `Generazione ${numVariants} varianti...` : 'Generazione render in corso...';

    try {
        const modelId = getModelId(), apiKey = getApiKey();
        if (modelSelect.value === 'custom' && !modelId) { showToast('Model ID mancante.', 'error'); return; }

        // Manda l'immagine ORIGINALE PULITA come base. La maschera viene mandata a parte (opts.maskFile)
        // Così il renderer non disegna i cerchi rossi veri e propri ma li usa solo come confini d'intervento matematici.
        const fileToSend = currentImageFile;

        // Genera N varianti in parallelo
        const promises = [];
        const baseOpts = getFalOpts();
        // Allega i nuovi asset generati all'oggetto opzioni
        const opts = { ...baseOpts, maskFile: getMaskFile('main'), styleImages: styleFilesC };
        
        for (let i = 0; i < numVariants; i++) {
            promises.push(generateArchitectureRender(providerSelect.value, modelId, apiKey, fileToSend, promptValue, opts));
        }
        const results = await Promise.allSettled(promises);
        currentVariants = results.filter(r => r.status === 'fulfilled').map(r => r.value);
        const failed = results.filter(r => r.status === 'rejected').length;

        if (currentVariants.length === 0) { throw new Error('Nessuna variante generata con successo.'); }
        if (failed > 0) showToast(`${failed} variante/i fallite.`, 'error');

        // Aggiungi alla cronologia
        currentVariants.forEach((dataUrl, i) => {
            addToHistory(dataUrl, numVariants > 1 ? `Variante ${i + 1}` : userEdits.value.trim().slice(0, 40));
        });

        // Se multiple varianti, mostra la griglia
        if (currentVariants.length > 1) {
            variantsGrid.innerHTML = currentVariants.map((url, i) =>
                `<div class="variant-card${i === 0 ? ' selected' : ''}" data-vidx="${i}">
                    <img src="${url}" alt="Variante ${i + 1}" />
                    <span class="variant-card-label">V${i + 1}</span>
                    <div class="variant-card-select">✓ Selezionata</div>
                </div>`
            ).join('');
            variantsGrid.classList.remove('hidden');
            // Click to select
            variantsGrid.querySelectorAll('.variant-card').forEach(el => {
                el.addEventListener('click', () => {
                    variantsGrid.querySelectorAll('.variant-card').forEach(c => c.classList.remove('selected'));
                    el.classList.add('selected');
                    selectedVariantIndex = parseInt(el.dataset.vidx);
                    const chosen = currentVariants[selectedVariantIndex];
                    lastRenderDataUrl = chosen;
                    lastRenderFile = dataUrlToFile(chosen, 'render_variant.png');
                    showSlider(imagePreview.src, chosen);
                });
            });
        } else {
            variantsGrid.classList.add('hidden');
        }

        // Seleziona la prima variante
        selectedVariantIndex = 0;
        lastRenderDataUrl = currentVariants[0];
        lastRenderFile = dataUrlToFile(currentVariants[0], 'render_output.png');

        showSlider(imagePreview.src, currentVariants[0]);
        unlockSection(sectionF); renderActions.classList.remove('hidden');
        hideSection(sectionG);
        showToast(`${currentVariants.length} render generato/i! 🎉`, 'success');
        sectionF.scrollIntoView({ behavior: 'smooth', block: 'start' });

    } catch (err) { showToast('Errore generazione: ' + err.message, 'error'); }
    finally { loadingRender.classList.add('hidden'); btnGenerateRender.disabled = false; }
});

// ── DOWNLOAD ──
btnDownload.addEventListener('click', () => {
    if (!lastRenderDataUrl) return;
    const a = document.createElement('a');
    a.href = lastRenderDataUrl; a.download = `Mae_Home_Render_${Date.now()}.png`;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    showToast('Immagine scaricata!', 'success');
});

// ── RICOMINCIA / ITERA ──
btnNewIteration.addEventListener('click', () => {
    resetAllSections();
    unlockSection(sectionB); unlockSection(sectionC);
    sectionC.scrollIntoView({ behavior: 'smooth', block: 'center' });
    userEdits.focus();
    showToast('Pronto per una nuova iterazione!');
});

// ═══════════════════════════════════════
// ██  REFINE
// ═══════════════════════════════════════
btnRefine.addEventListener('click', () => {
    if (!lastRenderDataUrl) return;
    refineSourceImg.src = lastRenderDataUrl;
    refineEdits.value = ''; refineOptimizedPrompt.value = '';
    refinePromptSection.classList.add('hidden');
    btnRefineGeneratePrompt.disabled = true; btnRefineRender.disabled = true;
    unlockSection(sectionG);
    sectionG.scrollIntoView({ behavior: 'smooth', block: 'center' });
    refineEdits.focus();
});

btnRefineGeneratePrompt.addEventListener('click', async () => {
    const edits = refineEdits.value.trim(); if (!edits) return;
    btnRefineGeneratePrompt.disabled = true; loadingRefinePrompt.classList.remove('hidden');
    try {
        // 1. Analizza prima il nuovo render come JSON architettonico
        const analysisText = await analyzeEnvironment(lastRenderFile, googleApiKey);
        let jsonObj;
        try { jsonObj = JSON.parse(analysisText); } catch (e) { jsonObj = { rawText: analysisText }; }
        const formattedJson = JSON.stringify(jsonObj, null, 2);

        // 2. Passa l'analisi al prompt engineering e allega eventuali annotazioni e immagini di stile usate in Refinement
        const refineImgForPrompt = hasAnnotations('refine') ? getAnnotatedImageFile('refine') : lastRenderFile;
        const prompt = await generateRefinementPrompt(formattedJson, refineImgForPrompt, edits, googleApiKey, styleFilesG);
        refineOptimizedPrompt.value = prompt;
        refinePromptSection.classList.remove('hidden'); btnRefineRender.disabled = false;
        showToast('Prompt raffinamento pronto con logica JSON!', 'success');
    } catch (err) { showToast('Errore: ' + err.message, 'error'); }
    finally { loadingRefinePrompt.classList.add('hidden'); btnRefineGeneratePrompt.disabled = !edits; }
});

btnRefineRender.addEventListener('click', async () => {
    const promptValue = refineOptimizedPrompt.value.trim();
    if (!promptValue || !lastRenderFile) return;
    btnRefineRender.disabled = true; loadingRefineRender.classList.remove('hidden');
    try {
        const modelId = getRefineModelId(), apiKey = getApiKey();
        const opts = getFalOpts();
        // Aggiungi Maschera (se c'è) e Stile di Riferimento (se c'è) della sezione Refine
        opts.maskFile = getMaskFile('refine');
        opts.styleImages = styleFilesG;
        // Per raffinamento con Fal.ai edit, abbassa la strength per preservare di più
        if (providerSelect.value === 'fal') opts.strength = Math.min(opts.strength || 0.85, 0.7);
        // L'immagine *base* resta sempre e solo l'ultimo Render vero pulito
        const renderB64 = await generateArchitectureRender(providerSelect.value, modelId, apiKey, lastRenderFile, promptValue, opts);
        addToHistory(renderB64, 'Raffinamento: ' + refineEdits.value.trim().slice(0, 30));
        lastRenderDataUrl = renderB64;
        lastRenderFile = dataUrlToFile(renderB64, 'render_refined.png');
        showSlider(imagePreview.src, renderB64);
        variantsGrid.classList.add('hidden');
        hideSection(sectionG);
        sectionF.scrollIntoView({ behavior: 'smooth', block: 'start' });
        showToast('Raffinamento completato! 🎨', 'success');
    } catch (err) { showToast('Errore raffinamento: ' + err.message, 'error'); }
    finally { loadingRefineRender.classList.add('hidden'); btnRefineRender.disabled = false; }
});

// ═══════════════════════════════════════
// ██  SAVE PROJECT ZIP
// ═══════════════════════════════════════
btnSaveProject.addEventListener('click', () => { saveModal.classList.remove('hidden'); clientName.focus(); });
btnSaveCancel.addEventListener('click', () => { saveModal.classList.add('hidden'); });
saveModal.addEventListener('click', e => { if (e.target === saveModal) saveModal.classList.add('hidden'); });

btnSaveConfirm.addEventListener('click', async () => {
    const name = clientName.value.trim() || 'Progetto_MaeHome';
    btnSaveConfirm.disabled = true; btnSaveConfirm.textContent = 'Preparazione ZIP...';

    try {
        const zip = new JSZip();
        const folder = zip.folder(name);

        // Originale
        if (currentImageFile) {
            const buf = await currentImageFile.arrayBuffer();
            folder.file('originale.' + (currentImageFile.type.split('/')[1] || 'jpg'), buf);
        }

        // Analisi
        if (analysisOutput.value) folder.file('analisi.txt', analysisOutput.value);

        // Prompt
        if (optimizedPrompt.value) folder.file('prompt.txt', optimizedPrompt.value);

        // Tutti i render
        renderHistory.forEach((item, i) => {
            const b64 = item.dataUrl.split(',')[1];
            folder.file(`render_${String(i + 1).padStart(2, '0')}_${item.label.replace(/[^a-zA-Z0-9]/g, '_').slice(0, 30)}.png`, b64, { base64: true });
        });

        const blob = await zip.generateAsync({ type: 'blob' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `${name.replace(/\s+/g, '_')}.zip`;
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
        URL.revokeObjectURL(a.href);

        saveModal.classList.add('hidden');
        showToast(`Progetto "${name}" salvato!`, 'success');
    } catch (err) {
        showToast('Errore salvataggio: ' + err.message, 'error');
    } finally {
        btnSaveConfirm.disabled = false; btnSaveConfirm.textContent = 'Scarica ZIP';
    }
});

// ═══════════════════════════════════════
// ██  RESET
// ═══════════════════════════════════════
function resetAllSections() {
    lockSection(sectionB); lockSection(sectionC); lockSection(sectionD);
    lockSection(sectionF); hideSection(sectionG);
    analysisOutput.value = ''; envTypeSelect.value = 'auto';
    userEdits.value = ''; optimizedPrompt.value = '';
    lastRenderDataUrl = null; lastRenderFile = null;
    currentVariants = []; selectedVariantIndex = 0;
    btnGeneratePrompt.disabled = true; btnGenerateRender.disabled = true;
    sliderContainer.classList.add('hidden'); variantsGrid.classList.add('hidden');
    renderActions.classList.add('hidden');
    refineEdits.value = ''; refineOptimizedPrompt.value = '';
    refinePromptSection.classList.add('hidden');
}
