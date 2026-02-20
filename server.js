require('dotenv').config();
const express = require('express');
const helmet = require('helmet');
const session = require('express-session');
const rateLimit = require('express-rate-limit');
const path = require('path');
const crypto = require('crypto');
const { initDatabase } = require('./src/database');
const { csrfProtection, csrfToken } = require('./src/middleware/csrf');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(helmet({
  strictTransportSecurity: false,
  contentSecurityPolicy: {
    useDefaults: false,
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'"],
      imgSrc: ["'self'", "data:"],
      connectSrc: ["'self'"],
      fontSrc: ["'self'"],
      objectSrc: ["'none'"],
      frameAncestors: ["'none'"],
      formAction: ["'self'"],
      baseUri: ["'self'"]
    }
  }
}));

app.use(express.urlencoded({ extended: false, limit: '10kb' }));
app.use(express.static(path.join(__dirname, 'public')));

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.set('trust proxy', false);

const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
app.use(session({
  secret: SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  name: 'ami.sid',
  cookie: {
    httpOnly: true,
    secure: false,
    maxAge: 24 * 60 * 60 * 1000,
    sameSite: 'lax'
  }
}));

app.use(rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 200,
  standardHeaders: true,
  legacyHeaders: false,
  message: 'Demasiadas solicitudes. Por favor, espera unos minutos.'
}));

app.use(csrfProtection);
app.use(csrfToken);

app.use((req, res, next) => {
  res.locals.flash = req.session.flash || {};
  delete req.session.flash;
  next();
});

app.use('/', require('./src/routes/home'));
app.use('/grupo', require('./src/routes/groups'));
app.use('/grupo', require('./src/routes/participants'));
app.use('/admin', require('./src/routes/admin'));

app.use((req, res) => {
  res.status(404).render('error', {
    title: 'Página no encontrada',
    message: 'Lo sentimos, la página que buscas no existe.',
    backUrl: '/'
  });
});

app.use((err, req, res, next) => {
  console.error('Error:', err.message);
  res.status(500).render('error', {
    title: 'Error inesperado',
    message: 'Ha ocurrido un error. Por favor, recarga la página e inténtalo de nuevo.',
    backUrl: '/'
  });
});

initDatabase();
app.listen(PORT, () => {
  console.log('');
  console.log('  MiPrimeraApplicacionClaude');
  console.log(`  Servidor iniciado en http://localhost:${PORT}`);
  console.log('  Presiona Ctrl+C para detener');
  console.log('');
});
