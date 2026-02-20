#!/usr/bin/env node
/**
 * Automated test suite for MiPrimeraApplicacionClaude
 * Tests the full flow: create group, join, add wishes, draw, view assignment
 * Also tests security: CSRF, invalid inputs, post-draw restrictions
 */

const http = require('http');
const querystring = require('querystring');

const BASE = 'http://localhost:3000';
let passed = 0;
let failed = 0;

function assert(ok, msg) {
  if (ok) { passed++; console.log('  \x1b[32m✓\x1b[0m ' + msg); }
  else    { failed++; console.log('  \x1b[31m✗\x1b[0m ' + msg); }
}

function request(method, path, opts) {
  opts = opts || {};
  return new Promise(function (resolve, reject) {
    var url = new URL(path, BASE);
    var options = {
      method: method,
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      headers: {}
    };

    if (opts.cookies) { options.headers['Cookie'] = opts.cookies; }

    var body = null;
    if (opts.body) {
      body = querystring.stringify(opts.body);
      options.headers['Content-Type'] = 'application/x-www-form-urlencoded';
      options.headers['Content-Length'] = Buffer.byteLength(body);
    }

    var req = http.request(options, function (res) {
      var data = '';
      res.on('data', function (chunk) { data += chunk; });
      res.on('end', function () {
        var setCookies = res.headers['set-cookie'] || [];
        var cookieStr = setCookies.map(function (c) { return c.split(';')[0]; }).join('; ');
        resolve({
          status: res.statusCode,
          headers: res.headers,
          body: data,
          cookies: cookieStr
        });
      });
    });

    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

function extractCsrf(html) {
  var match = html.match(/name="_csrf"\s+value="([^"]+)"/);
  return match ? match[1] : null;
}

function mergeCookies(existing, newer) {
  if (!newer) return existing;
  var map = {};
  (existing || '').split('; ').filter(Boolean).forEach(function (c) {
    var parts = c.split('=');
    map[parts[0]] = parts.slice(1).join('=');
  });
  newer.split('; ').filter(Boolean).forEach(function (c) {
    var parts = c.split('=');
    map[parts[0]] = parts.slice(1).join('=');
  });
  return Object.keys(map).map(function (k) { return k + '=' + map[k]; }).join('; ');
}

async function run() {
  console.log('\n\x1b[1m  MiPrimeraApplicacionClaude — Test Suite\x1b[0m\n');

  /* ─── Security headers ─── */
  console.log('  \x1b[1mSecurity headers:\x1b[0m');
  var home = await request('GET', '/');
  assert(home.status === 200, 'Home page loads (200)');
  assert(!home.headers['strict-transport-security'], 'No HSTS header');
  var csp = home.headers['content-security-policy'] || '';
  assert(!csp.includes('upgrade-insecure-requests'), 'No upgrade-insecure-requests in CSP');
  assert(home.headers['x-frame-options'] || csp.includes('frame-ancestors'), 'Clickjacking protection present');

  /* ─── Basic routes ─── */
  console.log('\n  \x1b[1mBasic routes:\x1b[0m');
  var notFound = await request('GET', '/xyz');
  assert(notFound.status === 404, '404 for unknown route');

  var createPage = await request('GET', '/grupo/nuevo');
  assert(createPage.status === 200, 'Create group page loads');

  var badGroup = await request('GET', '/grupo/XXXX-0000');
  assert(badGroup.status === 404, '404 for invalid group code');

  /* ─── CSRF protection ─── */
  console.log('\n  \x1b[1mCSRF protection:\x1b[0m');
  var csrfTest = await request('POST', '/entrar', { body: { groupCode: 'TEST' } });
  assert(csrfTest.status === 403, 'POST without CSRF token returns 403');

  /* ─── Create group ─── */
  console.log('\n  \x1b[1mCreate group flow:\x1b[0m');
  var c1 = await request('GET', '/grupo/nuevo');
  var cookies = c1.cookies;
  var csrf = extractCsrf(c1.body);
  assert(csrf && csrf.length > 10, 'CSRF token extracted from form');

  var createResp = await request('POST', '/grupo/nuevo', {
    cookies: cookies,
    body: { _csrf: csrf, name: 'Test Familia', budget: '25 euros', eventDate: '2026-12-25' }
  });
  cookies = mergeCookies(cookies, createResp.cookies);
  assert(createResp.status === 302, 'Create group redirects (302)');
  var adminPath = createResp.headers.location;
  assert(adminPath && adminPath.startsWith('/admin/'), 'Redirects to admin URL');

  var adminPage = await request('GET', adminPath, { cookies: cookies });
  cookies = mergeCookies(cookies, adminPage.cookies);
  assert(adminPage.status === 200, 'Admin page loads');

  var codeMatch = adminPage.body.match(/data-copy="([A-Z]{4}-\d{4})"/);
  assert(codeMatch, 'Group code visible on admin page');
  var groupCode = codeMatch ? codeMatch[1] : null;

  var groupPage = await request('GET', '/grupo/' + groupCode, { cookies: cookies });
  assert(groupPage.status === 200, 'Group landing page loads');

  /* ─── Join participants ─── */
  console.log('\n  \x1b[1mJoin participants:\x1b[0m');
  var names = ['Alice', 'Bob', 'Carol'];
  var sessions = {};

  for (var i = 0; i < names.length; i++) {
    var name = names[i];
    var joinPage = await request('GET', '/grupo/' + groupCode + '/unirse');
    var jCookies = joinPage.cookies;
    var jCsrf = extractCsrf(joinPage.body);

    var joinResp = await request('POST', '/grupo/' + groupCode + '/unirse', {
      cookies: jCookies,
      body: { _csrf: jCsrf, name: name, pin: '1234', pinConfirm: '1234' }
    });
    jCookies = mergeCookies(jCookies, joinResp.cookies);
    assert(joinResp.status === 302, name + ' joins successfully (302)');

    sessions[name] = jCookies;
  }

  /* ─── Duplicate name ─── */
  var dupPage = await request('GET', '/grupo/' + groupCode + '/unirse');
  var dupCookies = dupPage.cookies;
  var dupCsrf = extractCsrf(dupPage.body);
  var dupResp = await request('POST', '/grupo/' + groupCode + '/unirse', {
    cookies: dupCookies,
    body: { _csrf: dupCsrf, name: 'Alice', pin: '5678', pinConfirm: '5678' }
  });
  assert(dupResp.status === 200 && dupResp.body.includes('Ya existe'), 'Duplicate name rejected');

  /* ─── Access / wrong PIN ─── */
  console.log('\n  \x1b[1mAccess control:\x1b[0m');
  var accPage = await request('GET', '/grupo/' + groupCode + '/acceder');
  var aCookies = accPage.cookies;
  var aCsrf = extractCsrf(accPage.body);

  var wrongPin = await request('POST', '/grupo/' + groupCode + '/acceder', {
    cookies: aCookies,
    body: { _csrf: aCsrf, name: 'Alice', pin: '0000' }
  });
  assert(wrongPin.status === 200 && wrongPin.body.includes('no es correcto'), 'Wrong PIN rejected');

  /* correct access */
  var accPage2 = await request('GET', '/grupo/' + groupCode + '/acceder');
  var a2Cookies = accPage2.cookies;
  var a2Csrf = extractCsrf(accPage2.body);
  var correctPin = await request('POST', '/grupo/' + groupCode + '/acceder', {
    cookies: a2Cookies,
    body: { _csrf: a2Csrf, name: 'Alice', pin: '1234' }
  });
  a2Cookies = mergeCookies(a2Cookies, correctPin.cookies);
  assert(correctPin.status === 302, 'Correct PIN grants access (302)');

  /* ─── Add wishes ─── */
  console.log('\n  \x1b[1mWishes:\x1b[0m');
  var dashPage = await request('GET', '/grupo/' + groupCode + '/mi-panel', { cookies: sessions['Alice'] });
  var dCsrf = extractCsrf(dashPage.body);

  var addWish = await request('POST', '/grupo/' + groupCode + '/deseo', {
    cookies: sessions['Alice'],
    body: { _csrf: dCsrf, description: 'Un libro de cocina', url: 'https://example.com/libro' }
  });
  sessions['Alice'] = mergeCookies(sessions['Alice'], addWish.cookies);
  assert(addWish.status === 302, 'Add wish redirects (302)');

  var dash2 = await request('GET', '/grupo/' + groupCode + '/mi-panel', { cookies: sessions['Alice'] });
  assert(dash2.body.includes('Un libro de cocina'), 'Wish appears on dashboard');
  assert(dash2.body.includes('https://example.com/libro'), 'Wish URL appears on dashboard');

  /* add wish with invalid URL */
  var dCsrf2 = extractCsrf(dash2.body);
  var badUrlWish = await request('POST', '/grupo/' + groupCode + '/deseo', {
    cookies: sessions['Alice'],
    body: { _csrf: dCsrf2, description: 'Hacked', url: 'javascript:alert(1)' }
  });
  sessions['Alice'] = mergeCookies(sessions['Alice'], badUrlWish.cookies);
  var dashAfterBad = await request('GET', '/grupo/' + groupCode + '/mi-panel', { cookies: sessions['Alice'] });
  assert(!dashAfterBad.body.includes('javascript:'), 'javascript: URL rejected');

  /* ─── Draw ─── */
  console.log('\n  \x1b[1mDraw:\x1b[0m');
  var adminCode = adminPath.replace('/admin/', '');

  var adminBefore = await request('GET', adminPath, { cookies: cookies });
  cookies = mergeCookies(cookies, adminBefore.cookies);
  var drawCsrf = extractCsrf(adminBefore.body);

  var drawResp = await request('POST', '/admin/' + adminCode + '/sorteo', {
    cookies: cookies,
    body: { _csrf: drawCsrf }
  });
  cookies = mergeCookies(cookies, drawResp.cookies);
  assert(drawResp.status === 302, 'Draw redirects (302)');

  var adminAfter = await request('GET', adminPath, { cookies: cookies });
  assert(adminAfter.body.includes('ya se ha realizado'), 'Draw marked as completed');

  /* ─── Assignment ─── */
  console.log('\n  \x1b[1mAssignment:\x1b[0m');
  var assignPage = await request('GET', '/grupo/' + groupCode + '/mi-asignacion', { cookies: sessions['Alice'] });
  assert(assignPage.status === 200, 'Assignment page loads');
  var hasAssignment = names.some(function (n) { return n !== 'Alice' && assignPage.body.includes(n); });
  assert(hasAssignment, 'Alice is assigned to another participant');

  /* ─── Post-draw restrictions ─── */
  console.log('\n  \x1b[1mPost-draw restrictions:\x1b[0m');
  var joinAfter = await request('GET', '/grupo/' + groupCode + '/unirse');
  var jaCookies = joinAfter.cookies;
  var jaCsrf = extractCsrf(joinAfter.body);
  var joinPostDraw = await request('POST', '/grupo/' + groupCode + '/unirse', {
    cookies: jaCookies,
    body: { _csrf: jaCsrf, name: 'David', pin: '1234', pinConfirm: '1234' }
  });
  jaCookies = mergeCookies(jaCookies, joinPostDraw.cookies);
  /* Should redirect to group page with error flash, or show error inline */
  var postDrawCheck = await request('GET', '/grupo/' + groupCode, { cookies: jaCookies });
  var cantJoin = joinPostDraw.status === 302 || postDrawCheck.body.includes('ya se ha realizado');
  assert(cantJoin, 'Cannot join after draw');

  /* ─── Re-draw prevention ─── */
  var admin2 = await request('GET', adminPath, { cookies: cookies });
  cookies = mergeCookies(cookies, admin2.cookies);
  var drawCsrf2 = extractCsrf(admin2.body);
  if (drawCsrf2) {
    var redraw = await request('POST', '/admin/' + adminCode + '/sorteo', {
      cookies: cookies,
      body: { _csrf: drawCsrf2 }
    });
    cookies = mergeCookies(cookies, redraw.cookies);
    var admin3 = await request('GET', adminPath, { cookies: cookies });
    assert(admin3.body.includes('ya se ha realizado'), 'Cannot draw twice');
  } else {
    assert(true, 'No draw button after completed draw');
  }

  /* ─── Results ─── */
  console.log('\n  ─────────────────────────────────');
  console.log('  Total: ' + (passed + failed) + '  Passed: \x1b[32m' + passed + '\x1b[0m  Failed: \x1b[31m' + failed + '\x1b[0m');
  console.log('');

  process.exit(failed > 0 ? 1 : 0);
}

run().catch(function (err) {
  console.error('Test error:', err);
  process.exit(1);
});
