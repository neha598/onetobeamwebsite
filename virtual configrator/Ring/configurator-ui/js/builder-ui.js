/**
 * builder-ui.js
 * 3-Column DOM rendering, drag-and-drop reordering, and Visual Condition Builder.
 */

var dragSrcCatIdx = null;
var dragSrcOptIdx = null;

function createDragHandle() {
  var h = document.createElement('div');
  h.className = 'drag-handle';
  h.title = 'Drag to re-order';
  return h;
}

function resolveMediaSrcForBuilder(src) {
  if (!src) return '';
  return src.replace(/^(\.\/)?configurator[-_]ui\//i, './');
}

function renderCategoriesList() {
  var container = document.getElementById('categoryList');
  document.getElementById('catCount').textContent = state.categories.length;
  container.innerHTML = '';

  state.categories.forEach(function(cat, idx) {
    var card = document.createElement('div');
    card.className = 'item-card' + (state.activeType === 'category' && state.selectedCategory === cat ? ' is-active' : '');
    card.draggable = true;
    card.dataset.index = String(idx);

    var handle = createDragHandle();

    var info = document.createElement('div');
    info.className = 'item-info';

    var texts = document.createElement('div');
    texts.className = 'item-texts';

    var name = document.createElement('div');
    name.className = 'item-name';
    name.textContent = cat.label || cat.category;

    var subtext = document.createElement('div');
    subtext.className = 'item-subtext';
    subtext.innerHTML = '<span class="tag">' + (cat.ui_type || 'cards') + '</span>';

    texts.appendChild(name);
    texts.appendChild(subtext);
    info.appendChild(handle);
    if (cat.icon_path) {
      var catThumb = document.createElement('div');
      catThumb.className = 'item-thumb';
      var catImg = document.createElement('img');
      catImg.src = resolveMediaSrcForBuilder(cat.icon_path);
      catImg.alt = cat.label || cat.category;
      catThumb.appendChild(catImg);
      info.appendChild(catThumb);
    }
    info.appendChild(texts);

    var actions = document.createElement('div');
    actions.className = 'item-actions';

    var btnDel = document.createElement('button');
    btnDel.className = 'icon-btn danger';
    btnDel.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>';
    btnDel.addEventListener('click', function(e) {
      e.stopPropagation();
      if (confirm('Delete category "' + (cat.label || cat.category) + '" and all its options?')) {
        pushHistory('Delete Category (' + (cat.label || cat.category) + ')');
        var catKey = cat.category || cat.id;
        state.categories.splice(idx, 1);
        state.options = state.options.filter(function(o) { return norm(o.category) !== norm(catKey); });
        if (state.selectedCategory === cat) {
          state.selectedCategory = state.categories[0] || null;
          state.selectedOption = null;
          state.activeType = state.selectedCategory ? 'category' : null;
        }
        cleanupCategoryReferencesInConditions(catKey);
        renderAll();
        if (typeof triggerAutoSave === 'function') triggerAutoSave();
      }
    });

    actions.appendChild(btnDel);
    card.appendChild(info);
    card.appendChild(actions);

    card.addEventListener('click', function() {
      state.selectedCategory = cat;
      state.selectedOption = null;
      state.activeType = 'category';
      renderAll();
    });

    // Drag & Drop Events
    card.addEventListener('dragstart', function(e) {
      dragSrcCatIdx = idx;
      card.classList.add('is-dragging');
      e.dataTransfer.effectAllowed = 'move';
    });
    card.addEventListener('dragend', function() {
      card.classList.remove('is-dragging');
      document.querySelectorAll('#categoryList .item-card').forEach(function(c) {
        c.classList.remove('drag-over-top', 'drag-over-bottom');
      });
    });
    card.addEventListener('dragover', function(e) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      var rect = card.getBoundingClientRect();
      var midpoint = rect.top + rect.height / 2;
      if (e.clientY < midpoint) {
        card.classList.add('drag-over-top');
        card.classList.remove('drag-over-bottom');
      } else {
        card.classList.add('drag-over-bottom');
        card.classList.remove('drag-over-top');
      }
    });
    card.addEventListener('dragleave', function() {
      card.classList.remove('drag-over-top', 'drag-over-bottom');
    });
    card.addEventListener('drop', function(e) {
      e.preventDefault();
      card.classList.remove('drag-over-top', 'drag-over-bottom');
      if (dragSrcCatIdx === null || dragSrcCatIdx === idx) return;

      pushHistory('Re-order Categories');
      var moved = state.categories.splice(dragSrcCatIdx, 1)[0];
      state.categories.splice(idx, 0, moved);

      state.categories.forEach(function(c, i) {
        c.order = String(i + 1);
      });

      dragSrcCatIdx = null;
      renderAll();
      if (typeof triggerAutoSave === 'function') triggerAutoSave();
    });

    container.appendChild(card);
  });
}

