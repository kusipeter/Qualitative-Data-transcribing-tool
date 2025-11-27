export interface Project {
  id: string;
  name: string;
  description: string;
  created: number;
  type: 'interview' | 'focus_group' | 'field_notes';
}

export interface Recording {
  id: string;
  projectId: string;
  name: string;
  date: number;
  duration?: number;
  transcript?: string;
  summary?: string;
  themes?: string; // Result of "Thinking" analysis
  status: 'draft' | 'transcribing' | 'analyzing' | 'completed';
}

export interface AnalysisResult {
  codes: string[];
  themes: { name: string; description: string }[];
  summary: string;
}

export enum ViewState {
  DASHBOARD = 'DASHBOARD',
  PROJECT_DETAIL = 'PROJECT_DETAIL',
  TRANSCRIPT_EDITOR = 'TRANSCRIPT_EDITOR'
}
