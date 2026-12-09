// Speaking tasks for the Spoken Delivery Scoring Rules.
//
// READY     — five finished tasks, taken from the doc's worked cases. They show up in Talk mode.
// TEMPLATES — a starting setup for each of the 23 Level 1 LOs (the doc's "Level 1 LO checklists").
//             The setup screen (setup.html) loads one, and the question setter adds the scenario,
//             the prompt line and the accepted phrases.
//
// How to write an accepted phrase (the scorer looks for these words, together and in order):
//   sorry                    the word
//   (could|would) you        either word
//   repeat * deadline        up to four other words in between
//   # rupees                 a number ("forty five rupees", "45 rupees")
//   ^what                    only at the start of a sentence
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Tasks = factory();
})(this, function () {

  const READY = [
    {
      id: 'basics-repeat-01', lo: 'ask-repeat', version: 1,
      title: 'Ask for an instruction to be repeated',
      scenario: 'Your manager gives you a quick instruction on the phone. You missed the part about the deadline.',
      listener: 'Your manager',
      prompts: [{ line: 'Send the revised budget to finance by Thursday noon, copy Ravi, and keep it under two pages.', fast: true }],
      directness: 'neutral', firmness: 'none',
      moves: [
        { id: 'M1', name: 'Get attention politely', did: 'got attention politely', marks: 1, accept: ['sorry', 'excuse me', 'pardon'],
          add: 'Start with “Sorry” or “Excuse me” to get attention politely.' },
        { id: 'M2', name: 'Use a polite request form', did: 'asked in a polite form', marks: 1, accept: ['(could|would|can|will) you', 'would you mind', 'may i', 'please'],
          add: 'Ask with a polite form such as “Could you…?”' },
        { id: 'M3', name: 'Name the part to repeat', did: 'named the part to repeat', marks: 1, accept: ['deadline', 'last part', 'the part about', '(by|until) when', 'due date', '(first|second|middle) part'],
          partly: ['repeat', 'say (that|it) again', 'once more', 'again'],
          add: 'Say which part you need again, for example “the part about the deadline”.', more: 'Say which part you need again, for example “the part about the deadline”.' }
      ],
      contours: [{ moves: ['M2', 'M3'], expect: 'rise', name: 'your request' }],
      keyWords: ['deadline'],
      notAllowed: [{ phrase: 'repeat it', why: 'it sounds like an order' }, { phrase: 'you spoke too fast', why: 'it blames the speaker' }],
      length: { min: 3, max: 20 },
      model: 'Sorry, could you repeat the part about the deadline, please?'
    },
    {
      id: 'neg-opening-position-01', lo: 'opening-position', version: 1,
      title: 'State your opening price firmly',
      scenario: 'You sell workbooks for PrintWell. Open the negotiation at ₹45 per copy for 5,000 copies. You can be flexible on delivery dates.',
      listener: 'A buyer; say your price directly',
      prompts: [{ line: 'So, what price are you thinking for the order?' }],
      directness: 'direct', firmness: 'firm',
      moves: [
        { id: 'M1', name: 'State the position with the exact figure', did: 'gave an exact price', marks: 1, firm: true,
          accept: ['# rupees', 'rupees #', '# per (copy|book|piece)', '# a copy', '# each', 'price is #'], partly: ['price', 'rate', 'per copy'],
          add: 'Say your exact price: “Our price is forty-five rupees per copy.”', more: 'Give the exact figure: “forty-five rupees per copy”.' },
        { id: 'M2', name: 'Give a reason', did: 'gave a reason', marks: 1,
          accept: ['because', 'since', '(cost|costs|prices|price) * (gone up|risen|increased|rising|higher|up)', 'due to', 'quality', 'that (covers|includes|reflects)', 'given the', '(paper|printing|material|transport) (cost|costs)'],
          add: 'Give one reason for your price, for example “Paper costs have gone up this year.”' },
        { id: 'M3', name: 'Leave room to move', did: 'left room to move', marks: 1,
          accept: ['open to', 'flexible', 'flexibility', 'room to', '(can|could|happy to|willing to|ready to) (discuss|talk about|adjust|work on|look at|negotiate)', 'negotiable', 'work with you'],
          add: 'Leave room to move, for example “We’re open to discussing delivery dates.”' }
      ],
      contours: [{ moves: ['M1'], expect: 'fall', name: 'your price' }],
      keyWords: [['forty five', '45']],
      notAllowed: [],
      length: { min: 5, max: 30 },
      model: 'Our price is forty-five rupees per copy. Paper costs have gone up this year. We’re open to discussing delivery dates.'
    },
    {
      id: 'listen-validate-01', lo: 'validate-first', version: 1,
      title: 'Validate before you offer a solution',
      scenario: 'A colleague tells you about a hard week. Show you understand how they feel before you suggest anything.',
      listener: 'A tired colleague; be gentle',
      prompts: [{ line: 'I’ve stayed late every day this week and nobody even noticed. I’m exhausted.' }],
      directness: 'indirect', firmness: 'none',
      moves: [
        { id: 'M1', name: 'Validate the feeling', did: 'validated the feeling first', marks: 1, before: ['M3'], recited: true,
          accept: ['that (sounds|must be|must have been|is|seems) * (exhausting|tiring|hard|tough|frustrating|difficult|draining|rough|stressful|upsetting|unfair)', 'i am sorry (to hear|you|that)', 'i can (see|imagine|understand) (why|how|that)', 'you must be', 'no wonder'],
          add: 'Start by naming the feeling: “That sounds really exhausting.”' },
        { id: 'M2', name: 'Name what was hard', did: 'named what was hard', marks: 1,
          accept: ['(staying|stayed|working|worked|stay|work) late', '(no one|anyone|nobody|anybody) * (noticing|noticed|notice|noticing)', 'every day', 'without * (noticing|thanks|recognition|credit)', 'all week', '(long|extra) hours'],
          add: 'Say what was hard: staying late every day, and nobody noticing.' },
        { id: 'M3', name: 'Offer a view or next step', did: 'offered a next step', marks: 1,
          accept: ['(maybe|perhaps) (we|you|i) (could|can|should|might)', '(we|you) (could|might)', 'what if', 'how about', 'why do not (we|you)', 'let us', 'i (think|suggest)', 'would it help', 'shall we', 'talk to', 'have you (thought|considered|tried)', 'i can (help|speak|talk)', 'do you want (me|to)'],
          add: 'End with a gentle next step: “Maybe we could talk to Priya about sharing the load?”' }
      ],
      contours: [], keyWords: [],
      notAllowed: [{ phrase: 'i understand but', why: 'it cancels the validation' }, { phrase: 'you should not feel', why: 'it dismisses the feeling' }],
      length: { min: 8, max: 40 },
      model: 'That sounds really exhausting. Staying late every day without anyone noticing must be so frustrating. Maybe we could talk to Priya about sharing the load?'
    },
    {
      id: 'deleg-pushback-01', lo: 'pushback', version: 1,
      title: 'Respond to pushback',
      scenario: 'You asked a team member to write the client report this week. They push back. Find the real cause and agree a next step.',
      listener: 'A team member who feels overloaded',
      prompts: [{ line: 'I can’t take on the client report this week. You keep giving me last-minute work.' }],
      directness: 'neutral', firmness: 'none', heat: true,
      moves: [
        { id: 'M1', name: 'Acknowledge the objection', did: 'acknowledged the objection', marks: 1,
          accept: ['i hear you', 'you are right', 'i understand (that|why|how|your)', 'that is (fair|a fair point|understandable)', 'fair point', 'i (see|get) (why|that|your)', 'i appreciate', 'thank you for (telling|saying|raising|being)', 'i am sorry'],
          partly: ['i know', 'i understand', 'okay'],
          add: 'Start by acknowledging them: “I hear you.”', more: 'Acknowledge what they said, not only that they are busy: “I hear you, and you’re right.”' },
        { id: 'M2', name: 'Name the real cause (late notice)', did: 'named the real cause', marks: 1,
          accept: ['(came|come|comes|coming) in late', 'last minute', '(late|short) notice', 'not enough (time|notice)', 'too late', 'at the last (moment|minute)'],
          add: 'Name the real cause: the work came in late.' },
        { id: 'M3', name: 'Respond to that cause', did: 'responded to the cause', marks: 1,
          accept: ['from now on', 'in future', 'next time', 'going forward', 'in advance', 'more notice', 'i will (flag|tell|give|let|share|send|plan|inform) * (earlier|by|before|sooner|ahead)', '(move|push|shift|reschedule) * (review|deadline|work|task|meeting)', 'so you have (time|more time|enough time)', 'extend'],
          add: 'Fix the cause: say how you will give more notice or make time.' },
        { id: 'M4', name: 'Agree a next step', did: 'agreed a next step', marks: 1,
          accept: ['can we agree', 'does that (work|sound|help)', 'would that (work|help)', 'is that (okay|ok|fine|alright)', 'how does that sound', 'shall we', 'let us (agree|do|try|start|meet|talk)', 'what do you think', 'are you (okay|ok|comfortable|happy) with'],
          add: 'End by agreeing a next step: “Can we agree on that?”' }
      ],
      contours: [], keyWords: [],
      notAllowed: [{ phrase: 'just do it', why: 'it sounds like an order' }],
      length: { min: 10, max: 45 },
      model: 'I hear you, and you’re right that this came in late. Let’s move your Friday review to next week so you have time, and from now on I’ll flag client reports by Monday. Can we agree on that?'
    },
    {
      id: 'cc-directness-01', lo: 'adjust-directness', version: 1,
      title: 'Make a request to an indirect listener',
      scenario: 'Your senior colleague prefers indirect, gentle requests. Ask them to review your slides before Thursday.',
      listener: 'A senior colleague who prefers indirect requests',
      prompts: [{ line: 'Hello! You wanted to ask me something?' }],
      directness: 'indirect', firmness: 'none',
      moves: [
        { id: 'M1', name: 'Make the request', did: 'made the request', marks: 1,
          accept: ['(look at|review|check|go through|see|read|look over) * slides'], partly: ['slides', 'presentation'],
          add: 'Ask them to look at your slides.' },
        { id: 'M2', name: 'Give the deadline or reason', did: 'gave the deadline or reason', marks: 1,
          accept: ['(before|by|on|until) (thursday|friday)', 'client meeting', 'meeting is', 'because', 'so that'],
          add: 'Say when you need it, or why: “before Thursday”.' },
        { id: 'M3', name: 'Give them room', did: 'gave them room to say no', marks: 1,
          accept: ['no worries', 'no problem if', 'if you (are|have) * (busy|time)', 'if it is * (busy|possible|convenient)', 'if not', 'whenever you', 'no (rush|pressure)', 'only if', 'if you can not', 'feel free'],
          add: 'Give them room to say no: “No worries if it’s a busy week.”' }
      ],
      contours: [{ moves: ['M1'], expect: 'rise', name: 'your request' }],
      keyWords: [], notAllowed: [],
      length: { min: 5, max: 30 },
      model: 'I was wondering if you might have time to look at my slides before Thursday? The client meeting is on Friday, so your view would really help. No worries if it’s a busy week.'
    }
  ];

  // A row of the LO checklist: [name, what the learner did (for praise), example accepted phrases, extra settings]
  const mv = (rows) => rows.map((r, i) => Object.assign({ id: 'M' + (i + 1), name: r[0], did: r[1], marks: 1, accept: r[2] || [] }, r[3] || {}));
  const T = (lo, module, title, delivery, o) => Object.assign({ lo, module, title, delivery, directness: 'neutral', firmness: 'none', contours: [], keyWords: [], notAllowed: [], prompts: 1, length: { min: 15, max: 60 } }, o, { moves: mv(o.moves) });

  const TEMPLATES = [
    // ----- Basics and team tasks -----
    T('introduce-yourself', 'Basics', 'Introduce yourself to someone new', 'Friendly greeting; clear, falling tone on your name', {
      moves: [['Greet them', 'greeted them', ['hello', 'hi', 'good (morning|afternoon|evening)', 'nice to meet you']],
        ['Say your name', 'said your name', ['my name is', 'i am', 'this is']],
        ['Say your role', 'said your role', ['i (work|study|teach|joined|handle|lead|manage)', 'i am (a|an|the)', 'my role']],
        ['Add one extra detail', 'added a detail about yourself', []]],
      contours: [{ moves: ['M2'], expect: 'fall', name: 'your name' }], voiceNote: 'Fall on your name; pitch variety (sounds friendly)' }),
    T('ask-repeat', 'Basics', 'Ask politely for an instruction to be repeated', 'Polite request; question rise; no abrupt “What?”', {
      moves: [['Get attention politely', 'got attention politely', ['sorry', 'excuse me', 'pardon']],
        ['Use a polite request form', 'asked in a polite form', ['(could|would|can|will) you', 'would you mind', 'may i', 'please']],
        ['Name the part to repeat', 'named the part to repeat', ['last part', 'the part about'], { partly: ['repeat', 'say (that|it) again', 'again'] }]],
      contours: [{ moves: ['M2', 'M3'], expect: 'rise', name: 'your request' }],
      notAllowed: [{ phrase: 'repeat it', why: 'it sounds like an order' }, { phrase: 'you spoke too fast', why: 'it blames the speaker' }],
      voiceNote: 'Rise or fall-rise on the request; stress on the part named (add it under key words)' }),
    T('explain-back', 'Team tasks', 'Check understanding by asking them to explain it back', 'Supportive, not testing or patronising', {
      moves: [['Frame it as checking your own clarity', 'framed it as checking your own clarity', ['make sure i (explained|was clear|said)', 'i may not have (explained|been clear)', 'check (that )?i (explained|was clear)']],
        ['Ask them to say it in their own words', 'asked them to say it in their own words', ['in your own words', '(could|can|would) you (tell|explain|walk|share|say|run) * (back|how you|what you)', 'how (you would|would you|you will)', 'your understanding']],
        ['Offer help', 'offered help', ['(happy|glad) to (help|explain|clarify|go over)', 'i can (help|explain|go over|clarify)', 'let me know if', 'any (questions|doubts)']]],
      contours: [{ moves: ['M2'], expect: 'rise', name: 'your request' }], keyWords: [{ word: 'you', stress: false }],
      notAllowed: [{ phrase: 'do you understand', why: 'it sounds like a test' }, { phrase: 'did you get it', why: 'it sounds like a test' }, { phrase: 'tell me what i said', why: 'it sounds like a test' }],
      voiceNote: 'Rise on the request; no stress on “you”' }),

    // ----- Research -----
    T('defend-claim', 'Research', 'Defend a claim under sceptical questioning', 'Calm and steady; concede without sounding defeated', {
      directness: 'direct', firmness: 'firm', heat: true, prompts: 3,
      moves: [['Acknowledge the question', 'acknowledged the question', ['(good|fair|important|valid|great) (question|point)', 'thank you for', 'i (see|understand|take) (your|the|that) (point|concern|question)', 'you are right to ask']],
        ['Concede one genuine limitation', 'conceded a real limitation', ['you are right that', 'it is true that', 'i (agree|accept|admit|concede)', 'one (limitation|limit|weakness)', 'we (did not|could not|have not)', 'is a (limitation|fair point)']],
        ['Restate the core claim', 'restated your core claim', ['(our|my|the) (main|core|key) (claim|finding|result|point)', 'still (shows|show|holds|stands|suggests)'], { firm: true }],
        ['Give evidence', 'gave evidence', ['(data|results|study|studies|survey|numbers|evidence|research) (show|shows|showed|suggest|suggests)', '# (percent|out of)', 'for example', 'we (found|measured|tested|saw)']]],
      contours: [{ moves: ['M3'], expect: 'fall', name: 'your core claim' }],
      notAllowed: [{ phrase: 'that is irrelevant', why: 'it sounds dismissive' }],
      voiceNote: 'Fall on the core claim; rising-heat check. Three prompts in a row; the task score is their average' }),
    T('hostile-question', 'Research', 'Respond to a hostile question by restating it first', 'Calm, neutral restatement; no defensive tone', {
      firmness: 'firm', heat: true,
      moves: [['Restate the question accurately', 'restated the question first', ['you are asking (whether|if|why|how|about)', 'your (question|concern|point) is', '(so|if) i (understand|hear) you (correctly|right)', 'the question is'], { before: ['M2'] }],
        ['Answer its strongest form', 'answered the question directly', ['the (short|honest|direct) answer is', 'here is (why|how|what)'], { firm: true }],
        ['Check the answer landed', 'checked your answer landed', ['does that (answer|address|help|make sense)', '(have|did) i (answered|answer|addressed)', 'is that (clear|what you)', 'happy to (go|say|explain) (deeper|more|further)']]],
      contours: [{ moves: ['M1'], expect: 'rise', name: 'your restatement' }],
      notAllowed: [{ phrase: 'silly question', why: 'it sounds dismissive' }],
      voiceNote: 'Fall-rise on the restatement; rising-heat check' }),
    T('present-findings', 'Research', 'Present findings to a mixed audience', 'Pace, pauses before key points, stress on key terms', {
      firmness: 'firm', pace: { min: 110, max: 150 }, praisePause: { before: 'M4', seconds: 0.5 },
      moves: [['State the finding plainly', 'stated the finding plainly', ['we found', '(our|the) (finding|result|data|study) (is|shows|show|showed)', 'the (main|key) (finding|result)'], { firm: true }],
        ['Explain one technical term', 'explained a technical term', ['(which|this|that) means', 'in (simple|plain|other) (words|terms)', 'is (a|the) (way|measure|method|kind|type)']],
        ['Say why it matters', 'said why it matters', ['this matters because', '(why|so) (this|it) (matters|is important)', '(so|which means) (we|you) can', 'the (impact|benefit)']],
        ['Signpost the key point', 'signposted the key point', ['the key point is', 'the main (point|thing|takeaway)', 'most importantly', 'to sum up']]],
      contours: [{ moves: ['M1'], expect: 'fall', name: 'your finding' }],
      voiceNote: 'Pace 110–150; a pause of 0.5 s before the key point is praised; stress on the key terms you add; fall on the finding' }),
    T('debate', 'Research', 'Debate a contested claim, open to new evidence', 'Firm on the position, open in tone', {
      directness: 'direct', firmness: 'firm', heat: true, prompts: 2,
      moves: [['State a position with a reason', 'stated your position with a reason', ['i (believe|would argue|maintain) * because', 'my (position|view) is'], { firm: true }],
        ['Answer the peer’s point', 'answered their point', ['(you|your) (point|said|mentioned|argue|argument)', 'that is (true|fair|a fair point)', 'i (take|see|hear) your point', 'on your point']],
        ['Say what evidence would change your view', 'said what would change your view', ['(would|could) change my (mind|view)', 'if (you|someone|the data|the evidence|a study) (can|could|show|shows|showed)', 'i would reconsider', 'i (would be|am) (open|willing) to']]],
      contours: [{ moves: ['M1'], expect: 'fall', name: 'your position' }],
      notAllowed: [{ phrase: 'that is nonsense', why: 'it sounds dismissive' }],
      voiceNote: 'Fall on the position; rising-heat check. Two prompts in a row; the task score is their average' }),

    // ----- Negotiation -----
    T('rapport', 'Negotiation', 'Open by building rapport', 'Warm, unhurried opening', {
      minPitchRange: 4, pace: { min: 110, max: 160 },
      moves: [['Give a warm greeting', 'gave a warm greeting', ['(good|lovely|great|nice) to (see|meet) you', 'good (morning|afternoon|evening)', 'hello', 'welcome', 'thank you for (coming|meeting|making|joining)'], { before: ['M2', 'M3'] }],
        ['Make a personal connection or small talk', 'made a personal connection', ['how (was|is|are|have) (your|the|you)', 'i (hope|heard|hear|remember)', '(your|the) (trip|flight|journey|weekend|family|team|city|weather)', 'last time'], { before: ['M3'] }],
        ['Turn smoothly to business', 'turned smoothly to business', ['shall we', '(let us|should we) (get started|begin|start|turn|talk)', '(ready|happy) to (start|begin|talk)', 'whenever you are ready']]],
      notAllowed: [{ phrase: '(price|cost|rate|terms|discount|contract|rupees|payment)', where: 'start', why: 'it starts with business before rapport' }],
      voiceNote: 'Pitch variety of 4 st or more; pace under 160. Set directness from the counterpart profile' }),
    T('opening-position', 'Negotiation', 'State an opening position firmly, leaving room to move', 'Falling tone on the position; no rising “question” tone', {
      directness: 'direct', firmness: 'firm',
      moves: [['State the position with an exact figure', 'gave an exact figure', ['# rupees', '# per', 'price is #'], { firm: true, partly: ['price', 'rate'] }],
        ['Give a reason', 'gave a reason', ['because', 'since', 'due to', '(cost|costs|prices) * (gone up|risen|increased|higher)']],
        ['Leave room to move', 'left room to move', ['open to', 'flexible', 'flexibility', 'negotiable', '(can|could|happy to|willing to) (discuss|talk about|adjust|look at)']]],
      contours: [{ moves: ['M1'], expect: 'fall', name: 'your position' }],
      voiceNote: 'Fall on the position; stress on the figure (add it under key words). Hedges and apologies are caught by the firmness check' }),
    T('creative-option', 'Negotiation', 'Propose a creative option', 'Collaborative, exploratory tone (“What if we…”)', {
      moves: [['Name the sticking point', 'named the sticking point', ['(sticking point|main issue|problem|gap|concern|difference) (is|seems|here)', '(we are|we seem|it seems we are) (stuck|far apart|apart)']],
        ['Propose a new option', 'proposed a new option', ['what if (we|you|i)', 'how about', '(could|might|can) we (try|consider|look|split|do)', '(another|one) (option|idea|way)', 'suppose we']],
        ['Show how it helps both sides', 'showed how it helps both sides', ['(both|each) (of us|sides|parties|teams)', 'win win', 'that way (you|we)', 'works for (both|you and)']],
        ['Invite a response', 'invited a response', ['what do you think', 'how does that sound', 'would that work', '(your|any) thoughts', 'open to that']]],
      contours: [{ moves: ['M2'], expect: 'rise', name: 'your proposal' }],
      notAllowed: [{ phrase: 'take it or leave it', why: 'it closes the discussion' }],
      voiceNote: 'Rise or fall-rise on the proposal; pitch variety' }),
    T('concession', 'Negotiation', 'Signal a concession without over-conceding', 'Stress on the condition (“if you…”, “only”)', {
      directness: 'direct', firmness: 'firm',
      moves: [['State exactly what is conceded', 'said exactly what you concede', ['(we|i) (can|could|will|are able to|am able to) (offer|give|reduce|extend|include|waive|drop|add|move|accept|do)', '# (percent|rupees|days|weeks|months)']],
        ['Attach a condition', 'attached a condition', ['if you', 'as long as', 'provided', 'on condition', 'in return', 'in exchange'], { firm: true }],
        ['Set the limit', 'set the limit', ['only', 'this (time|once|order)', 'one time', '(not|no) (further|more|beyond)', '(that is|this is) (our|my|the) (limit|best|final)']]],
      contours: [{ moves: ['M2'], expect: 'fall', name: 'your condition' }], keyWords: ['if', 'only'],
      notAllowed: [{ phrase: 'whatever you want', why: 'it gives everything away' }, { phrase: 'fine anything', why: 'it gives everything away' }],
      voiceNote: 'Stress on “if” and “only”; fall on the condition' }),

    // ----- Cross-cultural -----
    T('adjust-directness', 'Cross-cultural', 'Adjust the directness of a request to the listener', 'Directness matched to the listener', {
      directness: 'indirect',
      moves: [['Make the request', 'made the request', []],
        ['Give a reason', 'gave a reason', ['because', 'so that', '(since|as) (the|we|i|our)']],
        ['Match the listener’s style', 'matched the listener’s style', ['no worries', 'if you have time', 'whenever you', 'no (rush|pressure)', 'if it is (convenient|possible)']]],
      contours: [{ moves: ['M1'], expect: 'rise', name: 'your request' }],
      voiceNote: 'Indirect listener: rise or fall-rise on the request, and softeners. Direct listener: set directness to Direct and the tone to Fall, and change move 3 to one clear sentence' }),
    T('formal-greetings', 'Cross-cultural', 'Open and close a meeting with formal greetings', 'Formal register and titles; measured pace', {
      register: 'formal', pace: { min: 100, max: 150 }, prompts: 2,
      moves: [['Opening: greet formally with title and surname', 'greeted them formally', ['good (morning|afternoon|evening) (mr|ms|mrs|dr|doctor|professor|sir|madam)', '(mr|ms|mrs|dr|doctor|professor) '], { partly: ['good (morning|afternoon|evening)'] }],
        ['Opening: thank them for their time', 'thanked them for their time', ['thank you * (time|coming|joining|being here|making)', 'appreciate * time']],
        ['Opening: make introductions', 'made introductions', ['i am', 'my name is', 'this is', '(let me|may i|i would like to) introduce']],
        ['Closing: thank them, sum up, and say a formal goodbye', 'closed formally', ['(to|in) (summarise|summarize|summary|sum up|recap)', 'we (agreed|decided|discussed|covered)', '(look|looking) forward to', 'it was a pleasure', 'goodbye']]],
      voiceNote: 'Pace 100–150. “Hey”, “guys” and “yeah” fail the formal-register check. Add a first name alone as a not-allowed phrase once you know the names. Use one prompt for the opening and one for the closing' }),
    T('check-understanding', 'Cross-cultural', 'Check understanding sensitively', 'Tentative, face-saving tone', {
      directness: 'indirect',
      moves: [['Use a tentative lead-in', 'used a tentative lead-in', ['make sure i (have understood|understand|understood|got)', 'if i (understand|understood) (correctly|right)', 'i may have (misunderstood|missed)', 'correct me if']],
        ['Paraphrase the possible meaning', 'paraphrased the meaning', ['(do|did) you mean', '(you are|you were) (saying|suggesting|asking)', 'it sounds like', 'what i (heard|understood) (is|was)']],
        ['Invite correction', 'invited correction', ['is that (right|correct)', '(did|have) i (get|got|understand|understood) (that|it|you) (right|correctly)', 'please correct me', 'am i right']]],
      contours: [{ moves: ['M2'], expect: 'rise', name: 'your paraphrase' }],
      notAllowed: [{ phrase: 'what do you mean', where: 'alone', why: 'on its own it sounds abrupt' }, { phrase: 'that is not clear', why: 'it blames the speaker' }],
      voiceNote: 'Rise or fall-rise on the paraphrase' }),
    T('working-norms', 'Cross-cultural', 'Ask about working norms without assuming', 'Neutral, curious tone; no cultural assumptions', {
      leading: true,
      moves: [['Say why you are asking', 'said why you are asking', ['i (want|would like|am keen) to (make sure|understand|learn|know|work)', '(since|as) (we are|we will be|i am) (new|working|starting)', 'to (work|collaborate) (well|better)']],
        ['Ask an open question about their preferences', 'asked an open question about their preferences', ['(how|what|when) do you (prefer|like|usually|normally)', 'what (works|is the) best', 'how (would|do) you (like|want)', 'what is your (preferred|usual)']],
        ['Share your own or invite theirs', 'shared your own way of working', ['i (usually|normally|tend to|prefer|like to)', '(for|on) my (side|part)', '(what|how) about you', '(happy|glad|open) to (adapt|adjust|follow|fit)']]],
      notAllowed: [{ phrase: 'i guess you prefer', why: 'it assumes instead of asking' }],
      voiceNote: 'Question tone by the default rules' }),
    T('rephrase', 'Cross-cultural', 'Rephrase a statement more indirectly, or more directly', 'Directness change heard in words and tone', {
      directness: 'indirect',
      moves: [['Keep the main message of the given sentence', 'kept the main message', []],
        ['Keep the key detail (time, amount or reason)', 'kept the key detail', []]],
      contours: [{ moves: ['M1'], expect: 'rise', name: 'your sentence' }],
      voiceNote: 'More indirect: rise or fall-rise. More direct: set directness to Direct and the tone to Fall. List the key words of the given sentence as accepted phrases' }),

    // ----- Listening and empathy -----
    T('paraphrase-concern', 'Listening', 'Paraphrase a concern back accurately', 'Tentative, checking tone', {
      directness: 'indirect',
      moves: [['Use a reflective lead-in', 'used a reflective lead-in', ['what i am hearing is', 'it sounds like', '(you are|you were) (saying|feeling|worried|concerned)', 'if i (understand|understood|heard) (you )?(correctly|right)', 'let me (check|make sure) i'], { recited: true }],
        ['Paraphrase the main concern', 'paraphrased the main concern', []],
        ['Check', 'checked you got it right', ['is that (right|correct|fair)', '(did|have) i (get|got|understand|understood) * (right|correctly)', 'am i right', 'does that sound right']]],
      contours: [{ moves: ['M3'], expect: 'rise', name: 'your check' }],
      notAllowed: [{ phrase: 'but', after: 'M2', why: 'it cancels the paraphrase' }],
      voiceNote: 'Rise on the check; recited-phrase check on the lead-in. List the key points of the concern as accepted phrases for move 2' }),
    T('open-questions', 'Listening', 'Ask open, non-leading questions', 'Open question forms; curious tone', {
      leading: true,
      moves: [['Ask an open question', 'asked an open question', ['^(what|how|why)', '^tell me (about|more)', '^(could|can|would) you (tell|describe|walk|share|explain)']],
        ['Ask a second open question', 'asked a second open question', ['^(what|how|why)', '^tell me (about|more)', '^(could|can|would) you (tell|describe|walk|share|explain)'], { skip: 1 }]],
      notAllowed: [{ phrase: '^(do|did|does|are|is|was|were|have|has) (you|it|they|he|she|there|that|this)', why: 'it is a yes/no question, so ask an open one' }],
      voiceNote: 'Question tone by the default rules. Yes/no questions and leading forms (“Don’t you think…?”) are not allowed' }),
    T('validate-first', 'Listening', 'Validate before offering a view', 'Validation comes first and sounds sincere', {
      directness: 'indirect',
      moves: [['Validate the feeling', 'validated the feeling first', ['that (sounds|must be|must have been|is|seems) * (exhausting|tiring|hard|tough|frustrating|difficult|stressful|upsetting|unfair)', 'i am sorry (to hear|you|that)', 'i can (see|imagine|understand) (why|how|that)', 'you must be'], { before: ['M3'], recited: true }],
        ['Name what was hard', 'named what was hard', []],
        ['Then offer a view or next step', 'offered a next step', ['(maybe|perhaps) (we|you|i) (could|can|should|might)', 'what if', 'how about', 'would it help', 'have you (thought|considered|tried)']]],
      notAllowed: [{ phrase: 'i understand but', why: 'it cancels the validation' }, { phrase: 'you should not feel', why: 'it dismisses the feeling' }],
      voiceNote: 'Recited-phrase check on the validation; pitch variety' }),
    T('reflective-phrases', 'Listening', 'Use reflective phrases naturally', 'Phrases sound natural, not recited', {
      directness: 'indirect', pace: { min: 110, max: 170 },
      moves: [['Use a reflective phrase', 'used a reflective phrase', ['it sounds like', 'what i am hearing is', '(it|that) (seems|sounds) (like|as if|as though|that)', '(you are|you were|you seem|you sound) (feeling|saying|worried|frustrated|upset|concerned|tired)', 'you feel'], { recited: true }],
        ['Use a second reflective phrase', 'used a second reflective phrase', ['it sounds like', 'what i am hearing is', '(it|that) (seems|sounds) (like|as if|as though|that)', '(you are|you were|you seem|you sound) (feeling|saying|worried|frustrated|upset|concerned|tired)', 'you feel'], { skip: 1, recited: true }],
        ['Tie it to something the speaker said', 'tied it to what they said', []]],
      voiceNote: 'Recited-phrase check; pace under 170. List key points from the prompt as accepted phrases for move 3' }),

    // ----- Delegation and feedback -----
    T('give-feedback', 'Delegation', 'Give feedback with a specific strength and area to develop', 'Balanced, respectful tone', {
      moves: [['Name a specific strength with an example', 'named a specific strength', ['(i|we) (really )?(liked|like|appreciated|appreciate|valued|noticed|was impressed)', '(great|good|nice|excellent) (work|job) (on|with)', 'one (strength|thing you did well)']],
        ['Name a specific area to develop with an example', 'named an area to develop', ['one (thing|area) (to|you could|i would) (work on|develop|improve)', '(could|can) be (clearer|stronger|shorter|better|more)', 'an area to (develop|improve|work on)', 'next time']],
        ['Make a suggestion', 'made a suggestion', ['you (could|might)', 'how about', 'what if', 'i (suggest|would suggest)', 'it might help', 'one idea']],
        ['Invite a response', 'invited a response', ['what do you think', 'how (do you feel|does that sound)', 'does that (make sense|sound fair|sound okay)', '(your|any) thoughts', 'how do you see it']]],
      notAllowed: [{ phrase: 'you always', why: 'it judges the person, not the work' }, { phrase: 'you never', why: 'it judges the person, not the work' }, { phrase: 'you are bad at', why: 'it judges the person, not the work' }],
      voiceNote: 'Pitch variety; abrupt-delivery check' }),
    T('pushback', 'Delegation', 'Respond to pushback by addressing its cause', 'Calm; no repeating the instruction louder', {
      heat: true,
      moves: [['Acknowledge the objection', 'acknowledged the objection', ['i hear you', 'you are right', 'i understand (that|why|how|your)', 'that is (fair|a fair point|understandable)', 'i (see|get) (why|that|your)'], { partly: ['i know', 'i understand', 'okay'] }],
        ['Name its real cause', 'named the real cause', []],
        ['Respond to that cause', 'responded to the cause', ['from now on', 'in future', 'next time', 'going forward', 'in advance']],
        ['Agree a next step', 'agreed a next step', ['can we agree', 'does that (work|sound|help)', 'would that (work|help)', 'how does that sound', 'what do you think']]],
      notAllowed: [{ phrase: 'just do it', why: 'it sounds like an order' }],
      voiceNote: 'Rising-heat check; abrupt-delivery check' }),
    T('check-in', 'Delegation', 'Run a check-in that invites their view first', 'Open invitation; waits before giving own view', {
      leading: true,
      moves: [['Invite their view', 'invited their view first', ['how do you (think|feel)', '(i would like|i want|i would love) to hear (your|how|what)', 'what is your (view|take|sense)', 'how (would you|do you) (rate|see|describe)', 'how (is|are|has|have) * (going|been)'], { before: ['M3'] }],
        ['Ask a follow-up question', 'asked a follow-up question', ['what (made|makes|was|were|would|could)', '(can|could) you (tell me|say|share|give) (more|an example)', 'tell me more', 'what else']],
        ['Then give your own view', 'gave your own view after theirs', ['from my side', 'in my view', 'my view is', 'i (noticed|would say|feel)', '(for|on) my part']]],
      contours: [{ moves: ['M1'], expect: 'either', name: 'your invitation' }],
      voiceNote: 'Rise or fall on the invitation; pitch variety. Giving your own rating first is caught by the move order' })
  ];

  // The setup for one prompt of a task: the task's settings, with anything that prompt changes.
  const forPrompt = (task, i) => { const p = (Array.isArray(task.prompts) ? task.prompts[i] : null) || {}; return Object.assign({}, task, p.setup || {}); };

  return { READY, TEMPLATES, forPrompt };
});
