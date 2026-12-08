'use strict';

window.addEventListener('load', () => {
    const params = v3d.AppUtils.getPageParams();
    createApp({
        containerId: 'v3d-container',
        fsButtonId: 'fullscreen-button',
        sceneURL: params.load || 'Selfs.gltf',
        logicURL: params.logic || 'visual_logic.js',
    });
});

async function createApp({ containerId, fsButtonId = null, sceneURL, logicURL = '' }) {
    if (!sceneURL) return;

    let PL = null;
    let PE = null;
    if (v3d.AppUtils.isXML(logicURL)) {
        const PUZZLES_DIR = '/puzzles/';
        const logicURLJS = logicURL.match(/(.*)\.xml$/)[1] + '.js';
        PL = await new v3d.PuzzlesLoader().loadEditorWithLogic(PUZZLES_DIR, logicURLJS);
        PE = v3d.PE;
    } else if (v3d.AppUtils.isJS(logicURL)) {
        PL = await new v3d.PuzzlesLoader().loadLogic(logicURL);
    }

    let initOptions = { useFullscreen: true };
    if (PL) {
        initOptions = PL.execInitPuzzles({ container: containerId }).initOptions;
    }
    sceneURL = initOptions.useCompAssets ? `${sceneURL}.xz` : sceneURL;

    const disposeFullscreen = prepareFullscreen(fsButtonId, initOptions.useFullscreen);
    const preloader = initOptions.useCustomPreloader
        ? new v3d.Preloader()
        : new v3d.SimplePreloader({ container: containerId });

    const app = new v3d.App(containerId, { antialias: true }, preloader);
    app.addEventListener('dispose', () => disposeFullscreen && disposeFullscreen());
    app.ExternalInterface = {};
    if (PE) PE.viewportUseAppInstance(app);

    app.loadScene(
        sceneURL,
        () => {
            app.enableControls();
            app.run();

            if (PE) PE.updateAppInstance(app);

            const readyPromise = PL
                ? Promise.allSettled(PL.loadedLibraries || []).then(() => {
                    PL.init(app, initOptions);
                })
                : Promise.resolve();

            readyPromise.then(() => {
                initConfiguratorUI(app, PL);
            });
        },
        null,
        () => {
            console.error(`Unable to load scene: ${sceneURL}`);
        }
    );
}

function prepareFullscreen(fsButtonId, useFullscreen) {
    const fsButton = document.getElementById(fsButtonId);
    if (!fsButton) return null;
    if (!useFullscreen || !document.fullscreenEnabled) {
        fsButton.style.display = 'none';
        return null;
    }

    const onClick = e => {
        e.stopPropagation();
        if (document.fullscreenElement) {
            document.exitFullscreen().catch(() => {});
        } else {
            document.documentElement.requestFullscreen().catch(() => {});
        }
    };

    const onFsChange = () => {
        fsButton.setAttribute('aria-pressed', document.fullscreenElement ? 'true' : 'false');
    };

    fsButton.addEventListener('click', onClick);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
        fsButton.removeEventListener('click', onClick);
        document.removeEventListener('fullscreenchange', onFsChange);
    };
}

function parseCSV(csvText) {
    if (!csvText || !csvText.trim()) return [];
    const lines = csvText.split(/\r?\n/).filter(l => l.trim().length > 0);
    if (lines.length < 2) return [];

    function parseLine(line) {
        const result = [];
        let current = '';
        let inQuotes = false;
        for (let i = 0; i < line.length; i++) {
            const ch = line[i];
            if (ch === '"') {
                if (inQuotes && line[i + 1] === '"') {
                    current += '"';
                    i++;
                } else {
                    inQuotes = !inQuotes;
                }
            } else if (ch === ',' && !inQuotes) {
                result.push(current.trim());
                current = '';
            } else {
                current += ch;
            }
        }
        result.push(current.trim());
        return result;
    }

    const headers = parseLine(lines[0]).map(h => h.toLowerCase());
    const rows = [];
    for (let i = 1; i < lines.length; i++) {
        const vals = parseLine(lines[i]);
        if (!vals.length || (vals.length === 1 && !vals[0])) continue;
        const row = {};
        headers.forEach((h, idx) => {
            row[h] = vals[idx] != null ? vals[idx] : '';
        });
        rows.push(row);
    }
    return rows;
}

