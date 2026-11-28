const CONTRACTION_EQUIV = [
  ["i'm", 'i am'],
  ["you're", 'you are'],
  ["we're", 'we are'],
  ["they're", 'they are'],
  ["he's", 'he is'],
  ["she's", 'she is'],
  ["it's", 'it is'],
  ["didn't", 'did not'],
  ["don't", 'do not'],
  ["doesn't", 'does not'],
  ["can't", 'cannot'],
  ["cannot", 'can not'],
  ["won't", 'will not'],
  ["wouldn't", 'would not'],
  ["shouldn't", 'should not'],
  ["isn't", 'is not'],
  ["aren't", 'are not'],
  ["wasn't", 'was not'],
  ["weren't", 'were not'],
  ["haven't", 'have not'],
  ["hasn't", 'has not'],
];

export function normalizeGrammarAnswer(text) {
  let out = String(text || '')
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[.!?]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  for (const [shortForm, fullForm] of CONTRACTION_EQUIV) {
    const escaped = shortForm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    out = out.replace(new RegExp(`\\b${escaped}\\b`, 'g'), fullForm);
  }
  return out.replace(/\s+/g, ' ').trim();
}

/**
 * Deterministic checker for fill-blank, multiple-choice, sentence correction, and
 * sentence formation exercises, accepting equivalent contractions & valid alternatives.
 */
export function gradeObjectiveExercise(exercise, userAnswer, nativeLanguage = 'English') {
  const cleanInput = String(userAnswer || '').trim();
  if (!cleanInput) {
    return {
      correct: false,
      evaluatedBy: 'deterministic',
      feedbackEnglish: 'Enter or select an answer before checking.',
      feedbackNative: null,
      acceptedExamples: [exercise.expectedAnswer, ...(exercise.acceptedAnswers || [])].filter(Boolean),
    };
  }

  const normalizedUser = normalizeGrammarAnswer(cleanInput);
  const candidatePool = [exercise.expectedAnswer, ...(exercise.acceptedAnswers || [])]
    .filter(Boolean)
    .map((ans) => normalizeGrammarAnswer(ans));

  const correct = candidatePool.includes(normalizedUser);
  const nativeNote =
    nativeLanguage !== 'English' && exercise.explanationNativeByLang?.[nativeLanguage]
      ? exercise.explanationNativeByLang[nativeLanguage]
      : null;

  return {
    correct,
    evaluatedBy: 'deterministic',
    feedbackEnglish: correct
      ? `Well done! ${exercise.explanationEnglish}`
      : `Good try. ${exercise.explanationEnglish} Expected: "${exercise.expectedAnswer}"`,
    feedbackNative: nativeNote,
    acceptedExamples: [exercise.expectedAnswer, ...(exercise.acceptedAnswers || [])].filter(Boolean),
  };
}

