const fs = require('fs');
const path = require('path');
const { google } = require('googleapis');

const CONFIG_PATH = path.join(__dirname, '..', 'uploads', 'categories-drive.json');
const UPLOADS_DIR = path.join(__dirname, '..', 'uploads');
const TMP_UPLOAD_DIR = path.join(__dirname, '..', 'uploads', 'tmp');
const LOCAL_STORAGE_ROOT = path.join(__dirname, '..', 'uploads', 'local');

const CATEGORY_FOLDER_MAP = {
  DoAnCoSo: 'CoSoNganh',
  DoAnChuyenNganh: 'ChuyenNganh',
  KhoaLuanTotNghiep: 'TotNghiep',
  CoSoNganh: 'CoSoNganh',
  ChuyenNganh: 'ChuyenNganh',
  TotNghiep: 'TotNghiep'
};

function sanitizeSegment(str, fallback = 'Khac') {
  const cleaned = String(str || '')
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || fallback;
}

function normalizeCohortFolder(val) {
  const raw = sanitizeSegment(val, 'NienKhoa_26-27');
  if (/^NienKhoa_/i.test(raw)) return raw;
  const mFull = raw.match(/20(\d{2})\s*[-–_]\s*20(\d{2})/);
  if (mFull) return `NienKhoa_${mFull[1]}-${mFull[2]}`;
  const mShort = raw.match(/^(\d{2})\s*[-–_]\s*(\d{2})$/);
  if (mShort) return `NienKhoa_${mShort[1]}-${mShort[2]}`;
  return raw;
}

function getRootFolderIdEnv() {
  return String(
    process.env.GOOGLE_DRIVE_ROOT_FOLDER_ID ||
      process.env.DRIVE_ROOT_FOLDER_ID ||
      ''
  ).trim();
}

function isDriveOAuthConfigured() {
  return Boolean(
    process.env.GOOGLE_OAUTH_CLIENT_ID &&
      process.env.GOOGLE_OAUTH_CLIENT_SECRET &&
      process.env.GOOGLE_OAUTH_REFRESH_TOKEN
  );
}

function isDriveModeActive() {
  const mode = String(process.env.STORAGE_MODE || 'drive').toLowerCase();
  return mode === 'drive' && isDriveOAuthConfigured();
}

function getDriveConfig() {
  const defaultCfg = {
    rootFolderName: 'NopDoAn_DACN',
    rootFolderId: getRootFolderIdEnv(),
    hierarchy: ['NienKhoa_XX-YY', 'CoSoNganh | ChuyenNganh | TotNghiep', 'Lop (DA23TTA..D)', 'MSSV - TenDeTai'],
    categories: {
      DoAnCoSo: { folder: 'CoSoNganh', label: 'Đồ án cơ sở ngành' },
      DoAnChuyenNganh: { folder: 'ChuyenNganh', label: 'Đồ án chuyên ngành' },
      KhoaLuanTotNghiep: { folder: 'TotNghiep', label: 'Đồ án tốt nghiệp' }
    },
    folderCache: {}
  };

  try {
    if (!fs.existsSync(CONFIG_PATH)) {
      fs.mkdirSync(path.dirname(CONFIG_PATH), { recursive: true });
      fs.writeFileSync(CONFIG_PATH, JSON.stringify(defaultCfg, null, 2), 'utf8');
      return defaultCfg;
    }
    const parsed = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
    return {
      ...defaultCfg,
      ...parsed,
      rootFolderName: 'NopDoAn_DACN',
      rootFolderId: getRootFolderIdEnv() || parsed.rootFolderId || '',
      hierarchy: defaultCfg.hierarchy,
      categories: defaultCfg.categories,
      folderCache: parsed.folderCache || {}
    };
  } catch {
    return defaultCfg;
  }
}

function saveDriveConfig(nextConfig) {
  fs.mkdirSync(path.dirname(CONFIG_PATH), { recursive: true });
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(nextConfig, null, 2), 'utf8');
  return nextConfig;
}

