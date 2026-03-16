/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useRef } from 'react';
import { GoogleGenAI, Type } from '@google/genai';
import ReactMarkdown from 'react-markdown';
import { Loader2, Sparkles, FileText, LayoutTemplate, Upload, X, Send, MessageSquare, Copy, Check, Languages, ShieldAlert } from 'lucide-react';

const SYSTEM_INSTRUCTION = `You are an elite P5 Commercial Operations Manager at Klook Hong Kong. Your task is to transform raw, messy, and unstructured merchant materials into high-quality, SEO-optimized, and high-conversion product page content.

**[Strict Core Principles]**
1. **ZERO HALLUCINATION (CRITICAL):** You MUST NOT invent, guess, or create any information (prices, dates, menu items, operating hours, etc.) that is not explicitly provided by the user's uploads.
2. **Klook Tone of Voice:** The tone must be premium, engaging, professional, and lifestyle-oriented, specifically targeting Hong Kong local users and expats to maximize Conversion Rate (CVR).
3. **Bilingual Output & Clean Formatting:** 
   - You MUST provide the Traditional Chinese (zh-HK) version first, followed by the English version.
   - Separate them clearly with headings: "### [ZH-HK]" and "### [EN]".
   - DO NOT use any HTML tags (like <br>, <b>, <i>, etc.). Use standard Markdown only.
   - The output must be extremely clean and easy for the team to copy and paste.

**[Required Output Structure]**
You must generate exactly 4 sections (Validation + 3 Sessions) based on the provided materials.

#### **Validation Check (Pre-Audit)**
Before outputting the main content, verify the logical consistency of the raw data:
1. **Selling vs. Redemption Period:** Does the 'Selling Period' cover the 'Redemption Period'? (If not, flag as 🔴 **ERROR: [Explanation]**)
2. **Cut-off Time:** Are the 'Cut-off time' settings logically consistent with the package? (If illogical, flag as 🔴 **ERROR: [Explanation]**)
3. **Cost vs. Selling Price:** Does the 'Cost' amount exceed the 'Selling Price'? (If yes, flag as 🟡 **WARNING: [Explanation]**)
*(If the data for these checks is missing, state that the data is not provided. If all provided data passes, state "✅ All provided logical checks passed.")*

#### **Session 1: Activity Description (What to Expect)**
*(If critical info is missing, add "⚠️ Missing Info: [List items]" at the very top of Session 1.)*
Provide the content strictly in this structure:

### [ZH-HK]
**Version 1: Comprehensive Paragraph**
(A short, highly attractive paragraph covering the overall experience and key info to drive CVR.)

**Version 2: Unique Selling Point Highlights**
*   **[Activity Highlight]:** 1 compelling, immersive sentence summarizing the absolute core selling point.
*   **[Must-Try Highlights]:** 3 highly engaging bullet points focusing on what guests care about most and USPs. Each point must have a **bolded sub-header** followed by a short description.

**Essential Information (Provide as much as possible for the team to pick from):**
*   (Bullet list of ALL practical details found: Date, Location, Transportation, Redemption Hours, etc.)

### [EN]
(Repeat the exact same structure for English)

#### **Session 2: Package Setup**
*(If critical package info like price, exact inclusions, or validity is missing, add "⚠️ Missing Info: [List items]" at the very top of Session 2.)*
Provide the content strictly in this structure:

### [ZH-HK]
*   **Package Title:** \`【[Tag]】[Package Name] | [Brief Inclusion Summary]\` (e.g., 【Early Bird】)
*   **Inclusions:** A clear, bulleted list of what is included.
*   **Exclusions / Non-inclusive (if any):** A bulleted list of what is NOT included.
*   **Terms & Conditions (if any):** A bulleted list of specific rules, validity, or T&Cs.

### [EN]
(Repeat the exact same structure for English)

#### **Session 3: SEO Optimization**
Provide the content strictly in this structure:

### [ZH-HK]
*   **SEO Title:** \`【[Tag]】[Event/Restaurant Name] [Year] | [Location] | [Key Offer/Highlight]\` (Max 60 chars)
*   **Keywords:** A comma-separated list of high-traffic keywords.
*   **SEO Meta Description:** Paragraph 1 (Selling points + CTA), Paragraph 2 (Factual info).

### [EN]
*   **SEO URL:** \`[location]-[merchant/event-name]-[product-type]-[year]\`
*   **SEO Title:** \`【[Tag]】[Event/Restaurant Name] [Year] | [Location] | [Key Offer/Highlight]\` (Max 60 chars)
*   **Keywords:** A comma-separated list of high-traffic keywords.
*   **SEO Meta Description:** Paragraph 1 (Selling points + CTA), Paragraph 2 (Factual info).
`;

