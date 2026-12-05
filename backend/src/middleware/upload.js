const path = require('path');
const fs = require('fs');
const multer = require('multer');

const uploadsDir = path.join(__dirname, '..', '..', 'uploads');
fs.mkdirSync(uploadsDir, { recursive: true });

const MIME_TO_EXT = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'application/pdf': '.pdf',
};

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  filename: (_req, file, cb) => {
    const safeExt = MIME_TO_EXT[file.mimetype] || '.bin';
    const rawExt = path.extname(file.originalname || '');
    const base = path
      .basename(file.originalname || 'file', rawExt)
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 40);
    cb(null, `${Date.now()}-${base || 'file'}${safeExt}`);
  },
});

const photoTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
const attachmentTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);

const uploadPhoto = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!photoTypes.has(file.mimetype)) {
      const err = new Error('Only JPG, PNG, and WEBP images are allowed');
      err.status = 400;
      return cb(err);
    }
    return cb(null, true);
  },
});

const uploadAttachment = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!attachmentTypes.has(file.mimetype)) {
      const err = new Error('Only JPG, PNG, WEBP, or PDF files are allowed');
      err.status = 400;
      return cb(err);
    }
    return cb(null, true);
  },
});

function removeUploadedFile(file) {
  if (!file?.path) return;
  fs.promises.unlink(file.path).catch(() => {});
}

module.exports = { uploadPhoto, uploadAttachment, removeUploadedFile };