function renderOptionsList() {
  var container = document.getElementById('optionList');
  container.innerHTML = '';

  if (!state.selectedCategory) {
    document.getElementById('optCount').textContent = '0';
    container.innerHTML = '<div style="text-align:center; padding:30px; color:#64748b; font-size:13px;">Select a category on the left to view options.</div>';
    return;
  }

  var catId = norm(state.selectedCategory.category);
  var filteredOpts = state.options.filter(function(o) { return norm(o.category) === catId; });

  document.getElementById('optCount').textContent = filteredOpts.length;

  if (!filteredOpts.length) {
    container.innerHTML = '<div style="text-align:center; padding:30px; color:#64748b; font-size:13px;">No options in this category yet. Click <strong>+ Add Option</strong> above to create one.</div>';
    return;
  }

  filteredOpts.forEach(function(opt, idx) {
    var globalIdx = state.options.indexOf(opt);
    var card = document.createElement('div');
    card.className = 'item-card' + (state.activeType === 'option' && state.selectedOption === opt ? ' is-active' : '');
    card.draggable = true;
    card.dataset.index = String(idx);

    var handle = createDragHandle();

    var info = document.createElement('div');
    info.className = 'item-info';

    var order = document.createElement('div');
    order.className = 'item-order';
    order.textContent = String(idx + 1);

    var parentCat = state.categories.find(function(c) { return norm(c.category) === norm(opt.category); });
    var isTextOpt = (parentCat && norm(parentCat.ui_type) === 'text') || norm(opt.ui_type) === 'text';

    var thumb = document.createElement('div');
    thumb.className = 'item-thumb';
    if (opt.thumbnail_path) {
      var img = document.createElement('img');
      img.src = resolveMediaSrcForBuilder(opt.thumbnail_path);
      img.alt = opt.title || opt.id;
      thumb.appendChild(img);
    } else if (opt.color) {
      thumb.style.background = opt.color;
    } else if (isTextOpt) {
      thumb.innerHTML = '<span style="font-weight:700; font-size:12px; color:#60a5fa;">Aa</span>';
    } else {
      thumb.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#64748b" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><circle cx="8.5" cy="8.5" r="1.5"></circle><polyline points="21 15 16 10 5 21"></polyline></svg>';
    }

    var texts = document.createElement('div');
    texts.className = 'item-texts';

    var name = document.createElement('div');
    name.className = 'item-name';
    name.textContent = opt.title || opt.id;

    var subtext = document.createElement('div');
    subtext.className = 'item-subtext';
    var isDef = opt.default === true || String(opt.default).toUpperCase() === 'TRUE';
    subtext.innerHTML = 'ID: ' + opt.id + (isTextOpt ? ' • <span class="tag">Text</span>' : '') + (isDef ? ' • <span class="tag" style="background:#10b981; color:#fff;">Default</span>' : '');

    texts.appendChild(name);
    texts.appendChild(subtext);
    info.appendChild(handle);
    info.appendChild(thumb);
    info.appendChild(texts);

    var actions = document.createElement('div');
    actions.className = 'item-actions';

    var btnDel = document.createElement('button');
    btnDel.className = 'icon-btn danger';
    btnDel.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>';
    btnDel.addEventListener('click', function(e) {
      e.stopPropagation();
      if (confirm('Delete option "' + (opt.title || opt.id) + '"?')) {
        pushHistory('Delete Option (' + (opt.title || opt.id) + ')');
        var optId = opt.id;
        var catKey = opt.category;
        if (globalIdx !== -1) state.options.splice(globalIdx, 1);
        if (state.selectedOption === opt) {
          state.selectedOption = null;
          state.activeType = state.selectedCategory ? 'category' : null;
        }
        cleanupOptionReferencesInConditions(catKey, optId);
        renderAll();
        if (typeof triggerAutoSave === 'function') triggerAutoSave();
      }
    });

    actions.appendChild(btnDel);
    card.appendChild(info);
    card.appendChild(actions);

    card.addEventListener('click', function() {
      state.selectedOption = opt;
      state.activeType = 'option';
      renderAll();
    });

    // Drag & Drop for Options
    card.addEventListener('dragstart', function(e) {
      dragSrcOptIdx = idx;
      card.classList.add('is-dragging');
      e.dataTransfer.effectAllowed = 'move';
    });
    card.addEventListener('dragend', function() {
      card.classList.remove('is-dragging');
      document.querySelectorAll('#optionList .item-card').forEach(function(c) {
        c.classList.remove('drag-over-top', 'drag-over-bottom');
      });
    });
    card.addEventListener('dragover', function(e) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      var rect = card.getBoundingClientRect();
      var midpoint = rect.top + rect.height / 2;
      if (e.clientY < midpoint) {
        card.classList.add('drag-over-top');
        card.classList.remove('drag-over-bottom');
      } else {
        card.classList.add('drag-over-bottom');
        card.classList.remove('drag-over-top');
      }
    });
    card.addEventListener('dragleave', function() {
      card.classList.remove('drag-over-top', 'drag-over-bottom');
    });
    card.addEventListener('drop', function(e) {
      e.preventDefault();
      card.classList.remove('drag-over-top', 'drag-over-bottom');
      if (dragSrcOptIdx === null || dragSrcOptIdx === idx) return;

      var movedOpt = filteredOpts[dragSrcOptIdx];
      var targetOpt = filteredOpts[idx];

      var globalSrc = state.options.indexOf(movedOpt);
      var globalTarget = state.options.indexOf(targetOpt);

      if (globalSrc !== -1 && globalTarget !== -1) {
        pushHistory('Re-order Options');
        state.options.splice(globalSrc, 1);
        state.options.splice(globalTarget, 0, movedOpt);

        var currentCatOpts = state.options.filter(function(o) { return norm(o.category) === catId; });
        currentCatOpts.forEach(function(o, i) {
          o.order = String(i + 1);
        });
      }

      dragSrcOptIdx = null;
      renderAll();
      if (typeof triggerAutoSave === 'function') triggerAutoSave();
    });

    container.appendChild(card);
  });
}

function renderDetailsPanel() {
  var panel = document.getElementById('detailsPanel');
  panel.innerHTML = '';

  if (state.activeType === 'category' && state.selectedCategory) {
    renderCategoryDetails(panel, state.selectedCategory);
  } else if (state.activeType === 'option' && state.selectedOption) {
    renderOptionDetails(panel, state.selectedOption);
  } else {
    panel.innerHTML = '<div class="empty-state"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><line x1="9" y1="3" x2="9" y2="21"></line></svg><h2>No Item Selected</h2><p style="margin-top:6px; font-size:13px;">Select a category or sub-category option on the left to edit properties.</p></div>';
  }
}

