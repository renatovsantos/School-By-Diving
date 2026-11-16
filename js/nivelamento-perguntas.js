/* Banco de perguntas do teste de nivelamento (A1 a C2).
   "answer" é o índice (0 a 3) da alternativa correta em "options".
   "text" é um trecho opcional para leitura antes do enunciado. */
const LEVELS = [
  { code: "A1", name: "Surface", depth: "0 m" },
  { code: "A2", name: "Shallow water", depth: "8 m" },
  { code: "B1", name: "Mid-water", depth: "16 m" },
  { code: "B2", name: "Advanced dive", depth: "24 m" },
  { code: "C1", name: "Deep water", depth: "32 m" },
  { code: "C2", name: "Mastery", depth: "40 m" }
];

const QUESTIONS = [
  // A1
  { level: "A1", prompt: "Hi! My name ___ Anna.", options: ["am", "is", "are", "be"], answer: 1 },
  { level: "A1", prompt: "This is Pedro. ___ is my brother and he is 25 years old.", options: ["She", "They", "He", "It"], answer: 2 },
  { level: "A1", text: "There are two apples and one banana on the table.", prompt: "How many pieces of fruit are on the table?", options: ["One", "Two", "Four", "Three"], answer: 3 },
  { level: "A1", prompt: "We ___ breakfast at seven o'clock every day.", options: ["have", "has", "having", "to have"], answer: 0 },

  // A2
  { level: "A2", prompt: "Last weekend I ___ to the beach with my friends.", options: ["go", "goes", "went", "gone"], answer: 2 },
  { level: "A2", prompt: "This bag is ___ than that one.", options: ["more cheap", "cheaper", "cheapest", "the cheaper"], answer: 1 },
  { level: "A2", text: "The museum opens at 9 a.m. and closes at 5 p.m. every day, except on Mondays, when it is closed.", prompt: "When can you visit the museum?", options: ["On Monday at 10 a.m.", "On Tuesday at 6 p.m.", "On Wednesday at 11 a.m.", "On Sunday at 8 a.m."], answer: 2 },
  { level: "A2", prompt: "\"Are you coming to the party tonight?\" \"I'm not sure. I ___ come if I finish work early.\"", options: ["might", "mustn't", "can't", "must"], answer: 0 },

  // B1
  { level: "B1", prompt: "I ___ in this city since 2019.", options: ["live", "am living", "lived", "have lived"], answer: 3 },
  { level: "B1", prompt: "If it ___ tomorrow, we will stay at home.", options: ["rains", "will rain", "rained", "would rain"], answer: 0 },
  { level: "B1", text: "Despite the heavy traffic, Laura arrived at the meeting on time.", prompt: "Which sentence is true?", options: ["Laura was late because of the traffic.", "Laura arrived on time, although there was a lot of traffic.", "There was no traffic that day.", "The meeting was cancelled because of the traffic."], answer: 1 },

  // B2
  { level: "B2", prompt: "Don't worry, the report ___ by the end of the week.", options: ["will have finished", "has finished", "will have been finished", "is finishing"], answer: 2 },
  { level: "B2", prompt: "I wish I ___ more time to travel last year.", options: ["had had", "had", "would have", "have had"], answer: 0 },
  { level: "B2", text: "The company's profits soared last quarter, prompting the board to reconsider its cautious expansion plans.", prompt: "In this text, \"soared\" means that the profits…", options: ["fell sharply", "stayed the same", "were kept secret", "rose quickly"], answer: 3 },

  // C1
  { level: "C1", prompt: "___ had I left the house than it started to pour with rain.", options: ["Hardly", "No sooner", "As soon as", "Barely"], answer: 1 },
  { level: "C1", prompt: "Her argument was so compelling that even her harshest critics had to ___ the point.", options: ["confess", "give", "concede", "assume"], answer: 2 },
  { level: "C1", text: "While the new policy was ostensibly designed to protect consumers, critics argue that its main beneficiaries are the large retailers that lobbied for it.", prompt: "What does the writer suggest?", options: ["The stated purpose of the policy may not match its real effect.", "The policy clearly benefits consumers more than anyone else.", "Large retailers opposed the policy.", "The critics strongly support the policy."], answer: 0 },

  // C2
  { level: "C2", prompt: "The minister's speech was full of ___ statements that committed the government to nothing.", options: ["unequivocal", "candid", "forthright", "equivocal"], answer: 3 },
  { level: "C2", prompt: "Little ___ that the decision would have such far-reaching consequences.", options: ["they knew", "did they know", "they did know", "knew they"], answer: 1 },
  { level: "C2", text: "His prose, though occasionally prolix, never descends into the turgid excess that mars so much of the genre.", prompt: "How is the author's writing style described?", options: ["Always brief and plain.", "Overblown, like the rest of the genre.", "Sometimes wordy, but never pompous.", "Hard to read because of its excess."], answer: 2 }
];
