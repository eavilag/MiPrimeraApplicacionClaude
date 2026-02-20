const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const db = require('../database');

function sattoloShuffle(array) {
  const result = [...array];
  for (let i = result.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

router.get('/:adminCode', (req, res) => {
  const group = db.getGroupByAdminCode(req.params.adminCode);
  if (!group) {
    return res.status(404).render('error', {
      title: 'No encontrado',
      message: 'Enlace de administración no válido.',
      backUrl: '/'
    });
  }

  const participants = db.getParticipantsByGroup(group.id);

  const participantsWithWishes = participants.map(p => ({
    ...p,
    wishCount: db.getWishesByParticipant(p.id).length
  }));

  const adminUrl = `/admin/${group.admin_code}`;

  res.render('admin', {
    title: 'Administración',
    group,
    participants: participantsWithWishes,
    adminUrl
  });
});

router.post('/:adminCode/sorteo', (req, res) => {
  const group = db.getGroupByAdminCode(req.params.adminCode);
  if (!group) {
    return res.status(404).render('error', {
      title: 'No encontrado',
      message: 'Enlace de administración no válido.',
      backUrl: '/'
    });
  }

  if (group.draw_completed) {
    req.session.flash = { error: 'El sorteo ya se ha realizado.' };
    return res.redirect(`/admin/${req.params.adminCode}`);
  }

  const participants = db.getParticipantsByGroup(group.id);

  if (participants.length < 3) {
    req.session.flash = { error: 'Se necesitan al menos 3 participantes para realizar el sorteo.' };
    return res.redirect(`/admin/${req.params.adminCode}`);
  }

  const shuffled = sattoloShuffle(participants);

  const database = db.getDb();
  const transaction = database.transaction(() => {
    for (let i = 0; i < participants.length; i++) {
      db.setAssignment(participants[i].id, shuffled[i].id);
    }
    db.markDrawCompleted(group.id);
  });

  try {
    transaction();
    req.session.flash = { success: '¡Sorteo realizado con éxito! Los participantes ya pueden ver su asignación.' };
  } catch (err) {
    console.error('Error en el sorteo:', err);
    req.session.flash = { error: 'Error al realizar el sorteo. Inténtalo de nuevo.' };
  }

  res.redirect(`/admin/${req.params.adminCode}`);
});

module.exports = router;
