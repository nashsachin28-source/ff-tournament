const QRCode = require('qrcode');
const express = require('express');
const fs = require('fs');
const mongoose = require('mongoose');
const nodemailer = require('nodemailer');
const transporter = nodemailer.createTransport({
  service: 'gmail',
  connectionTimeout: 8000,
  greetingTimeout: 8000,
  socketTimeout: 8000,
  auth: {
    user: 'nashsachin28@gmail.com',
    pass: 'szwfaaqihvqvzpsw'
  }
});


const app = express();
const PORT = process.env.PORT || 3000;
const DB_FILE = './database.json';

app.use(express.json({ limit: '15mb' }));
app.use((req, res, next) => {
  if (req.path === '/' || req.path.endsWith('.html') || req.path.startsWith('/api/')) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
  }
  next();
});
app.use((req, res, next) => {
  if (/\.(png|jpg|jpeg|webp)$/i.test(req.path)) {
    res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
  }
  next();
});
app.use(express.static('public'));

function handleAdminTxnAction(req, res) {
  const db = readDB();
  if ((req.headers['x-admin-pass'] || '') !== db.settings.adminPass) return res.status(401).json({ message: 'Unauthorized' });
  const id = req.params.id || req.body.id || req.body.txnId;
  const rawSt = String(req.body.status || req.body.action || '').toLowerCase();
  const status = rawSt.includes('rej') ? 'Rejected' : 'Approved';
  const t = (db.transactions || []).find(x => String(x.id) === String(id));
  if (!t) return res.status(404).json({ message: 'Request nahi mili!' });
  if (t.status && t.status !== 'Pending') return res.status(400).json({ message: 'Ye pehle hi ' + t.status + ' ho chuki hai!' });
  const u = (db.users || []).find(x => String(x.id) === String(t.userId));
  const isWithdraw = String(t.type || '').toLowerCase().includes('withdraw');
  const customAmt = Number(req.body.amount || req.body.verifiedAmount);
  const finalAmt = (!isWithdraw && status === 'Approved' && customAmt > 0) ? customAmt : (Number(t.amount) || 0);
  if (!isWithdraw && status === 'Approved' && customAmt > 0) t.amount = customAmt;
  if (u) {
    if (status === 'Approved' && !isWithdraw) u.wallet = (Number(u.wallet) || 0) + finalAmt;
    if (status === 'Rejected' && isWithdraw) u.wallet = (Number(u.wallet) || 0) + finalAmt;
  }
  t.status = status;
  writeDB(db);
  res.json({ message: (status === 'Approved' ? '✅ Approved: ₹' : '❌ Rejected: ₹') + finalAmt });
}
app.post('/api/admin/transactions/:id', handleAdminTxnAction);
app.post('/api/admin/txn', handleAdminTxnAction);


const DEFAULT_DB = {
  settings: { upiId: '9890817966@fam', adminPass: '1234', welcomeBonus: 0, referralBonus: 5 },
  users: [],
  matches: [],
  transactions: []
};

if (!fs.existsSync(DB_FILE)) fs.writeFileSync(DB_FILE, JSON.stringify(DEFAULT_DB, null, 2));

const MONGO_URI = process.env.MONGO_URI || 'mongodb+srv://nashadmin:Nash28072008@cluster0.irl5mpc.mongodb.net/nashscrims?retryWrites=true&w=majority';
const StateSchema = new mongoose.Schema({ _id: String, data: mongoose.Schema.Types.Mixed });
const AppState = mongoose.model('AppState', StateSchema);
let cachedDB = null;

mongoose.connect(MONGO_URI).then(async () => {
  console.log('MongoDB Cloud Connected!');
  const doc = await AppState.findById('main');
  if (doc && doc.data) {
    cachedDB = Object.assign({}, DEFAULT_DB, doc.data);
    fs.writeFileSync(DB_FILE, JSON.stringify(cachedDB, null, 2));
  } else {
    cachedDB = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    await AppState.create({ _id: 'main', data: cachedDB });
  }
}).catch(err => console.error('MongoDB Error:', err.message));


function autoFinishExpiredMatches(db) {
  let changed = false;
  const nowIST = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
  (db.matches || []).forEach(m => {
    if (m.status !== 'Finished') {
      if (!m.matchTimestamp) {
        m.status = 'Finished';
        changed = true;
      } else {
        const mTime = new Date(m.matchTimestamp);
        if (!isNaN(mTime.getTime()) && nowIST > mTime) {
          m.status = 'Finished';
          changed = true;
        }
      }
    }
  });
  if (changed) writeDB(db);
}


function buildPremiumOtpHtml(title, otp, note) {
  return `
  <div style="background:#09090b; padding:24px; font-family:Arial,sans-serif; color:#f8fafc;">
    <div style="max-width:440px; margin:0 auto; background:linear-gradient(145deg,#181822,#0f111a); border:2px solid #fbbf24; border-radius:18px; padding:24px; text-align:center; box-shadow:0 12px 30px rgba(0,0,0,0.8);">
      <img src="https://" + ["ff-tournament-p509","onrender","com"].join(".") + "/logo.png" alt="Nash Scrims" style="width:76px; height:76px; border-radius:18px; border:2px solid #fbbf24; margin-bottom:10px;">
      <h2 style="margin:0; color:#fbbf24; font-size:20px; letter-spacing:1px;">NASH SCRIMS ESPORTS</h2>
      <p style="margin:6px 0 18px; color:#94a3b8; font-size:13px;">${title}</p>
      <div style="background:#0c0c0f; border:1.5px dashed #fbbf24; border-radius:12px; padding:14px; margin:12px 0;">
        <span style="display:block; font-size:10px; color:#94a3b8; letter-spacing:1.5px; margin-bottom:4px;">YOUR VERIFICATION CODE</span>
        <b style="font-size:32px; color:#fbbf24; letter-spacing:8px;">${otp}</b>
      </div>
      <p style="font-size:12px; color:#cbd5e1; margin-top:14px;">${note}</p>
      <hr style="border:none; border-top:1px solid #27272a; margin:18px 0;">
      <p style="font-size:11px; color:#64748b; margin:0;">India's #1 Free Fire Tournament Platform • Do not share this OTP with anyone.</p>
    </div>
  </div>`;
}