function renderCategoryDetails(panel, cat) {
  var wrap = document.createElement('div');

  var header = document.createElement('div');
  header.className = 'panel-title-wrap';
  header.innerHTML = '<div><div class="panel-title">Category: ' + (cat.label || cat.category) + '</div><div class="panel-subtitle">ID Key: ' + cat.category + '</div></div>';
  wrap.appendChild(header);

  var grid = document.createElement('div');
  grid.className = 'form-grid';

  var inpCatKey = null, inpCatLabel = null;

  // Category Display Label
  grid.appendChild(createFieldGroup('Display Label', 'User-facing section title', function() {
    inpCatLabel = document.createElement('input'); inpCatLabel.type = 'text'; inpCatLabel.className = 'input-field'; inpCatLabel.value = cat.label || '';
    inpCatLabel.addEventListener('input', function() {
      cat.label = inpCatLabel.value;
      if (cat._autoKey !== false) {
        var autoId = generateUniqueCategoryId(cat.label, cat);
        if (autoId) {
          cat.category = autoId;
          if (inpCatKey) {
            inpCatKey.value = autoId;
            inpCatKey.style.borderColor = '';
            if (inpCatKey._warnDiv) inpCatKey._warnDiv.style.display = 'none';
          }
        }
      }
      renderCategoriesList();
      if (typeof triggerAutoSave === 'function') triggerAutoSave();
    });
    return inpCatLabel;
  }));

  // Category Key / ID
  grid.appendChild(createFieldGroup('Category ID (Key)', 'Internal key ID', function() {
    var outer = document.createElement('div');
    var wrap = document.createElement('div'); wrap.style.display = 'flex'; wrap.style.gap = '8px';
    inpCatKey = document.createElement('input'); inpCatKey.type = 'text'; inpCatKey.className = 'input-field'; inpCatKey.value = cat.category || '';
    inpCatKey.style.flex = '1';

    var warnDiv = document.createElement('div');
    warnDiv.style.cssText = 'color:#f87171; font-size:11px; margin-top:4px; display:none;';
    inpCatKey._warnDiv = warnDiv;

    function checkCatDup() {
      var isDup = isDuplicateCategoryId(inpCatKey.value, cat);
      if (isDup) {
        inpCatKey.style.borderColor = '#ef4444';
        warnDiv.textContent = '⚠️ Warning: Category ID "' + inpCatKey.value + '" is already used by another category!';
        warnDiv.style.display = 'block';
      } else {
        inpCatKey.style.borderColor = '';
        warnDiv.style.display = 'none';
      }
    }

    inpCatKey.addEventListener('input', function() {
      cat.category = inpCatKey.value;
      cat._autoKey = false;
      checkCatDup();
      renderCategoriesList();
      if (typeof triggerAutoSave === 'function') triggerAutoSave();
    });

    var btnAuto = document.createElement('button'); btnAuto.type = 'button'; btnAuto.className = 'btn'; btnAuto.textContent = '⚡ Auto';
    btnAuto.title = 'Auto-generate unique Key from Display Label';
    btnAuto.addEventListener('click', function() {
      var autoId = generateUniqueCategoryId(cat.label || cat.category, cat);
      if (autoId) {
        pushHistory('Auto-generate Category Key');
        cat.category = autoId;
        inpCatKey.value = autoId;
        cat._autoKey = true;
        checkCatDup();
        renderCategoriesList();
        if (typeof triggerAutoSave === 'function') triggerAutoSave();
      }
    });

    checkCatDup();
    wrap.appendChild(inpCatKey); wrap.appendChild(btnAuto);
    outer.appendChild(wrap); outer.appendChild(warnDiv);
    return outer;
  }));

  // UI Type Select
  grid.appendChild(createFieldGroup('UI Control Type', 'Component layout style', function() {
    var sel = document.createElement('select'); sel.className = 'input-field';
    UI_TYPES.forEach(function(t) {
      var o = document.createElement('option');
      o.value = t.id; o.textContent = t.label;
      if (norm(cat.ui_type) === norm(t.id)) o.selected = true;
      sel.appendChild(o);
    });
    sel.addEventListener('change', function() {
      pushHistory('Change Category UI Type');
      cat.ui_type = sel.value;
      renderAll();
      if (typeof triggerAutoSave === 'function') triggerAutoSave();
    });
    return sel;
  }));

  // Eyebrow / Tag Header
  grid.appendChild(createFieldGroup('Eyebrow / Header Tag', 'Small tag above title (e.g. Customise)', function() {
    var inp = document.createElement('input'); inp.type = 'text'; inp.className = 'input-field'; inp.value = cat.eyebrow || 'Customise';
    inp.addEventListener('input', function() {
      cat.eyebrow = inp.value;
      if (typeof triggerAutoSave === 'function') triggerAutoSave();
    });
    return inp;
  }));

  // Description
  grid.appendChild(createFieldGroup('Description', 'Help text shown under title', function() {
    var txt = document.createElement('textarea');
    txt.className = 'input-field'; txt.value = cat.description || '';
    txt.addEventListener('input', function() {
      cat.description = txt.value;
      if (typeof triggerAutoSave === 'function') triggerAutoSave();
    });
    return txt;
  }, true));

  // Icon Path (File Picker)
  grid.appendChild(createFieldGroup('Icon / Thumbnail Path', 'Sidebar rail icon path', function() {
    return createFileInput(cat.icon_path || '', function(newPath) {
      cat.icon_path = newPath;
      if (typeof triggerAutoSave === 'function') triggerAutoSave();
    }, 'thumbnail');
  }, true));

  // Specific fields for Colorpicker
  if (norm(cat.ui_type) === 'colorpicker') {
    grid.appendChild(createSectionDivider('Colorpicker Settings'));
    grid.appendChild(createFieldGroup('Default Color (Hex)', 'Initial active color (#HEX)', function() {
      var wrapCol = document.createElement('div'); wrapCol.className = 'color-input-wrap';
      var pck = document.createElement('input'); pck.type = 'color'; pck.className = 'color-swatch-picker';
      var curVal = cat.default && cat.default.startsWith('#') ? cat.default : '#3b82f6';
      pck.value = curVal;
      var inp = document.createElement('input'); inp.type = 'text'; inp.className = 'input-field'; inp.value = cat.default || '#3b82f6';
      pck.addEventListener('input', function() {
        inp.value = pck.value;
        cat.default = pck.value;
        if (typeof triggerAutoSave === 'function') triggerAutoSave();
      });
      pck.addEventListener('change', function() {
        pushHistory('Change Default Color (' + (cat.label || cat.category) + ')');
        if (typeof triggerAutoSave === 'function') triggerAutoSave();
      });
      inp.addEventListener('input', function() {
        cat.default = inp.value;
        if (inp.value.startsWith('#')) pck.value = inp.value;
        if (typeof triggerAutoSave === 'function') triggerAutoSave();
      });
      inp.addEventListener('change', function() {
        pushHistory('Change Default Color (' + (cat.label || cat.category) + ')');
        if (typeof triggerAutoSave === 'function') triggerAutoSave();
      });
      wrapCol.appendChild(pck); wrapCol.appendChild(inp);
      return wrapCol;
    }));
  }

  // Specific fields for Slider
  if (norm(cat.ui_type) === 'slider' || norm(cat.ui_type) === 'range') {
    grid.appendChild(createSectionDivider('Slider Specific Settings'));
    grid.appendChild(createFieldGroup('Minimum (Min)', 'Lowest numeric value', function() {
      var inp = document.createElement('input'); inp.type = 'number'; inp.className = 'input-field'; inp.value = cat.min != null ? cat.min : 0;
      inp.addEventListener('input', function() { cat.min = inp.value; if (typeof triggerAutoSave === 'function') triggerAutoSave(); }); return inp;
    }));
    grid.appendChild(createFieldGroup('Maximum (Max)', 'Highest numeric value', function() {
      var inp = document.createElement('input'); inp.type = 'number'; inp.className = 'input-field'; inp.value = cat.max != null ? cat.max : 100;
      inp.addEventListener('input', function() { cat.max = inp.value; if (typeof triggerAutoSave === 'function') triggerAutoSave(); }); return inp;
    }));
    grid.appendChild(createFieldGroup('Step Size', 'Step increment', function() {
      var inp = document.createElement('input'); inp.type = 'number'; inp.className = 'input-field'; inp.value = cat.step != null ? cat.step : 1;
      inp.addEventListener('input', function() { cat.step = inp.value; if (typeof triggerAutoSave === 'function') triggerAutoSave(); }); return inp;
    }));
    grid.appendChild(createFieldGroup('Unit String', 'Unit suffix (mm, cm, in)', function() {
      var inp = document.createElement('input'); inp.type = 'text'; inp.className = 'input-field'; inp.value = cat.unit || '';
      inp.addEventListener('input', function() { cat.unit = inp.value; if (typeof triggerAutoSave === 'function') triggerAutoSave(); }); return inp;
    }));
    grid.appendChild(createFieldGroup('Default Value', 'Initial slider value', function() {
      var inp = document.createElement('input'); inp.type = 'number'; inp.className = 'input-field'; inp.value = cat.default != null ? cat.default : '';
      inp.addEventListener('input', function() { cat.default = inp.value; if (typeof triggerAutoSave === 'function') triggerAutoSave(); }); return inp;
    }));
  }

  // Specific fields for Bottom Options
  if (norm(cat.ui_type) === 'bottom_options') {
    grid.appendChild(createSectionDivider('Bottom Options Settings'));
    grid.appendChild(createFieldGroup('Default Mode / Action', 'Initial active option / mode', function() {
      var inp = document.createElement('input'); inp.type = 'text'; inp.className = 'input-field'; inp.value = cat.default || '';
      inp.addEventListener('input', function() { cat.default = inp.value; if (typeof triggerAutoSave === 'function') triggerAutoSave(); }); return inp;
    }));
  }

  // Specific fields for Text
  if (norm(cat.ui_type) === 'text') {
    grid.appendChild(createSectionDivider('Text Input Settings'));
    grid.appendChild(createFieldGroup('Default Text', 'Initial text placeholder or value', function() {
      var inp = document.createElement('input'); inp.type = 'text'; inp.className = 'input-field'; inp.value = cat.default || '';
      inp.addEventListener('input', function() { cat.default = inp.value; if (typeof triggerAutoSave === 'function') triggerAutoSave(); }); return inp;
    }));
  }

  // Specific fields for Upload
  if (norm(cat.ui_type) === 'upload') {
    grid.appendChild(createSectionDivider('File Upload Settings'));
    grid.appendChild(createFieldGroup('Accept Filter', 'File type filter (image/*)', function() {
      var inp = document.createElement('input'); inp.type = 'text'; inp.className = 'input-field'; inp.value = cat.accept || 'image/*';
      inp.addEventListener('input', function() { cat.accept = inp.value; if (typeof triggerAutoSave === 'function') triggerAutoSave(); }); return inp;
    }, true));
  }

  wrap.appendChild(grid);
  panel.appendChild(wrap);
}

