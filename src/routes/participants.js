const express = require('express');
const router = express.Router();
const rateLimit = require('express-rate-limit');
const db = require('../database');
const { generateId, hashPin, verifyPin } = require('../utils/crypto');
const { isValidName, isValidPin, isValidUrl } = require('../utils/validation');

const accessLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: 'Demasiados intentos. Espera 15 minutos.'
});

function requireParticipant(req, res, next) {
  const sess = req.session.participant;
  if (!sess || sess.groupCode !== req.params.code.toUpperCase()) {
    req.session.flash = { error: 'Debes acceder primero con tu nombre y PIN.' };
    return res.redirect(`/grupo/${req.params.code.toUpperCase()}/acceder`);
  }
  next();
}

router.get('/:code/unirse', (req, res) => {
  const group = db.getGroupByCode(req.params.code.toUpperCase());
  if (!group) {
    return res.status(404).render('error', {
      title: 'Grupo no encontrado',
      message: 'No se ha encontrado ningún grupo con ese código.',
      backUrl: '/'
    });
  }

  if (group.draw_completed) {
    req.session.flash = { error: 'El sorteo ya se ha realizado. No es posible unirse.' };
    return res.redirect(`/grupo/${group.id}`);
  }

  res.render('join-group', { title: 'Unirse al grupo', group, error: null });
});

router.post('/:code/unirse', async (req, res) => {
  const group = db.getGroupByCode(req.params.code.toUpperCase());
  if (!group) {
    return res.status(404).render('error', {
      title: 'Grupo no encontrado',
      message: 'No se ha encontrado ningún grupo con ese código.',
      backUrl: '/'
    });
  }

  if (group.draw_completed) {
    req.session.flash = { error: 'El sorteo ya se ha realizado. No es posible unirse.' };
    return res.redirect(`/grupo/${group.id}`);
  }

  const { name, pin, pinConfirm } = req.body;

  if (!isValidName(name)) {
    return res.render('join-group', {
      title: 'Unirse al grupo', group,
      error: 'El nombre debe tener entre 2 y 50 caracteres.'
    });
  }

  if (!isValidPin(pin)) {
    return res.render('join-group', {
      title: 'Unirse al grupo', group,
      error: 'El PIN debe ser un número de exactamente 4 cifras.'
    });
  }

  if (pin !== pinConfirm) {
    return res.render('join-group', {
      title: 'Unirse al grupo', group,
      error: 'Los dos PIN no coinciden. Inténtalo de nuevo.'
    });
  }

  const existing = db.getParticipantByNameAndGroup(name.trim(), group.id);
  if (existing) {
    return res.render('join-group', {
      title: 'Unirse al grupo', group,
      error: 'Ya existe un participante con ese nombre en este grupo.'
    });
  }

  const id = generateId();
  const pinHash = await hashPin(pin);

  try {
    db.addParticipant(id, group.id, name.trim(), pinHash);
  } catch (err) {
    return res.render('join-group', {
      title: 'Unirse al grupo', group,
      error: 'Error al registrarte. Inténtalo de nuevo.'
    });
  }

  req.session.participant = { id, groupCode: group.id, name: name.trim() };
  req.session.flash = { success: `¡Bienvenido/a, ${name.trim()}! Ya formas parte del grupo.` };
  res.redirect(`/grupo/${group.id}/mi-panel`);
});

router.get('/:code/acceder', (req, res) => {
  const group = db.getGroupByCode(req.params.code.toUpperCase());
  if (!group) {
    return res.status(404).render('error', {
      title: 'Grupo no encontrado',
      message: 'No se ha encontrado ningún grupo con ese código.',
      backUrl: '/'
    });
  }

  res.render('access-group', { title: 'Acceder al grupo', group, error: null });
});