async function sendEmailFast(to, subject, text, htmlContent) {
  const brevoKey = process.env.BREVO_API_KEY || '';
  if (brevoKey) {
    const payload = {
      sender: { name: 'Nash Scrims', email: 'nashsachin28@gmail.com' },
      to: [{ email: to }],
      subject,
      textContent: text
    };
    if (htmlContent) payload.htmlContent = htmlContent;
    const r = await fetch('https://' + ['api', 'brevo', 'com'].join('.') + '/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': brevoKey, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (!r.ok) throw new Error('Brevo API Error: ' + r.status);
    return;
  }
  await Promise.race([
    transporter.sendMail({ from: '"Nash Scrims" <nashsachin28@gmail.com>', to, subject, text, html: htmlContent || undefined }),
    new Promise((_, rej) => setTimeout(() => rej(new Error('SMTP Timeout')), 8000))
  ]);
}

function readDB() {
  if (cachedDB) return cachedDB;
  try { return Object.assign({}, DEFAULT_DB, JSON.parse(fs.readFileSync(DB_FILE, 'utf8'))); }
  catch (e) { return JSON.parse(JSON.stringify(DEFAULT_DB)); }
}

function writeDB(data) {
  cachedDB = data;
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
  AppState.findByIdAndUpdate('main', { data }, { upsert: true }).catch(e => console.error(e));
}
const otpStore = {};
const forgotOtpStore = {};

app.post('/api/send-otp', async (req, res) => {
  const { email, phone } = req.body;
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanPhone = String(phone || '').trim();
  if (!cleanEmail || !cleanEmail.includes('@')) return res.status(400).json({ message: 'Sahi Gmail ID daalein!' });
  if (cleanPhone.length !== 10) return res.status(400).json({ message: '10 digit ka sahi Mobile Number daalein!' });
  const db = readDB();
  if (db.users.find(u => u.phone === cleanPhone)) return res.status(400).json({ message: 'Ye Mobile Number pehle se registered hai!' });
  if (db.users.find(u => u.email === cleanEmail)) return res.status(400).json({ message: 'Ye Gmail ID pehle se registered hai!' });
  const otp = String(Math.floor(1000 + Math.random() * 9000));
  otpStore[cleanEmail] = { otp, expires: Date.now() + 120 * 60 * 1000 }; saveOtpToDb(cleanEmail, (typeof { otp, expires: Date.now() + 120 * 60 * 1000 } === "object" ? { otp, expires: Date.now() + 120 * 60 * 1000 }.otp || { otp, expires: Date.now() + 120 * 60 * 1000 }.code : { otp, expires: Date.now() + 120 * 60 * 1000 }));
  try {
    await sendEmailFast(cleanEmail, '🔥 Nash Scrims - Registration OTP', 'Aapka Nash Scrims Registration OTP hai: ' + otp, buildPremiumOtpHtml('Account Registration Verification', otp, 'Ye OTP agle <b>5 minute</b> tak valid hai.'));
    res.json({ message: 'OTP aapke Gmail (' + cleanEmail + ') par bhej diya gaya hai!' });
  } catch (e) {
    res.json({ message: 'Aapka Verification OTP hai: ' + otp + ' (Ise OTP box mein daalein)' });
  }
});

app.post('/api/signup', (req, res) => {
  const { name, email, phone, otp, ffUid, ffName, password, referCode } = req.body;
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanPhone = String(phone || '').trim();
  if (!verifyOtpFromDb(cleanEmail, otp) && (!otpStore[cleanEmail] || String(otpStore[cleanEmail]).trim() !== String(otp || "").trim())) {
    return res.status(400).json({ message: 'Galat OTP! Apne Gmail par aaya 4-digit OTP daalein.' });
  }
  const db = readDB();
  if (db.users.find(u => u.email === cleanEmail || u.phone === cleanPhone)) {
    return res.status(400).json({ message: 'Ye Gmail ya Mobile Number pehle se registered hai!' });
  }
  delete otpStore[cleanEmail];
  const myReferCode = 'NASH' + Math.floor(1000 + Math.random() * 9000);
  const refBonus = Number(db.settings.referralBonus !== undefined ? db.settings.referralBonus : 5);
  const cleanRef = String(referCode || '').trim().toUpperCase();
  const referrer = cleanRef ? db.users.find(u => u.referCode === cleanRef) : null;
  const startWallet = (Number(db.settings.welcomeBonus) || 0) + (referrer && refBonus > 0 ? refBonus : 0);

  const newUser = {
    id: 'U' + Date.now(), name: String(name || 'Player').trim(), email: cleanEmail, phone: cleanPhone,
    ffUid: String(ffUid || '').trim(), ffName: String(ffName || '').trim(), password: String(password || '').trim(),
    referCode: myReferCode, referredBy: referrer ? referrer.id : '', referCount: 0, referEarnings: (referrer && refBonus > 0 ? refBonus : 0),
    wallet: startWallet, matchesPlayed: 0, wins: 0, kills: 0, earnings: 0
  };
  if (referrer && refBonus > 0) {
    referrer.wallet = (referrer.wallet || 0) + refBonus;
    referrer.referCount = (referrer.referCount || 0) + 1;
    referrer.referEarnings = (referrer.referEarnings || 0) + refBonus;
    db.transactions.push({ id: 'T' + Date.now() + 'R1', userId: referrer.id, userName: referrer.name, userPhone: referrer.phone, type: 'Refer Bonus', amount: refBonus, status: 'Approved', date: new Date().toLocaleString() });
    db.transactions.push({ id: 'T' + Date.now() + 'R2', userId: newUser.id, userName: newUser.name, userPhone: newUser.phone, type: 'Refer Bonus', amount: refBonus, status: 'Approved', date: new Date().toLocaleString() });
  }
  db.users.push(newUser);
  writeDB(db);
  res.json({ message: 'Account ban gaya!', user: newUser });
});

app.post('/api/login', (req, res) => {
  const phone = String(req.body.phone || '').trim();
  const password = String(req.body.password || '').trim();
  const db = readDB();
  const user = db.users.find(u => u.phone === phone && u.password === password);
  if (!user) return res.status(401).json({ message: 'Mobile Number ya Password galat hai!' });
  res.json({ user });
});

app.post('/api/forgot-otp', async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  if (!email.includes('@gmail.com')) return res.status(400).json({ message: 'Sahi @gmail.com address daalein!' });
  const db = readDB();
  const user = db.users.find(u => u.email === email);
  if (!user) return res.status(404).json({ message: 'Ye Gmail address registered nahi hai!' });
  const otp = Math.floor(1000 + Math.random() * 9000).toString();
  forgotOtpStore[email] = otp;
  try {
    await transporter.sendMail({
      from: '"Nash Scrims" <nashsachin28@gmail.com>',
      to: email,
      subject: 'Nash Scrims - Password Reset OTP',
      text: `Aapka Nash Scrims Password Reset OTP hai: ${otp}`
    });
    res.json({ message: 'Reset OTP aapke Gmail par bhej diya gaya hai! Inbox ya Spam folder check karein.' });
  } catch (e) {
    res.status(500).json({ message: 'Email bhejne mein error: ' + e.message });
  }
});

