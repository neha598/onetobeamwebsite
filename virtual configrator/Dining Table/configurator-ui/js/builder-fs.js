/**
 * builder-fs.js
 * File System Access API, 3-tier project safety verification, asset conflict management,
 * asset type subfolder sorting, backup generator, and global event bindings.
 */

var projectDirHandle = null;
var rootAppDirHandle = null;

function createFileInput(val, onChange, assetType) {
  var wrap = document.createElement('div');
  wrap.className = 'file-input-wrap';
  var inp = document.createElement('input');
  inp.type = 'text'; inp.className = 'input-field'; inp.value = val;
  inp.addEventListener('input', function() { onChange(inp.value); });
  
  var btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'btn'; btn.textContent = 'Browse...';
  btn.addEventListener('click', function() {
    var genInput = document.getElementById('genericFileInput');
    genInput.onchange = async function() {
      if (genInput.files && genInput.files[0]) {
        var file = genInput.files[0];
        var subFolder = getAssetSubfolder(file, assetType);
        var genPath = './configurator-ui/configurator_media/' + subFolder + '/' + file.name;
        if (projectDirHandle) {
          var copied = await copyAssetToProjectMedia(file, assetType);
          if (copied) genPath = copied;
        }
        inp.value = genPath;
        onChange(genPath);
        inp.dispatchEvent(new Event('input', { bubbles: true }));
        inp.dispatchEvent(new Event('change', { bubbles: true }));
        if (typeof pushHistory === 'function') {
          pushHistory('Select Asset (' + (file.name || 'file') + ')');
        }
        if (typeof triggerAutoSave === 'function') {
          triggerAutoSave();
        }
      }
    };
    genInput.click();
  });

  wrap.appendChild(inp);
  wrap.appendChild(btn);
  return wrap;
}

function getExpectedAppName() {
  var path = window.location.pathname || '';
  var parts = path.split('/').filter(Boolean);
  var decode = function(s) {
    try { return decodeURIComponent(s); } catch (e) { return s; }
  };
  var appIdx = parts.indexOf('applications');
  if (appIdx !== -1 && parts[appIdx + 1]) {
    return decode(parts[appIdx + 1]);
  }
  var uiIdx = parts.indexOf('configurator-ui');
  if (uiIdx > 0) {
    return decode(parts[uiIdx - 1]);
  }
  return '';
}

async function connectProjectFolder() {
  if (!('showDirectoryPicker' in window)) {
    alert('Your browser does not support native directory access. Direct project folder saving is supported in Chrome, Edge, and Brave. Standard CSV downloads will be used.');
    return;
  }
  try {
    var rawHandle = await window.showDirectoryPicker({ mode: 'readwrite' });
    var folderName = rawHandle.name;
    var expectedApp = getExpectedAppName();
    var finalConfigHandle = null;

    var isConfigFolder = folderName.toLowerCase() === 'configurator-ui';
    var isAppFolder = expectedApp && folderName.toLowerCase() === expectedApp.toLowerCase();

    // 1. Direct App Folder Selection (e.g. user selected "dynamic_ui")
    if (isAppFolder) {
      finalConfigHandle = await rawHandle.getDirectoryHandle('configurator-ui', { create: true });
    }
    // 2. Direct Subfolder Selection (e.g. user selected "configurator-ui")
    else if (isConfigFolder) {
      finalConfigHandle = rawHandle;
    }
    // 3. Complete App Mismatch (e.g. user selected "Sweater_configurator" while in "dynamic_ui")
    else {
      var msg = '🚨 SAFETY MISMATCH BLOCKED!\n\n' +
        'You opened the builder from project: "' + (expectedApp || 'current project') + '"\n' +
        'But you selected folder: "' + folderName + '"\n\n' +
        'Connection blocked to prevent overwriting files in another project.';
      alert(msg);
      projectDirHandle = null;
      updateFolderStatusBadge(false);
      return;
    }

    // Data Signature Verification: Read categories.csv inside picked folder to verify project identity
    var pickedCategories = [];
    try {
      var catFileHandle = await finalConfigHandle.getFileHandle('categories.csv');
      var catFile = await catFileHandle.getFile();
      var text = await catFile.text();
      pickedCategories = parseCSV(text);
    } catch (e) {
      // categories.csv does not exist yet in target folder
    }

    if (pickedCategories.length > 0 && state.categories.length > 0) {
      var activeKeys = state.categories.map(function(c) { return norm(c.category || c.id); });
      var pickedKeys = pickedCategories.map(function(c) { return norm(c.category || c.id); });

      var matchCount = 0;
      pickedKeys.forEach(function(k) {
        if (activeKeys.indexOf(k) !== -1) matchCount++;
      });

      // If zero categories match, this is a DIFFERENT project!
      if (matchCount === 0) {
        var pickedSummary = pickedCategories.map(function(c) { return c.label || c.category; }).slice(0, 4).join(', ');
        var activeSummary = state.categories.map(function(c) { return c.label || c.category; }).slice(0, 4).join(', ');

        var warnMsg = '🚨 CRITICAL PROJECT MISMATCH BLOCKED!\n\n' +
          'Active Builder Project: "' + (expectedApp || 'Current Project') + '" (Categories: ' + activeSummary + ')\n\n' +
          'Selected Folder Categories: (' + pickedSummary + ')\n\n' +
          'Connection BLOCKED! The selected folder belongs to a different project.';
        alert(warnMsg);
        projectDirHandle = null;
        updateFolderStatusBadge(false);
        return;
      }
    } else if (isConfigFolder && pickedCategories.length === 0 && expectedApp) {
      // If user selected "configurator-ui" directly AND categories.csv doesn't exist to verify signature,
      // demand typing the expected project name to guarantee safety!
      var typedName = prompt(
        '⚠️ SAFETY VERIFICATION REQUIRED\n\n' +
        'You selected folder "configurator-ui" which does not contain an existing categories.csv file.\n\n' +
        'Current Builder Project: "' + expectedApp + '"\n\n' +
        'To ensure you are not writing into another project, please type "' + expectedApp + '" below to confirm:'
      );
      if (!typedName || typedName.trim().toLowerCase() !== expectedApp.toLowerCase()) {
        alert('❌ Connection cancelled. Project name did not match.');
        projectDirHandle = null;
        updateFolderStatusBadge(false);
        return;
      }
    }

    rootAppDirHandle = rawHandle;
    projectDirHandle = finalConfigHandle;
    var displayBadgeName = expectedApp ? (expectedApp + ' / configurator-ui') : folderName;
    updateFolderStatusBadge(true, displayBadgeName);
    updateAutoSaveStatusBadge('saved');

    // Load CSV data directly from local disk handle
    await loadCSVDataFromDiskHandle();

    // Start 5-minute periodic backup timer
    startPeriodicBackupTimer();

    // Unlock workspace
    var lockOverlay = document.getElementById('connectionLockOverlay');
    if (lockOverlay) lockOverlay.style.display = 'none';
  } catch (err) {
    if (err.name !== 'AbortError') {
      alert('Could not connect folder: ' + err.message);
    }
  }
}

