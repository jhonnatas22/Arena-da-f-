const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');

const { UPLOAD_DIR: dir, FOTOS_NO_BANCO } = require('../config/env');
const { Foto } = require('../models');
if (!FOTOS_NO_BANCO) fs.mkdirSync(dir, { recursive: true });

const EXT = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };

const nomeNovo = (file) => `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${EXT[file.mimetype] || '.jpg'}`;

const upload = multer({
  storage: FOTOS_NO_BANCO ? multer.memoryStorage() : multer.diskStorage({
    destination: (req, file, cb) => cb(null, dir),
    filename: (req, file, cb) => cb(null, nomeNovo(file))
  }),
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (req, file, cb) => cb(null, Boolean(EXT[file.mimetype]))
}).single('foto');

function uploadFoto(req, res, next) {
  upload(req, res, async (err) => {
    if (!err && FOTOS_NO_BANCO && req.file) {
      try {
        const nome = nomeNovo(req.file);
        await Foto.create({ nome, mime: req.file.mimetype, dados: req.file.buffer });
        req.file.filename = nome; // o resto do sistema só enxerga o nome
        req.file.buffer = undefined;
      } catch (e) { err = e; }
    }
    if (err) {
      res.flash('erro', err.code === 'LIMIT_FILE_SIZE' ? 'A foto deve ter no máximo 2 MB.' : 'Não foi possível enviar a foto.');
      return res.redirect(req.get('Referer') || '/jogadores');
    }
    next();
  });
}

function removerFoto(nomeArquivo) {
  if (!nomeArquivo) return;
  const nome = path.basename(nomeArquivo);
  if (FOTOS_NO_BANCO) { Foto.destroy({ where: { nome } }).catch(() => {}); return; }
  fs.unlink(path.join(dir, nome), () => {});
}

module.exports = { uploadFoto, removerFoto };
