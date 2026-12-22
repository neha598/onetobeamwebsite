/**
 * builder-state.js
 * State management, CSV parsing, CSV generation, and string helpers.
 */

var UI_TYPES = [
  { id: 'cards', label: 'Cards (Grid with Thumbnails)' },
  { id: 'swatches', label: 'Color Swatches (Color Circles)' },
  { id: 'buttons', label: 'Buttons (Pill Selector)' },
  { id: 'dropdown', label: 'Dropdown Select' },
  { id: 'slider', label: 'Slider / Numeric Range' },
  { id: 'colorpicker', label: 'Hex Color Picker' },
  { id: 'upload', label: 'File Upload (Custom Image)' },
  { id: 'text', label: 'Text Input' },
  { id: 'mixed', label: 'Mixed / Container (Multiple Control Types)' },
  { id: 'bottom_options', label: 'Bottom Bar (Viewport Options)' }
];

var state = {
  categories: [],
  options: [],
  settings: {},
  selectedCategory: null,
  selectedOption: null,
  activeType: null // 'category' | 'option' | 'settings'
};

var isDirty = false;
var undoStack = [];
var redoStack = [];
var isUndoRedoOperation = false;
var MAX_HISTORY = 50;

function cloneStateSnapshot() {
  return {
    categories: JSON.parse(JSON.stringify(state.categories)),
    options: JSON.parse(JSON.stringify(state.options)),
    settings: JSON.parse(JSON.stringify(state.settings)),
    selectedCategoryKey: state.selectedCategory ? (state.selectedCategory.category || state.selectedCategory.id) : null,
    selectedOptionId: state.selectedOption ? state.selectedOption.id : null,
    activeType: state.activeType
  };
}

function pushHistory(actionName) {
  isDirty = true;
  if (isUndoRedoOperation) return;
  var snapshot = cloneStateSnapshot();
  snapshot._actionName = actionName || 'Change';
  undoStack.push(snapshot);
  if (undoStack.length > MAX_HISTORY) {
    undoStack.shift();
  }
  redoStack = [];
  updateUndoRedoUI();
}

function restoreStateFromSnapshot(snapshot) {
  state.categories = JSON.parse(JSON.stringify(snapshot.categories));
  state.options = JSON.parse(JSON.stringify(snapshot.options));
  state.settings = JSON.parse(JSON.stringify(snapshot.settings));
  state.activeType = snapshot.activeType;

  if (snapshot.selectedCategoryKey) {
    state.selectedCategory = state.categories.find(function(c) {
      return norm(c.category || c.id) === norm(snapshot.selectedCategoryKey);
    }) || state.categories[0] || null;
  } else {
    state.selectedCategory = state.categories[0] || null;
  }

  if (snapshot.selectedOptionId) {
    state.selectedOption = state.options.find(function(o) {
      return norm(o.id) === norm(snapshot.selectedOptionId);
    }) || null;
  } else {
    state.selectedOption = null;
  }
}

function undo() {
  if (undoStack.length === 0) return;
  isUndoRedoOperation = true;
  var currentSnapshot = cloneStateSnapshot();
  redoStack.push(currentSnapshot);

  var previousSnapshot = undoStack.pop();
  restoreStateFromSnapshot(previousSnapshot);

  if (typeof renderAll === 'function') {
    renderAll();
  }
  if (typeof triggerAutoSave === 'function') {
    triggerAutoSave();
  }
  isUndoRedoOperation = false;
  updateUndoRedoUI();
}

function redo() {
  if (redoStack.length === 0) return;
  isUndoRedoOperation = true;
  var currentSnapshot = cloneStateSnapshot();
  undoStack.push(currentSnapshot);

  var nextSnapshot = redoStack.pop();
  restoreStateFromSnapshot(nextSnapshot);

  if (typeof renderAll === 'function') {
    renderAll();
  }
  if (typeof triggerAutoSave === 'function') {
    triggerAutoSave();
  }
  isUndoRedoOperation = false;
  updateUndoRedoUI();
}

function updateUndoRedoUI() {
  var btnUndo = document.getElementById('btnUndo');
  var btnRedo = document.getElementById('btnRedo');
  if (btnUndo) {
    btnUndo.disabled = (undoStack.length === 0);
    if (undoStack.length > 0) {
      var lastAction = undoStack[undoStack.length - 1]._actionName || 'Change';
      btnUndo.title = 'Undo ' + lastAction + ' (Ctrl+Z)';
    } else {
      btnUndo.title = 'Nothing to Undo (Ctrl+Z)';
    }
  }
  if (btnRedo) {
    btnRedo.disabled = (redoStack.length === 0);
    if (redoStack.length > 0) {
      var nextAction = redoStack[redoStack.length - 1]._actionName || 'Change';
      btnRedo.title = 'Redo ' + nextAction + ' (Ctrl+Y)';
    } else {
      btnRedo.title = 'Nothing to Redo (Ctrl+Y)';
    }
  }
}