function renderOptionDetails(panel, opt) {
  var wrap = document.createElement('div');

  var header = document.createElement('div');
  header.className = 'panel-title-wrap';
  header.innerHTML = '<div><div class="panel-title">Option: ' + (opt.title || opt.id) + '</div><div class="panel-subtitle">Parent Category: ' + opt.category + ' | ID: ' + opt.id + '</div></div>';
  wrap.appendChild(header);

  var grid = document.createElement('div');
  grid.className = 'form-grid';

  var inpOptId = null, inpOptTitle = null;

  // Parent Category Selector
  grid.appendChild(createFieldGroup('Parent Category', 'Category this option belongs to', function() {
    var sel = document.createElement('select'); sel.className = 'input-field';
    state.categories.forEach(function(c) {
      var o = document.createElement('option');
      o.value = c.category; o.textContent = c.label + ' (' + c.category + ')';
      if (norm(opt.category) === norm(c.category)) o.selected = true;
      sel.appendChild(o);
    });
    sel.addEventListener('change', function() {
      pushHistory('Change Parent Category');
      opt.category = sel.value;
      renderAll();
      if (typeof triggerAutoSave === 'function') triggerAutoSave();
    });
    return sel;
  }));

  // Option Title
  grid.appendChild(createFieldGroup('Option Title', 'Display title on card', function() {
    inpOptTitle = document.createElement('input'); inpOptTitle.type = 'text'; inpOptTitle.className = 'input-field'; inpOptTitle.value = opt.title || '';
    inpOptTitle.addEventListener('input', function() {
      opt.title = inpOptTitle.value;
      if (opt._autoKey !== false) {
        var autoId = generateUniqueOptionId(opt.title, opt);
        if (autoId) {
          opt.id = autoId;
          if (inpOptId) {
            inpOptId.value = autoId;
            inpOptId.style.borderColor = '';
            if (inpOptId._warnDiv) inpOptId._warnDiv.style.display = 'none';
          }
        }
      }
      renderOptionsList();
      if (typeof triggerAutoSave === 'function') triggerAutoSave();
    });
    return inpOptTitle;
  }));

  // Option ID
  grid.appendChild(createFieldGroup('Option ID (Key)', 'Internal identifier', function() {
    var outer = document.createElement('div');
    var wrap = document.createElement('div'); wrap.style.display = 'flex'; wrap.style.gap = '8px';
    inpOptId = document.createElement('input'); inpOptId.type = 'text'; inpOptId.className = 'input-field'; inpOptId.value = opt.id || '';
    inpOptId.style.flex = '1';

    var warnDiv = document.createElement('div');
    warnDiv.style.cssText = 'color:#f87171; font-size:11px; margin-top:4px; display:none;';
    inpOptId._warnDiv = warnDiv;

    function checkOptDup() {
      var isDup = isDuplicateOptionId(inpOptId.value, opt);
      if (isDup) {
        inpOptId.style.borderColor = '#ef4444';
        warnDiv.textContent = '⚠️ Warning: Option ID "' + inpOptId.value + '" is already used by another option!';
        warnDiv.style.display = 'block';
      } else {
        inpOptId.style.borderColor = '';
        warnDiv.style.display = 'none';
      }
    }

    inpOptId.addEventListener('input', function() {
      opt.id = inpOptId.value;
      opt._autoKey = false;
      checkOptDup();
      renderOptionsList();
      if (typeof triggerAutoSave === 'function') triggerAutoSave();
    });

    var btnAuto = document.createElement('button'); btnAuto.type = 'button'; btnAuto.className = 'btn'; btnAuto.textContent = '⚡ Auto';
    btnAuto.title = 'Auto-generate unique Key from Title';
    btnAuto.addEventListener('click', function() {
      var autoId = generateUniqueOptionId(opt.title || opt.id, opt);
      if (autoId) {
        pushHistory('Auto-generate Option Key');
        opt.id = autoId;
        inpOptId.value = autoId;
        opt._autoKey = true;
        checkOptDup();
        renderOptionsList();
        if (typeof triggerAutoSave === 'function') triggerAutoSave();
      }
    });

    checkOptDup();
    wrap.appendChild(inpOptId); wrap.appendChild(btnAuto);
    outer.appendChild(wrap); outer.appendChild(warnDiv);
    return outer;
  }));

  var parentCat = state.categories.find(function(c) { return norm(c.category) === norm(opt.category); });
  var parentIsMixed = parentCat && (norm(parentCat.ui_type) === 'mixed' || norm(parentCat.ui_type) === 'container' || norm(parentCat.ui_type) === 'composite');

  // Option UI Control Type Dropdown (Only available if parent category UI type is MIXED)
  if (parentIsMixed) {
    grid.appendChild(createFieldGroup('Option UI Control Type', 'Specific UI type for this item inside MIXED category', function() {
      var sel = document.createElement('select'); sel.className = 'input-field';
      UI_TYPES.filter(function(t) { return t.id !== 'mixed'; }).forEach(function(t) {
        var o = document.createElement('option');
        o.value = t.id; o.textContent = t.label;
        if (norm(opt.ui_type) === norm(t.id)) o.selected = true;
        sel.appendChild(o);
      });
      sel.addEventListener('change', function() {
        pushHistory('Change Option UI Type');
        opt.ui_type = sel.value;
        renderAll();
        if (typeof triggerAutoSave === 'function') triggerAutoSave();
      });
      return sel;
    }));
  } else {
    opt.ui_type = '';
  }

  // Order
  grid.appendChild(createFieldGroup('Order Index', 'Sort order number', function() {
    var inp = document.createElement('input'); inp.type = 'number'; inp.className = 'input-field'; inp.value = opt.order || 1;
    inp.addEventListener('input', function() {
      opt.order = inp.value;
      if (typeof triggerAutoSave === 'function') triggerAutoSave();
    });
    return inp;
  }));

  // Default Selection Checkbox
  grid.appendChild(createFieldGroup('Default Selection', 'Initial active selection state', function() {
    var wrapCb = document.createElement('label'); wrapCb.className = 'checkbox-wrap';
    var cb = document.createElement('input'); cb.type = 'checkbox';
    cb.checked = (opt.default === true || String(opt.default).toUpperCase() === 'TRUE');
    cb.addEventListener('change', function() {
      pushHistory('Set Default Selection (' + (opt.title || opt.id) + ')');
      opt.default = cb.checked;
      if (cb.checked) {
        // Clear default on sibling options in the same category
        var parentCatId = norm(opt.category);
        state.options.forEach(function(o) {
          if (o !== opt && norm(o.category) === parentCatId) {
            o.default = false;
          }
        });
      }
      renderOptionsList();
      if (typeof triggerAutoSave === 'function') triggerAutoSave();
    });
    var span = document.createElement('span'); span.textContent = 'Set as default selection';
    wrapCb.appendChild(cb); wrapCb.appendChild(span);
    return wrapCb;
  }));

  // Color Hex Picker (for swatches / colorpicker)
  grid.appendChild(createFieldGroup('Color (Hex String)', 'Color swatch or picker default (#HEX)', function() {
    var wrapCol = document.createElement('div'); wrapCol.className = 'color-input-wrap';
    var pck = document.createElement('input'); pck.type = 'color'; pck.className = 'color-swatch-picker';
    pck.value = opt.color && opt.color.startsWith('#') ? opt.color : '#3b82f6';
    var inp = document.createElement('input'); inp.type = 'text'; inp.className = 'input-field'; inp.value = opt.color || '';
    pck.addEventListener('input', function() {
      inp.value = pck.value;
      opt.color = pck.value;
      renderOptionsList();
      if (typeof triggerAutoSave === 'function') triggerAutoSave();
    });
    pck.addEventListener('change', function() {
      pushHistory('Change Option Color (' + (opt.title || opt.id) + ')');
      if (typeof triggerAutoSave === 'function') triggerAutoSave();
    });
    inp.addEventListener('input', function() {
      opt.color = inp.value;
      if (inp.value.startsWith('#')) pck.value = inp.value;
      renderOptionsList();
      if (typeof triggerAutoSave === 'function') triggerAutoSave();
    });
    inp.addEventListener('change', function() {
      pushHistory('Change Option Color (' + (opt.title || opt.id) + ')');
      if (typeof triggerAutoSave === 'function') triggerAutoSave();
    });
    wrapCol.appendChild(pck); wrapCol.appendChild(inp);
    return wrapCol;
  }));

  // Slider / Numeric Range Settings if option is SLIDER or parent is SLIDER
  var parentIsSlider = parentCat && (norm(parentCat.ui_type) === 'slider' || norm(parentCat.ui_type) === 'range');
  var optIsSlider = norm(opt.ui_type) === 'slider' || norm(opt.ui_type) === 'range' || norm(opt.ui_type) === 'number' || (parentIsMixed && (!opt.ui_type || norm(opt.ui_type) === 'slider' || norm(opt.ui_type) === 'range')) || parentIsSlider;

  if (optIsSlider) {
    grid.appendChild(createSectionDivider('Slider / Numeric Range Settings'));
    grid.appendChild(createFieldGroup('Minimum (Min)', 'Lowest numeric value', function() {
      var inp = document.createElement('input'); inp.type = 'number'; inp.className = 'input-field'; inp.value = opt.min != null && opt.min !== '' ? opt.min : (parentCat && parentCat.min != null ? parentCat.min : 0);
      inp.addEventListener('input', function() { opt.min = inp.value; if (typeof triggerAutoSave === 'function') triggerAutoSave(); }); return inp;
    }));
    grid.appendChild(createFieldGroup('Maximum (Max)', 'Highest numeric value', function() {
      var inp = document.createElement('input'); inp.type = 'number'; inp.className = 'input-field'; inp.value = opt.max != null && opt.max !== '' ? opt.max : (parentCat && parentCat.max != null ? parentCat.max : 100);
      inp.addEventListener('input', function() { opt.max = inp.value; if (typeof triggerAutoSave === 'function') triggerAutoSave(); }); return inp;
    }));
    grid.appendChild(createFieldGroup('Step Size', 'Step increment', function() {
      var inp = document.createElement('input'); inp.type = 'number'; inp.className = 'input-field'; inp.value = opt.step != null && opt.step !== '' ? opt.step : (parentCat && parentCat.step != null ? parentCat.step : 1);
      inp.addEventListener('input', function() { opt.step = inp.value; if (typeof triggerAutoSave === 'function') triggerAutoSave(); }); return inp;
    }));
    grid.appendChild(createFieldGroup('Unit String', 'Unit suffix (mm, cm, in)', function() {
      var inp = document.createElement('input'); inp.type = 'text'; inp.className = 'input-field'; inp.value = opt.unit != null && opt.unit !== '' ? opt.unit : (parentCat && parentCat.unit ? parentCat.unit : '');
      inp.addEventListener('input', function() { opt.unit = inp.value; if (typeof triggerAutoSave === 'function') triggerAutoSave(); }); return inp;
    }));
  }

  var optIsText = norm(opt.ui_type) === 'text' || (parentCat && norm(parentCat.ui_type) === 'text');
  if (optIsText) {
    grid.appendChild(createSectionDivider('Text Input Settings'));
    grid.appendChild(createFieldGroup('Placeholder / Initial Text', 'Default text placeholder or value shown in the input box', function() {
      var inp = document.createElement('input'); inp.type = 'text'; inp.className = 'input-field';
      inp.value = (opt.default && opt.default !== true && String(opt.default).toUpperCase() !== 'TRUE') ? opt.default : '';
      inp.placeholder = 'e.g. Enter your custom text...';
      inp.addEventListener('input', function() {
        opt.default = inp.value;
        if (typeof triggerAutoSave === 'function') triggerAutoSave();
      });
      return inp;
    }));
  }

  grid.appendChild(createSectionDivider('Assets & 3D Texture Paths'));

  // Thumbnail Path
  grid.appendChild(createFieldGroup('Thumbnail Image Path', 'Preview thumbnail image', function() {
    return createFileInput(opt.thumbnail_path || '', function(p) {
      opt.thumbnail_path = p;
      renderOptionsList();
      if (typeof triggerAutoSave === 'function') triggerAutoSave();
    }, 'thumbnail');
  }, true));

  // 3D Model GLB Path
  grid.appendChild(createFieldGroup('3D Model GLB Asset Path', 'Verge3D GLB model path', function() {
    return createFileInput(opt.glb_path || '', function(p) {
      opt.glb_path = p;
      if (typeof triggerAutoSave === 'function') triggerAutoSave();
    }, 'model');
  }, true));

  // Diffuse Map Path
  grid.appendChild(createFieldGroup('Diffuse Texture Map', 'Base color map path', function() {
    return createFileInput(opt.diffuse_path || '', function(p) {
      opt.diffuse_path = p;
      if (typeof triggerAutoSave === 'function') triggerAutoSave();
    }, 'texture');
  }));

  // Roughness Map Path
  grid.appendChild(createFieldGroup('Roughness Texture Map', 'Roughness map path', function() {
    return createFileInput(opt.roughness_path || '', function(p) {
      opt.roughness_path = p;
      if (typeof triggerAutoSave === 'function') triggerAutoSave();
    }, 'texture');
  }));

  // Normal Map Path
  grid.appendChild(createFieldGroup('Normal Texture Map', 'Normal bump map path', function() {
    return createFileInput(opt.normal_path || '', function(p) {
      opt.normal_path = p;
      if (typeof triggerAutoSave === 'function') triggerAutoSave();
    }, 'texture');
  }, true));

  grid.appendChild(createSectionDivider('Conditions & Rules'));

  // Visual Condition Builder Component
  grid.appendChild(createFieldGroup('Visibility Conditions', 'Rule logic controlling when this option appears', function() {
    return renderConditionBuilder(opt, function(newCond) {
      pushHistory('Change Conditions (' + (opt.title || opt.id) + ')');
      opt.conditions = newCond;
      if (typeof triggerAutoSave === 'function') triggerAutoSave();
    });
  }, true));

  wrap.appendChild(grid);
  panel.appendChild(wrap);
}

