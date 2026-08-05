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
      const textScrambler = new TextScrambler(target);
      textScrambler.scramble();
    }
  }

  function closeSection() {
    activeSection = null;
    body.classList.remove('section-active');
    hideIndicator();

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

  // ── Initialize ──────────────────────────────────────
  function init() {
    initEvents();
    initMobileScroll();
    initHeaderLoop();
    initNavGlitch();
  }

  // Wait for DOM
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
