(function () {
  "use strict";

  const root = document.getElementById("quiz-app");
  if (!root) return;

  const params = new URLSearchParams(window.location.search);
  const testId = params.get("id") || "seven-sins";
  const test = window.MIR_TESTS && window.MIR_TESTS[testId];

  const $ = (id) => document.getElementById(id);

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function showUnavailable(message) {
    root.replaceChildren();
    const panel = element("section", "panel");
    panel.append(
      element("h1", "", "Тест пока недоступен"),
      element("p", "", message || "Проверь ссылку и данные теста.")
    );
    const link = element("a", "button primary", "На главную");
    link.href = "index.html";
    panel.append(link);
    root.append(panel);
  }

  function validateTest(data) {
    if (!data || typeof data !== "object") return "Не удалось найти этот тест.";
    if (!data.title || !Array.isArray(data.questions) || data.questions.length === 0) {
      return "В тесте отсутствует название или вопросы.";
    }

    if (!["profile", "knowledge", "weighted"].includes(data.type)) {
      return "Для этого теста пока не поддерживается выбранный формат.";
    }

    if (data.type === "profile") {
      if (!Array.isArray(data.scale) || data.scale.length < 2) {
        return "В настройках теста неправильно задана шкала ответов.";
      }
      if (!Array.isArray(data.traits) || data.traits.length === 0) {
        return "В тесте не заданы характеристики для подсчёта результата.";
      }
      const ids = new Set(data.traits.map((trait) => trait && trait.id));
      if (ids.size !== data.traits.length || ids.has(undefined) || ids.has(null)) {
        return "В характеристиках теста обнаружены повторяющиеся или пустые идентификаторы.";
      }
      for (const question of data.questions) {
        if (!question || !question.text || !ids.has(question.trait)) {
          return "Один из вопросов не связан с существующей характеристикой.";
        }
      }
      for (const trait of data.traits) {
        if (!data.questions.some((question) => question.trait === trait.id)) {
          return "Для одной из характеристик не добавлены вопросы.";
        }
      }
    }

    if (data.type === "knowledge") {
      for (const question of data.questions) {
        if (!question || !question.text || !Array.isArray(question.options) ||
            question.options.length < 2 || !Number.isInteger(question.correct) ||
            question.correct < 0 || question.correct >= question.options.length) {
          return "В одном из вопросов неправильно заданы варианты или правильный ответ.";
        }
      }
    }

    if (data.type === "weighted") {
      if (!data.results || typeof data.results !== "object") {
        return "Для теста не заданы итоговые результаты.";
      }
      for (const question of data.questions) {
        if (!question || !question.text || !Array.isArray(question.options) ||
            question.options.length < 2 || !question.points || typeof question.points !== "object") {
          return "В одном из вопросов не заданы варианты или правила начисления баллов.";
        }
      }
    }

    return "";
  }

  const validationError = validateTest(test);
  if (validationError) {
    showUnavailable(validationError);
    return;
  }

  let current = 0;
  const answers = Array(test.questions.length).fill(null);

  root.innerHTML = `
    <section class="panel intro" id="intro-panel">
      <div class="eyebrow" id="category"></div>
      <h1 id="title"></h1>
      <p id="description"></p>
      <div class="meta" id="meta"></div>
    </section>
    <section class="panel" id="question-panel">
      <div class="progress-line"><span id="count"></span><span id="percent"></span></div>
      <div class="track" role="progressbar" aria-label="Прогресс теста" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" id="progress-track"><span id="progress"></span></div>
      <div class="eyebrow">ВОПРОС</div>
      <h2 id="question"></h2>
      <div class="answers" id="answers"></div>
      <div class="controls">
        <button class="button" id="back" type="button">← Назад</button>
        <button class="button primary" id="next" type="button" disabled>Далее →</button>
      </div>
      <p class="hint" id="hint"></p>
    </section>
    <section class="panel hidden" id="result" aria-live="polite"></section>
  `;

  $("category").textContent = test.category || "Тест";
  $("title").textContent = test.title;
  $("description").textContent = test.description || "";
  $("meta").textContent = `${test.questions.length} вопросов · ${test.duration || "несколько минут"} · Без регистрации`;

  function getChoices(question) {
    return test.type === "profile" ? test.scale : question.options;
  }

  function renderQuestion() {
    const question = test.questions[current];
    const choices = getChoices(question);
    const percent = Math.round(((current + 1) / test.questions.length) * 100);

    $("count").textContent = `Вопрос ${current + 1} из ${test.questions.length}`;
    $("percent").textContent = `${percent}%`;
    $("progress").style.width = `${percent}%`;
    $("progress-track").setAttribute("aria-valuenow", String(percent));
    $("question").textContent = question.text;
    $("answers").replaceChildren();

    choices.forEach((choice, index) => {
      const button = element("button", "answer" + (answers[current] === index ? " selected" : ""));
      button.type = "button";
      button.setAttribute("aria-pressed", String(answers[current] === index));
      const number = element("span", "choice-number", index + 1);
      const label = element("span", "", choice);
      button.append(number, label);
      button.addEventListener("click", () => {
        answers[current] = index;
        renderQuestion();
      });
      $("answers").append(button);
    });

    $("back").disabled = current === 0;
    $("next").disabled = answers[current] === null;
    $("next").textContent = current === test.questions.length - 1 ? "Показать результат →" : "Далее →";

    if (test.type === "knowledge") {
      $("hint").textContent = "В конце ты увидишь результат и объяснения ответов.";
    } else if (test.type === "profile") {
      $("hint").textContent = "Здесь нет правильных или неправильных ответов.";
    } else {
      $("hint").textContent = test.hint || "Выбирай вариант, который больше всего тебе подходит.";
    }
  }

  $("back").addEventListener("click", () => {
    if (current > 0) {
      current -= 1;
      renderQuestion();
    }
  });

  $("next").addEventListener("click", () => {
    if (answers[current] === null) return;
    if (current < test.questions.length - 1) {
      current += 1;
      renderQuestion();
    } else {
      finishTest();
    }
  });

  function addBar(container, label, value) {
    const row = element("div", "bar-row");
    const heading = element("div", "bar-label");
    heading.append(element("span", "", label), element("b", "", `${value}%`));
    const track = element("div", "track");
    const fill = element("span");
    fill.style.width = `${Math.max(0, Math.min(100, value))}%`;
    track.append(fill);
    row.append(heading, track);
    container.append(row);
  }

  function addResultActions(container) {
    const controls = element("div", "controls");
    const retry = element("button", "button primary", "Пройти ещё раз");
    retry.type = "button";
    retry.addEventListener("click", () => {
      answers.fill(null);
      current = 0;
      $("result").classList.add("hidden");
      $("intro-panel").classList.remove("hidden");
      $("question-panel").classList.remove("hidden");
      renderQuestion();
      window.scrollTo({ top: 0, behavior: "smooth" });
      document.title = `${test.title} — МирТестов`;
    });

    const home = element("a", "button", "Другие тесты");
    home.href = "index.html";

    const share = element("button", "button", "Поделиться");
    share.type = "button";
    share.addEventListener("click", shareResult);
    controls.append(retry, home, share);
    container.append(controls);
  }

  async function shareResult() {
    const title = `Мой результат: ${test.title}`;
    const shareText = `Я прошёл тест «${test.title}» на МирТестов!`;
    try {
      if (navigator.share) {
        await navigator.share({ title, text: shareText, url: window.location.href });
      } else if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(`${shareText} ${window.location.href}`);
        window.alert("Ссылка скопирована.");
      } else {
        window.prompt("Скопируй ссылку на тест:", window.location.href);
      }
    } catch (error) {
      if (!error || error.name !== "AbortError") {
        window.alert("Не удалось открыть меню отправки. Можно скопировать адрес страницы вручную.");
      }
    }
  }

  function renderProfileResult(container) {
    const scores = test.traits.map((trait) => {
      const values = test.questions
        .map((question, index) => {
          if (question.trait !== trait.id) return null;
          const selected = answers[index];
          return question.reverse ? test.scale.length - 1 - selected : selected;
        })
        .filter((value) => value !== null);
      const average = values.reduce((sum, value) => sum + value, 0) / values.length;
      const score = Math.round((average / (test.scale.length - 1)) * 100);
      return { trait, score };
    }).sort((a, b) => b.score - a.score);

    const highest = scores[0].score;
    const leaders = scores.filter((item) => item.score === highest);
    container.append(element("div", "eyebrow", "ТВОЙ РЕЗУЛЬТАТ"));

    const hero = element("div", "result-hero");
    if (leaders.length === 1) {
      const item = leaders[0];
      hero.append(
        element("div", "eyebrow", test.resultCaption || "ТВОЯ ВЕДУЩАЯ ЧЕРТА"),
        element("h2", "", item.trait.name),
        element("p", "", item.trait.title || "")
      );
      if (item.trait.description) container.append(hero, element("p", "", item.trait.description));
      else container.append(hero);
    } else {
      hero.append(
        element("div", "eyebrow", "ТВОЙ РЕЗУЛЬТАТ"),
        element("h2", "", test.tieTitle || "Сбалансированный профиль"),
        element("p", "", test.tieDescription || "У тебя одинаково выражены несколько характеристик:")
      );
      const names = element("p", "", leaders.map((item) => item.trait.name).join(" · "));
      hero.append(names);
      container.append(hero);
    }

    container.append(element("h3", "", "Твой профиль"));
    const bars = element("div", "bars");
    scores.forEach((item) => addBar(bars, item.trait.name, item.score));
    container.append(bars);

    const oppositeTraits = scores.filter((item) => item.trait.opposite);
    if (oppositeTraits.length === scores.length) {
      container.append(element("h3", "", test.oppositeTitle || "Дополнительная шкала"));
      const oppositeBars = element("div", "bars");
      oppositeTraits.forEach((item) => addBar(oppositeBars, item.trait.opposite, 100 - item.score));
      container.append(oppositeBars);
    }

    if (test.disclaimer) container.append(element("p", "hint", test.disclaimer));
    else container.append(element("p", "hint", "Результат отражает только модель этого развлекательного теста."));
  }

  function renderKnowledgeResult(container) {
    const correctCount = test.questions.reduce((count, question, index) => {
      return count + (answers[index] === question.correct ? 1 : 0);
    }, 0);
    const percent = Math.round((correctCount / test.questions.length) * 100);
    container.append(
      element("div", "eyebrow", "РЕЗУЛЬТАТ ТЕСТА"),
      element("h2", "", `${correctCount} из ${test.questions.length} правильных ответов`),
      element("p", "", `Точность: ${percent}%`)
    );

    const review = element("div", "review");
    test.questions.forEach((question, index) => {
      const isCorrect = answers[index] === question.correct;
      const article = element("article");
      article.append(
        element("b", "", `${index + 1}. ${question.text}`),
        element("p", "", `${isCorrect ? "Верно." : "Неверно."} Твой ответ: ${question.options[answers[index]]}`),
        element("p", "", `Правильный ответ: ${question.options[question.correct]}`)
      );
      if (question.explanation) article.append(element("small", "", question.explanation));
      review.append(article);
    });
    container.append(review);
  }

  function renderWeightedResult(container) {
    const totals = Object.create(null);
    test.questions.forEach((question, index) => {
      const pointsForAnswer = question.points[answers[index]] || {};
      Object.entries(pointsForAnswer).forEach(([key, value]) => {
        if (typeof value === "number" && Number.isFinite(value)) {
          totals[key] = (totals[key] || 0) + value;
        }
      });
    });

    const ranking = Object.entries(totals).sort((a, b) => b[1] - a[1]);
    if (!ranking.length || ranking[0][1] <= 0) {
      container.append(
        element("div", "eyebrow", "ТВОЙ РЕЗУЛЬТАТ"),
        element("h2", "", test.emptyResultTitle || "Пока нет определённого результата"),
        element("p", "", test.emptyResultDescription || "Ответов оказалось недостаточно, чтобы определить ведущий вариант.")
      );
      return;
    }

    const leaders = ranking.filter((item) => item[1] === ranking[0][1]);
    container.append(element("div", "eyebrow", "ТВОЙ РЕЗУЛЬТАТ"));

    leaders.forEach(([key]) => {
      const result = test.results[key];
      const title = typeof result === "string" ? result : result && result.title;
      const description = result && typeof result === "object" ? result.description : "";
      const card = element("div", "result-hero");
      card.append(element("h2", "", title || key));
      if (description) card.append(element("p", "", description));
      container.append(card);
    });

    if (leaders.length > 1) {
      container.append(element("p", "hint", test.tieDescription || "У тебя получился смешанный результат."));
    }

    if (test.showScoreBreakdown) {
      const max = Math.max(...ranking.map((item) => item[1]), 1);
      const bars = element("div", "bars");
      ranking.forEach(([key, value]) => addBar(bars, key, Math.round((value / max) * 100)));
      container.append(bars);
    }
  }

  function finishTest() {
    const result = $("result");
    result.replaceChildren();

    if (test.type === "profile") renderProfileResult(result);
    if (test.type === "knowledge") renderKnowledgeResult(result);
    if (test.type === "weighted") renderWeightedResult(result);

    addResultActions(result);
    $("question-panel").classList.add("hidden");
    $("intro-panel").classList.add("hidden");
    result.classList.remove("hidden");
    document.title = `Результат — ${test.title} — МирТестов`;
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  renderQuestion();
})();
