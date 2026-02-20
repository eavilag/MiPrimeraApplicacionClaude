const express = require('express');
const router = express.Router();
const db = require('../database');

router.get('/', (req, res) => {
  res.render('index', { title: 'Inicio' });
});

router.post('/entrar', (req, res) => {
  const code = (req.body.groupCode || '').trim().toUpperCase();

  if (!code) {
    req.session.flash = { error: 'Por favor, introduce un código de grupo.' };
    return res.redirect('/');
  }

  const group = db.getGroupByCode(code);
  if (!group) {
    req.session.flash = { error: 'No se ha encontrado ningún grupo con ese código. Revisa que lo hayas escrito correctamente.' };
    return res.redirect('/');
  }

  res.redirect(`/grupo/${group.id}`);
});

router.get('/cerrar-sesion', (req, res) => {
  req.session.destroy(() => {
    res.redirect('/');
  });
});

module.exports = router;