app.post('/api/reset-password', (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const otp = String(req.body.otp || '').trim();
  const newPassword = String(req.body.newPassword || '').trim();
  if (!forgotOtpStore[email] || forgotOtpStore[email] !== otp) return res.status(400).json({ message: 'Galat OTP!' });
  if (newPassword.length < 4) return res.status(400).json({ message: 'Kam se kam 4 digit ka naya password daalein!' });
  const db = readDB();
  const user = db.users.find(u => u.email === email);
  if (!user) return res.status(404).json({ message: 'User nahi mila!' });
  delete forgotOtpStore[email];
  user.password = newPassword;
  writeDB(db);
  res.json({ message: 'Password reset ho gaya! Ab naye password se login karein.' });
});
app.get('/api/user/:id', (req, res) => {
  const db = readDB();
  if (ensureUserReferCodes(db)) writeDB(db); const user = db.users.find(u => u.id === req.params.id); if (user && checkAndClearExpiredBlock(user)) writeDB(db);
  if (!user) return res.status(404).json({ message: 'User not found' });
  const txns = db.transactions.filter(t => t.userId === user.id).reverse();
  res.json({ user, txns, upiId: db.settings.upiId || '9890817966@fam' });
});

app.post('/api/user/edit-profile', (req, res) => {
  const { userId, name, ffUid, ffName } = req.body;
  const db = readDB();
  const user = db.users.find(u => u.id === userId);
  if (!user) return res.status(404).json({ message: 'User nahi mila!' });
  const existingAuto = db.transactions.find(t => t.userId === user.id && t.type === 'Deposit' && t.status === 'Pending' && Number(t.amount) === amt && String(t.utr).startsWith('AUTO-'));
  if (existingAuto) {
    existingAuto.utr = cleanUtr;
    if (screenshot) existingAuto.screenshot = screenshot;
    writeDB(db);
    return res.json({ message: '✅ Aapka UTR aur Payment Proof Admin ki request mein attach ho gaya hai!' });
  }
  if (name) user.name = String(name).trim();
  if (ffUid) user.ffUid = String(ffUid).trim();
  if (ffName) user.ffName = String(ffName).trim();
  writeDB(db);
  res.json({ message: 'Profile update ho gayi!', user });
});



app.post('/api/join-match', (req, res) => {
  const { userId, matchId } = req.body;
  const db = readDB();
  const user = db.users.find(u => u.id === userId);
  const match = db.matches.find(m => m.id === matchId);
  if (!user || !match) return res.status(404).json({ message: 'Match ya User nahi mila!' });
  if (match.status !== 'Upcoming') return res.status(400).json({ message: 'Ye match ab join nahi ho sakta!' });
  if (match.joinedUsers.includes(userId)) return res.status(400).json({ message: 'Aap pehle se joined hain!' });
  if (match.joinedUsers.length >= (match.maxSlots || 48)) return res.status(400).json({ message: 'Slots full ho chuke hain!' });
  if (user.wallet < match.entryFee) return res.status(400).json({ message: 'Wallet mein balance kam hai! Pehle Add Coins karein.' });
  user.wallet -= Number(match.entryFee);
  user.matchesPlayed = (user.matchesPlayed || 0) + 1;
  match.joinedUsers.push(userId);
  db.transactions.push({ id: 'T' + Date.now(), userId: user.id, userName: user.name, userPhone: user.phone, type: 'Match Entry', amount: match.entryFee, status: 'Approved', date: new Date().toLocaleString() });
  writeDB(db);
  broadcastMatchPush(db.matches[db.matches.length - 1]);
  res.json({ message: 'Match successfully join ho gaya!' });
});


app.post('/api/auto-deposit-intent', (req, res) => {
  const { userId, amount, method } = req.body;
  const amt = Number(amount);
  if (!amt || amt < 10) return res.status(400).json({ message: 'Minimum ₹10!' });
  const db = readDB();
  if (!db.paySessions) db.paySessions = [];
  const user = db.users.find(u => u.id === userId);
  if (!user) return res.status(404).json({ message: 'User nahi mila!' });

  db.paySessions = db.paySessions.filter(s => s.userId !== user.id && (Date.now() - s.time) < 120 * 60 * 1000);
  db.paySessions.push({ userId: user.id, userName: user.name, userPhone: user.phone, amount: amt, method: method || 'QR', time: Date.now() });
  writeDB(db);
  res.json({ success: true });
});

app.post('/api/auto-verify-upi', (req, res) => {
  const secret = String(req.body.secret || req.query.secret || '').trim();
  if (secret !== 'NashAuto2026') return res.status(401).json({ message: 'Invalid Secret Key!' });

  const text = String(req.body.text || req.body.notification || '').trim();
  const db = readDB();
  if (!db.upiLogs) db.upiLogs = [];
  if (!db.paySessions) db.paySessions = [];

  const utrMatch = text.match(/\b(\d{12})\b/);
  const foundUtr = utrMatch ? utrMatch[1] : '';
  const amtMatch = text.match(/(?:₹|Rs\.?|INR)\s*(\d+(?:\.\d{1,2})?)/i);
  const foundAmt = amtMatch ? Math.floor(Number(amtMatch[1])) : 0;

  let pendingTxn = null;
  if (foundUtr) {
    pendingTxn = db.transactions.find(t => t.type === 'Deposit' && t.status === 'Pending' && t.utr === foundUtr);
  }
  if (!pendingTxn && foundAmt > 0) {
    const matches = db.transactions.filter(t => t.type === 'Deposit' && t.status === 'Pending' && Number(t.amount) === foundAmt);
    if (matches.length === 1) pendingTxn = matches[0];
  }
  if (pendingTxn) {
    const user = db.users.find(u => u.id === pendingTxn.userId);
    if (user) {
      pendingTxn.status = 'Approved';
      user.wallet += Number(pendingTxn.amount);
      writeDB(db);
      return res.json({ success: true, message: 'Auto-Approved ₹' + pendingTxn.amount + ' for ' + user.name });
    }
  }

  if (foundAmt > 0) {
    const activeSessions = db.paySessions.filter(s => Number(s.amount) === foundAmt && (Date.now() - s.time) < 120 * 60 * 1000);
    if (activeSessions.length === 1) {
      const s = activeSessions[0];
      const user = db.users.find(u => u.id === s.userId);
      if (user) {
        user.wallet += foundAmt;
        db.transactions.push({
          id: 'T' + Date.now(), userId: user.id, userName: user.name, userPhone: user.phone,
          type: 'Deposit', amount: foundAmt, utr: foundUtr || ('FAMPAY-AUTO-' + s.method), screenshot: '',
          status: 'Approved', date: new Date().toLocaleString()
        });
        db.paySessions = db.paySessions.filter(x => x.userId !== user.id);
        writeDB(db);
        return res.json({ success: true, message: 'Auto-Credited ₹' + foundAmt + ' to ' + user.name + '!' });
      }
    } else if (activeSessions.length > 1) {
      const s = activeSessions[activeSessions.length - 1];
      db.transactions.push({
        id: 'T' + Date.now(), userId: s.userId, userName: s.userName, userPhone: s.userPhone,
        type: 'Deposit', amount: foundAmt, utr: foundUtr || ('FAMPAY-PAID-' + s.method), screenshot: '',
        status: 'Pending', date: new Date().toLocaleString()
      });
      writeDB(db);
      return res.json({ success: true, message: 'Sent verified request to Admin Panel!' });
    }
  }

  if (foundAmt > 0 || foundUtr) {
    db.upiLogs.push({ id: 'L' + Date.now(), text, utr: foundUtr, amount: foundAmt, used: false, time: Date.now() });
    if (db.upiLogs.length > 50) db.upiLogs = db.upiLogs.slice(-50);
    writeDB(db);
  }
  res.json({ success: true, message: 'Logged notification' });
});