function norm(str) {
  return String(str || '').toLowerCase().trim();
}

function clean(val) {
  if (val == null) return '';
  return String(val).trim();
}

function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '_')
    .replace(/^-+|-+$/g, '');
}

function isDuplicateCategoryId(id, currentCat) {
  var normId = norm(id);
  if (!normId) return false;
  return state.categories.some(function(c) {
    return c !== currentCat && norm(c.category || c.id) === normId;
  });
}

function isDuplicateOptionId(id, currentOpt) {
  var normId = norm(id);
  if (!normId) return false;
  return state.options.some(function(o) {
    return o !== currentOpt && norm(o.id) === normId;
  });
}

function generateUniqueCategoryId(baseId, currentCat) {
  var base = slugify(baseId) || 'category';
  var candidate = base;
  var counter = 2;
  while (isDuplicateCategoryId(candidate, currentCat)) {
    candidate = base + '_' + counter;
    counter++;
  }
  return candidate;
}

function generateUniqueOptionId(baseId, currentOpt) {
  var base = slugify(baseId) || 'option';
  var candidate = base;
  var counter = 2;
  while (isDuplicateOptionId(candidate, currentOpt)) {
    candidate = base + '_' + counter;
    counter++;
  }
  return candidate;
}

function parseCSV(csvText) {
  if (!csvText || !csvText.trim()) return [];
  var lines = csvText.split(/\r?\n/).filter(function(l) { return l.trim().length > 0; });
  if (lines.length < 2) return [];

  function parseLine(line) {
    var result = [];
    var current = '';
    var inQuotes = false;
    for (var i = 0; i < line.length; i++) {
      var char = line[i];
      if (char === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (char === ',' && !inQuotes) {
        result.push(current.trim());
        current = '';
      } else {
        current += char;
      }
    }
    result.push(current.trim());
    return result;
  }

  var headers = parseLine(lines[0]).map(function(h) { return h.toLowerCase(); });
  var rows = [];

  for (var i = 1; i < lines.length; i++) {
    var values = parseLine(lines[i]);
    if (!values.length || (values.length === 1 && !values[0])) continue;
    var obj = {};
    headers.forEach(function(h, idx) {
      obj[h] = values[idx] != null ? values[idx] : '';
    });
    rows.push(obj);
  }
  return rows;
}

function escapeCSVField(val) {
  var str = val == null ? '' : String(val);
  if (str.indexOf(',') !== -1 || str.indexOf('"') !== -1 || str.indexOf('\n') !== -1) {
    return '"' + str.replace(/"/g, '""') + '"';
  }
  return str;
}

function generateCategoriesCSV() {
  var headers = ['category','label','order','ui_type','description','eyebrow','icon_path','accept','min','max','step','unit','default'];
  var lines = [headers.join(',')];
  state.categories.forEach(function(cat, idx) {
    var row = [
      escapeCSVField(cat.category || cat.id),
      escapeCSVField(cat.label),
      escapeCSVField(cat.order || (idx + 1)),
      escapeCSVField(cat.ui_type),
      escapeCSVField(cat.description),
      escapeCSVField(cat.eyebrow),
      escapeCSVField(cat.icon_path),
      escapeCSVField(cat.accept),
      escapeCSVField(cat.min),
      escapeCSVField(cat.max),
      escapeCSVField(cat.step),
      escapeCSVField(cat.unit),
      escapeCSVField(cat.default)
    ];
    lines.push(row.join(','));
  });
  return lines.join('\n');
}

function generateOptionsCSV() {
  var headers = ['category','id','title','order','thumbnail_path','color','glb_path','diffuse_path','roughness_path','normal_path','conditions','default','ui_type','min','max','step','unit'];
  var lines = [headers.join(',')];
  state.options.forEach(function(opt, idx) {
    var optType = norm(opt.ui_type);
    var defOut = '';
    if (optType === 'slider' || optType === 'range' || optType === 'colorpicker' || optType === 'color' || optType === 'picker' || optType === 'text') {
      defOut = opt.default != null ? String(opt.default) : '';
    } else {
      defOut = (opt.default === true || String(opt.default).toUpperCase() === 'TRUE') ? 'TRUE' : '';
    }
    var row = [
      escapeCSVField(opt.category),
      escapeCSVField(opt.id),
      escapeCSVField(opt.title),
      escapeCSVField(opt.order || (idx + 1)),
      escapeCSVField(opt.thumbnail_path),
      escapeCSVField(opt.color),
      escapeCSVField(opt.glb_path),
      escapeCSVField(opt.diffuse_path),
      escapeCSVField(opt.roughness_path),
      escapeCSVField(opt.normal_path),
      escapeCSVField(opt.conditions),
      escapeCSVField(defOut),
      escapeCSVField(opt.ui_type),
      escapeCSVField(opt.min),
      escapeCSVField(opt.max),
      escapeCSVField(opt.step),
      escapeCSVField(opt.unit)
    ];
    lines.push(row.join(','));
  });
  return lines.join('\n');
}
