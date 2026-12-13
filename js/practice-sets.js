// Practice sets for Spelling School that come from the kids' school work rather than the weekly spelling list.
// They're always available (the weekly list changes every week; these stay). Add new topics here as school
// moves on; the weekly newsletter job suggests them (see curriculum/topics.json).
//
// type 'contractions': the game shows and says the two words ("do + not") and the player types the contraction.
export const PRACTICE_SETS = [
  {
    id: 'contractions', kid: 'Contractions', grade: 3, lang: 'en-US', type: 'contractions',
    title: 'Contractions: squish two words into one',
    note: "Cooper's English homework, week of Dec 14, 2026",
    // the first 14 are from the homework sheet (Functional Phonics, Advanced Unit 1 Lesson 4)
    parts: {
      "weren't": 'were + not', "won't": 'will + not', "it's": 'it + is', "they're": 'they + are', "we're": 'we + are',
      "she's": 'she + is', "I'm": 'I + am', "you've": 'you + have', "we've": 'we + have', "he'd": 'he + would',
      "should've": 'should + have', "who'll": 'who + will', "I've": 'I + have', "there's": 'there + is',
      "don't": 'do + not', "can't": 'can + not', "isn't": 'is + not', "didn't": 'did + not', "I'll": 'I + will',
      "let's": 'let + us', "you're": 'you + are', "wasn't": 'was + not', "they'll": 'they + will', "could've": 'could + have',
    },
  },
];
for (const s of PRACTICE_SETS) if (s.parts && !s.words) s.words = Object.keys(s.parts);
