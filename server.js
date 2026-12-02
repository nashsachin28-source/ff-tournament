const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = 3000;
const DB_FILE = path.join(__dirname, 'database.json');

app.use(cors());
app.use(bodyParser.json());
app.use(express.static('public'));

// Database read aur write karne ke helper functions
function readDB() {
  return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
}

function writeDB(data) {
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
}

// 1. User Sign Up
app.post('/api/signup', (req, res) => {
  const { name, phone, ffUid, ffName, password } = req.body;
  const db = readDB();

  if (db.users.find(u => u.phone === phone)) {
    return res.status(400).json({ message: 'Ye mobile number pehle se registered hai!' });
  }

  const newUser = {
    id: 'U' + Date.now(),
    name,
    phone,
    ffUid,
    ffName,
    password,
    wallet: 50, // Welcome bonus 50 coins
    winnings: 0
  };

  db.users.push(newUser);
  writeDB(db);
  res.json({ message: 'Account ban gaya! ₹50 Welcome Bonus mila hai.', user: newUser });
});

// 2. User Login
app.post('/api/login', (req, res) => {
  const { phone, password } = req.body;
  const db = readDB();
  const user = db.users.find(u => u.phone === phone && u.password === password);

  if (!user) {
    return res.status(401).json({ message: 'Galat mobile number ya password!' });
  }
  res.json({ message: 'Login successful!', user });
});

// 3. Saare Matches Dekhna
app.get('/api/matches', (req, res) => {
  const db = readDB();
  res.json(db.matches);
});

// 4. Match Join Karna
app.post('/api/join-match', (req, res) => {
  const { userId, matchId } = req.body;
  const db = readDB();

  const user = db.users.find(u => u.id === userId);
  const match = db.matches.find(m => m.id === matchId);

  if (!user || !match) return res.status(404).json({ message: 'User ya Match nahi mila!' });
  if (match.joinedUsers.includes(userId)) return res.status(400).json({ message: 'Aap pehle hi join kar chuke hain!' });
  if (user.wallet < match.entryFee) return res.status(400).json({ message: 'Wallet mein balance kam hai!' });

  user.wallet -= match.entryFee;
  match.joinedUsers.push(userId);

  db.transactions.push({
    id: 'T' + Date.now(),
    userId,
    type: 'Match Join',
    amount: -match.entryFee,
    status: 'Success',
    date: new Date().toLocaleString()
  });

  writeDB(db);
  res.json({ message: 'Match successfully join ho gaya!', user, match });
});

// 5. Add Money / Withdraw Request
app.post('/api/wallet-request', (req, res) => {
  const { userId, type, amount, upiOrUtr } = req.body;
  const db = readDB();

  db.transactions.push({
    id: 'T' + Date.now(),
    userId,
    type, // 'Deposit' ya 'Withdraw'
    amount: Number(amount),
    details: upiOrUtr,
    status: 'Pending',
    date: new Date().toLocaleString()
  });

  writeDB(db);
  res.json({ message: `${type} request bhej di gayi hai! Admin verify karega.` });
});

// 6. User Profile aur Transactions
app.get('/api/user/:id', (req, res) => {
  const db = readDB();
  const user = db.users.find(u => u.id === req.params.id);
  const txns = db.transactions.filter(t => t.userId === req.params.id);
  res.json({ user, transactions: txns });
});

// ================= ADMIN APIs =================

// Admin: Naya Match Banayein
app.post('/api/admin/create-match', (req, res) => {
  const { title, type, entryFee, prizePool, perKill, time } = req.body;
  const db = readDB();

  const newMatch = {
    id: 'M' + Math.floor(100 + Math.random() * 900),
    title,
    type,
    entryFee: Number(entryFee),
    prizePool: Number(prizePool),
    perKill: Number(perKill),
    time,
    roomId: 'Waiting...',
    roomPass: 'Waiting...',
    joinedUsers: [],
    status: 'Open'
  };

  db.matches.push(newMatch);
  writeDB(db);
  res.json({ message: 'Naya match create ho gaya!', match: newMatch });
});

// Admin: Room ID aur Password Update Karein
app.post('/api/admin/update-room', (req, res) => {
  const { matchId, roomId, roomPass } = req.body;
  const db = readDB();
  const match = db.matches.find(m => m.id === matchId);

  if (!match) return res.status(404).json({ message: 'Match nahi mila!' });
  match.roomId = roomId;
  match.roomPass = roomPass;

  writeDB(db);
  res.json({ message: 'Room ID aur Password update ho gaya!' });
});

// Admin: Saare Data (Users, Transactions) Dekhein
app.get('/api/admin/all-data', (req, res) => {
  const db = readDB();
  res.json(db);
});

// Admin: Deposit/Withdraw Approve Karein
app.post('/api/admin/approve-txn', (req, res) => {
  const { txnId, action } = req.body; // 'Approved' ya 'Rejected'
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

app.listen(PORT, () => {
  console.log(`Server chalu ho gaya hai: http://localhost:${PORT}`);
});
