const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const ExcelJS = require('exceljs');

let passed = 0;
let failed = 0;

function check(name, condition, detail) {
  if (condition) {
    passed++;
    console.log(`  PASS  ${name}`);
  } else {
    failed++;
    console.log(`  FAIL  ${name}${detail ? ' -- ' + detail : ''}`);
  }
}

function parseBody(res) {
  try { return JSON.parse(res.body); } catch (_) { return {}; }
}

function cookieFrom(res) {
  const raw = res.headers['Set-Cookie'] || res.headers['set-cookie'] || '';
  return raw.split(';')[0];
}

function ev(method, body, cookie, query) {
  return {
    httpMethod: method,
    headers: cookie ? { cookie } : {},
    body: body ? JSON.stringify(body) : null,
    queryStringParameters: query || {},
    path: '/',
    rawUrl: 'http://localhost/'
  };
}

async function testNetlify() {
  console.log('== A. Netlify Functions (handlers dung luu tru ben vung) ==');
  const storeFile = path.join(os.tmpdir(), `safequest-netlify-test-${Date.now()}.json`);
  process.env.SAFEQUEST_NETLIFY_STORE_FILE = storeFile;
  process.env.SAFEQUEST_JWT_SECRET = 'test-secret-netlify';
  delete process.env.NETLIFY_BLOBS_CONTEXT;
  delete globalThis.netlifyBlobsContext;
  const fn = name => require(path.join(__dirname, 'netlify', 'functions', name)).handler;
  const authLogin = fn('auth-login.js');
  const authSession = fn('auth-session.js');
  const authMe = fn('auth-me.js');
  const adminUsers = fn('admin-users.js');
  const resultsAttempt = fn('results-attempt.js');
  const resultsMine = fn('results-mine.js');
  const adminResults = fn('admin-results.js');
  const adminXlsx = fn('admin-results-xlsx.js');

  const adminLogin = await authLogin(ev('POST', { username: 'admin', password: 'Admin@123' }));
  check('A1 admin dang nhap duoc', adminLogin.statusCode === 200, `status=${adminLogin.statusCode} body=${adminLogin.body}`);
  const cookieAdmin = cookieFrom(adminLogin);

  const created = await adminUsers(ev('POST', { username: 'hs_test1', displayName: 'Hoc Sinh Test 1', password: 'Matkhau123', role: 'player' }, cookieAdmin));
  const createdBody = parseBody(created);
  check('A2 admin tao tai khoan moi -> 201 + tra username/password', created.statusCode === 201 && createdBody.username === 'hs_test1' && createdBody.password === 'Matkhau123', `status=${created.statusCode} body=${created.body}`);

  const list = await adminUsers(ev('GET', null, cookieAdmin));
  const listed = parseBody(list).users || [];
  check('A3 tai khoan moi con trong danh sach o request sau (da luu ben vung)', listed.some(u => u.username === 'hs_test1' && u.displayName === 'Hoc Sinh Test 1'), JSON.stringify(listed.map(u => u.username)));

  const userLogin = await authLogin(ev('POST', { username: 'hs_test1', password: 'Matkhau123' }));
  check('A4 tai khoan moi dang nhap duoc (bug 1)', userLogin.statusCode === 200, `status=${userLogin.statusCode} body=${userLogin.body}`);
  const cookieUser = cookieFrom(userLogin);

  const session = await authSession(ev('GET', null, cookieUser));
  check('A5 /api/me (auth-session) nhan user moi', session.statusCode === 200 && parseBody(session).user.username === 'hs_test1', `status=${session.statusCode} body=${session.body}`);
  const me = await authMe(ev('GET', null, cookieUser));
  check('A6 auth-me nhan user moi (khong con hardcode 2 user)', me.statusCode === 200 && parseBody(me).user.username === 'hs_test1', `status=${me.statusCode} body=${me.body}`);

  const saved = await resultsAttempt(ev('POST', { stage: 5, score: 60, durationMs: 123000, answers: [{ rating: 'green', score: 10 }, { rating: 'red', score: -10 }], stats: {} }, cookieUser));
  check('A7 luu diem qua results-attempt -> 201', saved.statusCode === 201, `status=${saved.statusCode} body=${saved.body}`);

  const mine = await resultsMine(ev('GET', null, cookieUser));
  const mineAttempts = parseBody(mine).attempts || [];
  check('A8 results-mine thay diem vua luu', mineAttempts.length >= 1 && mineAttempts[0].stageNumber === 5 && mineAttempts[0].score === 60, JSON.stringify(mineAttempts));

  const all = await adminResults(ev('GET', null, cookieAdmin));
  const allAttempts = parseBody(all).attempts || [];
  check('A9 admin-results (function khac) thay diem (bug 2)', allAttempts.some(a => a.username === 'hs_test1' && a.score === 60), JSON.stringify(allAttempts.map(a => a.username + ':' + a.score)));

  const xlsx = await adminXlsx(ev('GET', null, cookieAdmin));
  let xlsxOk = false;
  let xlsxDetail = `status=${xlsx.statusCode}`;
  if (xlsx.statusCode === 200) {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(Buffer.from(xlsx.body, 'base64'));
    const sheet = wb.getWorksheet('Kết quả chơi') || wb.worksheets[0];
    const row = sheet.getRow(2);
    xlsxDetail = `username=${row.getCell(2).value} score=${row.getCell(5).value} rowCount=${sheet.rowCount}`;
    xlsxOk = sheet.rowCount >= 2 && row.getCell(2).value === 'hs_test1' && Number(row.getCell(5).value) === 60;
  }
  check('A10 file Excel co dong diem cua user (bug 2)', xlsxOk, xlsxDetail);

  const newId = createdBody.id;
  const locked = await adminUsers(ev('PATCH', { id: newId, active: false }, cookieAdmin));
  const lockedLogin = await authLogin(ev('POST', { username: 'hs_test1', password: 'Matkhau123' }));
  check('A11 PATCH khoa tai khoan -> dang nhap bi chan 401', locked.statusCode === 200 && lockedLogin.statusCode === 401, `patch=${locked.statusCode} login=${lockedLogin.statusCode}`);
  await adminUsers(ev('PATCH', { id: newId, active: true }, cookieAdmin));

  const needle = path.join('netlify', 'functions');
  Object.keys(require.cache).filter(k => k.includes(needle)).forEach(k => delete require.cache[k]);
  const freshLogin = require(path.join(__dirname, 'netlify', 'functions', 'auth-login.js')).handler;
  const coldLogin = await freshLogin(ev('POST', { username: 'hs_test1', password: 'Matkhau123' }));
  check('A12 user van dang nhap duoc sau "cold start" (xoa require cache)', coldLogin.statusCode === 200, `status=${coldLogin.statusCode} body=${coldLogin.body}`);

  try { fs.unlinkSync(storeFile); } catch (_) {}
}