function norm(s) {
    return String(s || '').toLowerCase().trim();
}

const SHELF_MATERIAL_MAP = {
    line_wood_brown: 'Line Wood Brown',
    line_wood_grey: 'Line Wood Grey',
    texture_wood: 'Texture Wood',
    wood_pattern: 'Wood Pattern.001',
    gradient_wood: 'Gradient Wood',
    cross_pattern: 'Cross Pattern.001',
    casino_carpet: 'casino_carpet',
};

const POLE_MATERIAL_MAP = {
    black_metal_mirror: 'Black_Metal_Mirror',
    silver_metal_mirror: 'Silver_Metal_Mirror',
    gold_metal_mirror: 'Gold_Metal_Mirror',
    latte_metal_mirror: 'Latte_Metal_Mirror',
    rose_gold_metal_mirror: 'Rose_Gold_Metal_Mirror',
};

function resolveMediaPath(rawPath) {
    const clean = String(rawPath || '').trim();
    if (!clean) return '';
    if (/^(https?:|data:|blob:|\/)/i.test(clean)) return clean;
    if (clean.startsWith('./configurator_media/')) {
        return './configurator-ui/' + clean.slice(2);
    }
    if (clean.startsWith('configurator_media/')) {
        return './configurator-ui/' + clean;
    }
    return clean;
}

function matchesConditions(condStr, selections) {
    const cleanStr = String(condStr || '').trim();
    if (!cleanStr) return true;
    const parts = cleanStr.split(';').map(p => p.trim()).filter(Boolean);
    for (const part of parts) {
        const idxNot = part.indexOf('!=');
        const idxEq = part.indexOf('=');
        let op = '=';
        let cat = '';
        let rawVals = '';
        if (idxNot !== -1) {
            op = '!=';
            cat = part.slice(0, idxNot).trim();
            rawVals = part.slice(idxNot + 2).trim();
        } else if (idxEq !== -1) {
            op = '=';
            cat = part.slice(0, idxEq).trim();
            rawVals = part.slice(idxEq + 1).trim();
        }
        if (!cat || !rawVals) continue;
        const allowed = rawVals.split('|').map(norm).filter(Boolean);
        const cur = norm(selections[cat]);
        const hit = allowed.includes(cur);
        if (op === '=' && !hit) return false;
        if (op === '!=' && hit) return false;
    }
    return true;
}

