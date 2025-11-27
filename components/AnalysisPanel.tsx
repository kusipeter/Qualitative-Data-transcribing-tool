import React, { useState } from 'react';
import { Button } from './Button';
import { analyzeTranscript, generateSpeech, playAudioBuffer } from '../services/geminiService';
import { ANALYSIS_USER_PROMPT } from '../constants';
import ReactMarkdown from 'react-markdown';

interface AnalysisPanelProps {
  transcript: string;
  onAnalysisComplete: (result: string) => void;
  existingAnalysis?: string;
}

export const AnalysisPanel: React.FC<AnalysisPanelProps> = ({ 
  transcript, 
  onAnalysisComplete,
  existingAnalysis 
}) => {
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [customPrompt, setCustomPrompt] = useState('');
  const [showPromptInput, setShowPromptInput] = useState(false);

  const executeAnalysis = async (promptOverride?: string) => {
    if (!transcript) return;
    setIsAnalyzing(true);
    
    try {
      // If a custom prompt is provided, prepend it or replace the default instructions
      // For best results with Gemini 3 Pro Thinking, we combine them.
      let promptToUse = ANALYSIS_USER_PROMPT;
      if (promptOverride) {
        promptToUse = `Focus on the following themes or questions: ${promptOverride}\n\n${ANALYSIS_USER_PROMPT}`;
      }

      const result = await analyzeTranscript(transcript, promptToUse);
      onAnalysisComplete(result);
      setShowPromptInput(false);
    } catch (error) {
      console.error(error);
      alert('Analysis failed. Please check your API key and quota.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleStartClick = () => {
    setShowPromptInput(true);
  };

  const handleRunFocused = () => {
    if (!customPrompt.trim()) return;
    executeAnalysis(customPrompt);
  };

  const handleRunGeneral = () => {
    executeAnalysis();
  };

  const handleCancel = () => {
    setShowPromptInput(false);
    setCustomPrompt('');
  };

  const handleTTS = async () => {
    if (!existingAnalysis) return;
    setIsSpeaking(true);
    try {
      // Just read the first 1000 characters of the analysis to avoid long waits/costs in demo
      const textToRead = existingAnalysis.substring(0, 1000); 
      const audioBuffer = await generateSpeech(textToRead);
      playAudioBuffer(audioBuffer);
    } catch (error) {
      console.error(error);
      alert('Failed to generate speech.');
    } finally {
      setIsSpeaking(false);
    }
  };

  return (
    <div className="h-full flex flex-col bg-gray-50 border-l border-gray-200 w-96 overflow-hidden">
      <div className="p-4 border-b border-gray-200 bg-white">
        <h2 className="text-lg font-semibold text-gray-800 flex items-center gap-2">
          <svg className="w-5 h-5 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
          </svg>
          AI Researcher
        </h2>
        <p className="text-xs text-gray-500 mt-1">Powered by Gemini 3 Pro (Thinking Mode)</p>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {!existingAnalysis ? (
          <div className="text-center py-10 text-gray-500">
            <p className="mb-4">No analysis generated yet.</p>
            <div className="text-sm bg-blue-50 p-3 rounded text-blue-800 text-left">
              <strong>Tip:</strong> Use the "Thinking Mode" to uncover deep latent themes, generate grounded theory codes, or summarize participant sentiment.
            </div>
          </div>
        ) : (
          <div className="prose prose-sm max-w-none text-gray-800">
             <ReactMarkdown>{existingAnalysis}</ReactMarkdown>
          </div>
        )}
      </div>

      <div className="p-4 border-t border-gray-200 bg-white space-y-3">
        {existingAnalysis && !showPromptInput && (
          <Button 
            variant="secondary" 
            className="w-full"
            onClick={handleTTS}
            isLoading={isSpeaking}
            icon={
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
              </svg>
            }
          >
            Read Analysis Aloud
          </Button>
        )}

        {!showPromptInput ? (
          <Button 
            variant="primary" 
            className="w-full bg-purple-600 hover:bg-purple-700" 
            onClick={handleStartClick}
            isLoading={isAnalyzing}
            disabled={!transcript}
          >
            {existingAnalysis ? 'Re-Analyze with Thinking' : 'Start Deep Analysis'}
          </Button>
        ) : (
          <div className="space-y-3 bg-purple-50 p-3 rounded-lg border border-purple-100">
            <div>
              <label className="block text-sm font-medium text-purple-900 mb-2">
                What specific themes or concepts do you want to explore further?
              </label>
              <textarea 
                className="w-full text-sm border-gray-300 rounded-md shadow-sm focus:border-purple-500 focus:ring-purple-500 p-2 border"
                rows={3}
                placeholder="e.g. Focus on the participant's hesitation about technology..."
                value={customPrompt}
                onChange={(e) => setCustomPrompt(e.target.value)}
                autoFocus
              />
            </div>
            
            <Button 
              variant="primary" 
              className="w-full bg-purple-600 hover:bg-purple-700" 
              onClick={handleRunFocused}
              isLoading={isAnalyzing}
              disabled={!customPrompt.trim()}
            >
              Run Focused Analysis
            </Button>
            
            <div className="flex gap-2 pt-1 border-t border-purple-200">
              <button 
                className="flex-1 text-xs text-purple-700 hover:text-purple-900 font-medium py-2 hover:bg-purple-100 rounded"
                onClick={handleRunGeneral}
                disabled={isAnalyzing}
              >
                Skip (General Analysis)
              </button>
              <button 
                className="text-xs text-gray-500 hover:text-gray-700 px-3 py-2 hover:bg-gray-100 rounded"
                onClick={handleCancel}
                disabled={isAnalyzing}
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