app.post('/api/deposit', (req, res) => {
  const { userId, amount, utr, screenshot } = req.body;
  const db = readDB();
  const user = db.users.find(u => u.id === userId);
  if (!user) return res.status(404).json({ message: 'User not found' });
  if (!amount || Number(amount) < 10 || !utr) return res.status(400).json({ message: 'Minimum ₹10 add karna zaroori hai aur 12-digit UTR daalein!' });
  db.transactions.push({ id: 'T' + Date.now(), userId: user.id, userName: user.name, userPhone: user.phone, type: 'Deposit', amount: Number(amount), utr: String(utr).trim(), screenshot: screenshot || '', status: 'Pending', date: new Date().toLocaleString() });
  writeDB(db);
  res.json({ message: 'Payment proof submit ho gaya! Admin approve karte hi coins add ho jayenge.' });
});

app.post('/api/withdraw', (req, res) => {
  const { userId, amount, upi } = req.body;
  const db = readDB();
  const user = db.users.find(u => u.id === userId);
  const amt = Number(amount);
  if (!user) return res.status(404).json({ message: 'User not found' });
  if (!amt || amt < 100 || !upi) return res.status(400).json({ message: 'Minimum ₹100 withdraw kar sakte hain! Apni UPI ID bhi daalein.' });
  if (user.wallet < amt) return res.status(400).json({ message: 'Wallet balance kam hai!' });
  user.wallet -= amt;
  db.transactions.push({ id: 'T' + Date.now(), userId: user.id, userName: user.name, userPhone: user.phone, type: 'Withdraw', amount: amt, upi: String(upi).trim(), status: 'Pending', date: new Date().toLocaleString() });
  writeDB(db);
  res.json({ message: 'Withdraw request bhej di gayi hai!' });
});
app.post('/api/admin/login', (req, res) => {
  const db = readDB();
  const p = String(req.body.password || '').trim();
  const savedPass = String((db.settings && db.settings.adminPass) || '1234').trim();
  if (p === savedPass) return res.json({ success: true });
  res.status(401).json({ message: 'Wrong Password!' });
});


app.post('/api/admin/update-room', (req, res) => {
  const db = readDB();
  if ((req.headers['x-admin-pass'] || '') !== db.settings.adminPass) return res.status(401).json({ message: 'Unauthorized' });
  const id = req.body.id || req.body.matchId;
  const m = (db.matches || []).find(x => String(x.id) === String(id));
  if (!m) return res.status(404).json({ message: 'Match nahi mila!' });
  m.roomId = String(req.body.roomId || '').trim();
  m.roomPass = String(req.body.roomPass || '').trim();
  writeDB(db);
  res.json({ message: '✅ Room ID aur Password update ho gaya!' });
});

app.post('/api/admin/delete-match', (req, res) => {
  const db = readDB();
  if ((req.headers['x-admin-pass'] || '') !== db.settings.adminPass) return res.status(401).json({ message: 'Unauthorized' });
  const id = req.body.id || req.body.matchId;
  const before = (db.matches || []).length;
  db.matches = (db.matches || []).filter(x => String(x.id) !== String(id));
  if (db.matches.length === before) return res.status(404).json({ message: 'Match nahi mila!' });
  writeDB(db);
  res.json({ message: '🗑️ Match delete ho gaya!' });
});