function parseConditionString(str) {
  str = clean(str);
  if (!str) return [];
  var parts = str.split(';');
  var rules = [];
  parts.forEach(function(p) {
    p = clean(p);
    if (!p) return;
    var idxNot = p.indexOf('!=');
    var idxEq = p.indexOf('=');
    var op = '=', cat = '', valStr = '';
    if (idxNot !== -1) {
      op = '!=';
      cat = clean(p.slice(0, idxNot));
      valStr = clean(p.slice(idxNot + 2));
    } else if (idxEq !== -1) {
      op = '=';
      cat = clean(p.slice(0, idxEq));
      valStr = clean(p.slice(idxEq + 1));
    }
    if (cat && valStr) {
      var vals = valStr.split('|').map(clean).filter(Boolean);
      rules.push({ category: cat, operator: op, values: vals });
    }
  });
  return rules;
}

function stringifyConditionRules(rules) {
  if (!rules || !rules.length) return '';
  var out = [];
  rules.forEach(function(r) {
    if (r.category && r.values && r.values.length) {
      out.push(r.category + r.operator + r.values.join('|'));
    }
  });
  return out.join(';');
}

function cleanupOptionReferencesInConditions(catKey, optId) {
  if (!catKey || !optId) return;
  var targetCat = norm(catKey);
  var targetOpt = norm(optId);

  state.options.forEach(function(o) {
    if (!o.conditions) return;
    var rules = parseConditionString(o.conditions);
    var changed = false;
    rules.forEach(function(rule) {
      if (norm(rule.category) === targetCat) {
        var beforeLen = rule.values.length;
        rule.values = rule.values.filter(function(v) { return norm(v) !== targetOpt; });
        if (rule.values.length !== beforeLen) {
          changed = true;
        }
      }
    });
    if (changed) {
      rules = rules.filter(function(r) { return r.values && r.values.length > 0; });
      o.conditions = stringifyConditionRules(rules);
    }
  });
}

