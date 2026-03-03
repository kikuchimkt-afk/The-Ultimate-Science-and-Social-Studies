// ============================================================
// 中学 一問一答 - アプリケーションロジック
// ============================================================

const app = document.getElementById('app');

// --- State ---
const state = {
  screen: 'home',
  mode: 'normal',      // 'normal' or 'quest'
  subjectId: null,
  gradeId: null,
  unitId: null,
  currentQ: 0,
  answers: [],
  questions: [],
  allQuestions: [],
  qStates: [],
  accentColor: '#2e7d32',
  questSelectedNode: null  // currently selected node on quest map
};

// --- Password Control ---
// パスワードを変更するには下記ハッシュを新しいパスワードのSHA-256ハッシュに置き換えてください
// 現在のパスワード: 54834646
const PASSWORD_HASH = '48be7791dece14d71d6da48fdad7bc4fe80bf84a817ec85cdefca21751b2c617';

async function sha256(text) {
  const data = new TextEncoder().encode(text);
  const hash = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, '0')).join('');
}

function isUnlocked() {
  return localStorage.getItem('app_unlocked') === 'yes';
}

function isUnitFree(chapterUnits, unit) {
  // 各チャプターの最初の問題あり単元だけ無料
  const firstWithQ = chapterUnits.find(u => u.questions.length > 0);
  return firstWithQ && firstWithQ.id === unit.id;
}

async function promptUnlock() {
  const pw = prompt('すべての単元を利用するにはパスワードを入力してください:');
  if (!pw) return;
  const hash = await sha256(pw);
  if (hash === PASSWORD_HASH) {
    localStorage.setItem('app_unlocked', 'yes');
    showUnlockCelebration();
    render();
  } else {
    alert('❌ パスワードが正しくありません。');
  }
}

function showUnlockCelebration() {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay unlock-celebration-overlay';
  overlay.innerHTML = `
    <div class="unlock-celebration">
      <div class="unlock-confetti" id="confettiCanvas"></div>
      <div class="unlock-icon-burst">🔓</div>
      <h2 class="unlock-title">おめでとうございます！</h2>
      <p class="unlock-subtitle">🎉 全問ロック解除！ 🎉</p>
      <p class="unlock-message">全問制覇をめざせ！<br>キミならできる！</p>
      <div class="unlock-badge-display">
        <span class="header-plan-badge unlimited" style="display:inline-flex;cursor:default;font-size:0.85rem;padding:8px 20px">🔓 Unlimited</span>
      </div>
      <p class="unlock-credit">by ベストワン藍住・北島中央</p>
      <button class="btn-primary unlock-close-btn" onclick="this.closest('.modal-overlay').remove()">さっそく始める！ →</button>
    </div>`;
  overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.remove(); });
  document.body.appendChild(overlay);
  // 紙吹雪アニメーション
  launchConfetti();
}

function launchConfetti() {
  const colors = ['#FF6B00', '#2ECC71', '#FFD700', '#E74C3C', '#9B59B6', '#3498DB', '#FF69B4'];
  const container = document.getElementById('confettiCanvas');
  if (!container) return;
  for (let i = 0; i < 60; i++) {
    const piece = document.createElement('div');
    piece.className = 'confetti-piece';
    piece.style.left = Math.random() * 100 + '%';
    piece.style.background = colors[Math.floor(Math.random() * colors.length)];
    piece.style.animationDelay = Math.random() * 2 + 's';
    piece.style.animationDuration = (2 + Math.random() * 2) + 's';
    const size = 6 + Math.random() * 6;
    piece.style.width = size + 'px';
    piece.style.height = size * (0.4 + Math.random() * 0.6) + 'px';
    container.appendChild(piece);
  }
}

function lockApp() {
  localStorage.removeItem('app_unlocked');
  render();
}

// --- Theme System ---
function getTheme() {
  return localStorage.getItem('qa_theme') || 'original';
}
function setTheme(name) {
  localStorage.setItem('qa_theme', name);
  document.body.classList.remove('theme-fortnite');
  if (name === 'fortnite') document.body.classList.add('theme-fortnite');
}

// --- Profile System ---
const AVATARS = ['👦', '👧', '🧑‍🎓', '🧑‍💻', '🦸', '🦹', '🐱', '🐶', '🐻', '🦊', '🦉', '🐲', '🌟', '🚀', '✨', '🌊', '🍀', '🎨'];

function getProfile() {
  return JSON.parse(localStorage.getItem('user_profile') || JSON.stringify({
    nick: 'プレイヤー',
    avatar: '👦',
    reward: 0
  }));
}

function saveProfile(p) { localStorage.setItem('user_profile', JSON.stringify(p)); }

function getLevel() {
  // Count total mastered questions across all subjects
  let total = 0;
  Object.values(SUBJECTS).forEach(s => {
    s.grades.forEach(g => {
      g.chapters.forEach(ch => {
        ch.units.forEach(u => {
          const d = getProgressData(s.id, g.id, u.id);
          total += (d.mastered || []).length;
        });
      });
    });
  });
  return Math.floor(total / 20) + 1; // Level up every 20 mastered
}

function getLevelTitle(lv) {
  if (lv >= 50) return 'マスター';
  if (lv >= 30) return '博士';
  if (lv >= 20) return '学者';
  if (lv >= 10) return '勉強家';
  if (lv >= 5) return '見習い';
  return '初心者';
}

// --- Streak System ---
function getStreak() {
  const data = JSON.parse(localStorage.getItem('streak_data') || '{"count":0,"lastDate":""}');
  return data;
}

function updateStreak() {
  const today = new Date().toISOString().slice(0, 10);
  const data = getStreak();
  if (data.lastDate === today) return data; // already counted today
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  if (data.lastDate === yesterday) {
    data.count += 1;
  } else {
    data.count = 1; // reset streak
  }
  data.lastDate = today;
  localStorage.setItem('streak_data', JSON.stringify(data));
  return data;
}

// --- Reward (Prize Money) System ---
function addReward(amount) {
  const p = getProfile();
  p.reward = (p.reward || 0) + amount;
  saveProfile(p);
}

// --- Chapter Order System (Science) ---
function getChapterOrder(subjectId, gradeId) {
  const key = `chapter_order_${subjectId}_${gradeId}`;
  const saved = localStorage.getItem(key);
  if (saved) return JSON.parse(saved);
  return null; // use default order
}

function saveChapterOrder(subjectId, gradeId, order) {
  const key = `chapter_order_${subjectId}_${gradeId}`;
  localStorage.setItem(key, JSON.stringify(order));
}

