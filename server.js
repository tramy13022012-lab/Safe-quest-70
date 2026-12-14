const path = require('path');
const fs = require('fs');
const express = require('express');
const cookieParser = require('cookie-parser');
const helmet = require('helmet');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const Database = require('better-sqlite3');
const ExcelJS = require('exceljs');

const app = express();
const PORT = Number(process.env.PORT || 8787);
const JWT_SECRET = process.env.SAFEQUEST_JWT_SECRET || 'doi-bi-mat-SAFEQUEST-nay-truoc-khi-chay-san-xuat';
const SESSION_DAYS = 7;

app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: '2mb' }));
app.use(cookieParser());

const dataDir = process.env.SAFEQUEST_DATA_DIR || path.join(__dirname, 'data');
fs.mkdirSync(dataDir, { recursive: true });
const db = new Database(path.join(dataDir, 'safe-quest.sqlite'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    display_name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('player','teacher','admin')) DEFAULT 'player',
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS stage_attempts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    stage_number INTEGER NOT NULL,
    score INTEGER NOT NULL,
    passed INTEGER NOT NULL,
    duration_ms INTEGER NOT NULL DEFAULT 0,
    answers_json TEXT NOT NULL,
    stats_json TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_attempts_user ON stage_attempts(user_id);
  CREATE INDEX IF NOT EXISTS idx_attempts_stage ON stage_attempts(stage_number);
  CREATE INDEX IF NOT EXISTS idx_attempts_created ON stage_attempts(created_at);

  CREATE TABLE IF NOT EXISTS user_progress (
    user_id INTEGER PRIMARY KEY,
    state_json TEXT NOT NULL,
    updated_at INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  );
`);

/* Nâng cấp DB cũ: thêm cột lớp (không phá dữ liệu đang có) */
try { db.exec("ALTER TABLE users ADD COLUMN class_name TEXT NOT NULL DEFAULT ''"); } catch (_) { /* đã có cột */ }

function seedAdmin() {
  const count = db.prepare('SELECT COUNT(*) AS n FROM users').get().n;
  if (count) return;
  const username = process.env.SAFEQUEST_ADMIN_USER || 'admin';
  const password = process.env.SAFEQUEST_ADMIN_PASSWORD || 'Admin@123';
  db.prepare(`INSERT INTO users(username, display_name, password_hash, role)
              VALUES (?, ?, ?, 'admin')`).run(username, 'Quản trị viên', bcrypt.hashSync(password, 12));
  console.log(`Đã tạo tài khoản admin '${username}'. Hãy đổi mật khẩu sau khi đăng nhập.`);
}
seedAdmin();

const USERNAME_RE = /^[a-zA-Z0-9._-]{3,30}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function passwordProblem(password) {
  if (typeof password !== 'string' || password.length < 8) return 'Mật khẩu phải có ít nhất 8 ký tự.';
  if (password.length > 100) return 'Mật khẩu quá dài.';
  if (!/[A-Za-zÀ-ỹ]/.test(password)) return 'Mật khẩu phải có ít nhất 1 chữ cái.';
  if (!/[0-9]/.test(password)) return 'Mật khẩu phải có ít nhất 1 chữ số.';
  return '';
}

function authRequired(req, res, next) {
  const token = req.cookies && req.cookies.safequest_token;
  if (!token) return res.status(401).json({ error: 'Chưa đăng nhập' });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch (_) {
    res.status(401).json({ error: 'Phiên đăng nhập đã hết hạn' });
  }
}

function roleRequired(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) return res.status(403).json({ error: 'Không có quyền truy cập' });
    next();
  };
}

function pageUser(req) {
  const token = req.cookies && req.cookies.safequest_token;
  if (!token) return null;
  try { return jwt.verify(token, JWT_SECRET); } catch (_) { return null; }
}

function issueSession(res, user) {
  const token = jwt.sign(
    { id: user.id, username: user.username, displayName: user.display_name, role: user.role },
    JWT_SECRET,
    { expiresIn: SESSION_DAYS + 'd' }
  );
  res.cookie('safequest_token', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: SESSION_DAYS * 24 * 60 * 60 * 1000
  });
}

/* ================= ĐĂNG KÝ / ĐĂNG NHẬP ================= */
const loginFails = new Map();
function failKey(req, username) {
  return String(req.ip || req.socket.remoteAddress || '') + '|' + String(username || '').toLowerCase();
}
function tooManyFails(req, username) {
  const rec = loginFails.get(failKey(req, username));
  if (!rec) return false;
  if (Date.now() - rec.first > 10 * 60 * 1000) { loginFails.delete(failKey(req, username)); return false; }
  return rec.count >= 10;
}
function noteFail(req, username) {
  const key = failKey(req, username);
  const rec = loginFails.get(key);
  if (!rec || Date.now() - rec.first > 10 * 60 * 1000) loginFails.set(key, { count: 1, first: Date.now() });
  else rec.count += 1;
}

app.post('/api/auth/register', (req, res) => {
  const body = req.body || {};
  const fullName = String(body.fullName || '').trim();
  const username = String(body.username || '').trim();
  const password = String(body.password || '');
  const confirmPassword = String(body.confirmPassword || req.body.confirm || '');
  const className = String(body.className || '').trim().slice(0, 50);

  if (!fullName) return res.status(400).json({ error: 'Vui lòng nhập họ và tên.' });
  if (fullName.length > 100) return res.status(400).json({ error: 'Họ và tên quá dài (tối đa 100 ký tự).' });
  if (!username) return res.status(400).json({ error: 'Vui lòng nhập tên đăng nhập.' });
  if (!USERNAME_RE.test(username) && !EMAIL_RE.test(username)) {
    return res.status(400).json({ error: 'Tên đăng nhập chỉ gồm chữ, số, dấu chấm, gạch dưới hoặc gạch ngang (3-30 ký tự).' });
  }
  const pProblem = passwordProblem(password);
  if (pProblem) return res.status(400).json({ error: pProblem });
  if (password !== confirmPassword) return res.status(400).json({ error: 'Mật khẩu xác nhận không khớp. Vui lòng nhập lại.' });

  const exists = db.prepare('SELECT id FROM users WHERE username = ? COLLATE NOCASE').get(username);
  if (exists) return res.status(409).json({ error: 'Tên đăng nhập đã được sử dụng. Vui lòng chọn tên khác.' });

  try {
    const result = db.prepare(`INSERT INTO users(username, display_name, password_hash, role, class_name)
                               VALUES (?, ?, ?, 'player', ?)`)
      .run(username, fullName, bcrypt.hashSync(password, 12), className);
    res.status(201).json({
      ok: true,
      message: 'Chúc mừng! Tài khoản của bạn đã được tạo thành công. Hãy đăng nhập để bắt đầu hành trình SAFE QUEST 70.',
      user: { id: result.lastInsertRowid, username, displayName: fullName, className, role: 'player' }
    });
  } catch (e) {
    res.status(409).json({ error: 'Tên đăng nhập đã được sử dụng. Vui lòng chọn tên khác.' });
  }
});

app.post('/api/auth/register-check', (req, res) => {
  const username = String((req.body || {}).username || '').trim();
  if (!username) return res.status(400).json({ error: 'Vui lòng nhập tên đăng nhập.' });
  const exists = db.prepare('SELECT id FROM users WHERE username = ? COLLATE NOCASE').get(username);
  res.json({ available: !exists });
});

app.all('/api/auth/login', (req, res) => {
  const src = req.body || {};
  const username = String(src.username || req.query.username || '').trim();
  const password = String(src.password || req.query.password || '');
  if (!username || !password) return res.status(400).json({ error: 'Nhập tên đăng nhập và mật khẩu' });
  if (tooManyFails(req, username)) {
    return res.status(429).json({ error: 'Bạn đã thử quá nhiều lần. Vui lòng chờ 10 phút rồi thử lại.' });
  }
  const user = db.prepare('SELECT * FROM users WHERE username = ? COLLATE NOCASE AND active = 1').get(username);
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    noteFail(req, username);
    return res.status(401).json({ error: 'Tên đăng nhập hoặc mật khẩu không chính xác. Vui lòng kiểm tra lại.' });
  }
  loginFails.delete(failKey(req, username));
  issueSession(res, user);
  res.json({ user: { id: user.id, username: user.username, displayName: user.display_name, className: user.class_name || '', role: user.role } });
});

app.post('/api/auth/logout', (_req, res) => {
  res.clearCookie('safequest_token');
  res.json({ ok: true });
});

app.get('/api/me', authRequired, (req, res) => {
  const user = db.prepare('SELECT id, username, display_name, class_name, role, active FROM users WHERE id = ? AND active = 1').get(req.user.id);
  if (!user) return res.status(401).json({ error: 'Tài khoản không khả dụng' });
  res.json({ user: { id: user.id, username: user.username, displayName: user.display_name, className: user.class_name || '', role: user.role } });
});

/* ================= TIẾN TRÌNH RIÊNG TỪNG TÀI KHOẢN ================= */
app.get('/api/progress', authRequired, (req, res) => {
  const row = db.prepare('SELECT state_json, updated_at FROM user_progress WHERE user_id = ?').get(req.user.id);
  if (!row) return res.json({ progress: null });
  try {
    res.json({ progress: { state: JSON.parse(row.state_json), updatedAt: row.updated_at } });
  } catch (_) {
    res.json({ progress: null });
  }
});

app.put('/api/progress', authRequired, (req, res) => {
  const body = req.body || {};
  const state = body.state;
  if (!state || typeof state !== 'object' || Array.isArray(state)) {
    return res.status(400).json({ error: 'Dữ liệu tiến trình không hợp lệ' });
  }
  const updatedAt = Math.max(0, Number(body.updatedAt) || Date.now());
  const json = JSON.stringify(state);
  if (json.length > 1024 * 1024) return res.status(413).json({ error: 'Tiến trình quá lớn' });
  db.prepare(`INSERT INTO user_progress(user_id, state_json, updated_at) VALUES (?, ?, ?)
              ON CONFLICT(user_id) DO UPDATE SET state_json = excluded.state_json, updated_at = excluded.updated_at`)
    .run(req.user.id, json, updatedAt);
  res.json({ ok: true, updatedAt });
});

app.post('/api/results/attempt', authRequired, (req, res) => {
  const b = req.body || {};
  const stageNumber = Number(b.stage);
  const score = Number(b.score);
  if (!Number.isInteger(stageNumber) || stageNumber < 1 || stageNumber > 70 || !Number.isFinite(score)) {
    return res.status(400).json({ error: 'Dữ liệu kết quả không hợp lệ' });
  }
  const answers = Array.isArray(b.answers) ? b.answers : [];
  const durationMs = Math.max(0, Number(b.durationMs) || 0);
  const passed = score >= 40 ? 1 : 0;
  const result = db.prepare(`INSERT INTO stage_attempts
    (user_id, stage_number, score, passed, duration_ms, answers_json, stats_json)
    VALUES (?, ?, ?, ?, ?, ?, ?)`).run(req.user.id, stageNumber, score, passed, durationMs, JSON.stringify(answers), JSON.stringify(b.stats || {}));
  res.status(201).json({ ok: true, id: result.lastInsertRowid });
});

app.get('/api/results/mine', authRequired, (req, res) => {
  const rows = db.prepare(`SELECT id, stage_number, score, passed, duration_ms, answers_json, created_at
                           FROM stage_attempts WHERE user_id = ? ORDER BY created_at DESC LIMIT 500`).all(req.user.id);
  res.json({ attempts: rows.map(r => ({ ...r, stageNumber: r.stage_number, durationMs: r.duration_ms, createdAt: r.created_at, answers: JSON.parse(r.answers_json) })) });
});

/* ================= QUẢN TRỊ ================= */
app.get('/api/admin/users', authRequired, roleRequired('admin', 'teacher'), (req, res) => {
  const rows = db.prepare(`SELECT id, username, display_name, class_name, role, active, created_at
                           FROM users ORDER BY role DESC, display_name COLLATE NOCASE`).all();
  res.json({ users: rows.map(r => ({ id: r.id, username: r.username, displayName: r.display_name, className: r.class_name || '', role: r.role, active: !!r.active, createdAt: r.created_at, passwordPlain: null })) });
});

app.post('/api/admin/users', authRequired, roleRequired('admin'), (req, res) => {
  const username = String(req.body.username || '').trim();
  const displayName = String(req.body.displayName || '').trim();
  const className = String(req.body.className || '').trim().slice(0, 50);
  const password = String(req.body.password || '');
  const role = ['player', 'teacher', 'admin'].includes(req.body.role) ? req.body.role : 'player';
  if (!username || !displayName || password.length < 6) return res.status(400).json({ error: 'Tên, họ tên và mật khẩu tối thiểu 6 ký tự' });
  try {
    const result = db.prepare(`INSERT INTO users(username, display_name, password_hash, role, class_name)
                               VALUES (?, ?, ?, ?, ?)`).run(username, displayName, bcrypt.hashSync(password, 12), role, className);
    res.status(201).json({ ok: true, id: result.lastInsertRowid, username, displayName, className, role });
  } catch (e) {
    res.status(409).json({ error: 'Tên đăng nhập đã tồn tại' });
  }
});

app.patch('/api/admin/users/:id', authRequired, roleRequired('admin'), (req, res) => {
  const id = Number(req.params.id);
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (!user) return res.status(404).json({ error: 'Không tìm thấy tài khoản' });
  const displayName = req.body.displayName == null ? user.display_name : String(req.body.displayName).trim();
  const className = req.body.className == null ? user.class_name : String(req.body.className).trim().slice(0, 50);
  const role = req.body.role == null ? user.role : req.body.role;
  const active = req.body.active == null ? user.active : (req.body.active ? 1 : 0);
  if (!['player', 'teacher', 'admin'].includes(role) || !displayName) return res.status(400).json({ error: 'Dữ liệu không hợp lệ' });
  if (req.body.password) {
    if (String(req.body.password).length < 6) return res.status(400).json({ error: 'Mật khẩu tối thiểu 6 ký tự' });
    db.prepare(`UPDATE users SET display_name=?, class_name=?, role=?, active=?, password_hash=?, updated_at=CURRENT_TIMESTAMP WHERE id=?`)
      .run(displayName, className || '', role, active, bcrypt.hashSync(String(req.body.password), 12), id);
  } else {
    db.prepare(`UPDATE users SET display_name=?, class_name=?, role=?, active=?, updated_at=CURRENT_TIMESTAMP WHERE id=?`)
      .run(displayName, className || '', role, active, id);
  }
  res.json({ ok: true });
});

app.delete('/api/admin/users/:id', authRequired, roleRequired('admin'), (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Mã tài khoản không hợp lệ' });
  const user = db.prepare('SELECT id, username, role FROM users WHERE id = ?').get(id);
  if (!user) return res.status(404).json({ error: 'Không tìm thấy tài khoản' });
  if (user.id === Number(req.user.id)) {
    return res.status(400).json({ error: 'Bạn không thể xóa tài khoản đang đăng nhập.' });
  }
  if (user.role !== 'player') {
    return res.status(400).json({ error: 'Chỉ có thể xóa tài khoản người chơi.' });
  }
  try {
    const removeUser = db.transaction(() => {
      db.prepare('DELETE FROM user_progress WHERE user_id = ?').run(id);
      db.prepare('DELETE FROM stage_attempts WHERE user_id = ?').run(id);
      db.prepare('DELETE FROM users WHERE id = ?').run(id);
    });
    removeUser();
  } catch (e) {
    console.error('Delete user failed:', e);
    return res.status(500).json({ error: 'Không xóa được tài khoản. Vui lòng thử lại.' });
  }
  res.json({ ok: true, id, username: user.username });
});

app.delete('/api/admin/users/:id/attempts', authRequired, roleRequired('admin'), (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'ID không hợp lệ' });
  const user = db.prepare('SELECT id, username, role FROM users WHERE id = ?').get(id);
  if (!user) return res.status(404).json({ error: 'Không tìm thấy tài khoản' });
  if (user.id === Number(req.user.id)) return res.status(400).json({ error: 'Bạn không thể xóa kết quả của chính mình.' });
  if (user.role !== 'player') return res.status(400).json({ error: 'Chỉ tài khoản người chơi mới có kết quả để xóa.' });
  db.prepare('DELETE FROM stage_attempts WHERE user_id = ?').run(id);
  res.json({ ok: true, id, username: user.username });
});

app.delete('/api/admin/results/:id', authRequired, roleRequired('admin'), (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'ID không hợp lệ' });
  const del = db.prepare('DELETE FROM stage_attempts WHERE id = ?').run(id);
  if (del.changes === 0) return res.status(404).json({ error: 'Không tìm thấy lượt chơi' });
  res.json({ ok: true, id });
});

app.get('/api/admin/results', authRequired, roleRequired('admin', 'teacher'), (req, res) => {
  const rows = db.prepare(`SELECT a.id, u.username, u.display_name, u.role,
                                   a.stage_number, a.score, a.passed, a.duration_ms,
                                   a.answers_json, a.created_at
                           FROM stage_attempts a JOIN users u ON u.id=a.user_id
                           ORDER BY a.created_at DESC LIMIT 10000`).all();
  res.json({ attempts: rows.map(r => ({ ...r, displayName: r.display_name, stageNumber: r.stage_number, durationMs: r.duration_ms, createdAt: r.created_at, answers: JSON.parse(r.answers_json) })) });
});

app.get('/api/admin/results.xlsx', authRequired, roleRequired('admin', 'teacher'), async (req, res) => {
  const rows = db.prepare(`SELECT a.id, u.username, u.display_name,
                                  a.stage_number, a.score, a.passed, a.duration_ms,
                                  a.answers_json, a.created_at
                           FROM stage_attempts a JOIN users u ON u.id=a.user_id
                           ORDER BY a.created_at DESC`).all();
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'SAFE QUEST 70';
  workbook.created = new Date();
  const sheet = workbook.addWorksheet('Kết quả chơi');
  sheet.columns = [
    { header: 'Mã lượt', key: 'id', width: 12 },
    { header: 'Tên đăng nhập', key: 'username', width: 18 },
    { header: 'Họ tên', key: 'displayName', width: 24 },
    { header: 'Số ải', key: 'stage', width: 10 },
    { header: 'Điểm', key: 'score', width: 10 },
    { header: 'Kết quả', key: 'result', width: 16 },
    { header: 'Thời gian (giây)', key: 'durationSeconds', width: 18 },
    { header: 'Xanh', key: 'green', width: 10 },
    { header: 'Vàng', key: 'yellow', width: 10 },
    { header: 'Cam', key: 'orange', width: 10 },
    { header: 'Đỏ', key: 'red', width: 10 },
    { header: 'Thời điểm', key: 'createdAt', width: 22 }
  ];
  sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B2250' } };
  sheet.views = [{ state: 'frozen', ySplit: 1 }];
  sheet.autoFilter = 'A1:L1';
  for (const r of rows) {
    const answers = JSON.parse(r.answers_json);
    const count = answers.reduce((acc, a) => { acc[a.rating] = (acc[a.rating] || 0) + 1; return acc; }, {});
    sheet.addRow({
      id: r.id, username: r.username, displayName: r.display_name, stage: r.stage_number,
      score: r.score, result: r.passed ? 'Vượt ải' : 'Chưa vượt', durationSeconds: Math.floor(r.duration_ms / 1000),
      green: count.green || 0, yellow: count.yellow || 0, orange: count.orange || 0, red: count.red || 0,
      createdAt: r.created_at
    });
  }
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename="Safe-Quest-70-Ket-qua.xlsx"');
  await workbook.xlsx.write(res);
  res.end();
});

/* ================= CHẶN TRUY CẬP FILE NỘI BỘ ================= */
const BLOCKED = /^\/(?:server\.js|package(?:-lock)?\.json|test-fixes\.js|safe-quest-70-deploy\.zip|netlify\.toml|README_SAFE_QUEST\.md|QA_REPORT\.md|TOM_TAT_COT_TRUYEN_70_AI\.md|data\/|node_modules\/|_tools\/|deploy\/|preview-stage1\/|netlify\/|\.netlify\/|\.kilo\/|__pycache__\/|_)/i;
app.use((req, res, next) => {
  if (BLOCKED.test(req.path) || /\.(?:py|bat|sqlite|sqlite-wal|sqlite-shm|zip|toml|log|tmp|md)$/i.test(req.path)) {
    return res.status(404).send('Not found');
  }
  next();
});

/* ================= TRANG ĐƯỢC BẢO VỆ ================= */
function guardPage(roles) {
  return (req, res, next) => {
    const user = pageUser(req);
    if (!user) return res.redirect('/login');
    if (roles && !roles.includes(user.role)) {
      return res.redirect(user.role === 'player' ? '/#home' : '/admin');
    }
    next();
  };
}

/* Trang chủ là trang công khai. Khách xem được khiên 3D và giới thiệu;
   chỉ các màn chơi mới yêu cầu đăng nhập (xử lý ở giao diện + API). */
app.get('/', (_req, res) => res.sendFile(path.join(__dirname, 'index.html')));
app.get('/index.html', (_req, res) => res.sendFile(path.join(__dirname, 'index.html')));
app.get('/admin', guardPage(['admin', 'teacher']), (_req, res) => res.sendFile(path.join(__dirname, 'admin.html')));
app.get('/admin.html', guardPage(['admin', 'teacher']), (_req, res) => res.sendFile(path.join(__dirname, 'admin.html')));
app.get('/login', (req, res) => {
  const user = pageUser(req);
  if (user) return res.redirect(user.role === 'player' ? '/#home' : '/admin');
  res.sendFile(path.join(__dirname, 'login.html'));
});
app.get('/register', (req, res) => {
  const user = pageUser(req);
  if (user) return res.redirect(user.role === 'player' ? '/#home' : '/admin');
  res.sendFile(path.join(__dirname, 'register.html'));
});

app.use(express.static(__dirname, { index: 'index.html', extensions: ['html'] }));

app.listen(PORT, '0.0.0.0', () => {
  console.log(`SAFE QUEST 70 đang chạy tại http://0.0.0.0:${PORT}`);
});