function createDriveClient() {
  const oauth2Client = new google.auth.OAuth2(
    process.env.GOOGLE_OAUTH_CLIENT_ID,
    process.env.GOOGLE_OAUTH_CLIENT_SECRET,
    process.env.GOOGLE_OAUTH_REDIRECT_URI || 'https://developers.google.com/oauthplayground'
  );
  oauth2Client.setCredentials({
    refresh_token: process.env.GOOGLE_OAUTH_REFRESH_TOKEN
  });
  return google.drive({ version: 'v3', auth: oauth2Client });
}

async function findDriveFolder(drive, folderName, parentId) {
  const safeName = sanitizeSegment(folderName);
  const escapedName = safeName.replace(/'/g, "\\'");
  const qParts = [
    "mimeType = 'application/vnd.google-apps.folder'",
    `name = '${escapedName}'`,
    'trashed = false'
  ];
  if (parentId) {
    qParts.push(`'${parentId}' in parents`);
  }

  const listRes = await drive.files.list({
    q: qParts.join(' and '),
    fields: 'files(id, name)',
    pageSize: 1,
    supportsAllDrives: true,
    includeItemsFromAllDrives: true
  });

  return listRes.data.files?.[0]?.id || null;
}

async function listChildFolders(drive, parentId) {
  const res = await drive.files.list({
    q: `mimeType = 'application/vnd.google-apps.folder' and '${parentId}' in parents and trashed = false`,
    fields: 'files(id, name)',
    pageSize: 200,
    supportsAllDrives: true,
    includeItemsFromAllDrives: true
  });
  return res.data.files || [];
}

async function isDriveFolderEmpty(drive, folderId) {
  const res = await drive.files.list({
    q: `'${folderId}' in parents and trashed = false`,
    fields: 'files(id)',
    pageSize: 1,
    supportsAllDrives: true,
    includeItemsFromAllDrives: true
  });
  return !res.data.files || res.data.files.length === 0;
}

async function trashDriveItem(drive, fileId) {
  if (!fileId || String(fileId).startsWith('local:')) return false;
  try {
    await drive.files.update({
      fileId,
      requestBody: { trashed: true },
      supportsAllDrives: true
    });
    return true;
  } catch (err) {
    if (err?.code === 404 || err?.status === 404) return false;
    throw err;
  }
}

async function findOrCreateDriveFolder(drive, folderName, parentId) {
  const existingId = await findDriveFolder(drive, folderName, parentId);
  if (existingId) return existingId;

  const safeName = sanitizeSegment(folderName);
  const createRes = await drive.files.create({
    requestBody: {
      name: safeName,
      mimeType: 'application/vnd.google-apps.folder',
      parents: parentId ? [parentId] : undefined
    },
    fields: 'id, name',
    supportsAllDrives: true
  });

  return createRes.data.id;
}

async function ensureRootFolderId(drive, cfg) {
  const envRootId = getRootFolderIdEnv();
  if (envRootId) return envRootId;
  if (cfg.rootFolderId) return cfg.rootFolderId;

  const createdRootId = await findOrCreateDriveFolder(drive, cfg.rootFolderName || 'NopDoAn_DACN', null);
  cfg.rootFolderId = createdRootId;
  saveDriveConfig(cfg);
  return createdRootId;
}

async function testDriveConnection() {
  if (!isDriveOAuthConfigured()) {
    return {
      connected: false,
      mode: 'local_fallback',
      message: 'Chưa điền đủ biến môi trường OAuth 2.0 (đang dùng bộ nhớ dự phòng cục bộ).'
    };
  }

  const drive = createDriveClient();
  const aboutRes = await drive.about.get({ fields: 'user(displayName,emailAddress)' });
  const cfg = getDriveConfig();
  const rootId = await ensureRootFolderId(drive, cfg);

  let rootName = cfg.rootFolderName;
  if (rootId) {
    const meta = await drive.files.get({
      fileId: rootId,
      fields: 'id, name',
      supportsAllDrives: true
    });
    rootName = meta.data.name || rootName;
  }

  return {
    connected: true,
    mode: 'drive',
    email: aboutRes.data.user?.emailAddress || '',
    rootFolderId: rootId,
    rootFolderName: rootName,
    message: `Kết nối Google Drive thành công (${aboutRes.data.user?.emailAddress}) · Thư mục gốc: ${rootName}`
  };
}

async function ensureSubmissionFolder({
  academicCohort,
  academicYear,
  category,
  className,
  periodId,
  studentFolderName
}) {
  const cohortSegment = normalizeCohortFolder(academicCohort || academicYear || 'NienKhoa_26-27');
  const categorySegment = CATEGORY_FOLDER_MAP[category] || sanitizeSegment(category, 'TotNghiep');
  const classSegment = className ? sanitizeSegment(className).toUpperCase() : '';
  const periodSegment = !classSegment && periodId ? sanitizeSegment(periodId) : '';
  const studentSegment = studentFolderName ? sanitizeSegment(studentFolderName) : '';

  const segments = [cohortSegment, categorySegment];
  if (classSegment) segments.push(classSegment);
  else if (periodSegment) segments.push(periodSegment);
  if (studentSegment) segments.push(studentSegment);

  const displayPath = ['NopDoAn_DACN', ...segments].join(' / ');

  if (!isDriveModeActive()) {
    const localDir = path.join(LOCAL_STORAGE_ROOT, ...segments);
    fs.mkdirSync(localDir, { recursive: true });
    return {
      mode: 'local_fallback',
      folderId: '',
      periodFolderId: '',
      displayPath,
      localDir,
      relativeUrlPrefix: '/uploads/local/' + segments.map(encodeURIComponent).join('/')
    };
  }

  const drive = createDriveClient();
  const cfg = getDriveConfig();
  let currentParentId = await ensureRootFolderId(drive, cfg);

  const cohortFolderId = await findOrCreateDriveFolder(drive, cohortSegment, currentParentId);
  currentParentId = cohortFolderId;

  const categoryFolderId = await findOrCreateDriveFolder(drive, categorySegment, currentParentId);
  currentParentId = categoryFolderId;

  let thirdLevelId = categoryFolderId;
  if (classSegment) {
    thirdLevelId = await findOrCreateDriveFolder(drive, classSegment, currentParentId);
    currentParentId = thirdLevelId;
  } else if (periodSegment) {
    thirdLevelId = await findOrCreateDriveFolder(drive, periodSegment, currentParentId);
    currentParentId = thirdLevelId;
  }

  const cacheKey = [cohortSegment, categorySegment, classSegment || periodSegment].filter(Boolean).join('/');
  cfg.folderCache = cfg.folderCache || {};
  if (cfg.folderCache[cacheKey] !== currentParentId) {
    cfg.folderCache[cacheKey] = currentParentId;
    saveDriveConfig(cfg);
  }

  let targetFolderId = currentParentId;
  if (studentSegment) {
    targetFolderId = await findOrCreateDriveFolder(drive, studentSegment, currentParentId);
  }

  return {
    mode: 'drive',
    folderId: targetFolderId,
    periodFolderId: thirdLevelId,
    displayPath,
    localDir: ''
  };
}

async function trashPeriodFolder({ academicCohort, category, className, driveFolderId }) {
  const cohortSegment = normalizeCohortFolder(academicCohort || 'NienKhoa_26-27');
  const categorySegment = CATEGORY_FOLDER_MAP[category] || sanitizeSegment(category, 'TotNghiep');
  const classSegment = className ? sanitizeSegment(className).toUpperCase() : '';
  const cacheKey = [cohortSegment, categorySegment, classSegment].filter(Boolean).join('/');

  if (!isDriveModeActive()) {
    const localTarget = path.join(LOCAL_STORAGE_ROOT, cohortSegment, categorySegment, classSegment);
    if (classSegment && fs.existsSync(localTarget)) {
      fs.rmSync(localTarget, { recursive: true, force: true });
    }
    return { trashed: false, mode: 'local_fallback', trashedPaths: [] };
  }

  const drive = createDriveClient();
  const cfg = getDriveConfig();
  const rootId = await ensureRootFolderId(drive, cfg);
  const trashedPaths = [];

  const cohortFolderId = await findDriveFolder(drive, cohortSegment, rootId);
  const categoryFolderId = cohortFolderId
    ? await findDriveFolder(drive, categorySegment, cohortFolderId)
    : null;

  let targetClassId = driveFolderId || null;
  if (!targetClassId && categoryFolderId && classSegment) {
    targetClassId = await findDriveFolder(drive, classSegment, categoryFolderId);
  }

  if (targetClassId) {
    const ok = await trashDriveItem(drive, targetClassId);
    if (ok) {
      trashedPaths.push(`${cohortSegment}/${categorySegment}/${classSegment || targetClassId}`);
    }
  }

  if (categoryFolderId && (await isDriveFolderEmpty(drive, categoryFolderId))) {
    const okCat = await trashDriveItem(drive, categoryFolderId);
    if (okCat) trashedPaths.push(`${cohortSegment}/${categorySegment}`);
  }
  if (cohortFolderId && (await isDriveFolderEmpty(drive, cohortFolderId))) {
    const okCoh = await trashDriveItem(drive, cohortFolderId);
    if (okCoh) trashedPaths.push(cohortSegment);
  }

  if (cfg.folderCache && cfg.folderCache[cacheKey]) {
    delete cfg.folderCache[cacheKey];
    saveDriveConfig(cfg);
  }

  return { trashed: trashedPaths.length > 0, mode: 'drive', trashedPaths };
}

async function pruneDriveFolders(activePeriods = []) {
  if (!isDriveModeActive()) {
    return { mode: 'local_fallback', trashed: [], message: 'Chưa bật Google Drive OAuth.' };
  }

  const drive = createDriveClient();
  const cfg = getDriveConfig();
  const rootId = await ensureRootFolderId(drive, cfg);

  const validCohorts = new Set();
  const validCategoriesByCohort = new Map();
  const validClassesByCohortCat = new Map();

  for (const p of activePeriods) {
    const coh = normalizeCohortFolder(p.academic_cohort || p.academic_year || 'NienKhoa_26-27');
    const cat = CATEGORY_FOLDER_MAP[p.category] || sanitizeSegment(p.category, 'TotNghiep');
    const cls = String(p.class_name || '').trim().toUpperCase();
    if (!cls) continue;

    validCohorts.add(coh);
    if (!validCategoriesByCohort.has(coh)) validCategoriesByCohort.set(coh, new Set());
    validCategoriesByCohort.get(coh).add(cat);

    const key = `${coh}/${cat}`;
    if (!validClassesByCohortCat.has(key)) validClassesByCohortCat.set(key, new Set());
    validClassesByCohortCat.get(key).add(cls);
  }

  const trashed = [];
  const topFolders = await listChildFolders(drive, rootId);

  for (const top of topFolders) {
    if (!validCohorts.has(top.name)) {
      if (await trashDriveItem(drive, top.id)) {
        trashed.push(`NopDoAn_DACN/${top.name}`);
      }
      continue;
    }

    const catFolders = await listChildFolders(drive, top.id);
    const validCats = validCategoriesByCohort.get(top.name) || new Set();

    for (const catF of catFolders) {
      if (!validCats.has(catF.name)) {
        if (await trashDriveItem(drive, catF.id)) {
          trashed.push(`NopDoAn_DACN/${top.name}/${catF.name}`);
        }
        continue;
      }

      const classFolders = await listChildFolders(drive, catF.id);
      const validClasses = validClassesByCohortCat.get(`${top.name}/${catF.name}`) || new Set();

      for (const clsF of classFolders) {
        if (!validClasses.has(clsF.name.toUpperCase())) {
          if (await trashDriveItem(drive, clsF.id)) {
            trashed.push(`NopDoAn_DACN/${top.name}/${catF.name}/${clsF.name}`);
          }
        }
      }

      if (await isDriveFolderEmpty(drive, catF.id)) {
        await trashDriveItem(drive, catF.id);
      }
    }

    if (await isDriveFolderEmpty(drive, top.id)) {
      await trashDriveItem(drive, top.id);
    }
  }

  const nextCache = {};
  for (const [k, v] of Object.entries(cfg.folderCache || {})) {
    const [coh, cat, cls] = k.split('/');
    if (cls && validClassesByCohortCat.get(`${coh}/${cat}`)?.has(cls.toUpperCase())) {
      nextCache[k] = v;
    }
  }
  cfg.folderCache = nextCache;
  saveDriveConfig(cfg);

  return {
    mode: 'drive',
    trashed,
    message:
      trashed.length > 0
        ? `Đã chuyển ${trashed.length} thư mục không còn trên hệ thống vào Thùng rác Google Drive.`
        : 'Google Drive đã khớp hoàn toàn với hệ thống, không có thư mục thừa.'
  };
}

async function trashDriveFileById(fileId) {
  if (!isDriveModeActive() || !fileId || String(fileId).startsWith('local:')) return false;
  const drive = createDriveClient();
  return trashDriveItem(drive, fileId);
}

function findLocalFileRecursive(dir, targetName) {
  if (!targetName || !fs.existsSync(dir)) return null;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const found = findLocalFileRecursive(full, targetName);
      if (found) return found;
    } else if (entry.name === targetName) {
      return full;
    }
  }
  return null;
}

