const fs = require('fs');

// 1. Backup files
fs.copyFileSync('server.js', 'server.js.bak');
fs.copyFileSync('public/admin.html', 'public/admin.html.bak');

// 2. Patch server.js to provide exact Match + Joined Players (Game Name & FF UID) API
let serverCode = fs.readFileSync('server.js', 'utf8');
const rosterApiCode = `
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
`;

if (!serverCode.includes('/api/admin/match-roster')) {
  serverCode = serverCode.replace('app.listen(', rosterApiCode + '\napp.listen(');
  fs.writeFileSync('server.js', serverCode, 'utf8');
  console.log('✅ server.js updated: /api/admin/match-roster added');
}

// 3. Patch public/admin.html for clean Section Tabs + Working Joined Players UID Box
let html = fs.readFileSync('public/admin.html', 'utf8');

// Fix joinedPlayers -> joinedUsers & fetch from /api/admin/match-roster
html = html.replace(
  /const matches = await \(await fetch\('\/api\/matches\?t=' \+ Date\.now\(\)\)\)\.json\(\);/,
  "const matches = await (await fetch('/api/admin/match-roster?t=' + Date.now())).json();"
);
html = html.replace(
  /const joined = Array\.isArray\(m\.joinedPlayers\) \? m\.joinedPlayers : \[\];/,
  "const joined = Array.isArray(m.players) ? m.players : (Array.isArray(m.joinedUsers) ? m.joinedUsers : []);"
);

// Inject clean Section Navigation Bar & CSS if not already clean
const navCssAndBar = `
<style id="cleanSectionStyles">
  .nash-nav-tabs {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 6px;
    padding: 10px 12px;
    background: #0b0e14;
    border-bottom: 1px solid #262b36;
    position: sticky;
    top: 0;
    z-index: 99;
  }
  .nash-tab-btn {
    background: #151922;
    color: #9ca3af;
    border: 1px solid #2a303c;
    border-radius: 10px;
    padding: 9px 4px;
    font-size: 11px;
    font-weight: 800;
    text-align: center;
    cursor: pointer;
    transition: all 0.2s;
  }
  .nash-tab-btn.active {
    background: linear-gradient(135deg, #f59e0b, #d97706);
    color: #000;
    border-color: #fbbf24;
    box-shadow: 0 0 12px rgba(245, 158, 11, 0.35);
  }
  .section-box-card {
    background: #12161f;
    border: 1.5px solid #272d3d;
    border-radius: 14px;
    padding: 12px;
    margin: 10px 12px;
  }
</style>
<div class="nash-nav-tabs" id="nashMainNavTabs">
  <button type="button" class="nash-tab-btn active" data-sec="users" onclick="switchAdmSection('users')">📊 Users</button>
  <button type="button" class="nash-tab-btn" data-sec="matches" onclick="switchAdmSection('matches')">⚔️ Matches</button>
  <button type="button" class="nash-tab-btn" data-sec="roster" onclick="switchAdmSection('roster')">👥 Joined UIDs</button>
  <button type="button" class="nash-tab-btn" data-sec="payments" onclick="switchAdmSection('payments')">🏆 Prize/Pay</button>
</div>
`;

if (!html.includes('id="nashMainNavTabs"')) {
  // Insert right before LIVE APP DOWNLOADS card or inside main container
  html = html.replace(/(<div[^>]*>\s*<div[^>]*>[\s\S]*?LIVE APP DOWNLOADS)/, navCssAndBar + '\n<div class="adm-sec-users section-box-card">\n$1');
}

// Enhance switchAdmSection so active tab highlights & all 4 sections toggle cleanly
const enhancedSwitchFn = `
window.switchAdmSection = function(sec) {
  document.querySelectorAll('.nash-tab-btn').forEach(b => {
    b.classList.toggle('active', b.getAttribute('data-sec') === sec);
  });
  document.querySelectorAll('.adm-sec-users').forEach(el => el.style.display = (sec === 'users') ? 'block' : 'none');
  document.querySelectorAll('.adm-sec-matches').forEach(el => el.style.display = (sec === 'matches') ? 'block' : 'none');
  document.querySelectorAll('.adm-sec-payments').forEach(el => el.style.display = (sec === 'payments') ? 'block' : 'none');
  const mView = document.getElementById('admModesView');
  if (mView) mView.style.display = (sec === 'matches') ? 'block' : 'none';
  const rBox = document.getElementById('admSecRoster');
  if (rBox) {
    rBox.style.display = (sec === 'roster') ? 'block' : 'none';
    rBox.classList.remove('hidden');
    if (sec === 'roster' && typeof loadMatchRoster === 'function') loadMatchRoster();
  }
};
`;

html = html.replace(/window\.switchAdmSection\s*=\s*function\(sec\)\s*\{[\s\S]*?\n\};/, enhancedSwitchFn);

fs.writeFileSync('public/admin.html', html, 'utf8');
console.log('✅ public/admin.html updated: Clean 4-tab sections & Joined UIDs fixed!');
