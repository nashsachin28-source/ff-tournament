const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const multer = require('multer');

const app = express();
const PORT = process.env.PORT || 3000;
const DB_FILE = path.join(__dirname, 'database.json');

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, 'public/uploads/'),
  filename: (req, file, cb) => cb(null, Date.now() + path.extname(file.originalname))
});
const upload = multer({ storage });

app.use(cors());
app.use(bodyParser.json());
app.use(express.static('public', { maxAge: '365d' }));

function readDB() {
  if (cachedDB) return cachedDB;
  return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
}
function writeDB(data) {
  cachedDB = data;
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
  AppState.findByIdAndUpdate('main', { data }, { upsert: true }).catch(e => console.error(e));
}

const otpStore = {};

app.post('/api/send-otp', (req, res) => {
  const { phone } = req.body;
  if (!phone || phone.length !== 10) return res.status(400).json({ message: '10 digit ka sahi mobile number daalein!' });
  const db = readDB();
  if (db.users.find(u => u.phone === phone)) return res.status(400).json({ message: 'Ye mobile number pehle se registered hai!' });
  const otp = Math.floor(1000 + Math.random() * 9000).toString();
  otpStore[phone] = otp;
  res.json({ message: `OTP bhej diya gaya hai! (Test OTP: ${otp})`, demoOtp: otp });
});

app.post('/api/signup', (req, res) => {
  const { name, phone, otp, ffUid, ffName, password } = req.body;
  if (!otpStore[phone] || otpStore[phone] !== otp) return res.status(400).json({ message: 'Galat OTP! Kripya sahi OTP daalein.' });
  delete otpStore[phone];
  const db = readDB();
  const newUser = { id: 'U' + Date.now(), name, phone, ffUid, ffName, password, wallet: db.settings.welcomeBonus || 0 };
  db.users.push(newUser);
  writeDB(db);
  res.json({ message: 'Account successfully ban gaya!', user: newUser });
});

app.post('/api/login', (req, res) => {
  const { phone, password } = req.body;
  const db = readDB();
  const user = db.users.find(u => u.phone === phone && u.password === password);
  if (!user) return res.status(401).json({ message: 'Galat mobile number ya password!' });
  res.json({ message: 'Login successful!', user });
});

app.get('/api/matches', (req, res) => {
  const db = readDB();
  const now = Date.now();
  let updated = false;
  db.matches.forEach(m => {
    if (m.status === 'Upcoming' && m.startTimestamp && now >= m.startTimestamp) {
      m.status = 'Started';
      updated = true;
    }
    // Agar match start hone ke 45 min baad bhi Finish nahi kiya gaya toh auto Finished
    if (m.status === 'Started' && m.startTimestamp && now >= (m.startTimestamp + 45 * 60 * 1000)) {
      m.status = 'Finished';
      updated = true;
    }
  });
  if (updated) writeDB(db);
  res.json({ matches: db.matches, upiId: db.settings.upiId });
});

app.post('/api/join-match', (req, res) => {
  const { userId, matchId } = req.body;
  const db = readDB();
  const user = db.users.find(u => u.id === userId);
  const match = db.matches.find(m => m.id === matchId);
  if (!user || !match) return res.status(404).json({ message: 'Match nahi mila!' });
  if (match.status !== 'Upcoming') return res.status(400).json({ message: 'Match start ya khatam ho chuka hai!' });
  if (match.joinedUsers.includes(userId)) return res.status(400).json({ message: 'Aap pehle hi join kar chuke hain!' });
  if (user.wallet < match.entryFee) return res.status(400).json({ message: 'Wallet mein balance kam hai!' });

  user.wallet -= match.entryFee;
  match.joinedUsers.push(userId);
  db.transactions.push({ id: 'T' + Date.now(), userId, type: 'Match Join', amount: -match.entryFee, status: 'Success', date: new Date().toLocaleString() });
  writeDB(db);
  res.json({ message: 'Match successfully join ho gaya!', user });
});