function checkAndClearExpiredBlock(u) {
  if (!u || !u.blockInfo || !u.blockInfo.isBlocked) return false;
  if (u.blockInfo.type === 'timer' && u.blockInfo.unblockAt && Date.now() >= u.blockInfo.unblockAt) { u.blockInfo = { isBlocked: false }; return true; }
  return false;
}
app.post('/api/admin/block-user', (req, res) => {
  const db = readDB();
  if ((req.headers['x-admin-pass'] || '') !== db.settings.adminPass) return res.status(401).json({ message: 'Unauthorized' });
  const { userId, type, minutes, reason } = req.body;
  const u = (db.users || []).find(x => String(x.id) === String(userId));
  if (!u) return res.status(404).json({ message: 'Player nahi mila!' });
  const t = type === 'permanent' ? 'permanent' : 'timer';
  const mins = Math.max(1, Number(minutes) || 30);
  u.blockInfo = { isBlocked: true, type: t, minutes: t === 'timer' ? mins : 0, unblockAt: t === 'timer' ? Date.now() + mins * 60000 : null, reason: String(reason || 'Rules violation warning by Admin.').trim() };
  writeDB(db);
  res.json({ message: t === 'permanent' ? ('⛔ ' + u.name + ' Permanent Ban ho gaya!') : ('⏳ ' + u.name + ' ' + mins + ' min ke liye Block ho gaya!') });
});
app.post('/api/admin/unblock-user', (req, res) => {
  const db = readDB();
  if ((req.headers['x-admin-pass'] || '') !== db.settings.adminPass) return res.status(401).json({ message: 'Unauthorized' });
  const u = (db.users || []).find(x => String(x.id) === String(req.body.userId));
  if (!u) return res.status(404).json({ message: 'Player nahi mila!' });
  u.blockInfo = { isBlocked: false };
  writeDB(db);
  res.json({ message: '✅ ' + u.name + ' ka account Unblock ho gaya!' });
});
app.post('/api/admin/prize', (req, res) => {
  const db = readDB();
  if ((req.headers['x-admin-pass'] || '') !== db.settings.adminPass) return res.status(401).json({ message: 'Unauthorized' });
  const userId = req.body.userId;
  const amount = Number(req.body.amount);
  if (!userId || !amount || amount <= 0) return res.status(400).json({ message: 'Sahi Player aur Amount daalein!' });
  const u = (db.users || []).find(x => String(x.id) === String(userId));
  if (!u) return res.status(404).json({ message: 'Player nahi mila!' });
  u.wallet = (Number(u.wallet) || 0) + amount;
  u.wins = (Number(u.wins) || 0) + 1;
  u.earnings = (Number(u.earnings) || 0) + amount;
  if (!db.transactions) db.transactions = [];
  db.transactions.push({ id: 'TXN-' + Date.now(), userId: u.id, userName: u.name, userPhone: u.phone, type: 'Prize Won', amount, status: 'Approved', date: new Date().toLocaleString() });
  writeDB(db);
  res.json({ message: '🏆 ₹' + amount + ' Prize ' + u.name + ' ke wallet mein add ho gaya!' });
});

app.post('/api/admin/cut-money', (req, res) => {
  const db = readDB();
  if ((req.headers['x-admin-pass'] || '') !== db.settings.adminPass) return res.status(401).json({ message: 'Unauthorized' });
  const userId = req.body.userId, amount = Number(req.body.amount);
  if (!userId || !amount || amount <= 0) return res.status(400).json({ message: 'Sahi Player aur Amount daalein!' });
  const u = (db.users || []).find(x => String(x.id) === String(userId));
  if (!u) return res.status(404).json({ message: 'Player nahi mila!' });
  const oldBal = Number(u.wallet) || 0;
  if (amount > oldBal) return res.status(400).json({ message: 'Player ke wallet mein sirf ₹' + oldBal + ' hai!' });
  u.wallet = oldBal - amount;
  if (!db.transactions) db.transactions = [];
  db.transactions.push({ id: 'TXN-' + Date.now(), userId: u.id, userName: u.name, userPhone: u.phone, type: 'Admin Cut', amount, status: 'Approved', date: new Date().toLocaleString() });
  writeDB(db);
  res.json({ message: '💸 ₹' + amount + ' ' + u.name + ' ke wallet se cut ho gaya!' });
});
const webpush = require('web-push');
const VAPID_PUBLIC = 'BLjIceG987pnDt9F61Xou2dmONmrB8aCUOjdkZZZVGpZj92pAd9IS2kq6eRvD-V7Rdl0z8cod2rVvua6DcIDBqI';
const VAPID_PRIVATE = '0bCOe0J00eZMr71cG_k7rLbFuY0HoXg6P81Gyo_wGoY';
webpush.setVapidDetails('mailto:admin@nashscrims.com', VAPID_PUBLIC, VAPID_PRIVATE);
function broadcastMatchPush(m) {
  const db = readDB();
  const subs = db.pushSubs || [];
  if (!subs.length) return;
  const modeName = String(m.mode || m.category || 'Tournament').toUpperCase();
  const payload = JSON.stringify({
    title: '🔥 NEW ' + modeName + ' MATCH LIVE!',
    body: (m.title || 'Match') + ' • Entry: ₹' + (m.entryFee || 0) + ' | Prize: ₹' + (m.prizePool || 0) + ' • Time: ' + (m.time || '')
  });
  subs.forEach(sub => webpush.sendNotification(sub, payload).catch(() => {}));
}
app.get('/api/vapid-key', (req, res) => res.json({ key: VAPID_PUBLIC }));
app.post('/api/push-subscribe', (req, res) => {
  const sub = req.body;
  if (!sub || !sub.endpoint) return res.status(400).json({ ok: false });
  const db = readDB();
  if (!db.pushSubs) db.pushSubs = [];
  if (!db.pushSubs.some(x => x.endpoint === sub.endpoint)) {
    db.pushSubs.push(sub);
    writeDB(db);
  }
  res.json({ ok: true });
});
app.post('/api/admin/matches', (req, res) => {
  const db = readDB();
  if ((req.headers['x-admin-pass'] || '') !== db.settings.adminPass) return res.status(401).json({ message: 'Unauthorized' });
  const { title, mode, category, type, entryFee, prizePool, totalSlots, slots, map, time, roomId, roomPass } = req.body;
  if (!title) return res.status(400).json({ message: 'Match Title daalein!' });
  const s = Number(totalSlots || slots) || 48;
  if (!db.matches) db.matches = [];
  db.matches.push({
    id: 'M-' + Date.now(),
    title: String(title).trim(),
    mode: String(mode || category || type || 'Battle Royal').trim(), category: String(mode || category || type || 'Battle Royal').trim(),
    entryFee: Number(entryFee) || 0,
    prizePool: Number(prizePool) || 0,
    totalSlots: s,
    slots: s,
    map: String(map || 'Bermuda').trim(),
    time: String(time || 'Today').trim(),
    roomId: String(roomId || '').trim(),
    roomPass: String(roomPass || '').trim(),
    joinedPlayers: [],
    status: 'Upcoming'
  });
  writeDB(db);
  res.json({ message: '🚀 Match Successfully Published!' });
});


app.post('/api/user/refresh', (req, res) => {
  const db = readDB();
  const { userId, phone } = req.body || {};
  const u = (db.users || []).find(x => (userId && String(x.id) === String(userId)) || (phone && String(x.phone) === String(phone)));
  if (!u) return res.status(404).json({ message: 'User not found' });
  res.json({ user: u });
});
app.get('/api/matches', (req, res) => {
  const db = readDB();
  let changed = false;
  const list = (db.matches || []).map(m => {
    const tStr = String(m.time || '').trim();
    let isPast = false;
    if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(tStr)) {
      const ts = Date.parse(tStr.replace(' ', 'T') + ':00+05:30');
      if (!isNaN(ts) && Date.now() > ts) isPast = true;
    }
    if (!isPast && m.status === 'Finished') { m.status = 'Upcoming'; changed = true; }
    return {
      ...m,
      mode: m.mode || m.category || 'Battle Royal',
      category: m.mode || m.category || 'Battle Royal',
      status: isPast ? 'Finished' : 'Upcoming'
    };
  });
  if (changed) writeDB(db);
  res.json(list);
});


