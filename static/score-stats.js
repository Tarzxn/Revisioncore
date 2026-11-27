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
  let generation = 0;
  let session = 0;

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
    for (const [label, detail, id] of items) {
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
      for (const topic of score.topics) {
        const topicKey = JSON.stringify([key, group(topic.name)]);
        const row = breakdown.get(topicKey) || {name: `${subject.name} · ${topic.name}`, earned: 0, total: 0, count: 0};
        row.earned += topic.earned;
        row.total += topic.total;
        row.count++;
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
    const weak = [...breakdown.values()].filter(row => row.earned < row.total)
      .sort((a, b) => percent(a.earned, a.total) - percent(b.earned, b.total));
    list('#scoreAnalysis', weak.map(row => [
      row.name, `${display(percent(row.earned, row.total))} · ${row.count} test(s) · Practise questions on this topic`
    ]), breakdown.size ? 'Full marks on the topics recorded so far.' : 'Add marks by topic to see revision priorities.');
    list('#scoreHistory', history.map(score => [
      `${score.subject} · ${score.title}`, `${score.date} · ${score.earned}/${score.total} · ${display(percent(score.earned, score.total))}`, score.id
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
  addTopic.onclick = () => {
    const row = document.createElement('div');
    row.className = 'form-two';
    row.innerHTML = '<label>Topic<input name="topic" required maxlength="120"></label>' +
      '<label>Topic marks earned<input name="topicEarned" type="number" min="0" max="100000" step="any" required></label>' +
      '<label>Topic marks available<input name="topicTotal" type="number" min="0" max="100000" step="any" required></label>' +
      '<button class="small-button" type="button">Remove topic</button>';
    row.querySelector('button').onclick = () => {
      row.remove();
      addTopic.disabled = false;
      addTopic.focus();
    };
    topics.append(row);
    addTopic.disabled = topics.children.length >= 30;
    row.querySelector('input').focus();
  };

  form.onsubmit = async event => {
    event.preventDefault();
    const button = form.querySelector('[type="submit"]');
    button.disabled = true;
    const current = session;
    const fields = form.elements;
    const data = {subject: fields.subject.value, title: fields.title.value, date: fields.date.value,
      earned: fields.earned.valueAsNumber, total: fields.total.valueAsNumber,
      topics: [...topics.children].map(row => ({
        name: row.querySelector('[name="topic"]').value,
        earned: row.querySelector('[name="topicEarned"]').valueAsNumber,
        total: row.querySelector('[name="topicTotal"]').valueAsNumber
      }))};
    try {
      await request('', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(data)});
      if (current !== session) return;
      form.reset();
      setDate();
      topics.replaceChildren();
      addTopic.disabled = false;
      status.textContent = 'Test saved.';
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
    addTopic.disabled = false;
    status.textContent = '';
    for (const id of ['scoreSummary', 'scoreAnalysis', 'scoreHistory', 'scoreSubjects']) find('#' + id).replaceChildren();
  });
})();
