import React, { useState } from 'react';
import { Copy, Sparkles } from 'lucide-react';
import type { Language } from '../types';
import { b } from '../i18n/translations';
import { isStaticHostedWithoutBackend, resolveApiUrl } from '../utils/deploymentConfig';
import { getFirebaseIdToken } from '../firebase';

export interface SmartTeachingAssistantPanelProps {
  lang: Language;
  defaultClass?: string;
  defaultSubject?: string;
}

type AssistantMode = 'questions' | 'lesson_plan' | 'parent_note';

function buildOfflineTemplate(input: {
  mode: AssistantMode;
  className: string;
  subject: string;
  topic: string;
  lang: Language;
}): string {
  const { mode, className, subject, topic, lang } = input;
  if (mode === 'questions') {
    return lang === 'bn'
      ? `প্রশ্নপত্র খসড়া — ${className} | বিষয়: ${subject}\nঅধ্যায় / টপিক: ${topic}\n\nক) সংক্ষিপ্ত প্রশ্ন (প্রতিটি ২ নম্বর):\n১. "${topic}" বলতে কী বোঝো? উদাহরণসহ লেখো।\n২. দৈনন্দিন জীবনে "${topic}"-এর ২টি ব্যবহার উল্লেখ করো।\n৩. "${topic}" সম্পর্কে সবচেয়ে গুরুত্বপূর্ণ নিয়মটি কী?\n\nখ) বহুনির্বাচনি (MCQ) খসড়া:\n১. "${topic}" কোন বিষয়ের অন্তর্গত?\n   (ক) ${subject}  (খ) সাধারণ জ্ঞান  (গ) ছবি আঁকা  (ঘ) খেলাধুলা\n\nগ) সৃজনশীল / বর্ণনামূলক প্রশ্ন (১০ নম্বর):\n১. "${topic}" বিষয়ে একটি বাস্তব উদাহরণ দিয়ে ধাপে ধাপে ব্যাখ্যা করো।`
      : `Question Draft — ${className} | Subject: ${subject}\nTopic: ${topic}\n\nA) Short Questions (2 marks each):\n1. Define "${topic}" with one clear example.\n2. Mention two real-life uses of "${topic}".\n3. What is the key rule to remember about "${topic}"?\n\nB) Multiple Choice Draft:\n1. "${topic}" primarily belongs to which subject?\n   (a) ${subject}  (b) General Knowledge  (c) Art  (d) Sports\n\nC) Descriptive Question (10 marks):\n1. Explain "${topic}" step-by-step using a practical classroom example.`;
  }
  if (mode === 'lesson_plan') {
    return lang === 'bn'
      ? `দৈনিক পাঠ পরিকল্পনা (৪০ মিনিট)\nশ্রেণি: ${className} | বিষয়: ${subject} | পাঠ: ${topic}\n\n• শিখনফল (০–৫ মি.): শিক্ষার্থীরা "${topic}"-এর মূল ধারণা ব্যাখ্যা করতে পারবে।\n• পূর্বজ্ঞান যাচাই (৫–১০ মি.): ২টি সহজ প্রশ্ন করে আগ্রহ তৈরি।\n• মূল উপস্থাপনা (১০–২৫ মি.): বোর্ডে উদাহরণ ও চিত্রসহ "${topic}" আলোচনা।\n• দলীয়/একক অনুশীলন (২৫–৩৫ মি.): পাঠ্যবইয়ের অনুশীলনী থেকে ২টি কাজ।\n• মূল্যায়ন ও বাড়ির কাজ (৩৫–৪০ মি.): মৌখিক প্রশ্নোত্তর ও সংক্ষিপ্ত বাড়ির কাজ প্রদান।`
      : `Daily Lesson Plan (40 Minutes)\nClass: ${className} | Subject: ${subject} | Topic: ${topic}\n\n• Learning Objective (0–5m): Students can explain the core concept of "${topic}".\n• Warm-up (5–10m): 2 quick questions to activate prior knowledge.\n• Core Teaching (10–25m): Board walkthrough and examples for "${topic}".\n• Practice (25–35m): 2 guided exercises from the textbook.\n• Recap & Homework (35–40m): Quick oral check and short text-only homework.`;
  }
  return lang === 'bn'
    ? `প্রিয় অভিভাবক,\nআসসালামু আলাইকুম। ${className}-এর "${subject}" বিষয়ের "${topic}" অংশে আপনার সন্তানের আরও নিয়মিত অনুশীলন প্রয়োজন। বাসায় প্রতিদিন ১৫–২০ মিনিট সময় দিয়ে পাঠটি পুনরাবৃত্তি করলে দ্রুত উন্নতি হবে। কোনো প্রয়োজনে বিদ্যালয়ে যোগাযোগ করার অনুরোধ রইলো।\n— শ্রেণি শিক্ষক`
    : `Dear Parent/Guardian,\nYour child would benefit from extra daily practice on "${topic}" in ${subject} (${className}). Reviewing this topic for 15–20 minutes each day at home will help build strong confidence. Please reach out through the school portal if you have any questions.\n— Class Teacher`;
}

