import React, { useState, useEffect, useRef } from 'react';
import { Recording } from '../types';
import { Button } from './Button';
import { AnalysisPanel } from './AnalysisPanel';
import { transcribeAudio } from '../services/geminiService';
import { saveRecording } from '../services/storageService';
import { jsPDF } from 'jspdf';
import { Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType } from 'docx';

interface RecordingViewProps {
  recording: Recording;
  onBack: () => void;
  onUpdate: (updated: Recording) => void;
}

export const RecordingView: React.FC<RecordingViewProps> = ({ recording, onBack, onUpdate }) => {
  const [localRecording, setLocalRecording] = useState<Recording>(recording);
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  
  // Transcription State
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [transcriptionProgress, setTranscriptionProgress] = useState(0);
  const [transcriptionStatus, setTranscriptionStatus] = useState("");
  
  const [showAnalysis, setShowAnalysis] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [showExportMenu, setShowExportMenu] = useState(false);

  // Auto-save State
  const [isSaving, setIsSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);

  // Editor ref
  const editorRef = useRef<HTMLDivElement>(null);
  // Audio ref for seeking
  const audioRef = useRef<HTMLAudioElement>(null);

  // Audio recording state
  const [isRecordingMic, setIsRecordingMic] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    setLocalRecording(recording);
  }, [recording]);

  // Sync editor content with localRecording.transcript when it changes externally
  useEffect(() => {
    if (editorRef.current && localRecording.transcript !== editorRef.current.innerHTML) {
      const isEditorEmpty = !editorRef.current.innerText.trim();
      if (document.activeElement !== editorRef.current || isEditorEmpty) {
         editorRef.current.innerHTML = localRecording.transcript || '';
      }
    }
  }, [localRecording.transcript]);

  // Auto-save logic
  useEffect(() => {
    // Don't auto-save if identical to saved version, or if transcribing
    if (localRecording.transcript === recording.transcript || isTranscribing) {
      return;
    }

    const autoSave = () => {
      setIsSaving(true);
      saveRecording(localRecording);
      onUpdate(localRecording);
      setLastSaved(new Date());
      setTimeout(() => setIsSaving(false), 2000);
    };

    const timeoutId = setTimeout(autoSave, 5000); // 5 seconds inactivity

    return () => clearTimeout(timeoutId);
  }, [localRecording.transcript, recording.transcript, isTranscribing]);


  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setAudioFile(file);
      setAudioUrl(URL.createObjectURL(file));
    }
  };

  const startMicRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaRecorderRef.current = new MediaRecorder(stream);
      chunksRef.current = [];

      mediaRecorderRef.current.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      mediaRecorderRef.current.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        const file = new File([blob], "microphone-recording.webm", { type: 'audio/webm' });
        setAudioFile(file);
        setAudioUrl(URL.createObjectURL(file));
      };

      mediaRecorderRef.current.start();
      setIsRecordingMic(true);
    } catch (err) {
      console.error("Error accessing microphone:", err);
      alert("Could not access microphone.");
    }
  };

  const stopMicRecording = () => {
    if (mediaRecorderRef.current && isRecordingMic) {
      mediaRecorderRef.current.stop();
      mediaRecorderRef.current.stream.getTracks().forEach(track => track.stop());
      setIsRecordingMic(false);
    }
  };

  const handleTranscribe = async () => {
    if (!audioFile) return;
    setIsTranscribing(true);
    setTranscriptionProgress(0);
    setTranscriptionStatus("Initializing...");

    try {
      const transcriptText = await transcribeAudio(
        audioFile, 
        audioFile.type,
        (progress, status) => {
          setTranscriptionProgress(progress);
          setTranscriptionStatus(status);
        }
      );
      
      // Format plain text to HTML with clickable timestamps and speaker labels
      const htmlTranscript = transcriptText
        .split('\n')
        .map(line => {
          if (!line.trim()) return '<br>';
          
          let formattedLine = line;

          // 1. Format Bold Speaker Labels: **Speaker:** -> <strong>Speaker:</strong>
          formattedLine = formattedLine.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');

          // 2. Format Timestamps: [MM:SS] -> clickable span
          formattedLine = formattedLine.replace(/\[(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\]/g, (match, hoursStr, minsStr, secsStr) => {
            const hours = hoursStr ? parseInt(hoursStr) : 0;
            const minutes = parseInt(minsStr);
            const seconds = parseInt(secsStr);
            const totalSeconds = hours * 3600 + minutes * 60 + seconds;

            return `<span class="text-blue-600 font-bold cursor-pointer hover:underline select-none" data-seek="${totalSeconds}" contenteditable="false">${match}</span>`;
          });
          
          return `<p>${formattedLine}</p>`;
        })
        .join('');

      const updated = { ...localRecording, transcript: htmlTranscript, status: 'completed' as const };
      setLocalRecording(updated);
      saveRecording(updated);
      onUpdate(updated);
      setLastSaved(new Date());
      
      if (editorRef.current) {
          editorRef.current.innerHTML = htmlTranscript;
      }
    } catch (error) {
      console.error(error);
      alert('Transcription failed: ' + (error instanceof Error ? error.message : 'Unknown error'));
    } finally {
      setIsTranscribing(false);
      setTranscriptionStatus("");
    }
  };

  const handleAnalysisComplete = (result: string) => {
    const updated = { ...localRecording, themes: result };
    setLocalRecording(updated);
    saveRecording(updated);
    onUpdate(updated);
    setLastSaved(new Date());
  };

  const handleEditorInput = (e: React.FormEvent<HTMLDivElement>) => {
    const newHtml = e.currentTarget.innerHTML;
    setLocalRecording(prev => ({ ...prev, transcript: newHtml }));
  };

  const handleSaveTranscript = () => {
    setIsSaving(true);
    saveRecording(localRecording);
    onUpdate(localRecording);
    setLastSaved(new Date());
    setTimeout(() => setIsSaving(false), 1000);
  };

  // Handle clicks within the editor to detect timestamp clicks
  const handleTranscriptClick = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    const timestampNode = target.closest('[data-seek]');
    
    if (timestampNode && audioRef.current) {
      const seconds = parseFloat(timestampNode.getAttribute('data-seek') || '0');
      if (!isNaN(seconds)) {
        e.preventDefault(); 
        e.stopPropagation();
        audioRef.current.currentTime = seconds;
        audioRef.current.play();
      }
    }
  };

  // EXPORT FUNCTIONS
  const getSafeFileName = (ext: string) => {
    return `${localRecording.name.replace(/[^a-z0-9]/gi, '_').toLowerCase()}_transcript.${ext}`;
  };

  const handleExportTXT = () => {
    if (!localRecording.transcript) return;
    let content = localRecording.transcript;
    content = content.replace(/<\/p>/gi, '\n\n');
    content = content.replace(/<br\s*\/?>/gi, '\n');
    content = content.replace(/<\/div>/gi, '\n');
    const doc = new DOMParser().parseFromString(content, 'text/html');
    const plainText = doc.body.textContent || "";
    
    const blob = new Blob([plainText], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = getSafeFileName('txt');
    a.click();
    URL.revokeObjectURL(url);
    setShowExportMenu(false);
  };

  const handleExportPDF = () => {
    if (!localRecording.transcript) return;
    
    let content = localRecording.transcript;
    content = content.replace(/<\/p>/gi, '\n');
    content = content.replace(/<br\s*\/?>/gi, '\n');
    const docParser = new DOMParser().parseFromString(content, 'text/html');
    const plainText = docParser.body.textContent || "";

    const doc = new jsPDF();
    doc.setFont("helvetica");
    doc.setFontSize(16);
    doc.text(localRecording.name, 10, 20);
    
    doc.setFontSize(12);
    doc.text(`Date: ${new Date(localRecording.date).toLocaleDateString()}`, 10, 30);
    
    const splitText = doc.splitTextToSize(plainText, 180);
    doc.text(splitText, 10, 40);
    
    doc.save(getSafeFileName('pdf'));
    setShowExportMenu(false);
  };

  const handleExportDOCX = async () => {
    if (!localRecording.transcript) return;

    const docParser = new DOMParser().parseFromString(localRecording.transcript, 'text/html');
    const nodes = Array.from(docParser.body.childNodes);
    
    const docxChildren: Paragraph[] = [];

    docxChildren.push(new Paragraph({
      text: localRecording.name,
      heading: HeadingLevel.TITLE,
    }));

    docxChildren.push(new Paragraph({
      text: `Date: ${new Date(localRecording.date).toLocaleDateString()}`,
      spacing: { after: 400 },
    }));

    nodes.forEach(node => {
      const childrenRuns: TextRun[] = [];

      const processChildNode = (child: Node) => {
        if (child.nodeType === Node.TEXT_NODE) {
          if (child.textContent) {
            childrenRuns.push(new TextRun({ text: child.textContent }));
          }
        } else if (child.nodeType === Node.ELEMENT_NODE) {
          const el = child as HTMLElement;
          const text = el.textContent || "";
          
          if (el.tagName === 'B' || el.tagName === 'STRONG' || el.style.fontWeight === 'bold') {
            childrenRuns.push(new TextRun({ text, bold: true }));
          } else if (el.tagName === 'I' || el.tagName === 'EM' || el.style.fontStyle === 'italic') {
            childrenRuns.push(new TextRun({ text, italics: true }));
          } else if (el.tagName === 'U' || el.style.textDecoration === 'underline') {
             childrenRuns.push(new TextRun({ text, underline: {} }));
          } else if (el.tagName === 'SPAN' && el.getAttribute('data-seek')) {
             childrenRuns.push(new TextRun({ text, bold: true, color: "0056b3" }));
          } else {
             childrenRuns.push(new TextRun({ text }));
          }
        }
      };

      if (node.nodeName === 'P' || node.nodeName === 'DIV') {
        node.childNodes.forEach(processChildNode);
        docxChildren.push(new Paragraph({ children: childrenRuns, spacing: { after: 200 } }));
      } else if (node.nodeType === Node.TEXT_NODE && node.textContent?.trim()) {
        childrenRuns.push(new TextRun({ text: node.textContent }));
        docxChildren.push(new Paragraph({ children: childrenRuns, spacing: { after: 200 } }));
      }
    });

    const doc = new Document({
      sections: [{
        properties: {},
        children: docxChildren,
      }],
    });

    const blob = await Packer.toBlob(doc);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = getSafeFileName('docx');
    a.click();
    URL.revokeObjectURL(url);
    setShowExportMenu(false);
  };

  const execCommand = (command: string, value: string | undefined = undefined) => {
    document.execCommand(command, false, value);
    editorRef.current?.focus();
  };

  const handleToolbarAction = (e: React.MouseEvent, command: string, value: string | undefined = undefined) => {
    e.preventDefault();
    execCommand(command, value);
  };

  const handleSearch = () => {
    if (searchTerm && (window as any).find) {
      const found = (window as any).find(searchTerm, false, false, true, false, false, false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
      if (e.key === 's' && (e.metaKey || e.ctrlKey)) {
          e.preventDefault();
          handleSaveTranscript();
      }
  };

  const getCleanTranscript = () => {
    if (!localRecording.transcript) return '';
    return new DOMParser().parseFromString(localRecording.transcript, 'text/html').body.textContent || '';
  };

  return (
    <div className="flex flex-col h-screen bg-white">
      {/* Header */}
      <header className="flex items-center justify-between px-6 py-4 border-b border-gray-200 bg-white shadow-sm z-20 relative">
        <div className="flex items-center gap-4">
          <button onClick={onBack} className="text-gray-500 hover:text-gray-700">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
          </button>
          <div>
            <h1 className="text-xl font-bold text-gray-900">{localRecording.name}</h1>
            <div className="flex items-center gap-2">
              <span className="text-xs text-gray-500 uppercase tracking-wide">{localRecording.status}</span>
              {isSaving ? (
                <span className="text-xs text-blue-500 flex items-center gap-1">
                  <svg className="animate-spin h-3 w-3" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  Saving...
                </span>
              ) : lastSaved ? (
                <span className="text-xs text-gray-400">Saved {lastSaved.toLocaleTimeString()}</span>
              ) : null}
            </div>
          </div>
        </div>
        <div className="flex gap-2">
          <div className="relative">
            <Button 
              variant="secondary" 
              onClick={() => setShowExportMenu(!showExportMenu)} 
              disabled={!localRecording.transcript}
            >
              <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
               <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
              </svg>
              Export...
            </Button>
            {showExportMenu && (
              <div className="absolute right-0 mt-2 w-48 bg-white rounded-md shadow-lg py-1 z-50 border border-gray-200">
                <button 
                  onClick={handleExportTXT}
                  className="block w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                >
                  Text File (.txt)
                </button>
                <button 
                  onClick={handleExportPDF}
                  className="block w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                >
                  PDF Document (.pdf)
                </button>
                <button 
                  onClick={handleExportDOCX}
                  className="block w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                >
                  Word Document (.docx)
                </button>
              </div>
            )}
            {showExportMenu && (
              <div 
                className="fixed inset-0 z-40" 
                onClick={() => setShowExportMenu(false)}
              ></div>
            )}
          </div>

          <Button variant="secondary" onClick={() => setShowAnalysis(!showAnalysis)}>
            {showAnalysis ? 'Hide Analysis' : 'Show Analysis'}
          </Button>
          <Button onClick={handleSaveTranscript} disabled={!localRecording.transcript} isLoading={isSaving}>
            Save Changes
          </Button>
        </div>
      </header>

      {/* Main Workspace */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left/Center: Editor & Audio */}
        <div className="flex-1 flex flex-col min-w-0 bg-gray-50">
          {/* Audio Player Area */}
          <div className="bg-white p-4 border-b border-gray-200 shadow-sm z-10">
            {!audioUrl ? (
              <div className="bg-gray-50 border-2 border-dashed border-gray-300 rounded-lg p-6 text-center">
                <div className="mb-4">
                  <svg className="mx-auto h-10 w-10 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
                  </svg>
                  <p className="mt-1 text-sm text-gray-500">Upload audio or record</p>
                </div>
                <div className="flex justify-center gap-4">
                  <label className="cursor-pointer inline-flex items-center px-3 py-2 border border-gray-300 shadow-sm text-xs font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50">
                    <span>Upload File</span>
                    <input type="file" className="sr-only" accept="audio/*,video/*" onChange={handleFileChange} />
                  </label>
                  {!isRecordingMic ? (
                     <Button variant="danger" onClick={startMicRecording} className="text-xs">Record Mic</Button>
                  ) : (
                     <Button variant="danger" className="animate-pulse text-xs" onClick={stopMicRecording}>Stop</Button>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-4">
                  <audio ref={audioRef} controls src={audioUrl} className="flex-1 h-10" />
                  {!localRecording.transcript && !isTranscribing && (
                    <Button onClick={handleTranscribe}>
                      Transcribe
                    </Button>
                  )}
                   <Button variant="ghost" onClick={() => { setAudioUrl(null); setAudioFile(null); }}>
                      x
                   </Button>
                </div>
                
                {/* Transcription Progress Bar */}
                {isTranscribing && (
                  <div className="mt-2">
                    <div className="flex justify-between text-xs text-gray-600 mb-1">
                      <span className="font-medium animate-pulse">{transcriptionStatus}</span>
                      <span>{transcriptionProgress}%</span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-2">
                      <div 
                        className="bg-blue-600 h-2 rounded-full transition-all duration-300 ease-out"
                        style={{ width: `${transcriptionProgress}%` }}
                      ></div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Transcript Editor Toolbar */}
          {(localRecording.transcript || isTranscribing) && (
            <div className="flex items-center justify-between px-4 py-2 bg-gray-100 border-b border-gray-200 sticky top-0 z-10">
                <div className="flex gap-1">
                    <button 
                      onMouseDown={(e) => handleToolbarAction(e, 'bold')} 
                      className="p-1.5 hover:bg-gray-200 rounded text-gray-700 font-bold min-w-[32px] flex items-center justify-center" 
                      title="Bold"
                    >
                        B
                    </button>
                    <button 
                      onMouseDown={(e) => handleToolbarAction(e, 'italic')} 
                      className="p-1.5 hover:bg-gray-200 rounded text-gray-700 italic min-w-[32px] flex items-center justify-center" 
                      title="Italic"
                    >
                        I
                    </button>
                    <button 
                      onMouseDown={(e) => handleToolbarAction(e, 'underline')} 
                      className="p-1.5 hover:bg-gray-200 rounded text-gray-700 underline min-w-[32px] flex items-center justify-center" 
                      title="Underline"
                    >
                        U
                    </button>
                    <button 
                      onMouseDown={(e) => handleToolbarAction(e, 'backColor', '#fff176')} 
                      className="p-1.5 hover:bg-gray-200 rounded text-gray-700 hover:text-yellow-600 bg-yellow-50 border border-transparent hover:border-yellow-200 min-w-[32px] flex items-center justify-center transition-all" 
                      title="Highlight (Yellow)"
                    >
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                           <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                        </svg>
                    </button>
                </div>
                <div className="flex items-center gap-2">
                    <div className="relative">
                        <input 
                            type="text" 
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                            placeholder="Find..." 
                            className="pl-8 pr-2 py-1 text-sm border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500 w-48"
                        />
                         <svg className="w-4 h-4 text-gray-400 absolute left-2 top-1.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                        </svg>
                    </div>
                    <button onClick={handleSearch} className="text-xs bg-white border border-gray-300 px-2 py-1.5 rounded hover:bg-gray-50 font-medium text-gray-700">
                        Next
                    </button>
                </div>
            </div>
          )}

          {/* Transcript Editor Area */}
          <div className="flex-1 overflow-y-auto bg-white relative p-8">
            {localRecording.transcript ? (
               <div
                 ref={editorRef}
                 contentEditable
                 onInput={handleEditorInput}
                 onKeyDown={handleKeyDown}
                 onClick={handleTranscriptClick}
                 className="w-full min-h-full outline-none prose max-w-none text-lg leading-relaxed text-gray-800 font-serif"
                 spellCheck={false}
               />
            ) : (
               <div className="flex items-center justify-center h-full text-gray-400">
                 {isTranscribing ? (
                   <div className="text-center">
                     <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto mb-4"></div>
                     <p className="animate-pulse text-blue-600 font-medium mb-2">Gemini is transcribing...</p>
                     <p className="text-xs text-gray-500">Processing audio in high-definition chunks.</p>
                     <p className="text-xs text-gray-500">This ensures accuracy for long recordings.</p>
                   </div>
                 ) : (
                   "Waiting for audio transcription..."
                 )}
               </div>
            )}
          </div>
        </div>

        {/* Right: Analysis Panel */}
        {showAnalysis && (
          <AnalysisPanel 
            transcript={getCleanTranscript()}
            onAnalysisComplete={handleAnalysisComplete}
            existingAnalysis={localRecording.themes}
          />
        )}
      </div>
    </div>
  );
};
