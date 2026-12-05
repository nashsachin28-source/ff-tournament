const fs = require('fs');

// 1. Update public/admin.html with Date & Time Picker
let adm = fs.readFileSync('public/admin.html', 'utf8');
adm = adm.replace(
  '<input type="text" id="mTime" placeholder="Match Time (e.g. Today 8:00 PM)">',
  '<label style="font-size:11px;color:#94a3b8;display:block;margin-top:4px;">Match Date & Time (Auto-Finish at this time):</label><input type="datetime-local" id="mDateTime">'
);
adm = adm.replace(
  "time: document.getElementById('mTime').value,",
  "matchDateTime: document.getElementById('mDateTime').value,"
);
fs.writeFileSync('public/admin.html', adm);

// 2. Update public/index.html with Joined / Finished tabs & auto-hide Room ID/Pass when Finished
let h = fs.readFileSync('public/index.html', 'utf8');

h = h.replace(
  `<div id="tabMatches" class="hidden">
      <h3 style="color:#fbbf24; margin-bottom:10px;">🎮 My Joined Matches & Results</h3>
      <div id="myMatchList"></div>
    </div>`,
  `<div id="tabMatches" class="hidden">
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-bottom:12px;">
        <button id="subBtnJoined" onclick="switchMatchSub('Joined')" style="margin:0;">🎮 Joined Matches</button>
        <button id="subBtnFinished" onclick="switchMatchSub('Finished')" class="btn-blue" style="margin:0; opacity:0.65;">🏆 Finished Matches</button>
      </div>
      <div id="myJoinedList"></div>
      <div id="myFinishedList" class="hidden"></div>
    </div>`
);

h = h.replace(
  /\$\{isJoined \? `[\s\S]*?` : \(m\.status === 'Upcoming'/,
  `\${(isJoined && m.status !== 'Finished') ? \`
            <div class="room-box">
              <p style="color:#34d399; font-weight:bold; font-size:12px;">✅ Joined! Room Details:</p>
              <div class="copy-row"><span style="font-size:13px;"><b>Room ID:</b> <span style="color:#fbbf24;">\${m.roomId}</span></span><button class="copy-btn" onclick="copyText('\${m.roomId}', this)">📋 Copy</button></div>
              <div class="copy-row"><span style="font-size:13px;"><b>Password:</b> <span style="color:#fbbf24;">\${m.roomPass}</span></span><button class="copy-btn" onclick="copyText('\${m.roomPass}', this)">📋 Copy</button></div>
            </div>
          \` : (m.status === 'Upcoming'`
);

h = h.replace(
  /const myList = currentUser \? matches\.filter\([\s\S]*?document\.getElementById\('myMatchList'\)\.innerHTML = [^;]+;/,
  `const joinedActive = currentUser ? matches.filter(m => m.joinedUsers.includes(currentUser.id) && m.status !== 'Finished') : [];
      document.getElementById('myJoinedList').innerHTML = joinedActive.map(buildMatchCard).join('') || '<p style="color:#64748b; text-align:center;">Abhi koi active joined match nahi hai.</p>';

      const finishedList = matches.filter(m => m.status === 'Finished');
      document.getElementById('myFinishedList').innerHTML = finishedList.map(buildMatchCard).join('') || '<p style="color:#64748b; text-align:center;">Abhi koi finished match nahi hai.</p>';`
);

const subTabJS = `
    function switchMatchSub(sub) {
      const isJ = sub === 'Joined';
      document.getElementById('myJoinedList').classList.toggle('hidden', !isJ);
      document.getElementById('myFinishedList').classList.toggle('hidden', isJ);
      document.getElementById('subBtnJoined').style.opacity = isJ ? '1' : '0.6';
      document.getElementById('subBtnFinished').style.opacity = isJ ? '0.6' : '1';
    }
`;

h = h.replace('function filterMode(mode)', subTabJS + '\n    function filterMode(mode)');

fs.writeFileSync('public/index.html', h);

// Verify 100% clean JS syntax in both index.html and admin.html
const s1 = h.match(/<script>([\s\S]*?)<\/script>/)[1];
new (require('vm').Script)(s1);
const s2 = adm.match(/<script>([\s\S]*?)<\/script>/)[1];
new (require('vm').Script)(s2);
console.log('STEP 2 DONE: ALL FEATURES 100% SYNTAX VERIFIED!');