export const SmartTeachingAssistantPanel: React.FC<SmartTeachingAssistantPanelProps> = ({
  lang,
  defaultClass = 'Class 5',
  defaultSubject = 'বাংলা',
}) => {
  const [mode, setMode] = useState<AssistantMode>('questions');
  const [className, setClassName] = useState(defaultClass);
  const [subject, setSubject] = useState(defaultSubject);
  const [topic, setTopic] = useState('');
  const [output, setOutput] = useState('');
  const [sourceLabel, setSourceLabel] = useState<'ai' | 'template' | null>(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim()) return;
    setLoading(true);
    setCopied(false);

    const canCallServer = !isStaticHostedWithoutBackend();
    if (canCallServer) {
      try {
        const token = await getFirebaseIdToken().catch(() => null);
        const resp = await fetch(resolveApiUrl('/api/ai/teaching-assistant'), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            mode,
            className: className.trim(),
            subject: subject.trim(),
            topic: topic.trim(),
            lang,
          }),
          signal: AbortSignal.timeout(15000),
        });
        if (resp.ok) {
          const data = (await resp.json()) as { text?: string; source?: string };
          if (data.text) {
            setOutput(data.text);
            setSourceLabel(data.source === 'gemini' ? 'ai' : 'template');
            setLoading(false);
            return;
          }
        }
      } catch {
        // Gracefully fall back to free offline template when server/API key is unavailable
      }
    }

    setOutput(
      buildOfflineTemplate({
        mode,
        className: className.trim() || defaultClass,
        subject: subject.trim() || defaultSubject,
        topic: topic.trim(),
        lang,
      })
    );
    setSourceLabel('template');
    setLoading(false);
  };

  const handleCopy = async () => {
    if (!output) return;
    try {
      await navigator.clipboard.writeText(output);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <section
      data-testid="smart-teaching-assistant-panel"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-3 text-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-teal-600 dark:text-teal-400" />
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            {b(
              'স্মার্ট টিচিং অ্যাসিস্ট্যান্ট (প্রশ্নপত্র, পাঠ পরিকল্পনা ও অভিভাবক বার্তা)',
              'Smart Teaching Assistant (Questions, Lesson Plan & Parent Note)',
              lang
            )}
          </h2>
        </div>
        {sourceLabel && (
          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
            {sourceLabel === 'ai'
              ? b('সার্ভার Gemini AI দ্বারা তৈরি', 'Generated via server Gemini AI', lang)
              : b('ফ্রি অফলাইন টেমপ্লেট', 'Free Offline Template', lang)}
          </span>
        )}
      </div>

      <form onSubmit={(e) => void handleGenerate(e)} className="grid grid-cols-1 sm:grid-cols-6 gap-2">
        <select
          value={mode}
          onChange={(e) => setMode(e.target.value as AssistantMode)}
          className="h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold"
        >
          <option value="questions">{b('প্রশ্নপত্র খসড়া', 'Question Draft', lang)}</option>
          <option value="lesson_plan">{b('পাঠ পরিকল্পনা', 'Lesson Plan', lang)}</option>
          <option value="parent_note">{b('অভিভাবক বার্তা', 'Parent Note', lang)}</option>
        </select>
        <input
          type="text"
          value={className}
          onChange={(e) => setClassName(e.target.value)}
          placeholder={b('শ্রেণি', 'Class', lang)}
          className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
        />
        <input
          type="text"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          placeholder={b('বিষয়', 'Subject', lang)}
          className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
        />
        <input
          type="text"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder={b('অধ্যায় বা টপিক লিখুন...', 'Enter chapter or topic...', lang)}
          required
          className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 sm:col-span-2"
        />
        <button
          type="submit"
          disabled={loading}
          className="h-9 px-3 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-semibold disabled:opacity-50 cursor-pointer"
        >
          {loading ? b('তৈরি হচ্ছে...', 'Generating...', lang) : b('তৈরি করুন', 'Generate', lang)}
        </button>
      </form>

      {output && (
        <div className="space-y-2">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
            >
              <Copy className="w-3 h-3" />
              <span>{copied ? b('কপি হয়েছে ✓', 'Copied ✓', lang) : b('কপি করুন', 'Copy', lang)}</span>
            </button>
          </div>
          <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-lg p-3 text-slate-800 dark:text-slate-200">
            {output}
          </pre>
        </div>
      )}
    </section>
  );
};
