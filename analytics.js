(() => {
  "use strict";

  const config = window.HTML_ANALYTICS_CONFIG || {};
  const configured = typeof config.supabaseUrl === "string" &&
    config.supabaseUrl.startsWith("https://") &&
    !config.supabaseUrl.includes("YOUR_PROJECT") &&
    typeof config.supabaseAnonKey === "string" &&
    config.supabaseAnonKey.length > 20 &&
    !config.supabaseAnonKey.includes("YOUR_SUPABASE");

  if (!configured || !window.supabase) {
    console.info("HTML Trainer analytics is not configured yet. The quiz still works normally.");
    return;
  }

  const db = window.supabase.createClient(config.supabaseUrl, config.supabaseAnonKey);
  const VISITOR_KEY = "html_exam_visitor_key";
  const CONSENT_KEY = "html_exam_analytics_consent";
  const NICKNAME_KEY = "html_exam_nickname";
  const SESSION_KEY = "html_exam_session_key";

  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function(c) {
      const r = Math.random() * 16 | 0;
      return (c === "x" ? r : (r & 3 | 8)).toString(16);
    });
  }
  function stored(storage, key) {
    try { return storage.getItem(key); } catch (_) { return null; }
  }
  function save(storage, key, value) {
    try { storage.setItem(key, value); } catch (_) {}
  }

  const visitorKey = stored(localStorage, VISITOR_KEY) || uuid();
  const sessionKey = stored(sessionStorage, SESSION_KEY) || uuid();
  save(localStorage, VISITOR_KEY, visitorKey);
  save(sessionStorage, SESSION_KEY, sessionKey);

  let enabled = false;
  let ready = false;
  let initPromise = null;

  async function write(table, row) {
    if (!enabled || !ready) return new Error("Analytics is not connected.");
    const result = await db.from(table).insert(row);
    if (result.error) {
      console.warn("Analytics insert failed:", table, result.error.message);
      return result.error;
    }
    return null;
  }

  async function event(eventType, section, details) {
    return write("activity_events", {
      visitor_key: visitorKey,
      session_key: sessionKey,
      event_type: eventType,
      section: section || null,
      details: details || {}
    });
  }

  async function startTracking() {
    if (initPromise) return initPromise;
    initPromise = (async function() {
      const nickname = stored(localStorage, NICKNAME_KEY);
      const participant = {
        visitor_key: visitorKey,
        last_seen_at: new Date().toISOString()
      };
      if (nickname) participant.nickname = nickname;

      const insertResult = await db.from("participants").insert(participant);
      if (insertResult.error && insertResult.error.code === "23505") {
        const refresh = { last_seen_at: new Date().toISOString() };
        if (nickname) refresh.nickname = nickname;
        const updateResult = await db.from("participants").update(refresh).eq("visitor_key", visitorKey);
        if (updateResult.error) {
          console.warn("Could not refresh analytics participant:", updateResult.error.message);
          initPromise = null;
          return;
        }
      } else if (insertResult.error) {
        console.warn("Could not register analytics participant:", insertResult.error.message);
        initPromise = null;
        return;
      }
      ready = true;
      await db.from("page_visits").insert({
        visitor_key: visitorKey,
        session_key: sessionKey,
        page_path: window.location.pathname || "/"
      });
      await event("page_view", "mcq", { title: document.title });
      await event("section_open", "mcq", { source: "initial_page_load" });
      document.dispatchEvent(new CustomEvent("html-analytics-ready"));
    })();
    return initPromise;
  }

  function consentBanner() {
    if (document.getElementById("htmlAnalyticsConsent")) return;
    const style = document.createElement("style");
    style.textContent =
      "#htmlAnalyticsConsent{position:fixed;z-index:9999;left:16px;right:16px;bottom:16px;max-width:760px;margin:auto;padding:18px;background:#14243c;color:#f0f6ff;border:1px solid #6386b9;border-radius:16px;box-shadow:0 18px 50px #0009;font:14px/1.5 Segoe UI,Arial}" +
      "#htmlAnalyticsConsent p{margin:7px 0 12px;color:#c0cee2}" +
      "#htmlAnalyticsConsent input{background:#09172a;color:white;border:1px solid #49658c;border-radius:8px;padding:8px;margin:0 0 10px;width:100%}" +
      "#htmlAnalyticsConsent button{padding:9px 13px;border-radius:9px;border:0;font-weight:700;cursor:pointer;margin:3px}" +
      "#htmlAnalyticsConsent .accept{background:#79aaff;color:#071426}" +
      "#htmlAnalyticsConsent .decline{background:#263b59;color:#eef5ff}";
    document.head.appendChild(style);

    const box = document.createElement("div");
    box.id = "htmlAnalyticsConsent";
    box.innerHTML =
      "<strong>Help improve this study website?</strong>" +
      "<p>With your permission, this site records your quiz choices, correct/incorrect results, which practice sections you open, and code answers you explicitly submit. The site owner can review these answers. A random browser ID is used; a nickname is optional. Do not enter your real name, email, password, or other sensitive information in code answers.</p>" +
      "<input id='htmlAnalyticsNickname' maxlength='40' placeholder='Optional nickname or participant code (not your real name)'>" +
      "<div><button class='accept' id='htmlAnalyticsAccept'>Agree & continue</button>" +
      "<button class='decline' id='htmlAnalyticsDecline'>Continue without analytics</button></div>";
    document.body.appendChild(box);
    document.getElementById("htmlAnalyticsAccept").addEventListener("click", async function() {
      const nickname = document.getElementById("htmlAnalyticsNickname").value.trim();
      if (nickname) save(localStorage, NICKNAME_KEY, nickname.slice(0, 40));
      save(localStorage, CONSENT_KEY, "yes");
      box.remove();
      enabled = true;
      await startTracking();
    });
    document.getElementById("htmlAnalyticsDecline").addEventListener("click", function() {
      save(localStorage, CONSENT_KEY, "no");
      box.remove();
    });
  }

  function consentState() {
    const value = stored(localStorage, CONSENT_KEY);
    if (value === "yes") {
      enabled = true;
      startTracking();
    } else if (!value) {
      consentBanner();
    }
  }

  function currentSection(node) {
    const section = node && node.closest("section[id]");
    return section ? section.id : null;
  }

  document.addEventListener("click", function(e) {
    const tab = e.target.closest("[data-tab]");
    if (tab) event("section_open", tab.dataset.tab, { label: tab.textContent.trim() });
    if (e.target.closest(".reveal")) {
      const card = e.target.closest(".card");
      const title = card && card.querySelector(".row b");
      event("answer_revealed", currentSection(card), {
        exercise_title: title ? title.textContent.trim() : "Practice answer"
      });
    }
  });

  document.addEventListener("change", function(e) {
    const input = e.target;
    if (!input.matches('input[type="radio"][name^="q"]')) return;
    const card = input.closest(".card");
    if (!card) return;

    const questionText = card.querySelector(".question")?.textContent.trim() || "";
    const selectedLabel = input.closest("label");
    const selectedSpan = selectedLabel && selectedLabel.querySelector("span");
    const selectedAnswer = selectedSpan ? selectedSpan.textContent.replace(/^[A-D]\.\s*/, "").trim() : "";
    const bank = window.__HTML_QUESTIONS__ || [];
    const item = bank.find(function(q) { return q[1] === questionText; });
    if (!item) return;

    const correctAnswer = item[2][item[3]];
    const correct = selectedAnswer === correctAnswer;
    const questionId = item[1].toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    write("mcq_answers", {
      visitor_key: visitorKey, session_key: sessionKey, question_id: questionId,
      topic: item[0], question_text: item[1], selected_answer: selectedAnswer,
      correct_answer: correctAnswer, is_correct: correct
    });
    event("mcq_answer", "mcq", { question_id: questionId, topic: item[0], is_correct: correct });
  }, true);

  function instrumentExerciseCards() {
    ["fillbox", "errorbox", "writebox"].forEach(function(containerId) {
      const container = document.getElementById(containerId);
      if (!container) return;
      Array.from(container.querySelectorAll(":scope > .card")).forEach(function(card, index) {
        if (card.dataset.analyticsReady === "true") return;
        const textarea = card.querySelector("textarea");
        const titleNode = card.querySelector(".row b");
        if (!textarea || !titleNode) return;

        card.dataset.analyticsReady = "true";
        const title = titleNode.textContent.trim();
        const exerciseType = containerId === "fillbox" ? "complete_code" :
          containerId === "errorbox" ? "find_correct_errors" : "write_code";
        const exerciseId = exerciseType + "-" + (index + 1);
        let started = false;
        let typed = false;

        textarea.addEventListener("focus", function() {
          if (started) return;
          started = true;
          event("exercise_open", containerId, { exercise_type: exerciseType, exercise_id: exerciseId, title: title });
        });
        textarea.addEventListener("input", function() {
          if (typed) return;
          typed = true;
          event("code_typed", containerId, { exercise_type: exerciseType, exercise_id: exerciseId, title: title });
        });

        const submit = document.createElement("button");
        submit.type = "button";
        submit.className = "secondary";
        submit.textContent = "Submit my answer for review";
        submit.style.marginTop = "8px";
        const holder = document.createElement("p");
        holder.appendChild(submit);
        const reveal = card.querySelector(".reveal");
        (reveal ? reveal.parentElement : textarea.parentElement).insertAdjacentElement("afterend", holder);
        const status = document.createElement("p");
        status.className = "muted";
        holder.insertAdjacentElement("afterend", status);

        submit.addEventListener("click", async function() {
          if (!enabled || !ready) {
            status.textContent = "Analytics consent is required to send this answer. Use Privacy settings and choose Agree & continue.";
            return;
          }
          const response = textarea.value.trim();
          if (!response) {
            status.textContent = "Write an answer before submitting.";
            return;
          }
          const modelAnswer = card.querySelector(".solution pre")?.textContent || "";
          const normalize = function(value) { return value.replace(/\s+/g, " ").trim(); };
          const exact = normalize(response) === normalize(modelAnswer);
          const result = await write("exercise_attempts", {
            visitor_key: visitorKey, session_key: sessionKey, exercise_type: exerciseType,
            exercise_id: exerciseId, title: title, action: "submitted",
            response_text: response.slice(0, 12000), model_answer: modelAnswer.slice(0, 12000),
            is_exact_match: exact
          });
          if (result === null) {
            status.textContent = "Answer submitted. Exact text match: " + (exact ? "Yes" : "No") + ".";
            await event("exercise_submitted", containerId, {
              exercise_type: exerciseType, exercise_id: exerciseId, title: title,
              response_length: response.length, exact_match: exact
            });
          } else {
            status.textContent = "Could not submit. Check the analytics connection and try again.";
          }
        });
      });
    });
  }

  function addPrivacyControl() {
    if (document.getElementById("htmlAnalyticsPrivacyControl")) return;
    const button = document.createElement("button");
    button.id = "htmlAnalyticsPrivacyControl";
    button.type = "button";
    button.textContent = "Privacy settings";
    button.style.cssText = "position:fixed;z-index:9998;right:14px;bottom:14px;background:#263b59;color:#eef5ff;border:1px solid #6386b9;border-radius:9px;padding:8px 11px;font:12px Segoe UI,Arial;cursor:pointer";
    button.addEventListener("click", function() {
      if (stored(localStorage, CONSENT_KEY) === "yes") {
        enabled = false;
        ready = false;
        save(localStorage, CONSENT_KEY, "no");
        button.textContent = "Analytics paused";
        button.title = "Future activity will not be sent. Previously collected records remain in the owner's analytics database.";
      } else {
        try { localStorage.removeItem(CONSENT_KEY); } catch (_) {}
        consentBanner();
      }
    });
    document.body.appendChild(button);
  }

  const observer = new MutationObserver(instrumentExerciseCards);
  function startObservers() {
    instrumentExerciseCards();
    ["fillbox", "errorbox", "writebox"].forEach(function(id) {
      const node = document.getElementById(id);
      if (node) observer.observe(node, { childList: true, subtree: true });
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function() { consentState(); startObservers(); addPrivacyControl(); });
  } else {
    consentState();
    startObservers();
    addPrivacyControl();
  }
})();