function getOrderedChapters(subjectId, gradeId) {
  const grade = getGrade(subjectId, gradeId);
  if (!grade) return [];
  const order = getChapterOrder(subjectId, gradeId);
  if (!order) return grade.chapters;
  // Reorder chapters by saved order (array of chapter names)
  const ordered = [];
  order.forEach(name => {
    const ch = grade.chapters.find(c => c.name === name);
    if (ch) ordered.push(ch);
  });
  // Add any chapters not in saved order
  grade.chapters.forEach(ch => {
    if (!ordered.includes(ch)) ordered.push(ch);
  });
  return ordered;
}

// --- Rank Helper ---
function getRankInfo(pct) {
  if (pct === 100) return { rank: 'S', cls: 'rank-s', emoji: '👑', label: 'パーフェクト！' };
  if (pct >= 80) return { rank: 'A', cls: 'rank-a', emoji: '🌟', label: 'すばらしい！' };
  if (pct >= 60) return { rank: 'B', cls: 'rank-b', emoji: '👍', label: 'よくできました！' };
  if (pct >= 40) return { rank: 'C', cls: 'rank-c', emoji: '💪', label: 'もう少し！' };
  return { rank: 'D', cls: 'rank-d', emoji: '💥', label: '再チャレンジ！' };
}

// --- Utilities ---
function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function generateChoices(question) {
  const distractors = question.d || [];
  return shuffle([question.a, ...distractors]);
}

// --- Navigation ---
function goHome() {
  state.screen = 'home';
  render();
}

function goSubject(subjectId) {
  const subject = SUBJECTS[subjectId];
  if (!subject || subject.grades.length === 0) return;
  state.screen = 'subject';
  state.subjectId = subjectId;
  state.gradeId = subject.grades[0].id;
  state.accentColor = subject.color;
  render();
}

function goGrade(gradeId) {
  state.gradeId = gradeId;
  render();
}

