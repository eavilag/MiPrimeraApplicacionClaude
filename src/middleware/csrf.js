const crypto = require('crypto');

function csrfProtection(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    return next();
  }

  const sessionToken = req.session.csrfToken;
  const submittedToken = req.body._csrf;

  if (!sessionToken || !submittedToken || !crypto.timingSafeEqual(
    Buffer.from(sessionToken, 'utf8'),
    Buffer.from(submittedToken, 'utf8')
  )) {
    return res.status(403).render('error', {
      title: 'Solicitud no válida',
      message: 'Tu sesión ha expirado o la solicitud no es válida. Por favor, vuelve atrás y recarga la página.',
      backUrl: '/'
    });
  }

  next();
}

function csrfToken(req, res, next) {
  if (!req.session.csrfToken) {
    req.session.csrfToken = crypto.randomBytes(32).toString('hex');
  }
  res.locals.csrfToken = req.session.csrfToken;
  next();
}

module.exports = { csrfProtection, csrfToken };