function updateFolderStatusBadge(connected, name) {
  var badge = document.getElementById('folderStatusBadge');
  if (connected) {
    badge.style.display = 'inline-block';
    badge.style.background = '#dcfce7';
    badge.style.color = '#166534';
    badge.style.border = '1px solid #86efac';
    badge.innerHTML = '🟢 Connected: ' + (name || 'configurator-ui');
  } else {
    badge.style.display = 'none';
  }
}

function getAssetSubfolder(file, assetType) {
  if (assetType === 'thumbnail') return 'thumbnails';
  if (assetType === 'model') return 'models';
  if (assetType === 'texture') return 'textures';

  var ext = (file && file.name) ? file.name.slice(file.name.lastIndexOf('.')).toLowerCase() : '';
  if (ext === '.glb' || ext === '.gltf') return 'models';
  if (['.png', '.jpg', '.jpeg', '.webp', '.svg'].indexOf(ext) !== -1) {
    return 'thumbnails';
  }
  return 'thumbnails';
}

async function generateUniqueFileName(mediaDir, originalName) {
  var dotIdx = originalName.lastIndexOf('.');
  var baseName = dotIdx !== -1 ? originalName.slice(0, dotIdx) : originalName;
  var ext = dotIdx !== -1 ? originalName.slice(dotIdx) : '';

  var counter = 1;
  var candidate = baseName + '_' + counter + ext;
  while (true) {
    try {
      await mediaDir.getFileHandle(candidate);
      counter++;
      candidate = baseName + '_' + counter + ext;
    } catch (e) {
      return candidate;
    }
  }
}

function showAssetConflictModal(fileName, isSameSize, uniqueName) {
  return new Promise(function(resolve) {
    var modal = document.getElementById('assetConflictModal');
    document.getElementById('conflictFileName').textContent = fileName;
    document.getElementById('lblUniqueFileName').textContent = uniqueName;

    var notice = document.getElementById('conflictSameSizeNotice');
    if (isSameSize) {
      notice.style.display = 'block';
    } else {
      notice.style.display = 'none';
    }

    var btnUse = document.getElementById('btnUseExistingAsset');
    var btnRename = document.getElementById('btnAutoRenameAsset');
    var btnOverwrite = document.getElementById('btnOverwriteAsset');
    var btnCancel = document.getElementById('btnCancelAssetConflict');

    function cleanup() {
      modal.style.display = 'none';
      btnUse.removeEventListener('click', onUse);
      btnRename.removeEventListener('click', onRename);
      btnOverwrite.removeEventListener('click', onOverwrite);
      btnCancel.removeEventListener('click', onCancel);
    }

    function onUse() { cleanup(); resolve('use_existing'); }
    function onRename() { cleanup(); resolve('rename'); }
    function onOverwrite() { cleanup(); resolve('overwrite'); }
    function onCancel() { cleanup(); resolve('cancel'); }

    btnUse.addEventListener('click', onUse);
    btnRename.addEventListener('click', onRename);
    btnOverwrite.addEventListener('click', onOverwrite);
    btnCancel.addEventListener('click', onCancel);

    modal.style.display = 'flex';
  });
}

