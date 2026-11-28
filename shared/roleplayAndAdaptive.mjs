const CONTROL_TAG_RE = /<\/?[a-z_]+>/gi;

export function cleanRoleplayText(raw, maxLen = 280) {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(CONTROL_TAG_RE, ' ')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export const ROLEPLAY_CATEGORIES = [
  { id: 'career', label: 'Career Communication' },
  { id: 'academic', label: 'Academic Communication' },
  { id: 'everyday', label: 'Everyday Communication' },
  { id: 'professional', label: 'Professional Communication' },
  { id: 'travel', label: 'Travel Communication' },
  { id: 'custom', label: 'Custom Roleplay' },
];

export const DIFFICULTY_LEVELS = [
  {
    id: 'Beginner',
    label: 'Beginner',
    guidance:
      'Use shorter, clear sentences, familiar everyday vocabulary, simple open questions, gentle pacing, and optional brief native-language clarification if the learner hesitates.',
  },
  {
    id: 'Intermediate',
    label: 'Intermediate',
    guidance:
      'Use natural conversational vocabulary, meaningful context-dependent follow-up questions, moderate challenge, and encourage slightly fuller explanations.',
  },
  {
    id: 'Advanced',
    label: 'Advanced',
    guidance:
      'Invite complex reasoning, nuanced follow-up questions, natural professional or idiomatic vocabulary, detailed justification, and realistic conversational turns.',
  },
];

export const ROLEPLAY_SCENARIOS = [
  // Career communication
  {
    id: 'career-internship-interview',
    category: 'career',
    title: 'Internship Interview',
    description: 'Practice answering realistic internship questions about your skills, projects, and curiosity naturally.',
    aiRoleTitle: 'Friendly Technical Recruiter / Internship Interviewer',
    defaultDifficulty: 'Intermediate',
    suggestedDurationMinutes: 8,
    recommendedTutorId: 'alex',
    learningObjective: 'Present your background, skills, and project choices clearly and concisely.',
    objectives: [
      'Relevance of answers to interviewer questions',
      'Clarity when explaining skills and projects',
      'Completeness of responses without rushing',
      'Appropriate professional vocabulary',
    ],
    aiBehavioralGuidance:
      'Act as an encouraging internship interviewer. Start warmly, then ask about background, skills, hands-on projects, and learning mindset based strictly on what the learner actually says.',
  },
  {
    id: 'career-hr-interview',
    category: 'career',
    title: 'HR & Behavioral Interview',
    description: 'Discuss teamwork, handling setbacks, strengths, and career goals with natural storytelling.',
    aiRoleTitle: 'HR Talent Partner',
    defaultDifficulty: 'Intermediate',
    suggestedDurationMinutes: 8,
    recommendedTutorId: 'alex',
    learningObjective: 'Share structured real examples using clear cause-and-effect language.',
    objectives: [
      'Clear Situation-Action-Result structure',
      'Relevant examples linked to the prompt',
      'Polite professional tone',
    ],
    aiBehavioralGuidance:
      'Act as an approachable HR interviewer. Ask behavioral follow-ups grounded in the learner’s actual stories rather than moving through a rigid checklist.',
  },
  {
    id: 'career-technical-interview',
    category: 'career',
    title: 'Technical Interview Communication',
    description: 'Practice thinking aloud and walking through technical trade-offs calmly in English.',
    aiRoleTitle: 'Senior Engineering Peer Interviewer',
    defaultDifficulty: 'Advanced',
    suggestedDurationMinutes: 10,
    recommendedTutorId: 'alex',
    learningObjective: 'Explain reasoning step-by-step and clarify assumptions aloud.',
    objectives: [
      'Step-by-step logical explanation',
      'Clear reasoning about trade-offs',
      'Asking clarifying questions naturally',
    ],
    aiBehavioralGuidance:
      'Act as a collaborative technical interviewer. Focus on how the learner explains problem-solving decisions; adapt technical depth to their responses without judging.',
  },
  {
    id: 'career-self-introduction',
    category: 'career',
    title: 'Professional Self-Introduction',
    description: 'Build a warm, confident 60-second introduction tailored to interviews or career fairs.',
    aiRoleTitle: 'Career Coach & Hiring Manager',
    defaultDifficulty: 'Beginner',
    suggestedDurationMinutes: 5,
    recommendedTutorId: 'maya',
    learningObjective: 'Summarize who you are, what you study/do, and what you aim for naturally.',
    objectives: [
      'Natural opening and closing flow',
      'Clear summary of current work or studies',
      'Understandable pacing and sentence clarity',
    ],
    aiBehavioralGuidance:
      'Act as a supportive hiring contact meeting the learner. Listen to their self-introduction, ask 1–2 genuine follow-up questions about details they mentioned, and help refine clarity gently.',
  },
  {
    id: 'career-explaining-projects',
    category: 'career',
    title: 'Explaining Academic or Work Projects',
    description: 'Explain why you built a project, your personal contribution, and challenges you solved.',
    aiRoleTitle: 'Engineering Team Lead',
    defaultDifficulty: 'Intermediate',
    suggestedDurationMinutes: 8,
    recommendedTutorId: 'alex',
    learningObjective: 'Describe project purpose, your role, and outcomes in accessible English.',
    objectives: [
      'Clear explanation of problem and solution',
      'Distinguishing personal contribution cleanly',
      'Responding smoothly to probing follow-ups',
    ],
    aiBehavioralGuidance:
      'Act as a curious team lead asking the learner about a project they built. Follow up specifically on challenges, design choices, or surprises they mention.',
  },
  {
    id: 'career-networking',
    category: 'career',
    title: 'Professional Networking',
    description: 'Start natural conversations at meetups, conferences, or alumni events without sounding scripted.',
    aiRoleTitle: 'Industry Professional at a Meetup',
    defaultDifficulty: 'Intermediate',
    suggestedDurationMinutes: 6,
    recommendedTutorId: 'sofia',
    learningObjective: 'Ask thoughtful questions, share your interests, and wrap up politely.',
    objectives: [
      'Natural small-talk transitions',
      'Active follow-up questions to the partner',
      'Polite closing expression',
    ],
    aiBehavioralGuidance:
      'Act as an approachable professional chatting over coffee at an industry meetup. Keep the exchange balanced and conversational rather than an interrogation.',
  },

  // Academic communication
  {
    id: 'academic-college-viva',
    category: 'academic',
    title: 'College Viva Practice',
    description: 'Defend your project or lab concept orally with calm clarity when asked follow-up questions.',
    aiRoleTitle: 'University Viva Examiner / Professor',
    defaultDifficulty: 'Intermediate',
    suggestedDurationMinutes: 8,
    recommendedTutorId: 'alex',
    learningObjective: 'Answer academic concept questions directly and admit gaps honestly when unsure.',
    objectives: [
      'Relevance of answers to academic questions',
      'Clear explanation of concepts and rationale',
      'Calm handling of follow-up questions',
    ],
    aiBehavioralGuidance:
      'Act as a fair, supportive college professor conducting an oral viva. Ask what topic/project they prepared, listen carefully, and adjust question complexity to their answers.',
  },
  {
    id: 'academic-classroom-discussion',
    category: 'academic',
    title: 'Classroom & Seminar Discussion',
    description: 'Share opinions politely, agree partially, and build on classmates’ points.',
    aiRoleTitle: 'Seminar Peer / Teaching Assistant',
    defaultDifficulty: 'Intermediate',
    suggestedDurationMinutes: 6,
    recommendedTutorId: 'maya',
    learningObjective: 'Express agreement, polite disagreement, and supporting reasons clearly.',
    objectives: [
      'Using respectful opinion starters',
      'Supporting points with clear examples',
      'Responding directly to partner remarks',
    ],
    aiBehavioralGuidance:
      'Act as an engaged seminar peer discussing a topic together. Share a brief viewpoint and invite the learner to agree, disagree, or add an angle.',
  },
  {
    id: 'academic-presentation',
    category: 'academic',
    title: 'Presentation Practice',
    description: 'Deliver a short structured talk, transition between sections, and handle audience Q&A.',
    aiRoleTitle: 'Seminar Audience Member & Moderator',
    defaultDifficulty: 'Intermediate',
    suggestedDurationMinutes: 8,
    recommendedTutorId: 'alex',
    learningObjective: 'Organize ideas cleanly into intro, key points, transitions, and Q&A replies.',
    objectives: [
      'Logical organization and flow',
      'Explicit signposting and smooth transitions',
      'Clarity when answering audience questions',
    ],
    aiBehavioralGuidance:
      'Act as a supportive moderator/listener for a 2–3 minute mini-presentation on any topic the learner picks, then ask thoughtful audience questions.',
  },
  {
    id: 'academic-explaining-concepts',
    category: 'academic',
    title: 'Explaining Technical Concepts Simply',
    description: 'Practice breaking down a complex subject in plain English for a non-expert listener.',
    aiRoleTitle: 'Curious First-Year Student',
    defaultDifficulty: 'Intermediate',
    suggestedDurationMinutes: 7,
    recommendedTutorId: 'anand',
    learningObjective: 'Use everyday analogies and simple step-by-step phrasing without jargon overload.',
    objectives: [
      'Simplifying jargon into understandable terms',
      'Helpful analogies or examples',
      'Checking listener understanding',
    ],
    aiBehavioralGuidance:
      'Act as a curious student asking the learner to explain one technical or academic concept simply. Ask genuine clarifying questions if a step sounds abstract.',
  },
  {
    id: 'academic-professor-conversation',
    category: 'academic',
    title: 'Conversation with a Professor',
    description: 'Ask about deadlines, project supervision, grades, or recommendation letters politely.',
    aiRoleTitle: 'College Professor During Office Hours',
    defaultDifficulty: 'Beginner',
    suggestedDurationMinutes: 6,
    recommendedTutorId: 'anand',
    learningObjective: 'Make respectful academic requests clearly without sounding demanding.',
    objectives: [
      'Polite polite-request framing',
      'Clear statement of purpose',
      'Appropriate respectful register',
    ],
    aiBehavioralGuidance:
      'Act as a welcoming professor during office hours. Respond realistically to whatever request the learner brings—extension, guidance, or feedback.',
  },
  {
    id: 'academic-group-discussion',
    category: 'academic',
    title: 'Campus Group Discussion',
    description: 'Jump into a fast-moving topic, summarize viewpoints, and stay diplomatic.',
    aiRoleTitle: 'Group Discussion Moderator',
    defaultDifficulty: 'Advanced',
    suggestedDurationMinutes: 8,
    recommendedTutorId: 'sofia',
    learningObjective: 'Enter discussions naturally, synthesize viewpoints, and keep turns concise.',
    objectives: [
      'Focused topical contributions',
      'Constructive bridging phrases',
      'Clear summary statements',
    ],
    aiBehavioralGuidance:
      'Act as a dynamic group discussion participant who proposes trade-offs and asks the learner to weigh in concisely.',
  },

  // Everyday communication
  {
    id: 'everyday-meeting-people',
    category: 'everyday',
    title: 'Meeting New People',
    description: 'Break the ice comfortably with neighbors, classmates, or teammates.',
    aiRoleTitle: 'Friendly New Acquaintance',
    defaultDifficulty: 'Beginner',
    suggestedDurationMinutes: 5,
    recommendedTutorId: 'maya',
    learningObjective: 'Ask easy follow-up questions and keep friendly conversation flowing.',
    objectives: [
      'Understandable everyday responses',
      'Natural greeting and follow-up turns',
      'Friendly everyday vocabulary',
    ],
    aiBehavioralGuidance:
      'Act as a warm new neighbor or classmate chatting casually. Keep sentences approachable and responsive.',
  },
  {
    id: 'everyday-talking-friends',
    category: 'everyday',
    title: 'Casual Chat with Friends',
    description: 'Chat freely about weekend plans, movies, food, or everyday stories.',
    aiRoleTitle: 'Close Friend Catching Up',
    defaultDifficulty: 'Beginner',
    suggestedDurationMinutes: 6,
    recommendedTutorId: 'sofia',
    learningObjective: 'Use relaxed expressions and natural storytelling without overthinking.',
    objectives: [
      'Natural casual interaction',
      'Relevant responses and reactions',
      'Useful everyday expressions',
    ],
    aiBehavioralGuidance:
      'Act as a warm friend catching up over chai or coffee. React naturally to stories and share brief friendly thoughts.',
  },
  {
    id: 'everyday-shopping',
    category: 'everyday',
    title: 'Shopping & Store Help',
    description: 'Ask about sizes, prices, return policies, or comparing items at a store.',
    aiRoleTitle: 'Helpful Store Associate',
    defaultDifficulty: 'Beginner',
    suggestedDurationMinutes: 5,
    recommendedTutorId: 'anand',
    learningObjective: 'State needs clearly and confirm prices, sizes, or exchanges politely.',
    objectives: [
      'Clear description of what you need',
      'Polite clarifying questions',
      'Natural everyday transaction flow',
    ],
    aiBehavioralGuidance:
      'Act as a polite retail associate offering options based on what the learner asks to buy or exchange.',
  },
  {
    id: 'everyday-ordering-food',
    category: 'everyday',
    title: 'Ordering Food at a Cafe or Restaurant',
    description: 'Order meals, mention dietary preferences, and ask for the check smoothly.',
    aiRoleTitle: 'Warm Cafe Server',
    defaultDifficulty: 'Beginner',
    suggestedDurationMinutes: 5,
    recommendedTutorId: 'maya',
    learningObjective: 'Place specific orders and ask about ingredients comfortably.',
    objectives: [
      'Understandable polite ordering',
      'Handling server follow-up questions',
      'Asking for customizations clearly',
    ],
    aiBehavioralGuidance:
      'Act as a pleasant cafe server. Offer specials or ask realistic follow-ups like spice level or drink choices.',
  },
  {
    id: 'everyday-making-appointments',
    category: 'everyday',
    title: 'Making & Rescheduling Appointments',
    description: 'Book or change a clinic, salon, or service slot while confirming dates and times.',
    aiRoleTitle: 'Clinic Front-Desk Coordinator',
    defaultDifficulty: 'Beginner',
    suggestedDurationMinutes: 5,
    recommendedTutorId: 'anand',
    learningObjective: 'Confirm availability, state preferred timings, and verify appointment details.',
    objectives: [
      'Accurate time and date expression',
      'Checking alternative slots politely',
      'Confirming final details cleanly',
    ],
    aiBehavioralGuidance:
      'Act as a helpful front-desk receptionist working out a realistic time slot with one mild schedule conflict so the learner practices negotiating times.',
  },
  {
    id: 'everyday-telephone',
    category: 'everyday',
    title: 'Telephone Conversations',
    description: 'Handle voice-only phone openings, ask someone to repeat, and leave crisp details.',
    aiRoleTitle: 'Customer Service / Delivery Coordinator on Phone',
    defaultDifficulty: 'Intermediate',
    suggestedDurationMinutes: 6,
    recommendedTutorId: 'maya',
    learningObjective: 'Open phone calls clearly and ask for repetition when audio is unclear.',
    objectives: [
      'Clear phone greeting and reason for calling',
      'Comfortable repetition/clarification phrases',
      'Concise confirmation before ending call',
    ],
    aiBehavioralGuidance:
      'Act as someone answering a phone call. Ask for clarification naturally once if appropriate so the learner practices clarifying over audio.',
  },

  // Professional communication
  {
    id: 'professional-workplace-meetings',
    category: 'professional',
    title: 'Workplace Team Meetings',
    description: 'Share updates, propose ideas, and keep meetings collaborative and clear.',
    aiRoleTitle: 'Team Meeting Facilitator',
    defaultDifficulty: 'Intermediate',
    suggestedDurationMinutes: 8,
    recommendedTutorId: 'alex',
    learningObjective: 'Contribute concise meeting points and acknowledge colleagues diplomatically.',
    objectives: [
      'Focused, concise meeting contributions',
      'Constructive transitions and alignment phrasing',
      'Clear next-step proposals',
    ],
    aiBehavioralGuidance:
      'Act as a project teammate in a weekly sync. Invite the learner to share input or weigh in on a realistic team decision.',
  },
  {
    id: 'professional-client-discussions',
    category: 'professional',
    title: 'Client Requirements Discussion',
    description: 'Listen to client priorities, set realistic expectations, and summarize agreements.',
    aiRoleTitle: 'External Client Stakeholder',
    defaultDifficulty: 'Advanced',
    suggestedDurationMinutes: 8,
    recommendedTutorId: 'alex',
    learningObjective: 'Clarify client requirements politely and manage scope or timeline expectations.',
    objectives: [
      'Polite clarifying questions',
      'Realistic expectation management',
      'Professional stakeholder tone',
    ],
    aiBehavioralGuidance:
      'Act as a client requesting an extra feature on a tight deadline. Respond dynamically to how the learner negotiates or clarifies scope.',
  },
  {
    id: 'professional-project-updates',
    category: 'professional',
    title: 'Daily Standup & Project Updates',
    description: 'Summarize what you finished, next steps, and blockers in under 90 seconds.',
    aiRoleTitle: 'Engineering Manager / Scrum Lead',
    defaultDifficulty: 'Intermediate',
    suggestedDurationMinutes: 6,
    recommendedTutorId: 'alex',
    learningObjective: 'Deliver tight progress updates separating completed work from blockers.',
    objectives: [
      'Clear past/present/future verb framing',
      'Direct summary of progress and blockers',
      'Concise communication structure',
    ],
    aiBehavioralGuidance:
      'Act as a supportive manager listening to a standup update and asking one practical question about blockers or priorities.',
  },
  {
    id: 'professional-introductions',
    category: 'professional',
    title: 'Executive & Cross-Team Introductions',
    description: 'Introduce yourself cleanly when joining a new client call or partner team.',
    aiRoleTitle: 'Cross-Team Partner Lead',
    defaultDifficulty: 'Beginner',
    suggestedDurationMinutes: 5,
    recommendedTutorId: 'maya',
    learningObjective: 'Connect your role smoothly to the shared collaboration goal.',
    objectives: [
      'Confident polite greeting and role summary',
      'Clear relevance to meeting purpose',
      'Warm professional tone',
    ],
    aiBehavioralGuidance:
      'Act as a partner-team lead welcoming the learner to a kickoff call and asking what their team focuses on.',
  },
  {
    id: 'professional-explaining-problems',
    category: 'professional',
    title: 'Explaining Technical or Work Problems',
    description: 'Report an issue transparently without panic, focusing on impact and next options.',
    aiRoleTitle: 'Operations Lead / Supervisor',
    defaultDifficulty: 'Intermediate',
    suggestedDurationMinutes: 7,
    recommendedTutorId: 'alex',
    learningObjective: 'State what happened, current impact, and actionable mitigation clearly.',
    objectives: [
      'Objective non-defensive problem framing',
      'Logical cause-and-impact clarity',
      'Proposing next steps constructively',
    ],
    aiBehavioralGuidance:
      'Act as an operations supervisor hearing an issue report. Ask calm, practical questions about impact and options.',
  },
  {
    id: 'professional-negotiation',
    category: 'professional',
    title: 'Negotiation & Polite Disagreement',
    description: 'Disagree constructively with a coworker or manager and propose an alternative.',
    aiRoleTitle: 'Senior Colleague with a Different Proposal',
    defaultDifficulty: 'Advanced',
    suggestedDurationMinutes: 8,
    recommendedTutorId: 'alex',
    learningObjective: 'Soften disagreement diplomatically while articulating strong reasons.',
    objectives: [
      'Diplomatic disagreement framing',
      'Clear reasoning and alternative proposal',
      'Respectful listening and compromise',
    ],
    aiBehavioralGuidance:
      'Act as a thoughtful colleague defending another approach. Appreciate sound reasoning from the learner and engage constructively.',
  },

  // Travel communication
  {
    id: 'travel-airport',
    category: 'travel',
    title: 'Airport Check-In & Boarding Assistance',
    description: 'Check bags, ask about gate updates, or handle a delayed connection calmly.',
    aiRoleTitle: 'Airline Check-In Agent',
    defaultDifficulty: 'Beginner',
    suggestedDurationMinutes: 5,
    recommendedTutorId: 'anand',
    learningObjective: 'Understand travel instructions and request seating or baggage help clearly.',
    objectives: [
      'Clear baggage/ticket requests',
      'Confirming gate/boarding details',
      'Calm clarification when instructions sound fast',
    ],
    aiBehavioralGuidance:
      'Act as a friendly airline desk agent assisting the traveler through check-in or a simple schedule update.',
  },
  {
    id: 'travel-hotel-checkin',
    category: 'travel',
    title: 'Hotel Check-In & Room Requests',
    description: 'Confirm a booking, ask about Wi-Fi/breakfast, or request a quiet room or late checkout.',
    aiRoleTitle: 'Hotel Front-Desk Receptionist',
    defaultDifficulty: 'Beginner',
    suggestedDurationMinutes: 5,
    recommendedTutorId: 'maya',
    learningObjective: 'Confirm reservation details and make polite service requests.',
    objectives: [
      'Reservation confirmation clarity',
      'Polite service and facility questions',
      'Smooth resolution of a minor room need',
    ],
    aiBehavioralGuidance:
      'Act as a courteous hotel receptionist welcoming the guest and answering questions about amenities or requests.',
  },
  {
    id: 'travel-directions',
    category: 'travel',
    title: 'Asking & Clarifying Directions',
    description: 'Ask locals for landmarks, walking time, and repeat back directions to stay sure.',
    aiRoleTitle: 'Helpful Local Resident',
    defaultDifficulty: 'Beginner',
    suggestedDurationMinutes: 5,
    recommendedTutorId: 'sofia',
    learningObjective: 'Ask location questions clearly and paraphrase directions to verify.',
    objectives: [
      'Prepositions of place clarity',
      'Polite opening with strangers',
      'Confirming route details accurately',
    ],
    aiBehavioralGuidance:
      'Act as a kind local giving clear landmark directions and checking whether the route makes sense.',
  },
  {
    id: 'travel-public-transport',
    category: 'travel',
    title: 'Public Transportation & Ticketing',
    description: 'Ask about metro lines, transfers, ticket passes, and the right stop.',
    aiRoleTitle: 'Transit Station Helper',
    defaultDifficulty: 'Beginner',
    suggestedDurationMinutes: 5,
    recommendedTutorId: 'anand',
    learningObjective: 'Verify transit routes, transfers, and fare options quickly.',
    objectives: [
      'Concise destination questions',
      'Understanding platform/transfer turns',
      'Asking politely to slow down if needed',
    ],
    aiBehavioralGuidance:
      'Act as a metro/rail station assistant helping the learner pick the right line and stop.',
  },
  {
    id: 'travel-tourist-assistance',
    category: 'travel',
    title: 'Tourist Information & Recommendations',
    description: 'Ask about museum timings, local food spots, and safe travel recommendations.',
    aiRoleTitle: 'City Tourist Guide',
    defaultDifficulty: 'Intermediate',
    suggestedDurationMinutes: 6,
    recommendedTutorId: 'sofia',
    learningObjective: 'Discuss preferences, ask open questions, and compare suggested options.',
    objectives: [
      'Describing interests naturally',
      'Comparing timings and options',
      'Follow-up questions about local tips',
    ],
    aiBehavioralGuidance:
      'Act as an enthusiastic local tourist desk advisor tailoring recommendations to whatever the learner likes.',
  },
];

export const LEARNING_PATHWAYS = [
  {
    id: 'everyday_english',
    title: 'Everyday English Fluency',
    description: 'Build comfort in daily small talk, errands, phone calls, and natural phrasing.',
    targetLevelFit: 'Beginner',
    activities: [
      { id: 'act-day-intro', title: 'Warm Casual Chat Roleplay', moduleRoute: 'roleplay', targetId: 'everyday-talking-friends', kind: 'roleplay' },
      { id: 'act-day-bridge', title: 'Express a Daily Thought in English', moduleRoute: 'bridge', targetId: 'bridge', kind: 'bridge' },
      { id: 'act-day-grammar', title: 'Everyday Verbs & Questions', moduleRoute: 'grammar', targetId: 'verb_tense', kind: 'grammar' },
      { id: 'act-day-pron', title: 'Common Everyday Phrases Practice', moduleRoute: 'pronunciation', targetId: 'practical', kind: 'pronunciation' },
    ],
  },
  {
    id: 'career_interview',
    title: 'Career & Interview Communication',
    description: 'Prepare clearly for internships, HR rounds, self-introductions, and project walkthroughs.',
    targetLevelFit: 'Intermediate',
    activities: [
      { id: 'act-car-self', title: '60-Second Self-Introduction Roleplay', moduleRoute: 'roleplay', targetId: 'career-self-introduction', kind: 'roleplay' },
      { id: 'act-car-intern', title: 'Internship Interview Practice', moduleRoute: 'roleplay', targetId: 'career-internship-interview', kind: 'roleplay' },
      { id: 'act-car-project', title: 'Explaining Projects Clearly', moduleRoute: 'roleplay', targetId: 'career-explaining-projects', kind: 'roleplay' },
      { id: 'act-car-pron', title: 'Word Stress for Workplace Vocabulary', moduleRoute: 'pronunciation', targetId: 'stress', kind: 'pronunciation' },
    ],
  },
  {
    id: 'academic_comm',
    title: 'Academic Communication',
    description: 'Gain clarity for college vivas, seminar discussions, presentations, and faculty office hours.',
    targetLevelFit: 'Intermediate',
    activities: [
      { id: 'act-aca-viva', title: 'College Viva Oral Practice', moduleRoute: 'roleplay', targetId: 'academic-college-viva', kind: 'roleplay' },
      { id: 'act-aca-pres', title: 'Presentation & Q&A Practice', moduleRoute: 'roleplay', targetId: 'academic-presentation', kind: 'roleplay' },
      { id: 'act-aca-prof', title: 'Speaking with a Professor', moduleRoute: 'roleplay', targetId: 'academic-professor-conversation', kind: 'roleplay' },
      { id: 'act-aca-grammar', title: 'Complex Sentence Structure', moduleRoute: 'grammar', targetId: 'sentence_structure', kind: 'grammar' },
    ],
  },
  {
    id: 'grammar_focus',
    title: 'Grammar Improvement',
    description: 'Turn real conversation patterns and Mistake Memory observations into steady habits.',
    targetLevelFit: 'Intermediate',
    activities: [
      { id: 'act-grm-studio', title: 'Targeted Grammar Drills', moduleRoute: 'grammar', targetId: 'verb_tense', kind: 'grammar' },
      { id: 'act-grm-mistakes', title: 'Review Mistake Memory Concepts', moduleRoute: 'mistakes', targetId: 'mistakes', kind: 'mistakes' },
      { id: 'act-grm-live', title: 'Apply in Casual Live Conversation', moduleRoute: 'live', targetId: 'live', kind: 'live' },
    ],
  },
  {
    id: 'vocabulary_growth',
    title: 'Vocabulary Development',
    description: 'Collect useful words from conversations and Language Bridge and retain them with spaced review.',
    targetLevelFit: 'Intermediate',
    activities: [
      { id: 'act-voc-vault', title: 'Review Saved Vocabulary Cards', moduleRoute: 'vocabulary', targetId: 'vocabulary', kind: 'vocabulary' },
      { id: 'act-voc-bridge', title: 'Convert Native Ideas into New Phrases', moduleRoute: 'bridge', targetId: 'bridge', kind: 'bridge' },
      { id: 'act-voc-pron', title: 'Speak Saved Expressions Aloud', moduleRoute: 'pronunciation', targetId: 'vocabulary_vault', kind: 'pronunciation' },
    ],
  },
  {
    id: 'speaking_fluency',
    title: 'Spontaneous Speaking Practice',
    description: 'Reduce translation hesitation through relaxed conversation, Bridge speaking, and clarity drills.',
    targetLevelFit: 'Beginner',
    activities: [
      { id: 'act-spk-phone', title: 'Phone & Clarification Roleplay', moduleRoute: 'roleplay', targetId: 'everyday-telephone', kind: 'roleplay' },
      { id: 'act-spk-live', title: '5-Minute Open Chat Session', moduleRoute: 'live', targetId: 'live', kind: 'live' },
      { id: 'act-spk-pron', title: 'Syllable & Rhythm Practice', moduleRoute: 'pronunciation', targetId: 'syllable', kind: 'pronunciation' },
    ],
  },
  {
    id: 'professional_comm',
    title: 'Professional Communication',
    description: 'Run crisp standup updates, client conversations, and diplomatic negotiation turns.',
    targetLevelFit: 'Advanced',
    activities: [
      { id: 'act-pro-standup', title: 'Project Update Roleplay', moduleRoute: 'roleplay', targetId: 'professional-project-updates', kind: 'roleplay' },
      { id: 'act-pro-client', title: 'Client Discussion Practice', moduleRoute: 'roleplay', targetId: 'professional-client-discussions', kind: 'roleplay' },
      { id: 'act-pro-neg', title: 'Negotiation & Polite Disagreement', moduleRoute: 'roleplay', targetId: 'professional-negotiation', kind: 'roleplay' },
    ],
  },
];

export function getRoleplayScenarioById(id, customScenarios = []) {
  return (
    ROLEPLAY_SCENARIOS.find((s) => s.id === id) ||
    (Array.isArray(customScenarios) ? customScenarios.find((s) => s.id === id) : null) ||
    null
  );
}

export function getDifficultyConfig(difficultyId) {
  return DIFFICULTY_LEVELS.find((d) => d.id === difficultyId) || DIFFICULTY_LEVELS[1];
}

export function getPathwayById(pathwayId) {
  return LEARNING_PATHWAYS.find((p) => p.id === pathwayId) || null;
}

/**
 * Validate and sanitize user-submitted custom roleplay scenarios before using them
 * in Gemini Live system prompts or persistence.
 */
export function validateCustomRoleplayScenario(raw) {
  const input = raw && typeof raw === 'object' ? raw : {};
  const situationDescription = cleanRoleplayText(input.situationDescription || input.description || '', 420);

  if (situationDescription.length < 12) {
    return {
      valid: false,
      error: 'Please describe the situation in a bit more detail (at least a short sentence).',
    };
  }

  // Reject pure punctuation / repeated single-character noise
  const alphaTokens = situationDescription.match(/[\p{L}]{2,}/gu) || [];
  if (alphaTokens.length < 3) {
    return {
      valid: false,
      error: 'Please include at least a few real words describing who you are talking to and why.',
    };
  }

  const title = cleanRoleplayText(input.title || '', 80) || situationDescription.slice(0, 60);
  const aiRoleTitle = cleanRoleplayText(input.aiRoleTitle || input.partnerRole || '', 80) || 'Communication Partner';
  const learningObjective =
    cleanRoleplayText(input.learningObjective || '', 180) ||
    'Communicate your key points clearly and respond naturally to follow-up questions.';
  const difficulty = DIFFICULTY_LEVELS.some((d) => d.id === input.difficulty)
    ? input.difficulty
    : 'Intermediate';
  const objectives = Array.isArray(input.objectives)
    ? input.objectives.map((o) => cleanRoleplayText(o, 120)).filter(Boolean).slice(0, 5)
    : [];

  return {
    valid: true,
    scenario: {
      id: cleanRoleplayText(input.id || `custom-${Date.now()}`, 64),
      category: 'custom',
      isCustom: true,
      title,
      description: situationDescription,
      aiRoleTitle,
      defaultDifficulty: difficulty,
      suggestedDurationMinutes: Math.max(
        3,
        Math.min(20, Number(input.suggestedDurationMinutes) || 7)
      ),
      recommendedTutorId: cleanRoleplayText(input.recommendedTutorId || 'maya', 24),
      learningObjective,
      objectives:
        objectives.length > 0
          ? objectives
          : [
              'Relevance and clarity of responses',
              'Handling natural follow-up questions',
              'Polite, context-appropriate vocabulary',
            ],
      aiBehavioralGuidance:
        cleanRoleplayText(input.aiBehavioralGuidance || '', 300) ||
        `Adopt the role of ${aiRoleTitle} in this situation cleanly. Respond naturally to the learner’s actual words without fixed scripts.`,
    },
  };
}

/**
 * Sanitize optional runtime roleplay payload sent to LiveSessionBridge / backend analyzer.
 */
export function sanitizeRoleplayContext(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const title = cleanRoleplayText(raw.title || '', 100);
  const aiRoleTitle = cleanRoleplayText(raw.aiRoleTitle || raw.aiRole || '', 90);
  if (!title || !aiRoleTitle) return null;

  const difficulty = DIFFICULTY_LEVELS.some((d) => d.id === raw.difficulty)
    ? raw.difficulty
    : 'Intermediate';

  const objectives = Array.isArray(raw.objectives)
    ? raw.objectives.map((o) => cleanRoleplayText(o, 120)).filter(Boolean).slice(0, 5)
    : [];

  return {
    scenarioId: cleanRoleplayText(raw.scenarioId || raw.id || 'custom-roleplay', 80),
    category: cleanRoleplayText(raw.category || 'everyday', 40),
    title,
    aiRoleTitle,
    difficulty,
    suggestedDurationMinutes: Math.max(3, Math.min(25, Number(raw.suggestedDurationMinutes) || 7)),
    learningObjective: cleanRoleplayText(raw.learningObjective || '', 200),
    objectives,
    aiBehavioralGuidance: cleanRoleplayText(raw.aiBehavioralGuidance || '', 320),
    customScenarioDescription: cleanRoleplayText(raw.customScenarioDescription || raw.description || '', 360),
    isCustom: Boolean(raw.isCustom),
  };
}

/**
 * Evaluate whether enough evidence exists to suggest an adaptive difficulty change.
 * Never infers proficiency from 1 conversation; never overrides user choice silently.
 */
export function evaluateDifficultyRecommendation({
  currentDifficulty = 'Intermediate',
  roleplaySessions = [],
  exerciseAttempts = [],
  mistakes = [],
} = {}) {
  const completedRoleplays = (Array.isArray(roleplaySessions) ? roleplaySessions : []).filter(
    (s) => s.durationSeconds >= 45
  );
  const recentAttempts = Array.isArray(exerciseAttempts) ? exerciseAttempts : [];
  const stabilizedCount = (Array.isArray(mistakes) ? mistakes : []).filter(
    (m) => m.status === 'stabilized'
  ).length;
  const persistentCount = (Array.isArray(mistakes) ? mistakes : []).filter(
    (m) => m.status === 'persistent'
  ).length;

  const hasSufficientEvidence = completedRoleplays.length >= 3 || recentAttempts.length >= 6;
  if (!hasSufficientEvidence) {
    return {
      sufficientEvidence: false,
      recommendedDifficulty: currentDifficulty,
      reason:
        'Complete at least 3 roleplay sessions or 6 practice exercises before ENE suggests any difficulty shift.',
      evidenceSummary: `${completedRoleplays.length} roleplay session(s), ${recentAttempts.length} grammar exercise attempt(s)`,
    };
  }

  const accuracy =
    recentAttempts.length > 0
      ? recentAttempts.filter((a) => a.correct).length / recentAttempts.length
      : null;

  if (
    currentDifficulty === 'Beginner' &&
    ((accuracy !== null && accuracy >= 0.8 && recentAttempts.length >= 6) ||
      (completedRoleplays.length >= 3 && persistentCount === 0))
  ) {
    return {
      sufficientEvidence: true,
      recommendedDifficulty: 'Intermediate',
      reason:
        'Recent practice shows steady accuracy across multiple exercises or roleplays. You may enjoy trying Intermediate scenarios whenever you feel ready.',
      evidenceSummary: `${completedRoleplays.length} roleplay(s), ${recentAttempts.length} exercise(s)`,
    };
  }

  if (
    currentDifficulty === 'Intermediate' &&
    accuracy !== null &&
    accuracy >= 0.85 &&
    completedRoleplays.length >= 3 &&
    stabilizedCount >= 1
  ) {
    return {
      sufficientEvidence: true,
      recommendedDifficulty: 'Advanced',
      reason:
        'Consistent accuracy across completed roleplays and stabilized grammar concepts suggests you could explore Advanced reasoning scenarios.',
      evidenceSummary: `${completedRoleplays.length} roleplay(s), ${stabilizedCount} stabilized concept(s)`,
    };
  }

  if (
    (currentDifficulty === 'Advanced' || currentDifficulty === 'Intermediate') &&
    accuracy !== null &&
    accuracy <= 0.45 &&
    persistentCount >= 2
  ) {
    const stepDown = currentDifficulty === 'Advanced' ? 'Intermediate' : 'Beginner';
    return {
      sufficientEvidence: true,
      recommendedDifficulty: stepDown,
      reason:
        `A gentler pace (${stepDown}) could make conversation feel calmer while you reinforce ${persistentCount} recurring grammar concepts.`,
      evidenceSummary: `${recentAttempts.length} exercise(s), ${persistentCount} recurring mistake pattern(s)`,
    };
  }

  return {
    sufficientEvidence: true,
    recommendedDifficulty: currentDifficulty,
    reason: `Your current ${currentDifficulty} difficulty fits your observed practice activity cleanly.`,
    evidenceSummary: `${completedRoleplays.length} roleplay(s), ${recentAttempts.length} exercise(s)`,
  };
}

/**
 * Deterministic, consent-aware adaptive daily recommendation generator combining
 * profile, Phase E2/E3 learning memory, Phase E4 practice signals, and Phase E5 pathways/roleplays.
 */
export function buildAdaptiveRecommendations({
  profile = {},
  sessions = [],
  learningMemory = {},
  practiceMemory = {},
  adaptiveMemory = {},
  nowMs = Date.now(),
} = {}) {
  const dismissed = new Set([
    ...(Array.isArray(learningMemory?.dismissedRecommendationIds)
      ? learningMemory.dismissedRecommendationIds
      : []),
    ...(Array.isArray(adaptiveMemory?.dismissedRecommendationIds)
      ? adaptiveMemory.dismissedRecommendationIds
      : []),
  ]);

  const recs = [];
  const mistakes = Array.isArray(learningMemory?.mistakes) ? learningMemory.mistakes : [];
  const vocabulary = Array.isArray(learningMemory?.vocabulary) ? learningMemory.vocabulary : [];
  const roleplaySessions = Array.isArray(adaptiveMemory?.roleplaySessions)
    ? adaptiveMemory.roleplaySessions
    : [];
  const completedActivityIds = new Set(
    Array.isArray(adaptiveMemory?.completedActivityIds) ? adaptiveMemory.completedActivityIds : []
  );
  const mismatches = Array.isArray(practiceMemory?.recognitionMismatches)
    ? practiceMemory.recognitionMismatches
    : [];

  const hasPersonalHistory =
    sessions.length > 0 ||
    mistakes.length > 0 ||
    vocabulary.length > 0 ||
    roleplaySessions.length > 0 ||
    mismatches.length > 0;

  // 1. Unfinished learning activity from active pathway
  const activePathway = getPathwayById(adaptiveMemory?.selectedPathwayId);
  if (activePathway) {
    const nextAct = activePathway.activities.find((a) => !completedActivityIds.has(a.id));
    if (nextAct && !dismissed.has(`rec-path-${nextAct.id}`)) {
      recs.push({
        id: `rec-path-${nextAct.id}`,
        slot: 'unfinished_activity',
        type: nextAct.kind,
        targetId: nextAct.targetId,
        route: nextAct.moduleRoute,
        title: `Continue: ${nextAct.title}`,
        reason: `Next uncompleted step in your "${activePathway.title}" pathway.`,
        isPersonalized: true,
      });
    }
  }

  // 2. Grammar topic to review
  const urgentMistake = mistakes
    .filter((m) => m.status !== 'stabilized')
    .sort((a, b) => b.occurrenceCount - a.occurrenceCount)[0];
  if (urgentMistake && !dismissed.has(`rec-e5-grammar-${urgentMistake.conceptKey}`)) {
    recs.push({
      id: `rec-e5-grammar-${urgentMistake.conceptKey}`,
      slot: 'grammar',
      type: 'grammar',
      targetId: urgentMistake.topicId || 'verb_tense',
      route: 'grammar',
      title: `Grammar Review: ${urgentMistake.grammarConcept}`,
      reason: `Observed ${urgentMistake.occurrenceCount} time(s) in your saved conversation feedback.`,
      isPersonalized: true,
    });
  }

  // 3. Vocabulary due for revision
  const dueVocab = vocabulary.filter((v) => {
    const nextMs = v?.nextReviewAt ? Date.parse(v.nextReviewAt) : 0;
    return !nextMs || nextMs <= nowMs || v?.learningStatus === 'new';
  });
  if (dueVocab.length > 0 && !dismissed.has('rec-e5-vocab')) {
    recs.push({
      id: 'rec-e5-vocab',
      slot: 'vocabulary',
      type: 'vocabulary',
      targetId: dueVocab[0].id || 'vocabulary',
      route: 'vocabulary',
      title: `Revise ${dueVocab.length} Saved Expression${dueVocab.length === 1 ? '' : 's'}`,
      reason: `Due now in Vocabulary Vault (${dueVocab.slice(0, 2).map((d) => d.wordOrExpression).join(', ')}).`,
      isPersonalized: true,
    });
  }

  // 4. Speaking / pronunciation activity
  if (mismatches.length > 0 && !dismissed.has('rec-e5-pron')) {
    recs.push({
      id: 'rec-e5-pron',
      slot: 'speaking',
      type: 'pronunciation',
      targetId: 'recent_mismatches',
      route: 'pronunciation',
      title: `Speak Focus Word: "${mismatches[0].word}"`,
      reason: `Surfaced from ${mismatches[0].count} recent speech recognition mismatch observation(s).`,
      isPersonalized: true,
    });
  }

  // 5. Recommended roleplay matched to learner goal or past gap
  const goal = String(profile?.learningGoal || '').toLowerCase();
  const practicedIds = new Set(roleplaySessions.map((r) => r.scenarioId));
  let chosenScenario =
    ROLEPLAY_SCENARIOS.find((s) => {
      if (practicedIds.has(s.id)) return false;
      if (goal.includes('interview') || goal.includes('job') || goal.includes('career')) {
        return s.category === 'career';
      }
      if (goal.includes('college') || goal.includes('academic') || goal.includes('present')) {
        return s.category === 'academic';
      }
      if (goal.includes('travel')) {
        return s.category === 'travel';
      }
      if (goal.includes('work') || goal.includes('professional')) {
        return s.category === 'professional';
      }
      return s.category === 'everyday';
    }) || ROLEPLAY_SCENARIOS[0];

  if (chosenScenario && !dismissed.has(`rec-e5-rp-${chosenScenario.id}`)) {
    recs.push({
      id: `rec-e5-rp-${chosenScenario.id}`,
      slot: 'roleplay',
      type: 'roleplay',
      targetId: chosenScenario.id,
      route: 'roleplay',
      title: `Roleplay: ${chosenScenario.title}`,
      reason: hasPersonalHistory
        ? `Selected for your goal ("${profile?.learningGoal || 'Everyday fluency'}") — not yet practiced.`
        : `Starter roleplay suggestion based on your stated goal ("${profile?.learningGoal || 'Everyday fluency'}") — no session history recorded yet.`,
      isPersonalized: hasPersonalHistory,
    });
  }

  // Fill clear general starter slots for brand-new learners without pretending they are personalized
  if (!hasPersonalHistory) {
    const level = profile?.englishLevel || 'Intermediate';
    if (!dismissed.has('rec-e5-starter-grammar')) {
      recs.push({
        id: 'rec-e5-starter-grammar',
        slot: 'grammar',
        type: 'grammar',
        targetId: level === 'Beginner' ? 'verb_tense' : 'prepositions',
        route: 'grammar',
        title: level === 'Beginner' ? 'Everyday Past & Present Verbs' : 'Natural Prepositions & Flow',
        reason: `General ${level} starter suggestion — personal observations will appear once you practice.`,
        isPersonalized: false,
      });
    }
    if (!dismissed.has('rec-e5-starter-speaking')) {
      recs.push({
        id: 'rec-e5-starter-speaking',
        slot: 'speaking',
        type: 'bridge',
        targetId: 'bridge',
        route: 'bridge',
        title: `Express a Thought via ${profile?.nativeLanguage || 'Native'} Bridge`,
        reason: 'General starter activity to turn everyday native thoughts into spoken English.',
        isPersonalized: false,
      });
    }
  }

  return recs.slice(0, 5);
}
