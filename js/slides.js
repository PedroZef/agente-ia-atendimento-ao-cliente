/* ============================================================================
   BANCO HORIZON S.A. — CONTROLADOR DA APRESENTAÇÃO PAISAGEM (10 SLIDES)
   Arquivo: js/slides.js
   Objetivo: Controlar navegação (setas Anterior/Próximo em cada slide,
             teclado, dots e swipe), tema claro/escuro e modo tela cheia.
   ============================================================================ */
(function () {
  "use strict";

  const SVG_SUN =
    '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>';
  const SVG_MOON =
    '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';

  const slides = Array.from(document.querySelectorAll(".slide"));
  const totalSlides = slides.length;
  const progressBar = document.getElementById("progressBar");
  const deckDots = document.getElementById("deckDots");
  const themeToggle = document.getElementById("themeToggle");
  const themeIcon = document.getElementById("themeIcon");
  const themeLabel = document.getElementById("themeLabel");
  const fullscreenBtn = document.getElementById("fullscreenBtn");
  const slideDeck = document.getElementById("slideDeck");

  let slideAtual = 1;
  let touchStartX = null;

  function aplicarTema(tema) {
    document.documentElement.setAttribute("data-theme", tema);
    const escuro = tema === "dark";
    if (themeIcon) themeIcon.innerHTML = escuro ? SVG_SUN : SVG_MOON;
    if (themeLabel) themeLabel.textContent = escuro ? "Tema Claro" : "Tema Escuro";
    try {
      localStorage.setItem("horizon_theme", tema);
    } catch (e) {
      // Ignora restrição de armazenamento local
    }
  }

  function criarDots() {
    if (!deckDots) return;
    deckDots.innerHTML = slides
      .map(
        (_, i) =>
          `<button class="dot-btn" type="button" data-goto="${i + 1}" aria-label="Ir para o slide ${
            i + 1
          }">${i + 1}</button>`
      )
      .join("");

    deckDots.querySelectorAll(".dot-btn").forEach((btn) => {
      btn.addEventListener("click", () => irParaSlide(Number(btn.dataset.goto)));
    });
  }

  function irParaSlide(numero, atualizarHash = true) {
    const alvo = Math.max(1, Math.min(totalSlides, numero));
    slideAtual = alvo;

    slides.forEach((slide, idx) => {
      const ativo = idx + 1 === alvo;
      slide.classList.toggle("active", ativo);
      slide.setAttribute("aria-hidden", ativo ? "false" : "true");

      const prevBtn = slide.querySelector('[data-action="prev"]');
      const nextBtn = slide.querySelector('[data-action="next"]');
      if (prevBtn) prevBtn.disabled = alvo === 1;
      if (nextBtn) nextBtn.disabled = alvo === totalSlides;
    });

    if (deckDots) {
      deckDots.querySelectorAll(".dot-btn").forEach((dot, idx) => {
        const ativo = idx + 1 === alvo;
        dot.classList.toggle("active", ativo);
        dot.setAttribute("aria-current", ativo ? "step" : "false");
      });
    }

    if (progressBar) {
      progressBar.style.width = `${(alvo / totalSlides) * 100}%`;
    }

    if (atualizarHash && window.history && window.history.replaceState) {
      window.history.replaceState(null, "", `#slide-${alvo}`);
    }
  }

  function alternarTelaCheia() {
    if (!document.fullscreenElement) {
      const alvo = document.documentElement;
      if (alvo.requestFullscreen) {
        alvo.requestFullscreen().catch(() => {});
      }
    } else if (document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
  }

  function lerSlideInicialDaUrl() {
    const match = window.location.hash.match(/^#slide-(\d+)$/);
    if (match) {
      const n = Number(match[1]);
      if (n >= 1 && n <= totalSlides) return n;
    }
    return 1;
  }

  function iniciar() {
    let temaSalvo = "dark";
    try {
      temaSalvo = localStorage.getItem("horizon_theme") || "dark";
    } catch (e) {
      temaSalvo = "dark";
    }
    aplicarTema(temaSalvo);

    if (themeToggle) {
      themeToggle.addEventListener("click", () => {
        const atual = document.documentElement.getAttribute("data-theme");
        aplicarTema(atual === "dark" ? "light" : "dark");
      });
    }

    if (fullscreenBtn) {
      fullscreenBtn.addEventListener("click", alternarTelaCheia);
    }

    criarDots();

    // Conecta os botões Anterior / Próximo presentes no rodapé de todos os slides
    document.querySelectorAll('[data-action="prev"]').forEach((btn) => {
      btn.addEventListener("click", () => irParaSlide(slideAtual - 1));
    });
    document.querySelectorAll('[data-action="next"]').forEach((btn) => {
      btn.addEventListener("click", () => irParaSlide(slideAtual + 1));
    });

    // Atalhos de teclado (setas esquerda/direita, Home/End, F para tela cheia)
    document.addEventListener("keydown", (e) => {
      if (e.target && ["INPUT", "TEXTAREA"].includes(e.target.tagName)) return;
      if (e.key === "ArrowRight" || e.key === "PageDown") {
        e.preventDefault();
        irParaSlide(slideAtual + 1);
      } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
        e.preventDefault();
        irParaSlide(slideAtual - 1);
      } else if (e.key === "Home") {
        e.preventDefault();
        irParaSlide(1);
      } else if (e.key === "End") {
        e.preventDefault();
        irParaSlide(totalSlides);
      } else if (e.key.toLowerCase() === "f") {
        e.preventDefault();
        alternarTelaCheia();
      }
    });

    // Gesto swipe horizontal em dispositivos touch
    if (slideDeck) {
      slideDeck.addEventListener(
        "touchstart",
        (e) => {
          if (e.changedTouches && e.changedTouches[0]) {
            touchStartX = e.changedTouches[0].clientX;
          }
        },
        { passive: true }
      );
      slideDeck.addEventListener(
        "touchend",
        (e) => {
          if (touchStartX === null || !e.changedTouches || !e.changedTouches[0]) return;
          const deltaX = e.changedTouches[0].clientX - touchStartX;
          touchStartX = null;
          if (Math.abs(deltaX) > 45) {
            irParaSlide(deltaX < 0 ? slideAtual + 1 : slideAtual - 1);
          }
        },
        { passive: true }
      );
    }

    irParaSlide(lerSlideInicialDaUrl(), false);
  }

  iniciar();
})();