async function initConfiguratorUI(app, PL) {
    if (app.scene) {
        app.scene.background = new v3d.Color('#cfd2cb');
        app.scene.fog = new v3d.Fog('#cfd2cb', 8.5, 18);
    }
    if (app.renderer) {
        app.renderer.toneMapping = v3d.ACESFilmicToneMapping;
        app.renderer.toneMappingExposure = 0.96;
    }

    const [catText, optText] = await Promise.all([
        fetch('configurator-ui/categories.csv').then(r => (r.ok ? r.text() : '')).catch(() => ''),
        fetch('configurator-ui/options.csv').then(r => (r.ok ? r.text() : '')).catch(() => ''),
    ]);

    const categories = parseCSV(catText).sort((a, b) => Number(a.order || 0) - Number(b.order || 0));
    const options = parseCSV(optText).sort((a, b) => Number(a.order || 0) - Number(b.order || 0));

    const selections = {};
    for (const cat of categories) {
        const key = cat.category;
        const uiType = norm(cat.ui_type);
        if (uiType === 'slider' || uiType === 'range') {
            selections[key] = Number(cat.default || cat.min || 1);
        } else {
            const catOpts = options.filter(o => norm(o.category) === norm(key));
            const defOpt = catOpts.find(o => String(o.default).toUpperCase() === 'TRUE') || catOpts[0];
            selections[key] = cat.default || (defOpt ? defOpt.id : '');
        }
    }

    const uiFlags = {
        showRules: true,
        showBom: false,
        showVariantCount: false,
    };

    const els = {
        catCount: document.getElementById('catCount'),
        dynamicControls: document.getElementById('dynamic-controls'),
        variantPill: document.getElementById('variant-pill'),
        rulesLayer: document.getElementById('rules-layer'),
        bomCard: document.getElementById('bom-card'),
        bomSummary: document.getElementById('bom-summary'),
        bomRows: document.getElementById('bom-rows'),
        bomFooter: document.getElementById('bom-footer'),
        btnRules: document.getElementById('btn-toggle-rules'),
        btnBom: document.getElementById('btn-toggle-bom'),
        btnVariants: document.getElementById('btn-toggle-variants'),
        btnReset: document.getElementById('btn-reset-view'),
        btnZoomIn: document.getElementById('zoom-in-btn'),
        btnZoomOut: document.getElementById('zoom-out-btn'),
    };

    if (els.catCount) els.catCount.textContent = String(categories.length);

    function syncRangeVisual(slider) {
        slider.style.setProperty('--attr-min', slider.min || '0');
        slider.style.setProperty('--attr-max', slider.max || '100');
        slider.style.setProperty('--control-value', slider.value);
    }

    function callPuzzle(procName, ...args) {
        if (PL && PL.procedures && typeof PL.procedures[procName] === 'function') {
            PL.procedures[procName](...args);
        }
    }

    function resolveMaterialName(map, selectedId, categoryKey) {
        const key = norm(selectedId);
        if (map[key]) return map[key];
        const opt = options.find(o => norm(o.category) === norm(categoryKey) && norm(o.id) === key);
        return (opt && (opt.title || opt.id)) || selectedId || '';
    }

    function applyAllToPuzzles() {
        const bays = Math.max(1, Math.min(6, Number(selections.bays) || 3));
        let levels = Math.max(3, Math.min(7, Number(selections.levels) || 5));
        const preset = selections.variant_set || 'mixed';

        if (preset === 'home_office') {
            if (selections.bays < 2) selections.bays = 2;
            if (levels < 4) {
                levels = 4;
                selections.levels = 4;
            }
        }

        callPuzzle('applyBays', selections.bays);
        callPuzzle('applyLevels', selections.levels);
        callPuzzle('applyPreset', preset);
        callPuzzle('applyFrontsOpen', selections.open_fronts || 'closed');
        callPuzzle('applyStyling', selections.styling_objects || 'show');

        const shelfMatName = resolveMaterialName(SHELF_MATERIAL_MAP, selections.shelf_material, 'shelf_material');
        if (shelfMatName) callPuzzle('applyShelfMaterial', shelfMatName);

        const poleMatName = resolveMaterialName(POLE_MATERIAL_MAP, selections.pole_material, 'pole_material');
        if (poleMatName) callPuzzle('applyPoleMaterial', poleMatName);

        if (typeof app.ExternalInterface.onConfiguratorChange === 'function') {
            app.ExternalInterface.onConfiguratorChange({ ...selections });
        }
    }

    function computeActiveRules() {
        const bays = Number(selections.bays) || 3;
        const levels = Number(selections.levels) || 5;
        const preset = selections.variant_set || 'mixed';
        const rules = [];

        if (levels > 4) {
            rules.push({
                id: 'anti-tip',
                text: 'Free-standing over 4 levels → anti-tip anchors added',
                anchorObj: 'Modular_Shelving',
                offset: [0, 0.1 + (levels - 1) * 0.36 + 0.02, -0.17],
            });
        }

        if (preset === 'mixed' || preset === 'storage') {
            rules.push({
                id: 'double-door',
                text: 'Door max. 60 cm → double door (Bay 1)',
                anchorObj: 'Bay1_Door_Left',
                offset: [0.35, 0.0, 0.18],
            });
        }

        if (preset === 'home_office' && bays >= 2) {
            rules.push({
                id: 'desk-height',
                text: 'Desk flap 72–76 cm only → set to 74 cm (Bay 2)',
                anchorObj: 'Bay2_Desk_Flap',
                offset: [0.0, 0.18, 0.18],
            });
        }

        return rules;
    }

    function computeBom() {
        const bays = Number(selections.bays) || 3;
        const levels = Number(selections.levels) || 5;
        const preset = selections.variant_set || 'mixed';
        const frameCount = bays + 1;
        const uprightCount = frameCount * 2;
        const uprightHeightMm = 124 + (levels - 1) * 360;
        const shelvesCount = bays * levels;
        const bracketsCount = frameCount * levels;
        const rows = [
            { name: `Steel upright 20 × 20 mm · ${uprightHeightMm.toLocaleString('en-US')} mm`, qty: `${uprightCount} pcs` },
            { name: `Shelf 774 × 350 × 24 mm`, qty: `${shelvesCount} pcs` },
            { name: `Steel bracket 5 mm · 310 mm`, qty: `${bracketsCount} pcs` },
            { name: `Leveling glide, height-adjustable`, qty: `${uprightCount} pcs` },
            { name: `Steel base rail · 310 mm`, qty: `${frameCount} pcs` },
        ];
        if (levels > 4) {
            rows.push({ name: 'Wall anchor (anti-tip bracket)', qty: `${frameCount} pcs` });
        }
        if (preset === 'mixed' || preset === 'storage') {
            rows.push({ name: 'Carcass insert (Bay 1)', qty: '1 set' });
            rows.push({ name: 'Door 386 × 331 mm', qty: '2 pcs' });
            rows.push({ name: 'Concealed hinge 110°', qty: '4 pcs' });
        }
        if (bays >= 3 && (preset === 'mixed' || preset === 'home_office')) {
            rows.push({ name: 'Carcass insert (Bay 3)', qty: '1 set' });
            rows.push({ name: 'Drawer 774 mm wide', qty: '2 pcs' });
            rows.push({ name: 'Full-extension runner', qty: '2 pairs' });
        }
        if (bays >= 2 && preset === 'home_office') {
            rows.push({ name: 'Desk flap with writing blotter', qty: '1 pc' });
            rows.push({ name: 'Flap stay mechanism', qty: '1 pair' });
        }
        rows.push({ name: 'Assembly kit (screws, hex key, manual)', qty: '1 set' });
        return rows;
    }

    const controlRefs = new Map();

    function syncDockValues() {
        for (const cat of categories) {
            const key = cat.category;
            const uiType = norm(cat.ui_type);
            const ref = controlRefs.get(key);
            if (!ref) continue;

            if (uiType === 'slider' || uiType === 'range') {
                const val = String(selections[key]);
                if (ref.input.value !== val) ref.input.value = val;
                ref.input.setAttribute('aria-valuetext', `${val} ${cat.label || key}`);
                ref.valSpan.textContent = `${val}${cat.unit ? ' ' + cat.unit : ''}`;
                syncRangeVisual(ref.input);
            } else if (uiType === 'dropdown') {
                ref.select.value = selections[key];
            } else {
                const catOpts = options.filter(o => norm(o.category) === norm(key) && matchesConditions(o.conditions, selections));
                const visibleIds = catOpts.map(o => o.id).join('|');
                if (visibleIds !== ref.visibleIds) {
                    renderDynamicDock();
                    return;
                }
                for (const item of ref.buttons) {
                    item.btn.setAttribute('aria-pressed', norm(selections[key]) === norm(item.opt.id) ? 'true' : 'false');
                }
            }
        }
    }

    function renderDynamicDock() {
        els.dynamicControls.innerHTML = '';
        controlRefs.clear();

        for (const cat of categories) {
            const key = cat.category;
            const uiType = norm(cat.ui_type);
            const ctl = document.createElement('div');

            const head = document.createElement('div');
            head.className = 'ctl-head';

            if (uiType === 'slider' || uiType === 'range') {
                ctl.className = 'ctl ctl-slider';
                const lbl = document.createElement('label');
                lbl.className = 'ctl-label';
                const inputId = `cfg-slider-${key}`;
                lbl.setAttribute('for', inputId);
                lbl.textContent = cat.label || key;

                const valSpan = document.createElement('span');
                valSpan.className = 'ctl-val';
                valSpan.setAttribute('aria-hidden', 'true');
                valSpan.textContent = `${selections[key]}${cat.unit ? ' ' + cat.unit : ''}`;

                head.appendChild(lbl);
                head.appendChild(valSpan);
                ctl.appendChild(head);

                const inp = document.createElement('input');
                inp.type = 'range';
                inp.id = inputId;
                inp.min = cat.min || '1';
                inp.max = cat.max || '6';
                inp.step = cat.step || '1';
                inp.value = String(selections[key]);
                inp.setAttribute('aria-valuetext', `${selections[key]} ${cat.label || key}`);
                syncRangeVisual(inp);

                inp.addEventListener('input', () => {
                    selections[key] = Number(inp.value);
                    applyAllToPuzzles();
                    syncDockValues();
                    renderOverlays();
                });

                ctl.appendChild(inp);
                controlRefs.set(key, { input: inp, valSpan });
            } else if (uiType === 'dropdown') {
                ctl.className = 'ctl';
                const lbl = document.createElement('label');
                lbl.className = 'ctl-label';
                const selId = `cfg-select-${key}`;
                lbl.setAttribute('for', selId);
                lbl.textContent = cat.label || key;
                head.appendChild(lbl);
                if (cat.eyebrow) {
                    const eb = document.createElement('span');
                    eb.className = 'ctl-eyebrow';
                    eb.textContent = cat.eyebrow;
                    head.appendChild(eb);
                }
                ctl.appendChild(head);

                const sel = document.createElement('select');
                sel.id = selId;
                sel.className = 'ctl-select';
                const catOpts = options.filter(o => norm(o.category) === norm(key) && matchesConditions(o.conditions, selections));
                for (const opt of catOpts) {
                    const oEl = document.createElement('option');
                    oEl.value = opt.id;
                    oEl.textContent = opt.title || opt.id;
                    if (norm(opt.id) === norm(selections[key])) oEl.selected = true;
                    sel.appendChild(oEl);
                }
                sel.addEventListener('change', () => {
                    selections[key] = sel.value;
                    applyAllToPuzzles();
                    syncDockValues();
                    renderOverlays();
                });

                ctl.appendChild(sel);
                controlRefs.set(key, { select: sel });
            } else {
                ctl.className = 'ctl';
                ctl.setAttribute('role', 'group');
                ctl.setAttribute('aria-label', cat.label || key);

                const lbl = document.createElement('span');
                lbl.className = 'ctl-label';
                lbl.setAttribute('aria-hidden', 'true');
                lbl.textContent = cat.label || key;
                head.appendChild(lbl);
                if (cat.eyebrow) {
                    const eb = document.createElement('span');
                    eb.className = 'ctl-eyebrow';
                    eb.textContent = cat.eyebrow;
                    head.appendChild(eb);
                }
                ctl.appendChild(head);

                const catOpts = options.filter(o => norm(o.category) === norm(key) && matchesConditions(o.conditions, selections));
                const listWrap = document.createElement('div');
                listWrap.className = uiType === 'swatches' ? 'swatch-row' : 'opt-grid';

                const buttons = [];
                for (const opt of catOpts) {
                    const isSelected = norm(selections[key]) === norm(opt.id);
                    const btn = document.createElement('button');
                    btn.type = 'button';
                    btn.id = `cfg-opt-${key}-${opt.id}`;
                    btn.setAttribute('aria-pressed', isSelected ? 'true' : 'false');

                    const thumbUrl = resolveMediaPath(opt.thumbnail_path);
                    if (uiType === 'swatches' && opt.color) {
                        btn.className = 'swatch-btn';
                        btn.setAttribute('aria-label', `${cat.label || key}: ${opt.title || opt.id}`);
                        const dot = document.createElement('span');
                        dot.className = 'swatch-dot';
                        dot.style.setProperty('--swatch', opt.color);
                        btn.appendChild(dot);
                    } else if (thumbUrl) {
                        btn.className = 'pill-opt has-thumb';
                        const img = document.createElement('img');
                        img.className = 'pill-thumb';
                        img.src = thumbUrl;
                        img.alt = '';
                        img.width = 32;
                        img.height = 32;
                        img.decoding = 'async';
                        btn.appendChild(img);

                        const labelSpan = document.createElement('span');
                        labelSpan.className = 'pill-label';
                        labelSpan.textContent = opt.title || opt.id;
                        btn.appendChild(labelSpan);
                    } else {
                        btn.className = 'pill-opt';
                        btn.textContent = opt.title || opt.id;
                    }

                    btn.addEventListener('click', () => {
                        selections[key] = opt.id;
                        applyAllToPuzzles();
                        syncDockValues();
                        renderOverlays();
                    });
                    listWrap.appendChild(btn);
                    buttons.push({ opt, btn });
                }
                ctl.appendChild(listWrap);
                controlRefs.set(key, {
                    buttons,
                    visibleIds: catOpts.map(o => o.id).join('|'),
                });
            }

            els.dynamicControls.appendChild(ctl);
        }
    }

    let ruleNodes = [];
    function renderOverlays() {
        els.btnRules.setAttribute('aria-pressed', uiFlags.showRules ? 'true' : 'false');
        els.btnBom.setAttribute('aria-pressed', uiFlags.showBom ? 'true' : 'false');
        els.btnVariants.setAttribute('aria-pressed', uiFlags.showVariantCount ? 'true' : 'false');

        els.variantPill.hidden = !uiFlags.showVariantCount;
        const bays = Number(selections.bays) || 3;
        const levels = Number(selections.levels) || 5;
        els.variantPill.textContent = `${bays} bay${bays > 1 ? 's' : ''} × ${levels} levels · Shape Keys`;

        els.bomCard.hidden = !uiFlags.showBom;
        if (uiFlags.showBom) {
            const rows = computeBom();
            els.bomSummary.textContent = `${bays} bay${bays > 1 ? 's' : ''} · ${levels} levels · 80 × 35 cm`;
            els.bomRows.innerHTML = rows.map(r => `<tr><td>${escapeHtml(r.name)}</td><td>${escapeHtml(r.qty)}</td></tr>`).join('');
            els.bomFooter.textContent = `Live from 3D model · ${rows.length} items`;
        }

        els.rulesLayer.innerHTML = '';
        ruleNodes = [];
        if (uiFlags.showRules) {
            for (const r of computeActiveRules()) {
                const el = document.createElement('div');
                el.className = 'rule-callout';
                el.innerHTML = `<div class="rule-badge"><span class="rule-prefix">Rule:</span>${escapeHtml(r.text)}</div><div class="rule-stem" aria-hidden="true"></div><div class="rule-dot" aria-hidden="true"></div>`;
                els.rulesLayer.appendChild(el);
                ruleNodes.push({ rule: r, el });
            }
        }
    }

    const projVec = new v3d.Vector3();
    function projectWorld(vec) {
        const dom = app.renderer ? app.renderer.domElement : null;
        const w = dom ? dom.clientWidth : window.innerWidth;
        const h = dom ? dom.clientHeight : window.innerHeight;
        projVec.copy(vec).project(app.camera);
        return {
            x: (projVec.x * 0.5 + 0.5) * w,
            y: (-projVec.y * 0.5 + 0.5) * h,
            visible: projVec.z < 1 && projVec.z > -1,
            w,
            h,
        };
    }

    function updateOverlayLoop() {
        if (app.camera && app.scene) {
            const isMobileSplit = window.matchMedia('(max-width: 780px), (pointer: coarse) and (max-width: 1100px)').matches;
            const pad = 12;

            if (uiFlags.showVariantCount) {
                const levels = Number(selections.levels) || 5;
                const bays = Number(selections.bays) || 3;
                const centerX = -1.2 + (bays * 0.8) / 2;
                const topY = 0.1 + (levels - 1) * 0.36 + 0.28;
                const pt = projectWorld(new v3d.Vector3(centerX, topY, 0));
                if (pt.visible) {
                    const pillW = els.variantPill.offsetWidth || 200;
                    const pillH = els.variantPill.offsetHeight || 28;
                    const x = Math.max(pillW / 2 + pad, Math.min(pt.w - pillW / 2 - pad, pt.x));
                    let y = Math.max(pad + pillH, Math.min(pt.h - pad, pt.y));
                    if (isMobileSplit && uiFlags.showBom) {
                        y = pad + pillH;
                    }
                    els.variantPill.style.left = `${x.toFixed(1)}px`;
                    els.variantPill.style.top = `${y.toFixed(1)}px`;
                }
            }

            if (uiFlags.showRules && ruleNodes.length) {
                const placed = [];
                for (const item of ruleNodes) {
                    const obj = app.scene.getObjectByName(item.rule.anchorObj);
                    const base = obj ? obj.getWorldPosition(new v3d.Vector3()) : new v3d.Vector3(0, 1, 0);
                    if (item.rule.anchorObj === 'Modular_Shelving') {
                        base.set(item.rule.offset[0], item.rule.offset[1], item.rule.offset[2]);
                    } else {
                        base.x += item.rule.offset[0];
                        base.y += item.rule.offset[1];
                        base.z += item.rule.offset[2];
                    }
                    const pt = projectWorld(base);
                    if (!pt.visible) {
                        item.el.style.display = 'none';
                        continue;
                    }
                    item.el.style.display = 'flex';
                    const bw = item.el.offsetWidth || 240;
                    const bh = item.el.offsetHeight || 42;
                    let x = Math.max(bw / 2 + pad, Math.min(pt.w - bw / 2 - pad, pt.x));
                    let y = Math.max(bh + pad, Math.min(pt.h - pad, pt.y));
                    for (const p of placed) {
                        if (Math.abs(x - p.x) < (bw + p.w) * 0.48 && Math.abs(y - p.y) < bh + 6) {
                            y = Math.max(bh + pad, p.y - bh - 8);
                        }
                    }
                    placed.push({ x, y, w: bw, h: bh });
                    item.el.style.left = `${x.toFixed(1)}px`;
                    item.el.style.top = `${y.toFixed(1)}px`;
                }
            }

            if (uiFlags.showBom) {
                const bays = Number(selections.bays) || 3;
                const levels = Number(selections.levels) || 5;
                const rightEdgeX = -1.2 + bays * 0.8 + 0.16;
                const midY = (0.1 + (levels - 1) * 0.36) * 0.55;
                const bp = projectWorld(new v3d.Vector3(rightEdgeX, midY, 0.17));
                const cw = els.bomCard.offsetWidth || 290;
                const ch = els.bomCard.offsetHeight || 320;
                const minTop = (isMobileSplit && uiFlags.showVariantCount) ? 48 : 14;
                const x = Math.max(pad, Math.min(bp.w - cw - pad, bp.x));
                const y = Math.max(minTop, Math.min(Math.max(minTop, bp.h - ch - pad), bp.y - ch * 0.5));
                els.bomCard.style.left = `${x.toFixed(1)}px`;
                els.bomCard.style.top = `${y.toFixed(1)}px`;
            }
        }
        requestAnimationFrame(updateOverlayLoop);
    }

    els.btnRules.addEventListener('click', () => {
        uiFlags.showRules = !uiFlags.showRules;
        renderOverlays();
    });
    els.btnBom.addEventListener('click', () => {
        uiFlags.showBom = !uiFlags.showBom;
        renderOverlays();
    });
    els.btnVariants.addEventListener('click', () => {
        uiFlags.showVariantCount = !uiFlags.showVariantCount;
        renderOverlays();
    });
    els.btnReset.addEventListener('click', () => {
        callPuzzle('resetView');
    });
    els.btnZoomIn.addEventListener('click', () => zoomCamera(app, 0.84));
    els.btnZoomOut.addEventListener('click', () => zoomCamera(app, 1.18));

    applyAllToPuzzles();
    renderDynamicDock();
    renderOverlays();
    requestAnimationFrame(updateOverlayLoop);
}

function zoomCamera(app, factor) {
    if (!app.controls || !app.camera) return;
    const target = app.controls.targetObj
        ? app.controls.targetObj.getWorldPosition(new v3d.Vector3())
        : new v3d.Vector3(-0.05, 0.76, 0);
    const offset = app.camera.position.clone().sub(target);
    const minD = app.controls.minDistance || 1.4;
    const maxD = app.controls.maxDistance || 10.0;
    offset.setLength(Math.max(minD, Math.min(maxD, offset.length() * factor)));
    const nextPos = target.clone().add(offset);
    if (typeof app.controls.tween === 'function') {
        app.controls.tween(nextPos, target, 0.18, () => {}, 0);
    } else {
        app.camera.position.copy(nextPos);
        app.controls.update();
    }
}

function escapeHtml(str) {
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}