function cleanupCategoryReferencesInConditions(catKey) {
  if (!catKey) return;
  var targetCat = norm(catKey);

  state.options.forEach(function(o) {
    if (!o.conditions) return;
    var rules = parseConditionString(o.conditions);
    var beforeLen = rules.length;
    rules = rules.filter(function(r) { return norm(r.category) !== targetCat; });
    if (rules.length !== beforeLen) {
      o.conditions = stringifyConditionRules(rules);
    }
  });
}

function renderConditionBuilder(opt, onChange) {
  var wrap = document.createElement('div');
  wrap.className = 'cond-builder-card';

  var currentRules = parseConditionString(opt.conditions);
  var isAlwaysShow = !clean(opt.conditions);
  var isRawMode = false;
  var modeRadioName = 'cond_mode_' + (opt.category || 'cat') + '_' + (opt.id || 'opt') + '_' + Math.random().toString(36).substr(2, 5);

  function rebuildUI() {
    wrap.innerHTML = '';

    // Mode Toggle
    var modeWrap = document.createElement('div');
    modeWrap.className = 'cond-mode-toggle';

    var lblAlways = document.createElement('label');
    lblAlways.className = 'mode-radio-label';
    var radAlways = document.createElement('input'); radAlways.type = 'radio'; radAlways.name = modeRadioName;
    radAlways.checked = isAlwaysShow;
    lblAlways.appendChild(radAlways);
    lblAlways.appendChild(document.createTextNode('🟢 Always Visible (No Conditions)'));

    var lblCustom = document.createElement('label');
    lblCustom.className = 'mode-radio-label';
    var radCustom = document.createElement('input'); radCustom.type = 'radio'; radCustom.name = modeRadioName;
    radCustom.checked = !isAlwaysShow;
    lblCustom.appendChild(radCustom);
    lblCustom.appendChild(document.createTextNode('⚡ Custom Visibility Rules'));

    radAlways.addEventListener('change', function() {
      if (radAlways.checked) {
        isAlwaysShow = true;
        opt.conditions = '';
        onChange('');
        rebuildUI();
      }
    });

    radCustom.addEventListener('change', function() {
      if (radCustom.checked) {
        isAlwaysShow = false;
        if (!currentRules.length) {
          var targetC = state.categories.find(function(c) { return norm(c.category) !== norm(opt.category); }) || state.categories[0];
          var firstCat = targetC ? targetC.category : '';
          currentRules.push({ category: firstCat, operator: '=', values: [] });
        }
        opt.conditions = stringifyConditionRules(currentRules);
        onChange(opt.conditions);
        rebuildUI();
      }
    });

    modeWrap.appendChild(lblAlways);
    modeWrap.appendChild(lblCustom);
    wrap.appendChild(modeWrap);

    if (isAlwaysShow) {
      var note = document.createElement('div');
      note.style.fontSize = '12px'; note.style.color = '#64748b';
      note.textContent = 'This option will always be visible in the UI without condition checks.';
      wrap.appendChild(note);
      return wrap;
    }

    if (isRawMode) {
      var rawInp = document.createElement('input');
      rawInp.type = 'text'; rawInp.className = 'input-field'; rawInp.value = opt.conditions || '';
      rawInp.style.fontFamily = 'monospace';
      rawInp.addEventListener('input', function() {
        opt.conditions = rawInp.value;
        currentRules = parseConditionString(opt.conditions);
        onChange(opt.conditions);
      });
      var btnSwitch = document.createElement('button');
      btnSwitch.type = 'button'; btnSwitch.className = 'btn'; btnSwitch.style.fontSize = '11px'; btnSwitch.style.marginTop = '6px';
      btnSwitch.textContent = '🎨 Switch to Visual Builder';
      btnSwitch.addEventListener('click', function() { isRawMode = false; rebuildUI(); });

      wrap.appendChild(rawInp);
      wrap.appendChild(btnSwitch);
      return wrap;
    }

    // Rules List
    currentRules.forEach(function(rule, rIdx) {
      var ruleBox = document.createElement('div');
      ruleBox.className = 'cond-rule-item';

      var rHead = document.createElement('div');
      rHead.className = 'cond-rule-header';
      var rTitle = document.createElement('span');
      rTitle.className = 'cond-rule-title';
      rTitle.textContent = 'Rule #' + (rIdx + 1);
      rHead.appendChild(rTitle);

      var btnDelRule = document.createElement('button');
      btnDelRule.type = 'button'; btnDelRule.className = 'icon-btn danger';
      btnDelRule.title = 'Delete Rule';
      btnDelRule.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>';
      btnDelRule.addEventListener('click', function() {
        currentRules.splice(rIdx, 1);
        if (!currentRules.length) {
          isAlwaysShow = true;
          opt.conditions = '';
        } else {
          opt.conditions = stringifyConditionRules(currentRules);
        }
        onChange(opt.conditions);
        rebuildUI();
      });

      rHead.appendChild(btnDelRule);
      ruleBox.appendChild(rHead);

      var rGrid = document.createElement('div');
      rGrid.className = 'cond-rule-grid';

      // Category Selector
      var catSel = document.createElement('select'); catSel.className = 'input-field';
      state.categories.forEach(function(c) {
        var o = document.createElement('option');
        o.value = c.category; o.textContent = (c.label || c.category) + ' (' + c.category + ')';
        if (norm(rule.category) === norm(c.category)) o.selected = true;
        catSel.appendChild(o);
      });
      catSel.addEventListener('change', function() {
        rule.category = catSel.value;
        rule.values = [];
        opt.conditions = stringifyConditionRules(currentRules);
        onChange(opt.conditions);
        rebuildUI();
      });

      // Operator Selector
      var opSel = document.createElement('select'); opSel.className = 'input-field';
      var o1 = document.createElement('option'); o1.value = '='; o1.textContent = 'IS ONE OF (=)';
      var o2 = document.createElement('option'); o2.value = '!='; o2.textContent = 'IS NOT (!=)';
      if (rule.operator === '=') o1.selected = true; else o2.selected = true;
      opSel.appendChild(o1); opSel.appendChild(o2);
      opSel.addEventListener('change', function() {
        rule.operator = opSel.value;
        opt.conditions = stringifyConditionRules(currentRules);
        onChange(opt.conditions);
        rebuildUI();
      });

      rGrid.appendChild(catSel);
      rGrid.appendChild(opSel);
      ruleBox.appendChild(rGrid);

      // Option Checkbox Chips
      var targetCatOpts = state.options.filter(function(o) { return norm(o.category) === norm(rule.category); });
      var chipWrap = document.createElement('div');
      chipWrap.className = 'cond-options-picker';

      if (!targetCatOpts.length) {
        chipWrap.innerHTML = '<span style="font-size:11px; color:#94a3b8;">No options exist under category "' + rule.category + '" yet.</span>';
      } else {
        targetCatOpts.forEach(function(targetOpt) {
          var isChecked = rule.values.some(function(v) { return norm(v) === norm(targetOpt.id); });
          var chip = document.createElement('label');
          chip.className = 'cond-chip' + (isChecked ? ' is-selected' : '');
          var cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = isChecked;
          chip.appendChild(cb);
          chip.appendChild(document.createTextNode(targetOpt.title || targetOpt.id));

          cb.addEventListener('change', function() {
            if (cb.checked) {
              if (!rule.values.some(function(v) { return norm(v) === norm(targetOpt.id); })) {
                rule.values.push(targetOpt.id);
              }
            } else {
              rule.values = rule.values.filter(function(v) { return norm(v) !== norm(targetOpt.id); });
            }
            opt.conditions = stringifyConditionRules(currentRules);
            onChange(opt.conditions);
            rebuildUI();
          });

          chipWrap.appendChild(chip);
        });
      }

      ruleBox.appendChild(chipWrap);
      wrap.appendChild(ruleBox);
    });

    // Action buttons bar
    var btnBar = document.createElement('div');
    btnBar.style.display = 'flex'; btnBar.style.alignItems = 'center'; btnBar.style.justifyContent = 'space-between'; btnBar.style.marginTop = '4px';

    var btnAddR = document.createElement('button');
    btnAddR.type = 'button'; btnAddR.className = 'btn btn-primary'; btnAddR.style.fontSize = '11px'; btnAddR.style.padding = '4px 10px';
    btnAddR.textContent = '+ Add Condition Rule';
    btnAddR.addEventListener('click', function() {
      var targetC = state.categories.find(function(c) { return norm(c.category) !== norm(opt.category); }) || state.categories[0];
      var firstCat = targetC ? targetC.category : '';
      currentRules.push({ category: firstCat, operator: '=', values: [] });
      opt.conditions = stringifyConditionRules(currentRules);
      onChange(opt.conditions);
      rebuildUI();
    });

    var btnRaw = document.createElement('button');
    btnRaw.type = 'button'; btnRaw.className = 'btn'; btnRaw.style.fontSize = '11px'; btnRaw.style.padding = '4px 10px';
    btnRaw.textContent = '⚙ Edit Raw Code';
    btnRaw.addEventListener('click', function() { isRawMode = true; rebuildUI(); });

    btnBar.appendChild(btnAddR);
    btnBar.appendChild(btnRaw);
    wrap.appendChild(btnBar);

    // Rule String Preview
    var prev = document.createElement('div');
    prev.className = 'cond-raw-preview';
    prev.textContent = 'CSV Rule: ' + (opt.conditions || '(Always Visible)');
    wrap.appendChild(prev);

    return wrap;
  }

  return rebuildUI();
}

