/* El Mesón de la Oreja — asistente de voz.
   Funciona solo con las APIs del navegador (Web Speech): sin servicios externos.
   Lógica original conservada; se han actualizado iconos y accesibilidad del diálogo. */
(() => {
  "use strict";

  const $ = (selector) => document.querySelector(selector);
  const overlay = $("#voiceOverlay");
  const orb = $("#voiceOrb");
  const status = $("#voiceStatus");
  const answer = $("#voiceAnswer");
  const startButton = $("#voiceStart");
  const stopButton = $("#voiceStop");
  const hint = $("#voiceHint");
  const closeButton = $("#voiceClose");
  const panel = overlay.querySelector(".voice-panel");
  let lastFocus = null;
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const speechSupported = "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;

    let recognition = null;
    let isListening = false;
    let isSpeaking = false;
    let speechRun = 0;
    let availableVoices = [];
    let selectedVoice = null;

    function setStatus(message, state = "idle") {
      status.textContent = message;
      orb.classList.toggle("listening", state === "listening");
      orb.classList.toggle("speaking", state === "speaking");
    }

    // Android puede cargar la lista de voces de forma asíncrona.
    function loadVoices() {
      if (!speechSupported) return [];
      availableVoices = window.speechSynthesis.getVoices() || [];

      selectedVoice =
        availableVoices.find(v => /^es[-_]ES$/i.test(v.lang) && v.localService) ||
        availableVoices.find(v => /^es[-_]ES$/i.test(v.lang)) ||
        availableVoices.find(v => /^es([-_]|$)/i.test(v.lang) && v.localService) ||
        availableVoices.find(v => /^es([-_]|$)/i.test(v.lang)) ||
        null;

      return availableVoices;
    }

    if (speechSupported) {
      loadVoices();
      window.speechSynthesis.onvoiceschanged = loadVoices;
    }

    function stopSpeaking() {
      speechRun++;
      if (speechSupported) {
        try { window.speechSynthesis.cancel(); } catch (_) {}
      }
      isSpeaking = false;
    }

    // Reproduce sin servicios externos. Reintenta una vez si Android no inicia el audio.
    function speak(message) {
      answer.textContent = message;

      if (!speechSupported) {
        setStatus("Este navegador no admite reproducción de voz.");
        hint.textContent = "Puedes leer la respuesta en pantalla o probar con Chrome actualizado.";
        return;
      }

      stopSpeaking();
      const thisRun = speechRun;
      isSpeaking = true;
      setStatus("Preparando la respuesta de voz…", "speaking");

      const trySpeak = (attempt) => {
        if (thisRun !== speechRun || !overlay.classList.contains("open")) return;

        try {
          window.speechSynthesis.cancel();

          const utterance = new SpeechSynthesisUtterance(message);
          utterance.lang = "es-ES";
          utterance.rate = 0.93;
          utterance.pitch = 1;
          utterance.volume = 1;

          loadVoices();
          if (selectedVoice) utterance.voice = selectedVoice;

          let started = false;

          utterance.onstart = () => {
            started = true;
            isSpeaking = true;
            setStatus("Te estoy respondiendo…", "speaking");
          };

          utterance.onend = () => {
            if (thisRun !== speechRun) return;
            isSpeaking = false;
            setStatus("¿Quieres preguntarme otra cosa?");
            startButton.textContent = "Hablar de nuevo";
          };

          utterance.onerror = (event) => {
            if (thisRun !== speechRun) return;
            if (event.error === "canceled" || event.error === "interrupted") return;

            if (attempt < 1) {
              setStatus("Reintentando la reproducción…", "speaking");
              window.setTimeout(() => trySpeak(attempt + 1), 250);
            } else {
              isSpeaking = false;
              setStatus("No se ha podido reproducir la voz. Inténtalo de nuevo.");
              hint.textContent = "Comprueba el volumen multimedia del móvil. Si sigue fallando, pulsa Hablar de nuevo y revisa que el móvil no esté en silencio.";
            }
          };

          window.speechSynthesis.speak(utterance);

          // Algunos dispositivos Android dejan la síntesis pausada.
          window.setTimeout(() => {
            if (thisRun !== speechRun || started) return;
            try { window.speechSynthesis.resume(); } catch (_) {}
          }, 150);

          // Si no empieza, vuelve a iniciar la síntesis una sola vez.
          window.setTimeout(() => {
            if (thisRun !== speechRun || started || !isSpeaking) return;
            if (attempt < 1) {
              try { window.speechSynthesis.cancel(); } catch (_) {}
              window.setTimeout(() => trySpeak(attempt + 1), 200);
            } else {
              isSpeaking = false;
              setStatus("No se ha podido reproducir la voz. Pulsa para volver a intentarlo.");
              hint.textContent = "La disponibilidad de voces depende del dispositivo. Comprueba el volumen multimedia y las voces de texto a voz de Android.";
            }
          }, 1800);
        } catch (_) {
          if (attempt < 1) {
            window.setTimeout(() => trySpeak(attempt + 1), 250);
          } else {
            isSpeaking = false;
            setStatus("No se ha podido iniciar la voz en este dispositivo.");
          }
        }
      };

      // Da tiempo a Android Chrome para actualizar la cola de audio.
      window.setTimeout(() => trySpeak(0), 120);
    }

    function normalise(text) {
      return text.toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[¿?¡!,.;:]/g, " ")
        .replace(/\s+/g, " ")
        .trim();
    }

    function includesAny(text, words) {
      return words.some(word => text.includes(word));
    }

    function getReply(question) {
      const q = normalise(question);

      if (!q) return "No he entendido la pregunta. Puedes preguntarme por la dirección, los horarios, el teléfono o nuestras especialidades.";

      if (includesAny(q, ["hola", "buenas", "buenos dias", "buenas tardes", "buenas noches"])) {
        return "¡Hola! Bienvenido al Mesón de la Oreja. Puedo ayudarte con la dirección, el horario, el teléfono y nuestras especialidades. ¿Qué necesitas saber?";
      }

      if (includesAny(q, ["adios", "hasta luego", "gracias", "muchas gracias"])) {
        return "¡Gracias por contactar con el Mesón de la Oreja! Esperamos verte pronto. Si necesitas confirmar algo, puedes llamarnos al nueve uno tres, dos cuatro, uno tres, dos dos.";
      }

      if (includesAny(q, ["donde esta", "direccion", "ubicacion", "como llegar", "calle", "mapa", "donde queda"])) {
        return "Estamos en la calle de Longares, número treinta y dos, en San Blas-Canillejas, Madrid. Puedes abrir Google Maps desde el apartado Cómo llegar de esta página.";
      }

      if (includesAny(q, ["telefono", "llamar", "contacto", "numero de telefono", "reservar", "reserva", "mesa"])) {
        return "El teléfono del restaurante es nueve uno tres, dos cuatro, uno tres, dos dos. Para confirmar reservas, disponibilidad o cualquier detalle, lo mejor es llamar directamente al restaurante.";
      }

      if (includesAny(q, ["domingo", "domingos"])) {
        return "Los domingos el Mesón de la Oreja está cerrado. Para planificar tu visita otro día, puedes confirmar el horario por teléfono.";
      }

      if (includesAny(q, ["horario", "hora abre", "a que hora", "cuando abre", "cuando cierra", "abierto", "abre hoy", "cierra hoy"])) {
        return "El restaurante cierra los domingos. No tengo confirmado el horario exacto de los demás días, así que para no darte información equivocada te recomiendo llamar al nueve uno tres, dos cuatro, uno tres, dos dos.";
      }

      if (includesAny(q, ["precio", "precios", "cuanto cuesta", "cuanto vale", "carta", "menu", "economico", "barato", "caro"])) {
        return "Tenemos cocina tradicional, tapas y raciones, pero no dispongo de una carta de precios actualizada. Para conocer el precio de cada plato o el menú del día, puedes llamar al nueve uno tres, dos cuatro, uno tres, dos dos.";
      }

      if (includesAny(q, ["pulpo"])) {
        return "Ahora mismo el pulpo no está en nuestra carta. Te recomendamos probar la oreja y nuestras tapas y raciones. Para conocer la carta del día, puedes llamar al nueve uno tres, dos cuatro, uno tres, dos dos.";
      }

      if (includesAny(q, ["oreja", "especialidad", "especialidades", "tapa", "tapas", "racion", "raciones", "comida", "comer", "plato", "platos", "cocina"])) {
        return "El Mesón de la Oreja es conocido por su cocina tradicional y sus tapas y raciones. Entre nuestras especialidades está la oreja, que da nombre a la casa. La disponibilidad puede cambiar, así que pregunta al restaurante por la carta del día.";
      }

      if (includesAny(q, ["aparcamiento", "parking", "aparcar", "metro", "autobus", "transporte"])) {
        return "Estamos en la calle de Longares, número treinta y dos, en San Blas-Canillejas, Madrid. Puedes abrir Google Maps desde la sección Cómo llegar para consultar la ruta.";
      }

      if (includesAny(q, ["alergia", "alergeno", "alergenos", "gluten", "celiaco", "celiaquia", "intolerancia", "vegetariano", "vegano"])) {
        return "Para confirmar alérgenos, ingredientes o adaptar un plato a tus necesidades alimentarias, habla directamente con el personal antes de pedir. No quiero darte información sobre ingredientes que no esté confirmada.";
      }

      if (includesAny(q, ["perro", "mascota", "terraza", "accesible", "silla de ruedas", "ninos", "trona"])) {
        return "No tengo confirmada esa información del restaurante. Para asegurarte antes de venir, llama al nueve uno tres, dos cuatro, uno tres, dos dos.";
      }

      return "Puedo ayudarte con la dirección, el teléfono, el cierre de los domingos, las especialidades y la información general del restaurante. Para precios exactos, el horario completo o cualquier detalle que no tenga confirmado, puedes llamar al nueve uno tres, dos cuatro, uno tres, dos dos.";
    }

    function openVoice(event) {
      lastFocus = event && event.currentTarget ? event.currentTarget : document.activeElement;
      overlay.classList.add("open");
      overlay.setAttribute("aria-hidden", "false");
      document.body.classList.add("is-locked");
      window.setTimeout(() => (startButton.disabled ? closeButton : startButton).focus(), 50);

      // Actualiza voces después de una interacción directa del usuario.
      if (speechSupported) {
        loadVoices();
        try { window.speechSynthesis.resume(); } catch (_) {}
      }

      if (!SpeechRecognition) {
        setStatus("La función de escuchar no está disponible en este navegador.");
        hint.textContent = "Prueba con Google Chrome actualizado y abre la web mediante HTTPS.";
        startButton.disabled = true;
      } else {
        startButton.disabled = false;
        setStatus("Pulsa el botón y haz tu pregunta.");
        hint.textContent = "Pulsa Hablar ahora y permite el acceso al micrófono.";
      }
    }

    function stopAll() {
      isListening = false;
      if (recognition) {
        try { recognition.abort(); } catch (_) {}
      }
      stopSpeaking();
      setStatus("Pulsa el botón y haz tu pregunta.");
      startButton.textContent = "Hablar ahora";
    }

    function closeVoice() {
      stopAll();
      overlay.classList.remove("open");
      overlay.setAttribute("aria-hidden", "true");
      if (!document.body.classList.contains("menu-open")) document.body.classList.remove("is-locked");
      if (lastFocus && typeof lastFocus.focus === "function") lastFocus.focus({ preventScroll: true });
    }

    function startListening() {
      if (!SpeechRecognition) {
        setStatus("Este navegador no permite reconocer la voz.");
        hint.textContent = "Abre la página en Google Chrome actualizado.";
        return;
      }

      if (!window.isSecureContext && location.hostname !== "localhost") {
        setStatus("El micrófono necesita una conexión segura.");
        hint.textContent = "Abre la web mediante HTTPS y permite el acceso al micrófono.";
        return;
      }

      if (isListening) {
        try { recognition.stop(); } catch (_) {}
        return;
      }

      stopSpeaking();
      try { window.speechSynthesis.resume(); } catch (_) {}

      recognition = new SpeechRecognition();
      recognition.lang = "es-ES";
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      recognition.continuous = false;

      recognition.onstart = () => {
        isListening = true;
        startButton.textContent = "Escuchando…";
        setStatus("Te escucho. Haz tu pregunta ahora.", "listening");
        hint.textContent = "Habla con claridad y espera a que termine la respuesta.";
      };

      recognition.onresult = (event) => {
        const transcript = event.results[0][0].transcript;
        const reply = getReply(transcript);
        answer.textContent = "Te he entendido: “" + transcript + "”";

        // El reconocimiento ya terminó; inicia la respuesta después de una pausa corta.
        window.setTimeout(() => {
          if (!overlay.classList.contains("open")) return;
          speak(reply);
        }, 300);
      };

      recognition.onerror = (event) => {
        isListening = false;
        startButton.textContent = "Hablar de nuevo";

        const messages = {
          "not-allowed": "No hay permiso para usar el micrófono.",
          "service-not-allowed": "El navegador no permite utilizar el micrófono.",
          "no-speech": "No he oído nada. Inténtalo de nuevo.",
          "audio-capture": "No encuentro un micrófono disponible.",
          "network": "El reconocimiento de voz no está disponible por ahora."
        };

        setStatus(messages[event.error] || "No he podido escuchar bien. Inténtalo de nuevo.");

        if (event.error === "not-allowed" || event.error === "service-not-allowed") {
          hint.textContent = "Revisa los permisos del micrófono en los ajustes de Chrome.";
        }
      };

      recognition.onend = () => {
        isListening = false;
        if (!isSpeaking) startButton.textContent = "Hablar de nuevo";
      };

      try {
        recognition.start();
      } catch (_) {
        isListening = false;
        setStatus("No he podido activar el micrófono. Vuelve a intentarlo.");
      }
    }

    document.querySelectorAll("[data-open-voice]").forEach(button => {
      button.addEventListener("click", openVoice);
    });

    closeButton.addEventListener("click", closeVoice);
    startButton.addEventListener("click", startListening);

    stopButton.addEventListener("click", () => {
      stopAll();
      answer.textContent = "Voz detenida. Puedes hacer otra pregunta cuando quieras.";
    });

    overlay.addEventListener("click", event => {
      if (event.target === overlay) closeVoice();
    });

    document.addEventListener("keydown", event => {
      if (!overlay.classList.contains("open")) return;
      if (event.key === "Escape") { closeVoice(); return; }
      if (event.key === "Tab") {
        const items = Array.from(panel.querySelectorAll("button:not([disabled])"));
        if (!items.length) return;
        const i = items.indexOf(document.activeElement);
        if (event.shiftKey && i <= 0) { event.preventDefault(); items[items.length - 1].focus(); }
        else if (!event.shiftKey && i === items.length - 1) { event.preventDefault(); items[0].focus(); }
      }
    });

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        stopSpeaking();
        if (recognition && isListening) {
          try { recognition.abort(); } catch (_) {}
          isListening = false;
        }
      }
    });
})();