export const GRAMMAR_TOPICS = [
  {
    id: 'verb_tense',
    title: 'Verb Tenses',
    shortDescription: 'Choosing past, present, or future verb forms clearly when talking about time.',
    explanationByLevel: {
      Beginner:
        'Verbs change slightly to show when something happened. Use past verbs like "went", "visited", and "talked" for yesterday or last week.',
      Intermediate:
        'Keep time markers and verb tenses aligned across your story. Past markers (yesterday, last week, two days ago) pair with past simple ("went", "discussed") or past continuous ("was working").',
      Advanced:
        'Maintain clear tense shifts between completed past events, ongoing background context, and present relevance without slipping back into base present forms during storytelling.',
    },
    comparisons: [
      {
        incorrect: 'Yesterday I go to college.',
        correct: 'Yesterday I went to college.',
        note: 'Past time marker "Yesterday" takes past tense "went".',
      },
      {
        incorrect: 'Today morning I feeling tired.',
        correct: 'This morning I am feeling a bit tired.',
        note: 'Add helping verb "am" with "-ing" forms.',
      },
    ],
    examples: [
      'Last weekend I visited my grandmother in Vijayawada.',
      'Right now I am preparing for my upcoming interview.',
      'Tomorrow we will discuss the project schedule.',
    ],
    nativeTips: {
      Telugu: 'నిన్న లేదా గత వారం గురించి చెప్పేటప్పుడు go/visit కాకుండా went/visited వంటి past tense పదాలు వాడండి.',
      Tamil: 'நேற்று அல்லது கடந்த வாரம் நடந்ததைச் சொல்லும்போது went, visited போன்ற கடந்த கால வினைச்சொற்களைப் பயன்படுத்துங்கள்.',
      Hindi: 'कल या पिछले हफ्ते की बात बताते समय go या visit की जगह went और visited जैसे past tense रूप चुनें।',
      Kannada: 'ನಿನ್ನೆ ಅಥವಾ ಕಳೆದ ವಾರದ ಘಟನೆ ಹೇಳುವಾಗ went, visited ಎಂಬ past tense ರೂಪ ಬಳಸಿ.',
      Malayalam: 'ഇന്നലെ അല്ലെങ്കിൽ കഴിഞ്ഞ ആഴ്ച നടന്ന കാര്യങ്ങൾ പറയുമ്പോൾ went, visited പോലുള്ള past tense രൂപങ്ങൾ ഉപയോഗിക്കുക.',
    },
    exercises: [
      {
        id: 'vt-1',
        topicId: 'verb_tense',
        type: 'fill_blank',
        difficulty: 'Beginner',
        prompt: 'Yesterday I _____ (go) to the library after class.',
        expectedAnswer: 'went',
        acceptedAnswers: ['Yesterday I went to the library after class'],
        explanationEnglish: 'Use "went" (the past tense of "go") because the sentence starts with "Yesterday".',
        explanationNativeByLang: {
          Telugu: '"Yesterday" ఉన్నందున "go" కు బదులుగా "went" వాడాలి.',
          Hindi: '"Yesterday" की वजह से "go" का past रूप "went" आएगा।',
          Tamil: '"Yesterday" என்பதால் "went" சரியான வடிவம்.',
        },
      },
      {
        id: 'vt-2',
        topicId: 'verb_tense',
        type: 'multiple_choice',
        difficulty: 'Intermediate',
        prompt: 'Choose the natural sentence for something completed last week:',
        options: [
          'Last week I visit my friend.',
          'Last week I visited my friend.',
          'Last week I am visiting my friend.',
        ],
        expectedAnswer: 'Last week I visited my friend.',
        acceptedAnswers: [],
        explanationEnglish: '"Last week" refers to a finished past time, so "visited" fits naturally.',
      },
      {
        id: 'vt-3',
        topicId: 'verb_tense',
        type: 'sentence_correction',
        difficulty: 'Intermediate',
        prompt: 'Fix the tense mistake: "Two days ago, she tell me the good news."',
        expectedAnswer: 'Two days ago, she told me the good news.',
        acceptedAnswers: ['Two days ago she told me the good news'],
        explanationEnglish: 'Change "tell" to past tense "told" for an event two days ago.',
      },
      {
        id: 'vt-4',
        topicId: 'verb_tense',
        type: 'written_response',
        difficulty: 'Beginner',
        prompt: 'Write 1 or 2 sentences in your own words describing something you did yesterday.',
        explanationEnglish: 'Using clear past-tense action verbs (like went, watched, studied, cooked) tells past events cleanly.',
      },
    ],
  },
  {
    id: 'subject_verb_agreement',
    title: 'Subject-Verb Agreement',
    shortDescription: 'Matching singular subjects (he/she/it) and plural subjects (they/we) cleanly with verbs.',
    explanationByLevel: {
      Beginner: 'With one person or thing (he, she, my friend), add "-s" in present facts: "She works", "He speaks clearly."',
      Intermediate: 'Look at the real main subject, even when extra phrases come after it: "The list of topics is ready."',
      Advanced: 'Ensure collective nouns, indefinite pronouns (everyone, each), and long noun phrases agree naturally with their main verb.',
    },
    comparisons: [
      { incorrect: 'My sister work in Hyderabad.', correct: 'My sister works in Hyderabad.', note: 'One person takes "works".' },
      { incorrect: 'Everyone are ready.', correct: 'Everyone is ready.', note: '"Everyone" uses singular verb "is".' },
    ],
    examples: ['He speaks clearly during presentations.', 'My teammates help me every day.'],
    nativeTips: {
      Telugu: 'ఒక్కరి గురించి (he/she/my friend) సాధారణ విషయం చెప్పేటప్పుడు verb చివర -s (works, likes) చేరుతుంది.',
      Tamil: 'ஒருவரைப் பற்றி (he/she) பொதுவாகப் பேசும்போது வினைச்சொல்லின் இறுதியில் -s (works) வரும்.',
      Hindi: 'एक व्यक्ति (he/she) के लिए सामान्य वर्तमान बात में verb के साथ -s (works, helps) लगता है।',
      Kannada: 'ಒಬ್ಬರ ಬಗ್ಗೆ (he/she) ಸಾಮಾನ್ಯ ವಿಷಯ ಹೇಳುವಾಗ verb ಜೊತೆ -s (works) ಬರುತ್ತದೆ.',
      Malayalam: 'ഒരാളെക്കുറിച്ച് (he/she) പൊതുവായി പറയുമ്പോൾ verb-നോട് -s (works) ചേർക്കുക.',
    },
    exercises: [
      {
        id: 'sva-1',
        topicId: 'subject_verb_agreement',
        type: 'multiple_choice',
        difficulty: 'Beginner',
        prompt: 'Choose the correct sentence:',
        options: ['Everyone like coffee here.', 'Everyone likes coffee here.', 'Everyone are liking coffee here.'],
        expectedAnswer: 'Everyone likes coffee here.',
        acceptedAnswers: [],
        explanationEnglish: '"Everyone" takes a singular verb ("likes").',
      },
      {
        id: 'sva-2',
        topicId: 'subject_verb_agreement',
        type: 'fill_blank',
        difficulty: 'Intermediate',
        prompt: 'My friend and I _____ (be) practicing English every morning.',
        expectedAnswer: 'are',
        acceptedAnswers: ['were'],
        explanationEnglish: '"My friend and I" is two people (plural), so use "are" (or "were" if speaking about the past).',
      },
      {
        id: 'sva-3',
        topicId: 'subject_verb_agreement',
        type: 'written_response',
        difficulty: 'Beginner',
        prompt: 'Write one sentence about what a friend or family member usually does on weekends.',
        explanationEnglish: 'Watch for the "-s" ending on present verbs when talking about one person (e.g., "My brother cooks").',
      },
    ],
  },
  {
    id: 'articles',
    title: 'Articles (a, an, the)',
    shortDescription: 'Knowing when to use "a", "an", "the", or no article before nouns.',
    explanationByLevel: {
      Beginner: 'Use "a" before consonant sounds ("a book"), "an" before vowel sounds ("an idea", "an hour"), and "the" when both speakers know which one.',
      Intermediate: 'Skip articles before general uncountable nouns ("advice", "music", "information") and everyday meals/places like "go to college".',
      Advanced: 'Distinguish generic plural statements from specific definite references and idiomatic zero-article locations.',
    },
    comparisons: [
      { incorrect: 'I went to the college yesterday.', correct: 'I went to college yesterday.', note: 'Daily school/college attendance drops "the".' },
      { incorrect: 'She gave me an useful advice.', correct: 'She gave me useful advice.', note: '"Advice" is uncountable; avoid "a/an".' },
    ],
    examples: ['I have an interview at 3 PM.', 'Please pass the water bottle on the desk.'],
    nativeTips: {
      Telugu: 'తెలుగులో ప్రత్యేకంగా a/the పదాలు ఉండవు కాబట్టి, మొదటిసారి చెప్పే ఒక వస్తువుకు a/an, తెలిసిన దానికైతే the గుర్తుంచుకోవడం సహాయపడుతుంది.',
      Hindi: '"a/an" गिने जा सकने वाले एकवचन शब्दों के लिए और "the" किसी खास या पहले से ज्ञात चीज़ के लिए आता है।',
      Tamil: 'முதல்முறை சொல்லும் ஒரு பொருளுக்கு a/an, குறிப்பிட்ட பொருளுக்கு the பயன்படுத்துங்கள்.',
      Kannada: 'ಮೊದಲ ಬಾರಿ ಹೇಳುವ ಒಂದು ವಸ್ತುವಿಗೆ a/an ಮತ್ತು ನಿರ್ದಿಷ್ಟ ವಸ್ತುವಿಗೆ the ಬಳಸಿ.',
      Malayalam: 'ആദ്യമായി പറയുന്ന ഒന്നിന് a/an-ഉം വ്യക്തമായി അറിയാവുന്ന ഒന്നിന് the-യും ഉപയോഗിക്കുക.',
    },
    exercises: [
      {
        id: 'art-1',
        topicId: 'articles',
        type: 'fill_blank',
        difficulty: 'Beginner',
        prompt: 'It takes _____ hour to reach the office by bus.',
        expectedAnswer: 'an',
        acceptedAnswers: ['one'],
        explanationEnglish: '"Hour" starts with a silent "h" (a vowel sound), so we say "an hour".',
      },
      {
        id: 'art-2',
        topicId: 'articles',
        type: 'sentence_correction',
        difficulty: 'Intermediate',
        prompt: 'Fix the unnecessary article: "Yesterday I go to the college by bus." → focus on article only: "I go to the college every day."',
        expectedAnswer: 'I go to college every day.',
        acceptedAnswers: ['I go to my college every day'],
        explanationEnglish: 'Talking generally about attending college usually does not need "the".',
      },
    ],
  },
  {
    id: 'prepositions',
    title: 'Prepositions',
    shortDescription: 'Using natural connecting words like "in", "on", "at", "to", and avoiding extra prepositions.',
    explanationByLevel: {
      Beginner: 'Use "at" for clock times ("at 9 AM"), "on" for days/dates ("on Monday"), and "in" for months/cities ("in July", "in Chennai").',
      Intermediate: 'Some English verbs need NO preposition directly after them: say "discuss the topic" (not "discuss about"), "tell me" (not "tell to me").',
      Advanced: 'Master idiomatic verb-preposition collocations cleanly in workplace and casual storytelling.',
    },
    comparisons: [
      { incorrect: 'We discussed about the project.', correct: 'We discussed the project.', note: 'Drop "about" after "discuss".' },
      { incorrect: 'Meet me on 5 PM.', correct: 'Meet me at 5 PM.', note: 'Use "at" for exact clock times.' },
    ],
    examples: ['Let us discuss the schedule at 4 PM on Friday.', 'I am looking forward to the workshop.'],
    nativeTips: {
      Telugu: '"discuss", "explain", "tell" తర్వాత తరచుగా "about" లేదా "to" అవసరం లేని చోట వాడతాము; "We discussed the plan" అని సూటిగా చెప్పడం సహజం.',
      Hindi: '"discuss" के तुरंत बाद "about" नहीं लगाते: सीधे "We discussed the project" बोलें।',
      Tamil: '"discuss" என்ற சொல்லுக்குப் பிறகு "about" சேர்க்கத் தேவையில்லை ("We discussed the plan").',
      Kannada: '"discuss" ನಂತರ "about" ಸೇರಿಸುವ ಅಗತ್ಯವಿಲ್ಲ: "We discussed the plan" ಎಂದು ನೇರವಾಗಿ ಹೇಳಿ.',
      Malayalam: '"discuss" എന്നതിനു ശേഷം "about" ചേർക്കേണ്ടതില്ല ("We discussed the project").',
    },
    exercises: [
      {
        id: 'prep-1',
        topicId: 'prepositions',
        type: 'sentence_correction',
        difficulty: 'Intermediate',
        prompt: 'Remove the extra preposition: "I also discussed about my project."',
        expectedAnswer: 'I also discussed my project.',
        acceptedAnswers: ['I also talked about my project'],
        explanationEnglish: '"Discuss" directly takes its object ("discussed my project"), or you can say "talked about my project". Both are great!',
      },
      {
        id: 'prep-2',
        topicId: 'prepositions',
        type: 'fill_blank',
        difficulty: 'Beginner',
        prompt: 'Our team call starts _____ 10:30 AM.',
        expectedAnswer: 'at',
        acceptedAnswers: [],
        explanationEnglish: 'Use "at" before specific clock times like 10:30 AM.',
      },
    ],
  },
  {
    id: 'pronouns',
    title: 'Pronouns',
    shortDescription: 'Choosing natural subject, object, and possessive pronouns clearly.',
    explanationByLevel: {
      Beginner: 'Use I/he/she/they before the verb ("She called"), and me/him/her/them after verbs or prepositions ("called me", "with them").',
      Intermediate: 'Keep pronouns consistent for the same person and use "myself" only when you are both actor and receiver ("I taught myself"), not instead of "I" or "me".',
      Advanced: 'Avoid ambiguous pronoun references when describing multiple people in stories or team updates.',
    },
    comparisons: [
      { incorrect: 'Myself Ramesh, from Bengaluru.', correct: 'I am Ramesh, from Bengaluru.', note: 'Use "I am" rather than "Myself" when introducing yourself.' },
      { incorrect: 'Between you and I, it is easy.', correct: 'Between you and me, it is easy.', note: 'After "between", use object pronoun "me".' },
    ],
    examples: ['Hi, I am Ananya, and I work with them.', 'Please send the notes to me when you are free.'],
    nativeTips: {
      Telugu: 'పరిచయం చేసుకునేటప్పుడు "Myself..." కాకుండా "I am..." లేదా "My name is..." అనడం సహజమైన ఇంగ్లీష్.',
      Hindi: 'अपना परिचय देते समय "Myself..." की जगह "I am..." या "My name is..." बोलें।',
      Tamil: 'உங்களை அறிமுகப்படுத்தும்போது "Myself..." என்பதற்குப் பதிலாக "I am..." என்று கூறுங்கள்.',
      Kannada: 'ಪರಿಚಯಿಸುವಾಗ "Myself..." ಬದಲು "I am..." ಬಳಸಿ.',
      Malayalam: 'സ്വയം പരിചയപ്പെടുത്തുമ്പോൾ "Myself..." എന്നതിന് പകരം "I am..." എന്ന് പറയുക.',
    },
    exercises: [
      {
        id: 'pro-1',
        topicId: 'pronouns',
        type: 'sentence_correction',
        difficulty: 'Beginner',
        prompt: 'Make this introduction natural: "Myself Kiran from Kochi."',
        expectedAnswer: 'I am Kiran from Kochi.',
        acceptedAnswers: ["I'm Kiran from Kochi", 'My name is Kiran, and I am from Kochi', 'I am Kiran, from Kochi'],
        explanationEnglish: 'Start self-introductions with "I am ..." or "My name is ...".',
      },
    ],
  },
  {
    id: 'sentence_structure',
    title: 'Sentence Structure',
    shortDescription: 'Building complete, easy-to-follow thoughts without missing subjects or doubled connectors.',
    explanationByLevel: {
      Beginner: 'Most clear English sentences follow a simple rhythm: Who + Action + Details ("I enjoy reading mystery books").',
      Intermediate: 'Avoid pairing both "Although" and "but" in the same sentence—pick one connector so your sentence flows smoothly.',
      Advanced: 'Balance short punchy statements with connected clauses so spoken answers sound clear rather than run-on.',
    },
    comparisons: [
      { incorrect: 'Although it rained, but we went out.', correct: 'Although it rained, we went out.', note: 'Use either "Although" or "but", not both.' },
      { incorrect: 'Is very helpful for me.', correct: 'It is very helpful for me.', note: 'Include subject "It" before "is".' },
    ],
    examples: ['Even though I was nervous, I completed the talk.', 'It is a great way to practice daily.'],
    nativeTips: {
      Telugu: '"Although/Even though" వాడినప్పుడు అదే వాక్యంలో మళ్లీ "but" వాడకండి.',
      Hindi: 'एक ही वाक्य में "Although" और "but" दोनों साथ न लगाएं—किसी एक को चुनें।',
      Tamil: '"Although" பயன்படுத்திய வாக்கியத்தில் மீண்டும் "but" சேர்க்க வேண்டாம்.',
      Kannada: 'ಒಂದೇ ವಾಕ್ಯದಲ್ಲಿ "Although" ಮತ್ತು "but" ಎರಡನ್ನೂ ಬಳಸಬೇಡಿ.',
      Malayalam: 'ഒരേ വാക്യത്തിൽ "Although"-ഉം "but"-ഉം ഒരുമിച്ച് ഉപയോഗിക്കരുത്.',
    },
    exercises: [
      {
        id: 'ss-1',
        topicId: 'sentence_structure',
        type: 'sentence_correction',
        difficulty: 'Intermediate',
        prompt: 'Fix the doubled connector: "Although I was tired, but I finished the call."',
        expectedAnswer: 'Although I was tired, I finished the call.',
        acceptedAnswers: ['I was tired, but I finished the call', 'Even though I was tired, I finished the call'],
        explanationEnglish: 'Use either "Although/Even though" at the start OR "but" in the middle—not both.',
      },
      {
        id: 'ss-2',
        topicId: 'sentence_structure',
        type: 'sentence_formation',
        difficulty: 'Beginner',
        prompt: 'Arrange into a clear sentence: "every day / practice / we / speaking / together"',
        expectedAnswer: 'We practice speaking together every day.',
        acceptedAnswers: ['Every day we practice speaking together'],
        explanationEnglish: 'Start with subject "We", followed by verb "practice", object "speaking", and time/place details.',
      },
    ],
  },
  {
    id: 'word_order',
    title: 'Word Order',
    shortDescription: 'Placing frequency adverbs, adjectives, and indirect questions in natural order.',
    explanationByLevel: {
      Beginner: 'Put words like "always", "usually", and "often" BEFORE the main verb ("I usually walk") or AFTER "am/is/are" ("I am always on time").',
      Intermediate: 'In indirect questions after "Tell me..." or "Do you know...", keep normal statement order: "where the station is" (not "where is the station").',
      Advanced: 'Order multiple modifiers smoothly and position focus adverbs for natural spoken emphasis.',
    },
    comparisons: [
      { incorrect: 'I speak always English at work.', correct: 'I always speak English at work.', note: '"Always" goes before "speak".' },
      { incorrect: 'Can you tell me where is the cafe?', correct: 'Can you tell me where the cafe is?', note: 'Inside polite questions, keep "the cafe is" order.' },
    ],
    examples: ['I usually drink tea before checking emails.', 'Do you know what time the train arrives?'],
    nativeTips: {
      Telugu: '"Always / usually" వంటి పదాలు ప్రధాన క్రియ (speak/walk) ముందు వస్తాయి.',
      Hindi: '"Always" या "usually" जैसे शब्द मुख्य क्रिया से पहले आते हैं ("I always speak")।',
      Tamil: '"Always / usually" போன்ற சொற்கள் வினைச்சொல்லுக்கு முன்பு வரும்.',
      Kannada: '"Always / usually" ಪದಗಳು ಮುಖ್ಯ ಕ್ರಿಯಾಪದದ ಮೊದಲು ಬರುತ್ತವೆ.',
      Malayalam: '"Always / usually" പോലുള്ള വാക്കുകൾ പ്രധാന ക്രിയയ്ക്ക് മുമ്പാണ് വരുന്നത്.',
    },
    exercises: [
      {
        id: 'wo-1',
        topicId: 'word_order',
        type: 'sentence_formation',
        difficulty: 'Intermediate',
        prompt: 'Put in natural polite order: "Do you know / the meeting / when / starts / ?"',
        expectedAnswer: 'Do you know when the meeting starts?',
        acceptedAnswers: ['Do you know when the meeting starts'],
        explanationEnglish: 'After "Do you know", use normal statement order: "when the meeting starts".',
      },
    ],
  },
  {
    id: 'singular_plural',
    title: 'Singular & Plural Forms',
    shortDescription: 'Using singular vs. plural nouns cleanly, including uncountable English nouns.',
    explanationByLevel: {
      Beginner: 'Add "-s" or "-es" when talking about more than one countable item ("two books", "three friends").',
      Intermediate: 'Remember common uncountable words stay singular: "information", "feedback", "advice", "luggage", "homework".',
      Advanced: 'Distinguish collective nouns and irregular plurals ("people", "criteria", "data") effortlessly in conversation.',
    },
    comparisons: [
      { incorrect: 'Thanks for the feedbacks.', correct: 'Thanks for the feedback.', note: '"Feedback" does not take "-s".' },
      { incorrect: 'Many peoples came today.', correct: 'Many people came today.', note: '"People" is already plural.' },
    ],
    examples: ['I received very helpful feedback today.', 'Two colleagues joined our seminar.'],
    nativeTips: {
      Telugu: '"information, advice, feedback, luggage" లాంటి పదాలకు చివర -s చేర్చము.',
      Hindi: '"information, feedback, advice" जैसे शब्द हमेशा singular रूप में रहते हैं।',
      Tamil: '"information, feedback, advice" ஆகிய சொற்களில் -s சேர்க்க வேண்டாம்.',
      Kannada: '"information, feedback, advice" ಪದಗಳಿಗೆ -s ಸೇರಿಸಬಾರದು.',
      Malayalam: '"information, feedback, advice" എന്നിവയ്ക്ക് -s ചേർക്കരുത്.',
    },
    exercises: [
      {
        id: 'sp-1',
        topicId: 'singular_plural',
        type: 'multiple_choice',
        difficulty: 'Beginner',
        prompt: 'Pick the natural sentence:',
        options: [
          'She gave me many useful informations.',
          'She gave me a lot of useful information.',
          'She gave me an information.',
        ],
        expectedAnswer: 'She gave me a lot of useful information.',
        acceptedAnswers: [],
        explanationEnglish: '"Information" is uncountable, so it stays singular and pairs with "a lot of" or "some".',
      },
    ],
  },
  {
    id: 'modal_verbs',
    title: 'Modal Verbs',
    shortDescription: 'Expressing ability, polite requests, and advice cleanly with can, could, should, would.',
    explanationByLevel: {
      Beginner: 'After "can, could, should, would, might", always use the simple base verb—never add "to" or "-s" ("She can drive", not "can drives").',
      Intermediate: 'Use "Could you...?" or "Would you mind...?" to make workplace and everyday requests sound warm and polite.',
      Advanced: 'Subtly soften suggestions with "might want to" or "could consider" in collaborative discussions.',
    },
    comparisons: [
      { incorrect: 'He can speaks Hindi.', correct: 'He can speak Hindi.', note: 'Drop "-s" after "can".' },
      { incorrect: 'You should to rest.', correct: 'You should rest.', note: 'Drop "to" after "should".' },
    ],
    examples: ['Could you repeat that slowly, please?', 'We should leave ten minutes early.'],
    nativeTips: {
      Telugu: '"can, should, could, would" తర్వాత వచ్చే verb సాధారణ రూపంలో (speak, go) ఉంటుంది; "to" లేదా "-s" కలపవద్దు.',
      Hindi: '"can, should, could" के बाद हमेशा verb का मूल रूप (speak, go) आता है, "-s" या "to" नहीं।',
      Tamil: '"can, should, could" ஆகியவற்றிற்குப் பிறகு verb-ன் அடிப்படை வடிவம் (speak, go) மட்டுமே வரும்.',
      Kannada: '"can, should, could" ನಂತರ ಮೂಲ verb (speak, go) ಮಾತ್ರ ಬರುತ್ತದೆ.',
      Malayalam: '"can, should, could" എന്നിവയ്ക്ക് ശേഷം verb-ന്റെ അടിസ്ഥാന രൂപം (speak, go) ഉപയോഗിക്കുക.',
    },
    exercises: [
      {
        id: 'mod-1',
        topicId: 'modal_verbs',
        type: 'fill_blank',
        difficulty: 'Beginner',
        prompt: 'Could you please _____ (explain) that example once more?',
        expectedAnswer: 'explain',
        acceptedAnswers: [],
        explanationEnglish: 'After modal verbs like "Could", always use the base form "explain".',
      },
    ],
  },
  {
    id: 'question_formation',
    title: 'Question Formation',
    shortDescription: 'Asking everyday and follow-up questions smoothly with do/does/did and Wh- words.',
    explanationByLevel: {
      Beginner: 'Start yes/no questions with Do/Does/Did + subject + base verb: "Did you eat?" (not "Did you ate?").',
      Intermediate: 'Remember when "did" carries the past tense in a question, the main verb stays in its base form: "Where did you go?"',
      Advanced: 'Mix direct questions with conversational follow-ups smoothly ("What made you choose that?").',
    },
    comparisons: [
      { incorrect: 'Did you went to office?', correct: 'Did you go to the office?', note: 'After "Did", use base verb "go".' },
      { incorrect: 'Where you are staying?', correct: 'Where are you staying?', note: 'Place "are" before "you" in direct questions.' },
    ],
    examples: ['Where did you learn cooking?', 'What are your plans for this weekend?'],
    nativeTips: {
      Telugu: 'ప్రశ్నలో "Did" వాడినప్పుడు తర్వాత వచ్చే verb పాత రూపం (went) కాకుండా సాధారణ రూపం (go) ఉండాలి.',
      Hindi: 'सवाल में "Did" लगाने पर मुख्य क्रिया अपने मूल रूप (go, eat) में रहती है ("Did you go?")।',
      Tamil: 'கேள்வியில் "Did" வந்தால் வினைச்சொல் அடிப்படை வடிவத்தில் (go) இருக்கும்.',
      Kannada: 'ಪ್ರಶ್ನೆಯಲ್ಲಿ "Did" ಬಳಸಿದಾಗ ಕ್ರಿಯಾಪದ ಮೂಲ ರೂಪದಲ್ಲಿ (go) ಇರಬೇಕು.',
      Malayalam: 'ചോദ്യത്തിൽ "Did" ഉപയോഗിക്കുമ്പോൾ ക്രിയ അടിസ്ഥാന രൂപത്തിൽ (go) ആയിരിക്കണം.',
    },
    exercises: [
      {
        id: 'qf-1',
        topicId: 'question_formation',
        type: 'sentence_correction',
        difficulty: 'Beginner',
        prompt: 'Fix the question: "Did you saw that movie yesterday?"',
        expectedAnswer: 'Did you see that movie yesterday?',
        acceptedAnswers: ['Did you watch that movie yesterday'],
        explanationEnglish: '"Did" already shows past time, so keep the main verb in base form ("see" / "watch").',
      },
    ],
  },
  {
    id: 'word_usage',
    title: 'Common Word Usage',
    shortDescription: 'Distinguishing commonly confused English phrases cleanly without unnatural direct translations.',
    explanationByLevel: {
      Beginner: 'Say "This morning" instead of "Today morning", and "return" instead of "return back".',
      Intermediate: 'Watch out for "cope up with" (natural English: "cope with"), "do a mistake" ("make a mistake"), and "cousin brother/sister" ("cousin").',
      Advanced: 'Choose natural verb-noun collocations for workplace clarity ("take a call", "make progress", "raise a question").',
    },
    comparisons: [
      { incorrect: 'Today morning I woke up late.', correct: 'This morning I woke up late.', note: 'Use "This morning" rather than "Today morning".' },
      { incorrect: 'He did a small mistake.', correct: 'He made a small mistake.', note: 'English pairs "make" with "mistake".' },
    ],
    examples: ['This morning I practiced for ten minutes.', 'Feel free to ask if you have any doubts or questions.'],
    nativeTips: {
      Telugu: '"Today morning / Yesterday night" బదులు ఇంగ్లీష్‌లో "This morning / Last night" అనడం సహజం.',
      Hindi: '"Today morning" की जगह "This morning" और "do a mistake" की जगह "make a mistake" बोलें।',
      Tamil: '"Today morning" என்பதற்குப் பதிலாக "This morning" என்று கூறுவது இயல்பானது.',
      Kannada: '"Today morning" ಬದಲು "This morning" ಎಂದು ಹೇಳಿ.',
      Malayalam: '"Today morning" എന്നതിന് പകരം "This morning" എന്ന് ഉപയോഗിക്കുക.',
    },
    exercises: [
      {
        id: 'wu-1',
        topicId: 'word_usage',
        type: 'multiple_choice',
        difficulty: 'Beginner',
        prompt: 'Which phrase sounds natural in everyday English?',
        options: ['Today morning I went walking.', 'This morning I went for a walk.', 'Yesterday morning night I walked.'],
        expectedAnswer: 'This morning I went for a walk.',
        acceptedAnswers: [],
        explanationEnglish: '"This morning" and "went for a walk" are natural everyday English expressions.',
      },
    ],
  },
];

export function getGrammarTopic(topicId) {
  return GRAMMAR_TOPICS.find((t) => t.id === topicId) || GRAMMAR_TOPICS[0];
}