function createFieldGroup(title, hint, createControlFn, isFull) {
  var group = document.createElement('div');
  group.className = 'form-group' + (isFull ? ' full' : '');
  var lbl = document.createElement('label');
  lbl.className = 'field-label';
  lbl.innerHTML = title + (hint ? ' <span class="hint">' + hint + '</span>' : '');
  group.appendChild(lbl);
  group.appendChild(createControlFn());
  return group;
}

function createSectionDivider(text) {
  var div = document.createElement('div');
  div.className = 'section-divider';
  div.textContent = text;
  return div;
}

function bindPanelAutoHistory() {
  var panel = document.getElementById('detailsPanel');
  if (!panel) return;

  panel.querySelectorAll('input, select, textarea').forEach(function(el) {
    if (el._historyBound) return;
    el._historyBound = true;

    var initVal = el.value;
    var initChecked = el.checked;

    el.addEventListener('focus', function() {
      initVal = el.value;
      initChecked = el.checked;
    });

    el.addEventListener('input', function() {
      if (typeof triggerAutoSave === 'function') triggerAutoSave();
    });

    el.addEventListener('change', function() {
      if (el.type === 'checkbox' || el.type === 'radio') {
        if (el.checked !== initChecked) {
          pushHistory('Toggle Property');
          initChecked = el.checked;
        }
      } else if (el.tagName.toLowerCase() === 'select') {
        pushHistory('Change Selection');
      } else if (el.value !== initVal) {
        pushHistory('Edit Property');
        initVal = el.value;
      }
      if (typeof triggerAutoSave === 'function') triggerAutoSave();
    });

    el.addEventListener('blur', function() {
      if (el.tagName.toLowerCase() !== 'select' && el.type !== 'checkbox' && el.type !== 'radio') {
        if (el.value !== initVal) {
          pushHistory('Edit Property');
          initVal = el.value;
        }
      }
      if (typeof triggerAutoSave === 'function') triggerAutoSave();
    });
  });
}

function renderAll() {
  renderCategoriesList();
  renderOptionsList();
  renderDetailsPanel();
  bindPanelAutoHistory();
}