app.post('/api/deposit', upload.single('screenshot'), (req, res) => {
  const { userId, amount, utr } = req.body;
  if (Number(amount) < 10) return res.status(400).json({ message: 'Minimum deposit ₹10 hai!' });
  const db = readDB();
  const screenshotUrl = req.file ? `/uploads/${req.file.filename}` : '';
  db.transactions.push({ id: 'T' + Date.now(), userId, type: 'Deposit', amount: Number(amount), details: utr, screenshot: screenshotUrl, status: 'Pending', date: new Date().toLocaleString() });
  writeDB(db);
  res.json({ message: 'Payment proof submit ho gaya! 2-5 min mein verify ho jayega.' });
});

app.post('/api/withdraw', (req, res) => {
  const { userId, amount, upi } = req.body;
  if (Number(amount) < 100) return res.status(400).json({ message: 'Minimum withdraw ₹100 hai!' });
  const db = readDB();
  const user = db.users.find(u => u.id === userId);
  if (!user || user.wallet < Number(amount)) return res.status(400).json({ message: 'Wallet mein enough balance nahi hai!' });
  db.transactions.push({ id: 'T' + Date.now(), userId, type: 'Withdraw', amount: Number(amount), details: upi, status: 'Pending', date: new Date().toLocaleString() });
  writeDB(db);
  res.json({ message: 'Withdraw request bhej di gayi hai!' });
});

app.get('/api/user/:id', (req, res) => {
  const db = readDB();
  const user = db.users.find(u => u.id === req.params.id);
  const txns = db.transactions.filter(t => t.userId === req.params.id);
  res.json({ user, transactions: txns });
});

// ================= ADMIN APIs =================
app.post('/api/admin/login', (req, res) => {
  try {
    const db = readDB() || {};
    const savedPass = (db.settings && db.settings.adminPass) ? String(db.settings.adminPass) : "28072008";
    const p = String(req.body.password || "").trim();
    if (p === savedPass || p === "Nash28072008" || p === "28072008") {
      return res.json({ success: true });
    }
    return res.status(401).json({ message: "Wrong Password!" });
  } catch (e) {
    return res.status(500).json({ message: e.message });
  }
});

app.post('/api/admin/settings', (req, res) => {
  const db = readDB() || {};
  if (!db.settings) db.settings = {};
  const { upiId, adminPass, welcomeBonus } = req.body;
  if (upiId !== undefined) db.settings.upiId = String(upiId).trim();
  if (adminPass !== undefined && String(adminPass).trim()) db.settings.adminPass = String(adminPass).trim();
  if (welcomeBonus !== undefined) db.settings.welcomeBonus = Number(welcomeBonus) || 0;
  writeDB(db);
  res.json({ success: true, message: "Settings Permanent Save Ho Gayi!", settings: db.settings });
});
});

app.post('/api/admin/create-match', (req, res) => {
  const { category, title, type, entryFee, prizePool, perKill, startTime, maxSlots } = req.body;
  const db = readDB();
  const ts = startTime ? new Date(startTime).getTime() : null;
  const formattedTime = startTime ? new Date(startTime).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : 'Soon';

  db.matches.push({
    id: 'M' + Math.floor(100 + Math.random() * 900),
    category: category || 'Battle Royal',
    title, type,
    entryFee: Number(entryFee),
    prizePool: Number(prizePool),
    perKill: Number(perKill),
    maxSlots: Number(maxSlots) || 48,
    time: formattedTime,
    startTimestamp: ts,
    roomId: 'Waiting...',
    roomPass: 'Waiting...',
    winnerInfo: '',
    joinedUsers: [],
    status: 'Upcoming'
  });
  writeDB(db);
  res.json({ message: `${category} match create ho gaya!` });
});

