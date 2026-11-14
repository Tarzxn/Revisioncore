/* Scheduling and draft generation shared by the study workspace. */
const RevisionTools = (() => {
  const intervals = [1, 3, 7, 14, 30];

  function mistakes(attempts, addDays) {
    const entries = new Map();
    for (const attempt of attempts) {
      if (!attempt.question || !(attempt.total > 0)) continue;
      const passed = attempt.marks === attempt.total;
      const date = attempt.study_day || attempt.date?.slice(0, 10);
      if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
      const original = attempt.review_for || attempt.question;
      const previous = entries.get(original);
      if (previous || !passed) {
        const streak = passed ? Math.min(intervals.length, previous.streak + 1) : 0;
        entries.set(original, {
          question: original,
          missed: passed ? previous.missed : attempt,
          last: attempt,
          streak,
          due: streak === intervals.length ? '' : addDays(date, intervals[streak])
        });
      }
    }
    return [...entries.values()];
  }

  function noteDrafts(source) {
    const lines = source.replace(/\r\n?/g, '\n').split('\n');
    const drafts = [];
    for (const line of lines) {
      const excerpt = line.trim().replace(/^(?:[-*•]\s+|\d+[.)]\s+)/, '');
      if (!excerpt || excerpt.length > 500) continue;
      const pair = excerpt.match(/^(.{2,90}?)(?:\s+::\s+|\s+[–—-]\s+|:\s+)(.{2,})$/);
      if (pair) {
        const cue = pair[1].trim();
        drafts.push({question: cue.endsWith('?') ? cue : 'What do your notes say about ' + cue + '?', answer: pair[2].trim(), excerpt});
        continue;
      }
      const sentences = excerpt.match(/[^.!?]+(?:[.!?]+(?=\s|$)|$)/g) || [];
      for (const fragment of sentences) {
        const sentence = fragment.trim();
        const words = [...sentence.matchAll(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu)];
        if (words.length < 5 || sentence.endsWith('?')) continue;
        const candidates = words.filter((word, index) => index > 0 && !/^(?:because|through|between|should|whereas|during|without|before|after|these|which|there|would|their)$/i.test(word[0]));
        const word = candidates.sort((a, b) => b[0].length - a[0].length)[0];
        if (!word || word[0].length < 5) continue;
        const cue = sentence.replace(new RegExp('\\b' + word[0] + '\\b', 'gi'), '_____');
        if (cue !== sentence) drafts.push({question: 'Fill in the blank: ' + cue, answer: word[0], excerpt: sentence});
      }
    }
    return [...new Map(drafts.map(draft => [draft.question.toLowerCase(), draft])).values()].slice(0, 20);
  }

  return {mistakes, noteDrafts};
})();
