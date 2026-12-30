const path = require('path');
const fs = require('fs');
const multer = require('multer');

const UPLOAD_TMP_DIR = process.env.UPLOAD_TMP_DIR || path.join(__dirname, '..', 'uploads', 'tmp');
if (!fs.existsSync(UPLOAD_TMP_DIR)) {
  fs.mkdirSync(UPLOAD_TMP_DIR, { recursive: true });
}

const REPORT_EXTS = ['.pdf', '.doc', '.docx'];
const SOURCE_EXTS = ['.zip', '.rar', '.7z', '.tar', '.gz'];
const DOC_EXTS = ['.pdf', '.doc', '.docx', '.zip', '.rar', '.7z', '.pptx', '.xlsx'];

const MAX_REPORT_SIZE = 100 * 1024 * 1024; // 100 MB
const MAX_SOURCE_SIZE = 500 * 1024 * 1024; // 500 MB

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    if (!fs.existsSync(UPLOAD_TMP_DIR)) {
      fs.mkdirSync(UPLOAD_TMP_DIR, { recursive: true });
    }
    cb(null, UPLOAD_TMP_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeBase = path
      .basename(file.originalname, ext)
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 60);
    const unique = `${Date.now()}_${Math.round(Math.random() * 1e6)}`;
    cb(null, `${unique}_${safeBase}${ext}`);
  }
});

function cleanupTempFiles(filesObjOrFile) {
  if (!filesObjOrFile) return;
  const list = [];
  if (Array.isArray(filesObjOrFile)) {
    list.push(...filesObjOrFile);
  } else if (filesObjOrFile.path) {
    list.push(filesObjOrFile);
  } else if (typeof filesObjOrFile === 'object') {
    Object.values(filesObjOrFile).forEach((arr) => {
      if (Array.isArray(arr)) list.push(...arr);
    });
  }

  for (const f of list) {
    if (f && f.path && fs.existsSync(f.path)) {
      try {
        fs.unlinkSync(f.path);
      } catch (_e) {
        // bo qua neu file da bi xoa
      }
    }
  }
}

const submissionMulter = multer({
  storage,
  limits: { fileSize: MAX_SOURCE_SIZE },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (file.fieldname === 'report') {
      if (!REPORT_EXTS.includes(ext)) {
        return cb(new Error('Báo cáo chỉ chấp nhận định dạng PDF, DOC hoặc DOCX.'));
      }
      return cb(null, true);
    }
    if (file.fieldname === 'source') {
      if (!SOURCE_EXTS.includes(ext)) {
        return cb(new Error('Mã nguồn chỉ chấp nhận định dạng ZIP, RAR, 7Z, TAR hoặc GZ.'));
      }
      return cb(null, true);
    }
    return cb(new Error(`Trường tệp không hợp lệ: ${file.fieldname}`));
  }
});

const uploadSubmissionFiles = submissionMulter.fields([
  { name: 'report', maxCount: 1 },
  { name: 'source', maxCount: 1 }
]);

function validateSubmissionFiles(req, res, next) {
  const reportFile = req.files?.report?.[0];
  const sourceFile = req.files?.source?.[0];

  if (reportFile && reportFile.size > MAX_REPORT_SIZE) {
    cleanupTempFiles(req.files);
    return res.status(400).json({ message: 'Tệp báo cáo vượt quá giới hạn tối đa 100 MB.' });
  }

  if (sourceFile && sourceFile.size > MAX_SOURCE_SIZE) {
    cleanupTempFiles(req.files);
    return res.status(400).json({ message: 'Tệp mã nguồn vượt quá giới hạn tối đa 500 MB.' });
  }

  next();
}

const uploadDocumentFile = multer({
  storage,
  limits: { fileSize: MAX_REPORT_SIZE },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!DOC_EXTS.includes(ext)) {
      return cb(new Error('Định dạng tài liệu mẫu không được hỗ trợ.'));
    }
    cb(null, true);
  }
}).single('file');

module.exports = {
  uploadSubmissionFiles,
  validateSubmissionFiles,
  uploadDocumentFile,
  cleanupTempFiles
};