/**
 * Xoa file bao cao/ma nguon cua bai nop va don thu muc cap 4 (MSSV - Ten de tai) neu da rong
 */
async function trashSubmissionAssets({
  reportDriveId,
  sourceDriveId,
  reportDriveUrl,
  sourceDriveUrl,
  driveFolderPath
}) {
  const result = {
    trashedFiles: 0,
    trashedFolder: false,
    mode: isDriveModeActive() ? 'drive' : 'local_fallback'
  };

  const tryRemoveLocal = (fileId, fileUrl) => {
    try {
      if (fileId && String(fileId).startsWith('local:')) {
        const rawName = String(fileId).slice('local:'.length);
        const found = findLocalFileRecursive(UPLOADS_DIR, rawName);
        if (found && fs.existsSync(found)) {
          fs.unlinkSync(found);
          result.trashedFiles += 1;
          return;
        }
      }
      if (fileUrl && String(fileUrl).startsWith('/uploads/')) {
        const rel = String(fileUrl)
          .replace(/^\/uploads\/local_storage\//, '')
          .replace(/^\/uploads\/local\//, '')
          .replace(/^\/uploads\//, '')
          .split('/')
          .map((s) => {
            try { return decodeURIComponent(s); } catch { return s; }
          });
        const candidate = path.resolve(LOCAL_STORAGE_ROOT, ...rel);
        if (candidate.startsWith(LOCAL_STORAGE_ROOT) && fs.existsSync(candidate)) {
          fs.unlinkSync(candidate);
          result.trashedFiles += 1;
        }
      }
    } catch (err) {
      console.warn('[LOCAL] Khong the xoa tep cuc bo:', err.message);
    }
  };

  if (!isDriveModeActive()) {
    tryRemoveLocal(reportDriveId, reportDriveUrl);
    tryRemoveLocal(sourceDriveId, sourceDriveUrl);
    return result;
  }

  const drive = createDriveClient();
  const fileIds = [reportDriveId, sourceDriveId].filter((id) => id && !String(id).startsWith('local:'));
  const parentFolderIds = new Set();

  for (const fid of fileIds) {
    try {
      const meta = await drive.files.get({
        fileId: fid,
        fields: 'id, parents',
        supportsAllDrives: true
      });
      if (Array.isArray(meta.data.parents)) {
        meta.data.parents.forEach((pid) => parentFolderIds.add(pid));
      }
    } catch {
      // bo qua neu tep khong con tren Drive
    }
  }

  for (const fid of fileIds) {
    try {
      if (await trashDriveItem(drive, fid)) {
        result.trashedFiles += 1;
      }
    } catch (err) {
      console.warn('[DRIVE] Khong the xoa tep bai nop:', fid, err.message);
    }
  }

  tryRemoveLocal(reportDriveId, reportDriveUrl);
  tryRemoveLocal(sourceDriveId, sourceDriveUrl);

  const cfg = getDriveConfig();
  const rootId = await ensureRootFolderId(drive, cfg);
  const protectedIds = new Set([rootId, ...Object.values(cfg.folderCache || {})].filter(Boolean));

  for (const pid of parentFolderIds) {
    if (!pid || protectedIds.has(pid)) continue;
    try {
      if (await isDriveFolderEmpty(drive, pid)) {
        if (await trashDriveItem(drive, pid)) {
          result.trashedFolder = true;
        }
      }
    } catch (err) {
      console.warn('[DRIVE] Khong the don thu muc bai nop rong:', pid, err.message);
    }
  }

  if (!result.trashedFolder && driveFolderPath) {
    try {
      const segs = String(driveFolderPath)
        .split('/')
        .map((s) => s.trim())
        .filter(Boolean);
      const relSegs = segs[0] === 'NopDoAn_DACN' ? segs.slice(1) : segs;
      if (relSegs.length >= 4) {
        let curParent = rootId;
        for (const seg of relSegs) {
          curParent = curParent ? await findDriveFolder(drive, seg, curParent) : null;
        }
        if (curParent && !protectedIds.has(curParent) && (await isDriveFolderEmpty(drive, curParent))) {
          if (await trashDriveItem(drive, curParent)) {
            result.trashedFolder = true;
          }
        }
      }
    } catch {
      // bo qua
    }
  }

  return result;
}

async function getFileDownloadStream({ fileId, fileUrl, fileName }) {
  const isLocal = !fileId || String(fileId).startsWith('local:');

  if (isLocal) {
    let localPath = null;

    if (fileUrl && String(fileUrl).startsWith('/uploads/')) {
      const rel = String(fileUrl)
        .replace(/^\/uploads\/local_storage\//, '')
        .replace(/^\/uploads\/local\//, '')
        .replace(/^\/uploads\//, '')
        .split('/')
        .map((seg) => {
          try {
            return decodeURIComponent(seg);
          } catch {
            return seg;
          }
        });

      const candidates = [
        path.resolve(LOCAL_STORAGE_ROOT, ...rel),
        path.resolve(UPLOADS_DIR, ...rel)
      ];
      for (const c of candidates) {
        if ((c.startsWith(LOCAL_STORAGE_ROOT) || c.startsWith(UPLOADS_DIR)) && fs.existsSync(c)) {
          localPath = c;
          break;
        }
      }
    }

    if (!localPath && fileId && String(fileId).startsWith('local:')) {
      const rawName = String(fileId).slice('local:'.length);
      localPath = findLocalFileRecursive(UPLOADS_DIR, rawName);
    }

    if (!localPath || !fs.existsSync(localPath)) {
      throw new Error('Không tìm thấy tệp lưu cục bộ trên máy chủ.');
    }

    const stat = fs.statSync(localPath);
    return {
      stream: fs.createReadStream(localPath),
      mimeType: 'application/octet-stream',
      size: stat.size,
      fileName: fileName || path.basename(localPath)
    };
  }

  if (!isDriveOAuthConfigured()) {
    throw new Error('Chưa cấu hình Google Drive OAuth để tải tệp từ Drive.');
  }

  const drive = createDriveClient();
  const metaRes = await drive.files.get({
    fileId,
    fields: 'id, name, mimeType, size',
    supportsAllDrives: true
  });

  const mediaRes = await drive.files.get(
    {
      fileId,
      alt: 'media',
      supportsAllDrives: true
    },
    { responseType: 'stream' }
  );

  return {
    stream: mediaRes.data,
    mimeType: metaRes.data.mimeType || 'application/octet-stream',
    size: metaRes.data.size ? Number(metaRes.data.size) : null,
    fileName: fileName || metaRes.data.name || 'file'
  };
}

async function uploadFileStream({ localFilePath, originalName, mimeType, folderInfo }) {
  const safeFileName = sanitizeSegment(originalName, 'file');

  if (!isDriveModeActive() || folderInfo.mode !== 'drive') {
    const destDir = folderInfo.localDir || LOCAL_STORAGE_ROOT;
    fs.mkdirSync(destDir, { recursive: true });
    const uniqueName = `${Date.now()}_${safeFileName}`;
    const destPath = path.join(destDir, uniqueName);
    fs.copyFileSync(localFilePath, destPath);
    const url = `${folderInfo.relativeUrlPrefix || '/uploads/local'}/${encodeURIComponent(uniqueName)}`;
    return {
      fileId: `local:${uniqueName}`,
      webViewLink: url,
      previewUrl: url,
      downloadUrl: url
    };
  }

  const drive = createDriveClient();
  const res = await drive.files.create({
    requestBody: {
      name: originalName,
      parents: folderInfo.folderId ? [folderInfo.folderId] : undefined
    },
    media: {
      mimeType: mimeType || 'application/octet-stream',
      body: fs.createReadStream(localFilePath)
    },
    fields: 'id, name, webViewLink, webContentLink',
    supportsAllDrives: true
  });

  const fileId = res.data.id;

  try {
    await drive.permissions.create({
      fileId,
      requestBody: { role: 'reader', type: 'anyone' },
      supportsAllDrives: true
    });
  } catch (permErr) {
    console.warn('[DRIVE] Khong the mo quyen anyone reader:', permErr.message);
  }

  return {
    fileId,
    webViewLink: res.data.webViewLink || `https://drive.google.com/file/d/${fileId}/view`,
    previewUrl: `https://drive.google.com/file/d/${fileId}/preview`,
    downloadUrl: res.data.webContentLink || `https://drive.google.com/uc?id=${fileId}&export=download`
  };
}

async function addDriveComment(fileId, content) {
  if (!isDriveModeActive() || !fileId || String(fileId).startsWith('local:')) {
    return '';
  }
  try {
    const drive = createDriveClient();
    const res = await drive.comments.create({
      fileId,
      fields: 'id',
      requestBody: { content }
    });
    return res.data.id || '';
  } catch (err) {
    console.warn('[DRIVE] Khong the dong bo binh luan Drive:', err.message);
    return '';
  }
}

module.exports = {
  CONFIG_PATH,
  UPLOADS_DIR,
  TMP_UPLOAD_DIR,
  LOCAL_STORAGE_ROOT,
  LOCAL_STORAGE_DIR: LOCAL_STORAGE_ROOT,
  LOCAL_FALLBACK_DIR: LOCAL_STORAGE_ROOT,
  LOCAL_UPLOADS_DIR: LOCAL_STORAGE_ROOT,
  LOCAL_UPLOAD_DIR: LOCAL_STORAGE_ROOT,
  LOCAL_DIR: LOCAL_STORAGE_ROOT,
  getDriveConfig,
  saveDriveConfig,
  isDriveOAuthConfigured,
  isDriveModeActive,
  testDriveConnection,
  ensureSubmissionFolder,
  trashPeriodFolder,
  pruneDriveFolders,
  trashDriveFileById,
  trashSubmissionAssets,
  getFileDownloadStream,
  uploadFileStream,
  addDriveComment,
  normalizeCohortFolder
};