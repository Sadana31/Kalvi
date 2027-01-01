import { StrictMode, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'

let LANG = 'en'                                 // set by the app, so error messages can follow the chosen language
const ERRORS_TA = {
  'The model is not responding.': 'மாதிரி பதிலளிக்கவில்லை. அது இயங்குகிறதா என்று பாருங்கள்.',
  'Something went wrong': 'ஏதோ தவறு நடந்துவிட்டது. மீண்டும் முயலுங்கள்.',
  'Not enough text for a quiz': 'வினாடி வினாவுக்குப் போதுமான எழுத்து இந்தத் தலைப்பில் இல்லை.',
  'Please choose a PDF file': 'ஒரு PDF கோப்பைத் தேர்ந்தெடுங்கள்.',
  'This subject already exists': 'இந்தப் பாடப்பிரிவு ஏற்கனவே உள்ளது.',
  'Type a question': 'ஒரு கேள்வியை எழுதுங்கள்.',
  'Type a subject name': 'பாடப்பிரிவின் பெயரை எழுதுங்கள்.',
  'Unknown subject': 'இந்தப் பாடப்பிரிவு தெரியவில்லை.',
  'Write or say an answer first': 'முதலில் பதிலை எழுதுங்கள் அல்லது சொல்லுங்கள்.',
  'Document not found': 'புத்தகம் கிடைக்கவில்லை.',
  'Topic not found': 'தலைப்பு கிடைக்கவில்லை.',
  'No such kural': 'அந்தக் குறள் இல்லை.',
  'PDF is larger than 60 MB': 'PDF 60 MB ஐ விடப் பெரியது.',
  'Recording too large': 'பதிவு மிகவும் நீளமாக உள்ளது.',
  'Could not make a quiz': 'வினாடி வினா உருவாக்க முடியவில்லை. மீண்டும் முயலுங்கள்.',
  'Could not make questions': 'கேள்விகளை உருவாக்க முடியவில்லை. மீண்டும் முயலுங்கள்.',
  'Could not mark this answer': 'இந்தப் பதிலை மதிப்பிட முடியவில்லை. மீண்டும் முயலுங்கள்.',
  'Could not write the meaning': 'பொருளை எழுத முடியவில்லை.',
  'Voice model not installed': 'குரல் மாதிரி நிறுவப்படவில்லை. இணையத்துடன் setup.bat ஐ மீண்டும் இயக்குங்கள்.',
  'Voice packages not installed': 'குரல் தொகுப்புகள் நிறுவப்படவில்லை. setup.bat ஐ மீண்டும் இயக்குங்கள்.',
}
const say = m => (LANG === 'ta' && ERRORS_TA[m]) || m
const api = async (url, options) => {
  const r = await fetch(url, options)
  if (!r.ok) throw new Error(say((await r.json().catch(() => ({}))).detail || 'Something went wrong'))
  return r
}
// Topic names arrive a few at a time (translating them takes the model a while); onPartial shows each batch.
async function fetchTitles(doc, lang, onPartial, alive) {
  for (let i = 0; i < 40 && alive(); i++) {
    const r = await api(`/api/documents/${doc}/titles?lang=${lang}`, { method: 'POST' })
    const list = await r.json()
    if (!alive()) return
    onPartial(list)
    if (r.headers.get('X-Done') !== '0') return
  }
}

const WORDS = {
  en: { learn: 'Learn', library: 'Library', settings: 'Settings', upload: 'Upload PDF', none: 'No books yet', remove: 'Remove', confirm: 'Remove this book?', open: 'Open', summary: 'Summary', road: 'Your learning roadmap', back: '← Roadmap', lesson: 'Lesson', ask: 'Ask', doubt: 'Ask a doubt', wait: 'Thinking… this can take a while.', down: 'The model is not running yet.', up: 'Model ready', page: 'Page', next: 'Next topic →', reading: 'Reading page', translating: 'Translating topic names…', pick: 'Upload a PDF in the Library to begin.', goLib: 'Go to Library', look: 'Appearance', mode: 'Mode', light: 'Light', dark: 'Dark', system: 'Same as device', color: 'Colour', size: 'Text size', normal: 'Normal', large: 'Large', language: 'Language', pages: 'pages', original: 'Original', quizTitle: 'Check what you learned', quizStart: 'Start 3-question quiz', quizLoading: 'Making your questions… this can take a minute.', quizScore: 'Your score:', quizAgain: 'Try again', right: 'Correct!', wrong: 'Not quite.', quizError: 'Could not make a quiz. Please try again.', points: 'Key points from the book', listen: 'Listen', stop: 'Stop', speak: 'Speak your question', recording: 'Listening… tap the button to stop', working: 'Understanding your voice…', noMic: 'Microphone not available. Please allow it in the browser.', noVoiceModel: 'Voice input is not installed yet. Run setup.bat again with internet.', micError: 'Could not understand the recording. Please try again.', nothingHeard: 'I did not hear anything. Please try again.', noTamilVoice: 'No Tamil voice found on this computer. In Windows: Settings → Time & language → Language & region → Tamil → Language options → Speech.', noEnVoice: 'No English voice found on this computer.', speed: 'Speech speed', slow: 'Slow', fast: 'Fast', voices: 'Voices on this computer' },
  ta: { learn: 'கற்க', library: 'நூலகம்', settings: 'அமைப்புகள்', upload: 'PDF பதிவேற்று', none: 'புத்தகம் இல்லை', remove: 'நீக்கு', confirm: 'இந்தப் புத்தகத்தை நீக்கவா?', open: 'திற', summary: 'சுருக்கம்', road: 'கற்றல் பாதை', back: '← பாதை', lesson: 'பாடம்', ask: 'கேள்', doubt: 'சந்தேகம் கேளுங்கள்', wait: 'யோசிக்கிறேன்… சிறிது நேரம் ஆகும்.', down: 'மாதிரி இன்னும் இயங்கவில்லை.', up: 'மாதிரி தயார்', page: 'பக்கம்', next: 'அடுத்த தலைப்பு →', reading: 'பக்கம் படிக்கிறது', translating: 'தலைப்புகளை மொழிபெயர்க்கிறது…', pick: 'தொடங்க நூலகத்தில் ஒரு PDF பதிவேற்றுங்கள்.', goLib: 'நூலகத்திற்குச் செல்', look: 'தோற்றம்', mode: 'பயன்முறை', light: 'ஒளி', dark: 'இருள்', system: 'சாதனத்தைப் பின்பற்று', color: 'நிறம்', size: 'எழுத்து அளவு', normal: 'சாதாரண', large: 'பெரிய', language: 'மொழி', pages: 'பக்கங்கள்', original: 'மூலம்', quizTitle: 'கற்றதைச் சோதிக்கவும்', quizStart: '3 கேள்வி வினாடி வினாவைத் தொடங்கு', quizLoading: 'கேள்விகள் தயாராகின்றன… ஒரு நிமிடம் ஆகலாம்.', quizScore: 'உங்கள் மதிப்பெண்:', quizAgain: 'மீண்டும் முயல்', right: 'சரி!', wrong: 'தவறு.', quizError: 'வினாடி வினா உருவாக்க முடியவில்லை. மீண்டும் முயலுங்கள்.', points: 'புத்தகத்தின் முக்கியக் குறிப்புகள்', listen: 'படித்துக் காட்டு', stop: 'நிறுத்து', speak: 'கேள்வியைப் பேசுங்கள்', recording: 'கேட்கிறேன்… நிறுத்த பொத்தானை அழுத்துங்கள்', working: 'உங்கள் குரலைப் புரிந்துகொள்கிறேன்…', noMic: 'மைக்ரோஃபோன் கிடைக்கவில்லை. உலாவியில் அனுமதியுங்கள்.', noVoiceModel: 'குரல் உள்ளீடு இன்னும் நிறுவப்படவில்லை. இணையத்துடன் setup.bat ஐ மீண்டும் இயக்குங்கள்.', micError: 'பதிவைப் புரிந்துகொள்ள முடியவில்லை. மீண்டும் முயலுங்கள்.', nothingHeard: 'எதுவும் கேட்கவில்லை. மீண்டும் முயலுங்கள்.', noTamilVoice: 'இந்தக் கணினியில் தமிழ்க் குரல் இல்லை. Windows: Settings → Time & language → Language & region → Tamil → Language options → Speech என்பதில் நிறுவவும்.', noEnVoice: 'இந்தக் கணினியில் ஆங்கிலக் குரல் இல்லை.', speed: 'பேச்சு வேகம்', slow: 'மெதுவாக', fast: 'வேகமாக', voices: 'இந்தக் கணினியில் உள்ள குரல்கள்' },
}
const MORE = {
  en: { subjects: 'Subjects', quizzes: 'Quizzes', s_maths: 'Maths', s_science: 'Science', s_social: 'Social Science', s_tamil: 'Tamil', s_english: 'English', s_computer: 'Computer', s_other: 'Other', subjectAuto: 'Auto-detect subject', subjectOf: 'Subject', simpler: 'Simpler', detailed: 'More detail', explain: 'Explanation', topic: 'Topic', book: 'Book', kind: 'Question type', mcq: 'Multiple choice', written: 'Written or spoken answers', begin: 'Start', yourAnswer: 'Your answer', check: 'Check my answer', checking: 'Checking…', full: 'Correct', partly: 'Partly correct', notYet: 'Not yet', ideal: 'The book says', reviseTitle: 'Topics to revise', reviseNone: 'Take a quiz and the topics that need more practice will show up here.', revise: 'Revise', sayAnswer: 'Say your answer', noOption: 'I could not tell which option you meant. Say A, B or C.', helper: 'Ask or give a command', helperHint: 'Try: "open library", "dark mode", "lesson 3", "maths", or ask any question from your book.', go: 'Go', opening: 'Opening', noBook: 'Upload a book first.', close: 'Close', total: 'Total', noSubject: 'No books in this subject yet.', openQuiz: 'Quiz', quizEmpty: 'Upload a book in the Library to take quizzes.', made: 'Making your questions… this can take a minute.', done: 'Done. Your answers are saved here so you can see what to revise.', tryTyping: 'You can also type your answer.', modeSet: 'Changed the colour mode.', sizeSet: 'Made the text larger.' },
  ta: { subjects: 'பாடப்பிரிவுகள்', quizzes: 'வினாடி வினாக்கள்', s_maths: 'கணிதம்', s_science: 'அறிவியல்', s_social: 'சமூக அறிவியல்', s_tamil: 'தமிழ்', s_english: 'ஆங்கிலம்', s_computer: 'கணினி', s_other: 'மற்றவை', subjectAuto: 'பாடப்பிரிவைத் தானாகக் கண்டறி', subjectOf: 'பாடப்பிரிவு', simpler: 'எளிமையாக', detailed: 'விரிவாக', explain: 'விளக்கம்', topic: 'தலைப்பு', book: 'புத்தகம்', kind: 'கேள்வி வகை', mcq: 'பல்தேர்வு', written: 'எழுத்து அல்லது பேச்சுப் பதில்கள்', begin: 'தொடங்கு', yourAnswer: 'உங்கள் பதில்', check: 'என் பதிலைச் சரிபார்', checking: 'சரிபார்க்கிறேன்…', full: 'சரி', partly: 'பகுதி சரி', notYet: 'இன்னும் இல்லை', ideal: 'புத்தகம் சொல்வது', reviseTitle: 'மீண்டும் படிக்க வேண்டிய தலைப்புகள்', reviseNone: 'ஒரு வினாடி வினா எழுதுங்கள்; மேலும் பயிற்சி தேவைப்படும் தலைப்புகள் இங்கே தெரியும்.', revise: 'மீண்டும் படி', sayAnswer: 'பதிலைச் சொல்லுங்கள்', noOption: 'எந்த விருப்பம் என்று புரியவில்லை. A, B அல்லது C என்று சொல்லுங்கள்.', helper: 'கேளுங்கள் அல்லது கட்டளை இடுங்கள்', helperHint: 'முயலுங்கள்: "நூலகத்தைத் திற", "இருள் முறை", "பாடம் 3", "கணிதம்", அல்லது புத்தகத்தில் இருந்து எந்தக் கேள்வியும் கேளுங்கள்.', go: 'செல்', opening: 'திறக்கிறேன்:', noBook: 'முதலில் ஒரு புத்தகத்தைப் பதிவேற்றுங்கள்.', close: 'மூடு', total: 'மொத்தம்', noSubject: 'இந்தப் பாடப்பிரிவில் இன்னும் புத்தகங்கள் இல்லை.', openQuiz: 'வினாடி வினா', quizEmpty: 'வினாடி வினா எழுத நூலகத்தில் ஒரு புத்தகத்தைப் பதிவேற்றுங்கள்.', made: 'கேள்விகள் தயாராகின்றன… ஒரு நிமிடம் ஆகலாம்.', done: 'முடிந்தது. எதை மீண்டும் படிக்க வேண்டும் என்று பார்க்க உங்கள் பதில்கள் இங்கே சேமிக்கப்பட்டுள்ளன.', tryTyping: 'பதிலைத் தட்டச்சும் செய்யலாம்.', modeSet: 'நிற முறை மாற்றப்பட்டது.', sizeSet: 'எழுத்து பெரிதாக்கப்பட்டது.' },
}
const MORE2 = {
  en: { c_teal: 'Teal', c_indigo: 'Indigo', c_rose: 'Rose', c_amber: 'Amber', kuralTitle: 'Thirukkural of the day', kuralIn: 'In English', kuralMeaningEn: 'Meaning', kuralMeaningTa: 'பொருள் (Tamil meaning)', kuralWriting: 'Writing the Tamil meaning…', kuralNoTa: 'The Tamil meaning is written by the model. Start the model and open this again.', kuralChapter: 'Chapter', kuralOpen: 'Thirukkural of the day', onlineNote: 'Online demo: the text of uploaded books is sent to Google to be explained by Gemma. Please upload only public study material, nothing personal. The laptop version works fully offline.', hello: 'Welcome back', visited: 'topics visited', translatingPoints: 'Translating key points…', completed: 'Completed lessons', completedNone: 'Finish a lesson and answer its quiz with every question right, and it will move here.', recall: 'Recall quiz (5 questions)', recallTitle: 'Recall: do you still remember this?', reviewLesson: 'Review lesson', completedMsg: 'Lesson completed! You can find it in Completed lessons.', addSubject: 'Add subject', newSubject: 'Name of the new subject', add: 'Add', removeSubject: 'Remove this subject? Its books move to Other.', menu: 'Menu', newOption: '+ Add new subject…', helperTitle: 'Ask or tell KALVI', tapMic: 'Tap the mic and speak', tryThese: 'Try saying', ex1: 'Take me to the quiz page', ex2: 'Dark mode', ex3: 'Open lesson 2', ex4: 'What is a topic about?', hide: 'Hide menu', show: 'Show menu', scored: 'Score', lessonsDone: 'lessons completed', closeHelper: 'Close' },
  ta: { c_teal: 'பச்சை-நீலம்', c_indigo: 'அடர் நீலம்', c_rose: 'ரோஜா', c_amber: 'அம்பர்', kuralTitle: 'இன்றைய திருக்குறள்', kuralIn: 'ஆங்கிலத்தில்', kuralMeaningEn: 'Meaning (English)', kuralMeaningTa: 'பொருள்', kuralWriting: 'தமிழ்ப் பொருளை எழுதுகிறது…', kuralNoTa: 'தமிழ்ப் பொருளை மாதிரி எழுதுகிறது. மாதிரியை இயக்கிவிட்டு மீண்டும் திறக்கவும்.', kuralChapter: 'அதிகாரம்', kuralOpen: 'இன்றைய திருக்குறள்', onlineNote: 'இணையச் சோதனை: பதிவேற்றிய புத்தகங்களின் எழுத்து விளக்கத்துக்காக Google க்கு அனுப்பப்படும். பொதுவான பாடப் புத்தகங்களை மட்டும் பதிவேற்றுங்கள்; தனிப்பட்ட எதுவும் வேண்டாம். மடிக்கணினிப் பதிப்பு முழுவதும் இணையம் இல்லாமல் இயங்கும்.', hello: 'மீண்டும் வருக', visited: 'தலைப்புகள் பார்த்தாகிவிட்டது', translatingPoints: 'முக்கியக் குறிப்புகளை மொழிபெயர்க்கிறது…', completed: 'முடித்த பாடங்கள்', completedNone: 'ஒரு பாடத்தைப் படித்து, அதன் வினாடி வினாவில் எல்லாக் கேள்விகளுக்கும் சரியாகப் பதிலளித்தால் அது இங்கே வரும்.', recall: 'நினைவுச் சோதனை (5 கேள்விகள்)', recallTitle: 'நினைவுச் சோதனை: இன்னும் நினைவிருக்கிறதா?', reviewLesson: 'பாடத்தை மீண்டும் பார்', completedMsg: 'பாடம் முடிந்தது! முடித்த பாடங்கள் பக்கத்தில் காணலாம்.', addSubject: 'பாடப்பிரிவைச் சேர்', newSubject: 'புதிய பாடப்பிரிவின் பெயர்', add: 'சேர்', removeSubject: 'இந்தப் பாடப்பிரிவை நீக்கவா? அதன் புத்தகங்கள் "மற்றவை"க்குச் செல்லும்.', menu: 'பட்டி', newOption: '+ புதிய பாடப்பிரிவைச் சேர்…', helperTitle: 'KALVI இடம் கேளுங்கள்', tapMic: 'மைக்கை அழுத்திப் பேசுங்கள்', tryThese: 'சொல்லிப் பாருங்கள்', ex1: 'வினாடி வினா பக்கத்திற்குப் போ', ex2: 'இருள் முறை', ex3: 'பாடம் 2 ஐத் திற', ex4: 'இந்தத் தலைப்பு எதைப் பற்றியது?', hide: 'பட்டியை மறை', show: 'பட்டியைக் காட்டு', scored: 'மதிப்பெண்', lessonsDone: 'பாடங்கள் முடிந்தன', closeHelper: 'மூடு' },
}
Object.assign(WORDS.en, MORE.en, MORE2.en); Object.assign(WORDS.ta, MORE.ta, MORE2.ta)
const ICONS = {
  learn: 'M2 5h7a3 3 0 0 1 3 3v12a2 2 0 0 0-2-2H2zM22 5h-7a3 3 0 0 0-3 3v12a2 2 0 0 1 2-2h8z',
  subjects: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  quizzes: 'M9 11l3 3 8-8M20 12v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9',
  completed: 'M12 15a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM8.2 13.9L7 22l5-3 5 3-1.2-8.1',
  library: 'M4 4h4v16H4zM10 4h4v16h-4zM17 5.5l3.4-.9 3 14.6-3.4.9z',
  settings: 'M4 6h10M18 6h2M4 12h2M10 12h10M4 18h12M20 18h0M14 4v4M8 10v4M18 16v4',
  menu: 'M4 6h16M4 12h16M4 18h16',
  speaker: 'M11 5L6 9H3v6h3l5 4zM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13',
  mic: 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3',
  stop: 'M7 7h10v10H7z',
  plus: 'M12 5v14M5 12h14',
}
function Icon({ name, className = 'size-5' }) {
  return <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 ${className}`}><path d={ICONS[name]} /></svg>
}
const SUBJECTS = [['maths'], ['science'], ['social'], ['tamil'], ['english'], ['computer'], ['other']]
const ACCENTS = { teal: '#0f766e', indigo: '#4338ca', rose: '#be123c', amber: '#b45309' }

const store = {
  get: (k, d) => { try { return localStorage.getItem(k) ?? d } catch { return d } },
  set: (k, v) => { try { localStorage.setItem(k, v) } catch { /* private window: settings just won't be remembered */ } },
}

// Reads the streamed reply line by line and hands over the growing text.
async function read(url, options, onText) {
  const r = await api(url, options)
  const reader = r.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = '', text = ''
  for (;;) {
    const { value, done } = await reader.read()
    if (done) return
    const lines = (buffer + value).split('\n')
    buffer = lines.pop()
    for (const l of lines) {
      const m = JSON.parse(l)
      if (m.text) onText(text += m.text)
      if (m.error) onText(m.error)
    }
  }
}

// Streams into state, and stops if the student moves elsewhere.
function useStream(url, wait) {
  const [text, setText] = useState('')
  useEffect(() => {
    setText('')
    if (!url) return
    const stop = new AbortController()
    read(url, { method: 'POST', signal: stop.signal }, setText).catch(e => { if (!stop.signal.aborted) setText(e.message) })
    return () => stop.abort()
  }, [url])
  return text || wait
}

// Shows the model's **bold** and bullet lists properly instead of raw symbols.
function Text({ children }) {
  const inline = line => line.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.length > 4 && part.startsWith('**') && part.endsWith('**') ? <strong key={i}>{part.slice(2, -2)}</strong> : part.replace(/\*/g, ''))
  const blocks = []
  for (const raw of String(children).split('\n')) {
    const bullet = raw.match(/^\s*[*•-]\s+(.*)/)
    const last = blocks[blocks.length - 1]
    if (bullet) {
      if (last?.list) last.items.push(bullet[1]); else blocks.push({ list: true, items: [bullet[1]] })
    } else if (raw.trim()) blocks.push({ text: raw.replace(/^#+\s*/, '') })
  }
  return (
    <div className="space-y-2 leading-relaxed">
      {blocks.map((b, i) => b.list
        ? <ul key={i} className="list-disc space-y-1 pl-5">{b.items.map((x, k) => <li key={k}>{inline(x)}</li>)}</ul>
        : <p key={i}>{inline(b.text)}</p>)}
    </div>
  )
}

const card = 'rounded-xl border border-line bg-surface p-5 shadow-[0_1px_2px_rgb(0_0_0/.04),0_8px_24px_-12px_rgb(0_0_0/.12)]'
const button = 'rounded-lg px-4 py-2 font-medium'
const primary = `${button} grad shadow-sm hover:brightness-110 disabled:opacity-50`

// ---- speaking (the voices that come with the computer, so it works offline) ----
const synth = typeof speechSynthesis !== 'undefined' ? speechSynthesis : null
let speechRate = 1
const plain = s => String(s).replace(/\*\*/g, '').replace(/^\s*[*•-]\s+/gm, '').replace(/\*/g, '')
const tag = v => v.lang.toLowerCase().replace('_', '-')

function pickVoice(lang) {
  if (!synth) return null
  const want = lang === 'ta' ? 'ta' : 'en'
  const all = synth.getVoices().filter(v => tag(v).startsWith(want))
  const local = all.filter(v => v.localService)
  return local.find(v => tag(v) === 'en-in') || local[0] || all[0] || null
}

function speak(text, lang, onEnd) {
  synth.cancel()
  const voice = pickVoice(lang)
  // Some browsers cut off long speech, so it is read sentence by sentence.
  const chunks = []
  for (const part of plain(text).split(/(?<=[.!?।])\s+|\n+/).map(x => x.trim()).filter(Boolean)) {
    if (chunks.length && (chunks[chunks.length - 1] + ' ' + part).length < 180) chunks[chunks.length - 1] += ' ' + part
    else chunks.push(part)
  }
  chunks.forEach((c, i) => {
    const u = new SpeechSynthesisUtterance(c)
    u.voice = voice; u.lang = voice.lang; u.rate = speechRate
    if (i === chunks.length - 1) u.onend = u.onerror = onEnd
    synth.speak(u)
  })
}

function useVoices() {
  const [, bump] = useState(0)
  useEffect(() => {
    if (!synth) return
    const f = () => bump(n => n + 1)
    synth.addEventListener('voiceschanged', f)
    return () => synth.removeEventListener('voiceschanged', f)
  }, [])
}

function Listen({ text, lang, t }) {
  const [on, setOn] = useState(false)
  const [warn, setWarn] = useState('')
  useVoices()
  useEffect(() => () => synth?.cancel(), [])
  if (!synth) return null
  const toggle = () => {
    if (on) { synth.cancel(); setOn(false); return }
    if (!pickVoice(lang)) { setWarn(lang === 'ta' ? t.noTamilVoice : t.noEnVoice); return }
    setWarn(''); setOn(true); speak(text, lang, () => setOn(false))
  }
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button type="button" onClick={toggle} aria-pressed={on} className="rounded-lg border border-line px-3 py-1 text-sm font-semibold hover:bg-soft">
        <span className="inline-flex items-center gap-1.5"><Icon name={on ? 'stop' : 'speaker'} className="size-4" />{on ? t.stop : t.listen}</span>
      </button>
      {warn && <span role="alert" className="max-w-md text-sm text-red-700 dark:text-red-300">{warn}</span>}
    </span>
  )
}

// ---- recording: 16 kHz mono WAV made in the browser, so nothing else needs installing ----
async function startRecording() {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
  const ctx = new AudioContext()
  const source = ctx.createMediaStreamSource(stream)
  const proc = ctx.createScriptProcessor(4096, 1, 1)
  const chunks = []
  proc.onaudioprocess = e => chunks.push(new Float32Array(e.inputBuffer.getChannelData(0)))
  source.connect(proc); proc.connect(ctx.destination)
  return async () => {
    proc.disconnect(); source.disconnect(); stream.getTracks().forEach(x => x.stop())
    const rate = ctx.sampleRate
    await ctx.close()
    return toWav(chunks, rate)
  }
}

function toWav(chunks, rate) {
  let n = 0
  for (const c of chunks) n += c.length
  const all = new Float32Array(n)
  let o = 0
  for (const c of chunks) { all.set(c, o); o += c.length }
  const ratio = rate / 16000, len = Math.floor(n / ratio), pcm = new Int16Array(len)
  for (let i = 0; i < len; i++) {
    const a = Math.floor(i * ratio), b = Math.min(n, Math.floor((i + 1) * ratio))
    let sum = 0
    for (let k = a; k < b; k++) sum += all[k]
    pcm[i] = Math.max(-1, Math.min(1, b > a ? sum / (b - a) : 0)) * 32767
  }
  const buf = new ArrayBuffer(44 + len * 2), dv = new DataView(buf)
  const text = (at, s) => [...s].forEach((ch, i) => dv.setUint8(at + i, ch.charCodeAt(0)))
  text(0, 'RIFF'); dv.setUint32(4, 36 + len * 2, true); text(8, 'WAVE'); text(12, 'fmt ')
  dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true)
  dv.setUint32(24, 16000, true); dv.setUint32(28, 32000, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true)
  text(36, 'data'); dv.setUint32(40, len * 2, true)
  new Int16Array(buf, 44).set(pcm)
  return new Blob([buf], { type: 'audio/wav' })
}

// What the student scored on each topic, kept on this computer, so KALVI can say what to revise.
const progress = {
  all: () => { try { return JSON.parse(store.get('kalvi-progress', '{}')) } catch { return {} } },
  put(doc, index, patch) {
    const all = progress.all()
    all[doc] = { ...all[doc], [index]: { ...all[doc]?.[index], ...patch } }
    store.set('kalvi-progress', JSON.stringify(all))
  },
  get: (doc, index) => progress.all()[doc]?.[index] || {},
  view(doc, index, title) { if (!progress.get(doc, index).viewed) progress.put(doc, index, { title, viewed: true }) },
  // A lesson is completed once it was opened and a quiz on it was answered with every question right.
  save(doc, index, title, got, of) {
    const prev = progress.get(doc, index)
    progress.put(doc, index, { title, got, of, at: Date.now(), done: Boolean(prev.done || (prev.viewed && got === of)) })
  },
}

function useMic(lang, t) {
  const [mic, setMic] = useState('idle')
  const [note, setNote] = useState('')
  const stop = useRef(null)
  async function toggle(onText) {
    setNote('')
    if (mic === 'rec') {
      setMic('work')
      try {
        const body = new FormData()
        body.append('file', await stop.current(), 'voice.wav')
        const r = await fetch(`/api/stt?lang=${lang}`, { method: 'POST', body })
        if (r.status === 503) throw new Error(t.noVoiceModel)
        if (!r.ok) throw new Error(t.micError)
        const { text } = await r.json()
        if (text) onText(text); else setNote(t.nothingHeard)
      } catch (err) { setNote(err.message) }
      setMic('idle')
      return
    }
    try { stop.current = await startRecording(); setMic('rec') } catch { setNote(t.noMic) }
  }
  return { mic, note, toggle }
}

function MicButton({ m, onText, onPress, enabled, t, label }) {
  return (
    <button type="button" onClick={() => { onPress?.(); m.toggle(onText) }} disabled={!enabled || m.mic === 'work'} title={label || t.speak}
      aria-label={m.mic === 'rec' ? t.recording : label || t.speak}
      className={`rounded-lg border px-3 py-1 disabled:opacity-40 ${m.mic === 'rec' ? 'animate-pulse border-red-600 bg-red-100 dark:bg-red-950' : 'border-line bg-surface'}`}>
      <span className="inline-flex items-center gap-1.5"><Icon name={m.mic === 'rec' ? 'stop' : 'mic'} className="size-4" />{label && m.mic !== 'rec' ? label : ''}</span>
    </button>
  )
}
const micStatus = (m, t) => m.mic === 'rec' ? t.recording : m.mic === 'work' ? t.working : m.note

// Works out which option (A, B or C) a spoken answer means.
function matchOption(said, options) {
  const s = said.toLowerCase()
  const letter = s.match(/(?:^|[\s,.])(?:option\s+)?([abc])(?=[\s,.!?]|$)/)
  if (letter) return 'abc'.indexOf(letter[1])
  const spoken = { 'ஏ': 0, 'பி': 1, 'சி': 2, 'ஒன்று': 0, 'இரண்டு': 1, 'மூன்று': 2, one: 0, two: 1, three: 2 }
  for (const w of s.split(/[\s,.!?]+/)) if (w in spoken) return spoken[w]
  const words = x => new Set(x.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 2))
  const heard = words(s)
  const scores = options.map(o => [...words(o)].filter(w => heard.has(w)).length)
  const best = Math.max(...scores)
  return best > 0 && scores.filter(x => x === best).length === 1 ? scores.indexOf(best) : -1
}

function Doubt({ doc, lang, t, voice }) {
  const [q, setQ] = useState('')
  const [a, setA] = useState('')
  const [busy, setBusy] = useState(false)
  const [mic, setMic] = useState('idle')
  const [micNote, setMicNote] = useState('')
  const stopRef = useRef(null)
  const canSpeak = Boolean(voice?.[lang])
  async function toggleMic() {
    setMicNote('')
    if (mic === 'rec') {
      setMic('work')
      try {
        const body = new FormData()
        body.append('file', await stopRef.current(), 'question.wav')
        const r = await fetch(`/api/stt?lang=${lang}`, { method: 'POST', body })
        if (r.status === 503) throw new Error(t.noVoiceModel)
        if (!r.ok) throw new Error(t.micError)
        const { text } = await r.json()
        if (text) setQ(text); else setMicNote(t.nothingHeard)
      } catch (err) { setMicNote(err.message) }
      setMic('idle')
      return
    }
    try { stopRef.current = await startRecording(); setMic('rec') } catch { setMicNote(t.noMic) }
  }
  async function ask(e) {
    e.preventDefault()
    if (!q.trim() || busy) return
    setBusy(true); setA(t.wait)
    try {
      await read('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ doc_id: doc, question: q, lang }) }, setA)
    } catch (err) { setA(err.message) }
    setBusy(false)
  }
  return (
    <section className={card}>
      <form onSubmit={ask} className="flex gap-2">
        <input aria-label={t.doubt} placeholder={t.doubt} className="min-w-0 flex-1 rounded-lg border border-line bg-page p-2" value={q} onChange={e => setQ(e.target.value)} />
        <button type="button" onClick={toggleMic} disabled={!canSpeak || busy || mic === 'work'} aria-label={mic === 'rec' ? t.recording : t.speak} title={t.speak}
          className={`rounded-lg border px-3 disabled:opacity-40 ${mic === 'rec' ? 'animate-pulse border-red-600 bg-red-100 dark:bg-red-950' : 'border-line bg-surface'}`}><Icon name={mic === 'rec' ? 'stop' : 'mic'} /></button>
        <button className={primary} disabled={busy}>{t.ask}</button>
      </form>
      <p role="status" className="mt-2 text-sm text-muted">{mic === 'rec' ? t.recording : mic === 'work' ? t.working : micNote || (!canSpeak ? t.noVoiceModel : '')}</p>
      {a && <div className="mt-3 space-y-2"><Text>{a}</Text>{a !== t.wait && !busy && <Listen text={a} lang={lang} t={t} />}</div>}
    </section>
  )
}

function Quiz({ doc, index, lang, t, voice, title, auto, recall }) {
  const [state, setState] = useState('idle')
  const [qs, setQs] = useState([])
  const [picked, setPicked] = useState({})
  const m = useMic(lang, t)
  const [heard, setHeard] = useState('')
  const [asking, setAsking] = useState(-1)
  async function start() {
    setState('loading'); setPicked({})
    try {
      setQs(await (await api(`/api/documents/${doc}/quiz/${index}?lang=${lang}${recall ? '&recall=true' : ''}`, { method: 'POST' })).json())
      setState('ready')
    } catch { setState('error') }
  }
  useEffect(() => { if (auto) start() }, [])
  const done = qs.length > 0 && Object.keys(picked).length === qs.length
  const score = qs.filter((q, i) => picked[i] === q.answer).length
  const [finishedLesson, setFinishedLesson] = useState(false)
  useEffect(() => {
    if (!done || recall) return
    progress.save(doc, index, title, score, qs.length)
    setFinishedLesson(Boolean(progress.get(doc, index).done) && score === qs.length)
  }, [done])
  const pick = (i, text) => { const k = matchOption(text, qs[i].options); if (k < 0) setHeard(t.noOption); else { setHeard(''); setPicked(p => ({ ...p, [i]: k })) } }
  return (
    <section className={`${card} space-y-4`}>
      <h3 className="text-sm font-semibold uppercase tracking-wide text-accent">{recall ? t.recallTitle : t.quizTitle}</h3>
      {(state === 'idle' || state === 'error') && (
        <>
          {state === 'error' && <p role="alert" className="text-red-700 dark:text-red-300">{t.quizError}</p>}
          <button className={primary} onClick={start}>{t.quizStart}</button>
        </>
      )}
      {state === 'loading' && <p role="status" className="text-muted">{t.quizLoading}</p>}
      {state === 'ready' && qs.map((q, i) => (
        <div key={i} className="space-y-2">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <p className="font-semibold">{i + 1}. {q.q}</p>
            <span className="flex flex-wrap gap-2">
              <Listen text={`${q.q}. ${q.options.map((o, k) => `${String.fromCharCode(65 + k)}. ${o}`).join('. ')}`} lang={lang} t={t} />
              {picked[i] === undefined && <MicButton m={asking === i ? m : { ...m, mic: 'idle' }} onPress={() => setAsking(i)} onText={text => pick(i, text)} enabled={Boolean(voice?.[lang]) && (m.mic === 'idle' || asking === i)} t={t} label={t.sayAnswer} />}
            </span>
          </div>
          {asking === i && picked[i] === undefined && (m.mic !== 'idle' || m.note || heard) && <p role="status" className="text-sm text-muted">{micStatus(m, t) || heard}</p>}
          <div className="grid gap-2">
            {q.options.map((o, k) => {
              const chosen = picked[i] !== undefined
              const style = !chosen ? 'border-line bg-surface hover:border-accent hover:bg-soft'
                : k === q.answer ? 'border-green-600 bg-green-100 dark:bg-green-950'
                : picked[i] === k ? 'border-red-600 bg-red-100 dark:bg-red-950' : 'border-line bg-surface opacity-60'
              return <button key={k} disabled={chosen} onClick={() => setPicked(p => ({ ...p, [i]: k }))}
                className={`rounded-lg border p-2.5 text-left ${style}`}>{String.fromCharCode(65 + k)}. {o}</button>
            })}
          </div>
          {picked[i] !== undefined && <p className="text-sm"><b>{picked[i] === q.answer ? t.right : t.wrong}</b>{q.why && ` ${q.why}`}</p>}
        </div>
      ))}
      {done && (
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-lg font-semibold">{t.quizScore} {score} / {qs.length}</p>
          {finishedLesson && <p role="status" className="pop rounded-lg bg-soft p-2 font-semibold">{t.completedMsg}</p>}
          <button className={primary} onClick={() => { setPicked({}); setFinishedLesson(false) }}>{t.quizAgain}</button>
        </div>
      )}
    </section>
  )
}

function Book({ doc, name, lang, t, voice, jump, clearJump }) {
  const [topics, setTopics] = useState([])
  const [names, setNames] = useState(null)       // topic names in the chosen language
  const [ready, setReady] = useState(false)      // names finished (or not needed)
  const [open, setOpen] = useState(null)
  const [seen, setSeen] = useState(() => Object.entries(progress.all()[doc] || {}).filter(([, v]) => v.viewed).map(([k]) => +k))
  const [level, setLevel] = useState('normal')
  const handled = useRef(0)
  useEffect(() => {
    if (jump && jump.n !== handled.current && topics.length > jump.i) { handled.current = jump.n; clearJump?.(); setOpen(jump.i); setSeen(x => [...new Set([...x, jump.i])]) }
  }, [jump, topics.length])
  useEffect(() => {
    let live = true
    ;(async () => {
      try {
        const list = await (await api(`/api/documents/${doc}/roadmap`)).json()
        if (!live) return
        setTopics(list)
        let first = true
        await fetchTitles(doc, lang, tr => { setNames(tr); if (first) { first = false; setReady(true) } }, () => live)
      } catch { /* the original names stay */ }
      if (live) setReady(true)
    })()
    return () => { live = false }
  }, [doc, lang])
  const title = i => names?.[i] || topics[i]?.title
  // One generation at a time: names first, then the summary, and it pauses while a lesson is open.
  const summary = useStream(ready && open === null ? `/api/documents/${doc}/summary?lang=${lang}` : null, ready ? t.wait : t.translating)
  const lesson = useStream(open === null ? null : `/api/documents/${doc}/lesson/${open}?lang=${lang}&level=${level}`, t.wait)
  const [book, setBook] = useState(null)
  const [pointsTa, setPointsTa] = useState(null)       // null = still translating, false = failed
  useEffect(() => {
    setPointsTa(null)
    if (open === null || lang !== 'ta') return
    let live = true
    api(`/api/documents/${doc}/points/${open}`, { method: 'POST' }).then(r => r.json()).then(x => live && setPointsTa(x)).catch(() => live && setPointsTa(false))
    return () => { live = false }
  }, [doc, open, lang])
  useEffect(() => {
    setBook(null)
    if (open === null) return
    api(`/api/documents/${doc}/source/${open}`).then(r => r.json()).then(setBook).catch(() => {})
  }, [doc, open])
  useEffect(() => { if (open !== null && topics[open]) progress.view(doc, open, title(open)) }, [open, topics.length])
  const [chapter, setChapter] = useState(null)
  const chapters = [...new Map(topics.filter(x => x.chapter !== undefined).map(x => [x.chapter, x.chapter_title]))]
  const chapterName = c => names?.[topics.length + c] || chapters[c]?.[1]
  const inChapter = c => topics.map((x, i) => i).filter(i => topics[i].chapter === c)
  const step = (key, i, done, label, sublabel, onClick, first, expanded) => (
    <div key={key} className="flex w-full flex-col items-center">
      {!first && <span aria-hidden className="h-4 w-0.5 rounded bg-line" />}
      <button onClick={onClick} aria-expanded={expanded} className={`flex w-full items-center gap-3 lift rounded-xl border border-line p-3 text-left hover:border-accent ${done ? 'bg-soft' : 'bg-surface'}`}>
        <span className={`flex size-9 shrink-0 items-center justify-center rounded-full font-semibold shadow-sm ${done ? 'bg-green-600 text-white' : 'grad'}`}>{done ? '✓' : i}</span>
        <span className="min-w-0 flex-1"><span className="block font-semibold">{label}</span>{sublabel && <span className="block text-xs text-muted">{sublabel}</span>}</span>
        {expanded !== undefined && <span aria-hidden>{expanded ? '▾' : '▸'}</span>}
      </button>
    </div>
  )
  const topicStep = (i, k) => step(i, k + 1, seen.includes(i), title(i), names?.[i] && names[i] !== topics[i].title ? `${t.original}: ${topics[i].title}` : '', () => go(i), k === 0)
  const go = i => { setChapter(topics[i]?.chapter ?? null); setOpen(i); setLevel('normal'); setSeen(s => [...new Set([...s, i])]); window.scrollTo(0, 0) }

  if (open !== null) return (
    <>
      <button className="w-fit font-semibold text-accent underline" onClick={() => setOpen(null)}>{t.back}</button>
      <article className={card}>
        <p className="text-sm text-muted">{t.lesson} {open + 1} · {t.page} {topics[open].pages.join(', ')}</p>
        <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
          <h2 className="text-2xl font-semibold tracking-tight">{title(open)}</h2>
          {lesson !== t.wait && <Listen text={lesson} lang={lang} t={t} />}
        </div>
        <div className="mb-3"><Choice label={t.explain} value={level} onChange={setLevel} options={[['simple', t.simpler], ['normal', t.normal], ['detailed', t.detailed]]} small /></div>
        <Text>{lesson}</Text>
      </article>
      {book?.points.length > 0 && (
        <section className={card}>
          <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-accent">{t.points}</h3>
          {lang === 'ta' && pointsTa === null
            ? <p role="status" className="text-muted">{t.translatingPoints}</p>
            : <ul className="list-disc space-y-1 pl-5">{(pointsTa || book.points).map((x, i) => <li key={i}>{x}</li>)}</ul>}
        </section>
      )}
      <Doubt key={open} doc={doc} lang={lang} t={t} voice={voice} />
      <Quiz key={`${doc}-${open}-${lang}`} doc={doc} index={open} lang={lang} t={t} voice={voice} title={title(open)} />
      {open + 1 < topics.length && <button className={`${primary} self-end`} onClick={() => go(open + 1)}>{t.next}</button>}
    </>
  )
  return (
    <>
      <section className="grad rise relative overflow-hidden rounded-2xl p-6 shadow-lg">
        <span aria-hidden className="absolute -top-10 -right-8 size-44 rounded-full bg-white/15" />
        <span aria-hidden className="absolute -bottom-14 right-24 size-36 rounded-full bg-white/10" />
        <p className="relative text-sm opacity-90">{t.hello}</p>
        <h1 className="relative truncate text-2xl font-semibold tracking-tight">{name}</h1>
        <div className="relative mt-4 max-w-md">
          <div className="h-2 overflow-hidden rounded-full bg-white/30"><div className="h-full rounded-full bg-white transition-all duration-700" style={{ width: `${topics.length ? Math.round(100 * seen.length / topics.length) : 0}%` }} /></div>
          <p className="mt-1 text-sm opacity-90">{seen.length} / {topics.length} {t.visited}</p>
        </div>
      </section>
      <section className={card}>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-accent">{t.summary}</h2>
        <Text>{summary}</Text>
      </section>
      <h2 className="pt-2 text-center text-sm font-semibold uppercase tracking-wide text-muted">{t.road}</h2>
      {!ready && <p role="status" className="text-center text-sm text-muted">{t.translating}</p>}
      <div className="mx-auto flex w-full max-w-3xl flex-col">
        {!chapters.length && topics.map((x, i) => topicStep(i, i))}
        {chapters.map(([c], k) => {
          const list = inChapter(c), read = list.filter(i => seen.includes(i)).length
          return (
            <div key={c}>
              {step(c, k + 1, read === list.length, chapterName(c), `${read} / ${list.length} ${t.visited}`, () => setChapter(chapter === c ? null : c), k === 0, chapter === c)}
              {chapter === c && <div className="ml-4 mt-2 border-l-2 border-accent pl-4">{list.map(topicStep)}</div>}
            </div>
          )
        })}
      </div>
    </>
  )
}

const HUES = { maths: '#3b82f6', science: '#10b981', social: '#f59e0b', tamil: '#ef4444', english: '#8b5cf6', computer: '#06b6d4', other: '#64748b' }
const hue = id => HUES[id] || `hsl(${[...id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7)} 60% 50%)`
const subjectLabel = (t, id) => t['s_' + id] || id

// Loads a book's topics (with names in the chosen language) for the Quizzes page.
function useTopics(doc, lang) {
  const [list, setList] = useState([])
  useEffect(() => {
    let live = true
    setList([])
    if (!doc) return
    ;(async () => {
      try {
        const topics = await (await api(`/api/documents/${doc}/roadmap`)).json()
        if (live) setList(topics.map(x => x.title))
        await fetchTitles(doc, lang, names => { if (Array.isArray(names)) setList(topics.map((x, i) => names[i] || x.title)) }, () => live)
      } catch { /* original names stay */ }
    })()
    return () => { live = false }
  }, [doc, lang])
  return list
}

const mark = (t, score) => [t.notYet, t.partly, t.full][score]

function Written({ doc, index, lang, t, voice, title }) {
  const [qs, setQs] = useState(null)
  const [error, setError] = useState(false)
  const [answers, setAnswers] = useState({})
  const [results, setResults] = useState({})
  const [busy, setBusy] = useState(-1)
  const [asking, setAsking] = useState(-1)
  const m = useMic(lang, t)
  useEffect(() => {
    let live = true
    api(`/api/documents/${doc}/written/${index}?lang=${lang}`, { method: 'POST' }).then(r => r.json()).then(x => live && setQs(x)).catch(() => live && setError(true))
    return () => { live = false }
  }, [doc, index, lang])
  const finished = qs && Object.keys(results).length === qs.length
  const [won, setWon] = useState(false)
  useEffect(() => {
    if (!finished) return
    const got = Object.values(results).reduce((a, r) => a + Math.max(r.score, 0), 0)
    progress.save(doc, index, title, got, qs.length * 2)
    setWon(Boolean(progress.get(doc, index).done) && got === qs.length * 2)
  }, [finished])
  async function check(i) {
    setBusy(i)
    try {
      const r = await (await api('/api/evaluate', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: qs[i].q, ideal: qs[i].ideal, answer: answers[i] || '', lang }) })).json()
      setResults(x => ({ ...x, [i]: r }))
    } catch (e) { setResults(x => ({ ...x, [i]: { score: -1, feedback: e.message } })) }
    setBusy(-1)
  }
  if (error) return <p role="alert" className="text-red-700 dark:text-red-300">{t.quizError}</p>
  if (!qs) return <p role="status" className="text-muted">{t.made}</p>
  const total = Object.values(results).reduce((a, r) => a + Math.max(r.score, 0), 0)
  return (
    <div className="space-y-5">
      {qs.map((q, i) => {
        const r = results[i]
        return (
          <div key={i} className="space-y-2">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <p className="font-semibold">{i + 1}. {q.q}</p>
              <Listen text={q.q} lang={lang} t={t} />
            </div>
            <textarea aria-label={`${t.yourAnswer} ${i + 1}`} placeholder={t.yourAnswer} rows={3} disabled={Boolean(r)} value={answers[i] || ''}
              onChange={e => setAnswers(a => ({ ...a, [i]: e.target.value }))} className="w-full rounded-lg border border-line bg-page p-2" />
            {!r && (
              <div className="flex flex-wrap items-center gap-2">
                <MicButton m={asking === i ? m : { ...m, mic: 'idle' }} onPress={() => setAsking(i)} onText={text => setAnswers(a => ({ ...a, [i]: ((a[i] || '') + ' ' + text).trim() }))}
                  enabled={Boolean(voice?.[lang]) && (m.mic === 'idle' || asking === i)} t={t} label={t.sayAnswer} />
                <button className={primary} disabled={busy >= 0 || !(answers[i] || '').trim()} onClick={() => check(i)}>{busy === i ? t.checking : t.check}</button>
                {asking === i && (m.mic !== 'idle' || m.note) && <span role="status" className="text-sm text-muted">{micStatus(m, t)}</span>}
              </div>
            )}
            {r && (
              <div className={`space-y-1 rounded-lg border p-3 ${r.score === 2 ? 'border-green-600 bg-green-100 dark:bg-green-950' : r.score === 1 ? 'border-amber-600 bg-amber-100 dark:bg-amber-950' : 'border-red-600 bg-red-100 dark:bg-red-950'}`}>
                {r.score >= 0 && <p className="font-semibold">{mark(t, r.score)}</p>}
                <p>{r.feedback}</p>
                {r.score >= 0 && <p className="text-sm"><b>{t.ideal}:</b> {q.ideal}</p>}
                <Listen text={`${r.score >= 0 ? mark(t, r.score) + '. ' : ''}${r.feedback}`} lang={lang} t={t} />
              </div>
            )}
          </div>
        )
      })}
      {finished && <p className="text-lg font-semibold">{t.total}: {total} / {qs.length * 2}. <span className="text-sm font-normal text-muted">{t.done}</span></p>}
      {won && <p role="status" className="pop rounded-lg bg-soft p-2 font-semibold">{t.completedMsg}</p>}
    </div>
  )
}

function Quizzes({ t, lang, docs, doc, setDoc, voice, openLesson, goLibrary }) {
  const names = useTopics(doc, lang)
  const [index, setIndex] = useState(0)
  const [kind, setKind] = useState('mcq')
  const [run, setRun] = useState(null)
  useEffect(() => { setRun(null); setIndex(0) }, [doc, lang])
  if (!docs.length) return (
    <section className={`${card} space-y-3 text-center`}><p>{t.quizEmpty}</p><button className={primary} onClick={goLibrary}>{t.goLib}</button></section>)
  const mine = progress.all()[doc] || {}
  const weak = Object.entries(mine).filter(([, v]) => v.of && !v.done && v.got / v.of < 0.6).sort((a, b) => a[1].got / a[1].of - b[1].got / b[1].of)
  const select = 'w-full rounded-lg border border-line bg-page p-2'
  return (
    <>
      <h1 className="grad-text text-2xl font-semibold tracking-tight">{t.quizzes}</h1>
      <section className={`${card} space-y-3`}>
        <label className="block space-y-1"><span className="font-semibold">{t.book}</span>
          <select className={select} value={doc} onChange={e => setDoc(e.target.value)}>{docs.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
        <label className="block space-y-1"><span className="font-semibold">{t.topic}</span>
          <select className={select} value={index} onChange={e => { setIndex(+e.target.value); setRun(null) }}>
            {names.map((n, i) => <option key={i} value={i}>{i + 1}. {n}</option>)}</select></label>
        <div className="space-y-1"><span className="font-semibold">{t.kind}</span>
          <Choice label={t.kind} value={kind} onChange={v => { setKind(v); setRun(null) }} options={[['mcq', t.mcq], ['written', t.written]]} /></div>
        <button className={primary} disabled={!names.length} onClick={() => setRun({ kind, index, n: Date.now() })}>{t.begin}</button>
      </section>
      {run && (
        <section className={`${card} space-y-4`}>
          <h2 className="text-sm font-semibold uppercase tracking-wide text-accent">{names[run.index]}</h2>
          {run.kind === 'mcq'
            ? <Quiz key={run.n} auto doc={doc} index={run.index} lang={lang} t={t} voice={voice} title={names[run.index]} />
            : <Written key={run.n} doc={doc} index={run.index} lang={lang} t={t} voice={voice} title={names[run.index]} />}
        </section>
      )}
      <section className={`${card} space-y-2`}>
        <h2 className="text-sm font-semibold uppercase tracking-wide text-accent">{t.reviseTitle}</h2>
        {!weak.length && <p className="text-muted">{t.reviseNone}</p>}
        <ul className="space-y-2">
          {weak.map(([i, v]) => (
            <li key={i} className="flex flex-wrap items-center gap-3">
              <span className="min-w-0 flex-1">{names[i] || v.title} <span className="text-sm text-muted">({v.got}/{v.of})</span></span>
              <button className={primary} onClick={() => openLesson(doc, +i)}>{t.revise}</button>
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}

function Subjects({ t, docs, subjects, picked, setPicked, openBook, openQuiz, addSubject, removeSubject, custom }) {
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [err, setErr] = useState('')
  const counts = Object.fromEntries(subjects.map(([id]) => [id, docs.filter(d => (d.subject || 'other') === id).length]))
  const list = docs.filter(d => (d.subject || 'other') === picked)
  async function submit(e) {
    e.preventDefault()
    try { await addSubject(name); setName(''); setAdding(false); setErr('') } catch (x) { setErr(x.message) }
  }
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="grad-text text-2xl font-semibold tracking-tight">{t.subjects}</h1>
        <button className={`${primary} inline-flex items-center gap-1.5`} onClick={() => setAdding(a => !a)}><Icon name="plus" className="size-4" />{t.addSubject}</button>
      </div>
      {adding && (
        <form onSubmit={submit} className={`${card} rise flex flex-wrap items-center gap-2`}>
          <input autoFocus aria-label={t.newSubject} placeholder={t.newSubject} maxLength={30} value={name} onChange={e => setName(e.target.value)} className="min-w-0 flex-1 rounded-lg border border-line bg-page p-2" />
          <button className={primary} disabled={name.trim().length < 2}>{t.add}</button>
          {err && <p role="alert" className="w-full text-sm text-red-700 dark:text-red-300">{err}</p>}
        </form>
      )}
      <div className="stagger grid grid-cols-2 gap-3 md:grid-cols-4">
        {subjects.map(([id]) => (
          <button key={id} onClick={() => setPicked(id)} aria-pressed={picked === id}
            style={{ borderTop: `4px solid ${hue(id)}` }} className={`${card} lift relative flex flex-col items-center gap-1 text-center ${picked === id ? 'ring-2 ring-accent' : ''}`}>
            <span aria-hidden style={{ backgroundImage: `linear-gradient(135deg, ${hue(id)}, color-mix(in srgb, ${hue(id)} 60%, black))` }} className="flex size-12 items-center justify-center rounded-xl text-xl font-semibold text-white shadow-md">{[...subjectLabel(t, id)][0]}</span>
            <span className="font-semibold">{subjectLabel(t, id)}</span>
            <span className="text-sm text-muted">{counts[id]}</span>
          </button>
        ))}
      </div>
      {picked && (
        <section className={`${card} rise space-y-2`}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-accent">{subjectLabel(t, picked)}</h2>
            {custom.includes(picked) && <button className="text-sm text-red-600 underline dark:text-red-400" onClick={() => removeSubject(picked)}>{t.remove}</button>}
          </div>
          {!list.length && <p className="text-muted">{t.noSubject}</p>}
          <ul className="space-y-2">
            {list.map(d => (
              <li key={d.id} className="flex flex-wrap items-center gap-3">
                <span className="min-w-0 flex-1 truncate font-semibold">{d.name}</span>
                <button className={primary} onClick={() => openBook(d.id)}>{t.open}</button>
                <button className="rounded-lg border border-accent px-4 py-2 font-semibold" onClick={() => openQuiz(d.id)}>{t.openQuiz}</button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}

// Lessons the student has finished with a fully correct quiz, each with a 5-question recall quiz.
function Completed({ t, lang, docs, voice, openLesson, goLearn }) {
  const [recall, setRecall] = useState(null)       // `${doc}:${index}` of the open recall quiz
  const all = progress.all()
  const groups = docs.map(d => [d, Object.entries(all[d.id] || {}).filter(([, v]) => v.done).sort((a, b) => a[0] - b[0])]).filter(([, l]) => l.length)
  const total = groups.reduce((n, [, l]) => n + l.length, 0)
  return (
    <>
      <h1 className="grad-text text-2xl font-semibold tracking-tight">{t.completed}</h1>
      {!groups.length && <section className={`${card} space-y-3 text-center`}><p>{t.completedNone}</p><button className={primary} onClick={goLearn}>{t.learn}</button></section>}
      {total > 0 && <p className="flex items-center gap-2 text-muted"><Icon name="completed" className="size-4" />{total} {t.lessonsDone}</p>}
      {groups.map(([d, list]) => (
        <section key={d.id} className={`${card} rise space-y-3`}>
          <h2 className="truncate text-lg font-semibold">{d.name}</h2>
          <ul className="space-y-3">
            {list.map(([i, v]) => {
              const key = `${d.id}:${i}`
              return (
                <li key={i} className="space-y-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-full bg-green-600 font-semibold text-white">✓</span>
                    <span className="min-w-0 flex-1 font-semibold">{v.title}</span>
                    <button className="rounded-lg border border-accent px-3 py-1 text-sm font-semibold" onClick={() => openLesson(d.id, +i)}>{t.reviewLesson}</button>
                    <button className={`${button} grad text-sm shadow-sm hover:brightness-110`} onClick={() => setRecall(r => r === key ? null : key)} aria-expanded={recall === key}>{recall === key ? t.close : t.recall}</button>
                  </div>
                  {recall === key && (
                    <div className="rise rounded-xl border border-line bg-page p-3">
                      <Quiz key={key + lang} auto recall doc={d.id} index={+i} lang={lang} t={t} voice={voice} title={v.title} />
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </>
  )
}

// The "?" helper: say or type a command ("take me to the quiz page", "dark mode", "lesson 3") or ask any question about the book.
function Helper({ t, lang, voice, doc, act }) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [said, setSaid] = useState('')
  const [busy, setBusy] = useState(false)
  const m = useMic(lang, t)
  useEffect(() => {
    if (!open) return
    const key = e => { if (e.key === 'Escape') setOpen(false) }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [open])
  const say = msg => { if (synth && pickVoice(lang)) speak(msg, lang) }
  async function run(input) {
    const q = input.trim()
    if (!q || busy) return
    setText('')
    const result = act(q)
    if (result) { say(result); setSaid(''); setOpen(false); return }       // navigation: go there straight away
    if (!doc) { setSaid(t.noBook); say(t.noBook); return }
    setBusy(true); setSaid(t.wait)
    let final = ''
    try {
      await read('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ doc_id: doc, question: q, lang }) }, x => { final = x; setSaid(x) })
      say(final)
    } catch (e) { setSaid(e.message) }
    setBusy(false)
  }
  const submit = e => { e.preventDefault(); run(text) }
  const canSpeak = Boolean(voice?.[lang])
  return (
    <>
      <button onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label={t.helper} title={t.helper}
        className="fixed right-5 bottom-5 z-40 flex size-12 items-center justify-center rounded-full grad text-xl font-semibold shadow-lg transition hover:scale-110 active:scale-95">?
      </button>
      {open && (
        <div className="fade fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4 backdrop-blur-md" onMouseDown={e => { if (e.target === e.currentTarget) setOpen(false) }}>
          <section role="dialog" aria-modal="true" aria-label={t.helperTitle} className="pop max-h-[90vh] w-[min(34rem,100%)] overflow-y-auto rounded-3xl border border-line bg-surface shadow-2xl">
            <div className="grad relative flex items-start justify-between gap-3 overflow-hidden p-5">
              <span aria-hidden className="absolute -top-8 -right-6 size-32 rounded-full bg-white/15" />
              <h2 className="relative text-xl font-semibold">{t.helperTitle}</h2>
              <button onClick={() => setOpen(false)} aria-label={t.closeHelper} className="relative flex size-9 items-center justify-center rounded-full text-2xl hover:bg-white/20">×</button>
            </div>
            <div className="space-y-4 p-6">
              <div className="flex flex-col items-center gap-2">
                <span className="relative">
                  {m.mic === 'rec' && <span aria-hidden className="absolute inset-0 animate-ping rounded-full bg-red-500/40" />}
                  <button type="button" onClick={() => m.toggle(run)} disabled={!canSpeak || busy || m.mic === 'work'} aria-label={m.mic === 'rec' ? t.recording : t.speak} title={t.speak}
                    className={`relative flex size-20 items-center justify-center rounded-full text-white shadow-lg transition hover:scale-105 active:scale-95 disabled:opacity-40 ${m.mic === 'rec' ? 'bg-red-500' : 'grad'}`}><Icon name={m.mic === 'rec' ? 'stop' : 'mic'} className="size-9" /></button>
                </span>
                <p role="status" className="min-h-6 text-center text-sm text-muted">{micStatus(m, t) || (canSpeak ? t.tapMic : t.noVoiceModel)}</p>
              </div>
              <form onSubmit={submit} className="flex gap-2">
                <input aria-label={t.helper} placeholder={t.helper} value={text} onChange={e => setText(e.target.value)} className="min-w-0 flex-1 rounded-lg border border-line bg-page p-2.5" />
                <button disabled={busy} className={primary}>{t.go}</button>
              </form>
              {said ? <div className="rise rounded-xl bg-soft p-4"><Text>{said}</Text></div> : (
                <div className="space-y-2">
                  <p className="text-sm text-muted">{t.tryThese}</p>
                  <div className="flex flex-wrap gap-2">
                    {[t.ex1, t.ex2, t.ex3, t.ex4].map(x => <button key={x} onClick={() => run(x)} className="rounded-full border border-line bg-page px-3 py-1 text-sm hover:border-accent hover:bg-soft">{x}</button>)}
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </>
  )
}

// A small, original drawing of Thiruvalluvar (white beard, hair knot, ash marks) for the button.
function Valluvar({ className = 'size-9' }) {
  return (
    <svg aria-hidden viewBox="0 0 48 48" className={className}>
      <circle cx="24" cy="24" r="24" fill="#fde68a" />
      <path d="M6 48c1-9 8-13 18-13s17 4 18 13z" fill="#f8fafc" />
      <path d="M17 33c3 3 11 3 14 0l-2 4h-10z" fill="#e2e8f0" />
      <circle cx="24" cy="9.5" r="4.6" fill="#374151" />
      <path d="M15.5 20c0-6 3.6-9 8.5-9s8.5 3 8.5 9v3H15.5z" fill="#4b5563" />
      <ellipse cx="24" cy="23.5" rx="8.2" ry="9.4" fill="#e9b88b" />
      <path d="M15.8 22.5c1 .5 2.2.7 3 .2M32.2 22.5c-1 .5-2.2.7-3 .2" stroke="#374151" strokeWidth="1.3" fill="none" strokeLinecap="round" />
      <circle cx="20.4" cy="24.2" r="1" fill="#1f2937" /><circle cx="27.6" cy="24.2" r="1" fill="#1f2937" />
      <path d="M20.6 17.8h6.8M21.6 19.6h4.8" stroke="#f8fafc" strokeWidth="1.2" strokeLinecap="round" />
      <path d="M15.6 25c-.4 8 3.6 14.6 8.4 17 4.8-2.4 8.8-9 8.4-17-1.6 3-4.8 4.6-8.4 4.6S17.2 28 15.6 25z" fill="#f8fafc" stroke="#cbd5e1" strokeWidth=".8" />
      <path d="M21 29.5c1.6 1 4.4 1 6 0" stroke="#94a3b8" strokeWidth="1" fill="none" strokeLinecap="round" />
    </svg>
  )
}

// Thirukkural of the day: the same couplet all day, with its meaning in Tamil and English.
function KuralButton({ t, lang, voice }) {
  const [open, setOpen] = useState(false)
  const [k, setK] = useState(null)
  const [error, setError] = useState(false)
  useEffect(() => {
    if (!open || k) return
    let live = true
    ;(async () => {
      try {
        const first = await (await api('/api/kural')).json()
        if (!live) return
        setK(first)
        if (!first.ta_meaning) {
          try {
            const r = await api(`/api/kural/meaning?n=${first.n}`, { method: 'POST' })
            const { ta_meaning } = await r.json()
            if (live) setK(x => ({ ...x, ta_meaning }))
          } catch { if (live) setK(x => ({ ...x, ta_failed: true })) }
        }
      } catch { if (live) setError(true) }
    })()
    return () => { live = false }
  }, [open])
  useEffect(() => {
    if (!open) return
    const key = e => { if (e.key === 'Escape') setOpen(false) }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [open])
  return (
    <>
      <button onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label={t.kuralOpen} title={t.kuralOpen}
        className="fixed top-3 right-3 z-40 flex size-12 items-center justify-center rounded-full border-2 border-white bg-surface p-0.5 shadow-lg transition hover:scale-110 active:scale-95">
        <Valluvar className="size-full" />
      </button>
      {open && (
        <div className="fade fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4 backdrop-blur-md" onMouseDown={e => { if (e.target === e.currentTarget) setOpen(false) }}>
          <section role="dialog" aria-modal="true" aria-label={t.kuralTitle} className="pop max-h-[90vh] w-[min(34rem,100%)] overflow-y-auto rounded-3xl border border-line bg-surface shadow-2xl">
            <div className="grad relative flex items-start justify-between gap-3 overflow-hidden p-5">
              <span aria-hidden className="absolute -top-8 -right-6 size-32 rounded-full bg-white/15" />
              <div className="relative flex items-center gap-3">
                <Valluvar className="size-11 shrink-0 rounded-full border-2 border-white/80" />
                <div><h2 className="text-xl font-semibold">{t.kuralTitle}</h2>
                  {k && <p className="text-sm opacity-90">{t.kuralChapter}: {k.ch} · {k.che}</p>}</div>
              </div>
              <button onClick={() => setOpen(false)} aria-label={t.closeHelper} className="relative flex size-9 items-center justify-center rounded-full text-2xl hover:bg-white/20">×</button>
            </div>
            <div className="space-y-4 p-6">
              {error && <p role="alert" className="text-red-700 dark:text-red-300">{t.quizError}</p>}
              {!k && !error && <p role="status" className="text-muted">{t.wait}</p>}
              {k && (
                <>
                  <div className="rise rounded-xl bg-soft p-4 text-center">
                    <p className="text-sm font-semibold text-accent">{k.n} / 1330</p>
                    <p className="mt-1 text-xl font-semibold leading-relaxed">{k.ta[0]}<br />{k.ta[1]}</p>
                    <div className="mt-2 flex justify-center"><Listen text={`${k.ta[0]}. ${k.ta[1]}`} lang="ta" t={t} /></div>
                  </div>
                  <div><h3 className="mb-1 text-sm font-semibold uppercase tracking-wide text-accent">{t.kuralIn}</h3><p className="italic">{k.en}</p></div>
                  <div><h3 className="mb-1 text-sm font-semibold uppercase tracking-wide text-accent">{t.kuralMeaningEn}</h3><p>{k.mean}.</p></div>
                  <div><h3 className="mb-1 text-sm font-semibold uppercase tracking-wide text-accent">{t.kuralMeaningTa}</h3>
                    {k.ta_meaning ? <p>{k.ta_meaning}</p> : <p role="status" className="text-muted">{k.ta_failed ? t.kuralNoTa : t.kuralWriting}</p>}</div>
                </>
              )}
            </div>
          </section>
        </div>
      )}
    </>
  )
}

function Library({ t, docs, doc, setDoc, busy, note, upload, remove, openBook, subject, setSubject, changeSubject, subjects, addSubject, online }) {
  const pickSubject = async (value, set) => {
    if (value !== '__new') return set(value)
    const name = prompt(t.newSubject)
    if (name) { try { set(await addSubject(name)) } catch (e) { alert(e.message) } }
  }
  return (
    <>
      <h1 className="grad-text text-2xl font-semibold tracking-tight">{t.library}</h1>
      {online && <p role="note" className="rounded-lg bg-soft p-3 text-sm">{t.onlineNote}</p>}
      <section className={`${card} flex flex-wrap items-center gap-3`}>
        <label className={`${primary} cursor-pointer ${busy ? 'opacity-50' : ''}`}>
          {t.upload}
          <input type="file" accept="application/pdf" className="sr-only" onChange={upload} disabled={busy} />
        </label>
        <label className="flex items-center gap-2 text-sm"><span className="font-semibold">{t.subjectOf}</span>
          <select value={subject} onChange={e => pickSubject(e.target.value, setSubject)} className="rounded-lg border border-line bg-page p-2">
            <option value="">{t.subjectAuto}</option>{subjects.map(([id]) => <option key={id} value={id}>{subjectLabel(t, id)}</option>)}<option value="__new">{t.newOption}</option></select></label>
        {note && <p role="status" className="text-sm text-muted">{note}</p>}
      </section>
      {!docs.length && <p className="text-muted">{t.none}</p>}
      <ul className="space-y-2">
        {docs.map(d => (
          <li key={d.id} className={`${card} flex flex-wrap items-center gap-3 ${d.id === doc ? 'border-accent' : ''}`}>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{d.name}</span>
              <span className="text-sm text-muted">{d.pages} {t.pages}</span>
            </span>
            <select aria-label={t.subjectOf} value={d.subject || 'other'} onChange={e => pickSubject(e.target.value, v => changeSubject(d.id, v))} className="rounded-lg border border-line bg-page p-2 text-sm">
              {subjects.map(([id]) => <option key={id} value={id}>{subjectLabel(t, id)}</option>)}<option value="__new">{t.newOption}</option></select>
            <button className={primary} onClick={() => openBook(d.id)} disabled={busy}>{t.open}</button>
            <button className="text-sm text-red-600 underline dark:text-red-400" onClick={() => remove(d.id)} disabled={busy}>{t.remove}</button>
          </li>
        ))}
      </ul>
    </>
  )
}

function Choice({ label, value, options, onChange, small }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {options.map(([v, text]) => (
        <button key={v} role="radio" aria-checked={value === v} onClick={() => onChange(v)}
          className={`rounded-lg border font-medium ${small ? 'px-3 py-1 text-sm' : 'px-4 py-2'} ${value === v ? 'border-accent bg-soft' : 'border-line bg-surface'}`}>{text}</button>
      ))}
    </div>
  )
}

function Settings({ t, lang, setLang, mode, setMode, accent, setAccent, size, setSize, speed, setSpeed }) {
  const row = 'space-y-2'
  useVoices()
  const ta = pickVoice('ta'), en = pickVoice('en')
  return (
    <>
      <h1 className="grad-text text-2xl font-semibold tracking-tight">{t.settings}</h1>
      <section className={`${card} space-y-6`}>
        <div className={row}><h2 className="font-semibold">{t.language}</h2>
          <Choice label={t.language} value={lang} onChange={setLang} options={[['ta', 'தமிழ்'], ['en', 'English']]} /></div>
        <div className={row}><h2 className="font-semibold">{t.mode}</h2>
          <Choice label={t.mode} value={mode} onChange={setMode} options={[['light', t.light], ['dark', t.dark], ['system', t.system]]} /></div>
        <div className={row}><h2 className="font-semibold">{t.color}</h2>
          <div role="radiogroup" aria-label={t.color} className="flex gap-3">
            {Object.entries(ACCENTS).map(([k, c]) => (
              <button key={k} role="radio" aria-checked={accent === k} aria-label={t['c_' + k]} title={t['c_' + k]} onClick={() => setAccent(k)}
                style={{ background: c }} className={`size-10 rounded-full ${accent === k ? 'ring-4 ring-ink ring-offset-2 ring-offset-surface' : ''}`} />
            ))}
          </div></div>
        <div className={row}><h2 className="font-semibold">{t.size}</h2>
          <Choice label={t.size} value={size} onChange={setSize} options={[['normal', t.normal], ['large', t.large]]} /></div>
        <div className={row}><h2 className="font-semibold">{t.speed}</h2>
          <Choice label={t.speed} value={speed} onChange={setSpeed} options={[['slow', t.slow], ['normal', t.normal], ['fast', t.fast]]} /></div>
        <div className={row}><h2 className="font-semibold">{t.voices}</h2>
          <p>தமிழ்: {ta ? `✓ ${ta.name}` : '✗'}</p>
          <p>English: {en ? `✓ ${en.name}` : '✗'}</p>
          {!ta && <p className="text-sm text-muted">{t.noTamilVoice}</p>}</div>
      </section>
    </>
  )
}

function App() {
  const [lang, setLangState] = useState(store.get('kalvi-lang', ''))
  const [mode, setModeState] = useState(store.get('kalvi-mode', 'system'))
  const [accent, setAccentState] = useState(store.get('kalvi-accent', 'teal'))
  const [size, setSizeState] = useState(store.get('kalvi-size', 'normal'))
  const [speed, setSpeedState] = useState(store.get('kalvi-speed', 'normal'))
  const [voice, setVoice] = useState(null)
  const [subject, setSubject] = useState('')
  const [picked, setPicked] = useState('')
  const [jump, setJump] = useState(null)
  const [custom, setCustom] = useState([])
  const [collapsed, setCollapsedState] = useState(store.get('kalvi-collapsed', '') === '1')
  const [menu, setMenu] = useState(false)
  const [toast, setToast] = useState('')
  const subjects = [...SUBJECTS, ...custom.map(n => [n])]
  const flash = msg => { setToast(msg); setTimeout(() => setToast(''), 2600) }
  const toggleMenu = () => {
    if (matchMedia('(min-width: 768px)').matches) { const v = !collapsed; store.set('kalvi-collapsed', v ? '1' : ''); setCollapsedState(v) } else setMenu(m => !m)
  }
  const [page, setPage] = useState('learn')
  const [docs, setDocs] = useState([])
  const [doc, setDoc] = useState('')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [ready, setReady] = useState(true)
  const [modelName, setModelName] = useState('')
  const [version, setVersion] = useState('')
  const [online, setOnline] = useState(false)
  const t = WORDS[lang || 'en']
  LANG = lang || 'en'
  const remember = (key, set) => v => { store.set(key, v); set(v) }
  const setLang = remember('kalvi-lang', setLangState), setMode = remember('kalvi-mode', setModeState)
  const setAccent = remember('kalvi-accent', setAccentState), setSize = remember('kalvi-size', setSizeState), setSpeed = remember('kalvi-speed', setSpeedState)

  speechRate = { slow: 0.8, normal: 1, fast: 1.2 }[speed] || 1

  useEffect(() => {
    const dark = matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const h = document.documentElement
      h.dataset.theme = mode === 'dark' || (mode === 'system' && dark.matches) ? 'dark' : 'light'
      h.dataset.accent = accent
      h.style.fontSize = size === 'large' ? '19px' : '16px'
    }
    apply()
    dark.addEventListener('change', apply)
    return () => dark.removeEventListener('change', apply)
  }, [mode, accent, size])

  const refresh = async (select) => {
    const list = await (await api('/api/documents')).json()
    setDocs(list)
    setDoc(d => select || (list.some(x => x.id === d) ? d : list[0]?.id || ''))
  }
  useEffect(() => {
    refresh().catch(e => setNote(e.message))
    fetch('/api/subjects').then(r => r.json()).then(x => setCustom(x.custom || [])).catch(() => {})
    const check = () => fetch('/api/health').then(r => r.json()).then(h => { setReady(h.model); setModelName(h.name || ''); setVersion(h.version || ''); setOnline(Boolean(h.online)); setVoice(h.voice || null) }).catch(() => setReady(false))
    check()
    const timer = setInterval(check, 5000)
    return () => clearInterval(timer)
  }, [])

  async function upload(e) {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    setBusy(true)
    try {
      const body = new FormData()
      body.append('file', file)
      const { id } = await (await api(`/api/documents?subject=${subject}`, { method: 'POST', body })).json()
      for (;;) {
        const s = await (await api(`/api/documents/${id}/status`)).json()
        if (s.status === 'ready') break
        if (s.status === 'error') throw new Error(s.error)
        setNote(`${t.reading} ${s.done} / ${s.total || '…'}`)
        await new Promise(r => setTimeout(r, 1000))
      }
      await refresh(id)
      setNote('')
      setPage('learn')
    } catch (err) { setNote(err.message) }
    setBusy(false)
  }

  async function addSubject(name) {
    const r = await api(`/api/subjects?name=${encodeURIComponent(name)}`, { method: 'POST' })
    const { custom: list } = await r.json()
    setCustom(list)
    return list[list.length - 1]
  }
  async function removeSubject(name) {
    if (!confirm(t.removeSubject)) return
    const { custom: list } = await (await api(`/api/subjects?name=${encodeURIComponent(name)}`, { method: 'DELETE' })).json()
    setCustom(list); setPicked(''); await refresh()
  }
  async function changeSubject(id, value) {
    await api(`/api/documents/${id}?subject=${value}`, { method: 'PATCH' })
    await refresh()
  }
  const openLesson = (id, i) => { setDoc(id); setPage('learn'); setJump({ i, n: Date.now() }) }

  // Commands for the "?" helper. Returns what to say back, or nothing if the words were a question for the book.
  const act = q => {
    const s = q.toLowerCase().replace(/[?.!,]/g, ' ').replace(/\s+/g, ' ').trim()
    const words = s.split(' ').length
    const asking = /^(what|why|how|who|when|where|which|explain|define|describe|tell me|எது|என்ன|ஏன்|எப்படி|யார்|எங்கே|விளக்கு)/.test(s) && !/(take me|go to|open)/.test(s)
    const verb = /(take me|go to|go back|open|show|navigate|switch to|bring up|head to|திற|செல்|போ\b|காட்டு|மாற்று|கொண்டு செல்)/.test(s)
    const pageWord = /\bpage\b|screen|section|பக்கம்/.test(s)
    const lesson = s.match(/(?:lesson|topic|பாடம்|தலைப்பு)\s*(?:number\s*)?(\d+)/) || s.match(/(\d+)\s*(?:ஆம்)?\s*(?:lesson|பாடம்|தலைப்பு)/)
    if (lesson && current && !asking) { openLesson(doc, +lesson[1] - 1); flash(`${t.opening} ${t.lesson} ${lesson[1]}`); return `${t.opening} ${t.lesson} ${lesson[1]}` }
    if (/dark|இருள்/.test(s) && !asking) { setMode('dark'); flash(t.modeSet); return t.modeSet }
    if (/(light|bright) (mode|theme)|ஒளி முறை/.test(s)) { setMode('light'); flash(t.modeSet); return t.modeSet }
    if (/(bigger|larger|large|big) (text|font|letters)|(text|font) (bigger|larger|size)|பெரிய எழுத்து|எழுத்தைப் பெரி/.test(s)) { setSize('large'); flash(t.sizeSet); return t.sizeSet }
    if (asking || !(verb || pageWord || words <= 3)) return null
    const go = (id, name, extra) => { setPage(id); extra?.(); flash(`${t.opening} ${name}`); return `${t.opening} ${name}` }
    const pages = [
      ['completed', /complete|finished|done|முடித்த|முடிந்த/, t.completed],
      ['quizzes', /quiz|exam|test|assessment|வினா|தேர்வு|கேள்வி/, t.quizzes],
      ['library', /librar|upload|நூலக|பதிவேற்ற/, t.library],
      ['settings', /setting|preference|அமைப்பு/, t.settings],
      ['subjects', /subject|பாடப்பிரிவு|பாடங்கள்/, t.subjects],
    ]
    for (const [id, re, name] of pages) if (re.test(s)) return go(id, name)
    const names = { maths: /math|கணிதம்/, science: /science|அறிவியல்/, social: /social|சமூக/, tamil: /\btamil\b|^தமிழ்/, english: /\benglish\b|ஆங்கிலம்/, computer: /computer|கணினி/ }
    for (const [id, re] of Object.entries(names)) if (re.test(s)) return go('subjects', subjectLabel(t, id), () => setPicked(id))
    for (const n of custom) if (s.includes(n.toLowerCase())) return go('subjects', n, () => setPicked(n))
    if (/learn|lesson|home|roadmap|study|கற்க|பாடம்|பாதை/.test(s)) return go('learn', t.learn)
    return null
  }

  async function remove(id) {
    if (!confirm(t.confirm)) return
    await api(`/api/documents/${id}`, { method: 'DELETE' })
    await refresh()
  }

  if (!lang) return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-6 p-4 text-center">
      <h1 className="text-4xl font-semibold tracking-tight text-accent">KALVI கல்வி</h1>
      <p className="text-lg">எந்த மொழியில் கற்க விரும்புகிறீர்கள்?<br />Which language do you want to learn in?</p>
      <div className="flex gap-4">
        <button className={`${primary} text-xl`} onClick={() => setLang('ta')}>தமிழ்</button>
        <button className={`${primary} text-xl`} onClick={() => setLang('en')}>English</button>
      </div>
    </main>
  )

  const nav = [['learn', 'learn', t.learn], ['subjects', 'subjects', t.subjects], ['quizzes', 'quizzes', t.quizzes], ['completed', 'completed', t.completed], ['library', 'library', t.library], ['settings', 'settings', t.settings]]
  const current = docs.find(d => d.id === doc)
  return (
    <div className="min-h-screen md:flex">
      <aside className={`border-b border-line bg-surface transition-[width] duration-300 ease-out md:sticky md:top-0 md:h-screen md:shrink-0 md:overflow-hidden md:border-r md:border-b-0 ${collapsed ? 'md:w-[4.5rem]' : 'md:w-64'}`}>
        <div className="flex items-center gap-2 p-2 md:p-3">
          <button onClick={toggleMenu} aria-label={collapsed || !menu ? t.show : t.hide} aria-expanded={collapsed ? false : true} title={t.menu}
            className="flex size-10 shrink-0 items-center justify-center rounded-lg transition hover:bg-soft active:scale-90"><Icon name="menu" className="size-6" /></button>
          <span aria-hidden className={`grad flex size-9 shrink-0 items-center justify-center rounded-xl font-semibold shadow-md ${collapsed ? 'md:hidden' : ''}`}>க</span>
          <p className={`whitespace-nowrap text-xl font-semibold tracking-tight ${collapsed ? 'md:hidden' : ''}`}>KALVI <span className="text-base text-accent">கல்வி</span></p>
        </div>
        <nav aria-label={t.menu} className={`${menu ? 'slide-down flex' : 'hidden'} flex-col gap-1 p-2 md:flex md:p-3`}>
          {nav.map(([id, icon, label]) => (
            <button key={id} onClick={() => { setPage(id); setMenu(false) }} aria-current={page === id ? 'page' : undefined} title={label}
              className={`flex items-center gap-3 rounded-lg px-3 py-2 text-left leading-tight font-semibold transition hover:translate-x-0.5 ${page === id ? 'grad shadow-md' : 'text-muted hover:bg-soft hover:text-ink'}`}>
              <Icon name={icon} /><span className={`min-w-0 ${collapsed ? 'md:hidden' : ''}`}>{label}</span>
            </button>
          ))}
        </nav>
        <p role="status" className={`hidden items-center gap-2 whitespace-nowrap px-6 py-3 text-sm text-muted md:absolute md:bottom-0 md:flex ${collapsed ? 'md:hidden' : ''}`}>
          <span aria-hidden className={`size-2.5 shrink-0 rounded-full ${ready ? 'bg-green-500' : 'bg-red-500'}`} />{ready ? `${t.up} · ${modelName}` : t.down}
        </p>
        <p className={`hidden px-6 pb-12 text-xs text-muted md:absolute md:bottom-0 md:block ${collapsed ? 'md:hidden' : ''}`}>{version}</p>
      </aside>
      <Helper t={t} lang={lang} voice={voice} doc={doc} act={act} />
      <KuralButton t={t} lang={lang} voice={voice} />
      {toast && <p role="status" className="pop fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-full grad px-5 py-2 font-semibold shadow-xl">{toast}</p>}
      <main key={page} className="page-in flex w-full min-w-0 flex-1 flex-col gap-4 p-4 md:px-8 md:pt-6">
        {!ready && <p className="rounded-lg bg-red-100 p-3 text-red-800 dark:bg-red-950 dark:text-red-200 md:hidden">{t.down}</p>}
        {page === 'settings' && <Settings {...{ t, lang, setLang, mode, setMode, accent, setAccent, size, setSize, speed, setSpeed }} />}
        {page === 'completed' && <Completed {...{ t, lang, docs, voice, openLesson }} goLearn={() => setPage('learn')} />}
        {page === 'subjects' && <Subjects {...{ t, docs, subjects, picked, setPicked, addSubject, removeSubject, custom }} openBook={id => { setDoc(id); setPage('learn') }} openQuiz={id => { setDoc(id); setPage('quizzes') }} />}
        {page === 'quizzes' && <Quizzes {...{ t, lang, docs, doc, setDoc, voice, openLesson }} goLibrary={() => setPage('library')} />}
        {page === 'library' && <Library {...{ t, docs, doc, setDoc, busy, note, upload, remove, subject, setSubject, changeSubject, subjects, addSubject, online }} openBook={id => { setDoc(id); setPage('learn') }} />}
        {page === 'learn' && (current
          ? <Book key={`${doc}-${lang}`} doc={doc} name={current.name} lang={lang} t={t} voice={voice} jump={jump} clearJump={() => setJump(null)} />
          : <section className={`${card} space-y-3 text-center`}><p>{t.pick}</p><button className={primary} onClick={() => setPage('library')}>{t.goLib}</button></section>)}
      </main>
    </div>
  )
}
createRoot(document.getElementById('root')).render(<StrictMode><App /></StrictMode>)
