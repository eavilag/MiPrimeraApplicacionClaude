const express = require('express');
const router = express.Router();
const rateLimit = require('express-rate-limit');
const db = require('../database');
const { generateGroupCode, generateAdminCode } = require('../utils/crypto');
const { isValidGroupName } = require('../utils/validation');

const createLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 10,
  message: 'Has creado demasiados grupos. Inténtalo más tarde.'
});

router.get('/nuevo', (req, res) => {
  res.render('create-group', { title: 'Crear grupo', error: null, values: {} });
});

router.post('/nuevo', createLimiter, (req, res) => {
  const { name, budget, eventDate } = req.body;

  if (!isValidGroupName(name)) {
    return res.render('create-group', {
      title: 'Crear grupo',
      error: 'El nombre del grupo debe tener entre 3 y 100 caracteres.',
      values: req.body
    });
  }

  if (budget && budget.trim().length > 50) {
    return res.render('create-group', {
      title: 'Crear grupo',
      error: 'El presupuesto no puede tener más de 50 caracteres.',
      values: req.body
    });
  }

  let groupCode;
  let attempts = 0;
  do {
    groupCode = generateGroupCode();
    attempts++;
  } while (db.getGroupByCode(groupCode) && attempts < 10);

  if (attempts >= 10) {
    return res.render('create-group', {
      title: 'Crear grupo',
      error: 'Error al generar el código. Inténtelo de nuevo.',
      values: req.body
    });
  }

  const adminCode = generateAdminCode();
  db.createGroup(groupCode, name.trim(), adminCode, budget?.trim() || null, eventDate || null);

  res.redirect(`/admin/${adminCode}`);
});

router.get('/:code', (req, res) => {
  const group = db.getGroupByCode(req.params.code.toUpperCase());
  if (!group) {
    return res.status(404).render('error', {
      title: 'Grupo no encontrado',
      message: 'No se ha encontrado ningún grupo con ese código.',
      backUrl: '/'
    });
  }

  res.render('group-landing', { title: group.name, group });
});

module.exports = router;