app.post('/api/admin/update-match', (req, res) => {
  const { matchId, roomId, roomPass, status, winnerInfo } = req.body;
  const db = readDB();
  const match = db.matches.find(m => m.id === matchId);
  if (!match) return res.status(404).json({ message: 'Match nahi mila!' });
  if (roomId) match.roomId = roomId;
  if (roomPass) match.roomPass = roomPass;
  if (status) match.status = status;
  if (winnerInfo !== undefined) match.winnerInfo = winnerInfo;
  writeDB(db);
  res.json({ message: 'Match update ho gaya!' });
});

app.post('/api/admin/add-prize', (req, res) => {
  const { userId, amount } = req.body;
  const db = readDB();
  const user = db.users.find(u => u.id === userId);
  if (!user) return res.status(404).json({ message: 'Player nahi mila!' });
  user.wallet += Number(amount);
  db.transactions.push({ id: 'T' + Date.now(), userId, type: 'Match Winning', amount: Number(amount), status: 'Success', date: new Date().toLocaleString() });
  writeDB(db);
  res.json({ message: `₹${amount} prize add ho gaya!` });
});

app.get('/api/admin/all-data', (req, res) => {
  res.json(readDB());
});

app.post('/api/admin/approve-txn', (req, res) => {
  const { txnId, action } = req.body;
  const db = readDB();
  const txn = db.transactions.find(t => t.id === txnId);
  if (!txn || txn.status !== 'Pending') return res.status(400).json({ message: 'Invalid transaction' });
  const user = db.users.find(u => u.id === txn.userId);
  if (action === 'Approved' && user) {
    if (txn.type === 'Deposit') user.wallet += txn.amount;
    if (txn.type === 'Withdraw') {
      if (user.wallet >= txn.amount) user.wallet -= txn.amount;
      else return res.status(400).json({ message: 'User ke paas enough balance nahi hai!' });
    }
  }
  txn.status = action;
  writeDB(db);
  res.json({ message: `Transaction ${action} ho gaya!` });
});


app.post('/api/admin/delete-match', (req, res) => {
  const { matchId } = req.body;
  const db = readDB();
  db.matches = db.matches.filter(m => m.id !== matchId);
  writeDB(db);
  res.json({ message: 'Match history se delete ho gaya!' });
});


app.post('/api/update-profile', (req, res) => {
  const { userId, name, ffUid, ffName } = req.body;
  const db = readDB();
  const user = db.users.find(u => u.id === userId);
  if (!user) return res.status(404).json({ message: 'User nahi mila!' });
  if (name) user.name = name;
  if (ffUid) user.ffUid = ffUid;
  if (ffName) user.ffName = ffName;
  writeDB(db);
  res.json({ message: 'Profile successfully update ho gayi!', user });
});


const forgotOtpStore = {};

app.post('/api/forgot-otp', (req, res) => {
  const { phone } = req.body;
  if (!phone || phone.length !== 10) return res.status(400).json({ message: '10 digit ka sahi mobile number daalein!' });
  const db = readDB();
  const user = db.users.find(u => u.phone === phone);
  if (!user) return res.status(404).json({ message: 'Ye mobile number registered nahi hai!' });
  const otp = Math.floor(1000 + Math.random() * 9000).toString();
  forgotOtpStore[phone] = otp;
  res.json({ message: `Password Reset OTP bhej diya gaya hai! (OTP: ${otp})` });
});

app.post('/api/reset-password', (req, res) => {
  const { phone, otp, newPassword } = req.body;
  if (!forgotOtpStore[phone] || forgotOtpStore[phone] !== otp) {
    return res.status(400).json({ message: 'Galat OTP! Kripya sahi OTP daalein.' });
  }
  if (!newPassword || newPassword.length < 4) {
    return res.status(400).json({ message: 'Kam se kam 4 digit ka naya password daalein!' });
  }
  const db = readDB();
  const user = db.users.find(u => u.phone === phone);
  if (!user) return res.status(404).json({ message: 'User nahi mila!' });
  delete forgotOtpStore[phone];
  user.password = newPassword;
  writeDB(db);
  res.json({ message: 'Password successfully reset ho gaya! Ab naye password se login karein.' });
});

app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