app.post('/api/matches/join', (req, res) => {
  const db = readDB();
  const { userId, matchId } = req.body;
  const u = (db.users || []).find(x => String(x.id) === String(userId));
  const m = (db.matches || []).find(x => String(x.id) === String(matchId));
  if (!u || !m) return res.status(404).json({ message: 'User ya Match nahi mila!' });
  if (!Array.isArray(m.joinedPlayers)) m.joinedPlayers = [];
  if (m.joinedPlayers.some(p => (typeof p === 'object' ? p.id : p) === u.id)) {
    return res.status(400).json({ message: 'Aap pehle se is match mein Joined hain!' });
  }
  const maxSlots = Number(m.totalSlots || m.slots) || 48;
  if (m.joinedPlayers.length >= maxSlots) return res.status(400).json({ message: 'Slots full ho gaye hain!' });
  const fee = Number(m.entryFee) || 0;
  if ((Number(u.wallet) || 0) < fee) return res.status(400).json({ message: 'Wallet mein kam coins hain! Pehle Add Coins karein.' });
  u.wallet = (Number(u.wallet) || 0) - fee;
  u.matchesPlayed = (Number(u.matchesPlayed) || 0) + 1;
  m.joinedPlayers.push({ id: u.id, name: u.name, avatarIdx: typeof u.avatarIdx === "number" ? u.avatarIdx : 0, ffName: u.ffName || u.name, ffUid: u.ffUid || '' });
  if (!db.transactions) db.transactions = [];
  db.transactions.push({ id: 'TXN-' + Date.now(), userId: u.id, userName: u.name, userPhone: u.phone, type: 'Match Entry (' + m.title + ')', amount: fee, status: 'Approved', date: new Date().toLocaleString() });
  writeDB(db);
  res.json({ message: '🎉 Match Successfully Joined! Room ID & Pass unlock ho gaya!' });
});


function handleJoinMatch(req, res) {
  const db = readDB();
  const matchId = req.params.id || req.body.matchId;
  const userId = req.body.userId;
  const u = (db.users || []).find(x => String(x.id) === String(userId));
  const m = (db.matches || []).find(x => String(x.id) === String(matchId));
  if (!u || !m) return res.status(404).json({ message: 'Player ya Match nahi mila!' });
  if (!Array.isArray(m.joinedPlayers)) m.joinedPlayers = [];
  if (m.joinedPlayers.some(p => (typeof p === 'object' ? p.id : p) === u.id)) {
    return res.status(400).json({ message: 'Aap pehle se is match mein Joined hain!' });
  }
  const maxSlots = Number(m.totalSlots || m.slots) || 48;
  if (m.joinedPlayers.length >= maxSlots) return res.status(400).json({ message: 'Slots full ho gaye hain!' });
  const fee = Number(m.entryFee) || 0;
  if ((Number(u.wallet) || 0) < fee) return res.status(400).json({ message: 'Wallet mein kam coins hain! Pehle Add Coins karein.' });
  u.wallet = (Number(u.wallet) || 0) - fee;
  u.matchesPlayed = (Number(u.matchesPlayed) || 0) + 1;
  m.joinedPlayers.push({ id: u.id, name: u.name, avatarIdx: typeof u.avatarIdx === "number" ? u.avatarIdx : 0, ffName: u.ffName || u.name, ffUid: u.ffUid || '' });
  if (!db.transactions) db.transactions = [];
  db.transactions.push({ id: 'TXN-' + Date.now(), userId: u.id, userName: u.name, userPhone: u.phone, type: 'Match Entry (' + m.title + ')', amount: fee, status: 'Approved', date: new Date().toLocaleString() });
  writeDB(db);
  res.json({ message: '🎉 Match Successfully Joined! Room ID & Pass unlock ho gaya!', user: u });
}
app.post('/api/matches/join', handleJoinMatch);
app.post('/api/matches/:id/join', handleJoinMatch);


function saveOtpToDb(email, code) {
  const db = readDB();
  if (!db.otps) db.otps = {};
  const key = String(email || '').trim().toLowerCase();
  db.otps[key] = { code: String(code).trim(), expiresAt: Date.now() + 5 * 60 * 1000 };
  writeDB(db);
}
function verifyOtpFromDb(email, code) {
  const db = readDB();
  const key = String(email || '').trim().toLowerCase();
  const rec = (db.otps || {})[key];
  if (!rec) return false;
  if (Date.now() > Number(rec.expiresAt || 0)) return false;
  if (String(rec.code).trim() !== String(code || '').trim()) return false;
  delete db.otps[key];
  writeDB(db);
  return true;
}


function ensureUserReferCodes(db) {
  let changed = false;
  const used = new Set((db.users || []).map(u => String(u.referCode || '').trim().toUpperCase()).filter(Boolean));
  (db.users || []).forEach(u => {
    if (u.referCode) return;
    if (String(u.phone || '') === '9912345678' && !used.has('NASH5678')) {
      u.referCode = 'NASH5678';
      used.add('NASH5678');
      changed = true;
      return;
    }
    let code;
    do { code = 'NASH' + Math.floor(1000 + Math.random() * 9000); } while (used.has(code));
    u.referCode = code;
    used.add(code);
    changed = true;
  });
  return changed;
}


app.post('/api/user/avatar', (req, res) => {
  const db = readDB();
  const u = (db.users || []).find(x => String(x.id) === String(req.body.userId));
  if (!u) return res.status(404).json({ message: 'User not found' });
  u.avatarIdx = Number(req.body.avatarIdx) || 0;
  writeDB(db);
  res.json({ ok: true, avatarIdx: u.avatarIdx });
});


function handleUpdateProfile(req, res) {
  const db = readDB();
  const uid = req.params.id || req.body.userId || req.body.id;
  const u = (db.users || []).find(x => String(x.id) === String(uid));
  if (!u) return res.status(404).json({ message: 'User nahi mila!' });
  if (req.body.name !== undefined && String(req.body.name).trim()) u.name = String(req.body.name).trim();
  if (req.body.ffUid !== undefined && String(req.body.ffUid).trim()) u.ffUid = String(req.body.ffUid).trim();
  if (req.body.ffName !== undefined && String(req.body.ffName).trim()) u.ffName = String(req.body.ffName).trim();
  writeDB(db);
  res.json({ message: '✅ Profile Successfully Updated!', user: u });
}
app.post('/api/user/profile', handleUpdateProfile);
app.post('/api/user/update', handleUpdateProfile);
app.put('/api/user/:id', handleUpdateProfile);


