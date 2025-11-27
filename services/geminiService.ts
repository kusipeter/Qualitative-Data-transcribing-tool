import { GoogleGenAI, Modality } from "@google/genai";
import { ANALYSIS_SYSTEM_PROMPT, TRANSCRIPTION_PROMPT } from "../constants";

// Helper to convert Blob to Base64
export const blobToBase64 = (blob: Blob): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result as string;
      // Remove data url prefix (e.g., "data:audio/mp3;base64,")
      const base64 = result.split(',')[1];
      resolve(base64);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
};

// --- Audio Processing Helpers for Long Files ---

// 1. Decode Audio (Handles MP3, M4A, etc.)
const decodeAudio = async (audioBlob: Blob): Promise<AudioBuffer> => {
  const arrayBuffer = await audioBlob.arrayBuffer();
  const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
  return await audioContext.decodeAudioData(arrayBuffer);
};

// 2. Convert AudioBuffer to WAV Blob (16kHz Mono to save size)
const audioBufferToWav = (buffer: AudioBuffer): Blob => {
  const numOfChan = 1; // Force mono
  const length = buffer.length * numOfChan * 2 + 44;
  const bufferArr = new ArrayBuffer(length);
  const view = new DataView(bufferArr);
  const channels = [];
  let i;
  let sample;
  let offset = 0;
  let pos = 0;

  // Get channel data
  for (i = 0; i < numOfChan; i++)
    channels.push(buffer.getChannelData(i));

  // Write WAV Header
  setUint32(0x46464952); // "RIFF"
  setUint32(length - 8); // file length - 8
  setUint32(0x45564157); // "WAVE"

  setUint32(0x20746d66); // "fmt " chunk
  setUint32(16); // length = 16
  setUint16(1); // PCM (uncompressed)
  setUint16(numOfChan);
  setUint32(buffer.sampleRate);
  setUint32(buffer.sampleRate * 2 * numOfChan); // avg. bytes/sec
  setUint16(numOfChan * 2); // block-align
  setUint16(16); // 16-bit (hardcoded in this converter)

  setUint32(0x61746164); // "data" - chunk
  setUint32(length - pos - 4); // chunk length

  // Write Interleaved Data
  while (pos < buffer.length) {
    for (i = 0; i < numOfChan; i++) {
      sample = Math.max(-1, Math.min(1, channels[i][pos])); // clamp
      sample = (0.5 + sample < 0 ? sample * 32768 : sample * 32767) | 0; // scale to 16-bit
      view.setInt16(44 + offset, sample, true);
      offset += 2;
    }
    pos++;
  }

  return new Blob([bufferArr], { type: "audio/wav" });

  function setUint16(data: any) {
    view.setUint16(pos, data, true);
    pos += 2;
  }
  function setUint32(data: any) {
    view.setUint32(pos, data, true);
    pos += 4;
  }
};

