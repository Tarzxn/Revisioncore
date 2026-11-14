
(() => {
  const safe = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
  const sourceLink = (label, url) => `<a href="${safe(url)}" target="_blank" rel="noopener">${safe(label)} ↗</a>`;
  const wizard = 'https://qualifications.pearson.com/en/support/Services/examwizard.html';
  let data;
  let courseId;
  let mode = 'topic';

  function display() {
    const view = document.querySelector('#view-past-papers');
    const configured = new Set((Hub.getData().subjects || []).map(subject => subject.code || subject.id));
    const allCourses = Object.entries(data);
    const chosen = allCourses.filter(([code]) => configured.has(code));
    const courses = chosen.length ? chosen : allCourses;
    if (!courses.some(([code]) => code === courseId)) courseId = courses[0][0];
    const course = data[courseId];
    const topics = course.chapters.map((chapter, index) => `<details>
      <summary><strong>${safe(chapter.title)}</strong></summary>
      <p>${chapter.guides.map(safe).join(' · ')}</p>
      <div class="revision-links">${chapter.links.map(link => sourceLink('PMT ' + link.title, link.url)).join('')}
        <a href="/static/pearson-indexes/${safe(chapter.file)}" download="${safe(courseId + ' ' + chapter.title.replace(/[\\/:*?"<>|]/g, '-') + '.pdf')}">Download topic index PDF ↓</a>
      </div>
      <button type="button" class="small-button" data-topic-years="${index}">Browse full papers by year</button>
    </details>`).join('');
    const years = course.years.map(row => `<details><summary><strong>${row.year}</strong></summary>
      <div class="revision-links">${row.sessions.map(session => sourceLink(session.name + ' papers and mark schemes', session.url)).join('')}</div></details>`).join('');
    view.innerHTML = `<div class="section-title"><div><h1>Past papers</h1><p>Pearson Edexcel International GCSE</p></div></div>
      <article class="panel">
        <div class="reader-actions"><label>Course <select id="pearsonCourse">${courses.map(([code, item]) => `<option value="${code}" ${code === courseId ? 'selected' : ''}>${safe(item.subject)} · ${code}</option>`).join('')}</select></label>
        <button class="small-button" id="pearsonTopics" aria-pressed="${mode === 'topic'}">By topic</button>
        <button class="small-button" id="pearsonYears" aria-pressed="${mode === 'year'}">By year</button></div>
        <div class="revision-links">${sourceLink('Pearson course materials', course.materials)}${sourceLink('Pearson examWizard', wizard)}</div>
        <p>${mode === 'topic' ? 'Topic indexes link to original sources and full-paper searches. Use examWizard to build packs of past questions by specification point.' : 'Open the Pearson search for a session. Paper variants and public access depend on the session.'}</p>
        <div class="revision-list">${mode === 'topic' ? topics : years}</div>
      </article>`;
    view.querySelector('#pearsonCourse').onchange = event => { courseId = event.target.value; display(); };
    view.querySelector('#pearsonTopics').onclick = () => { mode = 'topic'; display(); view.querySelector('#pearsonTopics').focus(); };
    view.querySelector('#pearsonYears').onclick = () => { mode = 'year'; display(); view.querySelector('#pearsonYears').focus(); };
    view.querySelectorAll('[data-topic-years]').forEach(button => button.onclick = () => view.querySelector('#pearsonYears').click());
  }

  async function show() {
    const view = document.querySelector('#view-past-papers');
    if (data) {
      display();
      return;
    }
    view.textContent = 'Loading the past-paper library…';
    try {
      const response = await fetch('/static/pearson-library.json');
      if (!response.ok) throw new Error('Library unavailable.');
      data = await response.json();
      display();
    } catch {
      view.innerHTML = '<article class="panel"><h1>Past papers</h1><p>The library could not load.</p><button class="small-button">Try again</button></article>';
      view.querySelector('button').onclick = show;
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    document.querySelector('[data-view="past-papers"]').addEventListener('click', show);
    document.addEventListener('hub:rendered', () => {
      if (data && document.querySelector('#view-past-papers.active')) display();
    });
  });
})();

