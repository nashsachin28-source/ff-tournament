const fs = require('fs');
let h = fs.readFileSync('public/index.html', 'utf8');

// Cleanly rebuild buildMatchCard without any duplicate ternary colon
h = h.replace(
  /function buildMatchCard\(m\) \{[\s\S]*?async function loadMatches\(\)/,
  `function buildMatchCard(m) {
      const isJoined = currentUser && m.joinedUsers.includes(currentUser.id);
      const statusBadge = m.status === 'Upcoming' ? '<span class="badge b-up">UPCOMING</span>' : m.status === 'Started' ? '<span class="badge b-live">LIVE</span>' : '<span class="badge b-fin">FINISHED</span>';
      let actionArea = '';
      if (isJoined && m.status !== 'Finished') {
        actionArea = \`<div class="room-box">
          <p style="color:#34d399; font-weight:bold; font-size:12px;">✅ Joined! Room Details:</p>
          <div class="copy-row"><span style="font-size:13px;"><b>Room ID:</b> <span style="color:#fbbf24;">\${m.roomId}</span></span><button class="copy-btn" onclick="copyText('\${m.roomId}', this)">📋 Copy</button></div>
          <div class="copy-row"><span style="font-size:13px;"><b>Password:</b> <span style="color:#fbbf24;">\${m.roomPass}</span></span><button class="copy-btn" onclick="copyText('\${m.roomPass}', this)">📋 Copy</button></div>
        </div>\`;
      } else if (!isJoined && m.status === 'Upcoming') {
        actionArea = \`<button onclick="joinMatch('\${m.id}')">JOIN MATCH (₹\${m.entryFee})</button>\`;
      }
      return \`
        <div class="card">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
            <div style="display:flex; align-items:center; gap:9px;">
              <div class="mode-thumb \${getModeThumbClass(m.category)}"></div>
              <h4 style="color:#fff; line-height:1.2;">\${m.title}</h4>
            </div>
            <div style="text-align:right; flex-shrink:0;"><span class="badge b-type">\${m.category || 'Battle Royal'} • \${m.type}</span><div style="margin-top:3px;">\${statusBadge}</div></div>
          </div>
          <p style="font-size:12px; color:#94a3b8; margin-top:6px;">📅 \${m.time} | 👥 Slots: \${m.joinedUsers.length}/\${m.maxSlots || 48}</p>
          <div class="grid">
            <div><span style="color:#94a3b8; font-size:10px;">PRIZE POOL</span><br><b style="color:#fbbf24;">₹\${m.prizePool}</b></div>
            <div><span style="color:#94a3b8; font-size:10px;">PER KILL</span><br><b style="color:#34d399;">₹\${m.perKill}</b></div>
            <div><span style="color:#94a3b8; font-size:10px;">ENTRY FEE</span><br><b style="color:#38bdf8;">₹\${m.entryFee}</b></div>
          </div>
          \${actionArea}
          \${m.winnerInfo ? \`<div style="background:#0c0c0f; padding:8px; border-radius:8px; margin-top:8px; border:1px solid #fbbf2444; font-size:12px; color:#fbbf24;">🏆 \${m.winnerInfo}</div>\` : ''}
        </div>
      \`;
    }

    async function loadMatches()`
);

fs.writeFileSync('public/index.html', h);
const s1 = h.match(/<script>([\s\S]*?)<\/script>/)[1];
new (require('vm').Script)(s1);
console.log('100% SYNTAX VERIFIED ZERO ERRORS!');
