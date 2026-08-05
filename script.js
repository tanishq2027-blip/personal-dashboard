/**
 * Personal Dashboard — Script
 * Handles: wallpaper, sliding indicator, section toggling, and Matrix glitch effect
 */

(function () {
  'use strict';

  // ── Config ──────────────────────────────────────────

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
        hoverboardContent.innerHTML = target.outerHTML;
      }
      const textScrambler = new TextScrambler(target);
      textScrambler.scramble();
    }
  }

  function closeSection() {
    activeSection = null;
    body.classList.remove('section-active');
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

  // ── Event listeners ────────────────────────────────
  function initEvents() {
    // Start background music seamlessly on first click (to bypass browser autoplay block)
    const bgMusic = document.getElementById('bg-music');
    let musicStarted = false;
    
    // Audio Context vars for beat visualizer
    let audioCtx;
    let analyser;
    let dataArray;
    const beatVisualizer = document.getElementById('beat-visualizer');

    function startBeatVisualizer() {
      if (!beatVisualizer) return;
      
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      
      audioCtx = new AudioContext();
      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 1024; // High resolution to isolate frequencies
      analyser.smoothingTimeConstant = 0.1; // Extremely low smoothing for razor-sharp, instant drops
      
      const source = audioCtx.createMediaElementSource(bgMusic);
      
      // Decouple the volume control from the HTML element to prevent browsers from scaling the analyser data
      window.audioGainNode = audioCtx.createGain();
      
      source.connect(analyser);
      analyser.connect(window.audioGainNode);
      window.audioGainNode.connect(audioCtx.destination);
      
      // Sync the gain node with current slider and force native audio to 100%
      const volumeSlider = document.getElementById('volume-slider');
      const val = volumeSlider ? parseFloat(volumeSlider.value) : 0.35;
      window.audioGainNode.gain.value = Math.pow(val, 2);
      bgMusic.volume = 1; // Analyser will always get 100% signal
      
      const bufferLength = analyser.frequencyBinCount;
      dataArray = new Uint8Array(bufferLength);
      
      function renderFrame() {
        requestAnimationFrame(renderFrame);
        
        const currentVol = window.audioGainNode ? window.audioGainNode.gain.value : bgMusic.volume;
        if (currentVol === 0 || bgMusic.paused) {
          beatVisualizer.style.opacity = 0;
          return; // The next frame is already requested above, so it won't die
        }
        
        analyser.getByteFrequencyData(dataArray);
        
        // Calculate bin size based on sample rate (usually 44100)
        const audioSampleRate = audioCtx.sampleRate || 44100;
        const binSize = (audioSampleRate / 2) / analyser.frequencyBinCount;
        
        // The user requested hi-hat frequencies only: 3kHz - 20kHz
        const minFreq = 3000;
        const maxFreq = 20000;
        const minBin = Math.max(0, Math.floor(minFreq / binSize));
        const maxBin = Math.min(analyser.frequencyBinCount - 1, Math.floor(maxFreq / binSize));
        
        // Find the absolute maximum amplitude
        let maxVal = 0;
        for (let i = minBin; i <= maxBin; i++) {
          if (dataArray[i] > maxVal) {
            maxVal = dataArray[i];
          }
        }
        
        // Lowered threshold to 130 because high frequencies (3kHz+) inherently contain much less raw energy than bass.
        // Even at full volume, hi-hats rarely hit 200+ like kick drums do.
        let normalized = (maxVal - 130) / (255 - 130);
        if (normalized < 0) normalized = 0;
        if (normalized > 1) normalized = 1;
        
        // Extremely steep curve so that it's pitch black unless it's a perfect peak hit
        let flashIntensity = Math.pow(normalized, 5);
        
        // The visualizer flashes at full intensity regardless of the volume slider,
        // it only stops completely if the volume is muted or paused (handled at top of loop).
        beatVisualizer.style.opacity = flashIntensity;
      }
      
      renderFrame();
    }

    window.addEventListener('click', () => {
      if (!musicStarted && bgMusic) {
        const volumeSlider = document.getElementById('volume-slider');
        const sliderVal = volumeSlider ? parseFloat(volumeSlider.value) : 0.35;
        bgMusic.volume = Math.pow(sliderVal, 2);
        
        try {
          startBeatVisualizer();
        } catch (e) {
          console.error("Beat visualizer failed to start:", e);
        }
        
        bgMusic.play().catch(e => console.log("Autoplay blocked:", e));
        musicStarted = true;
      } else if (audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume();
      }
    });

    // Nav item clicks
    navItems.forEach((item) => {
      item.addEventListener('click', (e) => {
        e.stopPropagation();
        openSection(item.dataset.section);
      });
    });

    // Background overlay click to close
    bgOverlay.addEventListener('click', () => {
      if (activeSection) {
        closeSection();
      }
    });

    // Also close when clicking the blurred wallpaper
    bgWallpaper.addEventListener('click', () => {
      if (activeSection) {
        closeSection();
      }
    });

    // Content panel — only close if clicking the panel itself, not its children
    contentPanel.addEventListener('click', (e) => {
      if (e.target === contentPanel && activeSection) {
        closeSection();
      }
    });

    // Escape key to close
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && activeSection) {
        closeSection();
      }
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
      if (activeSection && e.target.closest('.content-section')) {
        if (!isTracking) {
          isTracking = true;
          mouseX = targetX;
          mouseY = targetY;
          // Refresh cloned text content for active section
          const target = document.getElementById(`section-${activeSection}`);
          const hoverboardContent = document.getElementById('hoverboard-content');
          if (target && hoverboardContent) {
            hoverboardContent.innerHTML = target.outerHTML;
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
    const bgMusic = document.getElementById('bg-music');
    const muteBtn = document.getElementById('mute-btn');
    const playBtn = document.getElementById('play-btn');
    const volumeSlider = document.getElementById('volume-slider');
    const iconMuted = document.querySelector('.icon-muted');
    const iconUnmuted = document.querySelector('.icon-unmuted');
    const iconPlay = document.querySelector('.icon-play');
    const iconPause = document.querySelector('.icon-pause');
    
    const playbackSlider = document.getElementById('playback-slider');
    const timeCurrent = document.getElementById('time-current');
    const timeTotal = document.getElementById('time-total');

    if (!bgMusic || !muteBtn || !volumeSlider) return;

    // Pick random track on load
    const plItems = document.querySelectorAll('#playlist-list li');
    if (plItems.length > 0) {
      const randomIndex = Math.floor(Math.random() * plItems.length);
      const randomItem = plItems[randomIndex];
      
      plItems.forEach(li => li.classList.remove('active'));
      randomItem.classList.add('active');
      
      const newSrc = randomItem.getAttribute('data-src');
      if (newSrc) {
        bgMusic.src = newSrc;
      }
    }

    // Auto-play workaround for browser policies
    let hasInteracted = false;
    const initialPlay = () => {
      if (!hasInteracted && bgMusic.paused) {
        hasInteracted = true;
        bgMusic.play().catch(e => console.log('Autoplay blocked:', e));
      }
      document.removeEventListener('click', initialPlay);
      document.removeEventListener('keydown', initialPlay);
    };
    document.addEventListener('click', initialPlay);
    document.addEventListener('keydown', initialPlay);
    
    // Attempt immediate play
    bgMusic.play().catch(e => console.log('Initial autoplay blocked by browser'));
    
    function formatTime(seconds) {
      if (isNaN(seconds)) return "0:00";
      const m = Math.floor(seconds / 60);
      const s = Math.floor(seconds % 60);
      return `${m}:${s.toString().padStart(2, '0')}`;
    }

    if (bgMusic.readyState >= 1) {
      playbackSlider.max = bgMusic.duration;
      timeTotal.textContent = formatTime(bgMusic.duration);
    }
    bgMusic.addEventListener('loadedmetadata', () => {
      playbackSlider.max = bgMusic.duration;
      timeTotal.textContent = formatTime(bgMusic.duration);
    });

    let isSeeking = false;
    playbackSlider.addEventListener('mousedown', () => isSeeking = true);
    playbackSlider.addEventListener('touchstart', () => isSeeking = true, {passive: true});
    playbackSlider.addEventListener('mouseup', () => isSeeking = false);
    playbackSlider.addEventListener('touchend', () => isSeeking = false);

    playbackSlider.addEventListener('input', (e) => {
      e.stopPropagation();
      timeCurrent.textContent = formatTime(e.target.value);
      bgMusic.currentTime = e.target.value;
    });
    playbackSlider.addEventListener('click', (e) => e.stopPropagation());

    bgMusic.addEventListener('timeupdate', () => {
      if (!isSeeking) {
        playbackSlider.value = bgMusic.currentTime;
        timeCurrent.textContent = formatTime(bgMusic.currentTime);
      }
    });

    let isMuted = false;
    let previousSliderValue = parseFloat(volumeSlider.value) || 0.35;
    
    // Set initial volume
    bgMusic.volume = Math.pow(previousSliderValue, 2);
    
    if (playBtn) {
      playBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (bgMusic.paused) {
          bgMusic.play();
        } else {
          bgMusic.pause();
        }
      });
      
      bgMusic.addEventListener('play', () => {
        if (iconPlay) iconPlay.style.display = 'none';
        if (iconPause) iconPause.style.display = 'block';
      });
      
      bgMusic.addEventListener('pause', () => {
        if (iconPlay) iconPlay.style.display = 'block';
        if (iconPause) iconPause.style.display = 'none';
      });
    }

    function updateIcons() {
      const currentVol = window.audioGainNode ? window.audioGainNode.gain.value : bgMusic.volume;
      if (currentVol === 0 || isMuted) {
        iconMuted.style.display = 'block';
        iconUnmuted.style.display = 'none';
      } else {
        iconMuted.style.display = 'none';
        iconUnmuted.style.display = 'block';
      }
    }

    muteBtn.addEventListener('click', () => {
      if (isMuted) {
        let vol = Math.pow(previousSliderValue, 2);
        if (window.audioGainNode) {
          window.audioGainNode.gain.value = vol;
          bgMusic.volume = 1;
        } else {
          bgMusic.volume = vol;
        }
        volumeSlider.value = previousSliderValue;
        isMuted = false;
      } else {
        if (window.audioGainNode) {
          window.audioGainNode.gain.value = 0;
          bgMusic.volume = 1;
        } else {
          bgMusic.volume = 0;
        }
        volumeSlider.value = 0;
        isMuted = true;
      }
      updateIcons();
    });

    volumeSlider.addEventListener('input', (e) => {
      e.stopPropagation();
      const val = parseFloat(e.target.value);
      const vol = Math.pow(val, 2);
      
      if (window.audioGainNode) {
        window.audioGainNode.gain.value = vol;
        bgMusic.volume = 1;
      } else {
        bgMusic.volume = vol;
      }
      
      isMuted = val === 0;
      if (!isMuted) {
        previousSliderValue = val;
      }
      updateIcons();
    });

    volumeSlider.addEventListener('click', (e) => e.stopPropagation());
    
    // Playlist logic
    const playlistBtn = document.getElementById('playlist-btn');
    const playlistWrapper = document.querySelector('.playlist-wrapper');
    const playlistItems = document.querySelectorAll('#playlist-list li');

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
      
      playlistItems.forEach(item => {
        item.addEventListener('click', (e) => {
          e.stopPropagation();
          playlistItems.forEach(li => li.classList.remove('active'));
          item.classList.add('active');
          const newSrc = item.getAttribute('data-src');
          if (newSrc && bgMusic.src.indexOf(newSrc) === -1) {
            const isPlaying = !bgMusic.paused;
            bgMusic.src = newSrc;
            if (isPlaying) {
              bgMusic.play().catch(err => console.log('Autoplay blocked:', err));
            }
            playlistWrapper.classList.remove('open');
            playlistBtn.classList.remove('active');
          }
        });
      });
    }

    updateIcons();
  }

  // ── Initialize ──────────────────────────────────────
  function init() {
    initEvents();
    initMobileScroll();
    initHeaderLoop();
    initNavGlitch();
    initHoverboard();
    initMusicPlayer();
  }

  // Wait for DOM
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
