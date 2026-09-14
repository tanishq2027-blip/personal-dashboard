/**
 * Personal Dashboard — Script
 * Handles: wallpaper, sliding indicator, section toggling, and Matrix glitch effect
 */

(function () {
  'use strict';

  // ── Config ──────────────────────────────────────────
  // Edits shown in the Editing section. Drop video files into media/edits/
  // and list them here. `title` is the label, `src` the file path.
  // Optional `poster` shows a still before playback.
  const EDITS = [
    { title: 'Catwoman', src: 'media/edits/catwoman edit final.mp4' },
    { title: 'Jennie Eyes', src: 'media/edits/jennei eyes edit final.mp4' },
    { title: 'Sadie Sink', src: 'media/edits/saddie sink lat lag gyi edit.mp4' },
  ];


  // ── DOM refs ────────────────────────────────────────
  const body = document.body;
  const bgWallpaper = document.getElementById('bg-wallpaper');
  const bgOverlay = document.getElementById('bg-overlay');
  const mainNav = document.getElementById('main-nav');
  const navItems = document.querySelectorAll('.nav-item');
  const navIndicator = document.getElementById('nav-indicator');
  const contentPanel = document.getElementById('content-panel');
  const sections = document.querySelectorAll('.content-section');

  let activeSection = null;
  let editsPlayer = null; // set by initEditsPlayer()
  let projectModal = null; // set by initProjects()
  let scrollHint = null; // set by initScrollHint()


  // ── Sliding indicator ───────────────────────────────
  function moveIndicator(sectionId) {
    const selectedItem = mainNav.querySelector(`.nav-item[data-section="${sectionId}"]`);
    if (!selectedItem) return;

    // Use unscaled font size * the selected scale factor (1.08)
    const computedStyle = window.getComputedStyle(selectedItem);
    const fontSize = parseFloat(computedStyle.fontSize);
    const textHeight = fontSize * 1.08; 

    // Use offsetTop/Height to calculate center, ignoring CSS transform: scale
    const center = selectedItem.offsetTop + selectedItem.offsetHeight / 2;
    const top = center - textHeight / 2;

    navIndicator.style.top = `${top}px`;
    navIndicator.style.height = `${textHeight}px`;
    navIndicator.classList.add('active');
  }

  function hideIndicator() {
    navIndicator.classList.remove('active');
  }

  // ── Matrix Text Scrambler ───────────────────────────
  class TextScrambler {
    constructor(element, durationFactor = 1) {
      this.element = element;
      this.durationFactor = durationFactor;
      this.chars = '!<>-_\\\\/[]{}—=+*^?#_0123456789';
      this.textNodes = [];
      this.extractTextNodes(this.element);
      this.frameRequest = null;
      this.frame = 0;
      this.update = this.update.bind(this);
    }

    extractTextNodes(node) {
      if (node.nodeType === Node.TEXT_NODE && node.nodeValue.trim() !== '') {
        this.textNodes.push({
          node: node,
          originalText: node.nodeValue,
          queue: []
        });
      } else {
        node.childNodes.forEach(child => this.extractTextNodes(child));
      }
    }

    scramble() {
      // Build a decoding queue for each character in each node
      this.textNodes.forEach(item => {
        const length = item.originalText.length;
        item.queue = [];
        let currentEnd = 0;
        let inWord = false;

        for (let i = 0; i < length; i++) {
          const char = item.originalText[i];
          if (char === ' ' || char === '\n') {
            item.queue.push({ char, start: 0, end: 0 });
            inWord = false; // Next character will start a new word
          } else {
            // Generate a new end time only at the start of a word
            if (!inWord) {
              const curve = Math.pow(Math.random(), 1.5); 
              currentEnd = Math.floor((curve * 40 + 10) * this.durationFactor);
              inWord = true;
            }
            // All characters in the same word share the same `currentEnd` time
            item.queue.push({ char, start: 0, end: currentEnd, lastChar: '', nextUpdateFrame: 0 });
          }
        }
      });

      cancelAnimationFrame(this.frameRequest);
      this.frame = 0;
      this.update();
    }

    update() {
      let totalNodes = this.textNodes.length;
      let nodesComplete = 0;

      this.textNodes.forEach(item => {
        let nodeText = '';
        let nodeCompleteChars = 0;
        
        for (let i = 0; i < item.queue.length; i++) {
          let charData = item.queue[i];
          
          if (this.frame >= charData.end) {
            nodeText += charData.char;
            nodeCompleteChars++;
          } else if (this.frame >= charData.start) {
            if (charData.char === ' ' || charData.char === '\n') {
              nodeText += charData.char;
            } else {
              // Dynamic frequency: very fast at start, slowing down drastically towards the end
              if (this.frame >= charData.nextUpdateFrame || !charData.lastChar) {
                charData.lastChar = this.randomChar();
                
                const charProgress = this.frame / charData.end;
                // Delay starts at 1 frame (insanely fast) and scales up to ~15 frames (slow chunky glitch)
                const delay = Math.floor(1 + 14 * Math.pow(charProgress, 2));
                charData.nextUpdateFrame = this.frame + delay;
              }
              nodeText += charData.lastChar;
            }
          } else {
            nodeText += this.randomChar();
          }
        }

        item.node.nodeValue = nodeText;

        if (nodeCompleteChars === item.queue.length) {
          nodesComplete++;
        }
      });

      this.frame++;

      if (nodesComplete < totalNodes) {
        this.frameRequest = requestAnimationFrame(this.update);
      } else {
        // Ensure exact final text just to be safe
        this.textNodes.forEach(item => {
          item.node.nodeValue = item.originalText;
        });
      }
    }

    randomChar() {
      return this.chars[Math.floor(Math.random() * this.chars.length)];
    }
  }

  // ── Section open / switch / close ───────────────────
  function openSection(sectionId) {
    if (activeSection === sectionId) {
      closeSection();
      return;
    }

    activeSection = sectionId;
    body.classList.add('section-active');
    if (scrollHint) scrollHint.refresh();
    [...body.classList].forEach((c) => { if (c.startsWith('section-') && c !== 'section-active') body.classList.remove(c); });
    body.classList.add(`section-${sectionId}`);
    if (projectModal) projectModal.close();

    // Nav sub-items show only while their parent (or they themselves) are open
    document.querySelectorAll('.nav-sub').forEach((sub) => {
      sub.classList.toggle('show', sectionId === sub.dataset.parent || sectionId === sub.dataset.section);
    });

    // Edits video stage only shows with the Editing section
    if (editsPlayer) {
      if (sectionId === 'editing') editsPlayer.show(); else editsPlayer.hide();
    }

    // Mark selected nav item
    navItems.forEach((item) => {
      item.classList.toggle('selected', item.dataset.section === sectionId);
    });

    // Move indicator
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        moveIndicator(sectionId);
      });
    });

    // Hide all sections instantly
    sections.forEach((sec) => {
      sec.classList.remove('visible');
    });

    // Show the target section and scramble its text
    const target = document.getElementById(`section-${sectionId}`);
    if (target) {
      target.classList.add('visible');
      const hoverboardContent = document.getElementById('hoverboard-content');
      if (hoverboardContent) {
        hoverboardContent.textContent = '';
        hoverboardContent.appendChild(target.cloneNode(true));
      }
      if (target._scrambler) cancelAnimationFrame(target._scrambler.frameRequest);
      target._scrambler = new TextScrambler(target);
      target._scrambler.scramble();
    }
  }

  function closeSection() {
    activeSection = null;
    body.classList.remove('section-active');
    [...body.classList].forEach((c) => { if (c.startsWith('section-')) body.classList.remove(c); });
    if (projectModal) projectModal.close();
    if (editsPlayer) editsPlayer.hide();
    if (scrollHint) scrollHint.update();
    hideIndicator();

    const hoverboard = document.getElementById('hoverboard');
    if (hoverboard) {
      hoverboard.classList.remove('active');
    }

    const hoverboardContent = document.getElementById('hoverboard-content');
    if (hoverboardContent) {
      hoverboardContent.innerHTML = '';
    }

    navItems.forEach((item) => {
      item.classList.remove('selected');
    });
    document.querySelectorAll('.nav-sub').forEach((sub) => sub.classList.remove('show'));

    sections.forEach((sec) => {
      sec.classList.remove('visible');
    });
  }

  // ── Mobile Scroll Logic ─────────────────────────────
  function initMobileScroll() {
    if (window.innerWidth > 600) return;

    // Dynamically calculate blur based on scroll position
    let ticking = false;
    window.addEventListener('scroll', () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          const scrollY = window.scrollY;
          const maxScroll = window.innerHeight * 0.5; // Reach max blur halfway down the first screen
          const progress = Math.min(scrollY / maxScroll, 1);
          
          const scrollIndicator = document.getElementById('scroll-indicator');
          if (scrollIndicator) {
             // Fade out indicator quickly over the first 150px of scroll
             scrollIndicator.style.opacity = Math.max(1 - (scrollY / 150), 0);
          }
          
          const blurValue = progress * 14; 
          const brightnessValue = 1 - (progress * 0.25);
          const scaleValue = 1.03 + (progress * 0.05);
          
          bgWallpaper.style.filter = `blur(${blurValue}px) brightness(${brightnessValue})`;
          bgWallpaper.style.transform = `scale(${scaleValue})`;
          contentPanel.style.backgroundColor = `rgba(0, 0, 0, ${progress * 0.7})`;
          
          ticking = false;
        });
        ticking = true;
      }
    }, { passive: true }); 

    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          const section = entry.target;
          
          if (!section.classList.contains('scrambled')) {
            section.classList.add('scrambled', 'scrolled-in');
            
            // Stagger 1: Heading
            const heading = section.querySelector('h2');
            if (heading) {
              const h2Scrambler = new TextScrambler(heading);
              h2Scrambler.scramble();
            }

            // Stagger 2: Content (delayed)
            setTimeout(() => {
              Array.from(section.children).forEach(el => {
                if (el.tagName.toLowerCase() !== 'h2' && !el.classList.contains('divider')) {
                  const scrambler = new TextScrambler(el);
                  scrambler.scramble();
                }
              });
            }, 450); 
          }
        }
      });
    }, {
      rootMargin: '0px 0px -25% 0px',
      threshold: 0
    });

    sections.forEach(sec => {
      observer.observe(sec);
    });
  }

  // ── AudioPlayer Class ────────────────────────────────
  class AudioPlayer {
    constructor({ audioEl, playBtn, muteBtn, volumeSlider, slider, timeCurrent, timeTotal, playlistItems }) {
      this.audio = audioEl;
      this.playBtn = playBtn;
      this.muteBtn = muteBtn;
      this.volumeSlider = volumeSlider;
      this.slider = slider;
      this.timeCurrent = timeCurrent;
      this.timeTotal = timeTotal;
      this.playlistItems = playlistItems;
      
      this.isSeeking = false;
      this.isMuted = false;
      this.previousVolume = parseFloat(this.volumeSlider.value) || 0.35;
      this.audio.volume = Math.pow(this.previousVolume, 2);

      this.audioCtx = null;
      this.analyser = null;
      this.audioGainNode = null;
      this.visualizerStarted = false;

      this._bindEvents();
    }

    _formatTime(seconds) {
      if (isNaN(seconds) || !isFinite(seconds)) return '0:00';
      const m = Math.floor(seconds / 60);
      const s = Math.floor(seconds % 60);
      return `${m}:${s.toString().padStart(2, '0')}`;
    }

    _updateDuration() {
      if (this.audio.duration && isFinite(this.audio.duration)) {
        this.slider.max = this.audio.duration;
        this.timeTotal.textContent = this._formatTime(this.audio.duration);
      }
    }

    _startBeatVisualizer() {
      if (this.visualizerStarted) return;
      const beatVisualizer = document.getElementById('beat-visualizer');
      if (!beatVisualizer) return;
      
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      
      try {
        this.audioCtx = new AudioContext();
        this.analyser = this.audioCtx.createAnalyser();
        this.analyser.fftSize = 1024;
        this.analyser.smoothingTimeConstant = 0.1;
        
        const source = this.audioCtx.createMediaElementSource(this.audio);
        this.audioGainNode = this.audioCtx.createGain();
        
        source.connect(this.analyser);
        this.analyser.connect(this.audioGainNode);
        this.audioGainNode.connect(this.audioCtx.destination);
        
        // Transfer volume from audio element to gain node
        this.audioGainNode.gain.value = this.audio.volume;
        this.audio.volume = 1;
        
        const dataArray = new Uint8Array(this.analyser.frequencyBinCount);
        
        const renderFrame = () => {
          requestAnimationFrame(renderFrame);
          const currentVol = this.audioGainNode.gain.value;
          if (currentVol === 0 || this.audio.paused) {
            beatVisualizer.style.opacity = 0;
            return;
          }
          
          this.analyser.getByteFrequencyData(dataArray);
          const audioSampleRate = this.audioCtx.sampleRate || 44100;
          const binSize = (audioSampleRate / 2) / this.analyser.frequencyBinCount;
          const minBin = Math.max(0, Math.floor(3000 / binSize));
          const maxBin = Math.min(this.analyser.frequencyBinCount - 1, Math.floor(20000 / binSize));
          
          let maxVal = 0;
          for (let i = minBin; i <= maxBin; i++) {
            if (dataArray[i] > maxVal) maxVal = dataArray[i];
          }
          
          let normalized = (maxVal - 130) / (255 - 130);
          if (normalized < 0) normalized = 0;
          if (normalized > 1) normalized = 1;
          
          beatVisualizer.style.opacity = Math.pow(normalized, 5);
        };
        
        renderFrame();
        this.visualizerStarted = true;
      } catch (e) {
        console.error("Beat visualizer failed to start:", e);
      }
    }

    _setVolume(val) {
      const vol = Math.pow(val, 2);
      if (this.audioGainNode) {
        this.audioGainNode.gain.value = vol;
        this.audio.volume = 1;
      } else {
        this.audio.volume = vol;
      }
    }

    _updateMuteIcons() {
      const vol = this.audioGainNode ? this.audioGainNode.gain.value : this.audio.volume;
      const muted = vol === 0 || this.isMuted;
      const iconMuted = document.querySelector('.icon-muted');
      const iconUnmuted = document.querySelector('.icon-unmuted');
      if (iconMuted) iconMuted.style.display = muted ? 'block' : 'none';
      if (iconUnmuted) iconUnmuted.style.display = muted ? 'none' : 'block';
    }

    initVisualizer() {
      this._startBeatVisualizer();
      if (this.audioCtx && this.audioCtx.state === 'suspended') {
        this.audioCtx.resume();
      }
    }

    _bindEvents() {
      // Init beat visualizer on first interaction
      const initAudioContext = () => {
        this.initVisualizer();
        document.removeEventListener('click', initAudioContext);
        document.removeEventListener('keydown', initAudioContext);
      };
      document.addEventListener('click', initAudioContext);
      document.addEventListener('keydown', initAudioContext);

      // Volume / Mute
      if (this.muteBtn) {
        this.muteBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (this.isMuted) {
            this._setVolume(this.previousVolume);
            this.volumeSlider.value = this.previousVolume;
            this.isMuted = false;
          } else {
            this._setVolume(0);
            this.volumeSlider.value = 0;
            this.isMuted = true;
          }
            this._updateMuteIcons();
        });
      }

      if (this.volumeSlider) {
        this.volumeSlider.addEventListener('input', (e) => {
          e.stopPropagation();
          const val = parseFloat(e.target.value);
          this._setVolume(val);
          this.isMuted = val === 0;
          if (!this.isMuted) this.previousVolume = val;
          this._updateMuteIcons();
        });
        this.volumeSlider.addEventListener('click', (e) => e.stopPropagation());
      }

      // Play / Pause button
      if (this.playBtn) {
        this.playBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.togglePlay();
        });
      }

      // Slider — show time while dragging
      this.slider.addEventListener('mousedown', () => { this.isSeeking = true; });
      this.slider.addEventListener('touchstart', () => { this.isSeeking = true; }, { passive: true });
      window.addEventListener('mouseup',   () => { this.isSeeking = false; });
      window.addEventListener('touchend',  () => { this.isSeeking = false; });
      this.slider.addEventListener('click', (e) => e.stopPropagation());

      this.slider.addEventListener('input', (e) => {
        e.stopPropagation();
        this.timeCurrent.textContent = this._formatTime(+e.target.value);
      });

      // Slider — seek on release
      this.slider.addEventListener('change', (e) => {
        e.stopPropagation();
        const t = parseFloat(e.target.value);
        if (!isNaN(t)) this.audio.currentTime = t;
      });

      // Keep slider/time in sync during playback
      this.audio.addEventListener('timeupdate', () => {
        if (!this.isSeeking) {
          this.slider.value = this.audio.currentTime;
          this.timeCurrent.textContent = this._formatTime(this.audio.currentTime);
        }
      });

      // Update duration whenever metadata becomes available
      this.audio.addEventListener('loadedmetadata', () => this._updateDuration());
      this.audio.addEventListener('durationchange',  () => this._updateDuration());
      this.audio.addEventListener('canplaythrough',  () => this._updateDuration());

      // Play / pause icon sync
      const iconPlay  = document.querySelector('.icon-play');
      const iconPause = document.querySelector('.icon-pause');
      this.audio.addEventListener('play',  () => {
        if (iconPlay)  iconPlay.style.display  = 'none';
        if (iconPause) iconPause.style.display = 'block';
      });
      this.audio.addEventListener('pause', () => {
        if (iconPlay)  iconPlay.style.display  = 'block';
        if (iconPause) iconPause.style.display = 'none';
      });

      // Auto-advance to next track when song ends
      this.audio.addEventListener('ended', () => {
        const items = Array.from(this.playlistItems);
        if (!items.length) return;
        const cur = items.findIndex(li => li.classList.contains('active'));
        const next = (cur + 1) % items.length;
        this._selectTrack(items[next]);
        this.audio.play().catch(() => {});
      });

      // Playlist item clicks
      this.playlistItems.forEach(item => {
        item.addEventListener('click', (e) => {
          e.stopPropagation();
          const wasPlaying = !this.audio.paused;
          this._selectTrack(item);
          if (wasPlaying) this.audio.play().catch(() => {});

          // Close the playlist drawer
          const wrapper = document.querySelector('.playlist-wrapper');
          const btn     = document.getElementById('playlist-btn');
          if (wrapper) wrapper.classList.remove('open');
          if (btn)     btn.classList.remove('active');
        });
      });
    }

    _selectTrack(item) {
      this.playlistItems.forEach(li => li.classList.remove('active'));
      item.classList.add('active');

      const src = (item.dataset.src || '').trim();
      if (!src) return;

      const fullSrc = encodeURI(src);
      const currentSrc = decodeURI(this.audio.src || '');
      if (currentSrc.endsWith(src)) return;

      this.audio.src = fullSrc;
      this.slider.value = 0;
      this.slider.max   = 100;
      this.timeCurrent.textContent = '0:00';
      this.timeTotal.textContent   = '0:00';
    }

    togglePlay() {
      if (this.audio.paused) {
        this.audio.play().catch(() => {});
      } else {
        this.audio.pause();
      }
    }
  }

  // ── Event listeners ────────────────────────────────
  function initEvents() {
    // Nav item clicks
    navItems.forEach((item) => {
      item.addEventListener('click', (e) => {
        e.stopPropagation();
        openSection(item.dataset.section);
      });
    });

    // Background overlay click to close
    bgOverlay.addEventListener('click', () => {
      if (activeSection) closeSection();
    });

    // Also close when clicking the blurred wallpaper
    bgWallpaper.addEventListener('click', () => {
      if (activeSection) closeSection();
    });

    // Content panel — only close if clicking the panel itself, not its children
    contentPanel.addEventListener('click', (e) => {
      if (e.target === contentPanel && activeSection) closeSection();
    });

    // Escape key to close
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && activeSection) closeSection();
    });
  }

  // ── Header Animation Loop ─────────────────────────────
  function initHeaderLoop() {
    const handwrite = document.querySelector('.handwrite');
    if (!handwrite) return;

    handwrite.classList.add('animate');

    setInterval(() => {
      // Only loop the animation on mobile screens
      if (window.innerWidth > 600) return;

      handwrite.classList.remove('animate');
      // Trigger reflow to restart animation
      void handwrite.offsetWidth;
      handwrite.classList.add('animate');
    }, 10000);
  }

  // ── Desktop Nav Glitch Reveal ────────────────────────
  function initNavGlitch() {
    if (window.innerWidth <= 600) return;

    // Hide all buttons individually right away to prevent flashing
    navItems.forEach(item => {
      item.style.opacity = '0';
    });

    // Make the container visible so the blur zone / indicator work
    mainNav.style.opacity = '1'; 

    setTimeout(() => {
      navItems.forEach((item, index) => {
        setTimeout(() => {
          item.style.opacity = '1'; // Reveal right as glitch starts
          const scrambler = new TextScrambler(item, 3.6); // 3.6 * 50 = ~180 frames (3 seconds)
          scrambler.scramble();
        }, index * 250); // Slight stagger
      });
    }, 1500);
  }

  // ── Mouse-Following Hoverboard ──────────────────────
  function initHoverboard() {
    const hoverboard = document.getElementById('hoverboard');
    const hoverboardInner = document.getElementById('hoverboard-inner');
    const hoverboardVideo = document.getElementById('hoverboard-video');
    if (!hoverboard) return;

    let mouseX = window.innerWidth * 0.6;
    let mouseY = window.innerHeight * 0.5;
    let targetX = mouseX;
    let targetY = mouseY;
    let isTracking = false;
    let animFrame = null;

    function render() {
      // Calculate velocity for spring tilt physics
      const vx = (targetX - mouseX) * 0.65;
      const vy = (targetY - mouseY) * 0.65;

      mouseX += vx;
      mouseY += vy;

      // Subtle tilt & stretch inertia (less "movy")
      const tilt = Math.min(Math.max(vx * 0.08, -4), 4);
      const stretch = 1 + Math.min(Math.abs(vx) * 0.001, 0.02);

      // Loupe becomes the cursor: anchor exactly at mouse coordinates
      hoverboard.style.transform = `translate3d(${mouseX}px, ${mouseY}px, 0) rotate(${tilt}deg) scale(${stretch})`;

      // Optics Math: Map exact cursor target (mouseX, mouseY) into center of loupe (95, 40) at 1.35x magnification
      if (hoverboardInner) {
        if (hoverboardVideo && bgWallpaper && Math.abs(hoverboardVideo.currentTime - bgWallpaper.currentTime) > 0.1) {
          hoverboardVideo.currentTime = bgWallpaper.currentTime;
        }

        const contentPanel = document.querySelector('.content-panel');
        const hoverboardContent = document.getElementById('hoverboard-content');
        if (contentPanel && hoverboardContent) {
          hoverboardContent.scrollTop = contentPanel.scrollTop;
        }

        const scale = 1.35;
        const offsetX = -mouseX * scale + 95;
        const offsetY = -mouseY * scale + 40;
        hoverboardInner.style.transform = `translate3d(${offsetX}px, ${offsetY}px, 0) scale(${scale})`;
      }

      if (isTracking && activeSection) {
        animFrame = requestAnimationFrame(render);
      }
    }

    window.addEventListener('mousemove', (e) => {
      targetX = e.clientX;
      targetY = e.clientY;

      // Only activate hoverboard when directly hovering over the text content itself
      if (activeSection && e.target.closest('.content-section') && !e.target.closest('.edits-player, .projects-grid')) {
        if (!isTracking) {
          isTracking = true;
          mouseX = targetX;
          mouseY = targetY;
          // Refresh cloned text content for active section
          const target = document.getElementById(`section-${activeSection}`);
          const hoverboardContent = document.getElementById('hoverboard-content');
          if (target && hoverboardContent) {
            hoverboardContent.textContent = '';
            hoverboardContent.appendChild(target.cloneNode(true));
          }
          hoverboard.classList.add('active');
          document.body.classList.add('hide-cursor');
          if (hoverboardVideo && bgWallpaper) {
            hoverboardVideo.currentTime = bgWallpaper.currentTime;
          }
          if (!animFrame) {
            animFrame = requestAnimationFrame(render);
          }
        }
      } else {
        if (isTracking) {
          isTracking = false;
          hoverboard.classList.remove('active');
          document.body.classList.remove('hide-cursor');
          animFrame = null;
        }
      }
    }, { passive: true });
  }

  // ── Music Player ────────────────────────────────────
  function initMusicPlayer() {
    const bgMusic       = document.getElementById('bg-music');
    const muteBtn       = document.getElementById('mute-btn');
    const playBtn       = document.getElementById('play-btn');
    const volumeSlider  = document.getElementById('volume-slider');
    const playbackSlider = document.getElementById('playback-slider');
    const timeCurrent   = document.getElementById('time-current');
    const timeTotal     = document.getElementById('time-total');
    const playlistItems = document.querySelectorAll('#playlist-list li');
    const playlistBtn   = document.getElementById('playlist-btn');
    const playlistWrapper = document.querySelector('.playlist-wrapper');

    if (!bgMusic || !muteBtn || !volumeSlider) return;

    // ── Instantiate the AudioPlayer ──────────────────
    const player = new AudioPlayer({
      audioEl:      bgMusic,
      playBtn:      playBtn,
      muteBtn:      muteBtn,
      volumeSlider: volumeSlider,
      slider:       playbackSlider,
      timeCurrent:  timeCurrent,
      timeTotal:    timeTotal,
      playlistItems: playlistItems,
    });

    // ── Pick a random track on load ──────────────────
    if (playlistItems.length > 0) {
      const randomIndex = Math.floor(Math.random() * playlistItems.length);
      player._selectTrack(playlistItems[randomIndex]);
    }

    // ── Music Prompt Logic ───────
    const musicPrompt = document.getElementById('music-prompt');
    const musicMessage = document.getElementById('music-message');
    const musicControls = document.getElementById('music-controls');
    const btnMusicYes = document.getElementById('btn-music-yes');
    const btnMusicNo = document.getElementById('btn-music-no');
    const playerContainer = document.getElementById('music-player');

    if (btnMusicYes && btnMusicNo) {
      // Gentle entry animation on load
      musicPrompt.style.transition = 'opacity 0.8s cubic-bezier(0.4, 0, 0.2, 1) 0.5s, transform 0.8s cubic-bezier(0.4, 0, 0.2, 1) 0.5s';
      requestAnimationFrame(() => {
        musicPrompt.style.opacity = '1';
        musicPrompt.style.transform = 'scale(1)';
      });

      function swapElements(hideEl, showEl) {
        hideEl.style.transition = 'opacity 0.3s ease, transform 0.3s ease';
        hideEl.style.opacity = '0';
        hideEl.style.transform = 'translateY(-10px)';
        
        setTimeout(() => {
          hideEl.style.display = 'none';
          
          showEl.style.transition = 'none';
          showEl.style.opacity = '0';
          showEl.style.transform = 'translateY(10px)';
          showEl.style.display = 'flex';
          
          void showEl.offsetWidth; // Reflow
          
          showEl.style.transition = 'opacity 0.4s cubic-bezier(0.4, 0, 0.2, 1), transform 0.4s cubic-bezier(0.4, 0, 0.2, 1)';
          showEl.style.opacity = '1';
          showEl.style.transform = 'translateY(0)';
        }, 300);
      }

      btnMusicYes.addEventListener('click', (e) => {
        e.stopPropagation();
        swapElements(musicPrompt, musicControls);
        setTimeout(() => playerContainer.classList.remove('has-prompt'), 300);
        player.initVisualizer(); // Explicitly init visualizer here since stopPropagation blocked the global listener
        bgMusic.play().catch(() => {});
      });

      btnMusicNo.addEventListener('click', (e) => {
        e.stopPropagation();
        swapElements(musicPrompt, musicMessage);
        
        setTimeout(() => {
          swapElements(musicMessage, musicControls);
          setTimeout(() => playerContainer.classList.remove('has-prompt'), 300);
        }, 3500); // Wait 3.5s so they can read the message before it fades out
      });
    }

    // ── Playlist drawer toggle ───────────────────────
    if (playlistBtn && playlistWrapper) {
      playlistBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        playlistWrapper.classList.toggle('open');
        playlistBtn.classList.toggle('active');
      });
      document.addEventListener('click', (e) => {
        if (!playlistWrapper.contains(e.target)) {
          playlistWrapper.classList.remove('open');
          playlistBtn.classList.remove('active');
        }
      });
    }

    // ── Seamless background-video loop ───────────────
    if (bgWallpaper) {
      bgWallpaper.removeAttribute('loop');
      bgWallpaper.addEventListener('ended', () => {
        bgWallpaper.currentTime = 0;
        bgWallpaper.play().catch(() => {});
      });
      bgWallpaper.play().catch(() => {});
    }
  }

  // ── Edits Player (Editing section) ──────────────────
  // The content panel uses mix-blend-mode: difference, which would invert a
  // video's colours. So the <video> lives in a fixed stage outside the panel
  // and is pinned over the #edits-screen placeholder every frame.
  function initEditsPlayer() {
    const screen = document.getElementById('edits-screen');
    const list = document.getElementById('edits-list');
    const stage = document.getElementById('edits-stage');
    const video = document.getElementById('edits-video');
    const bgMusic = document.getElementById('bg-music');
    if (!screen || !list || !stage || !video) return;

    // ── Build the list ───────────────────────────────
    if (EDITS.length === 0) {
      const li = document.createElement('li');
      li.className = 'empty';
      li.textContent = 'No edits uploaded yet';
      list.appendChild(li);
    }
    EDITS.forEach((edit) => {
      const li = document.createElement('li');
      li.textContent = edit.title;
      li.addEventListener('click', (e) => {
        e.stopPropagation();
        selectEdit(edit, li);
      });
      list.appendChild(li);
    });

    function selectEdit(edit, li) {
      list.querySelectorAll('li').forEach((el) => el.classList.toggle('active', el === li));
      video.src = edit.src;
      if (edit.poster) video.poster = edit.poster; else video.removeAttribute('poster');
      stage.classList.add('has-video');
      video.play().catch(() => {});
    }

    // ── Pause background music while an edit plays ───
    let musicWasPlaying = false;
    video.addEventListener('play', () => {
      if (bgMusic && !bgMusic.paused) {
        musicWasPlaying = true;
        bgMusic.pause();
      }
    });
    const resumeMusic = () => {
      if (musicWasPlaying && bgMusic) {
        musicWasPlaying = false;
        bgMusic.play().catch(() => {});
      }
    };
    video.addEventListener('pause', resumeMusic);
    video.addEventListener('ended', resumeMusic);

    // ── Pin the stage over the placeholder ───────────
    let frame = null;
    function sync() {
      frame = null;
      if (activeSection !== 'editing') return;

      const r = screen.getBoundingClientRect();
      const p = contentPanel.getBoundingClientRect();
      // Clip to the part of the panel that is on screen (panel scrolls)
      const visTop = Math.max(p.top, 0);
      const visBottom = Math.min(p.bottom, window.innerHeight);
      const clipTop = Math.max(0, visTop - r.top);
      const clipBottom = Math.max(0, r.bottom - visBottom);

      stage.style.transform = `translate3d(${r.left}px, ${r.top}px, 0)`;
      stage.style.width = `${r.width}px`;
      stage.style.height = `${r.height}px`;
      stage.style.clipPath = `inset(${clipTop}px 0 ${clipBottom}px 0)`;

      frame = requestAnimationFrame(sync);
    }

    editsPlayer = {
      show() {
        stage.classList.add('active');
        if (!frame) frame = requestAnimationFrame(sync);
      },
      hide() {
        stage.classList.remove('active');
        if (frame) {
          cancelAnimationFrame(frame);
          frame = null;
        }
        video.pause();
      },
    };
  }

  // ── Scroll hint: visible while the open section overflows the panel ──
  function initScrollHint() {
    const hint = document.getElementById('scroll-hint');
    if (!hint || !contentPanel) return;

    function update() {
      const remaining = contentPanel.scrollHeight - contentPanel.clientHeight - contentPanel.scrollTop;
      hint.classList.toggle('show', !!activeSection && remaining > 24);
    }

    // Content is swapped and animated on open, so re-measure a few times
    function refresh() {
      contentPanel.scrollTop = 0;
      requestAnimationFrame(update);
      setTimeout(update, 400);
      setTimeout(update, 1200);
    }

    contentPanel.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    hint.addEventListener('click', (e) => {
      e.stopPropagation();
      contentPanel.scrollBy({ top: contentPanel.clientHeight * 0.7, behavior: 'smooth' });
    });

    scrollHint = { update, refresh };
  }

  // ── Projects: card click opens the detail window ────
  function initProjects() {
    const cards = document.querySelectorAll('.content-panel .project-card');
    const modal = document.getElementById('project-modal');
    if (!cards.length || !modal) return;

    const titleEl = modal.querySelector('.project-modal-title');
    const descEl = modal.querySelector('.project-modal-desc');
    const tagsEl = modal.querySelector('.project-modal-tags');
    const linkEl = modal.querySelector('.project-modal-link');
    const closeBtn = document.getElementById('project-modal-close');
    let isOpen = false;

    function openModal(card) {
      titleEl.textContent = card.querySelector('.project-title').textContent;
      descEl.textContent = card.querySelector('.project-desc').textContent;

      tagsEl.textContent = '';
      card.querySelector('.project-tags').textContent.split('\u00b7').forEach((t) => {
        const tag = t.trim();
        if (!tag) return;
        const span = document.createElement('span');
        span.textContent = tag;
        tagsEl.appendChild(span);
      });

      if (card.dataset.url) {
        linkEl.href = card.dataset.url;
        linkEl.textContent = card.dataset.linkLabel || 'Open';
        linkEl.hidden = false;
      } else {
        linkEl.removeAttribute('href');
        linkEl.hidden = true;
      }

      modal.classList.add('open');
      isOpen = true;
      closeBtn.focus();
    }

    function closeModal() {
      if (!isOpen) return;
      modal.classList.remove('open');
      isOpen = false;
    }

    cards.forEach((card) => {
      card.addEventListener('click', (e) => {
        e.stopPropagation();
        openModal(card);
      });
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openModal(card);
        }
      });
    });

    closeBtn.addEventListener('click', closeModal);
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeModal();
    });
    // Capture phase so Escape closes the window before it closes the section
    document.addEventListener('keydown', (e) => {
      if (isOpen && e.key === 'Escape') {
        e.stopPropagation();
        closeModal();
      }
    }, true);

    projectModal = { close: closeModal };
  }

  // ── Initialize ──────────────────────────────────────
  function init() {
    initEvents();
    initMobileScroll();
    initHeaderLoop();
    initNavGlitch();
    initHoverboard();
    initMusicPlayer();
    initEditsPlayer();
    initProjects();
    initScrollHint();
  }

  // Wait for DOM
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