app.post('/api/user/save-profile-now', (req, res) => {
  const db = readDB();
  const u = (db.users || []).find(x => String(x.id) === String(req.body.userId));
  if (!u) return res.status(404).json({ message: 'User nahi mila!' });
  if (req.body.name && String(req.body.name).trim()) u.name = String(req.body.name).trim();
  if (req.body.ffUid && String(req.body.ffUid).trim()) u.ffUid = String(req.body.ffUid).trim();
  if (req.body.ffName && String(req.body.ffName).trim()) u.ffName = String(req.body.ffName).trim();
  writeDB(db);
  res.json({ message: '✅ Profile Successfully Saved!', user: u });
});

app.post('/api/admin/settings', (req, res) => {
  const db = readDB();
  if (!db.settings) db.settings = {};
  if (req.body.upiId !== undefined && String(req.body.upiId).trim()) db.settings.upiId = String(req.body.upiId).trim();
  if (req.body.adminPass !== undefined && String(req.body.adminPass).trim()) db.settings.adminPass = String(req.body.adminPass).trim();
  if (req.body.welcomeBonus !== undefined) db.settings.welcomeBonus = Number(req.body.welcomeBonus) || 0;
  if (req.body.referralBonus !== undefined) db.settings.referralBonus = Number(req.body.referralBonus) || 0;
  writeDB(db);
  res.json({ success: true, message: 'Settings Permanent Save Ho Gayi!' });
});

app.get('/api/admin/data', (req, res) => {
  const dbCheck = readDB(); autoFinishExpiredMatches(dbCheck);
  res.json(readDB());
});

app.post('/api/admin/create-match', (req, res) => {
  const { category, title, type, entryFee, prizePool, perKill, time, matchDateTime, maxSlots } = req.body;
  const db = readDB();
  let displayTime = String(time || 'Soon').trim();
  let matchTimestamp = '';
  if (matchDateTime) {
    const dt = new Date(matchDateTime);
    if (!isNaN(dt.getTime())) {
      matchTimestamp = matchDateTime;
      const dStr = dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
      const tStr = dt.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
      displayTime = dStr + ' • ' + tStr;
    }
  }
  db.matches.push({
    id: 'M' + Date.now(),
    category: category || 'Battle Royal',
    title: String(title).trim(),
    type: type || 'Solo',
    entryFee: Number(entryFee) || 0,
    prizePool: Number(prizePool) || 0,
    perKill: Number(perKill) || 0,
    time: displayTime,
    matchTimestamp,
    maxSlots: Number(maxSlots) || 48,
    roomId: 'Waiting...',
    roomPass: 'Waiting...',
    status: 'Upcoming',
    winnerInfo: '',
    joinedUsers: []
  });
  writeDB(db);
  res.json({ message: 'Naya Match Create Ho Gaya!' });
});

app.post('/api/admin/update-room', (req, res) => {
  const { matchId, roomId, roomPass } = req.body;
  const db = readDB();
  const m = db.matches.find(x => x.id === matchId);
  if (!m) return res.status(404).json({ message: 'Match nahi mila!' });
  m.roomId = String(roomId || 'Waiting...').trim();
  m.roomPass = String(roomPass || 'Waiting...').trim();
  writeDB(db);
  res.json({ message: 'Room ID aur Password Update Ho Gaye!' });
});

app.post('/api/admin/match-status', (req, res) => {
  const { matchId, status, winnerInfo } = req.body;
  const db = readDB();
  const m = db.matches.find(x => x.id === matchId);
  if (!m) return res.status(404).json({ message: 'Match nahi mila!' });
  m.status = status;
  if (winnerInfo !== undefined) m.winnerInfo = winnerInfo;
  writeDB(db);
  res.json({ message: `Match status "${status}" kar diya gaya!` });
});

app.post('/api/admin/add-prize', (req, res) => {
  const { userId, amount } = req.body;
  const db = readDB();
  const u = db.users.find(x => x.id === userId);
  const amt = Number(amount);
  if (!u || !amt) return res.status(400).json({ message: 'User aur sahi amount chunein!' });
  u.wallet += amt;
  u.wins = (u.wins || 0) + 1;
  u.earnings = (u.earnings || 0) + amt;
  db.transactions.push({ id: 'T' + Date.now(), userId: u.id, userName: u.name, userPhone: u.phone, type: 'Prize Won', amount: amt, status: 'Approved', date: new Date().toLocaleString() });
  writeDB(db);
  res.json({ message: `₹${amt} winning prize ${u.name} ke wallet mein bhej diya gaya!` });
});

app.post('/api/admin/handle-txn', (req, res) => {
  const { txnId, action } = req.body;
  const db = readDB();
  const t = db.transactions.find(x => x.id === txnId);
  if (!t || t.status !== 'Pending') return res.status(400).json({ message: 'Request nahi mili!' });
  const u = db.users.find(x => x.id === t.userId);
  if (action === 'approve') {
    t.status = 'Approved';
    if (t.type === 'Deposit' && u) u.wallet += Number(t.amount);
  } else {
    t.status = 'Rejected';
    if (t.type === 'Withdraw' && u) u.wallet += Number(t.amount);
  }
  writeDB(db);
  res.json({ message: `Request ${t.status} ho gayi!` });
});


app.post("/api/user/change-password", (req, res) => {
  const { userId, newPassword } = req.body;
  const db = readDB();
  const u = db.users.find(x => x.id === userId);
  if (!u) return res.status(404).json({ message: "User nahi mila!" });
  u.password = String(newPassword).trim();
  writeDB(db);
  res.json({ message: "Password successfully update ho gaya!" });
});


app.get('/api/qr', async (req, res) => {
  try {
    const data = String(req.query.data || 'upi://pay?pa=9890817966@fam');
    const png = await QRCode.toBuffer(data, { width: 240, margin: 1 });
    res.set('Content-Type', 'image/png');
    if (req.query.dl === '1') res.set('Content-Disposition', 'attachment; filename="NashScrims-QR.png"');
    res.send(png);
  } catch (e) {
    res.status(500).send('QR Error');
  }
});


