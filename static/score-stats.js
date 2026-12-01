(() => {
  const view = document.querySelector('#view-stats');
  const find = selector => view.querySelector(selector);
  const form = find('#scoreForm');
  const topics = find('#scoreTopics');
  const status = find('#scoreStatus');
  const endpoint = '/api/student/test-scores';
  const percent = (earned, total) => 100 * earned / total;
  const display = value => `${Math.round(value * 10) / 10}%`;
  const group = key => key.toLowerCase();
  const marks = value => Number(value.toFixed(8));
  let generation = 0;
  let session = 0;
  let nextQuestion = 0;

  function showSection(entry) {
    find('#scoreEntry').hidden = !entry;
    find('#scoreResults').hidden = entry;
    find('#showScoreEntry').setAttribute('aria-pressed', entry);
    find('#showScoreResults').setAttribute('aria-pressed', !entry);
  }
  find('#showScoreEntry').onclick = () => showSection(true);
  find('#showScoreResults').onclick = () => showSection(false);

  async function request(path = '', options = {}) {
    const response = await authFetch(endpoint + path, options);
    const data = await readJsonSafely(response);
    if (!response.ok) throw new Error(data.error || 'Could not load your results.');
    return data;
  }

  function list(selector, items, empty, remove) {
    const section = find(selector);
    section.replaceChildren();
    if (!items.length) {
      section.textContent = empty;
      return;
    }
    for (const [label, detail, id, questions] of items) {
      const row = document.createElement('div');
      row.className = 'session-row';
      const heading = document.createElement('strong');
      heading.textContent = label;
      const description = document.createElement('span');
      description.textContent = detail;
      row.append(heading, description);
      if (remove) {
        const button = document.createElement('button');
        button.className = 'small-button';
        button.textContent = 'Delete';
        button.setAttribute('aria-label', `Delete ${label}`);
        button.onclick = () => remove(id, label, button);
        row.append(button);
      }
      section.append(row);
      if (questions?.length) {
        const details = document.createElement('details');
        const summary = document.createElement('summary');
        summary.textContent = `Question marks for ${label}`;
        const rows = document.createElement('ul');
        for (const question of questions) {
          const item = document.createElement('li');
          item.textContent = `${question.number} · ${question.subtopic} · ${question.earned}/${question.total}`;
          rows.append(item);
        }
        details.append(summary, rows);
        section.append(details);
      }
    }
  }

  function renderCharts(subjects) {
    const charts = find('#scoreCharts');
    charts.replaceChildren();
    for (const {name, tests} of subjects) {
      const figure = document.createElement('figure');
      figure.className = 'score-chart';
      const caption = document.createElement('figcaption');
      caption.textContent = `${name} · Test scores (0–100%)`;
      const scroll = document.createElement('div');
      scroll.className = 'score-chart-scroll';
      scroll.tabIndex = 0;
      scroll.setAttribute('aria-label', `${name} test score graph`);
      const bars = document.createElement('ol');
      bars.className = 'score-chart-bars';
      for (const test of [...tests].reverse()) {
        const value = percent(test.earned, test.total);
        const item = document.createElement('li');
        item.className = 'score-chart-test';
        const track = document.createElement('div');
        track.className = 'score-chart-track';
        track.setAttribute('aria-hidden', 'true');
        const bar = document.createElement('div');
        bar.className = 'score-chart-bar';
        bar.style.height = `${value}%`;
        track.append(bar);
        const title = document.createElement('strong');
        title.textContent = test.title;
        const detail = document.createElement('div');
        detail.textContent = `${test.date} · ${display(value)}${test.grade ? ' · Grade ' + test.grade : ''}`;
        item.append(track, title, detail);
        bars.append(item);
      }
      scroll.append(bars);
      figure.append(caption, scroll);
      charts.append(figure);
    }
  }

  function render(scores) {
    const subjects = new Map();
    const breakdown = new Map();
    const history = [...scores].sort((a, b) => b.date.localeCompare(a.date));
    for (const score of history) {
      const key = group(score.subject);
      const subject = subjects.get(key) || {name: score.subject, tests: []};
      subject.tests.push(score);
      subjects.set(key, subject);
      const questions = score.questions || [];
      for (const topic of questions.length ? questions : (score.topics || [])) {
        const name = topic.subtopic || topic.name;
        const topicKey = JSON.stringify([key, group(name)]);
        const row = breakdown.get(topicKey) || {
          name: `${subject.name} · ${name}`, earned: 0, total: 0, questions: 0, legacy: 0
        };
        row.earned += topic.earned;
        row.total += topic.total;
        if (questions.length) row.questions++;
        else row.legacy++;
        breakdown.set(topicKey, row);
      }
    }
    list('#scoreSummary', [...subjects.values()].map(({name, tests}) => {
      const average = tests.reduce((sum, result) => sum + percent(result.earned, result.total), 0) / tests.length;
      const latest = percent(tests[0].earned, tests[0].total);
      const difference = tests.length > 1 ? Math.round((latest - percent(tests[1].earned, tests[1].total)) * 10) / 10 : null;
      const change = difference === null ? '' : ` · ${difference > 0 ? '+' : ''}${difference} percentage points vs previous`;
      return [name, `${display(average)} average · ${display(latest)} latest · ${tests.length} test(s)${change}`];
    }), 'Add your first test to see subject performance.');
    renderCharts(subjects.values());
    const weak = [...breakdown.values()].filter(row => marks(row.total - row.earned) > 0)
      .sort((a, b) => percent(a.earned, a.total) - percent(b.earned, b.total) ||
        (b.total - b.earned) - (a.total - a.earned));
    list('#scoreAnalysis', weak.map(row => [
      row.name, `${display(percent(row.earned, row.total))} · ${marks(row.total - row.earned)} of ${marks(row.total)} marks lost` +
        (row.questions ? ` · ${row.questions} question(s)` : '') +
        (row.legacy ? ` · ${row.legacy} topic total(s)` : '')
    ]), breakdown.size ? 'Full marks on the subtopics recorded so far.' : 'Record question marks to see revision priorities.');
    list('#scoreHistory', history.map(score => [
      `${score.subject} · ${score.title}`,
      `${score.date} · ${score.earned}/${score.total} · ${display(percent(score.earned, score.total))}${score.grade ? ' · Grade ' + score.grade : ''}`,
      score.id, score.questions
    ]), 'No tests recorded yet.', removeScore);
  }

  async function removeScore(id, label, button) {
    if (!window.confirm(`Delete ${label}?`)) return;
    button.disabled = true;
    const current = session;
    try {
      await request('/' + encodeURIComponent(id), {method: 'DELETE'});
      if (current === session) await load();
    } catch (error) {
      if (current === session) status.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  }

  function setDate() {
    const now = new Date();
    form.elements.date.value = [now.getFullYear(), now.getMonth() + 1, now.getDate()]
      .map(value => String(value).padStart(2, '0')).join('-');
  }

  async function load() {
    const current = ++generation;
    try {
      const {scores, subjects} = await request();
      if (current !== generation) return;
      const names = new Set([...(Array.isArray(subjects) ? subjects : []).map(subject => subject?.name || subject), ...scores.map(score => score.subject)]
        .filter(name => typeof name === 'string' && name));
      find('#scoreSubjects').replaceChildren(...[...names].map(name => new Option(name)));
      render(scores);
    } catch (error) {
      if (current === generation) status.textContent = error.message;
    }
  }

  const addTopic = find('#addScoreTopic');
  const sumQuestions = find('#sumScoreQuestions');
  function questionRows() {
    return [...topics.children].map(row => ({
      number: row.querySelector('[name="number"]').value,
      subtopic: row.querySelector('[name="subtopic"]').value,
      earned: row.querySelector('[name="questionEarned"]').valueAsNumber,
      total: row.querySelector('[name="questionTotal"]').valueAsNumber
    }));
  }

  sumQuestions.onclick = () => {
    const rows = questionRows();
    if (rows.some(({earned, total}) => !(total > 0 && earned >= 0 && earned <= total))) {
      status.textContent = 'Enter valid marks for each question first.';
      return;
    }
    for (const field of ['earned', 'total']) {
      form.elements[field].value = marks(rows.reduce((sum, row) => sum + row[field], 0));
    }
    status.textContent = 'Test totals updated from the question marks.';
  };
  addTopic.onclick = () => {
    const row = document.createElement('fieldset');
    row.className = 'form-two';
    row.innerHTML = '<legend>Question marks</legend>' +
      '<label>Question number<input name="number" required maxlength="120" placeholder="e.g. 2b"></label>' +
      '<label>Subtopic<input name="subtopic" required maxlength="120"></label>' +
      '<label>Marks earned<input name="questionEarned" type="number" min="0" max="100000" step="any" required></label>' +
      '<label>Marks available<input name="questionTotal" type="number" min="0" max="100000" step="any" required></label>' +
      '<button class="small-button" type="button">Remove question</button>';
    const used = new Set([...topics.querySelectorAll('[name="number"]')].map(input => input.value.trim()));
    do { nextQuestion++; } while (used.has(String(nextQuestion)));
    row.querySelector('[name="number"]').value = nextQuestion;
    row.querySelector('button').onclick = () => {
      row.remove();
      addTopic.disabled = false;
      sumQuestions.hidden = !topics.children.length;
      addTopic.focus();
    };
    topics.append(row);
    sumQuestions.hidden = false;
    addTopic.disabled = topics.children.length >= 150;
    row.querySelector('[name="subtopic"]').focus();
  };

  form.onsubmit = async event => {
    event.preventDefault();
    const button = form.querySelector('[type="submit"]');
    button.disabled = true;
    const current = session;
    const fields = form.elements;
    const data = {subject: fields.subject.value, title: fields.title.value, date: fields.date.value, grade: fields.grade.value,
      earned: fields.earned.valueAsNumber, total: fields.total.valueAsNumber,
      questions: questionRows()};
    try {
      await request('', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(data)});
      if (current !== session) return;
      form.reset();
      setDate();
      topics.replaceChildren();
      sumQuestions.hidden = true;
      nextQuestion = 0;
      addTopic.disabled = false;
      status.textContent = 'Test saved.';
      showSection(false);
      find('#showScoreResults').focus();
      await load();
    } catch (error) {
      if (current === session) status.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  };

  setDate();
  document.addEventListener('hub:view', event => {
    if (event.detail === 'stats') load();
  });
  document.addEventListener('hub:loaded', () => {
    if (view.classList.contains('active')) load();
  });
  document.addEventListener('hub:signed-out', () => {
    generation++;
    session++;
    form.reset();
    setDate();
    topics.replaceChildren();
    sumQuestions.hidden = true;
    nextQuestion = 0;
    addTopic.disabled = false;
    status.textContent = '';
    showSection(false);
    for (const id of ['scoreSummary', 'scoreCharts', 'scoreAnalysis', 'scoreHistory', 'scoreSubjects']) find('#' + id).replaceChildren();
  });
})();