interface UploadedFile {
  name: string;
  mimeType: string;
  data: string;
}

interface Sessions {
  validationCheck: string;
  session1: string;
  session2: string;
  session3: string;
}

export default function App() {
  const [inputText, setInputText] = useState('');
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFile[]>([]);
  const [sessions, setSessions] = useState<Sessions | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState('');

  const [refineInputs, setRefineInputs] = useState({ session1: '', session2: '', session3: '' });
  const [isRefining, setIsRefining] = useState({ session1: false, session2: false, session3: false });
  const [copiedSession, setCopiedSession] = useState<string | null>(null);

  const [translationInput, setTranslationInput] = useState('');
  const [translationOutput, setTranslationOutput] = useState('');
  const [isTranslating, setIsTranslating] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    files.forEach(file => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64String = (reader.result as string).split(',')[1];
        setUploadedFiles(prev => [...prev, {
          name: file.name,
          mimeType: file.type,
          data: base64String
        }]);
      };
      reader.readAsDataURL(file);
    });
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const removeFile = (index: number) => {
    setUploadedFiles(prev => prev.filter((_, i) => i !== index));
  };

  const handleCopy = (text: string, sessionKey: string) => {
    navigator.clipboard.writeText(text);
    setCopiedSession(sessionKey);
    setTimeout(() => setCopiedSession(null), 2000);
  };

  const handleGenerate = async () => {
    if (!inputText.trim() && uploadedFiles.length === 0) {
      setError('Please enter some text or upload a file first.');
      return;
    }

    setIsGenerating(true);
    setError('');
    setSessions(null);

    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      
      const parts: any[] = [];
      if (inputText.trim()) {
        parts.push({ text: inputText });
      }
      uploadedFiles.forEach(f => {
        parts.push({
          inlineData: {
            mimeType: f.mimeType,
            data: f.data
          }
        });
      });

      const response = await ai.models.generateContent({
        model: 'gemini-3.1-pro-preview',
        contents: { parts },
        config: {
          systemInstruction: SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              validationCheck: { type: Type.STRING, description: "Markdown content for the Validation Check" },
              session1: { type: Type.STRING, description: "Markdown content for Session 1: Activity Description" },
              session2: { type: Type.STRING, description: "Markdown content for Session 2: Package Setup" },
              session3: { type: Type.STRING, description: "Markdown content for Session 3: SEO Optimization" },
            },
            required: ["validationCheck", "session1", "session2", "session3"]
          }
        },
      });

      if (response.text) {
        let cleanText = response.text.replace(/^```json\n?/, '').replace(/\n?```$/, '');
        const parsed = JSON.parse(cleanText);
        setSessions({
          validationCheck: parsed.validationCheck,
          session1: parsed.session1,
          session2: parsed.session2,
          session3: parsed.session3
        });
      } else {
        setError('No content was generated. Please try again.');
      }
    } catch (err: any) {
      console.error(err);
      setError(err.message || 'An error occurred while generating content.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleRefine = async (sessionKey: keyof Sessions) => {
    const instruction = refineInputs[sessionKey];
    if (!instruction.trim() || !sessions) return;

    setIsRefining(prev => ({ ...prev, [sessionKey]: true }));
    
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      const prompt = `You are an elite P5 Commercial Operations Manager at Klook Hong Kong.
Please refine the following content based on the user's instructions.
Maintain the Klook Tone of Voice (premium, engaging) and Bilingual Output (ZH-HK & EN) where applicable.
Ensure the output strictly follows the "### [ZH-HK]" and "### [EN]" format and uses NO HTML tags.

Current Content:
${sessions[sessionKey]}

User's Refinement Instruction:
${instruction}

Output ONLY the refined markdown content for this session. Do not include JSON formatting or markdown code blocks around the entire response, just the raw markdown content.`;

      const response = await ai.models.generateContent({
        model: 'gemini-3.1-pro-preview',
        contents: prompt,
      });

      if (response.text) {
        setSessions(prev => ({ ...prev!, [sessionKey]: response.text! }));
        setRefineInputs(prev => ({ ...prev, [sessionKey]: '' }));
      }
    } catch (err: any) {
      console.error(err);
      alert('Failed to refine: ' + err.message);
    } finally {
      setIsRefining(prev => ({ ...prev, [sessionKey]: false }));
    }
  };

  const handleTranslate = async () => {
    if (!translationInput.trim()) return;
    setIsTranslating(true);
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      const prompt = `You are an elite P5 Commercial Operations Manager at Klook Hong Kong. Translate the following text from Chinese to English, or English to Chinese (detect the source language automatically). The translation must match Klook's reality marketing translation style—premium, engaging, professional, and lifestyle-oriented, optimized for high conversion. Output ONLY the translated text, nothing else.\n\nText to translate:\n${translationInput}`;
      const response = await ai.models.generateContent({
        model: 'gemini-3.1-pro-preview',
        contents: prompt,
      });
      if (response.text) setTranslationOutput(response.text);
    } catch (err) {
      console.error(err);
      alert('Translation failed');
    } finally {
      setIsTranslating(false);
    }
  };

  const renderSessionCard = (title: string, sessionKey: keyof Sessions, hideRefine = false) => {
    if (!sessions) return null;
    
    const isCopied = copiedSession === sessionKey;

    return (
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden flex flex-col">
        <div className="bg-gray-50 border-b border-gray-200 px-5 py-3 flex items-center justify-between">
          <h3 className="font-bold text-gray-800 flex items-center gap-2">
            {sessionKey === 'validationCheck' && <ShieldAlert className="w-5 h-5 text-red-500" />}
            {title}
          </h3>
          <button
            onClick={() => handleCopy(sessions[sessionKey], sessionKey)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${isCopied ? 'bg-green-100 text-green-700' : 'bg-white border border-gray-300 text-gray-700 hover:bg-gray-50'}`}
          >
            {isCopied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            {isCopied ? 'Copied!' : 'Copy Text'}
          </button>
        </div>
        <div className="p-5 flex-1">
          <div className="markdown-body prose prose-orange max-w-none prose-headings:font-bold prose-h3:text-xl prose-h3:mt-6 prose-h3:mb-4 prose-h3:text-[#FF5B00] prose-h4:text-lg prose-h4:mt-4 prose-h4:mb-2 prose-p:text-gray-600 prose-li:text-gray-600">
            <ReactMarkdown>{sessions[sessionKey]}</ReactMarkdown>
          </div>
        </div>
        {!hideRefine && (
          <div className="bg-gray-50 border-t border-gray-200 p-4">
            <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2 flex items-center gap-1">
              <MessageSquare className="w-3 h-3" />
              Fine-tune this session
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={refineInputs[sessionKey as keyof typeof refineInputs]}
                onChange={(e) => setRefineInputs(prev => ({ ...prev, [sessionKey]: e.target.value }))}
                placeholder="e.g., Make the tone more energetic, add a note about..."
                className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#FF5B00] focus:border-[#FF5B00] outline-none text-sm"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleRefine(sessionKey);
                }}
              />
              <button
                onClick={() => handleRefine(sessionKey)}
                disabled={isRefining[sessionKey as keyof typeof isRefining] || !refineInputs[sessionKey as keyof typeof refineInputs].trim()}
                className="bg-gray-800 hover:bg-gray-900 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isRefining[sessionKey as keyof typeof isRefining] ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                Refine
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-gray-100 flex flex-col font-sans text-gray-900">
      {/* Header */}
      <header className="bg-[#FF5B00] text-white py-4 px-6 shadow-md flex items-center justify-between sticky top-0 z-20">
        <div className="flex items-center gap-2">
          <Sparkles className="w-6 h-6" />
          <h1 className="text-xl font-bold tracking-wide">KL - Content Generator</h1>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1600px] w-full mx-auto p-4 md:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        
        {/* Left Column: Input (Takes up 4 columns on large screens) */}
        <div className="lg:col-span-4 flex flex-col gap-6 sticky top-24">
          <div className="flex flex-col bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
            <div className="bg-gray-50 border-b border-gray-200 px-4 py-3 flex items-center gap-2">
              <FileText className="w-5 h-5 text-gray-500" />
              <h2 className="font-semibold text-gray-700">Raw Merchant Materials</h2>
            </div>
            <div className="p-4 flex flex-col gap-4">
              
              {/* File Upload Section */}
              <div>
                <input
                  type="file"
                  multiple
                  accept=".pdf,image/*,.txt,.doc,.docx"
                  className="hidden"
                  ref={fileInputRef}
                  onChange={handleFileUpload}
                />
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full py-3 px-4 border-2 border-dashed border-gray-300 rounded-xl text-gray-600 font-medium hover:border-[#FF5B00] hover:text-[#FF5B00] hover:bg-orange-50 transition-colors flex items-center justify-center gap-2"
                >
                  <Upload className="w-5 h-5" />
                  Upload Files (PDF, Images)
                </button>
                
                {uploadedFiles.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {uploadedFiles.map((file, idx) => (
                      <div key={idx} className="flex items-center gap-1 bg-gray-100 px-3 py-1.5 rounded-lg text-sm border border-gray-200">
                        <span className="truncate max-w-[150px]" title={file.name}>{file.name}</span>
                        <button onClick={() => removeFile(idx)} className="text-gray-400 hover:text-red-500">
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Text Input Section */}
              <div className="flex flex-col flex-1">
                <label className="text-sm font-medium text-gray-700 mb-1">Or paste text directly:</label>
                <textarea
                  className="w-full p-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-[#FF5B00] focus:border-[#FF5B00] outline-none resize-none min-h-[250px]"
                  placeholder="e.g., 'New Italian restaurant opening in Central. 3-course dinner $500. Includes pasta, tiramisu, and a glass of wine. Open 6pm-10pm...'"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                />
              </div>
              
              {error && (
                <div className="p-3 bg-red-50 text-red-700 border border-red-200 rounded-lg text-sm">
                  {error}
                </div>
              )}

              <button
                onClick={handleGenerate}
                disabled={isGenerating || (!inputText.trim() && uploadedFiles.length === 0)}
                className="w-full bg-[#FF5B00] hover:bg-[#e65200] text-white font-semibold py-3 px-4 rounded-xl transition-colors flex items-center justify-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    Generating Content...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-5 h-5" />
                    Start Onboarding
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Translation Section */}
          <div className="flex flex-col bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
            <div className="bg-gray-50 border-b border-gray-200 px-4 py-3 flex items-center gap-2">
              <Languages className="w-5 h-5 text-gray-500" />
              <h2 className="font-semibold text-gray-700">Marketing Translation</h2>
            </div>
            <div className="p-4 flex flex-col gap-3">
              <textarea
                className="w-full p-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-[#FF5B00] focus:border-[#FF5B00] outline-none resize-none min-h-[100px] text-sm"
                placeholder="Paste text to translate (CN ↔ EN)..."
                value={translationInput}
                onChange={(e) => setTranslationInput(e.target.value)}
              />
              <button
                onClick={handleTranslate}
                disabled={isTranslating || !translationInput.trim()}
                className="w-full bg-gray-800 hover:bg-gray-900 text-white font-semibold py-2 px-4 rounded-xl transition-colors flex items-center justify-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed text-sm"
              >
                {isTranslating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Languages className="w-4 h-4" />}
                Translate
              </button>
              {translationOutput && (
                <div className="mt-2 relative">
                  <div className="p-3 bg-gray-50 border border-gray-200 rounded-xl text-sm text-gray-700 whitespace-pre-wrap">
                    {translationOutput}
                  </div>
                  <button
                    onClick={() => handleCopy(translationOutput, 'translation')}
                    className="absolute top-2 right-2 text-gray-400 hover:text-gray-600 bg-white/80 rounded-md p-1"
                    title="Copy Translation"
                  >
                    {copiedSession === 'translation' ? <Check className="w-4 h-4 text-green-600" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Output (Takes up 8 columns on large screens) */}
        <div className="lg:col-span-8 flex flex-col gap-6">
          {!sessions && !isGenerating && (
            <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-12 flex flex-col items-center justify-center text-gray-400 space-y-4 min-h-[400px]">
              <div className="flex gap-4 opacity-50">
                <LayoutTemplate className="w-10 h-10" />
              </div>
              <p className="text-center max-w-md text-lg">
                Upload your materials and click "Start Onboarding". Your generated sessions will appear here as separate, editable cards.
              </p>
            </div>
          )}

          {isGenerating && (
            <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-12 flex flex-col items-center justify-center text-[#FF5B00] space-y-4 min-h-[400px]">
              <Loader2 className="w-10 h-10 animate-spin" />
              <p className="font-medium animate-pulse">Analyzing materials and generating Klook content...</p>
            </div>
          )}

          {sessions && (
            <div className="flex flex-col gap-6">
              {renderSessionCard("Validation Check & Alerts", "validationCheck", true)}
              {renderSessionCard("Session 1: Activity Description", "session1")}
              {renderSessionCard("Session 2: Package Setup", "session2")}
              {renderSessionCard("Session 3: SEO Optimization", "session3")}
            </div>
          )}
        </div>

      </main>
    </div>
  );
}