router.post('/:code/acceder', accessLimiter, async (req, res) => {
  const group = db.getGroupByCode(req.params.code.toUpperCase());
  if (!group) {
    return res.status(404).render('error', {
      title: 'Grupo no encontrado',
      message: 'No se ha encontrado ningún grupo con ese código.',
      backUrl: '/'
    });
  }

  const { name, pin } = req.body;

  if (!name || !pin) {
    return res.render('access-group', {
      title: 'Acceder al grupo', group,
      error: 'Introduce tu nombre y PIN.'
    });
  }

  const participant = db.getParticipantByNameAndGroup(name.trim(), group.id);

  if (!participant) {
    return res.render('access-group', {
      title: 'Acceder al grupo', group,
      error: 'No se encontró un participante con ese nombre en este grupo.'
    });
  }

  const pinValid = await verifyPin(pin, participant.pin_hash);
  if (!pinValid) {
    return res.render('access-group', {
      title: 'Acceder al grupo', group,
      error: 'El PIN no es correcto. Inténtalo de nuevo.'
    });
  }

  req.session.participant = { id: participant.id, groupCode: group.id, name: participant.name };
  res.redirect(`/grupo/${group.id}/mi-panel`);
});

router.get('/:code/mi-panel', requireParticipant, (req, res) => {
  const group = db.getGroupByCode(req.params.code.toUpperCase());
  if (!group) {
    return res.status(404).render('error', {
      title: 'Grupo no encontrado',
      message: 'No se ha encontrado ningún grupo con ese código.',
      backUrl: '/'
    });
  }

  const participant = db.getParticipant(req.session.participant.id);
  if (!participant) {
    delete req.session.participant;
    req.session.flash = { error: 'Participante no encontrado.' };
    return res.redirect(`/grupo/${group.id}/acceder`);
  }

  const wishes = db.getWishesByParticipant(participant.id);

  res.render('dashboard', { title: 'Mi panel', group, participant, wishes });
});

router.post('/:code/deseo', requireParticipant, (req, res) => {
  const group = db.getGroupByCode(req.params.code.toUpperCase());
  if (!group) {
    return res.status(404).render('error', {
      title: 'Grupo no encontrado',
      message: 'Grupo no encontrado.',
      backUrl: '/'
    });
  }

  const { description, url } = req.body;

  if (!description || description.trim().length === 0 || description.trim().length > 200) {
    req.session.flash = { error: 'La descripción debe tener entre 1 y 200 caracteres.' };
    return res.redirect(`/grupo/${group.id}/mi-panel`);
  }

  if (url && url.trim() !== '' && !isValidUrl(url)) {
    req.session.flash = { error: 'El enlace no es válido. Debe empezar por http:// o https://' };
    return res.redirect(`/grupo/${group.id}/mi-panel`);
  }

  const existingWishes = db.getWishesByParticipant(req.session.participant.id);
  if (existingWishes.length >= 10) {
    req.session.flash = { error: 'Has alcanzado el máximo de 10 deseos.' };
    return res.redirect(`/grupo/${group.id}/mi-panel`);
  }

  const id = generateId();
  db.addWish(id, req.session.participant.id, description.trim(), url?.trim() || null);

  req.session.flash = { success: 'Deseo añadido correctamente.' };
  res.redirect(`/grupo/${group.id}/mi-panel`);
});

router.post('/:code/deseo/eliminar', requireParticipant, (req, res) => {
  const group = db.getGroupByCode(req.params.code.toUpperCase());
  if (!group) {
    return res.status(404).render('error', {
      title: 'Grupo no encontrado',
      message: 'Grupo no encontrado.',
      backUrl: '/'
    });
  }

  const { wishId } = req.body;
  if (wishId) {
    db.deleteWish(wishId, req.session.participant.id);
  }

  req.session.flash = { success: 'Deseo eliminado.' };
  res.redirect(`/grupo/${group.id}/mi-panel`);
});

router.get('/:code/mi-asignacion', requireParticipant, (req, res) => {
  const groupCode = req.params.code.toUpperCase();
  const group = db.getGroupByCode(groupCode);

  if (!group || !group.draw_completed) {
    req.session.flash = { error: 'El sorteo aún no se ha realizado.' };
    return res.redirect(`/grupo/${groupCode}/mi-panel`);
  }

  const participant = db.getParticipant(req.session.participant.id);
  if (!participant || !participant.assigned_to_id) {
    req.session.flash = { error: 'No tienes una asignación todavía.' };
    return res.redirect(`/grupo/${group.id}/mi-panel`);
  }

  const assignedTo = db.getParticipant(participant.assigned_to_id);
  const assignedWishes = db.getWishesByParticipant(assignedTo.id);

  res.render('assignment', {
    title: 'Mi amigo invisible',
    group,
    participant,
    assignedTo,
    assignedWishes
  });
});

module.exports = router;