async function testExpress() {
  console.log('== B. Express server.js end-to-end ==');
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'safequest-express-'));
  const port = 18787;
  const base = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, ['server.js'], {
    cwd: __dirname,
    env: { ...process.env, PORT: String(port), SAFEQUEST_DATA_DIR: dataDir, SAFEQUEST_JWT_SECRET: 'test-secret-express', SAFEQUEST_ADMIN_PASSWORD: 'Admin@123', NODE_ENV: 'test' },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let serverLog = '';
  child.stdout.on('data', d => { serverLog += d; });
  child.stderr.on('data', d => { serverLog += d; });

  async function api(method, p, body, cookie) {
    const res = await fetch(base + p, {
      method,
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) },
      body: body ? JSON.stringify(body) : undefined
    });
    const setCookies = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
    return { res, setCookies };
  }
  function cookieOf(setCookies) {
    const found = setCookies.find(c => c.startsWith('safequest_token='));
    return found ? found.split(';')[0] : '';
  }

  try {
    let ready = false;
    for (let i = 0; i < 60; i++) {
      try {
        const r = await fetch(base + '/api/me');
        if (r.status === 401) { ready = true; break; }
      } catch (_) {}
      await new Promise(r => setTimeout(r, 250));
    }
    check('B0 server Express khoi dong', ready, serverLog.slice(-500));
    if (!ready) return;

    const adminLogin = await api('POST', '/api/auth/login', { username: 'admin', password: 'Admin@123' });
    check('B1 admin dang nhap POST JSON (contract frontend moi)', adminLogin.res.status === 200, `status=${adminLogin.res.status}`);
    const cookieAdmin = cookieOf(adminLogin.setCookies);

    const created = await api('POST', '/api/admin/users', { username: 'hs_express1', displayName: 'Hoc Sinh Express', password: 'Matkhau456', role: 'player' }, cookieAdmin);
    const createdBody = await created.res.json();
    check('B2 tao user -> 201 + tra username/displayName/password', created.res.status === 201 && createdBody.username === 'hs_express1' && createdBody.displayName === 'Hoc Sinh Express' && createdBody.password === 'Matkhau456', JSON.stringify(createdBody));

    const listRes = await api('GET', '/api/admin/users', null, cookieAdmin);
    const listed = (await listRes.res.json()).users || [];
    const found = listed.find(u => u.username === 'hs_express1');
    check('B3 danh sach user co displayName camelCase', !!found && found.displayName === 'Hoc Sinh Express' && found.active === true, JSON.stringify(listed));

    const userLogin = await api('POST', '/api/auth/login', { username: 'hs_express1', password: 'Matkhau456' });
    check('B4 tai khoan moi dang nhap duoc (bug 1)', userLogin.res.status === 200, `status=${userLogin.res.status}`);
    const cookieUser = cookieOf(userLogin.setCookies);

    const meRes = await api('GET', '/api/me', null, cookieUser);
    const meBody = await meRes.res.json();
    check('B5 /api/me nhan user moi', meRes.res.status === 200 && meBody.user.username === 'hs_express1', JSON.stringify(meBody));

    const saved = await api('POST', '/api/results/attempt', { stage: 7, score: 55, durationMs: 60000, answers: [{ rating: 'green' }, { rating: 'yellow' }, { rating: 'orange' }, { rating: 'red' }] }, cookieUser);
    check('B6 luu diem -> 201', saved.res.status === 201, `status=${saved.res.status}`);

    const mineRes = await api('GET', '/api/results/mine', null, cookieUser);
    const mine = (await mineRes.res.json()).attempts || [];
    check('B7 results-mine thay diem', mine.length >= 1 && mine[0].stageNumber === 7 && mine[0].score === 55, JSON.stringify(mine.map(a => a.stageNumber + ':' + a.score)));

    const allRes = await api('GET', '/api/admin/results', null, cookieAdmin);
    const all = (await allRes.res.json()).attempts || [];
    check('B8 admin-results thay diem cua user moi', all.some(a => a.username === 'hs_express1' && a.displayName === 'Hoc Sinh Express'), JSON.stringify(all.map(a => a.username)));

    const xlsxRes = await api('GET', '/api/admin/results.xlsx', null, cookieAdmin);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(Buffer.from(await xlsxRes.res.arrayBuffer()));
    const sheet = wb.getWorksheet('Kết quả chơi') || wb.worksheets[0];
    const row = sheet.getRow(2);
    check('B9 file Excel co dong diem cua user (bug 2)', xlsxRes.res.status === 200 && sheet.rowCount >= 2 && row.getCell(2).value === 'hs_express1' && Number(row.getCell(5).value) === 55, `status=${xlsxRes.res.status} username=${row.getCell(2).value} score=${row.getCell(5).value} rowCount=${sheet.rowCount}`);
  } finally {
    child.kill();
    await Promise.race([
      new Promise(r => child.once('exit', r)),
      new Promise(r => setTimeout(r, 3000))
    ]);
    try { fs.rmSync(dataDir, { recursive: true, force: true }); } catch (_) {}
  }
}

(async () => {
  try {
    await testNetlify();
  } catch (e) {
    failed++;
    console.log('  FAIL  Netlify test gap loi: ' + e.stack);
  }
  try {
    await testExpress();
  } catch (e) {
    failed++;
    console.log('  FAIL  Express test gap loi: ' + e.stack);
  }
  console.log(`\nTong ket: ${passed} PASS, ${failed} FAIL`);
  process.exit(failed ? 1 : 0);
})();