function showQuizModal(subjectId, gradeId, unitId) {
  const unit = getUnit(subjectId, gradeId, unitId);
  if (!unit || unit.questions.length === 0) return;
  const subject = SUBJECTS[subjectId];
  const best = getScore(subjectId, gradeId, unitId);
  const wrongIds = getSavedWrong(subjectId, gradeId, unitId);
  const hasScore = best !== null;
  const wrongBtn = wrongIds.length > 0
    ? `<button class="btn-secondary" onclick="this.closest('.modal-overlay').remove(); goQuizWrong('${subjectId}', ${gradeId}, ${unitId})">❌ 間違えた問題だけ (${wrongIds.length}問)</button>`
    : '';
  const resetBtn = hasScore
    ? `<button class="btn-secondary" style="color:var(--wrong)" onclick="resetProgress('${subjectId}', ${gradeId}, ${unitId}); this.closest('.modal-overlay').remove()">🔄 記録をリセット</button>`
    : '';
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal-content">
      <h3>${unit.name}</h3>
      <div class="modal-meta">
        <span>📝 ${unit.questions.length}問</span>
        ${hasScore ? `<span>🏆 最高 ${best}%</span>` : ''}
      </div>
      <div class="modal-btns">
        <button class="btn-primary" onclick="this.closest('.modal-overlay').remove(); goQuiz('${subjectId}', ${gradeId}, ${unitId}, false)">📋 順番通りに始める →</button>
        <button class="btn-secondary" onclick="this.closest('.modal-overlay').remove(); goQuiz('${subjectId}', ${gradeId}, ${unitId}, true)">🎲 ランダムで始める</button>
        ${wrongBtn}
        ${resetBtn}
        <button class="btn-secondary" onclick="this.closest('.modal-overlay').remove()">キャンセル</button>
      </div>
    </div>`;
  overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.remove(); });
  document.body.appendChild(overlay);
}

function resetProgress(subjectId, gradeId, unitId) {
  const key = getProgressKey(subjectId, gradeId, unitId);
  localStorage.removeItem(key);
  render();
}

function goQuiz(subjectId, gradeId, unitId, shuffleMode) {
  const questions = getQuestions(subjectId, gradeId, unitId);
  if (!questions || questions.length === 0) return;
  state.screen = 'quiz';
  state.subjectId = subjectId;
  state.gradeId = gradeId;
  state.unitId = unitId;
  state.allQuestions = questions;
  state.questions = shuffleMode ? shuffle([...questions]) : [...questions];
  state.currentQ = 0;
  state.answers = new Array(questions.length).fill(null);
  state.qStates = state.questions.map(q => ({ choices: generateChoices(q), selectedIdx: null }));
  state.accentColor = SUBJECTS[subjectId].color;
  render();
}

function goResults() {
  state.screen = 'results';
  render();
}

// --- Data Helpers ---
function getGrade(subjectId, gradeId) {
  const s = SUBJECTS[subjectId];
  return s ? s.grades.find(g => g.id === gradeId) : null;
}

function getUnit(subjectId, gradeId, unitId) {
  const grade = getGrade(subjectId, gradeId);
  if (!grade) return null;
  for (const ch of grade.chapters) {
    const unit = ch.units.find(u => u.id === unitId);
    if (unit) return unit;
  }
  return null;
}

function getQuestions(subjectId, gradeId, unitId) {
  const unit = getUnit(subjectId, gradeId, unitId);
  return unit ? unit.questions : [];
}

function getImagePath(subjectId, gradeId, filename) {
  return `data/${subjectId}/grade${gradeId}/images/${filename}`;
}

// --- Progress (累積マスター方式) ---
function getProgressKey(s, g, u) { return `qa_${s}_${g}_${u}`; }

function getProgressData(s, g, u) {
  return JSON.parse(localStorage.getItem(getProgressKey(s, g, u)) || '{"mastered":[]}');
}

// 正解→masteredに追加、不正解→masteredから削除
function updateMastered(subjectId, gradeId, unitId, questions, answers) {
  const key = getProgressKey(subjectId, gradeId, unitId);
  const data = getProgressData(subjectId, gradeId, unitId);
  const mastered = new Set(data.mastered || []);
  questions.forEach((q, i) => {
    if (answers[i] === true) mastered.add(q.q);
    else if (answers[i] === false) mastered.delete(q.q);
  });
  data.mastered = [...mastered];
  data.last = new Date().toISOString().slice(0, 10);
  localStorage.setItem(key, JSON.stringify(data));
}

function getScore(s, g, u) {
  const data = getProgressData(s, g, u);
  const mastered = data.mastered || [];
  if (mastered.length === 0 && !data.last) return null; // 未挑戦
  const unit = getUnit(s, g, u);
  if (!unit || unit.questions.length === 0) return null;
  return Math.round((mastered.length / unit.questions.length) * 100);
}

function getSavedWrong(s, g, u) {
  const data = getProgressData(s, g, u);
  const mastered = new Set(data.mastered || []);
  if (!data.last) return []; // 未挑戦
  const unit = getUnit(s, g, u);
  if (!unit) return [];
  return unit.questions.filter(q => !mastered.has(q.q)).map(q => q.q);
}

// --- Rendering ---
function render() {
  switch (state.screen) {
    case 'home': renderHome(); break;
    case 'subject': renderSubject(); break;
    case 'quest': renderQuestMap(); break;
    case 'quiz': renderQuiz(); break;
    case 'results': renderResults(); break;
  }
  window.scrollTo(0, 0);
}

function renderHome() {
  const profile = getProfile();
  const lv = getLevel();
  const streak = getStreak();

  const cards = Object.values(SUBJECTS).map(s => {
    const hasData = s.grades.length > 0;
    const totalQ = hasData ? s.grades.reduce((sum, g) =>
      sum + g.chapters.reduce((s2, ch) =>
        s2 + ch.units.reduce((s3, u) => s3 + u.questions.length, 0), 0), 0) : 0;
    const onclick = state.mode === 'quest'
      ? (hasData ? `goQuestSubject('${s.id}')` : '')
      : (hasData ? `goSubject('${s.id}')` : '');
    return `
      <div class="subject-card ${hasData ? '' : 'disabled'}"
           onclick="${onclick}">
        <div class="icon-circle" style="background:${s.bgLight}">${s.icon}</div>
        <div class="card-content">
          <div class="name" style="color:${s.color}">${s.name}</div>
          <div class="badge">${hasData ? totalQ + ' 問' : '準備中'}</div>
        </div>
        <span class="card-arrow">→</span>
      </div>`;
  }).join('');

  app.innerHTML = `
    <div class="profile-bar" onclick="showProfileModal()">
      <div class="profile-avatar">${profile.avatar}</div>
      <div class="profile-info">
        <div class="profile-nick">${profile.nick}</div>
        <div class="profile-level">Lv.${lv} ${getLevelTitle(lv)}</div>
      </div>
      <div class="profile-stats-row">
        <span class="streak-badge">🔥 ${streak.count}日</span>
        <span class="reward-badge">💰 ${profile.reward}G</span>
      </div>
    </div>
    <div class="home-hero">
      <div class="hero-badge">中学 一問一答</div>
      <h1 class="hero-main">解けるたびに、<br>強くなる。</h1>
      <p class="hero-sub">毎日5分で、テストに差がつく。</p>
    </div>
    <div class="mode-selector">
      <button class="mode-btn ${state.mode === 'normal' ? 'active' : ''}" onclick="state.mode='normal'; render()">📋 通常モード</button>
      <button class="mode-btn ${state.mode === 'quest' ? 'active' : ''}" onclick="state.mode='quest'; render()">🗺️ クエストモード</button>
    </div>
    <div class="subject-grid">${cards}</div>`;
}

function renderSubject() {
  const subject = SUBJECTS[state.subjectId];
  const grade = getGrade(state.subjectId, state.gradeId);

  const tabs = subject.grades.map(g =>
    `<button class="grade-tab ${g.id === state.gradeId ? 'active' : ''}"
             onclick="goGrade(${g.id})">${g.name}</button>`
  ).join('');

  const chapters = grade ? getOrderedChapters(state.subjectId, state.gradeId).map(ch => {
    const units = ch.units.map(u => {
      const hasQ = u.questions.length > 0;
      const unlocked = isUnlocked();
      const free = isUnitFree(ch.units, u);
      const locked = hasQ && !unlocked && !free;
      const best = getScore(state.subjectId, state.gradeId, u.id);
      const scoreHtml = (!locked && best !== null)
        ? `<span class="unit-score" style="background:${best >= 80 ? 'var(--correct-bg);color:var(--correct)' : best >= 50 ? '#fff8e1;color:#f57f17' : 'var(--wrong-bg);color:var(--wrong)'}">${best}%</span>`
        : '';
      const printBtn = (hasQ && !locked) ? `<button class="btn-print" onclick="event.stopPropagation(); printTest('${state.subjectId}', ${state.gradeId}, ${u.id})" title="テスト印刷">🖨</button>` : '';
      const lockIcon = locked ? '<span class="lock-icon">🔒</span>' : '';
      const clickAction = locked ? 'promptUnlock()' : (hasQ ? `showQuizModal('${state.subjectId}', ${state.gradeId}, ${u.id})` : '');
      return `
        <div class="unit-item ${hasQ ? '' : 'empty'} ${locked ? 'locked' : ''}"
             onclick="${clickAction}">
          <div class="unit-num" style="border-color:${hasQ ? (locked ? 'var(--text-muted)' : subject.color) : 'var(--text-muted)'}; color:${hasQ ? (locked ? 'var(--text-muted)' : subject.color) : 'var(--text-muted)'}">
            ${u.id}
          </div>
          <div class="unit-info">
            <div class="unit-name">${u.name}</div>
            <div class="unit-meta">${hasQ ? (locked ? '🔒 ロック中' : u.questions.length + ' 問') : '準備中'}</div>
          </div>
          ${scoreHtml}
          ${lockIcon}
          ${printBtn}
        </div>`;
    }).join('');
    return `
      <div class="chapter-section">
        <div class="chapter-header">
          <span class="icon">${ch.icon}</span>
          <span class="name">${ch.name}</span>
        </div>
        <div class="unit-list">${units}</div>
      </div>`;
  }).join('') : '<div class="empty-state"><span class="icon">📚</span><p>準備中です</p></div>';

  const unlockBtn = isUnlocked()
    ? `<button class="header-plan-badge unlimited" onclick="lockApp()" title="ロックする">🔓 Unlimited</button>`
    : `<button class="header-plan-badge limited" onclick="promptUnlock()" title="ロック解除">🔒 Limited</button>`;

  const orderBtn = (state.subjectId === 'science' && grade) ? `<button class="btn-print" onclick="showChapterOrderModal()" title="履修順序設定" style="font-size:0.9rem">↕️</button>` : '';

  app.innerHTML = `
    <div class="header">
      <button class="header-back" onclick="goHome()">←</button>
      <span class="header-title" style="color:${subject.color}">${subject.icon} ${subject.name}</span>
      ${orderBtn}
      ${unlockBtn}
    </div>
    ${subject.grades.length > 1 ? `<div class="grade-tabs">${tabs}</div>` : ''}
    ${chapters}
    <div style="height:30px"></div>`;
}

function renderQuiz() {
  const subject = SUBJECTS[state.subjectId];
  const unit = getUnit(state.subjectId, state.gradeId, state.unitId);
  const q = state.questions[state.currentQ];
  const qs = state.qStates[state.currentQ];
  const progress = ((state.currentQ + 1) / state.questions.length) * 100;
  const answered = qs.selectedIdx !== null;

  let imageHtml = '';
  if (q.img) {
    const imgPath = getImagePath(state.subjectId, state.gradeId, q.img);
    imageHtml = `
      <div class="question-image">
        <img src="${imgPath}" alt="問題の図" onerror="this.parentElement.style.display='none'">
      </div>`;
  }

  const labels = ['A', 'B', 'C', 'D'];
  const choicesHtml = qs.choices.map((choice, i) => {
    let cls = 'choice-btn';
    let icon = '';
    if (answered) {
      cls += ' answered';
      if (choice === q.a) {
        cls += ' correct';
        icon = '<span class="choice-icon">✓</span>';
      } else if (i === qs.selectedIdx) {
        cls += ' wrong';
        icon = '<span class="choice-icon">✗</span>';
      } else {
        cls += ' dimmed';
      }
    }
    return `
      <button class="${cls}" onclick="selectAnswer(${i})">
        <span class="choice-label">${labels[i]}</span>
        <span class="choice-text">${choice}</span>
        ${icon}
      </button>`;
  }).join('');

  let feedbackHtml = '';
  if (answered && q.e) {
    const isCorrect = qs.choices[qs.selectedIdx] === q.a;
    feedbackHtml = `
      <div class="explanation ${isCorrect ? 'correct' : 'wrong'}">
        <strong>${isCorrect ? '✅ 正解！' : '❌ 不正解'}</strong>
        💡 ${q.e}
      </div>`;
  }

  // ナビゲーションボタン
  let navHtml = '';
  if (answered) {
    const isFirst = state.currentQ === 0;
    const isLast = state.currentQ === state.questions.length - 1;
    const allAnswered = state.qStates.every(s => s.selectedIdx !== null);

    navHtml = `<div class="btn-row">`;
    if (!isFirst) {
      navHtml += `<button class="btn-secondary" onclick="goPrevQ()">← 前へ</button>`;
    }
    if (isLast && allAnswered) {
      navHtml += `<button class="btn-primary" onclick="goResults()">結果を見る →</button>`;
    } else {
      navHtml += `<button class="btn-primary" onclick="goNextQ()"${isLast ? ' disabled' : ''}>次の問題 →</button>`;
    }
    navHtml += `</div>`;
  }

  app.innerHTML = `
    <div class="header">
      <button class="header-back" onclick="confirmExit()">✕</button>
      <span class="header-title">${unit.name}</span>
      <span class="header-right">${state.currentQ + 1} / ${state.questions.length}</span>
    </div>
    <div class="quiz-progress">
      <div class="progress-bar">
        <div class="progress-fill" style="width:${progress}%; background:${subject.color}"></div>
      </div>
    </div>
    <div class="question-card">
      <div class="question-label" style="color:${subject.color}">Q${state.currentQ + 1}</div>
      <div class="question-text">${q.q}</div>
      ${imageHtml}
    </div>
    <div class="choices">${choicesHtml}</div>
    ${feedbackHtml}
    ${navHtml}`;
}

function renderResults() {
  const subject = SUBJECTS[state.subjectId];
  const correct = state.answers.filter(a => a === true).length;
  const total = state.questions.length;
  const pct = Math.round((correct / total) * 100);

  updateMastered(state.subjectId, state.gradeId, state.unitId, state.questions, state.answers);
  updateStreak(); // update consecutive day streak

  const masteredData = getProgressData(state.subjectId, state.gradeId, state.unitId);
  const totalUnit = state.allQuestions.length;
  const masteredCount = (masteredData.mastered || []).length;
  const overallPct = Math.round((masteredCount / totalUnit) * 100);

  const ri = getRankInfo(pct);
  const stars = pct === 100 ? '⭐⭐⭐' : pct >= 80 ? '⭐⭐☆' : pct >= 50 ? '⭐☆☆' : '☆☆☆';
  const profile = getProfile();
  const streak = getStreak();

  // Calculate reward based on mode
  let rewardEarned = 0;
  let rewardNote = '';
  if (state.mode === 'quest') {
    // Quest mode: 10G per correct + streak bonus
    const baseReward = correct * 10;
    let streakBonus = 0;
    if (streak.count >= 7) streakBonus = 50 + 30 * 3 + 20 * (streak.count - 6);
    else if (streak.count >= 4) streakBonus = 50 + 30 * (streak.count - 3);
    else if (streak.count >= 3) streakBonus = 50;
    rewardEarned = baseReward + streakBonus;
  } else {
    // Normal mode: 50G only if 100% correct, max 3 units per day
    if (pct === 100) {
      const today = new Date().toISOString().slice(0, 10);
      const dailyData = JSON.parse(localStorage.getItem('normal_daily_reward') || '{"date":"","count":0}');
      if (dailyData.date !== today) { dailyData.date = today; dailyData.count = 0; }
      if (dailyData.count < 3) {
        rewardEarned = 50;
        dailyData.count += 1;
        localStorage.setItem('normal_daily_reward', JSON.stringify(dailyData));
        rewardNote = `（本日 ${dailyData.count}/3 単元済）`;
      } else {
        rewardNote = '（本日のゴールド獲得上限3単元に達しました）';
      }
    }
  }

  const wrongItems = state.questions
    .map((q, i) => ({ ...q, idx: i }))
    .filter((_, i) => state.answers[i] === false)
    .map(q => `
      <div style="text-align:left;padding:10px 0;border-bottom:1px solid var(--border);font-size:0.85rem">
        <div style="font-weight:600">Q${q.idx + 1}. ${q.q}</div>
        <div style="color:var(--accent);font-weight:700;margin-top:4px">→ ${q.a}</div>
      </div>`).join('');

  const wrongSection = wrongItems ? `
    <div style="background:var(--bg-card);border:2px solid var(--border);border-radius:var(--radius);padding:18px;margin-bottom:16px">
      <div style="font-weight:800;margin-bottom:8px">❌ 間違えた問題</div>
      ${wrongItems}
    </div>` : '';

  const rewardDisplay = rewardEarned > 0
    ? `+${rewardEarned}G`
    : (state.mode === 'normal' && pct < 100 ? '---' : '0G');

  app.innerHTML = `
    <div style="height:20px"></div>
    <div class="result-card">
      <div class="rank-container">
        <div class="rank-badge ${ri.cls}">${ri.rank}
          ${pct >= 80 ? '<span class="rank-sparkle">✨</span>' : ''}
        </div>
      </div>
      <div class="result-title">${ri.emoji} ${ri.label}</div>
      <div class="result-stars">${stars}</div>
      <div style="font-size:0.75rem;color:var(--text-muted);text-transform:uppercase;font-weight:700;letter-spacing:0.06em">合計スコア</div>
      <div class="result-score">${correct}<span style="font-size:1.2rem;color:var(--text-muted)"> / ${total}</span></div>
      <div class="result-detail">${pct}% 正解</div>
      <div class="result-stats">
        <div class="stat-item">
          <div class="stat-value">${overallPct}%</div>
          <div class="stat-label">マスター率</div>
        </div>
        <div class="stat-item">
          <div class="stat-value">🔥 ${streak.count}</div>
          <div class="stat-label">連続日数</div>
        </div>
        <div class="stat-item">
          <div class="stat-value">${rewardDisplay}</div>
          <div class="stat-label">獲得G</div>
        </div>
      </div>
      ${rewardNote ? `<div style="font-size:0.72rem;color:var(--text-muted);margin-top:4px">${rewardNote}</div>` : ''}
    </div>
    <button class="btn-primary" onclick="retryQuiz()" style="margin-bottom:10px">もう一度チャレンジ →</button>
    <div class="btn-row">
      ${wrongItems ? `<button class="btn-secondary" onclick="retryWrong()">❌ 間違えだけ</button>` : ''}
      <button class="btn-secondary" onclick="state.screen=state.mode==='quest'?'quest':'subject'; render()">🏠 戻る</button>
    </div>
    ${wrongSection}
    <div style="height:30px"></div>`;

  // Add reward automatically
  if (rewardEarned > 0) addReward(rewardEarned);
}

// --- Quiz Logic ---
function selectAnswer(idx) {
  const qs = state.qStates[state.currentQ];
  if (qs.selectedIdx !== null) return;
  qs.selectedIdx = idx;
  const q = state.questions[state.currentQ];
  state.answers[state.currentQ] = qs.choices[idx] === q.a;
  saveProgressSoFar();
  renderQuiz();
}

// 回答ごとに即時保存（中断してもデータが残る）
function saveProgressSoFar() {
  updateMastered(state.subjectId, state.gradeId, state.unitId, state.questions, state.answers);
}

function goNextQ() {
  if (state.currentQ + 1 < state.questions.length) {
    state.currentQ++;
    renderQuiz();
  }
}

function goPrevQ() {
  if (state.currentQ > 0) {
    state.currentQ--;
    renderQuiz();
  }
}

function retryQuiz() {
  goQuiz(state.subjectId, state.gradeId, state.unitId, false);
}

function retryWrong() {
  const wrongQs = state.questions.filter((_, i) => state.answers[i] === false);
  if (wrongQs.length === 0) return;
  state.screen = 'quiz';
  state.questions = wrongQs;
  state.currentQ = 0;
  state.answers = new Array(wrongQs.length).fill(null);
  state.qStates = wrongQs.map(q => ({ choices: generateChoices(q), selectedIdx: null }));
  render();
}

function goQuizWrong(subjectId, gradeId, unitId) {
  const allQ = getQuestions(subjectId, gradeId, unitId);
  const wrongTexts = getSavedWrong(subjectId, gradeId, unitId);
  const wrongQs = allQ.filter(q => wrongTexts.includes(q.q));
  if (wrongQs.length === 0) return;
  state.screen = 'quiz';
  state.subjectId = subjectId;
  state.gradeId = gradeId;
  state.unitId = unitId;
  state.allQuestions = allQ;
  state.questions = wrongQs;
  state.currentQ = 0;
  state.answers = new Array(wrongQs.length).fill(null);
  state.qStates = wrongQs.map(q => ({ choices: generateChoices(q), selectedIdx: null }));
  state.accentColor = SUBJECTS[subjectId].color;
  render();
}

function confirmExit() {
  const answeredCount = state.qStates.filter(s => s.selectedIdx !== null).length;
  if (answeredCount > 0) {
    if (confirm('クイズを中断しますか？')) {
      state.screen = state.mode === 'quest' ? 'quest' : 'subject';
      render();
    }
  } else {
    state.screen = state.mode === 'quest' ? 'quest' : 'subject';
    render();
  }
}

// ============================================================
// QUEST MODE
// ============================================================

// --- Quest XP ---
function getQuestData() {
  return JSON.parse(localStorage.getItem('quest_data') || '{"xp":0}');
}

function saveQuestData(data) {
  localStorage.setItem('quest_data', JSON.stringify(data));
}

function addXP(amount) {
  const data = getQuestData();
  data.xp = (data.xp || 0) + amount;
  saveQuestData(data);
}

function getQuestStars(subjectId, gradeId, unitId) {
  const score = getScore(subjectId, gradeId, unitId);
  if (score === null) return 0;
  if (score >= 100) return 3;
  if (score >= 80) return 2;
  if (score >= 50) return 1;
  return 0;
}

function starsToText(n) {
  return '⭐'.repeat(n) + '☆'.repeat(3 - n);
}

// Get all units with questions for a subject+grade, flattened in chapter order
function getQuestUnits(subjectId, gradeId) {
  const grade = getGrade(subjectId, gradeId);
  if (!grade) return [];
  const chapters = getOrderedChapters(subjectId, gradeId);
  const units = [];
  chapters.forEach(ch => {
    ch.units.forEach(u => {
      if (u.questions.length > 0) {
        units.push({ ...u, chapterName: ch.name, chapterIcon: ch.icon });
      }
    });
  });
  return units;
}

// Determine which units are unlocked in quest mode
// Rule: first unit always unlocked; next unlocked if previous has stars
// BUT if app is not unlocked (password), only first unit is accessible
function getQuestProgress(subjectId, gradeId) {
  const units = getQuestUnits(subjectId, gradeId);
  let currentIdx = 0;
  if (isUnlocked()) {
    for (let i = 0; i < units.length; i++) {
      const stars = getQuestStars(subjectId, gradeId, units[i].id);
      if (stars > 0) {
        currentIdx = i + 1;
      } else {
        break;
      }
    }
  }
  return { units, currentIdx: Math.min(currentIdx, units.length - 1) };
}

function goQuestSubject(subjectId) {
  const subject = SUBJECTS[subjectId];
  if (!subject || subject.grades.length === 0) return;
  state.screen = 'quest';
  state.subjectId = subjectId;
  state.gradeId = subject.grades[0].id;
  state.accentColor = subject.color;
  state.questSelectedNode = null;
  render();
}

function questSelectNode(idx) {
  state.questSelectedNode = idx;
  renderQuestMap();
  // Scroll to detail card
  setTimeout(() => {
    const detail = document.getElementById('quest-detail');
    if (detail) detail.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, 50);
}

function goQuestQuiz(unitId) {
  goQuiz(state.subjectId, state.gradeId, unitId, true);
}

function renderQuestMap() {
  const subject = SUBJECTS[state.subjectId];
  const { units, currentIdx } = getQuestProgress(state.subjectId, state.gradeId);
  const questData = getQuestData();
  const selIdx = state.questSelectedNode !== null ? state.questSelectedNode : currentIdx;

  // Grade selector
  const gradeBtns = subject.grades.length > 1 ? `
    <div class="quest-grade-selector">
      ${subject.grades.map(g => `
        <button class="quest-grade-btn ${g.id === state.gradeId ? 'active' : ''}"
                onclick="state.gradeId=${g.id}; state.questSelectedNode=null; renderQuestMap()">${g.name}</button>
      `).join('')}
    </div>` : '';

  // Map nodes
  let mapHtml = '';
  units.forEach((u, i) => {
    const stars = getQuestStars(state.subjectId, state.gradeId, u.id);
    const isCompleted = stars > 0;
    const isCurrent = i === currentIdx && !isCompleted;
    const isLocked = i > currentIdx;
    const isSelected = i === selIdx;

    let nodeCls = 'quest-node';
    if (isCompleted) nodeCls += ' completed';
    else if (isCurrent || i === currentIdx) nodeCls += ' current';
    else if (isLocked) nodeCls += ' locked';

    const nodeContent = isCompleted ? '✓' : (isLocked ? '🔒' : '▶');
    const currentBadge = (i === currentIdx && !isCompleted) ? '<span class="quest-current-badge">現在</span>' : '';

    // Connector before this node (except first)
    if (i > 0) {
      const connectorCls = i <= currentIdx ? 'active' : 'locked';
      mapHtml += `<div class="quest-connector ${connectorCls}"></div>`;
    }

    const clickAction = isLocked ? '' : `questSelectNode(${i})`;
    mapHtml += `
      <div class="quest-node-wrapper" onclick="${clickAction}" style="${isSelected ? 'opacity:1' : ''}">
        <div class="${nodeCls}" style="${isSelected ? 'transform:scale(1.1)' : ''}">
          ${nodeContent}
          ${currentBadge}
        </div>
        <div class="quest-node-info">
          <div class="quest-node-name">${u.name}</div>
          ${isCompleted ? `<div class="quest-node-stars">${starsToText(stars)}</div>` : ''}
          ${isLocked ? '<div class="quest-node-meta">🔒 ロック中</div>' : ''}
          ${(!isCompleted && !isLocked) ? `<div class="quest-node-meta">${u.questions.length}問</div>` : ''}
        </div>
      </div>`;
  });

  // Detail card for selected node
  let detailHtml = '';
  if (selIdx !== null && selIdx < units.length) {
    const selUnit = units[selIdx];
    const selStars = getQuestStars(state.subjectId, state.gradeId, selUnit.id);
    const selScore = getScore(state.subjectId, state.gradeId, selUnit.id);
    const isLocked = selIdx > currentIdx;

    detailHtml = `
      <div class="quest-detail" id="quest-detail">
        <div class="quest-detail-level">レベル ${selIdx + 1}</div>
        <div class="quest-detail-header">
          <div class="quest-detail-title">${selUnit.name}</div>
          <div class="quest-detail-icon" style="background:${subject.bgLight}">${subject.icon}</div>
        </div>
        <div class="quest-detail-stats">
          <div class="quest-detail-stat">
            <div class="quest-detail-stat-label">ベストスコア</div>
            <div class="quest-detail-stat-value">${selScore !== null ? selScore + '%' : '---'}</div>
          </div>
          <div class="quest-detail-stat">
            <div class="quest-detail-stat-label">問題数</div>
            <div class="quest-detail-stat-value">${selUnit.questions.length}</div>
          </div>
          <div class="quest-detail-stat">
            <div class="quest-detail-stat-label">星</div>
            <div class="quest-detail-stat-value">${starsToText(selStars)}</div>
          </div>
        </div>
        ${isLocked
        ? '<div style="text-align:center;color:var(--text-muted);font-size:0.85rem;padding:8px 0">🔒 前のレベルをクリアして解放しよう！</div>'
        : `<button class="btn-primary" onclick="goQuestQuiz(${selUnit.id})">クエスト開始 →</button>`
      }
      </div>`;
  }

  // Count total stars
  const totalStars = units.reduce((sum, u) => sum + getQuestStars(state.subjectId, state.gradeId, u.id), 0);
  const maxStars = units.length * 3;

  const orderBtn = (state.subjectId === 'science') ? `<button class="btn-print" onclick="showChapterOrderModal()" title="履修順序設定" style="font-size:0.9rem">↕️</button>` : '';

  app.innerHTML = `
    <div class="quest-header">
      <div class="quest-header-left">
        <button class="header-back" onclick="goHome()">←</button>
        <span class="header-title" style="color:${subject.color}">${subject.icon} ${subject.name}</span>
        ${orderBtn}
      </div>
      <div class="quest-xp-badge">⭐ ${totalStars}/${maxStars}</div>
    </div>
    ${gradeBtns}
    <div class="quest-map">
      ${mapHtml}
    </div>
    ${detailHtml}
    <div style="height:30px"></div>`;
}

// --- Keyboard Support ---
document.addEventListener('keydown', (e) => {
  if (state.screen !== 'quiz') return;
  const qs = state.qStates[state.currentQ];

  if (qs.selectedIdx === null) {
    // 未回答: 1-4 or a-d で選択
    const keyMap = { '1': 0, '2': 1, '3': 2, '4': 3, 'a': 0, 'b': 1, 'c': 2, 'd': 3 };
    if (e.key in keyMap) {
      e.preventDefault();
      selectAnswer(keyMap[e.key]);
    }
  } else {
    // 回答済み: ← → で前後移動
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      goNextQ();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      goPrevQ();
    }
  }
});

// --- Print Test ---
function printTest(subjectId, gradeId, unitId) {
  const unit = getUnit(subjectId, gradeId, unitId);
  if (!unit || unit.questions.length === 0) return;
  const subject = SUBJECTS[subjectId];
  const questions = unit.questions;
  const pointsPer = Math.round(100 / questions.length);

  let questionsHtml = '';
  const imgFirstUsed = {};
  questions.forEach((q, i) => {
    const qText = q.q.replace('【図】', '');
    let imgHtml = '';
    if (q.img) {
      if (!imgFirstUsed[q.img]) {
        imgFirstUsed[q.img] = i + 1;
        const imgPath = getImagePath(subjectId, gradeId, q.img);
        const imgMaxH = subjectId === 'geography' ? '270px' : (subjectId === 'civics' ? '200px' : '135px');
        imgHtml = `<img src="${imgPath}" style="max-height:${imgMaxH}; margin:6px 0;">`;
      } else {
        imgHtml = `<div style="font-size:9pt; color:#666; margin:4px 0;">※ 問題(${imgFirstUsed[q.img]})の図を参照</div>`;
      }
    }
    questionsHtml += `
      <div class="test-q">
        <div class="test-q-num">(${i + 1})</div>
        <div class="test-q-body">
          <div>${qText}</div>
          ${imgHtml}
        </div>
        <div class="test-q-answer"></div>
      </div>`;
  });

  let answersHtml = '';
  questions.forEach((q, i) => {
    answersHtml += `<span class="ans-item">(${i + 1}) ${q.a}</span>`;
  });

  const html = `<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="UTF-8">
<base href="${location.href}">
<title>単元テスト - ${unit.name}</title>
<style>
  @page { size: A4 portrait; margin: 15mm 18mm 15mm 18mm; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: 'Yu Gothic', 'Hiragino Sans', sans-serif; font-size: 11pt; line-height: 1.6; color: #000; }
  .test-wrapper { display: flex; flex-direction: column; min-height: calc((297mm - 30mm) * 2); }
  .test-header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #000; padding-bottom: 10px; margin-bottom: 14px; }
  .test-title { font-size: 16pt; font-weight: bold; }
  .test-subtitle { font-size: 10pt; color: #555; }
  .test-info { text-align: right; font-size: 10pt; }
  .test-info .name-line { display: inline-block; border-bottom: 1px solid #000; width: 120px; margin-left: 4px; }
  .test-info .score-box { display: inline-block; border: 2px solid #000; padding: 2px 14px; margin-left: 10px; min-width: 70px; text-align: center; font-weight: bold; font-size: 12pt; }
  .test-meta { font-size: 9pt; color: #666; margin-bottom: 14px; text-align: right; }
  .test-q { display: flex; gap: 6px; margin-bottom: 12px; align-items: flex-start; }
  .test-q-num { font-weight: bold; min-width: 30px; flex-shrink: 0; padding-top: 1px; }
  .test-q-body { flex: 1; }
  .test-q-body img { display: block; max-height: ${subjectId === 'geography' ? '180px' : (subjectId === 'civics' ? '135px' : '90px')}; }
  .test-q-answer { width: 160px; border-bottom: 1px solid #999; flex-shrink: 0; margin-top: auto; margin-bottom: 2px; min-height: 20px; }
  .answers-section { margin-top: auto; padding-top: 10px; border-top: 1px dashed #999; }
  .answers-title { font-size: 9pt; font-weight: bold; color: #666; margin-bottom: 6px; }
  .answers-grid { display: flex; flex-wrap: wrap; gap: 2px 16px; font-size: 9pt; color: #444; }
  .ans-item { white-space: nowrap; }
  @media print { body { -webkit-print-color-adjust: exact; } }
</style>
</head>
<body>
  <div class="test-wrapper">
  <div class="test-header">
    <div>
      <div class="test-title">${unit.name}</div>
      <div class="test-subtitle">${subject.name} - 単元${unit.id}</div>
    </div>
    <div class="test-info">
      名前：<span class="name-line"></span>
      <span class="score-box">　　/ 100</span>
    </div>
  </div>
  <div class="test-meta">各${pointsPer}点 × ${questions.length}問</div>
  ${questionsHtml}
  <div class="answers-section">
    <div class="answers-title">【解答】</div>
    <div class="answers-grid">${answersHtml}</div>
  </div>
  </div>
</body>
</html>`;

  const win = window.open('', '_blank');
  win.document.write(html);
  win.document.close();
  setTimeout(() => win.print(), 500);
}

// --- Init ---
setTheme(getTheme());
render();

// ============================================================
// MODALS: Profile, Chapter Order, Reward
// ============================================================

function showProfileModal() {
  const p = getProfile();
  const lv = getLevel();
  const streak = getStreak();
  const currentTheme = getTheme();
  const avatarGrid = AVATARS.map(a =>
    `<div class="avatar-option ${a === p.avatar ? 'selected' : ''}" onclick="selectAvatar(this, '${a}')">${a}</div>`
  ).join('');

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal-content profile-modal">
      <h3 style="text-align:center">👤 プロフィール設定</h3>
      <label>ニックネーム</label>
      <input type="text" id="nick-input" value="${p.nick}" maxlength="12" placeholder="名前を入力">
      <label>アバター</label>
      <div class="avatar-grid">${avatarGrid}</div>
      <label>🎨 デザインテーマ</label>
      <div class="theme-selector">
        <div class="theme-option ${currentTheme === 'original' ? 'selected' : ''}" data-theme="original" onclick="selectTheme(this, 'original')">
          <div class="theme-option-check">✓</div>
          <div class="theme-option-preview theme-preview-original"></div>
          <div class="theme-option-name">☀️ オリジナル</div>
        </div>
        <div class="theme-option ${currentTheme === 'fortnite' ? 'selected' : ''}" data-theme="fortnite" onclick="selectTheme(this, 'fortnite')">
          <div class="theme-option-check">✓</div>
          <div class="theme-option-preview theme-preview-fortnite"></div>
          <div class="theme-option-name">🎮 フォートナイト</div>
        </div>
      </div>
      <div style="margin-top:16px;text-align:center">
        <div style="font-size:0.85rem;font-weight:800">💰 現在のゴールド: <strong style="color:var(--accent);font-size:1.1rem">${p.reward}G</strong></div>
        <div style="font-size:0.72rem;color:var(--text-muted);margin-top:4px">正解×10G + ストリークボーナス</div>
        <div style="font-size:0.75rem;color:var(--text-muted);margin-top:8px">レベル: Lv.${lv} ${getLevelTitle(lv)} ・ 🔥 ${streak.count}日連続</div>
        <button class="btn-secondary" style="margin-top:12px;font-size:0.78rem;color:var(--wrong)" onclick="deductReward()">💸 ゴールドを差し引く（講師用）</button>
      </div>
      <div class="modal-btns" style="margin-top:16px">
        <button class="btn-primary" onclick="saveProfileFromModal(this)">保存</button>
        <button class="btn-secondary" onclick="this.closest('.modal-overlay').remove()">キャンセル</button>
      </div>
    </div>`;
  overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.remove(); });
  document.body.appendChild(overlay);
}

function selectAvatar(el, avatar) {
  document.querySelectorAll('.avatar-option').forEach(o => o.classList.remove('selected'));
  el.classList.add('selected');
  el.dataset.avatar = avatar;
}

function selectTheme(el, themeName) {
  const container = el.closest('.theme-selector');
  container.querySelectorAll('.theme-option').forEach(o => o.classList.remove('selected'));
  el.classList.add('selected');
  setTheme(themeName);
}

function saveProfileFromModal(btn) {
  const overlay = btn.closest('.modal-overlay');
  const nick = overlay.querySelector('#nick-input').value.trim() || 'プレイヤー';
  const selected = overlay.querySelector('.avatar-option.selected');
  const avatar = selected ? selected.textContent : '👦';
  const selectedTheme = overlay.querySelector('.theme-option.selected');
  if (selectedTheme) setTheme(selectedTheme.dataset.theme);
  const p = getProfile();
  p.nick = nick;
  p.avatar = avatar;
  saveProfile(p);
  overlay.remove();
  render();
}

function deductReward() {
  // Close profile modal first
  const profOverlay = document.querySelector('.modal-overlay');
  if (profOverlay) profOverlay.remove();

  const p = getProfile();
  const current = p.reward || 0;

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal-content" style="text-align:center">
      <h3>🔐 講師認証</h3>
      <input type="password" id="reward-pw" placeholder="パスワード" style="width:100%;padding:12px;border:2px solid var(--border);border-radius:var(--radius-sm);font-size:1rem;font-family:var(--font);text-align:center;outline:none;margin-bottom:12px">
      <div id="reward-step2" style="display:none">
        <div style="font-size:0.85rem;font-weight:800;margin-bottom:8px">💰 保有: ${current}G</div>
        <div style="font-size:0.72rem;color:var(--text-secondary);margin-bottom:8px">追加: 正の数 ／ 差し引き: 負の数</div>
        <input type="number" id="reward-adjust" value="0" style="width:100%;padding:12px;border:2px solid var(--border);border-radius:var(--radius-sm);font-size:1.1rem;font-family:var(--font);text-align:center;font-weight:800;outline:none">
        <span style="font-weight:800;font-size:0.9rem"> G</span>
      </div>
      <div class="modal-btns" style="margin-top:16px">
        <button class="btn-primary" id="reward-confirm-btn" onclick="confirmDeductReward()">認証</button>
        <button class="btn-secondary" onclick="this.closest('.modal-overlay').remove()">キャンセル</button>
      </div>
    </div>`;
  overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.remove(); });
  document.body.appendChild(overlay);
  document.getElementById('reward-pw').focus();
}

function confirmDeductReward() {
  const pwInput = document.getElementById('reward-pw');
  const step2 = document.getElementById('reward-step2');
  const adjustInput = document.getElementById('reward-adjust');
  const btn = document.getElementById('reward-confirm-btn');

  // Step 1: verify password
  if (step2.style.display === 'none') {
    if (pwInput.value !== '5483') {
      pwInput.style.borderColor = 'var(--wrong)';
      pwInput.value = '';
      pwInput.placeholder = '❌ パスワードが違います';
      return;
    }
    // Show step 2
    pwInput.style.display = 'none';
    step2.style.display = 'block';
    btn.textContent = '確定';
    adjustInput.focus();
    return;
  }

  // Step 2: adjust gold
  const val = parseInt(adjustInput.value) || 0;
  if (val === 0) return;
  const p = getProfile();
  const current = p.reward || 0;
  let newReward = current + val;
  if (newReward < 0) newReward = 0;
  p.reward = newReward;
  saveProfile(p);
  const overlay = document.querySelector('.modal-overlay');
  if (overlay) overlay.remove();
  if (val > 0) {
    alert(`✅ ${val}Gを追加しました（合計: ${p.reward}G）`);
  } else {
    const deducted = Math.min(-val, current);
    alert(`✅ ${deducted}Gを差し引きました（残り: ${p.reward}G）`);
  }
  render();
}

function showChapterOrderModal() {
  const grade = getGrade(state.subjectId, state.gradeId);
  if (!grade) return;
  const currentOrder = getOrderedChapters(state.subjectId, state.gradeId);

  // Store order in a temp array
  window._tempOrder = currentOrder.map(ch => ch.name);

  function buildOrderList() {
    return window._tempOrder.map((name, i) => {
      const ch = grade.chapters.find(c => c.name === name);
      const icon = ch ? ch.icon : '';
      return `
        <div class="order-item">
          <span class="drag-handle">☰</span>
          <span>${icon} ${name}</span>
          <div class="order-arrows">
            <button onclick="moveChapterOrder(${i}, -1)" ${i === 0 ? 'disabled' : ''}>▲</button>
            <button onclick="moveChapterOrder(${i}, 1)" ${i === window._tempOrder.length - 1 ? 'disabled' : ''}>▼</button>
          </div>
        </div>`;
    }).join('');
  }

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.id = 'order-modal';
  overlay.innerHTML = `
    <div class="modal-content">
      <h3>↕️ 履修順序設定</h3>
      <p style="font-size:0.82rem;color:var(--text-secondary)">理科の章の学習順序を変更できます</p>
      <div class="order-list" id="order-list">${buildOrderList()}</div>
      <div class="modal-btns">
        <button class="btn-primary" onclick="saveChapterOrderFromModal()">保存</button>
        <button class="btn-secondary" onclick="this.closest('.modal-overlay').remove()">キャンセル</button>
      </div>
    </div>`;
  overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.remove(); });
  document.body.appendChild(overlay);
}

function moveChapterOrder(idx, dir) {
  const newIdx = idx + dir;
  if (newIdx < 0 || newIdx >= window._tempOrder.length) return;
  [window._tempOrder[idx], window._tempOrder[newIdx]] = [window._tempOrder[newIdx], window._tempOrder[idx]];
  // Re-render the list
  const grade = getGrade(state.subjectId, state.gradeId);
  const listEl = document.getElementById('order-list');
  if (listEl) {
    listEl.innerHTML = window._tempOrder.map((name, i) => {
      const ch = grade.chapters.find(c => c.name === name);
      const icon = ch ? ch.icon : '';
      return `
        <div class="order-item">
          <span class="drag-handle">☰</span>
          <span>${icon} ${name}</span>
          <div class="order-arrows">
            <button onclick="moveChapterOrder(${i}, -1)" ${i === 0 ? 'disabled' : ''}>▲</button>
            <button onclick="moveChapterOrder(${i}, 1)" ${i === window._tempOrder.length - 1 ? 'disabled' : ''}>▼</button>
          </div>
        </div>`;
    }).join('');
  }
}

function saveChapterOrderFromModal() {
  saveChapterOrder(state.subjectId, state.gradeId, window._tempOrder);
  document.getElementById('order-modal').remove();
  render();
}