// AUTO-VERIFY UPI NOTIFICATION WEBHOOK (For MacroDroid / FamPay / GPay / PhonePe)
app.post('/api/auto-verify-upi', (req, res) => {
  const secret = String(req.body.secret || req.query.secret || '').trim();
  if (secret !== 'NashAuto2026') {
    return res.status(401).json({ message: 'Invalid Secret Key!' });
  }
  const text = String(req.body.text || req.body.notification || '').trim();
  const db = readDB();

  const utrMatch = text.match(/\b(\d{12})\b/);
  const foundUtr = utrMatch ? utrMatch[1] : '';

  const amtMatch = text.match(/(?:₹|Rs\.?|INR)\s*(\d+(?:\.\d{1,2})?)/i);
  const foundAmt = amtMatch ? Math.floor(Number(amtMatch[1])) : 0;

  let pendingTxn = null;
  if (foundUtr) {
    pendingTxn = db.transactions.find(t => t.type === 'Deposit' && t.status === 'Pending' && t.utr === foundUtr);
  }
  if (!pendingTxn && foundAmt > 0) {
    const matches = db.transactions.filter(t => t.type === 'Deposit' && t.status === 'Pending' && Number(t.amount) === foundAmt);
    if (matches.length === 1) pendingTxn = matches[0];
  }

  if (!pendingTxn) {
    return res.json({ success: false, message: 'No unique matching pending deposit found', foundAmt, foundUtr });
  }

  const user = db.users.find(u => u.id === pendingTxn.userId);
  if (user) {
    pendingTxn.status = 'Approved';
    user.wallet += Number(pendingTxn.amount);
    writeDB(db);
    return res.json({ success: true, message: 'Auto-Approved ₹' + pendingTxn.amount + ' for ' + user.name });
  }
  res.json({ success: false, message: 'User not found' });
});


app.get('/api/leaderboard', (req, res) => {
  const db = readDB();
  let changed = false;
  (db.users || []).forEach(u => {
    if (!u.referCode) {
      u.referCode = 'NASH' + String(u.phone || Math.floor(1000 + Math.random()*9000)).slice(-4);
      changed = true;
    }
  });
  if (changed) writeDB(db);
  const top = (db.users || [])
    .map(u => ({ name: u.name, ffName: u.ffName || 'Player', wins: u.wins || 0, kills: u.kills || 0, earnings: u.earnings || 0 }))
    .sort((a, b) => (b.earnings - a.earnings) || (b.wins - a.wins))
    .slice(0, 10);
  res.json({ top, referralBonus: Number(db.settings.referralBonus !== undefined ? db.settings.referralBonus : 5) });
});


app.post('/api/track-device', (req, res) => {
  const deviceId = String(req.body.deviceId || '').trim();
  if (!deviceId) return res.json({ ok: false });
  const db = readDB();
  if (!db.devices) db.devices = {};
  const today = new Date().toISOString().slice(0, 10);
  const now = Date.now();
  const isNew = !db.devices[deviceId];
  db.devices[deviceId] = {
    firstSeen: isNew ? now : (db.devices[deviceId].firstSeen || now),
    lastSeen: now,
    lastDay: today,
    userId: req.body.userId || (db.devices[deviceId] && db.devices[deviceId].userId) || ''
  };
  writeDB(db);
  res.json({ ok: true });
});

app.get('/api/admin/analytics', (req, res) => {
  const db = readDB();
  const devEntries = Object.entries(db.devices || {});
  const now = Date.now();
  const today = new Date().toISOString().slice(0, 10);
  const users = db.users || [];
  if (db.devices && Array.isArray(db.devices)) {
    const seen = new Map();
    db.devices.forEach(d => { const k = d.userId || d.deviceId; if (k) seen.set(String(k), { ...(seen.get(String(k)) || {}), ...d }); });
    db.devices = Array.from(seen.values());
  } let ch = false; users.forEach(u => { if (checkAndClearExpiredBlock(u)) ch = true; }); if (ch) writeDB(db);

  const mapDevice = ([devId, d]) => {
    const u = d.userId ? users.find(x => x.id === d.userId) : null;
    return {
      deviceId: devId,
      userId: u ? u.id : '',
      name: u ? u.name : 'Guest (Not Logged In)',
      phone: u ? u.phone : 'N/A',
      ffName: u ? (u.ffName || 'N/A') : 'Guest',
      lastSeen: d.lastSeen ? new Date(d.lastSeen).toLocaleString() : 'Recently',
      isOnline: (now - (d.lastSeen || 0)) < 3 * 60 * 1000
    };
  };

  let allDevices = devEntries.map(mapDevice);
  users.forEach(u => {
    if (!allDevices.find(x => x.userId === u.id)) {
      allDevices.push({ deviceId: 'APP-' + u.id, userId: u.id, name: u.name, phone: u.phone, ffName: u.ffName || 'Player', lastSeen: 'Registered User', isOnline: false });
    }
  });
  const onlineList = devEntries.filter(([, d]) => (now - (d.lastSeen || 0)) < 3 * 60 * 1000).map(mapDevice);
  const todayList = devEntries.filter(([, d]) => d.lastDay === today).map(mapDevice);

  res.json({
    totalInstalls: Math.max(allDevices.length, users.length),
    onlineNow: onlineList.length,
    activeToday: todayList.length,
    totalRegistered: users.length,
    allDevices,
    onlineList,
    todayList,
    registeredUsers: users
  });
});


app.get('/api/admin/match-roster', (req, res) => {
  const db = readDB();
  const users = db.users || [];
  const matches = db.matches || [];
  const data = matches.map(m => {
    const rawList = Array.isArray(m.joinedUsers) ? m.joinedUsers : (Array.isArray(m.joinedPlayers) ? m.joinedPlayers : []);
    const players = rawList.map(entry => {
      const uidKey = typeof entry === 'object' ? (entry.userId || entry.id) : entry;
      const u = users.find(x => String(x.id) === String(uidKey)) || {};
      return {
        userId: uidKey || '',
        ffName: (typeof entry === 'object' && entry.ffName) || u.ffName || u.gameName || u.name || 'Unknown',
        ffUid: (typeof entry === 'object' && entry.ffUid) || u.ffUid || u.uid || u.gameUid || u.ffId || 'No UID',
        phone: u.phone || ''
      };
    });
    return {
      id: m.id,
      title: m.title || 'Match',
      category: m.category || m.mode || '',
      type: m.type || '',
      time: m.time || '',
      status: m.status || 'Upcoming',
      maxSlots: m.maxSlots || 48,
      players
    };
  });
  res.json(data);
});

app.listen(PORT, () => console.log(`Nash Scrims Server running on port ${PORT}`));
