(() => {
  const view = document.querySelector('#view-stats');
  const find = selector => view.querySelector(selector);
  const form = find('#scoreForm');
  const topics = find('#scoreTopics');
  const questionDetails = find('#scoreQuestionDetails');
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

  function list(section, items, empty, remove) {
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

  function renderTimeline(subjects) {
    const container = find('#gradeTimeline');
    container.replaceChildren();
    const scales = [
      ['Number grades', ['U', '1', '2', '3', '4', '5', '6', '7', '8', '9']],
      ['Letter grades', ['U', 'G', 'F', 'E', 'D', 'C', 'B', 'A', 'A*']]
    ];
    const palette = ['#ae451d', '#00766d', '#335eb5', '#803ca4', '#896500', '#a52859'];
    const svgElement = (name, attributes, label) => {
      const element = document.createElementNS('http://www.w3.org/2000/svg', name);
      for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
      if (label) element.textContent = label;
      return element;
    };
    const gradeOf = test => (test.grade || '').trim().toUpperCase();
    const graded = subjects.flatMap(subject => subject.tests.filter(test => gradeOf(test)));
    const numeric = graded.some(test => /^[1-9]$/.test(gradeOf(test)));
    const letter = graded.some(test => /^[A-G]\*?$/.test(gradeOf(test)));
    for (const [index, [title, grades]] of scales.entries()) {
      const series = subjects.map((subject, colorIndex) => ({
        ...subject,
        color: palette[colorIndex] || `hsl(${Math.round(colorIndex * 137.508) % 360} 68% 37%)`,
        tests: [...subject.tests].reverse().filter(test => {
          const grade = gradeOf(test);
          if (grade === 'U') {
            const ownGrade = subject.tests.find(item => /^[1-9]$|^[A-G]\*?$/.test(gradeOf(item)));
            return index === (ownGrade ? Number(!/^[1-9]$/.test(gradeOf(ownGrade))) : Number(letter && !numeric));
          }
          return grades.includes(grade);
        })
      })).filter(subject => subject.tests.length);
      if (!series.length) continue;
      const dates = series.flatMap(subject => subject.tests.map(test => Date.parse(test.date)));
      const first = Math.min(...dates), last = Math.max(...dates);
      const figure = document.createElement('figure');
      figure.className = 'grade-figure';
      const caption = document.createElement('figcaption');
      caption.textContent = title;
      const legend = document.createElement('ul');
      legend.className = 'grade-legend';
      const graph = svgElement('svg', {viewBox: '0 0 640 290', role: 'img', 'aria-label': title + ' by test date'});
      const y = i => 246 - i * 24;
      for (const [i, grade] of grades.entries()) {
        graph.append(svgElement('line', {x1: 48, x2: 612, y1: y(i), y2: y(i), class: 'grade-grid'}),
          svgElement('text', {x: 40, y: y(i) + 4, 'text-anchor': 'end'}, grade));
      }
      const dateLabel = date => new Date(date).toISOString().slice(0, 10);
      graph.append(svgElement('text', {x: first === last ? 330 : 52, y: 273,
        'text-anchor': first === last ? 'middle' : 'start'}, dateLabel(first)));
      if (first !== last) graph.append(svgElement('text', {x: 608, y: 273, 'text-anchor': 'end'}, dateLabel(last)));
      for (const {name, tests, color} of series) {
        const key = document.createElement('li');
        key.style.setProperty('--series-color', color);
        key.textContent = name;
        legend.append(key);
        const points = tests.map(test => ({
          test, x: first === last ? 330 : 56 + 548 * (Date.parse(test.date) - first) / (last - first),
          y: y(grades.indexOf(gradeOf(test)))
        }));
        graph.append(svgElement('polyline', {points: points.map(p => `${p.x},${p.y}`).join(' '),
          fill: 'none', stroke: color, 'stroke-width': 3}));
        for (const point of points) {
          const dot = svgElement('circle', {cx: point.x, cy: point.y, r: 5, fill: color});
          dot.append(svgElement('title', {}, `${name} · ${point.test.title} · ${point.test.date} · Grade ${point.test.grade}`));
          graph.append(dot);
        }
      }
      figure.append(caption, graph, legend);
      container.append(figure);
    }
    if (!container.children.length) {
      container.textContent = 'Add a grade such as 7 or B to see it here.';
    } else if (graded.some(test => !scales.some(([, grades]) => grades.includes(gradeOf(test))))) {
      const note = document.createElement('p');
      note.textContent = 'Other grade formats appear in test history.';
      container.append(note);
    }
  }

  function render(scores) {
    const container = find('#scoreSubjectsDetail');
    const opened = new Set([...container.querySelectorAll('details[open][data-subject]')]
      .map(details => details.dataset.subject));
    container.replaceChildren();
    const subjects = new Map();
    const history = [...scores].sort((a, b) => b.date.localeCompare(a.date));
    for (const score of history) {
      const key = group(score.subject);
      const subject = subjects.get(key) || {name: score.subject, tests: [], topics: new Map()};
      subject.tests.push(score);
      subjects.set(key, subject);
      const questions = score.questions || [];
      for (const topic of questions.length ? questions : (score.topics || [])) {
        const name = topic.subtopic || topic.name;
        const topicKey = group(name);
        const row = subject.topics.get(topicKey) || {name, earned: 0, total: 0, questions: 0, legacy: 0};
        row.earned += topic.earned;
        row.total += topic.total;
        if (questions.length) row.questions++;
        else row.legacy++;
        subject.topics.set(topicKey, row);
      }
    }
    const ordered = [...subjects.values()].sort((a, b) => a.name.localeCompare(b.name));
    renderTimeline(ordered);
    if (!ordered.length) container.textContent = 'Your subjects will appear here after you save a test.';
    for (const {name, tests, topics} of ordered) {
      const details = document.createElement('details');
      details.dataset.subject = group(name);
      details.className = 'score-subject';
      details.open = opened.has(group(name));
      const summary = document.createElement('summary');
      const average = tests.reduce((sum, test) => sum + percent(test.earned, test.total), 0) / tests.length;
      summary.textContent = `${name} · ${display(average)} average`;
      const topicHeading = document.createElement('h4');
      topicHeading.textContent = 'Topic scores';
      const topicList = document.createElement('div');
      const ranked = [...topics.values()].sort((a, b) =>
        percent(a.earned, a.total) - percent(b.earned, b.total) ||
        (b.total - b.earned) - (a.total - a.earned));
      list(topicList, ranked.map(row => [
        row.name, `${display(percent(row.earned, row.total))} · ${marks(row.earned)}/${marks(row.total)} · ${marks(row.total - row.earned)} marks lost` +
          (row.questions ? ` · ${row.questions} question(s)` : '') +
          (row.legacy ? ` · ${row.legacy} topic total(s)` : '')
      ]), 'Add question marks to see topic scores.');
      const historyHeading = document.createElement('h4');
      historyHeading.textContent = 'Test history';
      const testList = document.createElement('div');
      testList.className = 'score-history';
      list(testList, tests.map(test => [test.title,
        `${test.date} · ${test.earned}/${test.total} · ${display(percent(test.earned, test.total))}${test.grade ? ' · Grade ' + test.grade : ''}`,
        test.id, test.questions]), '', removeScore);
      details.append(summary, topicHeading, topicList, historyHeading, testList);
      container.append(details);
    }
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
  questionDetails.addEventListener('invalid', () => { questionDetails.open = true; }, true);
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
      questionDetails.open = false;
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
    questionDetails.open = false;
    sumQuestions.hidden = true;
    nextQuestion = 0;
    addTopic.disabled = false;
    status.textContent = '';
    showSection(false);
    for (const id of ['gradeTimeline', 'scoreSubjectsDetail', 'scoreSubjects']) find('#' + id).replaceChildren();
  });
})();