async function copyAssetToProjectMedia(file, assetType) {
  if (!projectDirHandle || !file) return null;
  try {
    var rootMediaDir = await getProjectMediaDirHandle(true);
    var subFolder = getAssetSubfolder(file, assetType);
    var mediaDir = await rootMediaDir.getDirectoryHandle(subFolder, { create: true });

    var relativePrefix = './configurator-ui/configurator_media/' + subFolder + '/';

    // Check if file already exists in configurator_media/<subFolder>/
    var existingHandle = null;
    try {
      existingHandle = await mediaDir.getFileHandle(file.name);
    } catch (e) {
      // File does not exist yet!
    }

    var targetFileName = file.name;

    if (existingHandle) {
      var existingFile = await existingHandle.getFile();
      var isSameSize = (existingFile.size === file.size);
      var uniqueName = await generateUniqueFileName(mediaDir, file.name);

      var userChoice = await showAssetConflictModal(subFolder + '/' + file.name, isSameSize, subFolder + '/' + uniqueName);
      if (userChoice === 'cancel') {
        return null;
      }
      if (userChoice === 'use_existing') {
        return relativePrefix + file.name;
      }
      if (userChoice === 'rename') {
        targetFileName = uniqueName;
      }
      // if userChoice === 'overwrite', targetFileName stays file.name
    }

    var destHandle = await mediaDir.getFileHandle(targetFileName, { create: true });
    var writable = await destHandle.createWritable({ keepExistingData: false });
    await writable.write(file);
    await writable.close();

    // Also sync to all other media directory handles (e.g. parent app vs configurator-ui subfolder)
    try {
      var allDirs = await getAllProjectMediaDirHandles();
      for (var i = 0; i < allDirs.length; i++) {
        try {
          var otherSubDir = await allDirs[i].getDirectoryHandle(subFolder, { create: true });
          var otherDest = await otherSubDir.getFileHandle(targetFileName, { create: true });
          var otherWritable = await otherDest.createWritable({ keepExistingData: false });
          await otherWritable.write(file);
          await otherWritable.close();
        } catch (subErr) {}
      }
    } catch (syncErr) {
      console.warn('Sync to alternate media dir handle:', syncErr);
    }

    return relativePrefix + targetFileName;
  } catch (err) {
    console.error('Failed to copy asset to configurator_media:', err);
    return null;
  }
}