// 3. Shift Timestamps in Text
const shiftTimestamps = (text: string, offsetSeconds: number): string => {
  // Regex to find [MM:SS] or [HH:MM:SS]
  return text.replace(/\[(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\]/g, (match, h, m, s) => {
    const hours = h ? parseInt(h) : 0;
    const minutes = parseInt(m);
    const seconds = parseInt(s);
    let totalSeconds = hours * 3600 + minutes * 60 + seconds;
    
    totalSeconds += offsetSeconds;

    const newH = Math.floor(totalSeconds / 3600);
    const newM = Math.floor((totalSeconds % 3600) / 60);
    const newS = Math.floor(totalSeconds % 60);

    const format = (num: number) => num.toString().padStart(2, '0');
    
    if (newH > 0) {
      return `[${newH}:${format(newM)}:${format(newS)}]`;
    }
    return `[${format(newM)}:${format(newS)}]`;
  });
};

// 1. Transcription (Audio -> Text)
// Chunked implementation to handle long files (3+ hours)
export const transcribeAudio = async (
  audioBlob: Blob, 
  mimeType: string,
  onProgress?: (progress: number, status: string) => void
): Promise<string> => {
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  
  // Settings
  const CHUNK_DURATION_SEC = 600; // 10 minutes per chunk (safe for output token limits)
  const RESAMPLE_RATE = 16000;    // 16kHz is sufficient for speech and saves huge bandwidth
  
  try {
    if (onProgress) onProgress(0, "Decoding audio file...");
    
    // 1. Decode the full audio file
    const audioBuffer = await decodeAudio(audioBlob);
    const totalDuration = audioBuffer.duration;
    const totalChunks = Math.ceil(totalDuration / CHUNK_DURATION_SEC);
    
    let fullTranscript = "";

    // 2. Process chunks
    for (let i = 0; i < totalChunks; i++) {
      const startTime = i * CHUNK_DURATION_SEC;
      const endTime = Math.min((i + 1) * CHUNK_DURATION_SEC, totalDuration);
      const chunkDuration = endTime - startTime;

      if (onProgress) {
        const percent = Math.round((i / totalChunks) * 100);
        onProgress(percent, `Transcribing part ${i + 1} of ${totalChunks}...`);
      }

      // Create a slice using OfflineAudioContext for efficient resampling/slicing
      const offlineCtx = new OfflineAudioContext(1, chunkDuration * RESAMPLE_RATE, RESAMPLE_RATE);
      const source = offlineCtx.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(offlineCtx.destination);
      source.start(0, startTime, chunkDuration);
      
      const renderedBuffer = await offlineCtx.startRendering();
      const wavBlob = audioBufferToWav(renderedBuffer);
      const base64Data = await blobToBase64(wavBlob);

      // Send to Gemini
      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: "audio/wav",
                data: base64Data
              }
            },
            {
              text: TRANSCRIPTION_PROMPT
            }
          ]
        }
      });

      const chunkText = response.text || "";
      
      // Shift timestamps to match the chunk's position in the full file
      const correctedText = shiftTimestamps(chunkText, startTime);
      
      // Append to full transcript
      fullTranscript += correctedText + "\n\n";
    }

    if (onProgress) onProgress(100, "Completed");
    return fullTranscript.trim();

  } catch (error) {
    console.error("Transcription error:", error);
    // Fallback for huge files where decoding might fail (OOM)
    // In a real production app, we would use a server-side solution or streaming upload.
    throw new Error("Failed to process audio. The file might be too large for browser memory.");
  }
};

// 2. Deep Analysis (Text -> Text with Thinking)
// Uses gemini-3-pro-preview with thinking budget
export const analyzeTranscript = async (transcript: string, prompt: string): Promise<string> => {
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  
  // Truncate input if absolutely necessary, but Gemini 2.5/3 context is huge (1M+).
  // We send the whole thing.
  
  const response = await ai.models.generateContent({
    model: 'gemini-3-pro-preview',
    contents: prompt + "\n\nTranscript:\n" + transcript,
    config: {
      systemInstruction: ANALYSIS_SYSTEM_PROMPT,
      thinkingConfig: {
        thinkingBudget: 32768 // Max budget for deep qualitative reasoning
      }
    }
  });

  return response.text || "Analysis failed.";
};

// 3. Text to Speech (Text -> Audio)
// Uses gemini-2.5-flash-preview-tts
export const generateSpeech = async (text: string): Promise<AudioBuffer> => {
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  
  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash-preview-tts",
    contents: [{ parts: [{ text: text }] }],
    config: {
      responseModalities: [Modality.AUDIO],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: 'Kore' },
        },
      },
    },
  });

  const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!base64Audio) throw new Error("No audio generated");

  // Decode audio
  const binaryString = atob(base64Audio);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }

  const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)({sampleRate: 24000});
  
  const dataInt16 = new Int16Array(bytes.buffer);
  const numChannels = 1;
  const sampleRate = 24000;
  const frameCount = dataInt16.length / numChannels;
  
  const buffer = audioContext.createBuffer(numChannels, frameCount, sampleRate);
  const channelData = buffer.getChannelData(0);
  
  for (let i = 0; i < frameCount; i++) {
    channelData[i] = dataInt16[i] / 32768.0;
  }
  
  return buffer;
};

export const playAudioBuffer = (buffer: AudioBuffer) => {
  const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)({sampleRate: 24000});
  const source = audioContext.createBufferSource();
  source.buffer = buffer;
  source.connect(audioContext.destination);
  source.start();
};
