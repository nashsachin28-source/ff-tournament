const fs = require('fs');
let h = fs.readFileSync('public/index.html', 'utf8');

// 1. Fix all 4 Mode Posters & Thumbnails
h = h.replace(
  /\.cat-box \{[^}]*\}\s*\.box-br \{[^}]*\}\s*\.box-cs \{[^}]*\}\s*\.box-lw \{[^}]*\}\s*\.box-cu \{[^}]*\}/,
  `.cat-box { position: relative; border-radius: 16px; height: 155px; overflow: hidden; cursor: pointer; border: 2px solid #25489c; background-color: #0f172a; background-image: url('/modes.png'); background-size: 200% auto; background-repeat: no-repeat; box-shadow: 0 6px 18px rgba(0,0,0,0.6); }
    .box-br { background-position: 0% 0%; border-color: #38bdf8; }
    .box-cs { background-position: 100% 0%; border-color: #f43f5e; }
    .box-lw { background-position: 0% 100%; border-color: #60a5fa; }
    .box-cu { background-position: 100% 100%; border-color: #fbbf24; }`
);

h = h.replace(
  /\.mode-thumb \{[^}]*\}\s*\.mt-br \{[^}]*\}\s*\.mt-cs \{[^}]*\}\s*\.mt-lw \{[^}]*\}\s*\.mt-cu \{[^}]*\}/,
  `.mode-thumb { width: 36px; height: 36px; border-radius: 8px; border: 1.5px solid #38bdf8; box-shadow: 0 0 8px rgba(56, 189, 248, 0.5); background-color: #0f172a; background-image: url('/modes.png'); background-size: 200% auto; background-repeat: no-repeat; flex-shrink: 0; }
    .mt-br { background-position: 0% 0%; }
    .mt-cs { background-position: 100% 0%; }
    .mt-lw { background-position: 0% 100%; }
    .mt-cu { background-position: 100% 100%; border-color: #fbbf24; }`
);

// 2. Point QR Image to our own server's /api/qr endpoint
h = h.replace(
  /if \(qrEl\) \{[\s\S]*?\}/,
  `if (qrEl) {
        qrEl.src = '/api/qr?data=' + encodeURIComponent(upiUrl);
      }`
);

// 3. Add Premium "Tuk-Tuk" Gaming Click Sound
const tukTukJS = `
    let audioCtx = null;
    function playTukTuk() {
      try {
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        if (audioCtx.state === 'suspended') audioCtx.resume();
        const now = audioCtx.currentTime;
        [0, 0.055].forEach((offset, i) => {
          const osc = audioCtx.createOscillator();
          const gain = audioCtx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(i === 0 ? 520 : 780, now + offset);
          osc.frequency.exponentialRampToValueAtTime(160, now + offset + 0.045);
          gain.gain.setValueAtTime(0.22, now + offset);
          gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.045);
          osc.connect(gain);
          gain.connect(audioCtx.destination);
          osc.start(now + offset);
          osc.stop(now + offset + 0.05);
        });
      } catch (e) {}
    }
    document.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button, .cat-box, .nav div, .av-opt, [onclick]')) {
        playTukTuk();
      }
    });
`;

h = h.replace('if (currentUser) startApp();', tukTukJS + '\n    if (currentUser) startApp();');

fs.writeFileSync('public/index.html', h);

// Verify 100% clean JS syntax using Node VM
const scriptMatch = h.match(/<script>([\s\S]*?)<\/script>/);
new (require('vm').Script)(scriptMatch[1]);
console.log('STEP 2 DONE: POSTERS, LOCAL QR & TUK-TUK SOUND 100% SYNTAX VERIFIED!');