function formatBytes(bytes) {
  if (!bytes || bytes === 0) return '0 B';
  var k = 1024;
  var sizes = ['B', 'KB', 'MB', 'GB'];
  var i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

async function getProjectMediaDirHandle(create) {
  if (!projectDirHandle && !rootAppDirHandle) return null;
  // 1. Prefer rootAppDirHandle if available (e.g. dynamic_ui/configurator_media) because Verge3D app runs at app root
  if (rootAppDirHandle && rootAppDirHandle !== projectDirHandle) {
    try {
      return await rootAppDirHandle.getDirectoryHandle('configurator_media', { create: create || false });
    } catch (e) {}
  }

  // 2. Fall back to projectDirHandle (configurator-ui/configurator_media)
  if (projectDirHandle) {
    try {
      return await projectDirHandle.getDirectoryHandle('configurator_media', { create: create || false });
    } catch (e) {}
  }

  if (create) {
    if (rootAppDirHandle) {
      return await rootAppDirHandle.getDirectoryHandle('configurator_media', { create: true });
    }
    return await projectDirHandle.getDirectoryHandle('configurator_media', { create: true });
  }
  return null;
}

async function getAllProjectMediaDirHandles() {
  var dirs = [];
  if (projectDirHandle) {
    try {
      var d1 = await projectDirHandle.getDirectoryHandle('configurator_media', { create: false });
      dirs.push(d1);
    } catch (e) {}
  }
  if (rootAppDirHandle && rootAppDirHandle !== projectDirHandle) {
    try {
      var d2 = await rootAppDirHandle.getDirectoryHandle('configurator_media', { create: false });
      dirs.push(d2);
    } catch (e) {}
  }
  return dirs;
}

async function scanUnusedMediaFiles() {
  var referencedFiles = new Set();
  var referencedPaths = new Set();

  function addRef(p) {
    if (!p || typeof p !== 'string') return;
    p = p.trim().replace(/\\/g, '/').toLowerCase();
    if (!p) return;
    referencedPaths.add(p);
    var filename = p.split('/').pop();
    if (filename) referencedFiles.add(filename);
    var cleanP = p.replace(/^\.\//, '');
    referencedPaths.add(cleanP);
    var withoutMedia = cleanP.replace(/^configurator_media\//, '');
    referencedPaths.add(withoutMedia);
  }

  state.categories.forEach(function(c) {
    addRef(c.icon_path);
  });

  state.options.forEach(function(o) {
    addRef(o.thumbnail_path);
    addRef(o.glb_path);
    addRef(o.diffuse_path);
    addRef(o.roughness_path);
    addRef(o.normal_path);
  });

  var mediaDirs = await getAllProjectMediaDirHandles();
  var unusedList = [];

  async function traverse(dirHandle, subPath) {
    for await (var entry of dirHandle.values()) {
      if (entry.kind === 'directory') {
        var nextSub = subPath ? (subPath + '/' + entry.name) : entry.name;
        await traverse(entry, nextSub);
      } else if (entry.kind === 'file') {
        var fname = entry.name;
        var relPath = subPath ? (subPath + '/' + fname) : fname;
        var lowerName = fname.toLowerCase();
        var lowerRel = relPath.toLowerCase();

        var isUsed = referencedFiles.has(lowerName) || 
                     referencedPaths.has(lowerRel) ||
                     referencedPaths.has('configurator_media/' + lowerRel) ||
                     referencedPaths.has('./configurator_media/' + lowerRel);

        if (!isUsed) {
          try {
            var file = await entry.getFile();
            unusedList.push({
              name: fname,
              subfolder: subPath || '',
              relativePath: './configurator_media/' + (subPath ? (subPath + '/') : '') + fname,
              fileHandle: entry,
              parentDirHandle: dirHandle,
              size: file.size,
              type: file.type,
              isImage: file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|svg)$/i.test(fname),
              fileObject: file
            });
          } catch (e) {
            console.warn('Could not read file for unused scan:', fname, e);
          }
        }
      }
    }
  }

  for (var i = 0; i < mediaDirs.length; i++) {
    await traverse(mediaDirs[i], '');
  }

  return unusedList;
}

var currentUnusedMedia = [];
var selectedUnusedIndices = new Set();

async function openUnusedMediaCleaner() {
  if (!projectDirHandle) {
    alert('Please connect your project folder first.');
    return;
  }

  var modal = document.getElementById('unusedMediaModal');
  if (!modal) return;
  modal.style.display = 'flex';

  var loading = document.getElementById('unusedMediaLoading');
  var emptyBox = document.getElementById('unusedMediaEmpty');
  var content = document.getElementById('unusedMediaContent');
  var btnDel = document.getElementById('btnConfirmDeleteUnusedMedia');

  loading.style.display = 'block';
  emptyBox.style.display = 'none';
  content.style.display = 'none';
  btnDel.style.display = 'none';

  try {
    currentUnusedMedia = await scanUnusedMediaFiles();
  } catch (err) {
    console.error('Scan unused media failed:', err);
    loading.style.display = 'none';
    alert('Failed to scan media directory: ' + err.message);
    modal.style.display = 'none';
    return;
  }

  loading.style.display = 'none';

  if (!currentUnusedMedia.length) {
    emptyBox.style.display = 'block';
    return;
  }

  content.style.display = 'flex';
  btnDel.style.display = 'inline-flex';

  selectedUnusedIndices = new Set(currentUnusedMedia.map(function(_, i) { return i; }));
  renderUnusedMediaList();
}

function renderUnusedMediaList() {
  var listEl = document.getElementById('unusedMediaList');
  var summaryEl = document.getElementById('unusedMediaSummary');
  var btnDel = document.getElementById('btnConfirmDeleteUnusedMedia');
  var btnToggleAll = document.getElementById('btnToggleSelectAllMedia');

  if (!listEl) return;
  listEl.innerHTML = '';

  var totalBytes = 0;
  currentUnusedMedia.forEach(function(item, idx) {
    if (selectedUnusedIndices.has(idx)) {
      totalBytes += item.size;
    }
  });

  if (summaryEl) {
    summaryEl.textContent = 'Found ' + currentUnusedMedia.length + ' unused file(s) (' + formatBytes(totalBytes) + ' selected)';
  }
  if (btnDel) {
    btnDel.textContent = '🗑️ Delete Selected (' + selectedUnusedIndices.size + ')';
    btnDel.disabled = selectedUnusedIndices.size === 0;
  }
  if (btnToggleAll) {
    btnToggleAll.textContent = (selectedUnusedIndices.size === currentUnusedMedia.length) ? 'Deselect All' : 'Select All';
  }

  currentUnusedMedia.forEach(function(item, idx) {
    var row = document.createElement('div');
    row.className = 'unused-media-item';

    var cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = selectedUnusedIndices.has(idx);
    cb.addEventListener('change', function() {
      if (cb.checked) {
        selectedUnusedIndices.add(idx);
      } else {
        selectedUnusedIndices.delete(idx);
      }
      renderUnusedMediaList();
    });

    var thumb = document.createElement('div');
    thumb.className = 'unused-media-thumb';
    if (item.isImage && item.fileObject) {
      var img = document.createElement('img');
      img.src = URL.createObjectURL(item.fileObject);
      img.style.width = '100%';
      img.style.height = '100%';
      img.style.objectFit = 'cover';
      img.style.borderRadius = '3px';
      thumb.appendChild(img);
    } else if (/\.(glb|gltf)$/i.test(item.name)) {
      thumb.textContent = '📦';
    } else {
      thumb.textContent = '📄';
    }

    var info = document.createElement('div');
    info.className = 'unused-media-info';
    var name = document.createElement('div');
    name.className = 'unused-media-name';
    name.textContent = item.name;
    var path = document.createElement('div');
    path.className = 'unused-media-path';
    path.textContent = item.relativePath;
    info.appendChild(name);
    info.appendChild(path);

    var size = document.createElement('div');
    size.className = 'unused-media-size';
    size.textContent = formatBytes(item.size);

    row.appendChild(cb);
    row.appendChild(thumb);
    row.appendChild(info);
    row.appendChild(size);

    listEl.appendChild(row);
  });
}

async function deleteSelectedUnusedMedia() {
  if (!selectedUnusedIndices.size) return;
  var count = selectedUnusedIndices.size;
  if (!confirm('Are you sure you want to permanently delete ' + count + ' unused media file(s) from your project?')) {
    return;
  }

  var btnDel = document.getElementById('btnConfirmDeleteUnusedMedia');
  if (btnDel) {
    btnDel.disabled = true;
    btnDel.textContent = '⏳ Deleting...';
  }

  var deletedCount = 0;
  for (var idx of selectedUnusedIndices) {
    var item = currentUnusedMedia[idx];
    if (item && item.parentDirHandle) {
      try {
        await item.parentDirHandle.removeEntry(item.name);
        deletedCount++;
      } catch (err) {
        console.error('Failed to delete', item.name, err);
      }
    }
  }

  alert('✅ Successfully deleted ' + deletedCount + ' unused media file(s).');
  openUnusedMediaCleaner();
}

async function writeTextFileToDir(dirHandle, filename, content) {
  var fileHandle = await dirHandle.getFileHandle(filename, { create: true });
  try {
    await fileHandle.getFile();
  } catch (e) {}
  var writable = await fileHandle.createWritable({ keepExistingData: false });
  await writable.write(content);
  await writable.close();
  return true;
}

var autoSaveTimer = null;
var periodicBackupInterval = null;
var isFileLockedWarningShown = false;

function showFileLockedModal(statusMsg) {
  var modal = document.getElementById('fileLockedModal');
  if (!modal) return;
  var alertBox = document.getElementById('fileLockedStatusAlert');
  if (alertBox) {
    if (statusMsg) {
      alertBox.style.display = 'block';
      alertBox.style.background = 'rgba(239, 68, 68, 0.15)';
      alertBox.style.borderColor = '#ef4444';
      alertBox.style.color = '#fca5a5';
      alertBox.innerHTML = statusMsg;
    } else {
      alertBox.style.display = 'none';
      alertBox.textContent = '';
    }
  }
  modal.style.display = 'flex';
}

function updateAutoSaveStatusBadge(status, message) {
  var badge = document.getElementById('autoSaveStatusBadge');
  if (!badge) return;

  if (!projectDirHandle) {
    badge.style.display = 'none';
    return;
  }

  badge.style.display = 'inline-block';
  badge.className = 'auto-save-badge ' + (status || 'saved');

  if (status === 'saving') {
    badge.textContent = '🟡 Saving to folder...';
    badge.title = 'Writing changes to project folder...';
  } else if (status === 'saved') {
    badge.textContent = message || '🟢 Saved to folder';
    badge.title = 'Changes automatically saved directly to project folder.';
  } else if (status === 'error') {
    badge.textContent = message || '🔴 File Locked (Click to Resolve)';
    badge.title = 'categories.csv or options.csv is locked by Microsoft Excel. Click here to retry saving or download backups.';
  }
}

async function saveMainCSVFilesOnly(fromModalRetry) {
  if (!projectDirHandle) return false;

  var catCSV = generateCategoriesCSV();
  var optCSV = generateOptionsCSV();

  try {
    updateAutoSaveStatusBadge('saving');

    await writeTextFileToDir(projectDirHandle, 'categories.csv', catCSV);
    await writeTextFileToDir(projectDirHandle, 'options.csv', optCSV);

    if (typeof isDirty !== 'undefined') isDirty = false;
    isFileLockedWarningShown = false;
    updateAutoSaveStatusBadge('saved');
    return true;
  } catch (err) {
    console.error('Auto-save failed:', err);

    var isLockError = err.message && (
      err.message.indexOf('cached in an interface object') !== -1 ||
      err.message.indexOf('locked') !== -1 ||
      err.message.indexOf('sharing') !== -1 ||
      err.message.indexOf('EBUSY') !== -1 ||
      err.name === 'InvalidStateError' ||
      err.name === 'NoModificationAllowedError'
    );

    if (isLockError) {
      updateAutoSaveStatusBadge('error', '🔴 File Locked (Click to Resolve)');
      if (!fromModalRetry && !isFileLockedWarningShown) {
        isFileLockedWarningShown = true;
        showFileLockedModal();
      }
    } else {
      updateAutoSaveStatusBadge('error', '🔴 Save Error (Click to Resolve)');
      if (!fromModalRetry && !isFileLockedWarningShown) {
        isFileLockedWarningShown = true;
        showFileLockedModal('<strong>Unexpected File Error:</strong> ' + (err.message || 'Could not write to files.'));
      }
    }

    return false;
  }
}

function triggerAutoSave() {
  if (typeof isDirty !== 'undefined') isDirty = true;
  if (!projectDirHandle) return;

  updateAutoSaveStatusBadge('saving');

  if (autoSaveTimer) {
    clearTimeout(autoSaveTimer);
  }

  autoSaveTimer = setTimeout(function() {
    saveMainCSVFilesOnly();
  }, 500);
}

function startPeriodicBackupTimer() {
  if (periodicBackupInterval) {
    clearInterval(periodicBackupInterval);
  }
  // Run backups every 5 minutes only if user has made edits
  periodicBackupInterval = setInterval(function() {
    if (projectDirHandle && typeof isDirty !== 'undefined' && isDirty) {
      saveProjectFilesDirectly(true);
    }
  }, 5 * 60 * 1000);
}

async function saveProjectFilesDirectly(isSilent) {
  var catCSV = generateCategoriesCSV();
  var optCSV = generateOptionsCSV();

  var now = new Date();
  var timestamp = now.toISOString().slice(0, 10) + '_' + 
    String(now.getHours()).padStart(2, '0') + '-' + 
    String(now.getMinutes()).padStart(2, '0') + '-' + 
    String(now.getSeconds()).padStart(2, '0');

  if (!projectDirHandle) {
    downloadFile('categories.csv', catCSV, 'text/csv');
    setTimeout(function() { downloadFile('options.csv', optCSV, 'text/csv'); }, 300);
    setTimeout(function() { downloadFile('categories_' + timestamp + '.csv.bak', catCSV, 'text/csv'); }, 600);
    setTimeout(function() { downloadFile('options_' + timestamp + '.csv.bak', optCSV, 'text/csv'); }, 900);
    return true;
  }

  try {
    // 1. Attempt Backup Creation FIRST
    try {
      var backupDir = await projectDirHandle.getDirectoryHandle('_backups', { create: true });
      await writeTextFileToDir(backupDir, 'categories_' + timestamp + '.csv.bak', catCSV);
      await writeTextFileToDir(backupDir, 'options_' + timestamp + '.csv.bak', optCSV);
    } catch (bErr) {
      console.warn('Backup directory write warning:', bErr);
    }

    // 2. Overwrite main CSV files
    await writeTextFileToDir(projectDirHandle, 'categories.csv', catCSV);
    await writeTextFileToDir(projectDirHandle, 'options.csv', optCSV);

    if (typeof isDirty !== 'undefined') isDirty = false;
    isFileLockedWarningShown = false;
    updateAutoSaveStatusBadge('saved');
    return true;
  } catch (err) {
    console.error('Direct file save failed:', err);
    updateAutoSaveStatusBadge('error', '🔴 File Locked (Click to Resolve)');
    
    if (!isFileLockedWarningShown) {
      isFileLockedWarningShown = true;
      showFileLockedModal();
    }

    return false;
  }
}

function downloadFile(filename, content, type) {
  var blob = new Blob([content], { type: type || 'text/plain;charset=utf-8' });
  var a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(a.href);
}

async function loadCSVDataFromDiskHandle() {
  if (!projectDirHandle) return false;
  try {
    var catText = '';
    var optText = '';

    try {
      var catHandle = await projectDirHandle.getFileHandle('categories.csv');
      var catFile = await catHandle.getFile();
      catText = await catFile.text();
    } catch (e) {}

    try {
      var optHandle = await projectDirHandle.getFileHandle('options.csv');
      var optFile = await optHandle.getFile();
      optText = await optFile.text();
    } catch (e) {}

    var catData = parseCSV(catText);
    var optData = parseCSV(optText);

    if (catData.length) {
      state.categories = catData;
      state.selectedCategory = state.categories[0] || null;
      state.activeType = state.selectedCategory ? 'category' : null;
    }
    if (optData.length) {
      state.options = optData;
    }

    renderAll();
    return true;
  } catch (err) {
    console.error('Failed to load CSVs directly from disk handle:', err);
    return false;
  }
}

function loadDefaultCSVData() {
  Promise.all([
    fetch('categories.csv').then(function(r) { return r.ok ? r.text() : ''; }).catch(function() { return ''; }),
    fetch('options.csv').then(function(r) { return r.ok ? r.text() : ''; }).catch(function() { return ''; })
  ]).then(function(res) {
    var catData = parseCSV(res[0]);
    var optData = parseCSV(res[1]);

    if (catData.length) {
      state.categories = catData;
      state.selectedCategory = state.categories[0] || null;
      state.activeType = state.selectedCategory ? 'category' : null;
    }
    if (optData.length) {
      state.options = optData;
    }
    renderAll();
  });
}

// Global Event Binds
document.addEventListener('DOMContentLoaded', function() {
  var expectedApp = getExpectedAppName();
  var gateAppName = document.getElementById('gateAppName');
  if (gateAppName && expectedApp) {
    gateAppName.textContent = expectedApp;
  }

  var btnGate = document.getElementById('btnGateConnectFolder');
  if (btnGate) {
    btnGate.addEventListener('click', function() {
      connectProjectFolder();
    });
  }

  document.getElementById('btnConnectFolder').addEventListener('click', function() {
    connectProjectFolder();
  });

  var btnUndo = document.getElementById('btnUndo');
  if (btnUndo) {
    btnUndo.addEventListener('click', function() {
      undo();
    });
  }

  var btnRedo = document.getElementById('btnRedo');
  if (btnRedo) {
    btnRedo.addEventListener('click', function() {
      redo();
    });
  }

  document.addEventListener('keydown', function(e) {
    var activeTag = document.activeElement ? document.activeElement.tagName.toLowerCase() : '';
    var isMac = navigator.platform.toUpperCase().indexOf('MAC') >= 0;
    var ctrlOrCmd = isMac ? e.metaKey : e.ctrlKey;

    if (ctrlOrCmd && !e.altKey) {
      if (e.key === 'z' || e.key === 'Z') {
        if (document.activeElement && (activeTag === 'input' || activeTag === 'textarea' || activeTag === 'select')) {
          document.activeElement.blur();
        }
        if (e.shiftKey) {
          e.preventDefault();
          redo();
        } else {
          e.preventDefault();
          undo();
        }
      } else if (e.key === 'y' || e.key === 'Y') {
        if (document.activeElement && (activeTag === 'input' || activeTag === 'textarea' || activeTag === 'select')) {
          document.activeElement.blur();
        }
        e.preventDefault();
        redo();
      }
    }
  });

  document.getElementById('btnAddCat').addEventListener('click', function() {
    pushHistory('Add Category');
    var newId = generateUniqueCategoryId('category_1');
    var newCat = {
      category: newId,
      label: 'New Category ' + (state.categories.length + 1),
      order: String(state.categories.length + 1),
      ui_type: 'cards',
      description: '',
      eyebrow: 'Customise',
      icon_path: '',
      _autoKey: true
    };
    state.categories.push(newCat);
    state.selectedCategory = newCat;
    state.selectedOption = null;
    state.activeType = 'category';
    renderAll();
    if (typeof triggerAutoSave === 'function') triggerAutoSave();
  });

  document.getElementById('btnAddOpt').addEventListener('click', function() {
    if (!state.selectedCategory) return;
    pushHistory('Add Option');
    var catId = state.selectedCategory.category;
    var catOpts = state.options.filter(function(o) { return norm(o.category) === norm(catId); });
    var newId = generateUniqueOptionId('option_1', null);
    var newOpt = {
      category: catId,
      id: newId,
      title: 'New Option ' + (catOpts.length + 1),
      order: String(catOpts.length + 1),
      thumbnail_path: '',
      color: '',
      glb_path: '',
      diffuse_path: '',
      roughness_path: '',
      normal_path: '',
      conditions: '',
      default: catOpts.length === 0,
      _autoKey: true
    };
    state.options.push(newOpt);
    state.selectedOption = newOpt;
    state.activeType = 'option';
    renderAll();
    if (typeof triggerAutoSave === 'function') triggerAutoSave();
  });

  document.getElementById('btnExportCSV').addEventListener('click', function() {
    var catCSV = generateCategoriesCSV();
    var optCSV = generateOptionsCSV();
    downloadFile('categories.csv', catCSV, 'text/csv');
    setTimeout(function() {
      downloadFile('options.csv', optCSV, 'text/csv');
    }, 300);
  });

  document.getElementById('btnExportJSON').addEventListener('click', function() {
    var jsonData = {
      categories: state.categories,
      options: state.options,
      settings: state.settings
    };
    downloadFile('configurator_data.json', JSON.stringify(jsonData, null, 2), 'application/json');
  });

  // File Locked Resolution Modal Listeners
  var btnRetryLocked = document.getElementById('btnRetrySaveLocked');
  if (btnRetryLocked) {
    btnRetryLocked.addEventListener('click', async function() {
      var alertBox = document.getElementById('fileLockedStatusAlert');
      if (alertBox) {
        alertBox.style.display = 'block';
        alertBox.style.background = 'rgba(59, 130, 246, 0.15)';
        alertBox.style.borderColor = '#3b82f6';
        alertBox.style.color = '#93c5fd';
        alertBox.innerHTML = '⏳ <strong>Checking...</strong> Retrying save directly to project folder...';
      }
      btnRetryLocked.disabled = true;
      var success = await saveMainCSVFilesOnly(true);
      btnRetryLocked.disabled = false;
      if (success) {
        document.getElementById('fileLockedModal').style.display = 'none';
        isFileLockedWarningShown = false;
      } else {
        if (alertBox) {
          alertBox.style.display = 'block';
          alertBox.style.background = 'rgba(239, 68, 68, 0.15)';
          alertBox.style.borderColor = '#ef4444';
          alertBox.style.color = '#fca5a5';
          alertBox.innerHTML = '❌ <strong>Files are still locked.</strong> Please make sure all Microsoft Excel windows with <code style="background:rgba(0,0,0,0.3); padding:1px 4px;">categories.csv</code> or <code style="background:rgba(0,0,0,0.3); padding:1px 4px;">options.csv</code> are closed, then try again.';
        }
      }
    });
  }

  var btnDownloadLocked = document.getElementById('btnDownloadBackupsLocked');
  if (btnDownloadLocked) {
    btnDownloadLocked.addEventListener('click', function() {
      document.getElementById('fileLockedModal').style.display = 'none';
      var catCSV = generateCategoriesCSV();
      var optCSV = generateOptionsCSV();

      var now = new Date();
      var timestamp = now.toISOString().slice(0, 10) + '_' + 
        String(now.getHours()).padStart(2, '0') + '-' + 
        String(now.getMinutes()).padStart(2, '0') + '-' + 
        String(now.getSeconds()).padStart(2, '0');

      downloadFile('categories.csv', catCSV, 'text/csv');
      setTimeout(function() { downloadFile('options.csv', optCSV, 'text/csv'); }, 300);
      setTimeout(function() { downloadFile('categories_' + timestamp + '.csv.bak', catCSV, 'text/csv'); }, 600);
      setTimeout(function() { downloadFile('options_' + timestamp + '.csv.bak', optCSV, 'text/csv'); }, 900);

      updateAutoSaveStatusBadge('error', '🔴 Saved to Downloads');
    });
  }

  var btnDismissLocked = document.getElementById('btnDismissFileLocked');
  if (btnDismissLocked) {
    btnDismissLocked.addEventListener('click', function() {
      document.getElementById('fileLockedModal').style.display = 'none';
    });
  }

  var autoSaveBadge = document.getElementById('autoSaveStatusBadge');
  if (autoSaveBadge) {
    autoSaveBadge.addEventListener('click', function() {
      if (autoSaveBadge.classList.contains('error')) {
        showFileLockedModal();
      }
    });
  }

  // Unused Media Cleaner Listeners
  var btnClean = document.getElementById('btnCleanMedia');
  if (btnClean) {
    btnClean.addEventListener('click', function() {
      openUnusedMediaCleaner();
    });
  }

  var btnCancelClean = document.getElementById('btnCancelUnusedMedia');
  if (btnCancelClean) {
    btnCancelClean.addEventListener('click', function() {
      document.getElementById('unusedMediaModal').style.display = 'none';
    });
  }

  var btnDelUnused = document.getElementById('btnConfirmDeleteUnusedMedia');
  if (btnDelUnused) {
    btnDelUnused.addEventListener('click', function() {
      deleteSelectedUnusedMedia();
    });
  }

  var btnToggleAll = document.getElementById('btnToggleSelectAllMedia');
  if (btnToggleAll) {
    btnToggleAll.addEventListener('click', function() {
      if (selectedUnusedIndices.size === currentUnusedMedia.length) {
        selectedUnusedIndices.clear();
      } else {
        selectedUnusedIndices = new Set(currentUnusedMedia.map(function(_, i) { return i; }));
      }
      renderUnusedMediaList();
    });
  }

  // Initialize background fetch as fallback
  loadDefaultCSVData();
});
