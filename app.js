'use strict';

(function () {
  const DESIGN_W = 420;
  const DESIGN_H = 760;
  const app = document.getElementById('app');
  const viewport = document.getElementById('viewport');
  const DATA = window.OUR_STORY_DATA;
  const backgroundMusic = document.getElementById('background-music');
  const soundToggle = document.getElementById('sound-toggle');
  const uiSounds = {
    click: document.getElementById('ui-click'),
    correct: document.getElementById('ui-correct'),
    wrong: document.getElementById('ui-wrong'),
    unlock: document.getElementById('ui-unlock'),
    transition: document.getElementById('ui-transition')
  };
  let backgroundEnabled = localStorage.getItem('ourstory.background.enabled') !== 'false';
  let backgroundStarted = false;
  let backgroundTrack = '';

  const state = {
    screen: 'loading',
    chapter: 1,
    photo: 0,
    video: 0,
    song: 0,
    loadingDone: false
  };

  let memoryState = null;
  let quizIndex = 0;
  let sequenceState = null;

  function fitStage() {
    const vv = window.visualViewport;
    const width = vv ? vv.width : window.innerWidth;
    const height = vv ? vv.height : window.innerHeight;
    const scale = Math.min(width / DESIGN_W, height / DESIGN_H, 1);
    document.documentElement.style.setProperty('--scale', String(Math.max(0.45, scale)));
    viewport.style.width = width + 'px';
    viewport.style.height = height + 'px';
  }

  fitStage();
  window.addEventListener('resize', fitStage);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', fitStage);

  // Remove any cache from the older broken website version.
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.getRegistrations().then(regs => regs.forEach(r => r.unregister())).catch(() => {});
  }
  if ('caches' in window) {
    caches.keys().then(keys => keys.forEach(key => caches.delete(key))).catch(() => {});
  }

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[ch]);
  }

  function toast(message) {
    const box = document.getElementById('toast');
    box.textContent = message;
    box.classList.add('show');
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => box.classList.remove('show'), 1800);
  }

  function playUiSound(name, volume) {
    const sound = uiSounds[name];
    if (!sound) return;
    try {
      sound.pause();
      sound.currentTime = 0;
      sound.volume = typeof volume === 'number' ? volume : 0.22;
      const promise = sound.play();
      if (promise && typeof promise.catch === 'function') promise.catch(() => {});
    } catch (_) {}
  }

  function currentBackgroundTrack() {
    const chapter = DATA && DATA.chapters ? DATA.chapters[state.chapter - 1] : null;
    return chapter && chapter.songs && chapter.songs[0]
      ? chapter.songs[0].file
      : 'media/songs/chapter1/song1.mp3';
  }

  function syncBackgroundTrack() {
    if (!backgroundMusic) return;
    const nextTrack = currentBackgroundTrack();
    if (backgroundTrack === nextTrack) return;
    const wasPlaying = !backgroundMusic.paused;
    backgroundTrack = nextTrack;
    backgroundMusic.src = nextTrack;
    backgroundMusic.load();
    if (wasPlaying && backgroundEnabled && state.screen !== 'videos' && state.screen !== 'music') {
      backgroundMusic.play().catch(() => {});
    }
  }

  function updateSoundToggle() {
    if (!soundToggle) return;
    const playing = backgroundMusic && !backgroundMusic.paused && backgroundEnabled;
    soundToggle.textContent = playing ? '🔊' : '🔇';
    soundToggle.title = playing ? 'Mute background music' : 'Play background music';
    soundToggle.setAttribute('aria-label', soundToggle.title);
  }

  function startBackgroundMusic() {
    if (!backgroundMusic || !backgroundEnabled) {
      updateSoundToggle();
      return;
    }
    backgroundStarted = true;
    syncBackgroundTrack();
    backgroundMusic.volume = 0.14;
    backgroundMusic.play().then(updateSoundToggle).catch(() => {
      updateSoundToggle();
      toast('Tap the speaker button to start the music.');
    });
  }

  function pauseBackgroundMusic() {
    if (!backgroundMusic) return;
    try { backgroundMusic.pause(); } catch (_) {}
    updateSoundToggle();
  }

  function resumeBackgroundMusic() {
    if (!backgroundStarted || !backgroundEnabled || state.screen === 'videos' || state.screen === 'music') {
      updateSoundToggle();
      return;
    }
    syncBackgroundTrack();
    backgroundMusic.play().then(updateSoundToggle).catch(updateSoundToggle);
  }

  function toggleBackgroundMusic() {
    if (!backgroundMusic) return;
    if (!backgroundEnabled || backgroundMusic.paused) {
      backgroundEnabled = true;
      backgroundStarted = true;
      localStorage.setItem('ourstory.background.enabled', 'true');
      syncBackgroundTrack();
      backgroundMusic.volume = 0.14;
      backgroundMusic.play().then(updateSoundToggle).catch(() => toast('Your browser blocked audio. Tap again to play.'));
    } else {
      backgroundEnabled = false;
      localStorage.setItem('ourstory.background.enabled', 'false');
      pauseBackgroundMusic();
    }
  }

  function highestUnlocked() {
    return Math.max(1, Math.min(6, Number(localStorage.getItem('ourstory.highest') || '1')));
  }

  function completed(chapter) {
    return localStorage.getItem('ourstory.completed.' + chapter) === 'true';
  }

  function markComplete(chapter) {
    localStorage.setItem('ourstory.completed.' + chapter, 'true');
    localStorage.setItem('ourstory.highest', String(Math.max(highestUnlocked(), Math.min(6, chapter + 1))));
  }

  function stopMedia() {
    document.querySelectorAll('audio:not(#background-music),video').forEach(media => {
      try { media.pause(); } catch (_) {}
    });
  }

  function navigate(screen, params, addHistory) {
    params = params || {};
    if (typeof params.chapter === 'number') state.chapter = params.chapter;
    state.screen = screen;
    stopMedia();
    if (addHistory !== false) {
      history.pushState({ screen, chapter: state.chapter }, '', '#' + screen + '-' + Date.now());
    }
    render(screen);
    if (screen === 'videos' || screen === 'music') pauseBackgroundMusic();
    else resumeBackgroundMusic();
  }

  window.addEventListener('popstate', event => {
    const page = event.state || { screen: 'home', chapter: state.chapter };
    if (page.chapter) state.chapter = page.chapter;
    state.screen = page.screen || 'home';
    stopMedia();
    render(state.screen);
    if (state.screen === 'videos' || state.screen === 'music') pauseBackgroundMusic();
    else resumeBackgroundMusic();
  });

  function commonDecor() {
    return `
      <img class="deco page-journal journal" src="media/images/open_journal.png" alt="">
      <img class="deco page-rose" src="media/images/rose.png" alt="">
    `;
  }

  function topActions(homeToo) {
    return `<div class="top-actions">
      <button class="round-btn" type="button" onclick="history.back()" aria-label="Back">‹</button>
      ${homeToo ? '<button class="round-btn home" type="button" onclick="OurStory.goHome()" aria-label="Home">⌂</button>' : '<span></span>'}
    </div>`;
  }

  function render(screen) {
    window.scrollTo(0, 0);
    try {
      const pages = {
        loading: renderLoading,
        home: renderHome,
        chapters: renderChapters,
        chapter: renderChapter,
        gallery: renderGallery,
        videos: renderVideos,
        music: renderMusic,
        letter: renderLetter,
        game: renderGame,
        complete: renderComplete,
        reward: renderReward
      };
      (pages[screen] || renderHome)();
    } catch (error) {
      console.error(error);
      app.innerHTML = `<section class="scene wood-scene">
        <div class="error-card"><h2>Our Story</h2><p>This page could not open.</p><pre>${esc(error.stack || error)}</pre><button class="primary-button" onclick="OurStory.goHome()">Return Home</button></div>
      </section>`;
    }
  }

  function renderLoading() {
    app.innerHTML = `<section class="scene wood-scene">
      <img class="deco candle" src="media/images/candle.png" alt="">
      <img class="deco letter-note" src="media/images/letter_note.png" alt="">
      <img class="deco polaroid-left" src="media/images/polaroid_left.png" alt="">
      <img class="deco polaroid-right" src="media/images/polaroid_right.png" alt="">
      <img class="deco journal loading-journal" src="media/images/open_journal.png" alt="Open journal">
      <div class="glass-panel">
        <h1 class="script-title">Our Story ♡</h1>
        <p class="subtitle">Every chapter is a memory<br>I never want to forget.</p>
        <p class="divider">— &nbsp;∞&nbsp; ♥ &nbsp;∞&nbsp; —</p>
        <div class="heart-bar">${Array.from({ length: 10 }, (_, i) => `<span id="heart-${i}" class="loading-heart">♡</span>`).join('')}</div>
        <p id="loading-copy" class="loading-text">Loading your memories...</p>
      </div>
      <img class="deco coffee" src="media/images/coffee_cup.png" alt="">
      <img class="deco rose-bottom" src="media/images/rose.png" alt="">
      <img class="deco pen" src="media/images/pen.png" alt="">
      <div id="petals"></div>
      <button id="enter-button" class="enter-button" type="button" disabled>Loading our story...</button>
    </section>`;

    const button = document.getElementById('enter-button');
    const copy = document.getElementById('loading-copy');
    const petals = document.getElementById('petals');
    let index = 0;
    const timer = setInterval(() => {
      const heart = document.getElementById('heart-' + index);
      if (heart) heart.classList.add('filled');
      index += 1;
      if (index >= 10) {
        clearInterval(timer);
        state.loadingDone = true;
        copy.textContent = 'Our memories are ready ♡';
        button.textContent = 'Open Our Story';
        button.disabled = false;
        button.onclick = () => { playUiSound('transition', 0.18); startBackgroundMusic(); navigate('home'); };
      }
    }, 150);

    for (let i = 0; i < 12; i += 1) {
      const petal = document.createElement('span');
      petal.className = 'petal';
      petal.textContent = i % 2 ? '♡' : '❀';
      petal.style.left = (20 + Math.random() * 380) + 'px';
      petal.style.animationDuration = (5 + Math.random() * 4) + 's';
      petal.style.animationDelay = (Math.random() * 3) + 's';
      petal.style.setProperty('--drift', (-70 + Math.random() * 140) + 'px');
      petals.appendChild(petal);
    }
  }

  function renderHome() {
    app.innerHTML = `<section class="scene wood-scene">
      <img class="deco home-candle" src="media/images/candle.png" alt="">
      <img class="deco home-letter" src="media/images/letter_note.png" alt="">
      <img class="deco home-journal journal" src="media/images/open_journal.png" alt="Open journal">
      <div class="home-glass">
        <h1 class="home-title">Our Story</h1>
        <p class="home-subtitle">A little world made</p>
        <p class="home-subtitle-small">for us ♡</p>
        <p class="divider">— &nbsp;♥&nbsp; —</p>
        <button class="primary-button" type="button" onclick="OurStory.go('chapters')">📖 &nbsp;Open Book</button>
        <p class="home-features">Photos • Videos • Songs</p>
      </div>
      <img class="deco photo-frame-one" src="media/images/photo_frame_01.png" alt="Memory frame">
      <img class="deco photo-frame-two" src="media/images/photo_frame_02.png" alt="Memory frame">
      <div class="photo-caption">Our favorite memories ♡</div>
      <img class="deco home-rose" src="media/images/rose.png" alt="">
    </section>`;
  }

  function renderChapters() {
    const unlocked = highestUnlocked();
    const buttons = DATA.chapters.map(chapter => {
      const locked = chapter.number > unlocked;
      return `<button class="chapter-card ${locked ? 'locked' : ''} ${completed(chapter.number) ? 'completed' : ''}" type="button" ${locked ? 'disabled' : ''} onclick="OurStory.openChapter(${chapter.number})">${locked ? '🔒  ' : ''}${esc(chapter.title)}</button>`;
    }).join('');

    app.innerHTML = `<section class="scene wood-scene">
      ${commonDecor()}
      ${topActions(false)}
      <div class="chapters-panel">
        <h1 class="chapters-title">Our Chapters</h1>
        <p class="chapters-subtitle">Complete each mini-game<br>to unlock the next chapter ♡</p>
        <div class="chapter-list">${buttons}</div>
        <button class="secondary-button" type="button" onclick="OurStory.goHome()">← Back Home</button>
      </div>
    </section>`;
  }

  function renderChapter() {
    const chapter = DATA.chapters[state.chapter - 1];
    app.innerHTML = `<section class="scene wood-scene">
      ${commonDecor()}
      ${topActions(true)}
      <div class="chapter-panel">
        <h1 class="chapter-title">${esc(chapter.title)}</h1>
        <p class="chapter-description">Every memory leads me back to you ♡</p>
        <p class="divider">— &nbsp;♥&nbsp; —</p>
        <div class="memory-grid">
          <button class="memory-card-btn" type="button" onclick="OurStory.openGallery()">Photos</button>
          <button class="memory-card-btn" type="button" onclick="OurStory.openVideos()">Videos</button>
          <button class="memory-card-btn" type="button" onclick="OurStory.openMusic()">Songs</button>
          <button class="memory-card-btn" type="button" onclick="OurStory.go('letter')">Letter</button>
        </div>
        <button class="game-button" type="button" onclick="OurStory.go('game')">Mini Game</button>
        ${state.chapter === 6 && completed(6) ? '<button class="secondary-button" type="button" onclick="OurStory.go(\'reward\')">Our Forever Pass</button>' : ''}
        <button class="secondary-button" type="button" onclick="OurStory.go('chapters')">Back to Chapters</button>
      </div>
    </section>`;
  }

  function contentShell(title, body) {
    return `<section class="scene wood-scene">
      <img class="deco content-journal journal" src="media/images/open_journal.png" alt="">
      ${topActions(true)}
      <div class="content-panel">
        <h1 class="content-title">${esc(title)}</h1>
        ${body}
      </div>
      <img class="deco page-rose" src="media/images/rose.png" alt="">
    </section>`;
  }

  function renderGallery() {
    const chapter = DATA.chapters[state.chapter - 1];
    const photos = chapter.photos || [];
    if (!photos.length) return navigate('chapter', {}, false);
    state.photo = (state.photo + photos.length) % photos.length;
    app.innerHTML = contentShell(chapter.title + ' • Photos', `
      <p class="content-status">A page from our favorite memories ♡</p>
      <div class="display-frame photo-frame-display"><img src="${photos[state.photo]}" alt="Memory ${state.photo + 1}"></div>
      <div class="controls">
        <button class="control-button" type="button" onclick="OurStory.changePhoto(-1)">Previous</button>
        <span class="counter">${state.photo + 1} / ${photos.length}</span>
        <button class="control-button" type="button" onclick="OurStory.changePhoto(1)">Next</button>
      </div>
      <a class="save-link" href="${photos[state.photo]}" download>Save photo</a>
    `);
  }

  function setupVideoPlayer() {
    const video = document.getElementById('story-video');
    const status = document.getElementById('video-status');
    if (!video) return;
    video.volume = 0.9;
    video.addEventListener('loadstart', () => { if (status) status.textContent = 'Loading video…'; });
    video.addEventListener('canplay', () => { if (status) status.textContent = 'Ready to play ♡'; });
    video.addEventListener('playing', () => { if (status) status.textContent = 'Playing this memory ♡'; pauseBackgroundMusic(); });
    video.addEventListener('ended', () => { if (status) status.textContent = 'Memory finished ♡'; });
    video.addEventListener('error', () => {
      const code = video.error ? video.error.code : 0;
      if (status) status.textContent = 'Video could not load. Error code: ' + code;
      toast('The video could not be loaded. Try refreshing the page.');
    });
    try { video.load(); } catch (_) {}
  }

  function playCurrentVideo() {
    const video = document.getElementById('story-video');
    if (!video) return;
    pauseBackgroundMusic();
    video.play().catch(() => toast('Tap the video controls, then press play.'));
  }

  function renderVideos() {
    const chapter = DATA.chapters[state.chapter - 1];
    const videos = chapter.videos || [];
    if (!videos.length) return navigate('chapter', {}, false);
    state.video = (state.video + videos.length) % videos.length;
    const videoPath = videos[state.video];
    app.innerHTML = contentShell(chapter.title + ' • Videos', `
      <p id="video-status" class="content-status">Loading video…</p>
      <div class="display-frame"><video id="story-video" controls playsinline webkit-playsinline preload="auto" poster="${chapter.photos[0] || ''}" src="${videoPath}">Your browser cannot play this video.</video></div>
      <button class="media-play-button" type="button" onclick="OurStory.playCurrentVideo()">▶ Play Video</button>
      <div class="controls">
        <button class="control-button" type="button" onclick="OurStory.changeVideo(-1)">Previous</button>
        <span class="counter">${state.video + 1} / ${videos.length}</span>
        <button class="control-button" type="button" onclick="OurStory.changeVideo(1)">Next</button>
      </div>
      <a class="save-link" href="${videoPath}" download>Save video</a>
    `);
    setupVideoPlayer();
  }

  function setupSongPlayer() {
    const audio = document.getElementById('story-audio');
    const status = document.getElementById('song-status');
    if (!audio) return;
    audio.volume = 0.9;
    audio.addEventListener('canplay', () => { if (status) status.textContent = 'Ready to play ♡'; });
    audio.addEventListener('playing', () => { if (status) status.textContent = 'Now playing ♡'; pauseBackgroundMusic(); });
    audio.addEventListener('ended', () => { if (status) status.textContent = 'Song finished ♡'; });
    audio.addEventListener('error', () => {
      if (status) status.textContent = 'Song could not load.';
      toast('The song could not be loaded. Try refreshing the page.');
    });
    try { audio.load(); } catch (_) {}
  }

  function playCurrentSong() {
    const audio = document.getElementById('story-audio');
    if (!audio) return;
    pauseBackgroundMusic();
    audio.play().catch(() => toast('Tap the audio controls, then press play.'));
  }

  function renderMusic() {
    const chapter = DATA.chapters[state.chapter - 1];
    const songs = chapter.songs || [];
    if (!songs.length) return navigate('chapter', {}, false);
    state.song = (state.song + songs.length) % songs.length;
    const song = songs[state.song];
    app.innerHTML = contentShell(chapter.title + ' • Songs', `
      <div class="music-cover-frame"><img src="${song.cover}" alt="${esc(song.title)} cover"></div>
      <h2 class="song-title">${esc(song.title)}</h2>
      <p class="artist">${esc(song.artist)}</p>
      <p id="song-status" class="content-status">Loading song…</p>
      <audio id="story-audio" class="audio-player" controls preload="auto" src="${song.file}">Your browser cannot play this song.</audio>
      <button class="media-play-button" type="button" onclick="OurStory.playCurrentSong()">▶ Play Song</button>
      <div class="controls">
        <button class="control-button" type="button" onclick="OurStory.changeSong(-1)">Previous</button>
        <span class="counter">${state.song + 1} / ${songs.length}</span>
        <button class="control-button" type="button" onclick="OurStory.changeSong(1)">Next</button>
      </div>
    `);
    setupSongPlayer();
  }

  function renderLetter() {
    const chapter = DATA.chapters[state.chapter - 1];
    app.innerHTML = contentShell(chapter.title + ' • Letter', `
      <p class="content-status">A letter written only for you ♡</p>
      <div class="letter-paper">${esc(chapter.letter)}</div>
    `);
  }

  function renderGame() {
    if (state.chapter === 1) return startMemoryGame();
    if (state.chapter === 2) return startQuizGame();
    if (state.chapter === 3) return startSequenceGame();
    if (state.chapter === 4) return startFindGame();
    if (state.chapter === 5) return startScrambleGame();
    return startCodeGame();
  }

  function renderGameShell(title, content) {
    app.innerHTML = contentShell(title, `<div class="game-area">${content}</div>`);
  }

  function startMemoryGame() {
    const pictures = DATA.chapters[0].photos.slice(0, 3);
    const cards = pictures.concat(pictures).map((src, id) => ({ src, id })).sort(() => Math.random() - 0.5);
    memoryState = { cards, first: null, locked: false, matched: new Set() };
    drawMemoryGame();
  }

  function drawMemoryGame() {
    const cards = memoryState.cards.map((card, index) => {
      const open = memoryState.matched.has(index) || memoryState.first === index;
      return `<button id="memory-${index}" class="memory-game-card ${memoryState.matched.has(index) ? 'matched' : ''}" type="button" onclick="OurStory.flipMemory(${index})">${open ? `<img src="${card.src}" alt="Memory">` : '♡'}</button>`;
    }).join('');
    renderGameShell('Memory Match', `<h2 class="game-title">Memory Match</h2><p class="game-question">Find all three matching photo pairs.</p><div class="memory-game-grid">${cards}</div><p class="game-status">Matched: ${memoryState.matched.size / 2} / 3</p>`);
  }

  function flipMemory(index) {
    if (!memoryState || memoryState.locked || memoryState.matched.has(index) || memoryState.first === index) return;
    if (memoryState.first == null) {
      memoryState.first = index;
      drawMemoryGame();
      return;
    }
    const first = memoryState.first;
    if (memoryState.cards[first].src === memoryState.cards[index].src) {
      memoryState.matched.add(first);
      memoryState.matched.add(index);
      memoryState.first = null;
      drawMemoryGame();
      if (memoryState.matched.size === memoryState.cards.length) setTimeout(finishGame, 550);
    } else {
      memoryState.locked = true;
      const second = index;
      const firstButton = document.getElementById('memory-' + first);
      const secondButton = document.getElementById('memory-' + second);
      if (firstButton) firstButton.innerHTML = `<img src="${memoryState.cards[first].src}" alt="Memory">`;
      if (secondButton) secondButton.innerHTML = `<img src="${memoryState.cards[second].src}" alt="Memory">`;
      setTimeout(() => {
        memoryState.first = null;
        memoryState.locked = false;
        drawMemoryGame();
      }, 750);
    }
  }

  const quiz = [
    { q: 'What helps a relationship grow stronger?', a: ['Trust and communication', 'Ignoring problems', 'Keeping secrets'], correct: 0 },
    { q: 'What is best after a misunderstanding?', a: ['Talk calmly and listen', 'Stop speaking forever', 'Blame each other'], correct: 0 },
    { q: 'What makes a memory meaningful?', a: ['The love shared in it', 'Its price', 'How many people saw it'], correct: 0 }
  ];

  function startQuizGame() { quizIndex = 0; drawQuiz(); }
  function drawQuiz() {
    const item = quiz[quizIndex];
    renderGameShell('Love Quiz', `<h2 class="game-title">Love Quiz</h2><p class="game-question">${esc(item.q)}</p>${item.a.map((answer, i) => `<button class="option-button" type="button" onclick="OurStory.answerQuiz(${i})">${esc(answer)}</button>`).join('')}<p class="game-status">Question ${quizIndex + 1} of ${quiz.length}</p>`);
  }
  function answerQuiz(index) {
    if (index !== quiz[quizIndex].correct) return toast('Try again ♡');
    quizIndex += 1;
    if (quizIndex >= quiz.length) finishGame(); else drawQuiz();
  }

  function startSequenceGame() {
    sequenceState = { round: 3, sequence: [], user: [], accepting: false };
    newSequenceRound();
  }
  function newSequenceRound() {
    sequenceState.sequence = Array.from({ length: sequenceState.round }, () => Math.floor(Math.random() * 4));
    sequenceState.user = [];
    sequenceState.accepting = false;
    renderGameShell('Memory Sequence', `<h2 class="game-title">Memory Sequence</h2><p class="game-question">Watch the hearts, then repeat the pattern.</p><div class="sequence-grid">${[0,1,2,3].map(i => `<button id="sequence-${i}" class="sequence-btn" type="button" onclick="OurStory.tapSequence(${i})">♥</button>`).join('')}</div><p class="game-status">Round ${sequenceState.round - 2} of 3</p>`);
    sequenceState.sequence.forEach((value, index) => {
      setTimeout(() => {
        const button = document.getElementById('sequence-' + value);
        if (button) {
          button.classList.add('flash');
          setTimeout(() => button.classList.remove('flash'), 350);
        }
        if (index === sequenceState.sequence.length - 1) setTimeout(() => { sequenceState.accepting = true; }, 420);
      }, 550 + index * 620);
    });
  }
  function tapSequence(value) {
    if (!sequenceState || !sequenceState.accepting) return;
    sequenceState.user.push(value);
    const index = sequenceState.user.length - 1;
    if (sequenceState.user[index] !== sequenceState.sequence[index]) {
      toast('Not quite — watch again');
      setTimeout(newSequenceRound, 650);
      return;
    }
    if (sequenceState.user.length === sequenceState.sequence.length) {
      if (sequenceState.round >= 5) return setTimeout(finishGame, 450);
      sequenceState.round += 1;
      setTimeout(newSequenceRound, 650);
    }
  }

  function startFindGame() {
    const heart = Math.floor(Math.random() * 16);
    const cells = Array.from({ length: 16 }, (_, index) => `<button class="find-cell" type="button" onclick="OurStory.findHeart(${index},${heart},this)">✉</button>`).join('');
    renderGameShell('Find the Heart', `<h2 class="game-title">Find the Heart</h2><p class="game-question">One envelope hides a heart.</p><div class="find-grid">${cells}</div><p class="game-status">Choose carefully ♡</p>`);
  }
  function findHeart(index, heart, button) {
    if (index === heart) {
      button.textContent = '♥';
      setTimeout(finishGame, 400);
    } else {
      button.textContent = '✕';
      button.disabled = true;
      toast('Keep looking ♡');
    }
  }

  function startScrambleGame() {
    renderGameShell('Word Scramble', `<h2 class="game-title">Word Scramble</h2><p class="game-question">Unscramble this word:</p><div class="scramble">G E T O T H E R</div><input id="scramble-input" class="text-input" autocomplete="off" placeholder="Your answer"><button class="option-button" type="button" onclick="OurStory.checkScramble()">Check Answer</button>`);
  }
  function checkScramble() {
    const answer = document.getElementById('scramble-input').value.trim().toUpperCase();
    if (answer === 'TOGETHER') finishGame(); else toast('Try again ♡');
  }

  function startCodeGame() {
    renderGameShell('Final Love Code', `<h2 class="game-title">Final Love Code</h2><p class="game-question">Enter the title of this app without a space.</p><p class="game-status">Hint: two words become one.</p><input id="code-input" class="text-input" autocomplete="off" placeholder="Secret code"><button class="option-button" type="button" onclick="OurStory.checkCode()">Unlock Forever</button>`);
  }
  function checkCode() {
    const answer = document.getElementById('code-input').value.replace(/\s/g, '').toUpperCase();
    if (answer === 'OURSTORY') finishGame(); else toast('The code is not complete yet ♡');
  }

  function finishGame() {
    markComplete(state.chapter);
    if (state.chapter === 6) return navigate('reward');
    navigate('complete');
  }

  function renderComplete() {
    app.innerHTML = `<section class="scene wood-scene">
      ${commonDecor()}
      <div class="chapter-panel">
        <div class="success-card"><h2>Chapter Completed ♡</h2><p>The next chapter is now unlocked. Another memory is waiting for you.</p></div>
        <button class="primary-button" type="button" onclick="OurStory.go('chapters')">Continue Our Story</button>
      </div>
    </section>`;
  }

  function renderReward() {
    markComplete(6);
    app.innerHTML = `<section class="scene reward-scene">
      ${topActions(true)}
      <div class="reward-scroll">
        <div class="reward-certificate">
          <p class="reward-small">To My Favorite Person</p>
          <h1 class="reward-title">You Unlocked<br>Our Forever ♡</h1>
          <div class="ribbon">♡ Congratulations! You completed every chapter of our story. ♡</div>
          <div class="forever-ticket">
            <h2 class="pass-title">♡ OUR FOREVER PASS ♡</h2>
            <p class="pass-text">This pass gives you one special date with Chinchin, filled with food, laughter, pictures, and new memories.</p>
            <p class="pass-quote">Forever is just getting started. ♡</p>
            <div class="reward-photo-frame"><img src="media/images/final/forever-photo.png" alt="Our forever memory"><div class="sticker">YOU + ME<br>FOREVER</div></div>
            <p class="pass-text"><strong>Includes:</strong><br>Favorite food • Movie or activity • Pictures • Unlimited hugs</p>
          </div>
          <div class="controls" style="margin-top:14px"><button class="primary-button" type="button" onclick="OurStory.go('chapters')">Read Our Story Again</button></div>
        </div>
      </div>
    </section>`;
  }

  window.OurStory = {
    go: screen => navigate(screen),
    goHome: () => navigate('home'),
    openChapter: chapter => { state.chapter = chapter; syncBackgroundTrack(); navigate('chapter', { chapter }); },
    openGallery: () => { state.photo = 0; navigate('gallery'); },
    openVideos: () => { state.video = 0; navigate('videos'); },
    openMusic: () => { state.song = 0; navigate('music'); },
    changePhoto: amount => { state.photo += amount; renderGallery(); },
    changeVideo: amount => { state.video += amount; renderVideos(); },
    changeSong: amount => { state.song += amount; renderMusic(); },
    playCurrentVideo,
    playCurrentSong,
    toggleBackgroundMusic,
    flipMemory,
    answerQuiz,
    tapSequence,
    findHeart,
    checkScramble,
    checkCode
  };

  if (!DATA || !Array.isArray(DATA.chapters) || DATA.chapters.length !== 6) {
    app.innerHTML = `<section class="scene wood-scene"><div class="error-card"><h2>Our Story</h2><p>The chapter data is missing. Make sure <strong>data.js</strong> is beside index.html.</p></div></section>`;
    return;
  }

  if (soundToggle) {
    soundToggle.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();
      toggleBackgroundMusic();
    });
  }

  document.addEventListener('click', event => {
    if (event.target.closest('button, a')) playUiSound('click', 0.12);
  });
  if (backgroundMusic) {
    backgroundMusic.volume = 0.14;
    backgroundMusic.addEventListener('play', updateSoundToggle);
    backgroundMusic.addEventListener('pause', updateSoundToggle);
    backgroundMusic.addEventListener('error', () => toast('Background music could not load.'));
  }
  syncBackgroundTrack();
  updateSoundToggle();
  history.replaceState({ screen: 'loading', chapter: 1 }, '', '#loading');
  renderLoading();
})();
